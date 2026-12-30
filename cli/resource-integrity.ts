import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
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

function directoryIdentity(stat: fs.Stats): string {
  return [stat.dev, stat.ino, stat.mode].join(':');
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

export function readStableFileDescriptor(fd: number, display: string): Buffer {
  const readAt = (handle: number, size: number): Buffer => {
    const bytes = Buffer.alloc(size);
    let offset = 0;
    while (offset < size) {
      const count = fs.readSync(handle, bytes, offset, size - offset, offset);
      if (count === 0) fail(`short read: ${display}`);
      offset += count;
    }
    return bytes;
  };
  try {
    const before = fs.fstatSync(fd);
    if (!before.isFile()) fail(`included path is not a regular file: ${display}`);
    const first = readAt(fd, before.size);
    const afterFirst = fs.fstatSync(fd);
    if (statIdentity(before) !== statIdentity(afterFirst)) fail(`file changed while reading: ${display}`);
    const second = readAt(fd, before.size);
    const afterSecond = fs.fstatSync(fd);
    if (statIdentity(before) !== statIdentity(afterSecond) || !first.equals(second)) {
      fail(`file changed during bounded read: ${display}`);
    }
    return first;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Resource integrity:')) throw error;
    throw new Error(`Resource integrity: unable to read ${display}`, { cause: error });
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
type AnchoredDirectoryHandle = {
  fd: number;
  descriptorBase: string;
  descriptorPath: string;
  lexicalPath: string;
  identity: string;
  realPath: string;
};

function collectEntries(root: string, exclusions: Set<string>, rootHandle?: AnchoredDirectoryHandle, strictAnchoredPath = false): ManifestEntry[] {
  const rootPath = path.resolve(root);
  let rootWalkPath: string;
  let rootIdentity: string;
  let rootReal: string;
  if (rootHandle) {
    const rootStat = fs.fstatSync(rootHandle.fd);
    if (!rootStat.isDirectory()) fail(`resource root is not a real directory: ${root}`);
    rootIdentity = statIdentity(rootStat);
    rootWalkPath = rootHandle.descriptorPath;
    rootReal = strictAnchoredPath ? rootHandle.realPath : fs.realpathSync(rootWalkPath);
  } else {
    const rootStat = fs.lstatSync(rootPath);
    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) fail(`resource root is not a real directory: ${root}`);
    rootIdentity = statIdentity(rootStat);
    rootWalkPath = rootPath;
    rootReal = fs.realpathSync(rootPath);
  }
  const entries: ManifestEntry[] = [];
  const verifyDirectory = (
    dir: string,
    lexicalDir: string,
    expectedReal: string,
    expectedIdentity: string,
    label: string,
    directoryFd?: number,
  ) => {
    let current: fs.Stats;
    try {
      current = directoryFd === undefined ? fs.lstatSync(dir) : fs.fstatSync(directoryFd);
    } catch (error) {
      throw new Error(`Resource integrity: directory changed during inspection: ${label}`, { cause: error });
    }
    if ((directoryFd === undefined && current.isSymbolicLink()) || !current.isDirectory() || statIdentity(current) !== expectedIdentity) {
      fail(`directory changed during inspection: ${label}`);
    }
    const anchoredRoot = directoryFd !== undefined && dir === rootWalkPath;
    if (strictAnchoredPath && !anchoredRoot) {
      const lexical = fs.lstatSync(lexicalDir, { throwIfNoEntry: false });
      if (!lexical || lexical.isSymbolicLink() || !lexical.isDirectory() || statIdentity(lexical) !== expectedIdentity) {
        fail(`directory changed during inspection: ${label}`);
      }
      if (fs.realpathSync(lexicalDir) !== expectedReal) fail(`symlink substitution rejected: ${label}`);
    }
    if (directoryFd !== undefined && fs.realpathSync(dir) !== expectedReal) {
      fail(`directory changed during inspection: ${label}`);
    }
  };
  const walk = (
    dir: string,
    prefix: string,
    expectedReal: string,
    expectedIdentity: string,
    lexicalDir: string,
    directoryFd?: number,
  ) => {
    verifyDirectory(dir, lexicalDir, expectedReal, expectedIdentity, prefix || rootPath, directoryFd);
    const names = fs.readdirSync(dir).sort(utf8Compare);
    verifyDirectory(dir, lexicalDir, expectedReal, expectedIdentity, prefix || rootPath, directoryFd);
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
      const lexical = path.join(lexicalDir, item.name);
      if (!pathInside(rootWalkPath, absolute) || (strictAnchoredPath && !pathInside(rootPath, lexical))) fail(`path escapes approved root: ${item.canonical}`);
      const expectedItemReal = path.join(expectedReal, item.name);
      const inspectionPath = strictAnchoredPath ? lexical : absolute;
      let itemFd: number | undefined;
      let stat: fs.Stats;
      if (directoryFd !== undefined) {
        const preflight = fs.lstatSync(inspectionPath, { throwIfNoEntry: false });
        if (!preflight || preflight.isSymbolicLink()) fail(`included symlink rejected: ${item.canonical}`);
        if (!preflight.isDirectory() && !preflight.isFile()) fail(`included special file rejected: ${item.canonical}`);
        if (fs.realpathSync(inspectionPath) !== expectedItemReal) fail(`symlink substitution rejected: ${item.canonical}`);
        itemFd = fs.openSync(absolute, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
        try {
          stat = fs.fstatSync(itemFd);
          if (statIdentity(preflight) !== statIdentity(stat)) fail(`resource changed after preflight: ${item.canonical}`);
        } catch (error) {
          fs.closeSync(itemFd);
          throw error;
        }
      } else {
        stat = fs.lstatSync(absolute);
        if (stat.isSymbolicLink()) fail(`included symlink rejected: ${item.canonical}`);
      }
      const itemIdentity = statIdentity(stat);
      const verifyItem = () => {
        const after = fs.lstatSync(inspectionPath, { throwIfNoEntry: false });
        if (!after || after.isSymbolicLink() || statIdentity(after) !== itemIdentity) {
          fail(`resource changed during inspection: ${item.canonical}`);
        }
        if (fs.realpathSync(inspectionPath) !== expectedItemReal) fail(`symlink substitution rejected: ${item.canonical}`);
        if (itemFd !== undefined && fs.realpathSync(absolute) !== expectedItemReal) {
          fail(`resource changed during inspection: ${item.canonical}`);
        }
      };
      try {
        verifyItem();
        if (stat.isDirectory()) {
          walk(absolute, item.relative, expectedItemReal, itemIdentity, lexical, itemFd);
          verifyItem();
        } else if (stat.isFile()) {
          const bytes = itemFd === undefined ? readStableFile(absolute) : readStableFileDescriptor(itemFd, item.canonical);
          verifyItem();
          entries.push({ path: item.canonical, bytes, digest: crypto.createHash('sha256').update(bytes).digest('hex') });
        } else {
          fail(`included special file rejected: ${item.canonical}`);
        }
      } finally {
        if (itemFd !== undefined) fs.closeSync(itemFd);
      }
    }
  };
  walk(rootWalkPath, '', rootReal, rootIdentity, rootPath, rootHandle?.fd);
  const endStat = rootHandle ? fs.fstatSync(rootHandle.fd) : fs.lstatSync(rootPath);
  if (statIdentity(endStat) !== rootIdentity || fs.realpathSync(rootWalkPath) !== rootReal) {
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

function resourceDigestWithHandle(
  root: string,
  rootHandle: AnchoredDirectoryHandle,
  configuredExclusions: string[] | DigestOptions = [],
  strictAnchoredPath = false,
): string {
  const exclusions = new Set<string>(MARKER_EXCLUSIONS);
  for (const exclusion of configuredExclusionPaths(configuredExclusions)) exclusions.add(canonicalRelativePath(exclusion));
  const entries = collectEntries(root, exclusions, rootHandle, strictAnchoredPath);
  const manifest = entries.map(entry => `${entry.path}\0${entry.bytes.byteLength}\0${entry.digest}\n`).join('');
  return `sha256:${crypto.createHash('sha256').update(Buffer.from(manifest, 'utf8')).digest('hex')}`;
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

function syncDirectory(directory: string, windowsPortable = false): void {
  try {
    const fd = fs.openSync(directory, fs.constants.O_RDONLY);
    try {
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    const unsupported = code === 'EINVAL' || code === 'ENOTSUP' || code === 'EISDIR';
    const portableWindowsDirectorySync = windowsPortable && process.platform === 'win32'
      && (code === 'EPERM' || code === 'EACCES');
    if (!unsupported && !portableWindowsDirectorySync) throw error;
  }
}

function restoreMarker(destination: string, snapshot: MarkerSnapshot, windowsPortable = false): void {
  const directory = path.dirname(destination);
  const current = fs.lstatSync(destination, { throwIfNoEntry: false });
  if (current?.isDirectory() && !current.isSymbolicLink()) fail(`marker restore target is a directory: ${destination}`);
  if (!snapshot.exists) {
    if (current) {
      fs.unlinkSync(destination);
      syncDirectory(directory, windowsPortable);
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
    syncDirectory(directory, windowsPortable);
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

function publishRevisionMarkerWithHandle(
  resourceRoot: string,
  rootHandle: AnchoredDirectoryHandle,
  options: {
    packageVersion: string;
    packageRevision?: string;
    configuredExclusions?: string[];
  },
): RevisionMarker {
  if (options.configuredExclusions?.length) {
    fail('configured exclusions are not supported by revision inspection');
  }
  let publicationFd: number | undefined;
  const marker = buildRevisionMarker({
    resourceRoot,
    packageVersion: options.packageVersion,
    packageRevision: options.packageRevision,
    resourceDigest: resourceDigestWithHandle(resourceRoot, rootHandle, options.configuredExclusions),
  });
  const bytes = Buffer.from(canonicalJson(marker), 'utf8');
  const destination = path.join(rootHandle.descriptorPath, MARKER_NAME);
  const priorMarker = snapshotMarker(destination);
  const temporary = path.join(rootHandle.descriptorPath, `.${MARKER_NAME}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`);
  try {
    publicationFd = fs.openSync(temporary, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL, 0o644);
    fs.writeFileSync(publicationFd, bytes);
    fs.fsyncSync(publicationFd);
    fs.closeSync(publicationFd);
    publicationFd = undefined;
    fs.renameSync(temporary, destination);
    syncDirectoryHandle(rootHandle.fd);
    if (!readStableFile(destination).equals(bytes)) fail('published marker verification failed');
  } catch (error) {
    if (publicationFd !== undefined) fs.closeSync(publicationFd);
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

function publishRevisionMarkerPortable(
  resourceRoot: string,
  options: {
    packageVersion: string;
    packageRevision?: string;
    configuredExclusions?: string[];
  },
): RevisionMarker {
  if (options.configuredExclusions?.length) {
    fail('configured exclusions are not supported by revision inspection');
  }
  const initialRootStat = fs.lstatSync(resourceRoot);
  if (initialRootStat.isSymbolicLink() || !initialRootStat.isDirectory()) fail(`resource root is not a real directory: ${resourceRoot}`);
  const rootIdentity = directoryIdentity(initialRootStat);
  const assertRoot = () => {
    const stat = fs.lstatSync(resourceRoot, { throwIfNoEntry: false });
    if (!stat || stat.isSymbolicLink() || !stat.isDirectory() || directoryIdentity(stat) !== rootIdentity) {
      fail(`resource root changed during marker publication: ${resourceRoot}`);
    }
  };
  assertRoot();
  let publicationFd: number | undefined;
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
  try {
    assertRoot();
    publicationFd = fs.openSync(temporary, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL, 0o644);
    fs.writeFileSync(publicationFd, bytes);
    fs.fsyncSync(publicationFd);
    fs.closeSync(publicationFd);
    publicationFd = undefined;
    assertRoot();
    fs.renameSync(temporary, destination);
    syncDirectory(resourceRoot, true);
    if (!readStableFile(destination).equals(bytes)) fail('published marker verification failed');
  } catch (error) {
    if (publicationFd !== undefined) fs.closeSync(publicationFd);
    try { fs.unlinkSync(temporary); } catch { /* preserve the original failure */ }
    try {
      restoreMarker(destination, priorMarker, true);
    } catch (restoreError) {
      const recovery = new Error('Resource integrity: recovery-required', { cause: error }) as Error & { restoreError?: unknown };
      recovery.restoreError = restoreError;
      throw recovery;
    }
    throw new Error('Resource integrity: marker publication failed', { cause: error });
  }
  return marker;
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
  if (usesPortableWindowsFallback()) return publishRevisionMarkerPortable(resourceRoot, options);
  const rootHandle = openAnchoredDirectory(resourceRoot);
  try {
    return publishRevisionMarkerWithHandle(resourceRoot, rootHandle, options);
  } finally {
    fs.closeSync(rootHandle.fd);
  }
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

function readStableMarkerWithHandle(rootHandle: AnchoredDirectoryHandle): Buffer {
  const marker = path.join(rootHandle.descriptorPath, MARKER_NAME);
  let fd: number | undefined;
  try {
    fd = fs.openSync(marker, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
    return readStableFileDescriptor(fd, marker);
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function inspectRevisionAtRoot(options: {
  resourceRoot: string;
  packageVersion?: string;
  packageRevision?: string;
  packageName?: string;
  source?: string;
  fixture?: string | null;
}, rootHandle?: AnchoredDirectoryHandle): ValidationResult {
  const root = path.resolve(options.resourceRoot);
  const source = options.source ?? 'architecture-guard.validate-setup';
  const revision = resultRevision(options.packageRevision, options.packageVersion);
  const marker = markerPath(root);
  if (rootHandle) {
    try {
      assertAnchoredDirectoryPath(rootHandle);
    } catch {
      return resultFor('unverified', 'resource-root-changed-during-inspection', source, revision, options.fixture ?? null);
    }
  }
  let bytes: Buffer;
  try {
    bytes = rootHandle ? readStableMarkerWithHandle(rootHandle) : readStableFile(marker);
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
    currentDigest = rootHandle ? resourceDigestWithHandle(root, rootHandle, [], true) : resourceDigest(root);
  } catch (error) {
    const reason = error instanceof Error
      && (error.message.includes('resource root changed during inspection')
        || error.message.includes(`directory changed during inspection: ${root}`))
      ? 'resource-root-changed-during-inspection' : 'resource-inspection-unavailable';
    return resultFor('unverified', reason, source, revision, options.fixture ?? null);
  }
  if (rootHandle) {
    try {
      assertAnchoredDirectoryPath(rootHandle);
    } catch {
      return resultFor('unverified', 'resource-root-changed-during-inspection', source, revision, options.fixture ?? null);
    }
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

export function inspectRevision(options: {
  resourceRoot: string;
  packageVersion?: string;
  packageRevision?: string;
  packageName?: string;
  source?: string;
  fixture?: string | null;
}): ValidationResult {
  const root = path.resolve(options.resourceRoot);
  const revision = resultRevision(options.packageRevision, options.packageVersion);
  const source = options.source ?? 'architecture-guard.validate-setup';
  if (usesPortableWindowsFallback()) {
    return inspectRevisionAtRoot(options);
  }
  let rootHandle: AnchoredDirectoryHandle;
  try {
    rootHandle = openAnchoredDirectory(root);
  } catch {
    return resultFor('unverified', 'resource-inspection-unavailable', source, revision, options.fixture ?? null);
  }
  try {
    return inspectRevisionAtRoot(options, rootHandle);
  } finally {
    fs.closeSync(rootHandle.fd);
  }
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
type OwnedBaseHandle = { fd: number; descriptorBase: string };

export function descriptorDirectoryBase(): string | null {
  for (const candidate of ['/proc/self/fd', '/dev/fd']) {
    let probeRoot: string | undefined;
    let probeFd: number | undefined;
    try {
      if (!fs.statSync(candidate).isDirectory()) continue;
      probeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-descriptor-probe-'));
      const probeFile = path.join(probeRoot, 'probe');
      fs.writeFileSync(probeFile, '');
      probeFd = fs.openSync(probeRoot, fs.constants.O_RDONLY | (fs.constants.O_DIRECTORY ?? 0) | (fs.constants.O_NOFOLLOW ?? 0));
      const stat = fs.lstatSync(path.join(candidate, String(probeFd), 'probe'), { throwIfNoEntry: false });
      if (stat?.isFile()) return candidate;
    } catch {
      /* try the next descriptor path */
    } finally {
      if (probeFd !== undefined) {
        try { fs.closeSync(probeFd); } catch { /* bounded descriptor cleanup */ }
      }
      if (probeRoot !== undefined) {
        try { fs.rmSync(probeRoot, { recursive: true, force: true }); } catch { /* bounded probe cleanup */ }
      }
    }
  }
  return null;
}

function requireDescriptorBase(): string {
  const descriptorBase = descriptorDirectoryBase();
  if (!descriptorBase) fail('descriptor-relative directory handles are unavailable');
  return descriptorBase;
}

export function ensureInstallDescriptorCapability(): void {
  if (process.platform !== 'win32' && descriptorDirectoryBase() === null) {
    fail('descriptor-relative directory handles are unavailable');
  }
}

function usesPortableWindowsFallback(): boolean {
  return process.platform === 'win32' && descriptorDirectoryBase() === null;
}

function syncDirectoryHandle(fd: number): void {
  try {
    fs.fsyncSync(fd);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== 'EINVAL' && code !== 'ENOTSUP' && code !== 'EISDIR') throw error;
  }
}

function openAnchoredDirectory(directoryPath: string, descriptorBase = requireDescriptorBase()): AnchoredDirectoryHandle {
  const lexicalPath = path.resolve(directoryPath);
  const stat = fs.lstatSync(lexicalPath);
  if (stat.isSymbolicLink() || !stat.isDirectory()) fail(`directory is not a real directory: ${lexicalPath}`);
  const expectedIdentity = directoryIdentity(stat);
  const resolved = fs.realpathSync(lexicalPath);
  const fd = fs.openSync(resolved, fs.constants.O_RDONLY | (fs.constants.O_DIRECTORY ?? 0) | (fs.constants.O_NOFOLLOW ?? 0));
  try {
    if (directoryIdentity(fs.fstatSync(fd)) !== expectedIdentity) fail(`directory changed during open: ${lexicalPath}`);
  } catch (error) {
    fs.closeSync(fd);
    throw error;
  }
  return {
    fd,
    descriptorBase,
    descriptorPath: path.join(descriptorBase, String(fd)),
    lexicalPath,
    identity: expectedIdentity,
    realPath: resolved,
  };
}

function assertAnchoredDirectoryPath(rootHandle: AnchoredDirectoryHandle): void {
  const stat = fs.lstatSync(rootHandle.lexicalPath, { throwIfNoEntry: false });
  if (!stat || stat.isSymbolicLink() || !stat.isDirectory() || directoryIdentity(stat) !== rootHandle.identity
    || fs.realpathSync(rootHandle.lexicalPath) !== rootHandle.realPath) {
    fail('resource root changed during inspection');
  }
}

function openOwnedBase(basePath: string, expectedIdentity: string): OwnedBaseHandle {
  const descriptorBase = requireDescriptorBase();
  let fd: number;
  try {
    fd = fs.openSync(basePath, fs.constants.O_RDONLY | (fs.constants.O_DIRECTORY ?? 0) | (fs.constants.O_NOFOLLOW ?? 0));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ELOOP' || code === 'ENOTDIR' || code === 'ENOENT') fail(`owned file base changed or is not safely accessible: ${basePath}`);
    throw error;
  }
  try {
    if (directoryIdentity(fs.fstatSync(fd)) !== expectedIdentity) fail('owned file base changed during transaction');
  } catch (error) {
    fs.closeSync(fd);
    throw error;
  }
  return { fd, descriptorBase };
}

function sameOwnedFileState(left: OwnedFileState, right: OwnedFileState): boolean {
  if (left.existed !== right.existed) return false;
  if (!left.existed) return true;
  return left.mode === right.mode && (left.content ?? Buffer.alloc(0)).equals(right.content ?? Buffer.alloc(0));
}

function withOwnedFilePath<T>(
  baseHandle: OwnedBaseHandle,
  relativeParts: string[],
  createMissing: boolean,
  display: string,
  action: (filePath: string) => T,
): T {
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

function captureOwnedFileState(baseHandle: OwnedBaseHandle, relativeParts: string[], display: string): OwnedFileState {
  try {
    return withOwnedFilePath(baseHandle, relativeParts, false, display, filePath => {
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

function restoreOwnedFileState(baseHandle: OwnedBaseHandle, relativeParts: string[], state: OwnedFileState, display: string): void {
  if (!state.existed) {
    try {
      withOwnedFilePath(baseHandle, relativeParts, false, display, filePath => {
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
  withOwnedFilePath(baseHandle, relativeParts, true, display, filePath => {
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

function capturePortableOwnedFileState(filePath: string): OwnedFileState {
  try {
    const stat = fs.lstatSync(filePath, { throwIfNoEntry: false });
    if (!stat) return { existed: false };
    if (stat.isSymbolicLink() || !stat.isFile()) fail(`owned file is not a regular file: ${filePath}`);
    const content = readStableFile(filePath);
    const after = fs.lstatSync(filePath);
    if (after.isSymbolicLink() || !after.isFile()) fail(`owned file changed during capture: ${filePath}`);
    return { existed: true, content, mode: after.mode & 0o777 };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { existed: false };
    throw error;
  }
}

function restorePortableOwnedFileState(filePath: string, state: OwnedFileState): void {
  if (!state.existed) {
    try {
      const stat = fs.lstatSync(filePath, { throwIfNoEntry: false });
      if (!stat) return;
      if (stat.isSymbolicLink() || !stat.isFile()) fail(`owned file rollback target is not a regular file: ${filePath}`);
      fs.unlinkSync(filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
      throw error;
    }
    return;
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const stat = fs.lstatSync(filePath, { throwIfNoEntry: false });
  if (stat?.isSymbolicLink() || (stat && !stat.isFile())) fail(`owned file rollback target is not a regular file: ${filePath}`);
  const fd = fs.openSync(filePath, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_TRUNC | (fs.constants.O_NOFOLLOW ?? 0), state.mode ?? 0o644);
  try {
    fs.writeFileSync(fd, state.content ?? Buffer.alloc(0));
    if (state.mode !== undefined) fs.fchmodSync(fd, state.mode);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

type ResourceDirectoryEntryState =
  | { kind: 'directory' }
  | { kind: 'file'; content: Buffer; mode: number }
  | { kind: 'symlink'; target: string }
  | { kind: 'other'; identity: string };
type ResourceDirectoryState = Map<string, ResourceDirectoryEntryState>;

function sameResourceDirectoryEntry(left: ResourceDirectoryEntryState, right: ResourceDirectoryEntryState): boolean {
  if (left.kind !== right.kind) return false;
  if (left.kind === 'file' && right.kind === 'file') {
    return left.mode === right.mode && left.content.equals(right.content);
  }
  if (left.kind === 'symlink' && right.kind === 'symlink') return left.target === right.target;
  if (left.kind === 'other' && right.kind === 'other') return left.identity === right.identity;
  return true;
}

function sameResourceDirectoryState(left: ResourceDirectoryState | null, right: ResourceDirectoryState | null): boolean {
  if (left === null || right === null) return left === right;
  if (left.size !== right.size) return false;
  for (const [relative, leftEntry] of left) {
    const rightEntry = right.get(relative);
    if (!rightEntry || !sameResourceDirectoryEntry(leftEntry, rightEntry)) return false;
  }
  return true;
}

function resourceDirectoryStateMatchesExpectedSubset(current: ResourceDirectoryState, expected: ResourceDirectoryState): boolean {
  for (const [relative, entry] of current) {
    const expectedEntry = expected.get(relative);
    if (!expectedEntry || !sameResourceDirectoryEntry(entry, expectedEntry)) return false;
  }
  return true;
}

function resourceDirectoryStateMatchesPartialOverlay(
  current: ResourceDirectoryState,
  original: ResourceDirectoryState,
  expected: ResourceDirectoryState,
): boolean {
  for (const relative of original.keys()) {
    if (!current.has(relative)) return false;
  }
  for (const [relative, entry] of current) {
    const expectedEntry = expected.get(relative);
    const originalEntry = original.get(relative);
    const matchesExpected = expectedEntry !== undefined && sameResourceDirectoryEntry(entry, expectedEntry);
    const matchesOriginal = originalEntry !== undefined && sameResourceDirectoryEntry(entry, originalEntry);
    if (!matchesExpected && !matchesOriginal) return false;
  }
  return true;
}

function prefixedResourceDirectoryState(prefix: string, state: ResourceDirectoryState): ResourceDirectoryState {
  const prefixed: ResourceDirectoryState = new Map();
  for (const [relative, entry] of state) prefixed.set(`${prefix}/${relative}`, entry);
  return prefixed;
}

function captureOpenDirectoryState(fd: number, descriptorBase: string): ResourceDirectoryState {
  const directoryFlags = fs.constants.O_RDONLY | (fs.constants.O_DIRECTORY ?? 0) | (fs.constants.O_NOFOLLOW ?? 0);
  const state: ResourceDirectoryState = new Map();
  const walk = (directoryFd: number, prefix: string) => {
    const directoryPath = path.join(descriptorBase, String(directoryFd));
    const before = fs.fstatSync(directoryFd);
    if (!before.isDirectory()) fail(`resource destination is not a real directory: ${directoryPath}`);
    for (const name of fs.readdirSync(directoryPath).sort(utf8Compare)) {
      const relative = prefix ? `${prefix}/${name}` : name;
      const absolute = path.join(directoryPath, name);
      const stat = fs.lstatSync(absolute, { throwIfNoEntry: false });
      if (!stat) fail(`resource path changed during inspection: ${relative}`);
      if (stat.isSymbolicLink()) {
        state.set(relative, { kind: 'symlink', target: fs.readlinkSync(absolute) });
      } else if (stat.isDirectory()) {
        const childFd = fs.openSync(absolute, directoryFlags);
        try {
          const opened = fs.fstatSync(childFd);
          if (!opened.isDirectory() || directoryIdentity(opened) !== directoryIdentity(stat)) {
            fail(`resource directory changed during inspection: ${relative}`);
          }
          state.set(relative, { kind: 'directory' });
          walk(childFd, relative);
        } finally {
          fs.closeSync(childFd);
        }
      } else if (stat.isFile()) {
        state.set(relative, { kind: 'file', content: readStableFile(absolute), mode: stat.mode & 0o777 });
      } else {
        state.set(relative, { kind: 'other', identity: statIdentity(stat) });
      }
    }
    const after = fs.fstatSync(directoryFd);
    if (directoryIdentity(before) !== directoryIdentity(after)) {
      fail(`resource directory changed during inspection: ${prefix || directoryPath}`);
    }
  };
  walk(fd, '');
  return state;
}

function capturePortableDirectoryState(rootPath: string): ResourceDirectoryState | null {
  const rootStat = fs.lstatSync(rootPath, { throwIfNoEntry: false });
  if (!rootStat) return null;
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) fail(`resource destination is not a real directory: ${rootPath}`);
  const state: ResourceDirectoryState = new Map();
  const walk = (dir: string, prefix: string) => {
    for (const name of fs.readdirSync(dir).sort(utf8Compare)) {
      const relative = prefix ? `${prefix}/${name}` : name;
      const absolute = path.join(dir, name);
      const stat = fs.lstatSync(absolute, { throwIfNoEntry: false });
      if (!stat) fail(`resource path changed during inspection: ${relative}`);
      if (stat.isSymbolicLink()) {
        state.set(relative, { kind: 'symlink', target: fs.readlinkSync(absolute) });
      } else if (stat.isDirectory()) {
        state.set(relative, { kind: 'directory' });
        walk(absolute, relative);
      } else if (stat.isFile()) {
        state.set(relative, { kind: 'file', content: readStableFile(absolute), mode: stat.mode & 0o777 });
      } else {
        state.set(relative, { kind: 'other', identity: statIdentity(stat) });
      }
    }
  };
  walk(rootPath, '');
  return state;
}

function assertPortablePath(
  rootPath: string,
  expectedRootIdentity: string,
  relativeParts: string[],
  display: string,
  requireDirectoryLeaf = false,
  allowLeafSymlink = false,
): void {
  const rootStat = fs.lstatSync(rootPath, { throwIfNoEntry: false });
  if (!rootStat || rootStat.isSymbolicLink() || !rootStat.isDirectory()
    || directoryIdentity(rootStat) !== expectedRootIdentity) {
    fail(`resource root changed during transaction: ${display}`);
  }
  let current = rootPath;
  for (let index = 0; index < relativeParts.length; index++) {
    current = path.join(current, relativeParts[index]);
    const stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (!stat) return;
    if (stat.isSymbolicLink()) {
      if (!(allowLeafSymlink && index === relativeParts.length - 1)) {
        fail(`resource path is not safely contained: ${display}`);
      }
      continue;
    }
    if (index < relativeParts.length - 1 && !stat.isDirectory()) fail(`resource path is not a directory: ${display}`);
    if (index === relativeParts.length - 1 && requireDirectoryLeaf && !stat.isDirectory()) {
      fail(`resource destination is not a directory: ${display}`);
    }
  }
}

function captureResourceDirectoryState(rootPath: string): ResourceDirectoryState | null {
  if (usesPortableWindowsFallback()) return capturePortableDirectoryState(rootPath);
  const descriptorBase = requireDescriptorBase();
  const directoryFlags = fs.constants.O_RDONLY | (fs.constants.O_DIRECTORY ?? 0) | (fs.constants.O_NOFOLLOW ?? 0);
  let fd: number;
  try {
    fd = fs.openSync(rootPath, directoryFlags);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return null;
    if (code === 'ELOOP' || code === 'ENOTDIR') fail(`resource destination is not a real directory: ${rootPath}`);
    throw error;
  }
  try {
    if (!fs.fstatSync(fd).isDirectory()) fail(`resource destination is not a real directory: ${rootPath}`);
    return captureOpenDirectoryState(fd, descriptorBase);
  } finally {
    fs.closeSync(fd);
  }
}

function removeDirectoryTreeNoFollow(
  rootPath: string,
  expectedState: ResourceDirectoryState,
  expectedRootIdentity: string,
): void {
  const descriptorBase = requireDescriptorBase();
  const directoryFlags = fs.constants.O_RDONLY | (fs.constants.O_DIRECTORY ?? 0) | (fs.constants.O_NOFOLLOW ?? 0);
  let rootFd: number;
  try {
    rootFd = fs.openSync(rootPath, directoryFlags);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
  try {
    const openedRoot = fs.fstatSync(rootFd);
    if (!openedRoot.isDirectory() || directoryIdentity(openedRoot) !== expectedRootIdentity) {
      fail(`cleanup root changed before removal: ${rootPath}`);
    }
    const verifyEntry = (absolute: string, relative: string, stat: fs.Stats) => {
      const expected = expectedState.get(relative);
      if (!expected) fail(`unexpected entry during rollback cleanup: ${relative}`);
      if (expected.kind === 'file' && stat.isFile()) {
        if ((stat.mode & 0o777) !== expected.mode || !readStableFile(absolute).equals(expected.content)) {
          fail(`entry changed during rollback cleanup: ${relative}`);
        }
      } else if (expected.kind === 'symlink' && stat.isSymbolicLink()) {
        if (fs.readlinkSync(absolute) !== expected.target) fail(`entry changed during rollback cleanup: ${relative}`);
      } else if (expected.kind === 'directory' && stat.isDirectory()) {
        /* verified directory */
      } else if (expected.kind === 'other' && !stat.isSymbolicLink() && !stat.isDirectory() && !stat.isFile()
        && statIdentity(stat) === expected.identity) {
        /* verified special entry */
      } else {
        fail(`entry changed during rollback cleanup: ${relative}`);
      }
    };
    const verifyTree = (directoryFd: number, prefix: string) => {
      const directoryPath = path.join(descriptorBase, String(directoryFd));
      for (const name of fs.readdirSync(directoryPath).sort(utf8Compare)) {
        const relative = prefix ? `${prefix}/${name}` : name;
        const absolute = path.join(directoryPath, name);
        const stat = fs.lstatSync(absolute, { throwIfNoEntry: false });
        if (!stat) continue;
        verifyEntry(absolute, relative, stat);
        if (stat.isDirectory() && !stat.isSymbolicLink()) {
          const childFd = fs.openSync(absolute, directoryFlags);
          try {
            const opened = fs.fstatSync(childFd);
            if (!opened.isDirectory() || directoryIdentity(opened) !== directoryIdentity(stat)) {
              fail(`directory changed during rollback cleanup: ${relative}`);
            }
            verifyTree(childFd, relative);
          } finally {
            fs.closeSync(childFd);
          }
        }
      }
    };
    const removeTree = (directoryFd: number, prefix: string) => {
      const directoryPath = path.join(descriptorBase, String(directoryFd));
      for (const name of fs.readdirSync(directoryPath).sort(utf8Compare)) {
        const relative = prefix ? `${prefix}/${name}` : name;
        const absolute = path.join(directoryPath, name);
        const stat = fs.lstatSync(absolute, { throwIfNoEntry: false });
        if (!stat) continue;
        verifyEntry(absolute, relative, stat);
        if (stat.isDirectory() && !stat.isSymbolicLink()) {
          const childFd = fs.openSync(absolute, directoryFlags);
          try {
            const opened = fs.fstatSync(childFd);
            if (!opened.isDirectory() || directoryIdentity(opened) !== directoryIdentity(stat)) {
              fail(`directory changed during rollback cleanup: ${relative}`);
            }
            removeTree(childFd, relative);
          } finally {
            fs.closeSync(childFd);
          }
          fs.rmdirSync(absolute);
        } else {
          fs.unlinkSync(absolute);
        }
      }
    };
    verifyTree(rootFd, '');
    removeTree(rootFd, '');
    const currentRoot = fs.lstatSync(rootPath, { throwIfNoEntry: false });
    if (!currentRoot || currentRoot.isSymbolicLink() || !currentRoot.isDirectory()
      || directoryIdentity(currentRoot) !== expectedRootIdentity) {
      fail(`cleanup root changed before removal: ${rootPath}`);
    }
    fs.rmdirSync(rootPath);
  } finally {
    fs.closeSync(rootFd);
  }
}

function materializeResourceDirectoryState(rootPath: string, state: ResourceDirectoryState): void {
  fs.mkdirSync(rootPath, { recursive: false });
  for (const relative of [...state.keys()].sort(utf8Compare)) {
    const entry = state.get(relative)!;
    const absolute = path.join(rootPath, ...relative.split('/'));
    if (entry.kind === 'directory') {
      fs.mkdirSync(absolute, { recursive: true });
    } else if (entry.kind === 'symlink') {
      fs.mkdirSync(path.dirname(absolute), { recursive: true });
      fs.symlinkSync(entry.target, absolute);
    } else if (entry.kind === 'file') {
      fs.mkdirSync(path.dirname(absolute), { recursive: true });
      fs.writeFileSync(absolute, entry.content, { mode: entry.mode });
      fs.chmodSync(absolute, entry.mode);
    } else {
      fail(`resource destination contains unsupported special file: ${relative}`);
    }
  }
}

function isDesignOverridePath(relativePath: string): boolean {
  const normalized = relativePath.split(path.sep).join('/');
  return normalized === 'ui_governance.md' || normalized.startsWith('design-craft/');
}

function shouldCopyResourcePath(
  source: string,
  sourcePath: string,
  preserveDesignOverride: boolean,
  originalState: ResourceDirectoryState | null
): boolean {
  if (!preserveDesignOverride || !originalState) return true;
  const rel = path.relative(source, sourcePath).split(path.sep).join('/');
  if (!rel || !isDesignOverridePath(rel)) return true;
  if (!originalState.has(rel)) return true;
  return fs.statSync(sourcePath).isDirectory();
}

function deriveExpectedResourceDirectoryState(options: {
  stageRoot: string;
  source: string;
  originalState: ResourceDirectoryState | null;
  preserveDesignOverride: boolean;
  force: boolean;
}): ResourceDirectoryState {
  fs.mkdirSync(options.stageRoot, { recursive: true });
  const stagePath = path.join(options.stageRoot, 'resource');
  try {
    if (options.originalState) {
      materializeResourceDirectoryState(stagePath, options.originalState);
    } else {
      fs.mkdirSync(stagePath);
    }
    fs.cpSync(options.source, stagePath, {
      recursive: true,
      force: options.force,
      filter: sourcePath => shouldCopyResourcePath(options.source, sourcePath, options.preserveDesignOverride, options.originalState),
    });
    const expected = captureResourceDirectoryState(stagePath);
    if (!expected) fail(`staged resource directory is missing: ${options.source}`);
    return expected;
  } finally {
    try { fs.rmSync(options.stageRoot, { recursive: true, force: false }); } catch { /* backup cleanup owns leftovers */ }
    try { fs.rmdirSync(path.dirname(options.stageRoot)); } catch { /* keep non-empty or absent parent */ }
  }
}

function ownedFileStateFromExpectedDirectoryEntry(entry: ResourceDirectoryEntryState | undefined, display: string): OwnedFileState {
  if (!entry) return { existed: false };
  if (entry.kind === 'file') return { existed: true, content: entry.content, mode: entry.mode };
  fail(`owned file is not a regular file after copy: ${display}`);
}

function assertDirectoryPathIdentity(directoryPath: string, expectedIdentity: string, display: string): void {
  const stat = fs.lstatSync(directoryPath, { throwIfNoEntry: false });
  if (!stat || stat.isSymbolicLink() || !stat.isDirectory() || directoryIdentity(stat) !== expectedIdentity) {
    fail(`resource destination changed during transaction: ${display}`);
  }
}

function withAnchoredChildPath<T>(
  rootHandle: AnchoredDirectoryHandle,
  relativeParts: string[],
  createParents: boolean,
  display: string,
  action: (anchoredPath: string) => T,
): T {
  const directoryFlags = fs.constants.O_RDONLY | (fs.constants.O_DIRECTORY ?? 0) | (fs.constants.O_NOFOLLOW ?? 0);
  let currentFd = rootHandle.fd;
  let childFd: number | undefined;
  try {
    for (let index = 0; index < relativeParts.length - 1; index++) {
      const part = relativeParts[index];
      const nextPath = path.join(rootHandle.descriptorBase, String(currentFd), part);
      let nextFd: number;
      try {
        nextFd = fs.openSync(nextPath, directoryFlags);
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === 'ENOENT') {
          if (!createParents) {
            return action(path.join(rootHandle.descriptorBase, String(currentFd), ...relativeParts.slice(index)));
          }
          fs.mkdirSync(nextPath);
          nextFd = fs.openSync(nextPath, directoryFlags);
        } else {
          if (code === 'ELOOP' || code === 'ENOTDIR') fail(`resource path is not safely contained: ${display}`);
          throw error;
        }
      }
      if (childFd !== undefined) fs.closeSync(childFd);
      childFd = nextFd;
      currentFd = nextFd;
    }
    return action(path.join(rootHandle.descriptorBase, String(currentFd), relativeParts[relativeParts.length - 1]));
  } finally {
    if (childFd !== undefined) fs.closeSync(childFd);
  }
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
  if (usesPortableWindowsFallback()) return installResourceTransactionPortable(options, resourceRoot, sourceRoot);
  const descriptorBase = requireDescriptorBase();
  fs.mkdirSync(resourceRoot, { recursive: true });
  const rootStat = fs.lstatSync(resourceRoot);
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) fail(`resource root is not a real directory: ${resourceRoot}`);
  const backup = path.join(path.dirname(resourceRoot), `.${path.basename(resourceRoot)}-backup-${process.pid}-${crypto.randomBytes(6).toString('hex')}`);
  type ResourceDirectorySnapshot = {
    relativeParts: string[];
    lexicalDestination: string;
    existed: boolean;
    originalState: ResourceDirectoryState | null;
    expectedState: ResourceDirectoryState;
    destinationIdentity: string;
    createdByTransaction: boolean;
  };
  const previous = new Map<string, ResourceDirectorySnapshot>();
  const resourceDestinationHandles: number[] = [];
  const rootHandle = openAnchoredDirectory(resourceRoot, descriptorBase);
  const anchoredMarkerPath = path.join(rootHandle.descriptorPath, MARKER_NAME);
  const priorMarker = (() => {
    try {
      return snapshotMarker(anchoredMarkerPath);
    } catch (error) {
      fs.closeSync(rootHandle.fd);
      throw error;
    }
  })();
  let backupCreated = false;
  let backupIdentity = '';
  let backupFd: number | undefined;
  let backupDescriptorRoot = '';
  let hasPreservedSkipDestination = false;
  let retainBackup = false;
  const expectedBackupState: ResourceDirectoryState = new Map();
  const ensureExpectedBackupDirectory = (parts: string[]) => {
    for (let index = 1; index <= parts.length; index++) {
      expectedBackupState.set(parts.slice(0, index).join('/'), { kind: 'directory' });
    }
  };
  type OwnedSnapshot = {
    target: string;
    base: string;
    baseIdentity: string;
    relativeParts: string[];
    original: OwnedFileState;
    touched: boolean;
    transactionState?: OwnedFileState;
  };
  const ownedFileSnapshots = new Map<string, OwnedSnapshot>();
  const ownedBaseHandles = new Map<string, OwnedBaseHandle>();
  const baseHandleFor = (base: string, baseIdentity: string): OwnedBaseHandle => {
    const key = `${base}\0${baseIdentity}`;
    if (!ownedBaseHandles.has(key)) ownedBaseHandles.set(key, openOwnedBase(base, baseIdentity));
    return ownedBaseHandles.get(key)!;
  };
  const cleanupBackup = () => {
    if (!backupCreated || retainBackup) return;
    try {
      removeDirectoryTreeNoFollow(backup, expectedBackupState, backupIdentity);
    } catch (cleanupError) {
      retainBackup = true;
      const recovery = new Error(`Resource integrity: recovery-required (backup retained at ${backup})`, { cause: cleanupError }) as Error & { rollbackError?: unknown; backupPath?: string };
      recovery.rollbackError = cleanupError;
      recovery.backupPath = backup;
      throw recovery;
    }
  };
  let committedResult: RevisionMarker | null;
  try {
    fs.mkdirSync(backup, { recursive: false, mode: 0o700 });
    backupCreated = true;
    const backupDirectoryFlags = fs.constants.O_RDONLY | (fs.constants.O_DIRECTORY ?? 0) | (fs.constants.O_NOFOLLOW ?? 0);
    const backupStat = fs.lstatSync(backup);
    if (backupStat.isSymbolicLink() || !backupStat.isDirectory()) fail(`backup path is not a real directory: ${backup}`);
    backupIdentity = directoryIdentity(backupStat);
    backupFd = fs.openSync(backup, backupDirectoryFlags);
    if (directoryIdentity(fs.fstatSync(backupFd)) !== backupIdentity) {
      fail(`backup directory changed during open: ${backup}`);
    }
    backupDescriptorRoot = path.join(rootHandle.descriptorBase, String(backupFd));
    const ownedRoot = path.dirname(resourceRoot);
    const ownedRoots = [ownedRoot];
    try {
      const ownedReal = fs.realpathSync(ownedRoot);
      if (!ownedRoots.includes(ownedReal)) ownedRoots.push(ownedReal);
    } catch {
      /* the lexical root check still applies */
    }
    const descriptors: Array<{ index: number; target: string; base: string; baseIdentity: string; relativeParts: string[] }> = [];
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
      const realBase = fs.realpathSync(base);
      const baseStat = fs.lstatSync(realBase);
      if (baseStat.isSymbolicLink() || !baseStat.isDirectory()) fail(`owned file base is not a real directory: ${file}`);
      descriptors.push({ index, target, base: realBase, baseIdentity: directoryIdentity(baseStat), relativeParts });
    }
    options.hooks?.beforeOwnedSnapshot?.();
    for (const descriptor of descriptors) {
      const original = captureOwnedFileState(baseHandleFor(descriptor.base, descriptor.baseIdentity), descriptor.relativeParts, descriptor.target);
      if (original.existed) {
        const fileBackup = path.join(backupDescriptorRoot, 'files', `${descriptor.index}`);
        fs.mkdirSync(path.dirname(fileBackup), { recursive: true });
        fs.writeFileSync(fileBackup, original.content ?? Buffer.alloc(0));
        if (original.mode !== undefined) fs.chmodSync(fileBackup, original.mode);
        ensureExpectedBackupDirectory(['files']);
        expectedBackupState.set(`files/${descriptor.index}`, {
          kind: 'file',
          content: original.content ?? Buffer.alloc(0),
          mode: original.mode ?? 0o644,
        });
      }
      ownedFileSnapshots.set(descriptor.target, {
        target: descriptor.target,
        base: descriptor.base,
        baseIdentity: descriptor.baseIdentity,
        relativeParts: descriptor.relativeParts,
        original,
        touched: false,
      });
    }
    for (const [directoryIndex, directory] of options.resourceDirs.entries()) {
      const relative = canonicalRelativePath(directory);
      const relativeParts = relative.split('/');
      const lexicalDestination = path.join(resourceRoot, ...relativeParts);
      const existingDestination = withAnchoredChildPath(rootHandle, relativeParts, false, relative, destination =>
        fs.lstatSync(destination, { throwIfNoEntry: false }));
      if (options.overwrite === 'skip' && existingDestination) {
        hasPreservedSkipDestination = true;
        continue;
      }
      const source = containedPath(sourceRoot, relative);
      const sourceStat = fs.lstatSync(source);
      if (sourceStat.isSymbolicLink() || !sourceStat.isDirectory()) fail(`resource source is not a directory: ${relative}`);
      withAnchoredChildPath(rootHandle, relativeParts, true, relative, destination => {
        const directoryFlags = fs.constants.O_RDONLY | (fs.constants.O_DIRECTORY ?? 0) | (fs.constants.O_NOFOLLOW ?? 0);
        let destFd: number | undefined;
        try {
          destFd = fs.openSync(destination, directoryFlags);
          resourceDestinationHandles.push(destFd);
        } catch (error) {
          const code = (error as NodeJS.ErrnoException).code;
          if (code !== 'ENOENT') {
            if (code === 'ELOOP' || code === 'ENOTDIR') fail(`resource destination is not a real directory: ${relative}`);
            throw error;
          }
        }
        let originalState: ResourceDirectoryState | null = null;
        if (destFd !== undefined) {
          originalState = captureOpenDirectoryState(destFd, rootHandle.descriptorBase);
        }
        // Design Guard's contract and Design Craft files are supported local
        // overrides; only explicit replace may overwrite them during an upgrade.
        const preserveDesignOverride = options.overwrite !== 'replace' && relative === 'templates'
          && originalState !== null
          && Array.from(originalState.keys()).some(isDesignOverridePath);
        const force = relative !== 'ui-templates' || options.overwrite === 'replace';
        const expectedState = deriveExpectedResourceDirectoryState({
          stageRoot: path.join(backupDescriptorRoot, 'stages', String(directoryIndex)),
          source,
          originalState,
          preserveDesignOverride,
          force,
        });
        let createdByTransaction = false;
        if (destFd === undefined) {
          let created = false;
          try {
            fs.mkdirSync(destination, { mode: 0o755 });
            created = true;
          } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
          }
          if (!created) fail(`resource destination appeared during transaction: ${relative}`);
          let createdIdentity: string | undefined;
          try {
            createdIdentity = directoryIdentity(fs.lstatSync(destination));
            destFd = fs.openSync(destination, directoryFlags);
          } catch (error) {
            if (createdIdentity) {
              try { removeDirectoryTreeNoFollow(destination, new Map(), createdIdentity); } catch { /* retain unexpected replacement */ }
            }
            throw error;
          }
          resourceDestinationHandles.push(destFd);
          createdByTransaction = true;
          originalState = null;
        }
        const destinationIdentity = directoryIdentity(fs.fstatSync(destFd));
        const destinationDescriptorPath = `${path.join(rootHandle.descriptorBase, String(destFd))}${path.sep}.`;
        assertDirectoryPathIdentity(destination, destinationIdentity, relative);
        const backupPath = path.join(backupDescriptorRoot, ...relativeParts);
        if (!createdByTransaction) {
          fs.cpSync(destinationDescriptorPath, backupPath, { recursive: true, force: true, verbatimSymlinks: true });
          if (!sameResourceDirectoryState(originalState, captureResourceDirectoryState(backupPath))) {
            fail(`resource destination changed during backup: ${relative}`);
          }
          ensureExpectedBackupDirectory(relativeParts);
          for (const [entryPath, entry] of originalState ?? []) {
            expectedBackupState.set(`${relativeParts.join('/')}/${entryPath}`, entry);
          }
        }
        previous.set(relative, {
          relativeParts,
          lexicalDestination,
          existed: !createdByTransaction,
          originalState,
          expectedState,
          destinationIdentity,
          createdByTransaction,
        });
        for (const snapshot of ownedFileSnapshots.values()) {
          if (!pathInside(lexicalDestination, snapshot.target)) continue;
          snapshot.touched = true;
          const relativeOwned = path.relative(lexicalDestination, snapshot.target).split(path.sep).join('/');
          snapshot.transactionState = ownedFileStateFromExpectedDirectoryEntry(expectedState.get(relativeOwned), snapshot.target);
        }
        assertDirectoryPathIdentity(destination, destinationIdentity, relative);
        fs.cpSync(source, destinationDescriptorPath, {
          recursive: true,
          force,
          filter: sourcePath => shouldCopyResourcePath(source, sourcePath, preserveDesignOverride, originalState),
        });
        assertDirectoryPathIdentity(destination, destinationIdentity, relative);
      });
    }
    if (options.beforeMarker) {
      const preHookStates = new Map<OwnedSnapshot, OwnedFileState>();
      for (const snapshot of ownedFileSnapshots.values()) {
        preHookStates.set(snapshot, captureOwnedFileState(baseHandleFor(snapshot.base, snapshot.baseIdentity), snapshot.relativeParts, snapshot.target));
      }
      let hookFailed = false;
      let hookError: unknown;
      try {
        options.beforeMarker();
      } catch (error) {
        hookFailed = true;
        hookError = error;
      }
      for (const [snapshot, before] of preHookStates) {
        try {
          const current = captureOwnedFileState(baseHandleFor(snapshot.base, snapshot.baseIdentity), snapshot.relativeParts, snapshot.target);
          if (!sameOwnedFileState(before, current)) {
            snapshot.touched = true;
            snapshot.transactionState = current;
          }
        } catch (error) {
          snapshot.touched = true;
          if (!hookFailed) {
            hookFailed = true;
            hookError = error;
          }
        }
      }
      if (hookFailed) throw hookError;
    }
    if (options.publishMarker === false) {
      committedResult = null;
    } else if (hasPreservedSkipDestination) {
      console.warn(PRESERVED_RESOURCE_SYMLINK_WARNING);
      committedResult = null;
    } else {
      committedResult = publishRevisionMarkerWithHandle(resourceRoot, rootHandle, {
        packageVersion: options.packageVersion,
        packageRevision: options.packageRevision,
      });
    }
  } catch (error) {
    let rollbackError: unknown;
    for (const snapshot of ownedFileSnapshots.values()) {
      if (!snapshot.touched || snapshot.transactionState !== undefined) continue;
      try {
        snapshot.transactionState = captureOwnedFileState(baseHandleFor(snapshot.base, snapshot.baseIdentity), snapshot.relativeParts, snapshot.target);
      } catch (captureError) {
        rollbackError = captureError;
      }
    }
    for (const [relative, directorySnapshot] of previous) {
      let skipDirectoryRollback = false;
      for (const snapshot of ownedFileSnapshots.values()) {
        if (!snapshot.touched || !pathInside(directorySnapshot.lexicalDestination, snapshot.target)) continue;
        try {
          const current = captureOwnedFileState(baseHandleFor(snapshot.base, snapshot.baseIdentity), snapshot.relativeParts, snapshot.target);
          if (!sameOwnedFileState(current, snapshot.original)
            && (!snapshot.transactionState || !sameOwnedFileState(current, snapshot.transactionState))) {
            rollbackError = new Error(`Resource integrity: owned file changed outside transaction: ${snapshot.target}`);
            skipDirectoryRollback = true;
          }
        } catch (checkError) {
          rollbackError = checkError;
          skipDirectoryRollback = true;
        }
      }
      if (skipDirectoryRollback) continue;
      try {
        withAnchoredChildPath(rootHandle, directorySnapshot.relativeParts, false, relative, destination => {
          let currentState: ResourceDirectoryState | null;
          try {
            assertDirectoryPathIdentity(destination, directorySnapshot.destinationIdentity, relative);
            currentState = captureResourceDirectoryState(destination);
          } catch (checkError) {
            rollbackError = checkError;
            skipDirectoryRollback = true;
            return;
          }
          if (sameResourceDirectoryState(currentState, directorySnapshot.originalState)) {
            skipDirectoryRollback = true;
            return;
          }
          const createdPartial = directorySnapshot.createdByTransaction
            && directorySnapshot.originalState === null
            && currentState !== null
            && resourceDirectoryStateMatchesExpectedSubset(currentState, directorySnapshot.expectedState);
          const existingPartial = !directorySnapshot.createdByTransaction
            && directorySnapshot.originalState !== null
            && currentState !== null
            && resourceDirectoryStateMatchesPartialOverlay(
              currentState,
              directorySnapshot.originalState,
              directorySnapshot.expectedState,
            );
          const rolledBackPartial = createdPartial || existingPartial;
          if (!sameResourceDirectoryState(currentState, directorySnapshot.expectedState) && !rolledBackPartial) {
            rollbackError = new Error(`Resource integrity: resource directory changed outside transaction: ${relative}`);
            skipDirectoryRollback = true;
            return;
          }
          const verifiedExpectedState = rolledBackPartial ? currentState! : directorySnapshot.expectedState;
          const parent = path.dirname(destination);
          const base = path.basename(destination);
          const suffix = `${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
          const quarantine = path.join(parent, `.${base}.rollback-old-${suffix}`);
          const restoreParent = path.join(parent, `.${base}.rollback-restore-${suffix}`);
          const restoreDirectoryFlags = fs.constants.O_RDONLY | (fs.constants.O_DIRECTORY ?? 0) | (fs.constants.O_NOFOLLOW ?? 0);
          let quarantineMoved = false;
          let restoreCleanup: { path: string; identity: string; expected: ResourceDirectoryState } | undefined;
          try {
            if (directorySnapshot.existed) {
              fs.mkdirSync(restoreParent, { recursive: false, mode: 0o700 });
              const restoreParentFd = fs.openSync(restoreParent, restoreDirectoryFlags);
              try {
                const restoreParentOpened = fs.fstatSync(restoreParentFd);
                if (!restoreParentOpened.isDirectory()) fail(`restore staging path is not a real directory: ${restoreParent}`);
                const restoreExpected = prefixedResourceDirectoryState(base, directorySnapshot.originalState!);
                restoreExpected.set(base, { kind: 'directory' });
                restoreCleanup = {
                  path: restoreParent,
                  identity: directoryIdentity(restoreParentOpened),
                  expected: restoreExpected,
                };
                const restoreParentDescriptor = path.join(rootHandle.descriptorBase, String(restoreParentFd));
                const restoreTemp = path.join(restoreParentDescriptor, base);
                fs.cpSync(path.join(backupDescriptorRoot, ...directorySnapshot.relativeParts), restoreTemp, {
                  recursive: true,
                  force: false,
                  verbatimSymlinks: true,
                });
                if (!sameResourceDirectoryState(captureResourceDirectoryState(restoreTemp), directorySnapshot.originalState)) {
                  fail(`resource backup state does not match original: ${relative}`);
                }
                const recheckedState = captureResourceDirectoryState(destination);
                if (sameResourceDirectoryState(recheckedState, directorySnapshot.originalState)) {
                  skipDirectoryRollback = true;
                  return;
                }
                if (!sameResourceDirectoryState(recheckedState, verifiedExpectedState)) {
                  rollbackError = new Error(`Resource integrity: resource directory changed outside transaction: ${relative}`);
                  skipDirectoryRollback = true;
                  return;
                }
                if (currentState !== null) {
                  fs.renameSync(destination, quarantine);
                  quarantineMoved = true;
                  if (!sameResourceDirectoryState(captureResourceDirectoryState(quarantine), verifiedExpectedState)) {
                    rollbackError = new Error(`Resource integrity: resource directory changed outside transaction: ${relative}`);
                    skipDirectoryRollback = true;
                    return;
                  }
                }
                if (fs.lstatSync(destination, { throwIfNoEntry: false })) {
                  rollbackError = new Error(`Resource integrity: resource directory was recreated outside transaction: ${relative}`);
                  skipDirectoryRollback = true;
                  return;
                }
                fs.renameSync(restoreTemp, destination);
                restoreCleanup.expected = new Map();
              } finally {
                fs.closeSync(restoreParentFd);
              }
            } else if (currentState !== null) {
              fs.renameSync(destination, quarantine);
              quarantineMoved = true;
              if (!sameResourceDirectoryState(captureResourceDirectoryState(quarantine), verifiedExpectedState)) {
                rollbackError = new Error(`Resource integrity: resource directory changed outside transaction: ${relative}`);
                skipDirectoryRollback = true;
                return;
              }
            }
            if (quarantineMoved) {
              removeDirectoryTreeNoFollow(quarantine, verifiedExpectedState, directorySnapshot.destinationIdentity);
              quarantineMoved = false;
            }
          } catch (resourceRollbackError) {
            rollbackError = resourceRollbackError;
          } finally {
            if (restoreCleanup) {
              try {
                removeDirectoryTreeNoFollow(restoreCleanup.path, restoreCleanup.expected, restoreCleanup.identity);
              } catch (cleanupError) {
                rollbackError = rollbackError ?? cleanupError;
              }
            }
            if (quarantineMoved) {
              try {
                if (!fs.lstatSync(destination, { throwIfNoEntry: false })) {
                  fs.renameSync(quarantine, destination);
                } else {
                  rollbackError = rollbackError ?? new Error(`Resource integrity: quarantined rollback directory retained: ${quarantine}`);
                }
              } catch (restoreQuarantineError) {
                rollbackError = rollbackError ?? restoreQuarantineError;
              }
            }
          }
        });
      } catch (resourceRollbackError) {
        rollbackError = resourceRollbackError;
      }
    }
    try {
      restoreMarker(anchoredMarkerPath, priorMarker);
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
        const handle = baseHandleFor(snapshot.base, snapshot.baseIdentity);
        const current = captureOwnedFileState(handle, snapshot.relativeParts, snapshot.target);
        if (sameOwnedFileState(current, snapshot.original)) continue;
        if (!snapshot.transactionState || !sameOwnedFileState(current, snapshot.transactionState)) {
          fail(`owned file changed outside transaction: ${snapshot.target}`);
        }
        restoreOwnedFileState(handle, snapshot.relativeParts, snapshot.original, snapshot.target);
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
    if (backupFd !== undefined) {
      try { fs.closeSync(backupFd); } catch { /* bounded descriptor cleanup */ }
      backupFd = undefined;
    }
    cleanupBackup();
    throw error;
  } finally {
    for (const fd of resourceDestinationHandles) {
      try { fs.closeSync(fd); } catch { /* bounded descriptor cleanup */ }
    }
    for (const handle of ownedBaseHandles.values()) {
      try { fs.closeSync(handle.fd); } catch { /* bounded descriptor cleanup */ }
    }
    if (backupFd !== undefined) {
      try { fs.closeSync(backupFd); } catch { /* bounded descriptor cleanup */ }
    }
    try { fs.closeSync(rootHandle.fd); } catch { /* bounded descriptor cleanup */ }
  }
  cleanupBackup();
  return committedResult;
}

function installResourceTransactionPortable(
  options: {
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
  },
  resourceRoot: string,
  sourceRoot: string,
): RevisionMarker | null {
  fs.mkdirSync(resourceRoot, { recursive: true });
  const rootStat = fs.lstatSync(resourceRoot);
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) fail(`resource root is not a real directory: ${resourceRoot}`);
  const rootIdentity = directoryIdentity(rootStat);
  const backup = path.join(path.dirname(resourceRoot), `.${path.basename(resourceRoot)}-backup-${process.pid}-${crypto.randomBytes(6).toString('hex')}`);
  const markerDestination = markerPath(resourceRoot);
  const priorMarker = snapshotMarker(markerDestination);
  let backupCreated = false;
  let backupIdentity = '';
  let retainBackup = false;
  type PortableDirectorySnapshot = {
    relativeParts: string[];
    destination: string;
    existed: boolean;
    originalState: ResourceDirectoryState | null;
    expectedState: ResourceDirectoryState;
    createdByTransaction: boolean;
  };
  const previous = new Map<string, PortableDirectorySnapshot>();
  type PortableOwnedSnapshot = {
    target: string;
    base: string;
    baseIdentity: string;
    relativeParts: string[];
    original: OwnedFileState;
    touched: boolean;
    transactionState?: OwnedFileState;
  };
  const ownedFileSnapshots = new Map<string, PortableOwnedSnapshot>();
  let hasPreservedSkipDestination = false;
  let committedResult: RevisionMarker | null;
  const cleanupBackup = () => {
    if (!backupCreated || retainBackup) return;
    try {
      const stat = fs.lstatSync(backup, { throwIfNoEntry: false });
      if (!stat || stat.isSymbolicLink() || !stat.isDirectory() || directoryIdentity(stat) !== backupIdentity) {
        fail(`backup path changed before cleanup: ${backup}`);
      }
      fs.rmSync(backup, { recursive: true, force: false });
    } catch (cleanupError) {
      retainBackup = true;
      const recovery = new Error(`Resource integrity: recovery-required (backup retained at ${backup})`, { cause: cleanupError }) as Error & { rollbackError?: unknown; backupPath?: string };
      recovery.rollbackError = cleanupError;
      recovery.backupPath = backup;
      throw recovery;
    }
  };
  try {
    fs.mkdirSync(backup, { recursive: false, mode: 0o700 });
    const backupStat = fs.lstatSync(backup);
    if (backupStat.isSymbolicLink() || !backupStat.isDirectory()) fail(`backup path is not a real directory: ${backup}`);
    backupIdentity = directoryIdentity(backupStat);
    backupCreated = true;
    const ownedRoot = path.dirname(resourceRoot);
    const ownedRoots = [ownedRoot];
    try {
      const ownedReal = fs.realpathSync(ownedRoot);
      if (!ownedRoots.includes(ownedReal)) ownedRoots.push(ownedReal);
    } catch {
      /* the lexical root check still applies */
    }
    const descriptors: Array<{ index: number; target: string; base: string; baseIdentity: string; relativeParts: string[] }> = [];
    for (const [index, file] of (options.ownedFiles ?? []).entries()) {
      const target = path.resolve(file);
      const lexicalBase = ownedRoots.find(rootPath => pathInside(rootPath, target));
      if (!lexicalBase) fail(`owned file is outside target root: ${file}`);
      const relativeParts = path.relative(lexicalBase, target).split(path.sep).filter(Boolean);
      if (relativeParts.length === 0) fail(`owned file is outside target root: ${file}`);
      const base = fs.realpathSync(lexicalBase);
      const baseStat = fs.lstatSync(base);
      if (baseStat.isSymbolicLink() || !baseStat.isDirectory()) fail(`owned file base is not a real directory: ${file}`);
      const baseIdentity = directoryIdentity(baseStat);
      const realTarget = path.join(base, ...relativeParts);
      assertPortablePath(base, baseIdentity, relativeParts, file);
      const stat = fs.lstatSync(realTarget, { throwIfNoEntry: false });
      if (stat?.isDirectory()) continue;
      descriptors.push({ index, target, base, baseIdentity, relativeParts });
    }
    options.hooks?.beforeOwnedSnapshot?.();
    for (const descriptor of descriptors) {
      assertPortablePath(descriptor.base, descriptor.baseIdentity, descriptor.relativeParts, descriptor.target);
      const original = capturePortableOwnedFileState(path.join(descriptor.base, ...descriptor.relativeParts));
      if (original.existed) {
        const fileBackup = path.join(backup, 'files', `${descriptor.index}`);
        fs.mkdirSync(path.dirname(fileBackup), { recursive: true });
        fs.writeFileSync(fileBackup, original.content ?? Buffer.alloc(0));
        if (original.mode !== undefined) fs.chmodSync(fileBackup, original.mode);
      }
      ownedFileSnapshots.set(descriptor.target, {
        target: descriptor.target,
        base: descriptor.base,
        baseIdentity: descriptor.baseIdentity,
        relativeParts: descriptor.relativeParts,
        original,
        touched: false,
      });
    }
    for (const [directoryIndex, directory] of options.resourceDirs.entries()) {
      const relative = canonicalRelativePath(directory);
      const relativeParts = relative.split('/');
      const destination = path.join(resourceRoot, ...relativeParts);
      const destinationStat = fs.lstatSync(destination, { throwIfNoEntry: false });
      if (options.overwrite === 'skip' && destinationStat) {
        assertPortablePath(resourceRoot, rootIdentity, relativeParts, relative, false, true);
        hasPreservedSkipDestination = true;
        continue;
      }
      assertPortablePath(resourceRoot, rootIdentity, relativeParts, relative);
      const source = containedPath(sourceRoot, relative);
      const sourceStat = fs.lstatSync(source);
      if (sourceStat.isSymbolicLink() || !sourceStat.isDirectory()) fail(`resource source is not a directory: ${relative}`);
      if (destinationStat?.isSymbolicLink()) fail(`resource destination is a symlink: ${relative}`);
      const originalState = destinationStat ? capturePortableDirectoryState(destination) : null;
      const backupPath = path.join(backup, ...relativeParts);
      if (originalState) {
        assertPortablePath(resourceRoot, rootIdentity, relativeParts, relative);
        fs.mkdirSync(path.dirname(backupPath), { recursive: true });
        fs.cpSync(destination, backupPath, { recursive: true, force: true, verbatimSymlinks: true });
        if (!sameResourceDirectoryState(originalState, capturePortableDirectoryState(backupPath))) {
          fail(`resource destination changed during backup: ${relative}`);
        }
      }
      const preserveDesignOverride = options.overwrite !== 'replace' && relative === 'templates'
        && originalState !== null
        && Array.from(originalState.keys()).some(isDesignOverridePath);
      const force = relative !== 'ui-templates' || options.overwrite === 'replace';
      const expectedState = deriveExpectedResourceDirectoryState({
        stageRoot: path.join(backup, 'stages', String(directoryIndex)),
        source,
        originalState,
        preserveDesignOverride,
        force,
      });
      previous.set(relative, {
        relativeParts,
        destination,
        existed: originalState !== null,
        originalState,
        expectedState,
        createdByTransaction: originalState === null,
      });
      for (const snapshot of ownedFileSnapshots.values()) {
        if (!pathInside(destination, snapshot.target)) continue;
        snapshot.touched = true;
        const relativeOwned = path.relative(destination, snapshot.target).split(path.sep).join('/');
        snapshot.transactionState = ownedFileStateFromExpectedDirectoryEntry(expectedState.get(relativeOwned), snapshot.target);
      }
      assertPortablePath(resourceRoot, rootIdentity, relativeParts, relative);
      fs.cpSync(source, destination, {
        recursive: true,
        force,
        filter: sourcePath => shouldCopyResourcePath(source, sourcePath, preserveDesignOverride, originalState),
      });
      assertPortablePath(resourceRoot, rootIdentity, relativeParts, relative);
    }
    if (options.beforeMarker) {
      const preHookStates = new Map<PortableOwnedSnapshot, OwnedFileState>();
      for (const snapshot of ownedFileSnapshots.values()) {
        assertPortablePath(snapshot.base, snapshot.baseIdentity, snapshot.relativeParts, snapshot.target);
        preHookStates.set(snapshot, capturePortableOwnedFileState(path.join(snapshot.base, ...snapshot.relativeParts)));
      }
      let hookFailed = false;
      let hookError: unknown;
      try {
        options.beforeMarker();
      } catch (error) {
        hookFailed = true;
        hookError = error;
      }
      for (const [snapshot, before] of preHookStates) {
        try {
          assertPortablePath(snapshot.base, snapshot.baseIdentity, snapshot.relativeParts, snapshot.target);
          const current = capturePortableOwnedFileState(path.join(snapshot.base, ...snapshot.relativeParts));
          if (!sameOwnedFileState(before, current)) {
            snapshot.touched = true;
            snapshot.transactionState = current;
          }
        } catch (error) {
          snapshot.touched = true;
          if (!hookFailed) {
            hookFailed = true;
            hookError = error;
          }
        }
      }
      if (hookFailed) throw hookError;
    }
    assertPortablePath(resourceRoot, rootIdentity, [], resourceRoot);
    if (options.publishMarker === false) {
      committedResult = null;
    } else if (hasPreservedSkipDestination) {
      console.warn(PRESERVED_RESOURCE_SYMLINK_WARNING);
      committedResult = null;
    } else {
      committedResult = publishRevisionMarkerPortable(resourceRoot, {
        packageVersion: options.packageVersion,
        packageRevision: options.packageRevision,
      });
    }
  } catch (error) {
    let rollbackError: unknown;
    for (const snapshot of ownedFileSnapshots.values()) {
      if (!snapshot.touched || snapshot.transactionState !== undefined) continue;
      try {
        assertPortablePath(snapshot.base, snapshot.baseIdentity, snapshot.relativeParts, snapshot.target);
        snapshot.transactionState = capturePortableOwnedFileState(path.join(snapshot.base, ...snapshot.relativeParts));
      } catch (captureError) {
        rollbackError = captureError;
      }
    }
    for (const directorySnapshot of previous.values()) {
      const relative = directorySnapshot.relativeParts.join('/');
      let skipDirectoryRollback = false;
      for (const snapshot of ownedFileSnapshots.values()) {
        if (!snapshot.touched || !pathInside(directorySnapshot.destination, snapshot.target)) continue;
        try {
          assertPortablePath(snapshot.base, snapshot.baseIdentity, snapshot.relativeParts, snapshot.target);
          const current = capturePortableOwnedFileState(path.join(snapshot.base, ...snapshot.relativeParts));
          if (!sameOwnedFileState(current, snapshot.original)
            && (!snapshot.transactionState || !sameOwnedFileState(current, snapshot.transactionState))) {
            rollbackError = new Error(`Resource integrity: owned file changed outside transaction: ${snapshot.target}`);
            skipDirectoryRollback = true;
          }
        } catch (checkError) {
          rollbackError = checkError;
          skipDirectoryRollback = true;
        }
      }
      if (skipDirectoryRollback) continue;
      try {
        assertPortablePath(resourceRoot, rootIdentity, directorySnapshot.relativeParts, relative);
        const currentState = capturePortableDirectoryState(directorySnapshot.destination);
        if (sameResourceDirectoryState(currentState, directorySnapshot.originalState)) continue;
        const createdPartial = directorySnapshot.createdByTransaction
          && directorySnapshot.originalState === null
          && currentState !== null
          && resourceDirectoryStateMatchesExpectedSubset(currentState, directorySnapshot.expectedState);
        const existingPartial = !directorySnapshot.createdByTransaction
          && directorySnapshot.originalState !== null
          && currentState !== null
          && resourceDirectoryStateMatchesPartialOverlay(
            currentState,
            directorySnapshot.originalState,
            directorySnapshot.expectedState,
          );
        const partial = createdPartial || existingPartial;
        if (!sameResourceDirectoryState(currentState, directorySnapshot.expectedState) && !partial) {
          rollbackError = new Error(`Resource integrity: resource directory changed outside transaction: ${relative}`);
          continue;
        }
        const verifiedExpectedState = partial ? currentState! : directorySnapshot.expectedState;
        const parent = path.dirname(directorySnapshot.destination);
        const base = path.basename(directorySnapshot.destination);
        const suffix = `${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
        const restoreParent = path.join(parent, `.${base}.rollback-restore-${suffix}`);
        const quarantine = path.join(parent, `.${base}.rollback-old-${suffix}`);
        let quarantineMoved = false;
        let restoreParentCreated = false;
        try {
          if (directorySnapshot.existed) {
            fs.mkdirSync(restoreParent, { recursive: false, mode: 0o700 });
            restoreParentCreated = true;
            const restoreTemp = path.join(restoreParent, base);
            assertPortablePath(resourceRoot, rootIdentity, directorySnapshot.relativeParts, relative);
            fs.cpSync(path.join(backup, ...directorySnapshot.relativeParts), restoreTemp, {
              recursive: true,
              force: false,
              verbatimSymlinks: true,
            });
            if (!sameResourceDirectoryState(capturePortableDirectoryState(restoreTemp), directorySnapshot.originalState)) {
              fail(`resource backup state does not match original: ${relative}`);
            }
            const recheckedState = capturePortableDirectoryState(directorySnapshot.destination);
            if (sameResourceDirectoryState(recheckedState, directorySnapshot.originalState)) continue;
            if (!sameResourceDirectoryState(recheckedState, verifiedExpectedState)) {
              rollbackError = new Error(`Resource integrity: resource directory changed outside transaction: ${relative}`);
              continue;
            }
            if (currentState !== null) {
              fs.renameSync(directorySnapshot.destination, quarantine);
              quarantineMoved = true;
              if (!sameResourceDirectoryState(capturePortableDirectoryState(quarantine), verifiedExpectedState)) {
                rollbackError = new Error(`Resource integrity: resource directory changed outside transaction: ${relative}`);
                continue;
              }
            }
            if (fs.lstatSync(directorySnapshot.destination, { throwIfNoEntry: false })) {
              rollbackError = new Error(`Resource integrity: resource directory was recreated outside transaction: ${relative}`);
              continue;
            }
            fs.renameSync(restoreTemp, directorySnapshot.destination);
          } else if (currentState !== null) {
            fs.renameSync(directorySnapshot.destination, quarantine);
            quarantineMoved = true;
            if (!sameResourceDirectoryState(capturePortableDirectoryState(quarantine), verifiedExpectedState)) {
              rollbackError = new Error(`Resource integrity: resource directory changed outside transaction: ${relative}`);
              continue;
            }
          }
          if (quarantineMoved) {
            if (!sameResourceDirectoryState(capturePortableDirectoryState(quarantine), verifiedExpectedState)) {
              rollbackError = new Error(`Resource integrity: resource directory changed outside transaction: ${relative}`);
            } else {
              fs.rmSync(quarantine, { recursive: true, force: false });
              quarantineMoved = false;
            }
          }
        } catch (resourceRollbackError) {
          rollbackError = resourceRollbackError;
        } finally {
          if (restoreParentCreated) {
            try { fs.rmSync(restoreParent, { recursive: true, force: false }); } catch (cleanupError) {
              rollbackError = rollbackError ?? cleanupError;
            }
          }
          if (quarantineMoved) {
            try {
              if (!fs.lstatSync(directorySnapshot.destination, { throwIfNoEntry: false })) {
                fs.renameSync(quarantine, directorySnapshot.destination);
              } else {
                rollbackError = rollbackError ?? new Error(`Resource integrity: quarantined rollback directory retained: ${quarantine}`);
              }
            } catch (restoreQuarantineError) {
              rollbackError = rollbackError ?? restoreQuarantineError;
            }
          }
        }
      } catch (resourceRollbackError) {
        rollbackError = resourceRollbackError;
      }
    }
    try {
      restoreMarker(markerDestination, priorMarker, true);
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
        assertPortablePath(snapshot.base, snapshot.baseIdentity, snapshot.relativeParts, snapshot.target);
        const current = capturePortableOwnedFileState(path.join(snapshot.base, ...snapshot.relativeParts));
        if (sameOwnedFileState(current, snapshot.original)) continue;
        if (!snapshot.transactionState || !sameOwnedFileState(current, snapshot.transactionState)) {
          fail(`owned file changed outside transaction: ${snapshot.target}`);
        }
        assertPortablePath(snapshot.base, snapshot.baseIdentity, snapshot.relativeParts, snapshot.target);
        restorePortableOwnedFileState(path.join(snapshot.base, ...snapshot.relativeParts), snapshot.original);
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
    cleanupBackup();
    throw error;
  }
  cleanupBackup();
  return committedResult;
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
