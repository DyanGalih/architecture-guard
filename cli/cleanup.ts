import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { archiveGroups, queueRoot } from './queue';
import {
  configuredRepositories,
  discoverWorkspaceRepositories,
  gitToplevel,
  insideWorkspace,
  isExcludedWorkspacePath,
  isGitRepository,
  locateWorkspace,
  toPosixPath,
} from './repositories';

export type CleanupOptions = {
  target?: string;
  worktree?: string;
  inventory?: boolean;
  base?: string;
  remote?: string;
  featureRef?: string;
  mergedRef?: string;
  confirmMerged?: boolean;
  archiveGroup?: string[];
  dryRun?: boolean;
  json?: boolean;
};

export type WorktreeInventoryEntry = {
  path: string;
  branch: string | null;
  isCurrent: boolean;
  prunable: boolean;
  locked: boolean;
  hasSubmodules: boolean;
  protected: boolean;
  clean: boolean;
  merged: boolean;
  eligibleForDeletion: boolean;
  reason: string;
};

export type RepositoryWorktreeInventory = {
  repository: string;
  root: string;
  base: string | null;
  worktrees: WorktreeInventoryEntry[];
};

export type CleanupResult = {
  status: 'success' | 'partial' | 'error';
  mode: 'worktree' | 'direct' | 'inventory' | 'unknown';
  dryRun: boolean;
  target: string | null;
  branch?: string;
  worktree?: string;
  base?: string;
  evidence?: 'ancestor' | 'explicit-confirmation';
  inventory?: RepositoryWorktreeInventory[];
  archive?: ReturnType<typeof archiveGroups>;
  message: string;
};

type Worktree = { path: string; branch: string | null; prunable: boolean; locked: boolean; isPrimary: boolean };

function git(root: string, args: string[]): string {
  try {
    return execFileSync('git', ['-C', root, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch (error) {
    const stderr = error && typeof error === 'object' && 'stderr' in error ? String((error as { stderr?: unknown }).stderr ?? '').trim() : '';
    const detail = stderr || (error instanceof Error ? error.message : String(error));
    throw new Error(`Git ${args.join(' ')} failed: ${detail}`, { cause: error });
  }
}

function assertRef(value: string, label: string): string {
  if (!value || !/^[A-Za-z0-9._/-]+$/.test(value) || value.startsWith('-') || value.includes('..')
    || value.split('/').some(part => part === '' || part.startsWith('.') || part.startsWith('-'))) {
    throw new Error(`Invalid ${label}: ${value}`);
  }
  return value;
}

function assertRemote(value: string): string {
  if (!value || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value) || value.includes('..')) {
    throw new Error(`Invalid remote: ${value}`);
  }
  return value;
}

function realPath(value: string): string {
  try {
    return fs.realpathSync(value);
  } catch {
    return path.resolve(value);
  }
}

function repositoryFor(cwd: string, target: string | undefined): string {
  const requested = path.resolve(cwd, target ?? '.');
  const root = gitToplevel(requested);
  const workspace = path.resolve(locateWorkspace(root).workspace);
  if (workspace !== root) {
    const relative = path.relative(workspace, root);
    if (!insideWorkspace(workspace, relative)) {
      throw new Error(`Target repository is outside the trusted workspace: ${requested}`);
    }
  }
  return root;
}

function isDirty(root: string): boolean {
  return git(root, ['status', '--porcelain=v1', '--untracked-files=all', '--ignored', '--ignore-submodules=none']).length > 0;
}

function isWorktreeRoot(wtPath: string): boolean {
  try {
    return realPath(gitToplevel(wtPath)) === wtPath;
  } catch {
    return false;
  }
}

function submodulePaths(wtPath: string): string[] | null {
  const result = spawnSync('git', ['-C', wtPath, 'ls-files', '--stage', '-z'], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (result.status !== 0) return null;
  if (!result.stdout) return [];
  const paths: string[] = [];
  for (const record of result.stdout.split('\0')) {
    if (!record.startsWith('160000 ')) continue;
    const tab = record.indexOf('\t');
    if (tab !== -1) paths.push(record.slice(tab + 1));
  }
  return paths;
}

function hasDirtySubmodule(wtPath: string, subPaths: string[] | null): boolean {
  if (subPaths === null) return true;
  if (subPaths.length === 0) return false;
  const status = spawnSync('git', ['-C', wtPath, 'submodule', 'status', '--recursive'], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (status.status !== 0) return true;
  if (status.stdout) {
    for (const line of status.stdout.split('\n')) {
      if (line.startsWith('+') || line.startsWith('U')) return true;
    }
  }
  for (const subPath of subPaths) {
    const subDir = path.join(wtPath, subPath);
    try {
      if (fs.existsSync(path.join(subDir, '.git'))) {
        if (isDirty(subDir) || hasDirtySubmodule(subDir, submodulePaths(subDir))) return true;
      } else if (fs.existsSync(subDir) && fs.readdirSync(subDir).length > 0) {
        return true;
      }
    } catch {
      return true;
    }
  }
  return false;
}

function worktrees(root: string): Worktree[] {
  const output = git(root, ['worktree', 'list', '--porcelain']);
  const result: Worktree[] = [];
  let current: Worktree | null = null;
  for (const line of output.split('\n')) {
    if (line.startsWith('worktree ')) {
      if (current) result.push(current);
      current = {
        path: line.slice('worktree '.length),
        branch: null,
        prunable: false,
        locked: false,
        isPrimary: result.length === 0,
      };
    } else if (current && line.startsWith('branch refs/heads/')) {
      current.branch = line.slice('branch refs/heads/'.length);
    } else if (current && (line === 'prunable' || line.startsWith('prunable '))) {
      current.prunable = true;
    } else if (current && (line === 'locked' || line.startsWith('locked '))) {
      current.locked = true;
    }
  }
  if (current) result.push(current);
  return result;
}

function ancestor(root: string, featureRef: string, mergedRef: string): boolean {
  const result = spawnSync('git', ['-C', root, 'merge-base', '--is-ancestor', featureRef, mergedRef], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (result.status === 0) return true;
  if (result.status === 1) return false;
  throw new Error(`Git merge verification failed: ${(result.stderr || '').trim() || `exit ${result.status}`}`);
}

function verifyEvidence(root: string, featureRef: string | undefined, mergedRef: string | undefined, confirmed: boolean): 'ancestor' | 'explicit-confirmation' {
  if (confirmed) return 'explicit-confirmation';
  if (!featureRef || !mergedRef) throw new Error('Merged evidence is required: provide --feature-ref and --merged-ref, or --confirm-merged');
  assertRef(featureRef, 'feature ref');
  assertRef(mergedRef, 'merged ref');
  if (!ancestor(root, featureRef, mergedRef)) {
    throw new Error(`Feature ref ${featureRef} is not verified as merged into ${mergedRef}`);
  }
  return 'ancestor';
}

function archiveIfRequested(
  target: string,
  groups: string[] | undefined,
  dryRun: boolean,
): ReturnType<typeof archiveGroups> | undefined {
  if (!groups?.length) return undefined;
  return archiveGroups(queueRoot(target), groups, { dryRun });
}

function worktreeCleanup(options: CleanupOptions, cwd: string): CleanupResult {
  const target = repositoryFor(cwd, options.target);
  const worktreePath = realPath(path.resolve(cwd, options.worktree!));
  const record = worktrees(target).find(entry => realPath(entry.path) === worktreePath);
  if (!record || !record.branch) throw new Error(`Path is not a registered worktree with a local branch: ${options.worktree}`);
  if (worktreePath === realPath(target)) throw new Error('The target repository worktree cannot be removed');
  if (!fs.existsSync(worktreePath) || !fs.statSync(worktreePath).isDirectory()) throw new Error(`Worktree directory is not available: ${worktreePath}`);
  if (isDirty(worktreePath)) throw new Error(`Worktree has uncommitted changes: ${worktreePath}`);

  const base = assertRef(options.base ?? '', 'base branch');
  if (record.branch === base) throw new Error(`The base branch ${base} cannot be removed as cleanup work`);
  const evidence = verifyEvidence(target, record.branch, options.mergedRef, options.confirmMerged === true);
  const baseInfo: CleanupResult = {
    status: 'success',
    mode: 'worktree',
    dryRun: options.dryRun === true,
    target,
    branch: record.branch,
    worktree: worktreePath,
    base,
    evidence,
    message: options.dryRun ? `Would remove worktree ${worktreePath} and local branch ${record.branch}` : `Removed worktree ${worktreePath} and local branch ${record.branch}`,
  };
  if (options.dryRun) {
    baseInfo.archive = archiveIfRequested(target, options.archiveGroup, true);
    return baseInfo;
  }

  git(target, ['worktree', 'remove', worktreePath]);
  try {
    git(target, ['branch', '-d', record.branch]);
  } catch (error) {
    return {
      ...baseInfo,
      status: 'partial',
      message: `Removed worktree ${worktreePath}, but local branch ${record.branch} remains: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
  try {
    baseInfo.archive = archiveIfRequested(target, options.archiveGroup, false);
    return baseInfo;
  } catch (error) {
    return {
      ...baseInfo,
      status: 'partial',
      message: `Git cleanup completed, but queue archival failed: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

function directCleanup(options: CleanupOptions, cwd: string): CleanupResult {
  const target = repositoryFor(cwd, options.target);
  const base = assertRef(options.base ?? '', 'base branch');
  const remote = assertRemote(options.remote ?? 'origin');
  if (isDirty(target)) throw new Error(`Direct checkout has uncommitted changes: ${target}`);
  const current = git(target, ['symbolic-ref', '--quiet', '--short', 'HEAD']);
  if (current !== base) throw new Error(`Direct checkout is on ${current}, not the base branch ${base}`);
  let fetched = false;
  if (!options.dryRun && options.confirmMerged !== true) {
    if (!options.featureRef || !options.mergedRef) {
      throw new Error('Merged evidence is required: provide --feature-ref and --merged-ref, or --confirm-merged');
    }
    assertRef(options.featureRef, 'feature ref');
    assertRef(options.mergedRef, 'merged ref');
    git(target, ['fetch', '--no-tags', remote, base]);
    fetched = true;
  }
  const evidence = verifyEvidence(target, options.featureRef, options.mergedRef, options.confirmMerged === true);
  const result: CleanupResult = {
    status: 'success',
    mode: 'direct',
    dryRun: options.dryRun === true,
    target,
    branch: current,
    base,
    evidence,
    message: options.dryRun ? `Would fast-forward ${base} from ${remote}/${base}` : `Fast-forwarded ${base} from ${remote}/${base}`,
  };
  if (options.dryRun) {
    result.archive = archiveIfRequested(target, options.archiveGroup, true);
    return result;
  }

  try {
    if (!fetched) git(target, ['fetch', '--no-tags', remote, base]);
    git(target, ['merge', '--ff-only', `${remote}/${base}`]);
  } catch (error) {
    return {
      ...result,
      status: 'error',
      message: `Direct base synchronization failed without reset or force update: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
  try {
    result.archive = archiveIfRequested(target, options.archiveGroup, false);
    return result;
  } catch (error) {
    return {
      ...result,
      status: 'partial',
      message: `Direct base synchronization completed, but queue archival failed: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

const PROTECTED_BRANCHES = new Set(['main', 'master', 'dev', 'develop', 'development', 'staging']);

function hasLocalBranch(root: string, branch: string): boolean {
  const result = spawnSync('git', ['-C', root, 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], {
    encoding: 'utf8',
    stdio: ['ignore', 'ignore', 'ignore'],
  });
  return result.status === 0;
}

function resolveInventoryBase(root: string, explicitBase?: string): string | null {
  if (explicitBase) {
    const base = assertRef(explicitBase, 'base branch');
    if (!hasLocalBranch(root, base)) {
      throw new Error(`Base branch ${base} not found in ${root}`);
    }
    return base;
  }
  for (const candidate of ['main', 'master', 'dev', 'develop']) {
    if (hasLocalBranch(root, candidate)) return candidate;
  }
  return null;
}

function gitCommonDir(root: string): string | null {
  const result = spawnSync('git', ['-C', root, 'rev-parse', '--git-common-dir'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (result.status !== 0 || !result.stdout.trim()) return null;
  return realPath(path.resolve(root, result.stdout.trim()));
}

function inventoryRepositories(cwd: string, target?: string): Array<{ name: string; root: string }> {
  if (target) {
    const root = realPath(repositoryFor(cwd, target));
    return [{ name: path.basename(root), root }];
  }
  const { workspace } = locateWorkspace(cwd);
  const workspaceRoot = realPath(workspace);
  const seen = new Set<string>();
  const seenCommonDirs = new Set<string>();
  const repos: Array<{ name: string; root: string }> = [];
  const addRepo = (name: string, dir: string) => {
    const resolved = realPath(dir);
    if (!isGitRepository(resolved)) return;
    const primary = worktrees(resolved)[0]?.path;
    const primaryReal = primary ? realPath(primary) : resolved;
    const primaryRel = toPosixPath(path.relative(workspaceRoot, primaryReal));
    const usePrimary = primaryReal !== resolved
      && isGitRepository(primaryReal)
      && insideWorkspace(workspaceRoot, primaryRel)
      && !isExcludedWorkspacePath(primaryRel);
    const targetRoot = usePrimary ? primaryReal : resolved;
    const targetName = usePrimary ? primaryRel : name;
    if (seen.has(targetRoot)) return;
    const commonDir = gitCommonDir(targetRoot);
    if (commonDir && seenCommonDirs.has(commonDir)) return;
    seen.add(targetRoot);
    if (commonDir) seenCommonDirs.add(commonDir);
    repos.push({ name: targetName, root: targetRoot });
  };
  addRepo('workspace', workspaceRoot);
  for (const repo of configuredRepositories(workspace)) {
    addRepo(repo.name, repo.absolutePath);
  }
  for (const relPath of discoverWorkspaceRepositories(workspaceRoot)) {
    addRepo(relPath, path.join(workspaceRoot, relPath));
  }
  for (let i = 0; i < repos.length; i++) {
    const subPaths = submodulePaths(repos[i].root);
    if (!subPaths) continue;
    for (const subPath of subPaths) {
      const subDir = path.join(repos[i].root, subPath);
      const wsRel = toPosixPath(path.relative(workspaceRoot, subDir));
      if (insideWorkspace(workspaceRoot, wsRel) && !isExcludedWorkspacePath(wsRel)) {
        addRepo(wsRel, subDir);
      }
    }
  }
  if (repos.length === 0) {
    const root = realPath(repositoryFor(cwd, undefined));
    repos.push({ name: path.basename(root), root });
  }
  return repos;
}

function worktreeReason(entry: Omit<WorktreeInventoryEntry, 'reason'>, base: string | null): string {
  if (entry.isCurrent) return 'current or primary repository checkout';
  if (entry.prunable) return 'worktree directory is missing or prunable';
  if (entry.locked) return 'worktree is locked';
  if (entry.protected) return `protected branch (${entry.branch})`;
  if (!entry.clean) return 'dirty working tree (uncommitted, untracked, or ignored files)';
  if (entry.hasSubmodules) return 'worktree contains submodules';
  if (!entry.branch) return 'detached HEAD';
  if (!base) return 'base branch not found for merge verification';
  if (!entry.merged) return `not merged into ${base}`;
  return `clean and merged into ${base}`;
}

function inventoryWorktrees(options: CleanupOptions, cwd: string): CleanupResult {
  const repos = inventoryRepositories(cwd, options.target);
  let invokingRoot: string | null = null;
  try {
    invokingRoot = realPath(gitToplevel(cwd));
  } catch {
    invokingRoot = null;
  }
  const inventory: RepositoryWorktreeInventory[] = repos.map(({ name, root }) => {
    const base = resolveInventoryBase(root, options.base);
    const entries = worktrees(root).map((entry): WorktreeInventoryEntry => {
      const wtPath = realPath(entry.path);
      const isCurrent = wtPath === root || entry.isPrimary || (invokingRoot !== null && wtPath === invokingRoot);
      const dirExists = fs.existsSync(wtPath) && fs.statSync(wtPath).isDirectory();
      const prunable = entry.prunable || !dirExists || !isWorktreeRoot(wtPath);
      const locked = entry.locked;
      const isProtected = entry.branch !== null && (PROTECTED_BRANCHES.has(entry.branch) || (base !== null && entry.branch === base));
      const subPaths = prunable ? [] : submodulePaths(wtPath);
      const hasSubmodules = subPaths === null || subPaths.length > 0;
      const clean = !prunable && !isDirty(wtPath) && !hasDirtySubmodule(wtPath, subPaths);
      const merged = entry.branch !== null && base !== null && entry.branch !== base
        && ancestor(root, `refs/heads/${entry.branch}`, `refs/heads/${base}`);
      const eligibleForDeletion = !isCurrent && !prunable && !locked && !hasSubmodules && !isProtected && clean && merged;
      const baseEntry = {
        path: wtPath,
        branch: entry.branch,
        isCurrent,
        prunable,
        locked,
        hasSubmodules,
        protected: isProtected,
        clean,
        merged,
        eligibleForDeletion,
      };
      return { ...baseEntry, reason: worktreeReason(baseEntry, base) };
    });
    return { repository: name, root, base, worktrees: entries };
  });

  const total = inventory.reduce((sum, repo) => sum + repo.worktrees.length, 0);
  const eligible = inventory.reduce((sum, repo) => sum + repo.worktrees.filter(wt => wt.eligibleForDeletion).length, 0);
  return {
    status: 'success',
    mode: 'inventory',
    dryRun: true,
    target: options.target ? path.resolve(cwd, options.target) : null,
    base: options.base,
    inventory,
    message: `Inventoried ${total} worktree(s) across ${inventory.length} repository(ies); ${eligible} clean & merged worktree(s) ready to delete.`,
  };
}

export function cleanup(options: CleanupOptions, cwd = process.cwd()): CleanupResult {
  try {
    if (options.inventory) return inventoryWorktrees(options, cwd);
    if (!options.base) throw new Error('Base branch is required: provide --base <branch>');
    if (options.worktree && options.target && realPath(path.resolve(cwd, options.target)) === realPath(path.resolve(cwd, options.worktree))) {
      throw new Error('Target repository and worktree must be different paths');
    }
    return options.worktree ? worktreeCleanup(options, cwd) : directCleanup(options, cwd);
  } catch (error) {
    return {
      status: 'error',
      mode: options.inventory ? 'inventory' : options.worktree ? 'worktree' : 'direct',
      dryRun: options.dryRun === true,
      target: options.target ? path.resolve(cwd, options.target) : null,
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

export function runCleanup(options: CleanupOptions, cwd = process.cwd()): CleanupResult {
  const result = cleanup(options, cwd);
  if (options.json) {
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } else if (result.status === 'error' || result.status === 'partial') {
    process.stderr.write(`Cleanup ${result.status}: ${result.message}\n`);
  } else {
    process.stdout.write(`${result.message}\n`);
    if (result.mode === 'inventory' && result.inventory) {
      for (const repo of result.inventory) {
        process.stdout.write(`\n[${repo.repository}] ${repo.root} (base: ${repo.base ?? 'none'})\n`);
        for (const wt of repo.worktrees) {
          const tag = wt.eligibleForDeletion ? 'READY TO DELETE' : 'KEEP';
          process.stdout.write(`  - [${tag}] ${wt.path} (${wt.branch ?? 'detached'}) — ${wt.reason}\n`);
        }
      }
    }
  }
  if (result.status !== 'success') process.exitCode = 1;
  return result;
}
