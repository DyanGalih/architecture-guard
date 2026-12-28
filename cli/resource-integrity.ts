import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { z } from 'zod';

export const MARKER_NAME = '.architecture-guard-revision.json';
export const MANIFEST_ALGORITHM = 'sha256-manifest-v1';
export const MARKER_SOURCE = 'architecture-guard-installer';
export const STATUS_VALUES = ['pass', 'fail', 'not-run', 'not-measured', 'not-verified', 'unsupported', 'unverified', 'malformed'] as const;
export const FRESHNESS_VALUES = ['fresh', 'stale', 'mismatched', 'malformed', 'unverified'] as const;

export type EvidenceStatus = typeof STATUS_VALUES[number];
export type FreshnessStatus = typeof FRESHNESS_VALUES[number];

const semver = z.string().regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
const digest = z.string().regex(/^sha256:[0-9a-f]{64}$/);
const relativePath = z.string().min(1);
const provenanceSchema = z.object({
  schema_version: z.literal(1),
  source: z.string().min(1),
  algorithm: z.string().min(1),
  path_encoding: z.string().min(1),
  path_order: z.string().min(1),
  record_format: z.string().min(1),
  resource_root: z.string().min(1),
  include_rules: z.array(z.string().min(1)),
  exclude_rules: z.array(z.string().min(1)),
  manifest_revision: semver,
}).strict();

const markerSchema = z.object({
  package_name: z.string().min(1),
  package_version: semver,
  package_revision: semver,
  provenance: provenanceSchema,
  resource_digest: digest,
  schema_version: z.literal(1),
}).strict();

export type RevisionMarker = z.infer<typeof markerSchema>;

const resultProvenanceSchema = z.object({
  schema_version: z.literal(1),
  source: z.string().regex(/^[a-z0-9][a-z0-9._/-]{0,127}$/),
  checks: z.array(z.string().regex(/^[a-z0-9][a-z0-9._/-]{0,127}$/)),
  revision: semver.nullable(),
  fixture: relativePath.nullable(),
}).strict();

export type ValidationResult = {
  freshness_status: FreshnessStatus | null;
  provenance: z.infer<typeof resultProvenanceSchema>;
  reason: string;
  status: EvidenceStatus;
};

const mutationManifestSchema = z.object({
  // The fixture root is the manifest's only non-resource path. "." is its
  // explicit, canonical identity; all other paths retain strict POSIX grammar.
  root: z.literal('.'),
  create: z.array(relativePath),
  replace: z.array(relativePath),
  backup: z.array(relativePath),
  remove: z.array(relativePath),
  reserved: z.array(relativePath),
}).strict();

export type MutationManifest = z.infer<typeof mutationManifestSchema>;

const decoder = new TextDecoder('utf-8', { fatal: true });
const MARKER_EXCLUSIONS = new Set([MARKER_NAME]);
const EXCLUDE_RULES = [
  MARKER_NAME,
  '.architecture-guard-*.tmp',
  '.architecture-guard-*.bak',
  'VCS components (.git, .hg, .svn)',
  'compiled tests under test, tests, or __tests__',
  'paths ending in .test.* or .spec.*',
];

function utf8Compare(a: string, b: string): number {
  return Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function fail(message: string): never {
  throw new Error(`Resource integrity: ${message}`);
}

/** Validate a manifest-relative POSIX path before inspecting the filesystem. */
export function canonicalRelativePath(raw: string): string {
  if (typeof raw !== 'string' || raw.length === 0 || raw.includes('\0') || raw.includes('\\')) {
    fail(`invalid relative path "${String(raw)}"`);
  }
  const normalized = raw.normalize('NFC');
  if ([...normalized].some(character => {
    const code = character.codePointAt(0) ?? 0;
    return code <= 0x1f || (code >= 0x7f && code <= 0x9f);
  })) {
    fail(`invalid relative path "${raw}"`);
  }
  if (normalized.startsWith('/') || normalized.startsWith('//') || /^[A-Za-z]:/.test(normalized)) {
    fail(`absolute relative path "${raw}"`);
  }
  const parts = normalized.split('/');
  if (parts.some(part => part.length === 0 || part === '.' || part === '..')) {
    fail(`invalid relative path "${raw}"`);
  }
  return normalized;
}

function pathInside(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

/** Canonicalize a path and prove it is contained before any metadata or content read. */
export function containedPath(root: string, raw: string): string {
  const base = path.resolve(root);
  const candidate = path.resolve(base, ...canonicalRelativePath(raw).split('/'));
  if (!pathInside(base, candidate)) fail(`path escapes approved root: ${raw}`);
  let current = base;
  for (const part of path.relative(base, candidate).split(path.sep)) {
    if (!part) continue;
    current = path.join(current, part);
    const stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (stat?.isSymbolicLink()) fail(`symlink path is not allowed: ${raw}`);
  }
  return candidate;
}

function statIdentity(stat: fs.Stats): string {
  return [stat.dev, stat.ino, stat.mode, stat.size, stat.mtimeMs].join(':');
}

function readStableFile(filePath: string): Buffer {
  let fd: number | undefined;
  const readAt = (handle: number, size: number): Buffer => {
    const bytes = Buffer.alloc(size);
    let offset = 0;
    while (offset < size) {
      const count = fs.readSync(handle, bytes, offset, size - offset, offset);
      if (count === 0) fail(`short read: ${filePath}`);
      offset += count;
    }
    return bytes;
  };
  try {
    const before = fs.lstatSync(filePath);
    if (before.isSymbolicLink() || !before.isFile()) fail(`included path is not a regular file: ${filePath}`);
    fd = fs.openSync(filePath, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
    const opened = fs.fstatSync(fd);
    if (statIdentity(before) !== statIdentity(opened)) fail(`file changed before reading: ${filePath}`);
    const first = readAt(fd, before.size);
    const afterFirst = fs.fstatSync(fd);
    if (statIdentity(before) !== statIdentity(afterFirst)) fail(`file changed while reading: ${filePath}`);
    const second = readAt(fd, before.size);
    const afterSecond = fs.fstatSync(fd);
    if (statIdentity(before) !== statIdentity(afterSecond) || !first.equals(second)) {
      fail(`file changed during bounded read: ${filePath}`);
    }
    return first;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Resource integrity:')) throw error;
    throw new Error(`Resource integrity: unable to read ${filePath}`, { cause: error });
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

export function readStableResource(filePath: string): Buffer {
  return readStableFile(filePath);
}

function shouldExclude(parts: string[], relative: string): boolean {
  if (relative === MARKER_NAME || relative.startsWith(`.${MARKER_NAME}.`)) return true;
  if (relative.startsWith('.architecture-guard-') && (relative.endsWith('.tmp') || relative.endsWith('.bak'))) return true;
  if (parts.some(part => part === '.git' || part === '.hg' || part === '.svn')) return true;
  if (parts.some(part => part === 'test' || part === 'tests' || part === '__tests__')) return true;
  return /(?:^|\/)[^/]+\.test\.[^/]+$/u.test(relative) || /(?:^|\/)[^/]+\.spec\.[^/]+$/u.test(relative);
}

type ManifestEntry = { path: string; bytes: Buffer; digest: string };

function collectEntries(root: string, exclusions: Set<string>): ManifestEntry[] {
  const rootPath = path.resolve(root);
  const rootStat = fs.lstatSync(rootPath);
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) fail(`resource root is not a real directory: ${root}`);
  const rootIdentity = statIdentity(rootStat);
  const entries: ManifestEntry[] = [];
  const seen = new Map<string, string>();
  const walk = (dir: string, prefix: string) => {
    const names = fs.readdirSync(dir).sort(utf8Compare);
    for (const name of names) {
      const relative = prefix ? `${prefix}/${name}` : name;
      const canonical = canonicalRelativePath(relative);
      const parts = canonical.split('/');
      if (shouldExclude(parts, canonical) || exclusions.has(canonical)) continue;
      const absolute = path.join(rootPath, ...parts);
      if (!pathInside(rootPath, absolute)) fail(`path escapes approved root: ${canonical}`);
      const stat = fs.lstatSync(absolute);
      if (stat.isSymbolicLink()) fail(`included symlink rejected: ${canonical}`);
      if (stat.isDirectory()) {
        walk(absolute, canonical);
      } else if (stat.isFile()) {
        const previous = seen.get(canonical);
        if (previous && previous !== relative) fail(`normalized path collision: ${relative}`);
        seen.set(canonical, relative);
        const bytes = readStableFile(absolute);
        entries.push({ path: canonical, bytes, digest: crypto.createHash('sha256').update(bytes).digest('hex') });
      } else {
        fail(`included special file rejected: ${canonical}`);
      }
    }
  };
  walk(rootPath, '');
  const endStat = fs.lstatSync(rootPath);
  if (statIdentity(rootStat) !== statIdentity(endStat) || rootIdentity !== statIdentity(endStat)) {
    fail('resource root changed during inspection');
  }
  return entries.sort((a, b) => utf8Compare(a.path, b.path));
}

export function resourceManifest(root: string, configuredExclusions: string[] = []): string {
  const exclusions = new Set<string>(MARKER_EXCLUSIONS);
  for (const exclusion of configuredExclusions) exclusions.add(canonicalRelativePath(exclusion));
  const entries = collectEntries(root, exclusions);
  return entries.map(entry => `${entry.path}\0${entry.bytes.byteLength}\0${entry.digest}\n`).join('');
}

export function resourceDigest(root: string, configuredExclusions: string[] = []): string {
  return `sha256:${crypto.createHash('sha256').update(Buffer.from(resourceManifest(root, configuredExclusions), 'utf8')).digest('hex')}`;
}

function canonicalize(value: unknown): unknown {
  if (typeof value === 'string') {
    if (value.normalize('NFC') !== value) fail('non-NFC string in canonical JSON');
    return value;
  }
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort(utf8Compare)) {
      if (key.normalize('NFC') !== key) fail('non-NFC object key in canonical JSON');
      result[key] = canonicalize((value as Record<string, unknown>)[key]);
    }
    return result;
  }
  if (typeof value === 'number' && !Number.isFinite(value)) fail('non-finite number in canonical JSON');
  return value;
}

function skipWhitespace(text: string, index: number): number {
  while (index < text.length && /[\t\n\r ]/u.test(text[index])) index++;
  return index;
}

function parseJsonWithDuplicateCheck(text: string): unknown {
  let index = 0;
  const parseValue = (): unknown => {
    index = skipWhitespace(text, index);
    if (text[index] === '{') {
      index++;
      const object: Record<string, unknown> = {};
      const keys = new Set<string>();
      index = skipWhitespace(text, index);
      if (text[index] === '}') { index++; return object; }
      while (index < text.length) {
        index = skipWhitespace(text, index);
        if (text[index] !== '"') fail('invalid JSON object key');
        const start = index;
        index++;
        while (index < text.length) {
          if (text[index] === '\\') { index += 2; continue; }
          if (text[index] === '"') { index++; break; }
          index++;
        }
        const key = JSON.parse(text.slice(start, index)) as string;
        if (keys.has(key)) fail('duplicate JSON key');
        keys.add(key);
        index = skipWhitespace(text, index);
        if (text[index++] !== ':') fail('invalid JSON object');
        object[key] = parseValue();
        index = skipWhitespace(text, index);
        if (text[index] === '}') { index++; return object; }
        if (text[index++] !== ',') fail('invalid JSON object separator');
      }
      fail('unterminated JSON object');
    }
    if (text[index] === '[') {
      index++;
      const array: unknown[] = [];
      index = skipWhitespace(text, index);
      if (text[index] === ']') { index++; return array; }
      while (index < text.length) {
        array.push(parseValue());
        index = skipWhitespace(text, index);
        if (text[index] === ']') { index++; return array; }
        if (text[index++] !== ',') fail('invalid JSON array separator');
      }
      fail('unterminated JSON array');
    }
    if (text[index] === '"') {
      const start = index++;
      while (index < text.length) {
        if (text[index] === '\\') { index += 2; continue; }
        if (text[index++] === '"') return JSON.parse(text.slice(start, index));
      }
      fail('unterminated JSON string');
    }
    const start = index;
    while (index < text.length && !/[\s,[\]{}]/u.test(text[index])) index++;
    const token = text.slice(start, index);
    if (token === 'true') return true;
    if (token === 'false') return false;
    if (token === 'null') return null;
    if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/u.test(token)) return Number(token);
    fail('invalid JSON value');
  };
  const result = parseValue();
  if (skipWhitespace(text, index) !== text.length) fail('trailing JSON content');
  return result;
}

export function canonicalJson(value: unknown): string {
  const encoded = JSON.stringify(canonicalize(value));
  if (encoded === undefined) fail('undefined is not valid canonical JSON');
  return encoded;
}

export function parseCanonicalJson(bytes: Buffer): unknown {
  if (bytes.length >= 3 && bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))) fail('BOM is not allowed');
  let text: string;
  try {
    text = decoder.decode(bytes);
  } catch (error) {
    throw new Error('Resource integrity: invalid UTF-8', { cause: error });
  }
  const parsed = parseJsonWithDuplicateCheck(text);
  if (canonicalJson(parsed) !== text) fail('JSON is not canonical');
  return parsed;
}

export function markerPath(resourceRoot: string): string {
  return path.join(path.resolve(resourceRoot), MARKER_NAME);
}

type MarkerSnapshot = { exists: boolean; bytes?: Buffer; mode?: number };

function snapshotMarker(destination: string): MarkerSnapshot {
  const stat = fs.lstatSync(destination, { throwIfNoEntry: false });
  if (!stat) return { exists: false };
  if (stat.isSymbolicLink() || !stat.isFile()) fail(`marker path is not a regular file: ${destination}`);
  return { exists: true, bytes: readStableFile(destination), mode: stat.mode & 0o777 };
}

function syncDirectory(directory: string): void {
  try {
    const fd = fs.openSync(directory, fs.constants.O_RDONLY);
    try {
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== 'EINVAL' && code !== 'ENOTSUP' && code !== 'EISDIR') throw error;
  }
}

function restoreMarker(destination: string, snapshot: MarkerSnapshot): void {
  const directory = path.dirname(destination);
  const current = fs.lstatSync(destination, { throwIfNoEntry: false });
  if (current) {
    if (current.isDirectory() && !current.isSymbolicLink()) fail(`marker restore target is a directory: ${destination}`);
    fs.unlinkSync(destination);
  }
  if (!snapshot.exists) return;
  const temporary = path.join(directory, `.${MARKER_NAME}.restore-${process.pid}-${crypto.randomBytes(6).toString('hex')}.tmp`);
  let fd: number | undefined;
  try {
    fd = fs.openSync(temporary, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL, snapshot.mode ?? 0o644);
    fs.writeFileSync(fd, snapshot.bytes ?? Buffer.alloc(0));
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(temporary, destination);
    syncDirectory(directory);
  } catch (error) {
    if (fd !== undefined) fs.closeSync(fd);
    try { fs.unlinkSync(temporary); } catch { /* preserve the restore failure */ }
    throw error;
  }
}

export function buildRevisionMarker(options: {
  resourceRoot: string;
  packageVersion: string;
  packageRevision?: string;
  resourceDigest: string;
  includeRules?: string[];
  excludeRules?: string[];
}): RevisionMarker {
  const packageRevision = options.packageRevision ?? options.packageVersion;
  const root = path.resolve(options.resourceRoot);
  return markerSchema.parse({
    schema_version: 1,
    package_name: 'architecture-guard',
    package_version: options.packageVersion,
    package_revision: packageRevision,
    resource_digest: options.resourceDigest,
    provenance: {
      schema_version: 1,
      source: MARKER_SOURCE,
      algorithm: MANIFEST_ALGORITHM,
      path_encoding: 'utf-8-nfc',
      path_order: 'utf8-byte-order',
      record_format: 'path-nul-decimal-byte-length-nul-lowercase-sha256-lf',
      resource_root: root,
      include_rules: options.includeRules ?? ['approved regular files below resource_root'],
      exclude_rules: options.excludeRules ?? EXCLUDE_RULES,
      manifest_revision: packageRevision,
    },
  });
}

export function publishRevisionMarker(options: {
  resourceRoot: string;
  packageVersion: string;
  packageRevision?: string;
  configuredExclusions?: string[];
}): RevisionMarker {
  const resourceRoot = path.resolve(options.resourceRoot);
  const marker = buildRevisionMarker({
    resourceRoot,
    packageVersion: options.packageVersion,
    packageRevision: options.packageRevision,
    resourceDigest: resourceDigest(resourceRoot, options.configuredExclusions),
  });
  const bytes = Buffer.from(canonicalJson(marker), 'utf8');
  const destination = markerPath(resourceRoot);
  const priorMarker = snapshotMarker(destination);
  const temporary = path.join(resourceRoot, `.${MARKER_NAME}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`);
  let fd: number | undefined;
  try {
    fd = fs.openSync(temporary, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL, 0o644);
    fs.writeFileSync(fd, bytes);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(temporary, destination);
    syncDirectory(resourceRoot);
    if (!readStableFile(destination).equals(bytes)) fail('published marker verification failed');
  } catch (error) {
    if (fd !== undefined) fs.closeSync(fd);
    try { fs.unlinkSync(temporary); } catch { /* preserve the original failure */ }
    try {
      restoreMarker(destination, priorMarker);
    } catch (restoreError) {
      const recovery = new Error('Resource integrity: recovery-required', { cause: error }) as Error & { restoreError?: unknown };
      recovery.restoreError = restoreError;
      throw recovery;
    }
    throw new Error('Resource integrity: marker publication failed', { cause: error });
  }
  return marker;
}

function compareVersions(a: string, b: string): number {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (left[i] !== right[i]) return left[i] - right[i];
  return 0;
}

function resultFor(freshness: FreshnessStatus, reason: string, source: string, revision: string | null, fixture: string | null, checks = ['resource-integrity.revision']): ValidationResult {
  const status: EvidenceStatus = freshness === 'fresh' ? 'pass'
    : freshness === 'stale' ? 'not-verified'
      : freshness === 'mismatched' ? 'fail'
        : freshness === 'malformed' ? 'malformed' : 'unverified';
  return {
    status,
    freshness_status: freshness,
    reason,
    provenance: { schema_version: 1, source, checks: [...new Set(checks)].sort(utf8Compare), revision, fixture },
  };
}

export function inspectRevision(options: {
  resourceRoot: string;
  packageVersion?: string;
  packageRevision?: string;
  packageName?: string;
  source?: string;
  fixture?: string | null;
}): ValidationResult {
  const root = path.resolve(options.resourceRoot);
  const source = options.source ?? 'architecture-guard.validate-setup';
  const marker = markerPath(root);
  let bytes: Buffer;
  try {
    bytes = readStableFile(marker);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT' || (error instanceof Error && /unable to read .*revision/.test(error.message) && !fs.existsSync(marker))) {
      return resultFor('unverified', 'marker-absent', source, options.packageRevision ?? options.packageVersion ?? null, options.fixture ?? null);
    }
    if (error instanceof Error && (error.message.includes('unable to read')
      || error.message.includes('symlink') || error.message.includes('not a regular file'))) {
      return resultFor('unverified', 'unreadable', source, options.packageRevision ?? options.packageVersion ?? null, options.fixture ?? null);
    }
    return resultFor('malformed', error instanceof Error ? error.message.replace(/^Resource integrity:\s*/, '') : 'malformed-marker', source, options.packageRevision ?? options.packageVersion ?? null, options.fixture ?? null);
  }
  let parsed: RevisionMarker;
  try {
    parsed = markerSchema.parse(parseCanonicalJson(bytes));
  } catch (error) {
    return resultFor('malformed', error instanceof Error ? error.message.replace(/^Resource integrity:\s*/, '') : 'malformed-marker', source, options.packageRevision ?? options.packageVersion ?? null, options.fixture ?? null);
  }
  if (!options.packageVersion || !options.packageRevision || (options.packageName && options.packageName !== 'architecture-guard')) {
    return resultFor('unverified', 'current-package-identity-unavailable', source, options.packageRevision ?? options.packageVersion ?? null, options.fixture ?? null);
  }
  let currentDigest: string;
  try {
    currentDigest = resourceDigest(root);
  } catch {
    return resultFor('unverified', 'resource-inspection-unavailable', source, options.packageRevision, options.fixture ?? null);
  }
  const knownProvenance = parsed.provenance.source === MARKER_SOURCE
    && parsed.provenance.algorithm === MANIFEST_ALGORITHM
    && parsed.provenance.path_encoding === 'utf-8-nfc'
    && parsed.provenance.path_order === 'utf8-byte-order'
    && parsed.provenance.record_format === 'path-nul-decimal-byte-length-nul-lowercase-sha256-lf'
    && JSON.stringify(parsed.provenance.include_rules) === JSON.stringify(['approved regular files below resource_root'])
    && JSON.stringify(parsed.provenance.exclude_rules) === JSON.stringify(EXCLUDE_RULES);
  if (!knownProvenance) {
    return resultFor('unverified', 'non-authoritative-provenance', source, options.packageRevision, options.fixture ?? null);
  }
  if (parsed.provenance.resource_root !== root || parsed.provenance.manifest_revision !== parsed.package_revision) {
    return resultFor('mismatched', 'package-or-resource-root-binding-mismatch', source, options.packageRevision, options.fixture ?? null);
  }
  if (parsed.package_name !== (options.packageName ?? 'architecture-guard')
    || parsed.package_version !== options.packageVersion
    || parsed.resource_digest !== currentDigest) {
    return resultFor('mismatched', 'package-or-resource-binding-mismatch', source, options.packageRevision, options.fixture ?? null);
  }
  const comparison = compareVersions(parsed.package_revision, options.packageRevision);
  if (comparison > 0) return resultFor('mismatched', 'installed-ahead-of-current', source, options.packageRevision, options.fixture ?? null);
  if (comparison < 0) return resultFor('stale', 'installed-revision-is-older', source, options.packageRevision, options.fixture ?? null);
  return resultFor('fresh', 'installed-revision-matches-current', source, options.packageRevision, options.fixture ?? null);
}

export function validateMutationManifest(input: unknown, fixtureRoot: string): MutationManifest {
  const manifest = mutationManifestSchema.parse(input);
  const arrays = [manifest.create, manifest.replace, manifest.backup, manifest.remove, manifest.reserved];
  const normalized = arrays.map(items => items.map(canonicalRelativePath));
  for (const items of normalized) {
    if (new Set(items).size !== items.length || items.some((item, index) => index > 0 && utf8Compare(items[index - 1], item) >= 0)) {
      fail('mutation manifest entries must be sorted and unique');
    }
  }
  const root = path.resolve(fixtureRoot);
  if (manifest.root !== '.') fail('mutation manifest root is outside the fixture');
  for (const item of normalized.flat()) containedPath(root, item);
  return { root: manifest.root, create: normalized[0], replace: normalized[1], backup: normalized[2], remove: normalized[3], reserved: normalized[4] };
}

/**
 * Copy the installer-owned resource directories and publish their marker as one
 * bounded transaction. The backup lives beside, not below, resourceRoot so it
 * can never enter the digest being published.
 */
export function installResourceTransaction(options: {
  resourceRoot: string;
  sourceRoot: string;
  resourceDirs: string[];
  overwrite?: string;
  packageVersion: string;
  packageRevision?: string;
  publishMarker?: boolean;
}): RevisionMarker | null {
  const resourceRoot = path.resolve(options.resourceRoot);
  const sourceRoot = path.resolve(options.sourceRoot);
  fs.mkdirSync(resourceRoot, { recursive: true });
  const backup = path.join(path.dirname(resourceRoot), `.${path.basename(resourceRoot)}-backup-${process.pid}-${crypto.randomBytes(6).toString('hex')}`);
  const previous = new Map<string, boolean>();
  const priorMarker = snapshotMarker(markerPath(resourceRoot));
  let backupCreated = false;
  try {
    fs.mkdirSync(backup, { recursive: false });
    backupCreated = true;
    for (const directory of options.resourceDirs) {
      const relative = canonicalRelativePath(directory);
      const source = containedPath(sourceRoot, relative);
      const destination = containedPath(resourceRoot, relative);
      const sourceStat = fs.lstatSync(source);
      if (sourceStat.isSymbolicLink() || !sourceStat.isDirectory()) fail(`resource source is not a directory: ${relative}`);
      const destinationStat = fs.lstatSync(destination, { throwIfNoEntry: false });
      if (destinationStat?.isSymbolicLink()) fail(`resource destination is a symlink: ${relative}`);
      previous.set(relative, Boolean(destinationStat));
      if (destinationStat) fs.cpSync(destination, path.join(backup, ...relative.split('/')), { recursive: true, force: true });
      if (options.overwrite === 'skip' && destinationStat) continue;
      fs.cpSync(source, destination, { recursive: true, force: relative !== 'ui-templates' || options.overwrite === 'replace' });
    }
    if (options.publishMarker === false) return null;
    return publishRevisionMarker({
      resourceRoot,
      packageVersion: options.packageVersion,
      packageRevision: options.packageRevision,
    });
  } catch (error) {
    let rollbackError: unknown;
    for (const [relative, existed] of previous) {
      const destination = path.join(resourceRoot, ...relative.split('/'));
      try {
        fs.rmSync(destination, { recursive: true, force: false });
        if (existed) fs.cpSync(path.join(backup, ...relative.split('/')), destination, { recursive: true, force: false });
      } catch (resourceRollbackError) {
        rollbackError = resourceRollbackError;
      }
    }
    try {
      restoreMarker(markerPath(resourceRoot), priorMarker);
    } catch (markerRollbackError) {
      rollbackError = markerRollbackError;
    }
    if (rollbackError) {
      const recovery = new Error('Resource integrity: recovery-required', { cause: error }) as Error & { rollbackError?: unknown };
      recovery.rollbackError = rollbackError;
      throw recovery;
    }
    throw error;
  } finally {
    if (backupCreated) {
      try { fs.rmSync(backup, { recursive: true, force: false }); } catch { /* bounded cleanup failure is not a broad deletion */ }
    }
  }
}

export function validationResultJson(result: ValidationResult): string {
  const provenance = resultProvenanceSchema.parse(result.provenance);
  if (new Set(provenance.checks).size !== provenance.checks.length
    || provenance.checks.some((check, index) => index > 0 && utf8Compare(provenance.checks[index - 1], check) >= 0)) {
    fail('validation result checks must be sorted and unique');
  }
  if (provenance.fixture !== null) canonicalRelativePath(provenance.fixture);
  if (!STATUS_VALUES.includes(result.status) || (result.freshness_status !== null && !FRESHNESS_VALUES.includes(result.freshness_status))) {
    fail('invalid validation result status');
  }
  if (result.freshness_status !== null) {
    const expected: Record<FreshnessStatus, EvidenceStatus> = {
      fresh: 'pass',
      stale: 'not-verified',
      mismatched: 'fail',
      malformed: 'malformed',
      unverified: 'unverified',
    };
    if (result.status !== expected[result.freshness_status]) fail('freshness and evidence status do not agree');
  }
  if (!result.reason.trim()) fail('validation result reason is required');
  return canonicalJson({
    freshness_status: result.freshness_status,
    provenance: result.provenance,
    reason: result.reason,
    status: result.status,
  });
}

export const serializeCanonicalJson = canonicalJson;
export const computeResourceDigest = resourceDigest;
export const validateRevision = inspectRevision;
export const validateRelativePath = canonicalRelativePath;
export const computeManifest = resourceManifest;
export const readRevisionMarker = inspectRevision;
export const serializeValidationResult = validationResultJson;
