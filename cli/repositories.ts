import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';

// A workspace is the directory holding `.architecture-guard/` (rules, constitutions, configuration, specifications).
// It may wrap application repositories with their own git history and origin, listed under `repositories` in
// `.architecture-guard/config.yml`. Without that key the workspace is the only repository.
export interface Repository {
  name: string;
  path: string;
  roles: string[];
  forge?: string;
  absolutePath: string;
}

export const REPOSITORY_NAME = /^[a-z0-9][a-z0-9._-]*$/i;
const SKIPPED_DIRECTORIES = new Set(['node_modules', 'vendor', 'dist', 'build']);
// Vendored, example and fixture checkouts are not application repositories of the workspace.
const SKIPPED_NAMES = /^(?:third[_-]?party|external|examples?|samples?|fixtures?|tests?|testdata|__tests__)$/i;

export function readWorkspaceConfig(workspace: string): any {
  const configPath = path.join(workspace, '.architecture-guard', 'config.yml');
  if (!fs.existsSync(configPath)) return null;
  try {
    return parse(fs.readFileSync(configPath, 'utf8'));
  } catch {
    return null;
  }
}

export function toPosixPath(value: string) {
  return value.split(path.sep).join('/').replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
}

// Raw entries as written, for validation; usable entries only from configuredRepositories().
export function rawRepositoryEntries(workspace: string): any[] {
  const value = readWorkspaceConfig(workspace)?.repositories;
  return Array.isArray(value) ? value : [];
}

// The real path with symlinks resolved; for a path that does not exist yet, the nearest existing ancestor is resolved
// and the remaining segments are appended, so a symlinked parent cannot escape either.
function canonicalPath(target: string) {
  const missing: string[] = [];
  let current = path.resolve(target);
  while (!fs.existsSync(current) && path.dirname(current) !== current) {
    missing.unshift(path.basename(current));
    current = path.dirname(current);
  }
  return path.join(fs.realpathSync(current), ...missing);
}

// Where `relative` really lands from `base`, resolved part by part the way the OS does: a symbolic link is followed
// before a later `..` is applied, so `hop/../x` with `hop` linked elsewhere lands beside the link's target, not in
// `base`. Parts that do not exist yet are appended as written, and once a `..` has removed them all, link checks
// resume. A symbolic link that does not resolve (its target is missing, or it loops) returns null: a path through
// it may land wherever that target is created later. A backslash separates parts only on Windows; on POSIX it is
// part of a file name.
function physicalPath(base: string, relative: string): string | null {
  const start = path.isAbsolute(relative) ? path.parse(relative).root : path.resolve(base);
  let current = fs.realpathSync(start);
  let missing = 0;
  const rest = path.isAbsolute(relative) ? relative.slice(start.length) : relative;
  for (const part of rest.split(process.platform === 'win32' ? /[\\/]/ : '/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      current = path.dirname(current);
      if (missing > 0) missing -= 1;
      continue;
    }
    current = path.join(current, part);
    if (missing > 0) {
      missing += 1;
      continue;
    }
    let stat: fs.Stats;
    try {
      stat = fs.lstatSync(current);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ELOOP') return null;
      missing = 1;
      continue;
    }
    if (!stat.isSymbolicLink()) continue;
    try {
      current = fs.realpathSync(current);
    } catch {
      return null;
    }
  }
  return current;
}

// Inside `parent` both where the OS lands, walking each part, and where consumers land after normalizing the path
// as text (configured repository paths are normalized before use), each with symbolic links resolved.
function resolvesInside(parent: string, base: string, relative: string) {
  const physical = physicalPath(base, relative);
  return physical !== null && contains(parent, physical) && contains(parent, canonicalPath(path.resolve(base, relative)));
}

function contains(parent: string, child: string) {
  const relative = path.relative(parent, child);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

// Inside both lexically and after resolving symlinks: a configured path such as `src` may be a symlink to a
// repository elsewhere, which git, hygiene and forge operations would otherwise follow outside the workspace.
export function insideWorkspace(workspace: string, repositoryPath: string) {
  const root = path.resolve(workspace);
  const target = path.resolve(root, repositoryPath);
  return contains(root, target) && resolvesInside(canonicalPath(root), root, repositoryPath);
}

// The git repository that holds a workspace-relative path: the nearest ancestor with `.git`, up to `root`, or null
// outside any repository.
export function owningGitRoot(root: string, relative: string): string | null {
  const top = path.resolve(root);
  for (let dir = path.dirname(path.resolve(top, relative)); ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, '.git'))) return dir;
    if (dir === top || path.dirname(dir) === dir) return null;
  }
}

// Whether an existing file stays inside the repository that holds it once symlinks are resolved. Git stores a
// symlink as its target path, so a reviewer of that repository cannot open a file it points to elsewhere.
export function resolvesInsideOwningRepository(root: string, relative: string) {
  const owner = owningGitRoot(root, relative) ?? path.resolve(root);
  return resolvesInside(canonicalPath(owner), root, relative);
}

// Usable entries: a valid name and a path inside the workspace; the first entry wins on a duplicate name or path
// (validate-setup reports duplicates).
export function configuredRepositories(workspace: string): Repository[] {
  const names = new Set<string>();
  const paths = new Set<string>();
  return rawRepositoryEntries(workspace)
    .filter(entry => entry && typeof entry.name === 'string' && REPOSITORY_NAME.test(entry.name)
      && typeof entry.path === 'string' && insideWorkspace(workspace, entry.path.replace(/\\/g, '/')))
    .map(entry => ({ ...entry, path: toPosixPath(path.posix.normalize(entry.path.replace(/\\/g, '/'))) }))
    .filter(entry => {
      if (names.has(entry.name) || paths.has(entry.path)) return false;
      names.add(entry.name);
      paths.add(entry.path);
      return true;
    })
    .map(entry => ({
      name: entry.name,
      path: entry.path,
      roles: Array.isArray(entry.roles) && entry.roles.length ? entry.roles.map(String) : ['code'],
      ...(typeof entry.forge === 'string' ? { forge: entry.forge } : {}),
      absolutePath: path.resolve(workspace, entry.path),
    }));
}

// `critique.level`: how critically each phase reviews the artifact it receives. Read only here, the owner of
// config.yml. A missing level means `standard`; an unknown one also means `standard`, with a warning, and never blocks,
// because the level only adds checks (templates/ponytail_core.md §Critique Level).
export const CRITIQUE_LEVELS = ['standard', 'high'] as const;
export type CritiqueLevel = typeof CRITIQUE_LEVELS[number];
const critiqueSchema = z.object({ level: z.enum(CRITIQUE_LEVELS) });

export function isCritiqueLevel(value: unknown): value is CritiqueLevel {
  return CRITIQUE_LEVELS.includes(value as CritiqueLevel);
}

export function configuredCritiqueLevel(workspace: string): { level: CritiqueLevel; configured: boolean; warning?: string } {
  const value = readWorkspaceConfig(workspace)?.critique;
  const isMap = typeof value === 'object' && value !== null && !Array.isArray(value);
  if (value === undefined || value === null || (isMap && (value.level === undefined || value.level === null))) {
    return { level: 'standard', configured: false };
  }
  if (!isMap) {
    return { level: 'standard', configured: false, warning: 'critique must be a map with a level field (for example critique: {level: high}); using standard' };
  }
  const parsed = critiqueSchema.safeParse(value);
  if (parsed.success) return { level: parsed.data.level, configured: true };
  return { level: 'standard', configured: false, warning: `critique.level ${JSON.stringify(value.level)} is not standard or high; using standard` };
}

// `e2e.path` and `e2e.evidence`: workspace-relative folders for the test suite and local recordings. Read only here,
// the owner of config.yml, because each value becomes a write location: it must stay inside the workspace after
// resolving symlinks.
const e2eFolderSchema = z.string().trim().min(1);

function hasUnsafeControlCharacter(value: string): boolean {
  return Array.from(value).some(char => {
    const code = char.codePointAt(0) ?? 0;
    return code <= 0x1f
      || (code >= 0x7f && code <= 0x9f)
      || code === 0x061c
      || (code >= 0x200e && code <= 0x200f)
      || code === 0x2028
      || code === 0x2029
      || (code >= 0x202a && code <= 0x202e)
      || (code >= 0x2066 && code <= 0x2069);
  });
}

function displayConfigValue(value: unknown): string {
  return typeof value === 'string' ? JSON.stringify(value) : String(value);
}

export type E2eLocation = { path: string; repository: string } | { error: string };

function configuredE2eFolder(workspace: string, key: 'path' | 'evidence'): E2eLocation | null {
  const value = readWorkspaceConfig(workspace)?.e2e;
  if (value === undefined || value === null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) {
    return { error: 'e2e must be a map containing path and/or evidence (for example e2e: {path: e2e, evidence: e2e/evidence})' };
  }
  const rawValue = (value as Record<string, unknown>)[key];
  if (rawValue === undefined) return null;
  const example = key === 'path' ? 'e2e' : 'e2e/evidence';
  if (typeof rawValue === 'string' && hasUnsafeControlCharacter(rawValue)) return { error: `e2e.${key} must not contain control characters; use a single folder path` };
  const parsed = e2eFolderSchema.safeParse(rawValue);
  if (!parsed.success) return { error: `e2e.${key} must be a non-empty string naming a folder inside the workspace (for example ${example})` };
  const raw = parsed.data.replace(/\\/g, '/');
  if (path.isAbsolute(raw) || path.win32.isAbsolute(raw)) {
    return { error: `e2e.${key} ${displayConfigValue(parsed.data)} is absolute; use a path relative to the workspace (for example ${example})` };
  }
  // `..` is never needed for a folder inside the workspace, and the OS resolves it after following symbolic links
  // (`hop/../x` with `hop` linked elsewhere escapes), so reject it before any lexical containment check.
  if (raw.split('/').includes('..')) {
    return { error: `e2e.${key} ${displayConfigValue(parsed.data)} contains ".."; a parent segment can resolve outside the workspace through a symbolic link, so use a path inside it without one` };
  }
  // The workspace root itself, written literally as `.`, is a valid location: it is the containment boundary. Only the
  // literal form counts, because a lexical shortcut such as `link/..` can resolve outside through a symbolic link.
  const isRoot = /^\.\/*$/.test(raw);
  // A part that does not exist yet is created later, but a symbolic link that does not resolve (its target is missing,
  // or it loops) is not a folder to create: writing through it fails, or lands wherever its target is created later.
  let prefix = workspace;
  for (const part of raw.split('/').filter(segment => segment !== '' && segment !== '.')) {
    prefix = path.join(prefix, part);
    let link: boolean;
    try {
      link = fs.lstatSync(prefix).isSymbolicLink();
    } catch (error) {
      // A loop fails lstat on a later part; anything else (missing, or a part under a file) is left to the checks below.
      if ((error as NodeJS.ErrnoException).code !== 'ELOOP') break;
      link = true;
    }
    if (!link) continue;
    try {
      fs.realpathSync(prefix);
    } catch {
      return { error: `e2e.${key} ${displayConfigValue(parsed.data)} goes through a symbolic link that does not resolve (${toPosixPath(path.relative(workspace, prefix))}); use an existing folder or a path that does not exist yet` };
    }
  }
  if (!isRoot && !insideWorkspace(workspace, raw)) {
    return { error: `e2e.${key} ${displayConfigValue(parsed.data)} resolves outside the workspace (through ".." or a symbolic link); use a folder inside it` };
  }
  const location = isRoot ? '.' : toPosixPath(path.posix.normalize(raw));
  // The owner is the repository the files actually land in, so compare resolved paths: an in-workspace symlink such as
  // `e2e -> app/e2e` writes into the `app` checkout.
  const target = canonicalPath(path.resolve(workspace, location));
  // Files are written beneath the location, so it, or its nearest existing ancestor when it does not exist yet, must be
  // a directory.
  let existing = target;
  while (!fs.existsSync(existing) && path.dirname(existing) !== existing) existing = path.dirname(existing);
  if (!fs.statSync(existing).isDirectory()) {
    return { error: `e2e.${key} ${displayConfigValue(parsed.data)} is not a directory (${toPosixPath(path.relative(canonicalPath(workspace), existing))} is a file); use a folder` };
  }
  const owner = configuredRepositories(workspace)
    .map(repository => ({ repository, root: canonicalPath(repository.absolutePath) }))
    .filter(({ root }) => target === root || target.startsWith(`${root}${path.sep}`))
    .sort((a, b) => b.root.length - a.root.length)[0]?.repository;
  return { path: location, repository: owner ? owner.name : 'workspace' };
}

export function configuredE2eLocation(workspace: string): E2eLocation | null {
  return configuredE2eFolder(workspace, 'path');
}

export function configuredE2eEvidence(workspace: string): E2eLocation | null {
  return configuredE2eFolder(workspace, 'evidence');
}

// `test_targets`: named non-production HTTP(S) URLs used by `ag-test-catalog`. Read and validated only here, the
// owner of config.yml. Credentials are supplied at run time through environment variables and never stored.
export const TEST_TARGET_NAME = /^[a-z0-9][a-z0-9._-]*$/i;
const PRODUCTION_TOKENS = new Set(['prod', 'production', 'prd']);
export interface TestTarget { name: string; url: string }

function productionLabel(value: string): string | null {
  for (const token of value.toLowerCase().split(/[^a-z0-9]+/)) {
    if (PRODUCTION_TOKENS.has(token)) return token;
  }
  return null;
}

export function validateTestTarget(name: unknown, url: unknown): string | null {
  const nameRule = 'use letters, digits, dots, hyphens, or underscores';
  if (typeof name !== 'string') return `test_targets contains an invalid target name; ${nameRule}`;
  if (hasUnsafeControlCharacter(name)) return `test_targets contains an invalid target name with control characters; ${nameRule}`;
  if (!TEST_TARGET_NAME.test(name)) {
    return `test_targets contains an invalid target name; ${nameRule}`;
  }
  const namedProduction = productionLabel(name);
  if (namedProduction) return `test_targets.${name} is rejected: target name "${namedProduction}" labels production`;
  if (typeof url !== 'string' || hasUnsafeControlCharacter(url)) {
    return `test_targets.${name} must be a valid HTTP(S) URL without control characters`;
  }
  const candidate = url.trim();
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return `test_targets.${name} is not a valid URL`;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return `test_targets.${name} must use http or https`;
  }
  if (!parsed.hostname) return `test_targets.${name} must name a host`;
  if (parsed.username || parsed.password || /^[a-z][a-z0-9+.-]*:\/\/[^/?#]*@/i.test(candidate)) {
    return `test_targets.${name} must not embed credentials; supply credentials through environment variables at run time`;
  }
  const credentialKey = /(?:^|[-_.[\]])(?:token|secret|password|credential(?:s)?|sig|access[-_]?key|auth(?:entication|orization)?|api[-_]?key)(?:$|[-_.[\]])/i;
  for (const key of parsed.searchParams.keys()) {
    const normalizedKey = key.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
    if (credentialKey.test(normalizedKey)) {
      return `test_targets.${name} must not include credentials or tokens in URL query parameters`;
    }
  }
  if (parsed.hash && /(?:token|secret|password|credential|auth(?:entication|orization)?|api[-_]?key)/i.test(parsed.hash)) {
    return `test_targets.${name} must not include credentials or tokens in URL fragments`;
  }
  const hostProduction = productionLabel(parsed.hostname);
  if (hostProduction) return `test_targets.${name} is rejected: host labels production ("${hostProduction}")`;
  return null;
}

export function configuredTestTargets(workspace: string): { targets: TestTarget[]; errors: string[] } {
  const value = readWorkspaceConfig(workspace)?.test_targets;
  if (value === undefined || value === null) return { targets: [], errors: [] };
  if (typeof value !== 'object' || Array.isArray(value)) {
    return { targets: [], errors: ['test_targets must be a map of target name to HTTP(S) URL (for example test_targets: {local: http://localhost:3000})'] };
  }
  const targets: TestTarget[] = [];
  const errors: string[] = [];
  for (const [name, url] of Object.entries(value as Record<string, unknown>)) {
    const error = validateTestTarget(name, url);
    if (error) errors.push(error);
    else targets.push({ name, url: (url as string).trim() });
  }
  return { targets, errors };
}

// `testing`: validated project-level testing strategy selected during Discovery. Read and validated only here, the
// owner of config.yml. Absence preserves existing behavior, dependencies, and CI.
export const TESTING_BROWSER = ['applicable', 'not-applicable'] as const;
export const TESTING_STRATEGIES = ['automated-e2e', 'semi-automated', 'both', 'none'] as const;
export type TestingBrowser = typeof TESTING_BROWSER[number];
export type TestingStrategy = typeof TESTING_STRATEGIES[number];
const testingText = z.string().trim().min(1);
const testingTextList = z.array(testingText);
const testingSchema = z.object({
  browser: z.enum(TESTING_BROWSER),
  strategy: z.enum(TESTING_STRATEGIES),
  e2e_ci: z.boolean().optional(),
  scope: testingText.optional(),
  capabilities: testingTextList.optional(),
  environment: testingText.optional(),
  quality_gates: testingTextList.optional(),
  exceptions: testingTextList.optional(),
  feature_overrides: testingTextList.optional(),
}).strict();
export type TestingStrategyConfig = z.infer<typeof testingSchema>;

export function configuredTestingStrategy(workspace: string): { config: TestingStrategyConfig | null; errors: string[] } {
  const value = readWorkspaceConfig(workspace)?.testing;
  if (value === undefined || value === null) return { config: null, errors: [] };
  if (typeof value !== 'object' || Array.isArray(value)) {
    return { config: null, errors: ['testing must be a map containing browser, strategy, and optional policy fields (for example testing: {browser: applicable, strategy: both, e2e_ci: true})'] };
  }
  const parsed = testingSchema.safeParse(value);
  if (!parsed.success) {
    return {
      config: null,
      errors: parsed.error.issues.map(issue => `testing.${issue.path.join('.') || '(root)'}: ${issue.message}`),
    };
  }
  const config = parsed.data;
  const errors: string[] = [];
  if (config.browser === 'not-applicable' && config.strategy !== 'none') {
    errors.push('testing.browser not-applicable requires testing.strategy none');
  } else if (config.strategy === 'none' && config.browser !== 'not-applicable') {
    errors.push('testing.strategy none requires testing.browser not-applicable');
  }
  if (config.strategy === 'automated-e2e' || config.strategy === 'both') {
    if (typeof config.e2e_ci !== 'boolean') {
      errors.push(`testing.e2e_ci must be true or false when testing.strategy is ${config.strategy}`);
    }
  } else if (config.e2e_ci === true) {
    errors.push(`testing.e2e_ci cannot be true when testing.strategy is ${config.strategy}; semi-automated testing is excluded from CI/CD by default`);
  }
  if (errors.length) return { config: null, errors };
  return { config, errors: [] };
}

// `design`: optional advisory UI governance settings. Read and validated only here, the owner of config.yml.
export const DESIGN_PROFILES = [
  'enterprise-application',
  'mobile-first-application',
  'marketing-website',
  'professional-portfolio',
  'immersive-experience',
  'ecommerce',
  'custom',
] as const;
const designProfileSchema = z.string()
  .trim()
  .min(1, 'must be a non-empty profile identifier')
  .max(64, 'must be at most 64 characters')
  .regex(/^[a-z0-9][a-z0-9_-]*$/i, 'must use only letters, numbers, "_" or "-"')
  .refine(value => !hasUnsafeControlCharacter(value), 'must not contain control characters');
const designSchema = z.object({
  profile: designProfileSchema.optional(),
  enhanced: z.boolean().optional().default(false),
}).strict();
export type DesignConfig = z.infer<typeof designSchema>;

function safeDesignPathSegment(segment: unknown): string {
  const value = String(segment);
  return /^[a-zA-Z0-9_.-]+$/.test(value) ? value : '(invalid field name)';
}

function designIssueErrors(issues: Array<{ code: string; path: PropertyKey[]; keys?: string[] }>): string[] {
  return issues.flatMap(issue => {
    if (issue.code === 'unrecognized_keys' && issue.keys?.length) {
      return issue.keys.map(key => `design.${safeDesignPathSegment(key)}: unknown field`);
    }
    const field = issue.path.length ? issue.path.map(safeDesignPathSegment).join('.') : '(root)';
    const message = field === 'profile'
      ? 'must be a safe profile identifier'
      : field === 'enhanced'
        ? 'must be true or false'
        : 'invalid value';
    return [`design.${field}: ${message}`];
  });
}

export function configuredDesign(workspace: string): { config: DesignConfig | null; errors: string[] } {
  const value = readWorkspaceConfig(workspace)?.design;
  if (value === undefined || value === null) return { config: null, errors: [] };
  if (typeof value !== 'object' || Array.isArray(value)) {
    return { config: null, errors: ['design must be a map containing optional profile and enhanced fields'] };
  }
  const parsed = designSchema.safeParse(value);
  if (!parsed.success) return { config: null, errors: designIssueErrors(parsed.error.issues) };
  return { config: parsed.data, errors: [] };
}

export function parseDesignProfileInput(value: unknown): { profile: string | null; error: string | null } {
  const parsed = designProfileSchema.safeParse(value);
  if (!parsed.success) return { profile: null, error: 'design.profile: must be a safe profile identifier' };
  return { profile: parsed.data, error: null };
}

export function parseTestTargetsInput(input: string): { targets: Record<string, string>; errors: string[] } {
  const targets: Record<string, string> = {};
  const errors: string[] = [];
  const entries = input.split(/,(?=(?:\s+[a-z0-9][a-z0-9._-]*\s*=|[a-z0-9][a-z0-9._-]*\s*=\s*[a-z][a-z0-9+.-]*:\/\/))/i).map(part => part.trim()).filter(Boolean);
  for (const entry of entries) {
    const separator = entry.indexOf('=');
    if (separator <= 0) {
      errors.push('Each test target entry must use name=URL');
      continue;
    }
    const name = entry.slice(0, separator).trim();
    const url = entry.slice(separator + 1).trim();
    const error = validateTestTarget(name, url);
    if (error) {
      errors.push(error);
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(targets, name)) {
      errors.push(`test_targets.${name} is listed more than once`);
      continue;
    }
    targets[name] = url;
  }
  return { targets, errors };
}

export function isGitRepository(directory: string) {
  return fs.existsSync(path.join(directory, '.git'));
}

// Git repositories below the workspace (a `.git` directory or file), not descending into one once found.
export function detectNestedRepositories(workspace: string, maxDepth = 2): string[] {
  const found: string[] = [];
  const walk = (directory: string, depth: number) => {
    if (depth > maxDepth) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.') || SKIPPED_DIRECTORIES.has(entry.name) || SKIPPED_NAMES.test(entry.name)) continue;
      const child = path.join(directory, entry.name);
      // A `.git` file marks a submodule or worktree, which belongs to its parent repository; only standalone
      // repositories (a `.git` directory) are application repositories of the workspace.
      const gitPath = path.join(child, '.git');
      if (fs.existsSync(gitPath) && fs.statSync(gitPath).isDirectory()) found.push(toPosixPath(path.relative(workspace, child)));
      else walk(child, depth + 1);
    }
  };
  walk(workspace, 1);
  return found.sort();
}

// Returns true if any segment of a workspace-relative path is hidden or matches skipped dependency/fixture directories.
export function isExcludedWorkspacePath(relativePath: string): boolean {
  const normalized = toPosixPath(relativePath);
  if (!normalized) return false;
  return normalized.split('/').some(part => part.startsWith('.') || SKIPPED_DIRECTORIES.has(part) || SKIPPED_NAMES.test(part));
}

// All workspace-contained Git repositories (standalone nested `.git` dirs and initialized submodules),
// descending past repository boundaries to support hierarchical layouts while respecting skip rules.
export function discoverWorkspaceRepositories(workspace: string, maxDepth = 6): string[] {
  const found: string[] = [];
  const walk = (directory: string, depth: number) => {
    if (depth > maxDepth) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink() || !entry.isDirectory() || entry.name.startsWith('.') || SKIPPED_DIRECTORIES.has(entry.name) || SKIPPED_NAMES.test(entry.name)) continue;
      const child = path.join(directory, entry.name);
      const rel = toPosixPath(path.relative(workspace, child));
      if (!insideWorkspace(workspace, rel)) continue;
      if (isGitRepository(child)) found.push(rel);
      walk(child, depth + 1);
    }
  };
  walk(workspace, 1);
  return found.sort();
}

// The configured repository that holds a workspace-relative path (longest matching path), or null for the workspace.
export function owningRepository(repositories: Repository[], relativePath: string) {
  const file = toPosixPath(relativePath);
  return repositories
    .filter(repository => file === repository.path || file.startsWith(`${repository.path}/`))
    .sort((a, b) => b.path.length - a.path.length)[0] || null;
}

// From a git toplevel, the workspace that governs it: the nearest ancestor whose `repositories` lists it (even when
// the repository has its own `.architecture-guard/`, as a standalone checkout of it would), otherwise itself.
// `repository` is set when the toplevel is a configured repository of an enclosing workspace; `unlistedAncestor`
// names the nearest enclosing workspace that does not list it, so callers can warn.
export function resolveWorkspace(toplevel: string): { workspace: string; repository: Repository | null; unlistedAncestor: string | null } {
  const top = path.resolve(toplevel);
  let unlistedAncestor: string | null = null;
  for (let directory = path.dirname(top); path.dirname(directory) !== directory; directory = path.dirname(directory)) {
    if (!fs.existsSync(path.join(directory, '.architecture-guard'))) continue;
    const repository = configuredRepositories(directory).find(entry => entry.absolutePath === top) || null;
    if (repository) return { workspace: directory, repository, unlistedAncestor: null };
    unlistedAncestor = unlistedAncestor || directory;
  }
  return { workspace: top, repository: null, unlistedAncestor };
}

// The workspace for a working directory: through git when inside a repository, otherwise the nearest directory
// holding `.architecture-guard/` (a workspace that is not itself a git repository but wraps repositories).
export function locateWorkspace(cwd: string) {
  let top: string | null = null;
  try {
    top = gitToplevel(cwd);
  } catch {
    // Not inside a git repository: look for a workspace directory instead.
  }
  if (top) {
    const located = resolveWorkspace(top);
    let workspaceIsGit = located.workspace === path.resolve(top);
    if (!workspaceIsGit) {
      try {
        workspaceIsGit = gitToplevel(located.workspace) === path.resolve(located.workspace);
      } catch {
        workspaceIsGit = false;
      }
    }
    return { ...located, workspaceIsGit };
  }
  for (let directory = path.resolve(cwd); ; directory = path.dirname(directory)) {
    if (fs.existsSync(path.join(directory, '.architecture-guard'))) {
      return { workspace: directory, repository: null, unlistedAncestor: null, workspaceIsGit: false };
    }
    if (path.dirname(directory) === directory) throw new Error('Not inside a git repository or an Architecture Guard workspace');
  }
}

export function gitToplevel(directory: string) {
  return execFileSync('git', ['-C', directory, 'rev-parse', '--show-toplevel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function gitAdminDir(repoRoot: string): string {
  const root = path.resolve(repoRoot);
  try {
    const commonDir = execFileSync('git', ['-C', root, 'rev-parse', '--git-common-dir'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    return path.resolve(root, commonDir);
  } catch {
    return path.join(root, '.git');
  }
}

function assertWorktreeBounds(baseDir: string, targetPath: string): void {
  const root = path.resolve(baseDir);
  const target = path.resolve(targetPath);
  const relative = path.relative(root, target);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Role path escapes target: ${targetPath}`);
  }
}

export interface RoleWorktreeResult {
  worktreePath: string;
  branchName: string;
}

export function assertValidRoleName(roleName: string): void {
  if (!roleName || typeof roleName !== 'string') {
    throw new Error(`Invalid role name: "${roleName}"`);
  }
  if (roleName.includes('..') || roleName.includes('/') || roleName.includes('\\') || path.isAbsolute(roleName)) {
    throw new Error(`Role path escapes target: ${roleName}`);
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(roleName)) {
    throw new Error(`Invalid role name: "${roleName}". Must be alphanumeric with underscores or dashes.`);
  }
}

export function assertValidBranchRef(branch: string): void {
  if (typeof branch !== 'string' || !/^[a-zA-Z0-9._/-]+$/.test(branch) || branch.startsWith('-') || branch.includes('..')) {
    throw new Error(`Invalid base branch: ${branch}`);
  }
}

export function sanitizeRoleName(roleName: string): string {
  assertValidRoleName(roleName);
  return roleName.replace(/_/g, '-').replace(/[^a-zA-Z0-9-]/g, '-');
}

export function roleBranchName(roleName: string): string {
  return `agteam/${sanitizeRoleName(roleName)}`;
}

export function roleWorktreePath(repoRoot: string, roleName: string): string {
  const root = path.resolve(repoRoot);
  const adminDir = gitAdminDir(root);
  const sanitized = sanitizeRoleName(roleName);
  const wtPath = path.join(adminDir, 'ag-worktrees', `agteam-${sanitized}`);
  assertWorktreeBounds(adminDir, wtPath);
  return wtPath;
}

export function isWorktreeDirty(wtPath: string): boolean {
  if (!fs.existsSync(wtPath)) return false;
  const gitFile = path.join(wtPath, '.git');
  if (!fs.existsSync(gitFile)) {
    // Not a valid git worktree (stale or empty folder); not dirty
    return false;
  }
  try {
    const status = execFileSync('git', ['-C', wtPath, 'status', '--porcelain'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    return status.length > 0;
  } catch {
    return true;
  }
}

export function hasUnmergedRoleCommits(repoRoot: string, roleName: string, baseBranch = 'HEAD'): boolean {
  const root = path.resolve(repoRoot);
  const branchName = roleBranchName(roleName);
  const checkBranch = spawnSync('git', ['-C', root, 'show-ref', '--verify', '--quiet', `refs/heads/${branchName}`], { stdio: 'ignore' });
  if (checkBranch.status !== 0) {
    return false;
  }
  try {
    const revCount = execFileSync('git', ['-C', root, 'rev-list', '--count', `${baseBranch}..${branchName}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    return parseInt(revCount, 10) > 0;
  } catch {
    return true;
  }
}

export function createRoleWorktree(repoRoot: string, roleName: string, baseBranch?: string, force = false): RoleWorktreeResult {
  const root = path.resolve(repoRoot);
  if (baseBranch !== undefined) {
    assertValidBranchRef(baseBranch);
  }

  const wtPath = roleWorktreePath(root, roleName);
  const branchName = roleBranchName(roleName);
  const base = baseBranch || 'HEAD';

  if (!force && isWorktreeDirty(wtPath)) {
    throw new Error(`Cannot recreate role worktree at ${wtPath}: worktree has uncommitted changes.`);
  }

  if (!force && hasUnmergedRoleCommits(root, roleName, base)) {
    throw new Error(`Cannot recreate role worktree at ${wtPath}: branch ${branchName} has unmerged commits.`);
  }

  // Prune stale worktree registrations from git metadata
  try {
    execFileSync('git', ['-C', root, 'worktree', 'prune'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch {
    // ignore
  }

  if (fs.existsSync(wtPath)) {
    try {
      execFileSync('git', ['-C', root, 'worktree', 'remove', '--force', wtPath], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch {
      fs.rmSync(wtPath, { recursive: true, force: true });
    }
  }

  const checkBranch = spawnSync('git', ['-C', root, 'show-ref', '--verify', '--quiet', `refs/heads/${branchName}`], { stdio: 'ignore' });
  if (checkBranch.status === 0) {
    try {
      execFileSync('git', ['-C', root, 'branch', '-D', branchName], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      throw new Error(`Failed to reset branch ${branchName}: ${err instanceof Error ? err.message : String(err)}`, { cause: err });
    }
  }

  fs.mkdirSync(path.dirname(wtPath), { recursive: true });
  execFileSync('git', ['-C', root, 'worktree', 'add', '-b', branchName, wtPath, base], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

  return {
    worktreePath: wtPath,
    branchName
  };
}

export function mergeRoleWorktree(repoRoot: string, roleName: string): { success: boolean; merged: boolean; message: string } {
  const root = path.resolve(repoRoot);
  const wtPath = roleWorktreePath(root, roleName);
  const branchName = roleBranchName(roleName);

  if (isWorktreeDirty(root)) {
    return { success: false, merged: false, message: `Cannot merge ${branchName}: main repository has uncommitted changes.` };
  }

  try {
    execFileSync('git', ['-C', root, 'rev-parse', '--verify', `refs/heads/${branchName}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch {
    return { success: false, merged: false, message: `Branch ${branchName} does not exist.` };
  }

  if (isWorktreeDirty(wtPath)) {
    return { success: false, merged: false, message: `Cannot merge ${branchName}: worktree has uncommitted changes.` };
  }

  const revCount = execFileSync('git', ['-C', root, 'rev-list', '--count', `HEAD..${branchName}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  if (parseInt(revCount, 10) === 0) {
    return { success: true, merged: false, message: `No commits to merge from ${branchName}` };
  }

  try {
    execFileSync('git', ['-C', root, 'merge', '--no-ff', '-m', `Merge parallel role changes from ${branchName}`, branchName], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { success: true, merged: true, message: `Merged ${branchName} successfully` };
  } catch (err: any) {
    try {
      execFileSync('git', ['-C', root, 'merge', '--abort'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch {
      // ignore
    }
    const errMsg = err instanceof Error ? err.message : String(err);
    return { success: false, merged: false, message: `Merge conflict on ${branchName}: ${errMsg}` };
  }
}

export function cleanupRoleWorktrees(repoRoot: string, force = false): string[] {
  const root = path.resolve(repoRoot);
  const adminDir = gitAdminDir(root);
  const baseDir = path.join(adminDir, 'ag-worktrees');
  if (!fs.existsSync(baseDir)) return [];

  const removed: string[] = [];
  const entries = fs.readdirSync(baseDir);

  for (const entry of entries) {
    const wtPath = path.join(baseDir, entry);
    assertWorktreeBounds(adminDir, wtPath);
    const roleSuffix = entry.startsWith('agteam-') ? entry.slice('agteam-'.length) : entry;
    const branchName = roleBranchName(roleSuffix);

    if (!force) {
      if (isWorktreeDirty(wtPath)) {
        continue;
      }
      if (hasUnmergedRoleCommits(root, roleSuffix)) {
        continue;
      }
    }

    try {
      execFileSync('git', ['-C', root, 'worktree', 'remove', '--force', wtPath], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      removed.push(wtPath);
    } catch {
      try {
        fs.rmSync(wtPath, { recursive: true, force: true });
        removed.push(wtPath);
      } catch {
        // ignore
      }
    }

    try {
      execFileSync('git', ['-C', root, 'branch', '-D', branchName], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch {
      // ignore
    }
  }

  try {
    execFileSync('git', ['-C', root, 'worktree', 'prune'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch {
    // ignore
  }

  return removed;
}
