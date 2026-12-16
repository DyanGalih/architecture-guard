import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { parse, stringify } from 'yaml';
import { cleanup } from './cli/cleanup';

function git(cwd: string, ...args: string[]) {
  return execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function repo(prefix = 'ag-cleanup-') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  git(root, 'init', '-b', 'main');
  git(root, 'config', 'user.email', 'test@example.com');
  git(root, 'config', 'user.name', 'Test User');
  fs.writeFileSync(path.join(root, 'README.md'), 'initial\n');
  git(root, 'add', 'README.md');
  git(root, 'commit', '-m', 'initial');
  return root;
}

function mergeableWorktree() {
  const root = repo();
  const worktree = `${root}-worktree`;
  git(root, 'worktree', 'add', '-b', 'feat/merged', worktree);
  fs.writeFileSync(path.join(worktree, 'feature.txt'), 'feature\n');
  git(worktree, 'add', 'feature.txt');
  git(worktree, 'commit', '-m', 'feature');
  git(root, 'merge', '--ff-only', 'feat/merged');
  return { root, worktree };
}

function cleanupRoot(root: string) {
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(`${root}-worktree`, { recursive: true, force: true });
}

test('removes a clean registered worktree and merged local branch', () => {
  const { root, worktree } = mergeableWorktree();
  try {
    const result = cleanup({
      target: root,
      worktree,
      base: 'main',
      mergedRef: 'main',
    });

    assert.equal(result.status, 'success');
    assert.equal(fs.existsSync(worktree), false);
    assert.throws(() => git(root, 'show-ref', '--verify', 'refs/heads/feat/merged'));
    assert.match(git(root, 'branch', '--show-current'), /^main$/);
  } finally {
    cleanupRoot(root);
  }
});

test('dry-run leaves a clean merged worktree and branch untouched', () => {
  const { root, worktree } = mergeableWorktree();
  try {
    const result = cleanup({
      target: root,
      worktree,
      base: 'main',
      mergedRef: 'main',
      dryRun: true,
    });

    assert.equal(result.status, 'success');
    assert.equal(result.dryRun, true);
    assert.equal(fs.existsSync(worktree), true);
    assert.match(git(root, 'show-ref', '--verify', 'refs/heads/feat/merged'), /feat\/merged/);
  } finally {
    cleanupRoot(root);
  }
});

test('refuses a dirty worktree before removing it', () => {
  const { root, worktree } = mergeableWorktree();
  try {
    fs.writeFileSync(path.join(worktree, 'uncommitted.txt'), 'keep\n');
    const result = cleanup({
      target: root,
      worktree,
      base: 'main',
      mergedRef: 'main',
    });

    assert.equal(result.status, 'error');
    assert.match(result.message, /uncommitted changes/);
    assert.equal(fs.existsSync(path.join(worktree, 'uncommitted.txt')), true);
    assert.match(git(root, 'show-ref', '--verify', 'refs/heads/feat/merged'), /feat\/merged/);
  } finally {
    cleanupRoot(root);
  }
});

test('refuses an ignored file before removing its worktree', () => {
  const { root, worktree } = mergeableWorktree();
  try {
    fs.writeFileSync(path.join(worktree, '.gitignore'), 'ignored.txt\n');
    git(worktree, 'add', '.gitignore');
    git(worktree, 'commit', '-m', 'ignore generated file');
    fs.writeFileSync(path.join(worktree, 'ignored.txt'), 'keep\n');
    const result = cleanup({
      target: root,
      worktree,
      base: 'main',
      mergedRef: 'main',
    });

    assert.equal(result.status, 'error');
    assert.match(result.message, /uncommitted changes/);
    assert.equal(fs.existsSync(path.join(worktree, 'ignored.txt')), true);
    assert.match(git(root, 'show-ref', '--verify', 'refs/heads/feat/merged'), /feat\/merged/);
  } finally {
    cleanupRoot(root);
  }
});

test('refuses an unverified worktree before mutation', () => {
  const root = repo();
  const worktree = `${root}-worktree`;
  git(root, 'worktree', 'add', '-b', 'feat/unmerged', worktree);
  try {
    fs.writeFileSync(path.join(worktree, 'feature.txt'), 'unmerged\n');
    git(worktree, 'add', 'feature.txt');
    git(worktree, 'commit', '-m', 'unmerged');
    const result = cleanup({
      target: root,
      worktree,
      base: 'main',
      mergedRef: 'main',
    });

    assert.equal(result.status, 'error');
    assert.match(result.message, /not verified as merged/);
    assert.equal(fs.existsSync(worktree), true);
    assert.match(git(root, 'show-ref', '--verify', 'refs/heads/feat/unmerged'), /feat\/unmerged/);
  } finally {
    cleanupRoot(root);
  }
});

test('explicit confirmation can remove the worktree but preserves an unmerged branch when normal deletion refuses', () => {
  const root = repo();
  const worktree = `${root}-worktree`;
  git(root, 'worktree', 'add', '-b', 'feat/squashed', worktree);
  try {
    fs.writeFileSync(path.join(worktree, 'feature.txt'), 'squashed\n');
    git(worktree, 'add', 'feature.txt');
    git(worktree, 'commit', '-m', 'squashed source');
    const result = cleanup({
      target: root,
      worktree,
      base: 'main',
      confirmMerged: true,
    });

    assert.equal(result.status, 'partial');
    assert.equal(fs.existsSync(worktree), false);
    assert.match(git(root, 'show-ref', '--verify', 'refs/heads/feat/squashed'), /feat\/squashed/);
  } finally {
    cleanupRoot(root);
  }
});

test('refuses an unregistered or unsafe worktree path', () => {
  const root = repo();
  try {
    const result = cleanup({
      target: root,
      worktree: path.join(root, '..', 'not-registered'),
      base: 'main',
      confirmMerged: true,
    });

    assert.equal(result.status, 'error');
    assert.match(result.message, /registered worktree/);
  } finally {
    cleanupRoot(root);
  }
});

test('refuses to remove a registered worktree holding the named base branch', () => {
  const root = repo();
  const target = `${root}-target`;
  git(root, 'worktree', 'add', '-b', 'feat/cleanup', target);
  try {
    const result = cleanup({
      target,
      worktree: root,
      base: 'main',
      confirmMerged: true,
    });

    assert.equal(result.status, 'error');
    assert.match(result.message, /base branch main cannot be removed/);
    assert.equal(fs.existsSync(root), true);
    assert.match(git(target, 'show-ref', '--verify', 'refs/heads/main'), /main/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('direct mode fetches and fast-forwards only the named base branch', () => {
  const remote = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-cleanup-remote-'));
  const seed = repo('ag-cleanup-seed-');
  const client = `${seed}-client`;
  try {
    git(remote, 'init', '--bare', '-b', 'main');
    git(seed, 'remote', 'add', 'origin', remote);
    git(seed, 'push', '-u', 'origin', 'main');
    git(seed, 'clone', remote, client);
    git(client, 'config', 'user.email', 'test@example.com');
    git(client, 'config', 'user.name', 'Test User');
    fs.writeFileSync(path.join(seed, 'remote.txt'), 'remote\n');
    git(seed, 'add', 'remote.txt');
    git(seed, 'commit', '-m', 'remote update');
    git(seed, 'push', 'origin', 'main');
    const before = git(client, 'rev-parse', 'main');

    const result = cleanup({
      target: client,
      base: 'main',
      featureRef: 'main',
      mergedRef: 'main',
      remote: 'origin',
    });

    assert.equal(result.status, 'success');
    assert.notEqual(git(client, 'rev-parse', 'main'), before);
    assert.equal(fs.existsSync(path.join(client, 'remote.txt')), true);
    assert.equal(git(client, 'branch', '--show-current'), 'main');
  } finally {
    fs.rmSync(remote, { recursive: true, force: true });
    fs.rmSync(seed, { recursive: true, force: true });
    fs.rmSync(client, { recursive: true, force: true });
  }
});

test('direct mode refreshes remote merge evidence before checking ancestry', () => {
  const remote = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-cleanup-remote-'));
  const seed = repo('ag-cleanup-seed-');
  const client = `${seed}-client`;
  try {
    git(remote, 'init', '--bare', '-b', 'main');
    git(seed, 'remote', 'add', 'origin', remote);
    git(seed, 'push', '-u', 'origin', 'main');
    git(seed, 'clone', remote, client);
    git(client, 'config', 'user.email', 'test@example.com');
    git(client, 'config', 'user.name', 'Test User');
    git(seed, 'switch', '-c', 'feat/merged');
    fs.writeFileSync(path.join(seed, 'feature.txt'), 'feature\n');
    git(seed, 'add', 'feature.txt');
    git(seed, 'commit', '-m', 'feature');
    git(seed, 'push', '-u', 'origin', 'feat/merged');
    git(seed, 'switch', 'main');
    git(seed, 'merge', '--ff-only', 'feat/merged');
    git(seed, 'push', 'origin', 'main');
    git(client, 'fetch', 'origin', 'feat/merged');

    const result = cleanup({
      target: client,
      base: 'main',
      featureRef: 'origin/feat/merged',
      mergedRef: 'origin/main',
      remote: 'origin',
    });

    assert.equal(result.status, 'success');
    assert.equal(fs.existsSync(path.join(client, 'feature.txt')), true);
  } finally {
    fs.rmSync(remote, { recursive: true, force: true });
    fs.rmSync(seed, { recursive: true, force: true });
    fs.rmSync(client, { recursive: true, force: true });
  }
});

test('direct mode refuses dirty and non-base checkouts before fetching', () => {
  const root = repo();
  try {
    fs.writeFileSync(path.join(root, 'dirty.txt'), 'keep\n');
    const result = cleanup({
      target: root,
      base: 'main',
      featureRef: 'main',
      mergedRef: 'main',
    });

    assert.equal(result.status, 'error');
    assert.match(result.message, /uncommitted changes/);
    assert.equal(git(root, 'rev-parse', 'HEAD'), git(root, 'rev-parse', 'main'));
  } finally {
    cleanupRoot(root);
  }
});

test('direct mode refuses a diverged base without changing the local base', () => {
  const remote = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-cleanup-remote-'));
  const seed = repo('ag-cleanup-seed-');
  const client = `${seed}-client`;
  try {
    git(remote, 'init', '--bare', '-b', 'main');
    git(seed, 'remote', 'add', 'origin', remote);
    git(seed, 'push', '-u', 'origin', 'main');
    git(seed, 'clone', remote, client);
    git(client, 'config', 'user.email', 'test@example.com');
    git(client, 'config', 'user.name', 'Test User');
    fs.writeFileSync(path.join(seed, 'remote.txt'), 'remote\n');
    git(seed, 'add', 'remote.txt');
    git(seed, 'commit', '-m', 'remote update');
    git(seed, 'push', 'origin', 'main');
    fs.writeFileSync(path.join(client, 'local.txt'), 'local\n');
    git(client, 'add', 'local.txt');
    git(client, 'commit', '-m', 'local divergence');
    const before = git(client, 'rev-parse', 'HEAD');

    const result = cleanup({
      target: client,
      base: 'main',
      featureRef: 'main',
      mergedRef: 'main',
      remote: 'origin',
    });

    assert.equal(result.status, 'error');
    assert.match(result.message, /fast-forward|synchronization failed/i);
    assert.equal(git(client, 'rev-parse', 'HEAD'), before);
    assert.equal(git(client, 'branch', '--show-current'), 'main');
  } finally {
    fs.rmSync(remote, { recursive: true, force: true });
    fs.rmSync(seed, { recursive: true, force: true });
    fs.rmSync(client, { recursive: true, force: true });
  }
});

test('invalid refs are rejected before any Git mutation', () => {
  const root = repo();
  try {
    const result = cleanup({
      target: root,
      base: '../main',
      featureRef: 'main',
      mergedRef: 'main',
    });

    assert.equal(result.status, 'error');
    assert.match(result.message, /Invalid base branch/);
  } finally {
    cleanupRoot(root);
  }
});

test('archives an explicitly named merged queue group after Git cleanup', () => {
  const { root, worktree } = mergeableWorktree();
  try {
    fs.mkdirSync(path.join(root, '.architecture-guard', 'queue'), { recursive: true });
    fs.writeFileSync(path.join(root, '.architecture-guard', 'config.yml'), 'adapter: openspec\n');
    fs.writeFileSync(path.join(root, '.architecture-guard', 'queue.yml'), stringify({
      groups: [{
        id: 'merged',
        state: 'published',
        pr: 'https://example.test/pr/1',
        items: [{ id: 'STORY-1', type: 'story', priority: 'high' }],
      }],
    }));
    fs.writeFileSync(path.join(root, '.architecture-guard', 'queue', 'merged.discovery.md'), '# merged\n');

    const result = cleanup({
      target: root,
      worktree,
      base: 'main',
      mergedRef: 'main',
      archiveGroup: ['merged'],
    });

    assert.equal(result.status, 'success');
    const queue = parse(fs.readFileSync(path.join(root, '.architecture-guard', 'queue.yml'), 'utf8'));
    assert.deepEqual(queue.groups, []);
    assert.deepEqual(queue.archived[0].items, ['STORY-1']);
    assert.equal(fs.existsSync(path.join(root, '.architecture-guard', 'queue', 'archive', 'merged.discovery.md')), true);
  } finally {
    cleanupRoot(root);
  }
});

test('reports partial cleanup and preserves queue history when archive fails', () => {
  const { root, worktree } = mergeableWorktree();
  try {
    fs.mkdirSync(path.join(root, '.architecture-guard', 'queue'), { recursive: true });
    fs.writeFileSync(path.join(root, '.architecture-guard', 'config.yml'), 'adapter: openspec\n');
    fs.writeFileSync(path.join(root, '.architecture-guard', 'queue.yml'), stringify({ groups: [{ id: 'merged', state: 'published' }] }));

    const result = cleanup({
      target: root,
      worktree,
      base: 'main',
      mergedRef: 'main',
      archiveGroup: ['missing'],
    });

    assert.equal(result.status, 'partial');
    assert.equal(fs.existsSync(worktree), false);
    const queue = parse(fs.readFileSync(path.join(root, '.architecture-guard', 'queue.yml'), 'utf8'));
    assert.deepEqual(queue.groups.map((group: { id: string }) => group.id), ['merged']);
  } finally {
    cleanupRoot(root);
  }
});

test('inventories all registered worktrees and marks only clean merged ones eligible for deletion', () => {
  const { root, worktree: mergedWt } = mergeableWorktree();
  const dirtyWt = `${root}-dirty`;
  const unmergedWt = `${root}-unmerged`;
  const prunableWt = `${root}-prunable`;
  try {
    git(root, 'worktree', 'add', '-b', 'feat/dirty-merged', dirtyWt);
    fs.writeFileSync(path.join(dirtyWt, '.gitignore'), '.env\n');
    git(dirtyWt, 'add', '.gitignore');
    git(dirtyWt, 'commit', '-m', 'ignore env');
    git(root, 'merge', '--ff-only', 'feat/dirty-merged');
    fs.writeFileSync(path.join(dirtyWt, '.env'), 'SECRET=1\n');

    git(root, 'worktree', 'add', '-b', 'feat/unmerged', unmergedWt);
    fs.writeFileSync(path.join(unmergedWt, 'wip.txt'), 'wip\n');
    git(unmergedWt, 'add', 'wip.txt');
    git(unmergedWt, 'commit', '-m', 'wip');

    git(root, 'worktree', 'add', '-b', 'feat/prunable', prunableWt);
    fs.rmSync(prunableWt, { recursive: true, force: true });

    const result = cleanup({ target: root, inventory: true });
    assert.equal(result.status, 'success');
    assert.equal(result.mode, 'inventory');
    assert.equal(result.inventory?.length, 1);

    const entries = result.inventory![0].worktrees;
    const byBranch = new Map(entries.map(entry => [entry.branch, entry]));
    const mainEntry = entries.find(entry => entry.isCurrent);
    assert.ok(mainEntry);
    assert.equal(mainEntry.protected, true);
    assert.equal(mainEntry.eligibleForDeletion, false);

    const mergedEntry = byBranch.get('feat/merged');
    assert.ok(mergedEntry);
    assert.equal(mergedEntry.clean, true);
    assert.equal(mergedEntry.merged, true);
    assert.equal(mergedEntry.eligibleForDeletion, true);

    const dirtyEntry = byBranch.get('feat/dirty-merged');
    assert.ok(dirtyEntry);
    assert.equal(dirtyEntry.clean, false);
    assert.equal(dirtyEntry.merged, true);
    assert.equal(dirtyEntry.eligibleForDeletion, false);

    const unmergedEntry = byBranch.get('feat/unmerged');
    assert.ok(unmergedEntry);
    assert.equal(unmergedEntry.clean, true);
    assert.equal(unmergedEntry.merged, false);
    assert.equal(unmergedEntry.eligibleForDeletion, false);

    const prunableEntry = byBranch.get('feat/prunable');
    assert.ok(prunableEntry);
    assert.equal(prunableEntry.prunable, true);
    assert.equal(prunableEntry.eligibleForDeletion, false);
  } finally {
    cleanupRoot(root);
    fs.rmSync(dirtyWt, { recursive: true, force: true });
    fs.rmSync(unmergedWt, { recursive: true, force: true });
    fs.rmSync(prunableWt, { recursive: true, force: true });
  }
});

test('inventories workspace and configured repositories automatically when target is omitted', () => {
  const workspace = repo('ag-ws-');
  const appRepo = path.join(workspace, 'src');
  const appWt = `${workspace}-app-wt`;
  try {
    fs.mkdirSync(path.join(workspace, '.architecture-guard'), { recursive: true });
    fs.writeFileSync(path.join(workspace, '.architecture-guard', 'config.yml'), stringify({
      adapter: 'openspec',
      repositories: [{ name: 'app', path: 'src', roles: ['code'] }],
    }));

    fs.mkdirSync(appRepo, { recursive: true });
    git(appRepo, 'init', '-b', 'main');
    git(appRepo, 'config', 'user.email', 'test@example.com');
    git(appRepo, 'config', 'user.name', 'Test User');
    fs.writeFileSync(path.join(appRepo, 'index.ts'), 'export {};\n');
    git(appRepo, 'add', 'index.ts');
    git(appRepo, 'commit', '-m', 'init app');

    git(appRepo, 'worktree', 'add', '-b', 'feat/app-done', appWt);
    fs.writeFileSync(path.join(appWt, 'done.ts'), 'export const done = true;\n');
    git(appWt, 'add', 'done.ts');
    git(appWt, 'commit', '-m', 'done');
    git(appRepo, 'merge', '--ff-only', 'feat/app-done');

    const result = cleanup({ inventory: true }, workspace);
    assert.equal(result.status, 'success');
    assert.equal(result.inventory?.length, 2);
    const appInventory = result.inventory!.find(item => item.repository === 'app');
    assert.ok(appInventory);
    const eligible = appInventory.worktrees.filter(wt => wt.eligibleForDeletion);
    assert.equal(eligible.length, 1);
    assert.equal(eligible[0].branch, 'feat/app-done');
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
    fs.rmSync(appWt, { recursive: true, force: true });
  }
});

test('inventory qualifies refs/heads, excludes locked/prunable-recreated/primary checkouts', () => {
  const { root, worktree: mergedWt } = mergeableWorktree();
  const tagCollisionWt = `${root}-tag-collision`;
  const lockedWt = `${root}-locked`;
  const recreatedWt = `${root}-recreated`;
  try {
    // 1. Tag with same name as unmerged branch at main
    git(root, 'worktree', 'add', '-b', 'feat/tag-collision', tagCollisionWt);
    fs.writeFileSync(path.join(tagCollisionWt, 'unmerged.txt'), 'unmerged\n');
    git(tagCollisionWt, 'add', 'unmerged.txt');
    git(tagCollisionWt, 'commit', '-m', 'unmerged commit');
    git(root, 'tag', 'feat/tag-collision', 'main');

    // 2. Clean merged locked worktree
    git(root, 'worktree', 'add', '-b', 'feat/locked', lockedWt);
    fs.writeFileSync(path.join(lockedWt, 'locked.txt'), 'locked\n');
    git(lockedWt, 'add', 'locked.txt');
    git(lockedWt, 'commit', '-m', 'locked commit');
    git(root, 'merge', '--ff-only', 'feat/locked');
    git(root, 'worktree', 'lock', lockedWt);

    // 3. Prunable worktree whose directory was recreated empty
    git(root, 'worktree', 'add', '-b', 'feat/recreated', recreatedWt);
    fs.rmSync(recreatedWt, { recursive: true, force: true });
    fs.mkdirSync(recreatedWt, { recursive: true });

    // 4. Invoke from linked worktree as target: primary checkout must still stay ineligible
    const result = cleanup({ target: mergedWt, inventory: true });
    assert.equal(result.status, 'success');
    const entries = result.inventory![0].worktrees;
    const byBranch = new Map(entries.map(entry => [entry.branch, entry]));

    const primaryEntry = byBranch.get('main');
    assert.ok(primaryEntry);
    assert.equal(primaryEntry.isCurrent, true);
    assert.equal(primaryEntry.eligibleForDeletion, false);

    const tagEntry = byBranch.get('feat/tag-collision');
    assert.ok(tagEntry);
    assert.equal(tagEntry.merged, false);
    assert.equal(tagEntry.eligibleForDeletion, false);

    const lockedEntry = byBranch.get('feat/locked');
    assert.ok(lockedEntry);
    assert.equal(lockedEntry.locked, true);
    assert.equal(lockedEntry.eligibleForDeletion, false);

    const recreatedEntry = byBranch.get('feat/recreated');
    assert.ok(recreatedEntry);
    assert.equal(recreatedEntry.prunable, true);
    assert.equal(recreatedEntry.eligibleForDeletion, false);

    // 5. Invoke from linked worktree while targeting primary checkout: invoking worktree must stay ineligible
    const fromLinked = cleanup({ target: root, inventory: true }, mergedWt);
    assert.equal(fromLinked.status, 'success');
    const linkedEntry = fromLinked.inventory![0].worktrees.find(entry => entry.branch === 'feat/merged');
    assert.ok(linkedEntry);
    assert.equal(linkedEntry.isCurrent, true);
    assert.equal(linkedEntry.eligibleForDeletion, false);

    // 6. Submodule checked out at a different commit with ignore=all must still be marked dirty
    const subRepo = repo('ag-sub-');
    const subWt = `${root}-sub-wt`;
    try {
      fs.writeFileSync(path.join(subRepo, 'sub.txt'), 'v2\n');
      git(subRepo, 'add', 'sub.txt');
      git(subRepo, 'commit', '-m', 'sub v2');

      git(root, 'worktree', 'add', '-b', 'feat/sub-mismatch', subWt);
      git(subWt, '-c', 'protocol.file.allow=always', 'submodule', 'add', subRepo, 'sub');
      git(subWt, 'config', 'submodule.sub.ignore', 'all');
      git(subWt, 'commit', '-m', 'add submodule');
      git(root, 'merge', '--ff-only', 'feat/sub-mismatch');

      git(path.join(subWt, 'sub'), 'checkout', 'HEAD~1');
      const subResult = cleanup({ target: root, inventory: true });
      assert.equal(subResult.status, 'success');
      const subEntry = subResult.inventory![0].worktrees.find(entry => entry.branch === 'feat/sub-mismatch');
      assert.ok(subEntry);
      assert.equal(subEntry.clean, false);
      assert.equal(subEntry.eligibleForDeletion, false);

      // 7. Uninitialized submodule directory with parenthesized suffix and local files must be marked dirty,
      // and clean merged worktrees containing submodules must stay ineligible for deletion
      const uninitWt = `${root}-uninit-sub-wt`;
      const parenWt = `${root}-paren-sub-wt`;
      try {
        git(root, 'worktree', 'add', '-b', 'feat/paren-sub', parenWt);
        git(parenWt, '-c', 'protocol.file.allow=always', 'submodule', 'add', subRepo, 'sub (legacy)');
        git(parenWt, 'commit', '-m', 'add parenthesized submodule');
        git(root, 'merge', '--ff-only', 'feat/paren-sub');

        const cleanSubResult = cleanup({ target: root, inventory: true });
        const cleanSubEntry = cleanSubResult.inventory![0].worktrees.find(entry => entry.branch === 'feat/paren-sub');
        assert.ok(cleanSubEntry);
        assert.equal(cleanSubEntry.clean, true);
        assert.equal(cleanSubEntry.hasSubmodules, true);
        assert.equal(cleanSubEntry.eligibleForDeletion, false);

        git(root, 'worktree', 'add', '-b', 'feat/uninit-sub', uninitWt, 'feat/paren-sub');
        fs.mkdirSync(path.join(uninitWt, 'sub (legacy)'), { recursive: true });
        fs.writeFileSync(path.join(uninitWt, 'sub (legacy)', '.env'), 'SECRET=1\n');
        const uninitResult = cleanup({ target: root, inventory: true });
        assert.equal(uninitResult.status, 'success');
        const uninitEntry = uninitResult.inventory![0].worktrees.find(entry => entry.branch === 'feat/uninit-sub');
        assert.ok(uninitEntry);
        assert.equal(uninitEntry.clean, false);
        assert.equal(uninitEntry.hasSubmodules, true);
        assert.equal(uninitEntry.eligibleForDeletion, false);

        // 8. Nested (grandchild) initialized submodule with ignored .env must be marked dirty
        const grandParentRepo = repo('ag-grandparent-sub-');
        const nestedWt = `${root}-nested-sub-wt`;
        try {
          git(grandParentRepo, '-c', 'protocol.file.allow=always', 'submodule', 'add', subRepo, 'leaf');
          git(grandParentRepo, 'commit', '-m', 'add leaf submodule');
          git(root, 'worktree', 'add', '-b', 'feat/nested-sub', nestedWt);
          git(nestedWt, '-c', 'protocol.file.allow=always', 'submodule', 'add', grandParentRepo, 'mid');
          git(nestedWt, '-c', 'protocol.file.allow=always', 'submodule', 'update', '--init', '--recursive');
          git(nestedWt, 'commit', '-m', 'add nested submodule');
          git(root, 'merge', '--ff-only', 'feat/nested-sub');
          fs.writeFileSync(path.join(nestedWt, 'mid', 'leaf', '.gitignore'), '.env\n');
          git(path.join(nestedWt, 'mid', 'leaf'), 'add', '.gitignore');
          fs.writeFileSync(path.join(nestedWt, 'mid', 'leaf', '.env'), 'SECRET=1\n');

          const nestedResult = cleanup({ target: root, inventory: true });
          const nestedEntry = nestedResult.inventory![0].worktrees.find(entry => entry.branch === 'feat/nested-sub');
          assert.ok(nestedEntry);
          assert.equal(nestedEntry.clean, false);
          assert.equal(nestedEntry.hasSubmodules, true);
          assert.equal(nestedEntry.eligibleForDeletion, false);
        } finally {
          fs.rmSync(grandParentRepo, { recursive: true, force: true });
          fs.rmSync(nestedWt, { recursive: true, force: true });
        }
      } finally {
        fs.rmSync(uninitWt, { recursive: true, force: true });
        fs.rmSync(parenWt, { recursive: true, force: true });
      }
    } finally {
      fs.rmSync(subRepo, { recursive: true, force: true });
      fs.rmSync(subWt, { recursive: true, force: true });
    }
  } finally {
    try {
      git(root, 'worktree', 'unlock', lockedWt);
    } catch {
      // ignore if already unlocked
    }
    cleanupRoot(root);
    fs.rmSync(tagCollisionWt, { recursive: true, force: true });
    fs.rmSync(lockedWt, { recursive: true, force: true });
    fs.rmSync(recreatedWt, { recursive: true, force: true });
  }
});

test('cleanup inventory discovers local submodules, hierarchical nested repos, and dev base without origin', () => {
  const workspace = repo('ag-ws-multi-');
  const subOrigin = repo('ag-sub-src-');
  const subWt = `${workspace}-sub-wt`;
  const nestedWt = `${workspace}-nested-wt`;
  try {
    fs.mkdirSync(path.join(workspace, '.architecture-guard'), { recursive: true });
    fs.writeFileSync(path.join(workspace, '.architecture-guard', 'config.yml'), 'adapter: openspec\n');

    // Prepare submodule source repo using local `dev` branch (no `main`/`master`)
    git(subOrigin, 'branch', '-m', 'dev');
    fs.writeFileSync(path.join(subOrigin, 'lib.txt'), 'v1\n');
    git(subOrigin, 'add', 'lib.txt');
    git(subOrigin, 'commit', '-m', 'sub v1');

    // Add submodule inside workspace and create a linked worktree for the submodule
    git(workspace, '-c', 'protocol.file.allow=always', 'submodule', 'add', subOrigin, 'libs/sub');
    git(workspace, 'commit', '-m', 'add submodule');
    const subDir = path.join(workspace, 'libs', 'sub');
    git(subDir, 'config', 'user.name', 'Test');
    git(subDir, 'config', 'user.email', 'test@example.com');
    git(subDir, 'checkout', '-B', 'dev');
    git(subDir, 'worktree', 'add', '-b', 'feat/sub-merged', subWt);
    fs.writeFileSync(path.join(subWt, 'sub-feat.txt'), 'ok\n');
    git(subWt, 'add', 'sub-feat.txt');
    git(subWt, 'commit', '-m', 'sub feature');
    git(subDir, 'merge', '--ff-only', 'feat/sub-merged');

    // Create hierarchical nested git repo (depth 3) with its own linked worktree
    const nestedDir = path.join(workspace, 'services', 'nested', 'app');
    fs.mkdirSync(nestedDir, { recursive: true });
    git(nestedDir, 'init', '-b', 'main');
    git(nestedDir, 'config', 'user.name', 'Test');
    git(nestedDir, 'config', 'user.email', 'test@example.com');
    fs.writeFileSync(path.join(nestedDir, 'app.txt'), 'init\n');
    git(nestedDir, 'add', 'app.txt');
    git(nestedDir, 'commit', '-m', 'nested init');
    git(nestedDir, 'worktree', 'add', '-b', 'feat/nested-merged', nestedWt);
    fs.writeFileSync(path.join(nestedWt, 'feat.txt'), 'ok\n');
    git(nestedWt, 'add', 'feat.txt');
    git(nestedWt, 'commit', '-m', 'nested feature');
    git(nestedDir, 'merge', '--ff-only', 'feat/nested-merged');

    // Linked worktree placed inside workspace should not be double-counted as a separate repo
    git(workspace, 'worktree', 'add', '-b', 'feat/ws-inside', path.join(workspace, 'worktrees', 'ws-inside'));

    // Ignored directory with .git should be skipped, and submodule under excluded vendor/ should also be skipped
    const ignoredRepo = path.join(workspace, 'node_modules', 'ignored-pkg');
    fs.mkdirSync(ignoredRepo, { recursive: true });
    git(ignoredRepo, 'init', '-b', 'main');
    git(workspace, '-c', 'protocol.file.allow=always', 'submodule', 'add', subOrigin, 'vendor/dependency');
    git(workspace, 'commit', '-m', 'add vendor submodule');

    const result = cleanup({ inventory: true }, workspace);
    assert.equal(result.status, 'success');
    const repoNames = result.inventory!.map(entry => entry.repository);
    assert.ok(repoNames.includes('workspace'));
    assert.ok(repoNames.includes('libs/sub'));
    assert.ok(repoNames.includes('services/nested/app'));
    assert.ok(!repoNames.includes('worktrees/ws-inside'));
    assert.ok(!repoNames.includes('node_modules/ignored-pkg'));
    assert.ok(!repoNames.includes('vendor/dependency'));

    const subInv = result.inventory!.find(entry => entry.repository === 'libs/sub')!;
    assert.equal(subInv.base, 'dev');
    const subWtEntry = subInv.worktrees.find(entry => entry.branch === 'feat/sub-merged');
    assert.ok(subWtEntry);
    assert.equal(subWtEntry.merged, true);
    assert.equal(subWtEntry.eligibleForDeletion, true);

    const nestedInv = result.inventory!.find(entry => entry.repository === 'services/nested/app')!;
    const nestedWtEntry = nestedInv.worktrees.find(entry => entry.branch === 'feat/nested-merged');
    assert.ok(nestedWtEntry);
    assert.equal(nestedWtEntry.merged, true);
    assert.equal(nestedWtEntry.eligibleForDeletion, true);
  } finally {
    cleanupRoot(workspace);
    cleanupRoot(subOrigin);
    fs.rmSync(subWt, { recursive: true, force: true });
    fs.rmSync(nestedWt, { recursive: true, force: true });
  }
});
