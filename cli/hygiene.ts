import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { listCategoryResources, resolveResource } from './resolve';
import { configuredRepositories, isGitRepository, owningGitRoot, owningRepository, resolvesInsideOwningRepository } from './repositories';

export interface HygieneOptions {
  target?: string;
  json?: boolean;
  rules?: string;
  // Comma-separated paths relative to the target; limits findings to these files.
  files?: string;
  // Directory whose `.architecture-guard/` supplies the policy and local rules (default: the target). A review of
  // someone else's checkout passes the workspace so the scanned code cannot change its own rules.
  policyRoot?: string;
}

type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'WARNING' | 'INFO';
type ExecutionMode = 'builtin' | 'manual';

interface ProjectFile {
  relativePath: string;
  repoRelativePath?: string;
  absolutePath: string;
  content: string | null;
}

interface HygieneRule {
  identifier: string;
  name: string;
  defaultSeverity: Severity;
  recommendation: string;
  sourcePath: string;
  source: 'local' | 'bundled';
  execution: ExecutionMode;
  content: string;
}

interface RawFinding {
  relativePath: string;
  line?: number;
  message: string;
}

interface HygieneFinding extends RawFinding {
  rule: string;
  severity: Severity;
  blocking: boolean;
  recommendation: string;
}

interface HygienePolicy {
  enabled: boolean;
  failOn: string[];
  warnOn: string[];
  ignore: {
    paths: string[];
    files: string[];
    patterns: string[];
  };
}

export interface HygieneScope {
  mode: 'repository' | 'files';
  files: string[];
  // Requested files that are absent, ignored by policy, or not tracked (for example, deleted by the change).
  unmatched: string[];
}

export interface HygieneReport {
  status: 'passed' | 'failed' | 'degraded' | 'disabled';
  target: string;
  scope: HygieneScope;
  policy: {
    enabled: boolean;
    failOn: string[];
    warnOn: string[];
  };
  rules: Array<{
    identifier: string;
    sourcePath: string;
    source: 'local' | 'bundled';
    execution: ExecutionMode;
    severity: Severity;
    blocking: boolean;
    findings: number;
  }>;
  findings: HygieneFinding[];
  manualRules: string[];
  counts: {
    loadedRules: number;
    executedRules: number;
    manualRules: number;
    findings: number;
    blocking: number;
  };
}

const SOURCE_EXTENSIONS = new Set([
  '.c', '.cc', '.cpp', '.cs', '.go', '.h', '.hpp', '.java', '.js', '.jsx',
  '.kt', '.php', '.py', '.rb', '.rs', '.scss', '.sh', '.sql', '.swift',
  '.ts', '.tsx', '.vue', '.xml', '.yaml', '.yml'
]);

const TEXT_EXTENSIONS = new Set([
  ...SOURCE_EXTENSIONS,
  '.json', '.md', '.mdx', '.toml', '.txt', '.html', '.css', '.graphql'
]);

const DEFAULT_IGNORED_PATHS = ['.git/**', 'node_modules/**'];

const SeverityDetectors: Record<string, (rule: HygieneRule, files: ProjectFile[]) => RawFinding[]> = {};
const CLI_OUTPUT_PATH = /^(?:bin|cli)(?:\/|$)/;

// Detectors that compare files with each other: in a scoped run they still see the whole
// repository, so a changed file that duplicates an unchanged one is reported.
const CROSS_FILE_DETECTORS = new Set(['duplicate-experimental-files', 'duplicate-business-logic']);

function toPosix(value: string) {
  return value.split(path.sep).join('/');
}

function parseScope(target: string, files: string | undefined): string[] | null {
  if (files === undefined) return null;
  const entries = files.split(',').map(value => value.trim()).filter(Boolean);
  const scoped = new Set<string>();
  for (const entry of entries) {
    const absolute = path.resolve(target, entry);
    const relative = path.relative(target, absolute);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
      throw new Error(`--files entry "${entry}" is outside the target directory ${target}`);
    }
    scoped.add(toPosix(relative));
  }
  return [...scoped].sort();
}

function isSourceFile(file: ProjectFile) {
  return SOURCE_EXTENSIONS.has(path.extname(file.relativePath).toLowerCase());
}

function readableContent(file: ProjectFile) {
  return file.content !== null;
}

function lineMatches(file: ProjectFile, pattern: RegExp, message: string): RawFinding[] {
  if (!readableContent(file)) return [];
  const findings: RawFinding[] = [];
  const lines = file.content!.split(/\r?\n/);
  lines.forEach((line, index) => {
    if (pattern.test(line)) {
      findings.push({ relativePath: file.relativePath, line: index + 1, message });
    }
    pattern.lastIndex = 0;
  });
  return findings;
}

export function globMatches(value: string, pattern: string) {
  let expression = '^';
  const specialCharacters = '.+^$()|[]\\';
  for (let index = 0; index < pattern.length; index += 1) {
    const char = pattern[index];
    if (char === '*') {
      if (pattern[index + 1] === '*') {
        if (pattern[index + 2] === '/') {
          expression += '(?:.*/)?';
          index += 2;
        } else {
          expression += '.*';
          index += 1;
        }
      } else {
        expression += '[^/]*';
      }
    } else if (char === '?') {
      expression += '[^/]';
    } else if (specialCharacters.includes(char)) {
      expression += '\\' + char;
    } else {
      expression += char;
    }
  }
  return new RegExp(expression + '$').test(value);
}

function ignored(relativePath: string, policy: HygienePolicy) {
  const normalized = relativePath.split(path.sep).join('/');
  const candidates = [
    ...DEFAULT_IGNORED_PATHS,
    ...policy.ignore.paths,
    ...policy.ignore.files,
    ...policy.ignore.patterns,
  ];
  return candidates.some(pattern => {
    const normalizedPattern = String(pattern).replace(/\\/g, '/');
    return globMatches(normalized, normalizedPattern) || globMatches(path.posix.basename(normalized), normalizedPattern);
  });
}

function walkFiles(root: string, current: string, output: ProjectFile[], policy: HygienePolicy) {
  for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
    const absolutePath = path.join(current, entry.name);
    // Detectors match POSIX separators, the same form the tracked-file listing reports.
    const relativePath = path.relative(root, absolutePath).split(path.sep).join('/');
    if (ignored(relativePath, policy)) continue;
    if (entry.isDirectory()) {
      walkFiles(root, absolutePath, output, policy);
      continue;
    }
    if (!entry.isFile()) continue;
    output.push({
      relativePath,
      absolutePath,
      content: TEXT_EXTENSIONS.has(path.extname(relativePath).toLowerCase())
        ? readText(absolutePath)
        : null,
    });
  }
}

function gitFiles(root: string, policy: HygienePolicy): ProjectFile[] | null {
  try {
    const output = execFileSync(
      'git',
      ['-C', root, 'ls-files', '--cached', '--others', '--exclude-standard', '-z'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
    );
    return output
      .split('\0')
      .filter(Boolean)
      .map(relativePath => ({
        relativePath,
        absolutePath: path.join(root, relativePath),
        content: TEXT_EXTENSIONS.has(path.extname(relativePath).toLowerCase())
          ? readText(path.join(root, relativePath))
          : null,
      }))
      .filter(file => !ignored(file.relativePath, policy));
  } catch {
    return null;
  }
}

function readText(filePath: string) {
  try {
    const stat = fs.statSync(filePath);
    if (stat.size > 2 * 1024 * 1024) return null;
    const content = fs.readFileSync(filePath);
    if (content.includes(0)) return null;
    return content.toString('utf8');
  } catch {
    return null;
  }
}

function projectFiles(root: string, policy: HygienePolicy) {
  const own = gitFiles(root, policy) ?? (() => {
    const files: ProjectFile[] = [];
    walkFiles(root, root, files, policy);
    return files;
  })();
  // A workspace's application repositories have their own git history (and are often gitignored by the workspace):
  // list each with its own git and report its files under the repository path, so `src/...` is scanned too.
  const repositories = configuredRepositories(root).filter(repository => isGitRepository(repository.absolutePath));
  if (!repositories.length) return own;
  const unfiltered: HygienePolicy = { ...policy, ignore: { paths: [], files: [], patterns: [] } };
  const insideRepository = (file: string) => repositories.some(repository => file === repository.path || file.startsWith(`${repository.path}/`));
  const nested = repositories.flatMap(repository => (gitFiles(repository.absolutePath, unfiltered) ?? [])
    .map(file => ({ ...file, repoRelativePath: file.relativePath, relativePath: `${repository.path}/${file.relativePath}` }))
    .filter(file => !ignored(file.relativePath, policy)));
  return [...own.filter(file => !insideRepository(toPosix(file.relativePath))), ...nested];
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(item => String(item));
}

function normalizedArray(value: unknown): string[] {
  return stringArray(value).map(item => item.toLowerCase());
}

function parsePolicyContent(content: string): any | null {
  let parsed: any = null;
  try {
    parsed = parseYaml(content) ?? {};
  } catch {
    // Markdown constitution files are handled by the embedded-block fallback below.
  }

  const directPolicy = parsed?.repository_hygiene ?? (
    parsed && (parsed.enabled !== undefined || parsed.fail_on || parsed.warn_on || parsed.ignore)
      ? parsed
      : null
  );
  if (directPolicy) return directPolicy;

  const lines = content.split(/\r?\n/);
  const policyLine = lines.findIndex(line => /^\s*repository_hygiene:\s*$/.test(line));
  if (policyLine < 0) return null;
  const baseIndent = lines[policyLine].match(/^\s*/)?.[0].length ?? 0;
  const body: string[] = [];
  for (let index = policyLine + 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.trim() === '') {
      body.push(line);
      continue;
    }
    const indent = line.match(/^\s*/)?.[0].length ?? 0;
    if (indent <= baseIndent) break;
    body.push(line.slice(baseIndent));
  }
  try {
    return parseYaml(['repository_hygiene:', ...body].join('\n')).repository_hygiene ?? null;
  } catch {
    return null;
  }
}

function loadPolicy(root: string): HygienePolicy {
  const candidates = [
    path.join(root, '.architecture-guard', 'config.yml'),
    path.join(root, '.architecture-guard', 'config.yaml'),
    path.join(root, '.specify', 'config', 'repository_hygiene.yml'),
    path.join(root, '.specify', 'config', 'repository_hygiene.yaml'),
    path.join(root, 'openspec', 'config.yaml'),
    path.join(root, '.specify', 'memory', 'architecture_constitution.md'),
    path.join(root, '.specify', 'memory', 'constitution.md'),
  ];

  let rawPolicy: any = {};
  for (const candidate of candidates) {
    const content = readText(candidate);
    if (!content) continue;
    const candidatePolicy = parsePolicyContent(content);
    if (candidatePolicy) {
      rawPolicy = candidatePolicy;
      break;
    }
  }

  const ignore = rawPolicy.ignore ?? {};
  return {
    enabled: rawPolicy.enabled !== false,
    failOn: normalizedArray(rawPolicy.fail_on),
    warnOn: normalizedArray(rawPolicy.warn_on),
    ignore: {
      paths: stringArray(ignore.paths),
      files: stringArray(ignore.files),
      patterns: stringArray(ignore.patterns),
    },
  };
}
function parseRule(name: string, content: string, sourcePath: string, source: 'local' | 'bundled'): HygieneRule {
  const lines = content.split(/\r?\n/);
  const title = lines.find(line => line.startsWith('# Rule:'))?.replace(/^# Rule:\s*/, '').trim() || name;
  const identifierLine = lines.find(line => line.startsWith('**Identifier**:'));
  const identifier = identifierLine?.match(/\x60([^\x60]+)\x60/)?.[1] || name.replace(/\.[^.]+$/, '');
  const severityLine = lines.find(line => line.startsWith('**Default Severity**:')) || '';
  const severityText = severityLine.match(/Critical|High|Medium|Low|Warning|Info/i)?.[0] || 'Info';
  const defaultSeverity = severityText.toUpperCase() as Severity;
  const recommendation = lines.find(line => line.startsWith('**Recommendation**:'))
    ?.replace(/^\*\*Recommendation\*\*:\s*/, '').trim() || 'Review the finding.';
  return {
    identifier,
    name: title,
    defaultSeverity,
    recommendation,
    sourcePath,
    source,
    execution: SeverityDetectors[identifier] ? 'builtin' : 'manual',
    content,
  };
}

function effectiveSeverity(rule: HygieneRule, policy: HygienePolicy): Severity {
  const key = rule.defaultSeverity.toLowerCase();
  if (policy.failOn.includes(key) || policy.failOn.includes(rule.identifier.toLowerCase())) {
    return 'CRITICAL';
  }
  if (policy.warnOn.includes(key) || policy.warnOn.includes(rule.identifier.toLowerCase())) {
    return 'WARNING';
  }
  return rule.defaultSeverity;
}

function applyFindingPolicy(rule: HygieneRule, finding: RawFinding, policy: HygienePolicy): HygieneFinding {
  const severity = effectiveSeverity(rule, policy);
  return {
    ...finding,
    rule: rule.identifier,
    severity,
    blocking: severity === 'CRITICAL',
    recommendation: rule.recommendation,
  };
}

SeverityDetectors['temporary-files'] = (_rule, files) => files
  .filter(file => /\.(?:tmp|bak|old|orig|rej|swp|temp)$/i.test(file.relativePath)
    || file.relativePath.split('/').some(part => /^(?:tmp|temp|scratch|playground|sandbox)$/i.test(part)))
  .map(file => ({ relativePath: file.relativePath, message: 'Temporary file or directory detected.' }));

SeverityDetectors['ai-scratch-files'] = (_rule, files) => files
  .filter(file => /(?:-copy|-final|^old[-_.]|test\d+|draft|prototype)/i.test(path.basename(file.relativePath)))
  .map(file => ({ relativePath: file.relativePath, message: 'AI scratch or draft filename detected.' }));

SeverityDetectors['debug-artifacts'] = (_rule, files) => files.flatMap(file => {
  if (/debug\.log$/i.test(file.relativePath)) {
    return [{ relativePath: file.relativePath, message: 'Debug output file detected.' }];
  }
  if (!isSourceFile(file)) return [];
  // Package CLI modules intentionally write user-facing console output; non-console debug calls and other source remain checked.
  const cliOutput = CLI_OUTPUT_PATH.test(file.repoRelativePath ?? file.relativePath);
  const pattern = cliOutput
    ? /\b(?:print|println|var_dump|dd|dump)\s*\(|\bSystem\.out\.println\s*\(/
    : /\bconsole\.(?:log|debug|info|warn|error)\s*\(|\b(?:print|println|var_dump|dd|dump)\s*\(|\bSystem\.out\.println\s*\(/;
  return lineMatches(file, pattern, 'Debug output statement detected.');
});

SeverityDetectors['empty-files'] = (_rule, files) => files
  .filter(file => isSourceFile(file) && readableContent(file) && !file.content!.trim())
  .map(file => ({ relativePath: file.relativePath, message: 'Source file is empty.' }));

SeverityDetectors['generated-artifacts'] = (_rule, files) => files
  .filter(file => /^(?:dist|build|out|coverage|\.cache)(?:\/|$)/i.test(file.relativePath)
    || /\.(?:min\.js|map)$/i.test(file.relativePath))
  .map(file => ({ relativePath: file.relativePath, message: 'Generated artifact detected.' }));

SeverityDetectors['todo-comments'] = (_rule, files) => files.flatMap(file => {
  if (!readableContent(file)) return [];
  return lineMatches(file, /\b(?:TODO|FIXME|HACK|TEMP|XXX)\b/i, 'Unresolved marker detected.');
});

SeverityDetectors['commented-out-code'] = (_rule, files) => files.flatMap(file => {
  if (!isSourceFile(file) || !readableContent(file)) return [];
  return lineMatches(
    file,
    /^\s*(?:\/\/|#|\/\*|\*)\s*(?:function|class|if|for|while|return|const|let|var|import|export|def)\b/,
    'Commented-out code pattern detected.'
  );
});

SeverityDetectors['duplicate-experimental-files'] = (_rule, files) => {
  const groups = new Map<string, ProjectFile[]>();
  for (const file of files) {
    const extension = path.extname(file.relativePath);
    const stem = path.basename(file.relativePath, extension)
      .replace(/(?:[_-](?:new|v\d+|backup|alt|copy))$/i, '');
    const key = path.join(path.dirname(file.relativePath), stem) + extension;
    const group = groups.get(key) ?? [];
    group.push(file);
    groups.set(key, group);
  }
  return [...groups.entries()]
    .filter(([, group]) => group.length > 1)
    .flatMap(([, group]) => group.map(file => ({
      relativePath: file.relativePath,
      message: 'Experimental duplicate filename group detected.',
    })));
};

SeverityDetectors['duplicate-business-logic'] = (_rule, files) => {
  const groups = new Map<string, ProjectFile[]>();
  for (const file of files) {
    if (!isSourceFile(file) || !readableContent(file)) continue;
    const normalized = file.content!.replace(/\/\*[\s\S]*?\*\/|\/\/.*|#.*|\s+/g, ' ').trim();
    if (normalized.length < 120) continue;
    const group = groups.get(normalized) ?? [];
    group.push(file);
    groups.set(normalized, group);
  }
  return [...groups.values()]
    .filter(group => group.length > 1)
    .flatMap(group => group.map(file => ({
      relativePath: file.relativePath,
      message: 'Identical normalized source logic appears in multiple files.',
    })));
};

// Whether the git repository that holds a file ignores it: the nearest ancestor with `.git`, up to `root`. A
// workspace that wraps an application repository (and ignores it) must not hide files that repository tracks.
// Returns null outside any repository.
export function ignoredByOwningRepository(root: string, relative: string): boolean | null {
  const dir = owningGitRoot(root, relative);
  if (!dir) return null;
  const result = spawnSync('git', ['-C', dir, 'check-ignore', '-q', '--', path.relative(dir, path.resolve(root, relative))], { stdio: 'ignore' });
  return result.status === 0 ? true : result.status === 1 ? false : null;
}

// A governance document a reviewer cannot open is no rule at all. A cited path containing a slash (a Markdown link
// target or a path in prose or a comment) must resolve, from the citing file or the repository root, to a file in
// the reviewed set: tracked or untracked but not gitignored. Bare names such as `constitution.md` are prose.
const GOVERNANCE_CITATION = /(?:\]\(|[\s`'"(])((?:\.{1,2}\/|[\w-]+\/)[\w./-]*constitution[\w-]*\.md)(?=[#)\s`'".,;:]|$)/gi;

SeverityDetectors['unresolved-governance-citations'] = (_rule, files) => {
  const sample = files.find(file => file.absolutePath.endsWith(file.relativePath));
  if (!sample) return [];
  const root = sample.absolutePath.slice(0, sample.absolutePath.length - sample.relativePath.length);
  const readable = new Set(files.map(file => toPosix(file.relativePath)));
  const repositories = configuredRepositories(root);
  const findings: RawFinding[] = [];
  for (const file of files) {
    // Hidden directories (.claude/, .codex/, .github/prompts, .architecture-guard/) hold installed tool and agent
    // prompts whose paths are examples for any project, not this project's citations.
    if (!readableContent(file) || toPosix(file.relativePath).split('/').slice(0, -1).some(part => part.startsWith('.'))) continue;
    // A file inside a configured repository is reviewed in that repository's pull requests: a root-relative citation
    // resolves within it first, and a document only another repository (or the workspace) holds is unreadable there.
    const owner = owningRepository(repositories, file.relativePath);
    const within = (candidate: string) => !owner || candidate === owner.path || candidate.startsWith(`${owner.path}/`);
    file.content!.split(/\r?\n/).forEach((line, index) => {
      for (const match of line.matchAll(GOVERNANCE_CITATION)) {
        const cited = match[1];
        const candidates = [path.posix.normalize(path.posix.join(path.posix.dirname(toPosix(file.relativePath)), cited))];
        if (!cited.startsWith('.')) {
          if (owner) candidates.push(path.posix.normalize(`${owner.path}/${cited}`));
          candidates.push(path.posix.normalize(cited));
        }
        const hit = candidates.find(candidate => readable.has(candidate) && resolvesInsideOwningRepository(root, candidate));
        if (hit && within(hit)) continue;
        if (hit && owner) {
          findings.push({
            relativePath: file.relativePath,
            line: index + 1,
            message: `Cited governance document ${cited} is outside repository "${owner.name}" (${owner.path}); reviewers of that repository cannot open it.`,
          });
          continue;
        }
        const inside = candidates.filter(candidate => !candidate.startsWith('../') && candidate !== '..');
        const present = inside.filter(candidate => fs.existsSync(path.join(root, candidate)));
        const contained = present.filter(candidate => resolvesInsideOwningRepository(root, candidate));
        if (contained.some(candidate => ignoredByOwningRepository(root, candidate) === false)) continue;
        const message = !inside.length
          ? `Cited governance document ${cited} is outside the repository; reviewers cannot open it.`
          : present.length && !contained.length
            ? `Cited governance document ${cited} resolves outside the repository through a symlink; reviewers cannot open it.`
          : inside.some(candidate => fs.existsSync(path.join(root, candidate)))
            ? `Cited governance document ${cited} is gitignored or excluded; reviewers cannot open it.`
            : `Cited governance document ${cited} does not exist.`;
        findings.push({ relativePath: file.relativePath, line: index + 1, message });
      }
    });
  }
  return findings;
};

SeverityDetectors['deprecated-and-dangerous-code'] = (_rule, files) => {
  const sharedPatterns: Array<[RegExp, string]> = [
    [/new\s+Buffer\s*\(/, 'Deprecated Buffer constructor detected.'],
    [/\b(?:eval|new\s+Function)\s*\(/, 'Dynamic code execution detected.'],
    [/\b(?:unserialize|create_function|mysql_query|mysql_connect)\s*\(/, 'Deprecated or unsafe API detected.'],
    [/\b(?:md5|sha1)\s*\(/, 'Weak hashing API detected.'],
    [/\bMath\.random\s*\(/, 'Insecure random source detected.'],
    [/\b(?:document\.write|fs\.exists|substr)\s*\(/, 'Deprecated or unsafe API detected.'],
  ];
  return files.flatMap(file => {
    if (!isSourceFile(file) || !readableContent(file)) return [];
    const eachPattern: [RegExp, string] = [
      /\.php$/i.test(file.relativePath) ? /(?<!->|::)\beach\s*\(/ : /(?<!\.\s*)\beach\s*\(/,
      'Deprecated or unsafe API detected.',
    ];
    return [...sharedPatterns, eachPattern].flatMap(([pattern, message]) => lineMatches(file, pattern, message));
  });
};

SeverityDetectors['merge-conflict-markers'] = (_rule, files) => files.flatMap(file => {
  if (!readableContent(file)) return [];
  const isMarkdown = /\.(?:md|mdx)$/i.test(file.relativePath);
  const lines = file.content!.split(/\r?\n/);
  const findings: RawFinding[] = [];
  let inConflict = false;
  let fenceChar: '`' | '~' | null = null;
  let fenceLength = 0;
  const isMarkdownParagraphLine = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed || /^(?: {4}|\t)/.test(value)) return false;
    if (/^#{1,6}(?:\s|$)/.test(trimmed)) return false;
    if (/^>/.test(trimmed)) return false;
    if (/^(?:[-*+]|\d+[.)])\s/.test(trimmed)) return false;
    if (/^(?:[-*_]\s*){3,}$/.test(trimmed)) return false;
    if (/^(?:`{3,}|~{3,})/.test(trimmed)) return false;
    return true;
  };
  lines.forEach((line, index) => {
    if (isMarkdown && !inConflict) {
      if (fenceChar) {
        const closeMatch = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
        if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLength) {
          fenceChar = null;
          fenceLength = 0;
          return;
        }
      } else {
        const openMatch = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
        if (openMatch && !(openMatch[1][0] === '`' && openMatch[2].includes('`'))) {
          fenceChar = openMatch[1][0] as '`' | '~';
          fenceLength = openMatch[1].length;
          return;
        }
      }
    }
    if (/^<{7}(?:\s|$)/.test(line)) {
      inConflict = true;
      findings.push({ relativePath: file.relativePath, line: index + 1, message: 'Unresolved Git merge conflict marker detected.' });
      return;
    }
    if (/^>{7}(?:\s|$)/.test(line)) {
      inConflict = false;
      findings.push({ relativePath: file.relativePath, line: index + 1, message: 'Unresolved Git merge conflict marker detected.' });
      return;
    }
    if (/^\|{7}(?:\s|$)/.test(line)) {
      findings.push({ relativePath: file.relativePath, line: index + 1, message: 'Unresolved Git merge conflict marker detected.' });
      return;
    }
    if (/^={7}$/.test(line)) {
      const previous = index > 0 ? lines[index - 1] : '';
      const isSetextHeadingUnderline = isMarkdown && !inConflict && !fenceChar && isMarkdownParagraphLine(previous);
      if (!isSetextHeadingUnderline) {
        findings.push({ relativePath: file.relativePath, line: index + 1, message: 'Unresolved Git merge conflict marker detected.' });
      }
    }
  });
  return findings;
});

export function scanHygiene(options: HygieneOptions = {}): HygieneReport {
  const target = path.resolve(options.target || process.cwd());
  const policyRoot = path.resolve(options.policyRoot || target);
  const policy = loadPolicy(policyRoot);
  const names = listCategoryResources('hygiene-rules', { target: policyRoot });
  const requested = options.rules
    ? new Set(options.rules.split(',').map(value => value.trim().toLowerCase()).filter(Boolean))
    : null;
  const selectedNames = requested
    ? names.filter(name => requested.has(name.toLowerCase()) || requested.has(name.replace(/\.[^.]+$/, '').toLowerCase()))
    : names;

  const scopedPaths = parseScope(target, options.files);
  const allFiles = projectFiles(target, policy);
  const inScope = scopedPaths ? new Set(scopedPaths) : null;
  const scopedFiles = inScope ? allFiles.filter(file => inScope.has(toPosix(file.relativePath))) : allFiles;
  const matched = new Set(scopedFiles.map(file => toPosix(file.relativePath)));
  const scope: HygieneScope = scopedPaths
    ? { mode: 'files', files: scopedPaths, unmatched: scopedPaths.filter(file => !matched.has(file)) }
    : { mode: 'repository', files: [], unmatched: [] };
  const rules = selectedNames.map(name => {
    const resource = resolveResource('hygiene-rules', name, { target: policyRoot });
    return parseRule(name, resource.content, resource.path, resource.source);
  });

  if (!policy.enabled) {
    return {
      status: 'disabled',
      target,
      scope,
      policy: { enabled: false, failOn: policy.failOn, warnOn: policy.warnOn },
      rules: rules.map(rule => ({
        identifier: rule.identifier,
        sourcePath: rule.sourcePath,
        source: rule.source,
        execution: rule.execution,
        severity: effectiveSeverity(rule, policy),
        blocking: false,
        findings: 0,
      })),
      findings: [],
      manualRules: rules.filter(rule => rule.execution === 'manual').map(rule => rule.identifier),
      counts: {
        loadedRules: rules.length,
        executedRules: rules.filter(rule => rule.execution === 'builtin').length,
        manualRules: rules.filter(rule => rule.execution === 'manual').length,
        findings: 0,
        blocking: 0,
      },
    };
  }

  const findings = rules.flatMap(rule => {
    const detector = SeverityDetectors[rule.identifier];
    if (!detector) return [];
    const detected = CROSS_FILE_DETECTORS.has(rule.identifier)
      ? detector(rule, allFiles).filter(finding => !inScope || inScope.has(toPosix(finding.relativePath)))
      : detector(rule, scopedFiles);
    return detected.map(finding => applyFindingPolicy(rule, finding, policy));
  });
  const uniqueFindings = [...new Map(
    findings.map(finding => [
      [finding.rule, finding.relativePath, finding.line ?? 0, finding.message].join('\0'),
      finding,
    ])
  ).values()];
  const manualRules = rules.filter(rule => rule.execution === 'manual').map(rule => rule.identifier);
  const blocking = uniqueFindings.filter(finding => finding.blocking).length;

  return {
    status: blocking > 0 ? 'failed' : manualRules.length > 0 ? 'degraded' : 'passed',
    target,
    scope,
    policy: { enabled: true, failOn: policy.failOn, warnOn: policy.warnOn },
    rules: rules.map(rule => {
      const ruleFindings = uniqueFindings.filter(finding => finding.rule === rule.identifier);
      return {
        identifier: rule.identifier,
        sourcePath: rule.sourcePath,
        source: rule.source,
        execution: rule.execution,
        severity: effectiveSeverity(rule, policy),
        blocking: ruleFindings.some(finding => finding.blocking),
        findings: ruleFindings.length,
      };
    }),
    findings: uniqueFindings,
    manualRules,
    counts: {
      loadedRules: rules.length,
      executedRules: rules.filter(rule => rule.execution === 'builtin').length,
      manualRules: manualRules.length,
      findings: uniqueFindings.length,
      blocking,
    },
  };
}

function humanReport(report: HygieneReport) {
  const lines = [
    'Repository Hygiene: ' + report.status.toUpperCase(),
    'Target: ' + report.target,
    'Scope: ' + (report.scope.mode === 'files'
      ? report.scope.files.length + ' file(s)' + (report.scope.unmatched.length ? ' (not scanned: ' + report.scope.unmatched.join(', ') + ')' : '')
      : 'repository'),
    'Rules loaded: ' + report.counts.loadedRules,
    'Rules executed: ' + report.counts.executedRules,
    'Manual rules: ' + report.counts.manualRules,
    'Findings: ' + report.counts.findings + ' (blocking: ' + report.counts.blocking + ')',
  ];
  for (const finding of report.findings) {
    const location = finding.relativePath + (finding.line ? ':' + finding.line : '');
    lines.push('[' + finding.severity + '] ' + finding.rule + ' ' + location + ' - ' + finding.message);
  }
  if (report.manualRules.length > 0) {
    lines.push('Manual review required: ' + report.manualRules.join(', '));
  }
  return lines.join('\n') + '\n';
}

export async function runHygiene(options: HygieneOptions = {}) {
  try {
    const report = scanHygiene(options);
    if (options.json) {
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    } else {
      process.stdout.write(humanReport(report));
    }
    if (report.status === 'failed') process.exitCode = 1;
    return report;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write('Error: ' + message + '\n');
    process.exitCode = 1;
    return null;
  }
}
