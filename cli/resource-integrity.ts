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
  manifest_revision: z.union([semver, z.literal('1')]),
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

const publicMutationManifestSchema = z.object({
  schema_version: z.literal(1),
  fixture_root: z.literal('.'),
  create: z.array(relativePath),
  replace: z.array(relativePath),
  backup: z.array(relativePath),
  remove: z.array(relativePath),
  reserved_marker_paths: z.array(relativePath),
}).strict();

export type MutationManifest = {
  root: '.';
  create: string[];
  replace: string[];
  backup: string[];
  remove: string[];
  reserved: string[];
};

const decoder = new TextDecoder('utf-8', { fatal: true });
const MARKER_EXCLUSIONS = new Set([MARKER_NAME]);
const EXCLUDE_RULES = [
  MARKER_NAME,
  '.architecture-guard-*.tmp',
  '.architecture-guard-*.bak',
  'VCS components (.git, .hg, .svn)',
  'compiled tests under test, tests, or __tests__',
  'paths ending in .test.* or .spec.*',
  'top-level config.yml',
  'mutable workspace state (queue.yml, queue/**, pr-queue.yml, pr-queue/**)',
];
export const PRESERVED_RESOURCE_SYMLINK_WARNING = '  ! Revision marker not published: a preserved resource prevents a bounded integrity digest; freshness is unverified.';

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
  return validateContainedPath(base, candidate);
}

/** Validate an already-resolved candidate before callers inspect metadata or content. */
export function validateContainedPath(root: string, candidateAbsolute: string, kind = 'path'): string {
  if (!path.isAbsolute(candidateAbsolute)) fail(`${kind} must be absolute: ${candidateAbsolute}`);
  const base = path.resolve(root);
  const candidate = path.resolve(candidateAbsolute);
  if (!pathInside(base, candidate)) fail(`path escapes approved root: ${candidate}`);
  const rootStat = fs.lstatSync(base, { throwIfNoEntry: false });
  if (rootStat?.isSymbolicLink()) fail(`${kind} root is a symlink: ${base}`);
  let current = base;
  for (const part of path.relative(base, candidate).split(path.sep)) {
    if (!part) continue;
    current = path.join(current, part);
    const stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (stat?.isSymbolicLink()) fail(`symlink ${kind} is not allowed: ${candidateAbsolute}`);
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

export function readStableResource(filePath: string): Buffer;
export function readStableResource(root: string, relative: string, hooks?: unknown): { status: 'pass'; content: Buffer } | { status: 'unverified'; reason: string };
export function readStableResource(rootOrFile: string, relative?: string, hooks?: unknown): Buffer | { status: 'pass'; content: Buffer } | { status: 'unverified'; reason: string } {
  if (relative === undefined) return readStableFile(rootOrFile);
  const root = path.resolve(rootOrFile);
  let absolute: string;
  try {
    absolute = validateContainedPath(root, path.resolve(root, ...canonicalRelativePath(relative).split('/')), 'resource');
    const preflight = fs.lstatSync(absolute);
    if (preflight.isSymbolicLink() || !preflight.isFile()) fail(`resource is not a regular file: ${relative}`);
    const hook = typeof hooks === 'function'
      ? hooks
      : (hooks as { beforeRead?: () => void; beforeConsume?: () => void; afterRead?: () => void } | undefined)?.beforeRead
        ?? (hooks as { beforeRead?: () => void; beforeConsume?: () => void; afterRead?: () => void } | undefined)?.beforeConsume
        ?? (hooks as { beforeRead?: () => void; beforeConsume?: () => void; afterRead?: () => void } | undefined)?.afterRead;
    if (hook) hook();
    validateContainedPath(root, absolute, 'resource');
    const afterHook = fs.lstatSync(absolute);
    if (afterHook.isSymbolicLink() || !afterHook.isFile() || statIdentity(preflight) !== statIdentity(afterHook)) {
      fail(`resource changed after preflight: ${relative}`);
    }
    return { status: 'pass', content: readStableFile(absolute) };
  } catch (error) {
    return {
      status: 'unverified',
      reason: error instanceof Error ? error.message.replace(/^Resource integrity:\s*/, '') : 'resource changed during read',
    };
  }
}

function shouldExclude(parts: string[], relative: string): boolean {
  if (relative === MARKER_NAME || relative.startsWith(`.${MARKER_NAME}.`)) return true;
  if (relative.startsWith('.architecture-guard-') && (relative.endsWith('.tmp') || relative.endsWith('.bak'))) return true;
  if (relative === 'config.yml' || relative === 'queue.yml' || relative === 'pr-queue.yml') return true;
  if (/^(?:pr-)?queue(?:\/|$)/u.test(relative)) return true;
  if (parts.some(part => part === '.git' || part === '.hg' || part === '.svn')) return true;
  if (parts.some(part => part === 'test' || part === 'tests' || part === '__tests__')) return true;
  if (parts.some(part => /^tests?(?:\.[^/]+)?$/u.test(part))) return true;
  return /(?:^|\/)[^/]+\.test\.[^/]+$/u.test(relative) || /(?:^|\/)[^/]+\.spec\.[^/]+$/u.test(relative);
}

type ManifestEntry = { path: string; bytes: Buffer; digest: string };

function collectEntries(root: string, exclusions: Set<string>): ManifestEntry[] {
  const rootPath = path.resolve(root);
  const rootStat = fs.lstatSync(rootPath);
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) fail(`resource root is not a real directory: ${root}`);
  const rootIdentity = statIdentity(rootStat);
  const rootReal = fs.realpathSync(rootPath);
  const entries: ManifestEntry[] = [];
  const verifyDirectory = (dir: string, expectedReal: string, expectedIdentity: string, label: string) => {
    let current: fs.Stats;
    try {
      current = fs.lstatSync(dir);
    } catch (error) {
      throw new Error(`Resource integrity: directory changed during inspection: ${label}`, { cause: error });
    }
    if (current.isSymbolicLink() || !current.isDirectory() || statIdentity(current) !== expectedIdentity) {
      fail(`directory changed during inspection: ${label}`);
    }
    let real: string;
    try {
      real = fs.realpathSync(dir);
    } catch (error) {
      fail(`directory changed during inspection: ${label}`);
      throw error;
    }
    if (real !== expectedReal) fail(`symlink substitution rejected: ${label}`);
  };
  const walk = (dir: string, prefix: string, expectedReal: string, expectedIdentity: string) => {
    verifyDirectory(dir, expectedReal, expectedIdentity, prefix || rootPath);
    const names = fs.readdirSync(dir).sort(utf8Compare);
    verifyDirectory(dir, expectedReal, expectedIdentity, prefix || rootPath);
    const items = names.map(name => {
      const relative = prefix ? `${prefix}/${name}` : name;
      const canonical = canonicalRelativePath(relative);
      return { name, relative, canonical, parts: canonical.split('/') };
    }).filter(item => !(shouldExclude(item.parts, item.canonical) || exclusions.has(item.canonical)));
    const seenHere = new Map<string, string>();
    for (const item of items) {
      const previous = seenHere.get(item.canonical);
      if (previous && previous !== item.relative) fail(`normalized path collision: ${item.relative}`);
      seenHere.set(item.canonical, item.relative);
    }
    for (const item of items) {
      const absolute = path.join(dir, item.name);
      if (!pathInside(rootPath, absolute)) fail(`path escapes approved root: ${item.canonical}`);
      const expectedItemReal = path.join(expectedReal, item.name);
      const verifyItem = () => {
        if (fs.lstatSync(absolute, { throwIfNoEntry: false })?.isSymbolicLink()) fail(`included symlink rejected: ${item.canonical}`);
        let real: string;
        try {
          real = fs.realpathSync(absolute);
        } catch (error) {
          throw new Error(`Resource integrity: included path is not accessible: ${item.canonical}`, { cause: error });
        }
        if (real !== expectedItemReal) fail(`symlink substitution rejected: ${item.canonical}`);
      };
      verifyItem();
      const stat = fs.lstatSync(absolute);
      if (stat.isSymbolicLink()) fail(`included symlink rejected: ${item.canonical}`);
      verifyItem();
      const itemIdentity = statIdentity(stat);
      if (stat.isDirectory()) {
        walk(absolute, item.relative, expectedItemReal, itemIdentity);
        const after = fs.lstatSync(absolute);
        if (after.isSymbolicLink() || !after.isDirectory() || statIdentity(after) !== itemIdentity || fs.realpathSync(absolute) !== expectedItemReal) {
          fail(`directory changed during inspection: ${item.canonical}`);
        }
      } else if (stat.isFile()) {
        const bytes = readStableFile(absolute);
        const after = fs.lstatSync(absolute);
        if (after.isSymbolicLink() || !after.isFile() || statIdentity(after) !== itemIdentity || fs.realpathSync(absolute) !== expectedItemReal) {
          fail(`file changed during inspection: ${item.canonical}`);
        }
        entries.push({ path: item.canonical, bytes, digest: crypto.createHash('sha256').update(bytes).digest('hex') });
      } else {
        fail(`included special file rejected: ${item.canonical}`);
      }
    }
  };
  walk(rootPath, '', rootReal, rootIdentity);
  const endStat = fs.lstatSync(rootPath);
  if (statIdentity(rootStat) !== statIdentity(endStat) || rootIdentity !== statIdentity(endStat) || fs.realpathSync(rootPath) !== rootReal) {
    fail('resource root changed during inspection');
  }
  return entries.sort((a, b) => utf8Compare(a.path, b.path));
}

type DigestOptions = { backupExclusions?: string[] };

function configuredExclusionPaths(input: string[] | DigestOptions | undefined): string[] {
  return Array.isArray(input) ? input : input?.backupExclusions ?? [];
}

export function resourceManifest(root: string, configuredExclusions: string[] | DigestOptions = []): string {
  const exclusions = new Set<string>(MARKER_EXCLUSIONS);
  for (const exclusion of configuredExclusionPaths(configuredExclusions)) exclusions.add(canonicalRelativePath(exclusion));
  const entries = collectEntries(root, exclusions);
  return entries.map(entry => `${entry.path}\0${entry.bytes.byteLength}\0${entry.digest}\n`).join('');
}

export function resourceDigest(root: string, configuredExclusions: string[] | DigestOptions = []): string {
  return `sha256:${crypto.createHash('sha256').update(Buffer.from(resourceManifest(root, configuredExclusions), 'utf8')).digest('hex')}`;
}

export function computeResourceDigest(root: string, options: DigestOptions = {}): {
  resource_digest: string;
  provenance: Record<string, unknown>;
} {
  const backupExclusions = configuredExclusionPaths(options);
  return {
    resource_digest: resourceDigest(root, options).replace(/^sha256:/, ''),
    provenance: {
      algorithm: MANIFEST_ALGORITHM,
      path_encoding: 'utf-8-nfc',
      path_order: 'utf8-byte-order',
      record_format: 'path-nul-decimal-byte-length-nul-lowercase-sha256-lf',
      resource_root: path.resolve(root).normalize('NFC'),
      include_rules: ['approved regular files below resource_root'],
      exclude_rules: [...EXCLUDE_RULES, ...backupExclusions.map(canonicalRelativePath)],
      manifest_revision: '1',
    },
  };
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
  if (bytes.length >= 3 && bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))) fail('marker BOM is not allowed');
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
  if (current?.isDirectory() && !current.isSymbolicLink()) fail(`marker restore target is a directory: ${destination}`);
  if (!snapshot.exists) {
    if (current) {
      fs.unlinkSync(destination);
      syncDirectory(directory);
    }
    return;
  }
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
  const rootIdentity = path.resolve(options.resourceRoot).normalize('NFC');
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
      resource_root: rootIdentity,
      include_rules: options.includeRules ?? ['approved regular files below resource_root'],
      exclude_rules: options.excludeRules ?? EXCLUDE_RULES,
      manifest_revision: packageRevision,
    },
  });
}

export function serializeRevisionMarker(marker: unknown): string {
  return canonicalJson(markerSchema.parse(marker));
}

export function publishRevisionMarker(options: {
  resourceRoot: string;
  packageVersion: string;
  packageRevision?: string;
  configuredExclusions?: string[];
}): RevisionMarker {
  if (options.configuredExclusions?.length) {
    fail('configured exclusions are not supported by revision inspection');
  }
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

function markerBytesFromInput(input: Record<string, unknown>): Buffer | undefined {
  const bytes = input.markerBytes;
  if (bytes === undefined || bytes === null) return undefined;
  if (Buffer.isBuffer(bytes)) return bytes;
  if (typeof bytes === 'string') return Buffer.from(bytes, 'utf8');
  fail('markerBytes must be UTF-8 bytes');
}

function resultRevision(currentRevision: string | undefined, packageVersion: string | undefined): string | null {
  if (currentRevision && semver.safeParse(currentRevision).success) return currentRevision;
  if (packageVersion && semver.safeParse(packageVersion).success) return packageVersion;
  return null;
}

function hasAuthoritativeMarkerProvenance(provenance: RevisionMarker['provenance']): boolean {
  return provenance.source === MARKER_SOURCE
    && provenance.algorithm === MANIFEST_ALGORITHM
    && provenance.path_encoding === 'utf-8-nfc'
    && provenance.path_order === 'utf8-byte-order'
    && provenance.record_format === 'path-nul-decimal-byte-length-nul-lowercase-sha256-lf'
    && JSON.stringify(provenance.include_rules) === JSON.stringify(['approved regular files below resource_root'])
    && JSON.stringify(provenance.exclude_rules) === JSON.stringify(EXCLUDE_RULES);
}

function evaluateRevisionResult(input: Record<string, unknown>): ValidationResult {
  const source = typeof input.source === 'string' ? input.source : 'architecture-guard.evaluate-revision';
  const fixture = typeof input.fixture === 'string' ? input.fixture : null;
  const currentRevision = typeof input.currentRevision === 'string' ? input.currentRevision : undefined;
  const packageName = typeof input.packageName === 'string' ? input.packageName : 'architecture-guard';
  const packageVersion = typeof input.packageVersion === 'string' ? input.packageVersion : undefined;
  const currentDigest = typeof input.resourceDigest === 'string'
    ? input.resourceDigest
    : typeof input.currentResourceDigest === 'string' ? input.currentResourceDigest : undefined;
  const revisionForResult = resultRevision(currentRevision, packageVersion);
  if (input.markerError || input.markerReadable === false) {
    return resultFor('unverified', 'unreadable', source, revisionForResult, fixture);
  }
  const bytes = markerBytesFromInput(input);
  if (!bytes) return resultFor('unverified', 'marker-absent', source, revisionForResult, fixture);
  let raw: unknown;
  try {
    raw = parseCanonicalJson(bytes);
  } catch {
    return resultFor('malformed', 'malformed-marker', source, revisionForResult, fixture);
  }
  const marker = markerSchema.safeParse(raw);
  if (!marker.success) {
    return resultFor('malformed', 'malformed-marker', source, revisionForResult, fixture);
  }
  const parsed = marker.data;
  if (packageName !== 'architecture-guard' || packageVersion === undefined || !semver.safeParse(packageVersion).success) {
    return resultFor('unverified', 'current-package-identity-unavailable', source, revisionForResult, fixture);
  }
  if (currentRevision === undefined || !semver.safeParse(currentRevision).success
    || currentDigest === undefined || typeof input.resourceRoot !== 'string') {
    return resultFor('unverified', 'current-comparison-unavailable', source, revisionForResult, fixture);
  }
  const expectedRoot = path.resolve(input.resourceRoot).normalize('NFC');
  if (input.provenanceAuthority === false || !hasAuthoritativeMarkerProvenance(parsed.provenance)) {
    return resultFor('unverified', 'non-authoritative-provenance', source, currentRevision, fixture);
  }
  if (parsed.provenance.resource_root !== expectedRoot
    || parsed.package_name !== packageName
    || parsed.package_version !== packageVersion
    || parsed.resource_digest !== currentDigest
    || parsed.provenance.manifest_revision !== parsed.package_revision) {
    return resultFor('mismatched', 'package-or-resource-binding-mismatch', source, currentRevision, fixture);
  }
  const comparison = compareVersions(parsed.package_revision, currentRevision);
  if (comparison > 0) return resultFor('mismatched', 'installed-ahead-of-current', source, currentRevision, fixture);
  if (comparison < 0) return resultFor('stale', 'installed-revision-is-older', source, currentRevision, fixture);
  return resultFor('fresh', 'installed-revision-matches-current', source, currentRevision, fixture);
}

export function evaluateRevision(input: Record<string, unknown>): ValidationResult {
  return evaluateRevisionResult(input);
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
  const revision = resultRevision(options.packageRevision, options.packageVersion);
  const marker = markerPath(root);
  let bytes: Buffer;
  try {
    bytes = readStableFile(marker);
  } catch (error) {
    const cause = error instanceof Error ? (error as Error & { cause?: NodeJS.ErrnoException }).cause : undefined;
    const code = (error as NodeJS.ErrnoException).code ?? cause?.code;
    if (code === 'ENOENT') {
      return resultFor('unverified', 'marker-absent', source, revision, options.fixture ?? null);
    }
    return resultFor('unverified', 'unreadable', source, revision, options.fixture ?? null);
  }
  let parsed: RevisionMarker;
  try {
    parsed = markerSchema.parse(parseCanonicalJson(bytes));
  } catch (error) {
    return resultFor('malformed', error instanceof Error ? error.message.replace(/^Resource integrity:\s*/, '') : 'malformed-marker', source, revision, options.fixture ?? null);
  }
  if (!options.packageVersion || !options.packageRevision
    || !semver.safeParse(options.packageVersion).success
    || !semver.safeParse(options.packageRevision).success
    || (options.packageName && options.packageName !== 'architecture-guard')) {
    return resultFor('unverified', 'current-package-identity-unavailable', source, revision, options.fixture ?? null);
  }
  let currentDigest: string;
  try {
    currentDigest = resourceDigest(root);
  } catch {
    return resultFor('unverified', 'resource-inspection-unavailable', source, revision, options.fixture ?? null);
  }
  if (!hasAuthoritativeMarkerProvenance(parsed.provenance)) {
    return resultFor('unverified', 'non-authoritative-provenance', source, options.packageRevision, options.fixture ?? null);
  }
  if (parsed.provenance.resource_root !== root.normalize('NFC') || parsed.provenance.manifest_revision !== parsed.package_revision) {
    return resultFor('mismatched', 'package-or-resource-root-binding-mismatch', source, options.packageRevision, options.fixture ?? null);
  }
  if (parsed.package_name !== (options.packageName ?? 'architecture-guard')
    || parsed.package_version !== options.packageVersion) {
    return resultFor('mismatched', 'package-binding-mismatch', source, options.packageRevision, options.fixture ?? null);
  }
  if (parsed.resource_digest !== currentDigest) {
    return resultFor('mismatched', 'installed-resources-changed', source, options.packageRevision, options.fixture ?? null);
  }
  const comparison = compareVersions(parsed.package_revision, options.packageRevision);
  if (comparison > 0) return resultFor('mismatched', 'installed-ahead-of-current', source, options.packageRevision, options.fixture ?? null);
  if (comparison < 0) return resultFor('stale', 'installed-revision-is-older', source, options.packageRevision, options.fixture ?? null);
  return resultFor('fresh', 'installed-revision-matches-current', source, options.packageRevision, options.fixture ?? null);
}

export function validateMutationManifest(input: unknown, fixtureRoot = '.'): MutationManifest {
  const publicManifest = publicMutationManifestSchema.parse(input);
  const manifest = {
    root: publicManifest.fixture_root,
    create: publicManifest.create,
    replace: publicManifest.replace,
    backup: publicManifest.backup,
    remove: publicManifest.remove,
    reserved: publicManifest.reserved_marker_paths,
  };
  const arrays = [manifest.create, manifest.replace, manifest.backup, manifest.remove, manifest.reserved];
  const normalized = arrays.map(items => items.map(canonicalRelativePath));
  for (const items of normalized) {
    if (new Set(items).size !== items.length || items.some((item, index) => index > 0 && utf8Compare(items[index - 1], item) >= 0)) {
      fail('mutation manifest entries must be sorted and unique');
    }
  }
  const mutationSets = normalized.slice(0, 4);
  const allMutations = new Set<string>();
  for (const entries of mutationSets) {
    for (const entry of entries) {
      if (allMutations.has(entry)) fail(`mutation manifest overlap: ${entry}`);
      allMutations.add(entry);
    }
  }
  for (const entry of normalized[4]) {
    if (allMutations.has(entry)) fail(`reserved mutation path overlaps: ${entry}`);
  }
  const root = path.resolve(fixtureRoot);
  if (manifest.root !== '.') fail('mutation manifest root is outside the fixture');
  for (const item of normalized.flat()) containedPath(root, item);
  return { root: manifest.root, create: normalized[0], replace: normalized[1], backup: normalized[2], remove: normalized[3], reserved: normalized[4] };
}

export function validateArchiveIdentity(input: {
  archive: string;
  fixtureRoot: string;
  beforeMaterialize?: () => void;
}): { status: 'unsupported' | 'unverified'; reason: string } {
  let fd: number | undefined;
  try {
    const archivePath = path.isAbsolute(input.archive)
      ? input.archive : path.resolve(input.fixtureRoot, input.archive);
    const archive = validateContainedPath(input.fixtureRoot, archivePath, 'archive');
    const before = fs.lstatSync(archive);
    if (before.isSymbolicLink() || !before.isFile()) fail('archive is not a regular file');
    fd = fs.openSync(archive, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
    const opened = fs.fstatSync(fd);
    if (statIdentity(before) !== statIdentity(opened)) return { status: 'unverified', reason: 'archive-identity-changed-before-materialization' };
    input.beforeMaterialize?.();
    const after = fs.lstatSync(archive, { throwIfNoEntry: false });
    if (!after || after.isSymbolicLink() || !after.isFile() || statIdentity(before) !== statIdentity(after)
      || statIdentity(opened) !== statIdentity(fs.fstatSync(fd))) {
      return { status: 'unverified', reason: 'archive-identity-changed-before-materialization' };
    }
    return { status: 'unsupported', reason: 'archive-materialization-is-not-supported' };
  } catch (error) {
    return { status: 'unverified', reason: error instanceof Error ? error.message.replace(/^Resource integrity:\s*/, '') : 'archive-identity-unverified' };
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

type OwnedFileState = { existed: boolean; content?: Buffer; mode?: number };
type OwnedBaseHandle = { fd: number; descriptorBase: string | null };

function descriptorDirectoryBase(): string | null {
  for (const candidate of ['/proc/self/fd', '/dev/fd']) {
    try {
      if (fs.statSync(candidate).isDirectory()) return candidate;
    } catch {
      /* try the next descriptor path */
    }
  }
  return null;
}

function openOwnedBase(basePath: string): OwnedBaseHandle | null {
  try {
    const fd = fs.openSync(basePath, fs.constants.O_RDONLY | (fs.constants.O_DIRECTORY ?? 0));
    return { fd, descriptorBase: descriptorDirectoryBase() };
  } catch (error) {
    if (process.platform === 'win32') return null;
    throw error;
  }
}

function sameOwnedFileState(left: OwnedFileState, right: OwnedFileState): boolean {
  if (left.existed !== right.existed) return false;
  if (!left.existed) return true;
  return left.mode === right.mode && (left.content ?? Buffer.alloc(0)).equals(right.content ?? Buffer.alloc(0));
}

function withOwnedFilePath<T>(
  basePath: string,
  baseHandle: OwnedBaseHandle | null,
  relativeParts: string[],
  createMissing: boolean,
  display: string,
  action: (filePath: string) => T,
): T {
  if (baseHandle?.descriptorBase) {
    const directoryFlags = fs.constants.O_RDONLY | (fs.constants.O_DIRECTORY ?? 0) | (fs.constants.O_NOFOLLOW ?? 0);
    let currentFd = baseHandle.fd;
    let childFd: number | undefined;
    try {
      for (const part of relativeParts.slice(0, -1)) {
        const nextPath = path.join(baseHandle.descriptorBase, String(currentFd), part);
        let nextFd: number;
        try {
          nextFd = fs.openSync(nextPath, directoryFlags);
        } catch (error) {
          const code = (error as NodeJS.ErrnoException).code;
          if (createMissing && code === 'ENOENT') {
            fs.mkdirSync(nextPath);
            nextFd = fs.openSync(nextPath, directoryFlags);
          } else {
            if (code === 'ELOOP' || code === 'ENOTDIR') fail(`owned file path is not safely contained: ${display}`);
            throw error;
          }
        }
        if (childFd !== undefined) fs.closeSync(childFd);
        childFd = nextFd;
        currentFd = nextFd;
      }
      const filePath = path.join(baseHandle.descriptorBase, String(currentFd), relativeParts[relativeParts.length - 1]);
      if (fs.lstatSync(filePath, { throwIfNoEntry: false })?.isSymbolicLink()) fail(`symlink owned file path is not allowed: ${display}`);
      return action(filePath);
    } finally {
      if (childFd !== undefined) fs.closeSync(childFd);
    }
  }
  let current = path.resolve(basePath);
  for (const part of relativeParts.slice(0, -1)) {
    current = path.join(current, part);
    const stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (stat?.isSymbolicLink()) fail(`symlink owned file path is not allowed: ${display}`);
    if (!stat) {
      if (!createMissing) {
        const missing = new Error(`ENOENT: owned file parent missing: ${current}`) as NodeJS.ErrnoException;
        missing.code = 'ENOENT';
        throw missing;
      }
      fs.mkdirSync(current);
    } else if (!stat.isDirectory()) {
      fail(`owned file parent is not a directory: ${display}`);
    }
  }
  const filePath = path.join(current, relativeParts[relativeParts.length - 1]);
  if (fs.lstatSync(filePath, { throwIfNoEntry: false })?.isSymbolicLink()) fail(`symlink owned file path is not allowed: ${display}`);
  return action(filePath);
}

function captureOwnedFileState(basePath: string, baseHandle: OwnedBaseHandle | null, relativeParts: string[], display: string): OwnedFileState {
  try {
    return withOwnedFilePath(basePath, baseHandle, relativeParts, false, display, filePath => {
      const stat = fs.lstatSync(filePath, { throwIfNoEntry: false });
      if (!stat) return { existed: false };
      if (stat.isSymbolicLink() || !stat.isFile()) fail(`owned file is not a regular file: ${display}`);
      const content = readStableFile(filePath);
      const after = fs.lstatSync(filePath);
      if (after.isSymbolicLink() || !after.isFile()) fail(`owned file changed during capture: ${display}`);
      return { existed: true, content, mode: after.mode & 0o777 };
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { existed: false };
    throw error;
  }
}

function restoreOwnedFileState(basePath: string, baseHandle: OwnedBaseHandle | null, relativeParts: string[], state: OwnedFileState, display: string): void {
  if (!state.existed) {
    try {
      withOwnedFilePath(basePath, baseHandle, relativeParts, false, display, filePath => {
        const stat = fs.lstatSync(filePath, { throwIfNoEntry: false });
        if (!stat) return;
        if (stat.isSymbolicLink() || !stat.isFile()) fail(`owned file rollback target is not a regular file: ${display}`);
        fs.unlinkSync(filePath);
      });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
      throw error;
    }
    return;
  }
  withOwnedFilePath(basePath, baseHandle, relativeParts, true, display, filePath => {
    const stat = fs.lstatSync(filePath, { throwIfNoEntry: false });
    if (stat?.isSymbolicLink() || (stat && !stat.isFile())) fail(`owned file rollback target is not a regular file: ${display}`);
    const fd = fs.openSync(filePath, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_TRUNC | (fs.constants.O_NOFOLLOW ?? 0), state.mode ?? 0o644);
    try {
      fs.writeFileSync(fd, state.content ?? Buffer.alloc(0));
      if (state.mode !== undefined) fs.fchmodSync(fd, state.mode);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
  });
}

type OwnedMutationWrite = string | Buffer;

export function runOwnedMutation(input: {
  fixtureRoot: string;
  manifest: unknown;
  hooks?: { fail?: string };
  writes: Record<string, OwnedMutationWrite>;
}): { status: 'pass' | 'fail'; reason: string } {
  const manifest = validateMutationManifest(input.manifest, input.fixtureRoot);
  const root = path.resolve(input.fixtureRoot);
  const allowed = new Set([...manifest.create, ...manifest.replace]);
  const snapshots = new Map<string, { existed: boolean; content?: Buffer; mode?: number }>();
  const temporary: string[] = [];
  try {
    for (const [relative, value] of Object.entries(input.writes)) {
      const normalized = canonicalRelativePath(relative);
      if (!allowed.has(normalized)) fail(`write is outside mutation allowlist: ${relative}`);
      const destination = containedPath(root, normalized);
      const stat = fs.lstatSync(destination, { throwIfNoEntry: false });
      if (stat?.isSymbolicLink() || (stat && !stat.isFile())) fail(`mutation target is not a regular file: ${relative}`);
      if (!snapshots.has(normalized)) {
        snapshots.set(normalized, stat
          ? { existed: true, content: readStableFile(destination), mode: stat.mode & 0o777 }
          : { existed: false });
      }
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      const temp = path.join(root, `.${MARKER_NAME}.mutation-${process.pid}-${crypto.randomBytes(6).toString('hex')}.tmp`);
      validateContainedPath(root, temp, 'mutation temporary');
      temporary.push(temp);
      fs.writeFileSync(temp, value);
      if (input.hooks?.fail === 'fsync') fail('injected fsync failure');
      const tempFd = fs.openSync(temp, fs.constants.O_RDONLY);
      try { fs.fsyncSync(tempFd); } finally { fs.closeSync(tempFd); }
      if (input.hooks?.fail === 'rename') fail('injected rename failure');
      fs.renameSync(temp, destination);
    }
    if (input.hooks?.fail === 'rollback') fail('injected rollback failure');
    if (input.hooks?.fail === 'cleanup') fail('injected cleanup failure');
    return { status: 'pass', reason: 'mutation-complete' };
  } catch (error) {
    if (input.hooks?.fail === 'rollback') return { status: 'fail', reason: 'recovery-required' };
    const failedRestores: string[] = [];
    for (const [relative, snapshot] of snapshots) {
      try {
        const destination = containedPath(root, relative);
        if (snapshot.existed) {
          fs.writeFileSync(destination, snapshot.content ?? Buffer.alloc(0));
          if (snapshot.mode !== undefined) fs.chmodSync(destination, snapshot.mode);
        } else {
          fs.rmSync(destination, { force: true });
        }
      } catch {
        failedRestores.push(relative);
      }
    }
    const reason = failedRestores.length
      ? `recovery-required: failed restore ${failedRestores.sort(utf8Compare).join(', ')}`
      : 'recovery-required';
    return { status: 'fail', reason };
  } finally {
    if (input.hooks?.fail !== 'cleanup') {
      for (const temp of temporary) {
        try { fs.rmSync(temp, { force: false }); } catch { /* bounded cleanup */ }
      }
    }
  }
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
  beforeMarker?: () => void;
  ownedFiles?: string[];
  hooks?: { beforeOwnedSnapshot?: () => void; beforeOwnedRestore?: () => void };
}): RevisionMarker | null {
  const resourceRoot = path.resolve(options.resourceRoot);
  const sourceRoot = path.resolve(options.sourceRoot);
  fs.mkdirSync(resourceRoot, { recursive: true });
  const rootStat = fs.lstatSync(resourceRoot);
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) fail(`resource root is not a real directory: ${resourceRoot}`);
  const backup = path.join(path.dirname(resourceRoot), `.${path.basename(resourceRoot)}-backup-${process.pid}-${crypto.randomBytes(6).toString('hex')}`);
  const previous = new Map<string, boolean>();
  const priorMarker = snapshotMarker(markerPath(resourceRoot));
  let backupCreated = false;
  let hasPreservedSkipDestination = false;
  let retainBackup = false;
  type OwnedSnapshot = {
    target: string;
    base: string;
    relativeParts: string[];
    original: OwnedFileState;
    touched: boolean;
    transactionState?: OwnedFileState;
  };
  const ownedFileSnapshots = new Map<string, OwnedSnapshot>();
  const ownedBaseHandles = new Map<string, OwnedBaseHandle | null>();
  const baseHandleFor = (base: string): OwnedBaseHandle | null => {
    if (!ownedBaseHandles.has(base)) ownedBaseHandles.set(base, openOwnedBase(base));
    return ownedBaseHandles.get(base) ?? null;
  };
  try {
    fs.mkdirSync(backup, { recursive: false });
    backupCreated = true;
    const ownedRoot = path.dirname(resourceRoot);
    const ownedRoots = [ownedRoot];
    try {
      const ownedReal = fs.realpathSync(ownedRoot);
      if (!ownedRoots.includes(ownedReal)) ownedRoots.push(ownedReal);
    } catch {
      /* the lexical root check still applies */
    }
    const descriptors: Array<{ index: number; target: string; base: string; relativeParts: string[] }> = [];
    for (const [index, file] of (options.ownedFiles ?? []).entries()) {
      const target = path.resolve(file);
      const base = ownedRoots.find(rootPath => pathInside(rootPath, target));
      if (!base) fail(`owned file is outside target root: ${file}`);
      const relativeParts = path.relative(base, target).split(path.sep).filter(Boolean);
      if (relativeParts.length === 0) fail(`owned file is outside target root: ${file}`);
      let current = base;
      for (const part of relativeParts) {
        current = path.join(current, part);
        if (fs.lstatSync(current, { throwIfNoEntry: false })?.isSymbolicLink()) fail(`owned file path contains a symlink: ${file}`);
      }
      const stat = fs.lstatSync(target, { throwIfNoEntry: false });
      if (stat?.isDirectory()) continue;
      descriptors.push({ index, target, base, relativeParts });
    }
    options.hooks?.beforeOwnedSnapshot?.();
    for (const descriptor of descriptors) {
      const original = captureOwnedFileState(descriptor.base, baseHandleFor(descriptor.base), descriptor.relativeParts, descriptor.target);
      if (original.existed) {
        const fileBackup = path.join(backup, 'files', `${descriptor.index}`);
        fs.mkdirSync(path.dirname(fileBackup), { recursive: true });
        fs.writeFileSync(fileBackup, original.content ?? Buffer.alloc(0));
        if (original.mode !== undefined) fs.chmodSync(fileBackup, original.mode);
      }
      ownedFileSnapshots.set(descriptor.target, {
        target: descriptor.target,
        base: descriptor.base,
        relativeParts: descriptor.relativeParts,
        original,
        touched: false,
      });
    }
    for (const directory of options.resourceDirs) {
      const relative = canonicalRelativePath(directory);
      const rawDestination = path.join(resourceRoot, ...relative.split('/'));
      const existingDestination = fs.lstatSync(rawDestination, { throwIfNoEntry: false });
      if (options.overwrite === 'skip' && existingDestination) {
        hasPreservedSkipDestination = true;
        continue;
      }
      const source = containedPath(sourceRoot, relative);
      const destination = containedPath(resourceRoot, relative);
      const sourceStat = fs.lstatSync(source);
      if (sourceStat.isSymbolicLink() || !sourceStat.isDirectory()) fail(`resource source is not a directory: ${relative}`);
      const destinationStat = fs.lstatSync(destination, { throwIfNoEntry: false });
      if (destinationStat?.isSymbolicLink()) fail(`resource destination is a symlink: ${relative}`);
      if (destinationStat) {
        fs.cpSync(destination, path.join(backup, ...relative.split('/')), { recursive: true, force: true, verbatimSymlinks: true });
        previous.set(relative, true);
      } else {
        previous.set(relative, false);
      }
      for (const snapshot of ownedFileSnapshots.values()) {
        if (pathInside(destination, snapshot.target)) {
          snapshot.touched = true;
          snapshot.transactionState = undefined;
        }
      }
      // Design Guard's contract is a supported local override; only explicit
      // replace may overwrite it during an upgrade.
      const preserveDesignOverride = options.overwrite !== 'replace' && relative === 'templates'
        && fs.existsSync(path.join(destination, 'ui_governance.md'));
      fs.cpSync(source, destination, {
        recursive: true,
        force: relative !== 'ui-templates' || options.overwrite === 'replace',
        filter: sourcePath => !preserveDesignOverride || path.relative(source, sourcePath) !== 'ui_governance.md',
      });
      for (const snapshot of ownedFileSnapshots.values()) {
        if (snapshot.touched && pathInside(destination, snapshot.target)) {
          snapshot.transactionState = captureOwnedFileState(snapshot.base, baseHandleFor(snapshot.base), snapshot.relativeParts, snapshot.target);
        }
      }
    }
    if (options.beforeMarker) {
      const preHookStates = new Map<OwnedSnapshot, OwnedFileState>();
      for (const snapshot of ownedFileSnapshots.values()) {
        preHookStates.set(snapshot, captureOwnedFileState(snapshot.base, baseHandleFor(snapshot.base), snapshot.relativeParts, snapshot.target));
      }
      let hookError: unknown;
      try {
        options.beforeMarker();
      } catch (error) {
        hookError = error;
      }
      for (const [snapshot, before] of preHookStates) {
        try {
          const current = captureOwnedFileState(snapshot.base, baseHandleFor(snapshot.base), snapshot.relativeParts, snapshot.target);
          if (!sameOwnedFileState(before, current)) {
            snapshot.touched = true;
            snapshot.transactionState = current;
          }
        } catch (error) {
          snapshot.touched = true;
          if (hookError === undefined) hookError = error;
        }
      }
      if (hookError !== undefined) throw hookError;
    }
    if (options.publishMarker === false) return null;
    if (hasPreservedSkipDestination) {
      console.warn(PRESERVED_RESOURCE_SYMLINK_WARNING);
      return null;
    }
    return publishRevisionMarker({
      resourceRoot,
      packageVersion: options.packageVersion,
      packageRevision: options.packageRevision,
    });
  } catch (error) {
    let rollbackError: unknown;
    for (const snapshot of ownedFileSnapshots.values()) {
      if (!snapshot.touched || snapshot.transactionState !== undefined) continue;
      try {
        snapshot.transactionState = captureOwnedFileState(snapshot.base, baseHandleFor(snapshot.base), snapshot.relativeParts, snapshot.target);
      } catch (captureError) {
        rollbackError = captureError;
      }
    }
    for (const [relative, existed] of previous) {
      const destination = path.join(resourceRoot, ...relative.split('/'));
      try {
        fs.rmSync(destination, { recursive: true, force: false });
        if (existed) fs.cpSync(path.join(backup, ...relative.split('/')), destination, { recursive: true, force: false, verbatimSymlinks: true });
      } catch (resourceRollbackError) {
        rollbackError = resourceRollbackError;
      }
      for (const snapshot of ownedFileSnapshots.values()) {
        if (!pathInside(destination, snapshot.target)) continue;
        snapshot.touched = true;
        try {
          snapshot.transactionState = captureOwnedFileState(snapshot.base, baseHandleFor(snapshot.base), snapshot.relativeParts, snapshot.target);
        } catch (captureError) {
          rollbackError = captureError;
        }
      }
    }
    try {
      restoreMarker(markerPath(resourceRoot), priorMarker);
    } catch (markerRollbackError) {
      rollbackError = markerRollbackError;
    }
    try {
      options.hooks?.beforeOwnedRestore?.();
    } catch (hookError) {
      rollbackError = hookError;
    }
    for (const snapshot of ownedFileSnapshots.values()) {
      if (!snapshot.touched) continue;
      try {
        const current = captureOwnedFileState(snapshot.base, baseHandleFor(snapshot.base), snapshot.relativeParts, snapshot.target);
        if (sameOwnedFileState(current, snapshot.original)) continue;
        if (!snapshot.transactionState || !sameOwnedFileState(current, snapshot.transactionState)) {
          fail(`owned file changed outside transaction: ${snapshot.target}`);
        }
        restoreOwnedFileState(snapshot.base, baseHandleFor(snapshot.base), snapshot.relativeParts, snapshot.original, snapshot.target);
      } catch (fileRollbackError) {
        rollbackError = fileRollbackError;
      }
    }
    if (rollbackError) {
      retainBackup = true;
      const recovery = new Error(`Resource integrity: recovery-required (backup retained at ${backup})`, { cause: error }) as Error & { rollbackError?: unknown; backupPath?: string };
      recovery.rollbackError = rollbackError;
      recovery.backupPath = backup;
      throw recovery;
    }
    throw error;
  } finally {
    for (const handle of ownedBaseHandles.values()) {
      if (handle) {
        try { fs.closeSync(handle.fd); } catch { /* bounded descriptor cleanup */ }
      }
    }
    if (backupCreated && !retainBackup) {
      try { fs.rmSync(backup, { recursive: true, force: false }); } catch { /* bounded cleanup failure is not a broad deletion */ }
    }
  }
}

export function validationResultJson(result: ValidationResult): string {
  const raw = result as unknown as Record<string, unknown>;
  const normalized = normalizeResultStrings(raw);
  const resultSchema = z.object({
    freshness_status: z.enum(FRESHNESS_VALUES).nullable(),
    provenance: resultProvenanceSchema,
    reason: z.string().min(1),
    status: z.enum(STATUS_VALUES),
  }).strict();
  const parsed = resultSchema.parse(normalized);
  const provenance = {
    ...parsed.provenance,
    checks: [...new Set(parsed.provenance.checks)].sort(utf8Compare),
  };
  if (provenance.fixture !== null) canonicalRelativePath(provenance.fixture);
  if (parsed.freshness_status !== null) {
    const expected: Record<FreshnessStatus, EvidenceStatus> = {
      fresh: 'pass',
      stale: 'not-verified',
      mismatched: 'fail',
      malformed: 'malformed',
      unverified: 'unverified',
    };
    if (parsed.status !== expected[parsed.freshness_status]) fail('freshness and evidence status do not agree');
  }
  if (!parsed.reason.trim()) fail('validation result reason is required');
  return canonicalJson({
    freshness_status: parsed.freshness_status,
    provenance,
    reason: parsed.reason,
    status: parsed.status,
  });
}

function normalizeResultStrings(value: unknown): unknown {
  if (typeof value === 'string') return value.normalize('NFC');
  if (Array.isArray(value)) return value.map(normalizeResultStrings);
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) result[key.normalize('NFC')] = normalizeResultStrings(child);
    return result;
  }
  return value;
}

export const serializeCanonicalJson = canonicalJson;
export const validateRevision = inspectRevision;
export const validateRelativePath = canonicalRelativePath;
export const computeManifest = resourceManifest;
export const readRevisionMarker = inspectRevision;
export const serializeValidationResult = validationResultJson;
