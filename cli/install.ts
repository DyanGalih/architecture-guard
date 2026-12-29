#!/usr/bin/env node
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as readline from 'node:readline';
import type { HostRoleDescriptor } from './role-setup';

import { roleAgentName, installCodexRoles, planCodexRoles, validateProfile, assertRolePath, CODEX_ROLES, AGY_ROLES, OPENCODE_ROLES, planRoles, installRoles } from './role-setup';
import { planCodexConfig, applyCodexConfig } from './codex-config';
import { listCategoryResources, resolveResource } from './resolve';
import { ensureInstallDescriptorCapability, installResourceTransaction, PRESERVED_RESOURCE_SYMLINK_WARNING, publishRevisionMarker } from './resource-integrity';

const ROOT_DIR = path.join(__dirname, '..', '..');
const { resolveForge, installForges, materializeForgeTokens } = require('./forge');
import { CritiqueLevel, DesignConfig, DESIGN_PROFILES, configuredCritiqueLevel, configuredDesign, configuredRepositories, configuredTestTargets, detectNestedRepositories, isCritiqueLevel, isGitRepository, parseDesignProfileInput, parseTestTargetsInput, readWorkspaceConfig } from './repositories';

// ponytail: stdin detection is the trickiest part of a prompt-style installer.
// Node has no synchronous peek on stdin, so we distinguish three cases:
//   1. interactive (stdout is a TTY): prompt via readline regardless of stdin TTY
//   2. piped answers (stdin not a TTY): drain stdin lines
//   3. non-interactive flags (--yes): never prompt, never read stdin
// Case 2 covers CI and the existing test harness which pipes `input` to spawnSync.
// The previous code gated piped-drain on `!process.stdin.isTTY`, which also fired
// inside opencode/CI shells where stdin is a pipe but no answers are piped — that
// hung or silently picked defaults. Using `process.stdout.isTTY` keeps interactive
// prompts working whenever the user can see them, and lets piped-stdin cases still
// drain when stdout is redirected (the test path).
let _inputLines: string[] | null = null;
let _inputIdx = 0;
function nextLine(): Promise<string> {
  if (_inputLines !== null) {
    const line = _inputLines[_inputIdx];
    _inputIdx++;
    return Promise.resolve(line || '');
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise<string>((resolve) => {
    rl.question('', (line) => { rl.close(); resolve(line); });
  });
}
function readAllStdin() {
  return new Promise<void>((resolve) => {
    // Drain piped answers only when stdout is not interactive (tests, CI) and stdin is
    // actually a pipe. Interactive stdout => readline prompts work even if stdin is a pipe
    // (opencode); an interactive stdin with redirected stdout (`init > log`) is never
    // drained, or the installer would wait for an EOF the user never sends.
    if (!process.stdout.isTTY && !process.stdin.isTTY) {
      const rl = readline.createInterface({ input: process.stdin });
      const lines: string[] = [];
      rl.on('line', (l: string) => lines.push(l));
      rl.on('close', () => { _inputLines = lines; _inputIdx = 0; resolve(undefined); });
    } else {
      resolve(undefined);
    }
  });
}

// ponytail: no TTY on ANY fd and no piped answers = can't proceed interactively.
// Called after readAllStdin() has drained piped incoming lines (the test harness path).
// If nothing drained + no flags → error with corrective instruction.
function requireInteractiveOrYes(opts: { yes?: boolean }) {
  if (opts.yes) return;
  // If we drained piped input (_inputLines exists), user chose non-interactive mode.
  // Even if they piped nothing, let normal validation handle missing answers.
  if (!process.stdin.isTTY && !process.stdout.isTTY && _inputLines !== null && _inputLines.length === 0) {
    console.error([
      'Interactive mode requires a terminal (TTY) or piped input.',
      'Your environment has neither — use --yes with explicit flags:',
      '',
      '  architecture-guard init . --yes --agent opencode --framework openspec --commands init',
      '',
      'Supported flags: --agent, --framework, --commands, --overwrite, --yes',
      'See --help for details.',
    ].join('\n'));
    process.exit(1);
  }
}

const AGENT_CONFIGS: Record<string, { dir: string; ext: string }> = {
  opencode:     { dir: '.opencode/commands',   ext: '.md' },
  junie:        { dir: '.junie/commands',      ext: '.md' },
  amp:          { dir: '.amp/commands',        ext: '.md' },
  auggie:       { dir: '.augment/commands',    ext: '.md' },
  bob:          { dir: '.bob/commands',        ext: '.md' },
  codebuddy:    { dir: '.codebuddy/commands',  ext: '.md' },
  'cursor-agent': { dir: '.cursor/skills',     ext: '/SKILL.md' },
  firebender:   { dir: '.firebender/commands', ext: '.md' },
  forge:        { dir: '.forge/commands',      ext: '.md' },
  kilocode:     { dir: '.kilocode/workflows',  ext: '.md' },
  'kiro-cli':   { dir: '.kiro/commands',       ext: '.md' },
  omp:          { dir: '.omp/commands',        ext: '.md' },
  pi:           { dir: '.pi/commands',         ext: '.md' },
  qodercli:     { dir: '.qoder/commands',      ext: '.md' },
  qwen:         { dir: '.qwen/commands',       ext: '.md' },
  shai:         { dir: '.shai/commands',       ext: '.md' },
  vibe:         { dir: '.vibe/commands',       ext: '.md' },
  cline:        { dir: '.clinerules/workflows', ext: '.md' },
  claude:       { dir: '.claude/skills',       ext: '/SKILL.md' },
  codex:        { dir: '.codex/skills',        ext: '/SKILL.md' },
  zed:          { dir: '.agent/skills/zed',   ext: '/SKILL.md' },
  antigravity:  { dir: '.agent/skills',        ext: '/SKILL.md' },
  devin:        { dir: '.devin/skills',        ext: '/SKILL.md' },
  grok:         { dir: '.grok/skills',         ext: '/SKILL.md' },
  trae:         { dir: '.trae/skills',         ext: '/SKILL.md' },
  kimi:         { dir: '.kimi-code/skills',    ext: '/SKILL.md' },
  lingma:       { dir: '.lingma/skills',       ext: '/SKILL.md' },
  zcode:        { dir: '.zcode/skills',        ext: '/SKILL.md' },
  rovodev:      { dir: '.rovodev/skills',      ext: '/SKILL.md' },
  hermes:       { dir: '.hermes/skills',       ext: '/SKILL.md' },
  copilot:      { dir: '.github/skills',       ext: '/SKILL.md' },
  gemini:       { dir: '.gemini/commands',     ext: '.toml' },
  tabnine:      { dir: '.tabnine/agent/commands', ext: '.toml' },
  goose:        { dir: '.goose/recipes',       ext: '.yaml' },
  windsurf:     { dir: '.windsurf/workflows',  ext: '.md' },
};

const COMMANDS = [
  'init',
  'init-brownfield',
  'governed-discover',
  'governed-spec',
  'governed-plan',
  'governed-tasks',
  'governed-delivery',
  'governed-delivery-team',
  'governed-implement',
  'review-artifacts',
  'review-implementation',
  'review-pr',
  'pr-feedback',
  'pr-queue',
  'verify',
  'e2e-testing',
  'governed-test',
  'test-guide',
  'audit',
  'apply',
  'workflow',
  'governed-backlog',
  'violation-detection',
  'refactor-generator',
  'consolidate-specs',
  'governed-archive',
  'housekeeping',
  'release',
  'test-catalog',
  'functional-audit',
];

const COMMAND_ALIASES: Record<string, string[]> = {
  all: COMMANDS,
  review: ['review-artifacts', 'review-implementation'],
  pr: ['review-pr', 'pr-feedback', 'pr-queue', 'review-implementation'],
};

type PromptChoice = string | { name: string; value: string; checked?: boolean };
function ask(promptText: string, choices: null): Promise<string>;
function ask(promptText: string, choices: PromptChoice[], multi: true): Promise<string[]>;
function ask(promptText: string, choices: PromptChoice[], multi?: false): Promise<string | null>;
async function ask(promptText: string, choices: PromptChoice[] | null, multi: boolean = false) {
  // Use old logic if reading from piped stdin (e.g. tests)
  if (_inputLines !== null) {
    const input = await nextLine();
    if (!choices) return input;
    if (multi) {
      const trimmed = input.trim().toLowerCase();
      if (trimmed === 'all') return choices.map(c => typeof c === 'string' ? c : c.value);
      if (['y', 'yes'].includes(trimmed)) {
        if (choices.length === 1) {
          return choices.map(c => typeof c === 'string' ? c : c.value);
        }
      }
      if (['n', 'no'].includes(trimmed)) return [];
      const indices = input.split(',').map(s => parseInt(s.trim()) - 1).filter(i => i >= 0 && i < choices.length);
      return indices.map(i => typeof choices[i] === 'string' ? choices[i] : choices[i].value);
    }
    const idx = parseInt(input.trim()) - 1;
    return (idx >= 0 && idx < choices.length) ? (typeof choices[idx] === 'string' ? choices[idx] : choices[idx].value) : null;
  }

  const { input, select, checkbox } = await import('@inquirer/prompts');
  
  // Clean up prompt text (remove trailing colons or extra spaces that inquirer adds natively)
  const message = promptText.trim().replace(/:$/, '');

  try {
    if (choices) {
      const formattedChoices = choices.map((c) => (typeof c === 'string' ? { name: c, value: c } : c));
      if (multi) {
        return await checkbox({
          message: message,
          choices: formattedChoices,
        });
      } else {
        return await select({
          message: message,
          choices: formattedChoices,
        });
      }
    }

    return await input({ message: message });
  } catch (error) {
    if (error instanceof Error && error.name === 'ExitPromptError' || error instanceof Error && error.message.includes('User force closed the prompt')) {
      console.log('\nInstallation aborted.');
      process.exit(0);
    }
    throw error;
  }
}

function slug(name: string) {
  return name.replace(/[^a-z0-9-]/gi, '-').toLowerCase();
}

function readPrompt(promptPath: string) {
  return fs.readFileSync(promptPath, 'utf8');
}

function parseAdapterSection(content: string, heading: string, nextHeading: string | null = null) {
  const afterHeading = content.split(heading)[1] || '';
  const section = (nextHeading && afterHeading.includes(nextHeading))
    ? afterHeading.split(nextHeading)[0]
    : afterHeading.split(/\r?\n## /)[0];
  const map = new Map<string, string>();
  for (const line of section.split(new RegExp('\\r?\\n'))) {
    const cells = line.split('|').map(cell => cell.trim());
    if (cells.length >= 4 && cells[1] && cells[2] && cells[1] !== 'Canonical Name' && cells[1] !== 'Canonical Key') {
      const tick = String.fromCharCode(96);
      const value = cells[2];
      map.set(cells[1], value.split(tick).join('').trim());
    }
  }
  return map;
}

const BUILTIN_ADAPTERS = ['spec-kit', 'openspec', 'generic'];
const ADAPTER_NAME = /^[a-z0-9][a-z0-9-]*$/;
const ADAPTER_TOKEN = /\{adapter_(path|command):([a-z0-9-]+)\}/g;

// Built-in adapters ship with the package; custom adapters live in the target project.
function adapterFilePath(adapterName: string, targetDir: string | null = null) {
  if (BUILTIN_ADAPTERS.includes(adapterName) || !targetDir) {
    return path.join(ROOT_DIR, 'adapters', adapterName + '.md');
  }
  return path.join(targetDir, '.architecture-guard', 'adapters', adapterName + '.md');
}

function adapterKeys(content: string) {
  return {
    path: parseAdapterSection(content, '## Path Map', '## Command Map'),
    command: parseAdapterSection(content, '## Command Map', '## Constitution Layout'),
  };
}

function resolveAdapterBindings(adapterName: string, targetDir: string | null = null) {
  const adapterPath = adapterFilePath(adapterName, targetDir);
  if (!fs.existsSync(adapterPath)) {
    throw new Error('Unavailable: adapter file not found at ' + adapterPath);
  }
  return adapterKeys(fs.readFileSync(adapterPath, 'utf8'));
}

// Every adapter must define each key the installed prompts and runtime templates reference.
function requiredAdapterKeys() {
  const keys = { path: new Set<string>(), command: new Set<string>() };
  for (const dir of ['orchestration', 'templates', 'flow']) {
    const root = path.join(ROOT_DIR, dir);
    if (!fs.existsSync(root)) continue;
    for (const file of fs.readdirSync(root).filter(name => name.endsWith('.md'))) {
      for (const [, kind, key] of fs.readFileSync(path.join(root, file), 'utf8').matchAll(ADAPTER_TOKEN)) {
        if (kind === 'path' || kind === 'command') keys[kind].add(key);
      }
    }
  }
  return { path: [...keys.path].sort(), command: [...keys.command].sort() };
}

function missingAdapterKeys(content: string) {
  const required = requiredAdapterKeys();
  const defined = adapterKeys(content);
  return (['path', 'command'] as const).flatMap(kind =>
    required[kind].filter(key => !defined[kind].has(key)).map(key => `${kind}:${key}`));
}

function customAdapters(targetDir: string) {
  const dir = path.join(targetDir, '.architecture-guard', 'adapters');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(file => file.endsWith('.md'))
    .map(file => file.slice(0, -3))
    .filter(name => name !== 'resolve' && !BUILTIN_ADAPTERS.includes(name) && ADAPTER_NAME.test(name))
    .sort();
}

// Validates a custom adapter before anything is written to the target project.
function resolveCustomAdapter(name: string, targetDir: string) {
  if (!ADAPTER_NAME.test(name) || name === 'resolve') {
    throw new Error(`Invalid adapter name "${name}". Use lowercase letters, digits, and hyphens.`);
  }
  const adapterPath = adapterFilePath(name, targetDir);
  if (!fs.existsSync(adapterPath)) {
    throw new Error([
      `Unknown framework "${name}" and no custom adapter at ${adapterPath}.`,
      `Built-in adapters: ${BUILTIN_ADAPTERS.join(', ')} (or none).`,
      'To use another SDD tool, copy a built-in adapter to .architecture-guard/adapters/<name>.md, edit it, then rerun init with --framework <name>. See ADAPTERS.md.',
    ].join('\n'));
  }
  const missing = missingAdapterKeys(fs.readFileSync(adapterPath, 'utf8'));
  if (missing.length) {
    throw new Error(`Custom adapter ${adapterPath} is missing required keys:\n${missing.map(key => `  - ${key}`).join('\n')}\nDefine each key in the Path Map or Command Map; state an inline fallback when the tool does not support it.`);
  }
  return name;
}

// config.yml is also the adapters' governance-config, so keep the user's settings
// (context budget, repository_hygiene, presets) and only update the installer-owned keys.
interface TeamConfiguration {
  enabled_hosts: string[];
  activation: string;
  isolation: string;
  _explicitActivation: boolean;
  _explicitIsolation: boolean;
}
function setNestedConfigBoolean(doc: any, YAML: any, section: string, key: string, value: boolean) {
  if (doc.has(section)) {
    const existing: any = doc.get(section);
    if (YAML.isMap(existing)) {
      existing.set(key, value);
      return;
    }
  }
  doc.set(section, { [key]: value });
}

function designConfigRecord(design: DesignConfig) {
  return design.profile !== undefined
    ? { profile: design.profile, enhanced: design.enhanced }
    : { enhanced: design.enhanced };
}

function writeInstallerConfig(configPath: string, adapter: string, repositories: unknown = null, agentTeams: TeamConfiguration | null = null, autopilot: boolean | null = null, critiqueLevel: CritiqueLevel | null = null, housekeepingIncludeOrigin: boolean | null = null, testTargets: Record<string, string> | null = null, design: DesignConfig | null = null) {
  const YAML = require('yaml');
  let cleanAgentTeams = null;
  if (agentTeams) {
    const { _explicitActivation, _explicitIsolation, ...rest } = agentTeams;
    cleanAgentTeams = rest;
  }
  if (!fs.existsSync(configPath)) {
    const initial = {
      adapter,
      presets: [],
      ...(repositories ? { repositories } : {}),
      ...(cleanAgentTeams ? { agent_teams: cleanAgentTeams } : {}),
      ...(autopilot !== null ? { approvals: { autopilot } } : { approvals: { autopilot: false } }),
      ...(housekeepingIncludeOrigin !== null ? { housekeeping: { include_origin: housekeepingIncludeOrigin } } : { housekeeping: { include_origin: false } }),
      ...(critiqueLevel ? { critique: { level: critiqueLevel } } : {}),
      ...(testTargets && Object.keys(testTargets).length ? { test_targets: testTargets } : {}),
      ...(design ? { design: designConfigRecord(design) } : {})
    };
    fs.writeFileSync(configPath, YAML.stringify(initial));
    return;
  }
  const doc = YAML.parseDocument(fs.readFileSync(configPath, 'utf8'));
  if (doc.errors.length || (doc.contents && !YAML.isMap(doc.contents))) {
    console.log(`  ! ${configPath} is not a valid YAML mapping; left unchanged. Fix it, then rerun init to record adapter: ${adapter}.`);
    return;
  }
  if (!doc.contents) doc.contents = doc.createNode({});
  doc.set('adapter', adapter);
  if (!doc.has('presets')) doc.set('presets', []);
  if (repositories && !doc.has('repositories')) doc.set('repositories', repositories);
  if (agentTeams) {
    if (doc.has('agent_teams')) {
      const existingNode: any = doc.get('agent_teams');
      if (existingNode && typeof existingNode.set === 'function') {
        const existing = typeof existingNode.toJSON === 'function' ? existingNode.toJSON() : {};
        const incomingHosts = agentTeams.enabled_hosts || [];
        const mergedHosts = Array.from(new Set([...(Array.isArray(existing.enabled_hosts) ? existing.enabled_hosts : []), ...incomingHosts]));
        const activation = agentTeams._explicitActivation ? agentTeams.activation : (existing.activation || agentTeams.activation);
        const isolation = agentTeams._explicitIsolation ? agentTeams.isolation : (existing.isolation || agentTeams.isolation);
        existingNode.set('enabled_hosts', mergedHosts);
        existingNode.set('activation', activation);
        existingNode.set('isolation', isolation);
      } else {
        doc.set('agent_teams', cleanAgentTeams);
      }
    } else {
      doc.set('agent_teams', cleanAgentTeams);
    }
  }
  if (autopilot !== null) {
    setNestedConfigBoolean(doc, YAML, 'approvals', 'autopilot', autopilot);
  }
  if (housekeepingIncludeOrigin !== null) {
    setNestedConfigBoolean(doc, YAML, 'housekeeping', 'include_origin', housekeepingIncludeOrigin);
  }
  if (critiqueLevel) {
    const existingCritique: any = doc.get('critique');
    if (YAML.isMap(existingCritique)) existingCritique.set('level', critiqueLevel);
    else doc.set('critique', { level: critiqueLevel });
  }
  if (testTargets && Object.keys(testTargets).length) doc.set('test_targets', testTargets);
  if (design) {
    const existingDesign: any = doc.get('design');
    const existingDesignRead = configuredDesign(path.dirname(path.dirname(configPath)));
    const existingConfigValid = existingDesignRead.errors.length === 0 && existingDesignRead.config !== null;
    const isDesignMap = existingConfigValid && YAML.isMap(existingDesign) && existingDesign.items.every((pair: any) => {
      const key = pair.key && typeof pair.key === 'object' && 'value' in pair.key ? pair.key.value : pair.key;
      return key === 'profile' || key === 'enhanced';
    });
    if (isDesignMap) {
      existingDesign.set('enhanced', design.enhanced);
      if (design.profile !== undefined) existingDesign.set('profile', design.profile);
    } else {
      doc.set('design', designConfigRecord(design));
    }
  }
  fs.writeFileSync(configPath, String(doc));
}

function installAdapters(targetDir: string, preserve: boolean, selectedAdapter: string) {
  const adaptersDir = path.join(targetDir, '.architecture-guard', 'adapters');
  fs.mkdirSync(adaptersDir, { recursive: true });
  // Built-in adapters ship with the prompts and are refreshed on install; custom adapters are never touched.
  for (const file of ['resolve.md', ...BUILTIN_ADAPTERS.map(name => `${name}.md`)]) {
    const src = path.join(ROOT_DIR, 'adapters', file);
    if (!fs.existsSync(src)) {
      throw new Error('Unavailable: adapter file not found at adapters/' + file);
    }
    const dest = path.join(adaptersDir, file);
    if (!fs.existsSync(dest) || !preserve) {
      fs.copyFileSync(src, dest);
    }
  }
  if (preserve && BUILTIN_ADAPTERS.includes(selectedAdapter)) {
    const dest = path.join(adaptersDir, `${selectedAdapter}.md`);
    const missing = missingAdapterKeys(fs.readFileSync(dest, 'utf8'));
    if (missing.length) {
      throw new Error(`Preserved adapter ${path.relative(targetDir, dest)} is missing required keys: ${missing.join(', ')}. Rerun with --overwrite replace or update the adapter map before continuing.`);
    }
  }

  const legacyResolve = path.join(targetDir, 'adapters', 'resolve.md');
  if (fs.existsSync(legacyResolve) && fs.readFileSync(legacyResolve, 'utf8').startsWith('# SDD Adapter Resolution')) {
    console.log('  ! Found adapters/ from an older Architecture Guard install. It is no longer read;');
    console.log('    move any custom adapter to .architecture-guard/adapters/ and remove adapters/ when ready.');
  }
}

function resolveAdapterValue(bindings: ReturnType<typeof adapterKeys>, kind: string, key: string, trail: string[] = []): string {
  const identifier = `${kind}:${key}`;
  if (trail.includes(identifier)) {
    throw new Error('AdapterTokenCycle: ' + identifier);
  }

  const value = kind === 'path' || kind === 'command' ? bindings[kind].get(key) : undefined;
  if (!value) {
    throw new Error('AdapterMissingKey: ' + identifier);
  }

  const tokenPattern = new RegExp('\\{adapter_(path|command):([^}]+)}', 'g');
  return value.replace(tokenPattern, (token, nestedKind, nestedKey) =>
    resolveAdapterValue(bindings, nestedKind, nestedKey, [...trail, identifier])
  );
}

function materializeAdapterTokens(content: string, adapterName: string, targetDir: string | null = null) {
  const normalizedAdapter = adapterName === 'none' || adapterName === 'none (framework-agnostic)' ? 'generic' : adapterName;
  const bindings = resolveAdapterBindings(normalizedAdapter, targetDir);
  const tokenPattern = new RegExp('\\{adapter_(path|command):([^}]+)}', 'g');
  const resolvedCommands = new Map<string, string>();
  const materialized = content.replace(tokenPattern, (token, kind, key) => {
    const value = resolveAdapterValue(bindings, kind, key);
    if (kind === 'command') {
      resolvedCommands.set(key, value);
      return `the adapter-defined "${key}" action`;
    }
    return value;
  });

  if (resolvedCommands.size === 0) {
    return materialized;
  }

  const actionLines = [...resolvedCommands.entries()]
    .map(([key, value]) => `- **${key}**: ${value}`)
    .join('\n');

  return `${materialized.trim()}\n\n## Resolved Adapter Actions\n\nThe entries below are the selected adapter's action guidance. Treat them as declarative instructions; execute only an explicitly named host capability, slash command, or CLI invocation.\n\n${actionLines}\n`;
}

function parseCommandSelection(rawCommands: string) {
  const selected = [];
  const invalid = [];

  for (const raw of String(rawCommands).split(',')) {
    const value = raw.trim();
    if (!value) {
      invalid.push(value || '<empty>');
      continue;
    }

    if (/^\d+$/.test(value)) {
      const resolved = COMMANDS[Number(value) - 1];
      if (!resolved) {
        invalid.push(value);
        continue;
      }
      selected.push(resolved);
      continue;
    }

    if (Object.prototype.hasOwnProperty.call(COMMAND_ALIASES, value)) {
      selected.push(...COMMAND_ALIASES[value]);
      continue;
    }

    if (COMMANDS.includes(value)) {
      selected.push(value);
      continue;
    }

    invalid.push(value);
  }

  if (invalid.length > 0) {
    throw new Error(`Unknown command selection: ${invalid.join(", ")}. Use a canonical command name, index, or alias: all, review, pr.`);
  }

  return [...new Set(selected)];
}

function installMarkdown(sk: string, content: string, cmdDir: string, dest?: string) {
  dest ||= path.join(cmdDir, `ag-${sk}.md`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, content);
}

function installSkillMd(sk: string, content: string, cmdDir: string, dest: string | undefined, agentType: string) {
  if (!dest) {
    dest = path.join(cmdDir, `ag-${sk}`, 'SKILL.md');
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  
  let description = `Architecture Guard governance command: ag-${sk}`;
  let cleanContent = content.trim();
  
  const match = cleanContent.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (match) {
    const originalFrontmatter = match[1];
    const descMatch = originalFrontmatter.match(/^description:\s*(.*)$/m);
    if (descMatch) {
      description = descMatch[1].trim();
    }
    cleanContent = cleanContent.substring(match[0].length).trim();
  }

  // keep-both writes ag-<sk>-2/SKILL.md; the skill name must match its directory.
  const frontmatter = `---
name: ${path.basename(path.dirname(dest))}
description: ${description}
metadata:
  author: architecture-guard
  source: https://github.com/DyanGalih/architecture-guard
---

${cleanContent}`;
  fs.writeFileSync(dest, frontmatter);
}

// Prompts contain backslashes (LaTeX, regexes) that are escapes in TOML basic strings, so
// prefer a multi-line literal string, which keeps the text verbatim. Fall back to an escaped
// basic string only when the text contains ''' or a control character literals cannot hold.
function tomlMultilineString(text: string) {
  // eslint-disable-next-line no-control-regex
  const control = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g;
  if (!text.includes("'''") && !text.match(control)) {
    return `'''\n${text}\n'''`;
  }
  const escaped = text
    .replace(/\\/g, '\\\\')
    .replace(/"""/g, '\\"\\"\\"')
    .replace(control, ch => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`);
  return `"""\n${escaped}\n"""`;
}

function installToml(sk: string, content: string, cmdDir: string, dest?: string) {
  dest ||= path.join(cmdDir, `${sk}.toml`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const toml = `description = "Architecture Guard: ag-${sk}"

prompt = ${tomlMultilineString(content.trim())}
`;
  fs.writeFileSync(dest, toml);
}

function installYaml(sk: string, content: string, cmdDir: string, dest?: string) {
  dest ||= path.join(cmdDir, `${sk}.yaml`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const yamlQuote = (value: string) => `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n')}"`;
  const yaml = `version: "1.0"
title: ${yamlQuote(`ag-${sk}`)}
description: ${yamlQuote(`Architecture Guard: ag-${sk}`)}
prompt: |2
  ${content.trim().replace(/\n/g, '\n  ')}
`;
  fs.writeFileSync(dest, yaml);
}

function commandDestination(cfg: { ext: string }, sk: string, cmdDir: string, agentType: string) {
  if (cfg.ext === '/SKILL.md') {
    return path.join(cmdDir, `ag-${sk}`, 'SKILL.md');
  }
  return path.join(cmdDir, `ag-${sk}${cfg.ext}`);
}

function availableCopy(dest: string, cfg: { ext: string }, sk: string, cmdDir: string, agentType: string) {
  if (cfg.ext === '/SKILL.md') {
    const prefix = `ag-${sk}`;
    let candidate = path.join(cmdDir, `${prefix}-2`, 'SKILL.md');
    for (let i = 2; fs.existsSync(candidate); i++) {
      candidate = path.join(cmdDir, `${prefix}-${i + 1}`, 'SKILL.md');
    }
    return candidate;
  }
  const parsed = path.parse(dest);
  let candidate = path.join(parsed.dir, `${parsed.name}.architecture-guard${parsed.ext}`);
  for (let i = 2; fs.existsSync(candidate); i++) {
    candidate = path.join(parsed.dir, `${parsed.name}.architecture-guard-${i}${parsed.ext}`);
  }
  return candidate;
}

const OVERWRITE_MODES = ['replace', 'skip', 'keep-both'];

// Applies --overwrite to an existing destination: the path to write, or null to skip it.
function writableDestination(dest: string, overwrite: string | undefined, keepBothCopy: (dest: string) => string) {
  if (!fs.existsSync(dest)) return dest;
  if (overwrite === 'skip') return null;
  if (overwrite === 'keep-both') return keepBothCopy(dest);
  fs.rmSync(dest, { recursive: true, force: true });
  return dest;
}

async function installCommand(agentType: any, commandName: any, cmdDir: any, opts: any = {}, workflowsDir: any = null) {
  const cfg = AGENT_CONFIGS[agentType];
  if (!cfg) return;
  const overwrite = opts.overwrite;

  const promptPath = path.join(ROOT_DIR, 'orchestration', `${commandName}.md`);
  if (!fs.existsSync(promptPath)) {
    throw new Error(`Canonical orchestration prompt not found: orchestration/${commandName}.md`);
  }

  const adapterName = opts.adapterName || opts.framework || 'generic';
  const content = materializeForgeTokens(
    materializeAdapterTokens(readPrompt(promptPath), adapterName, opts.targetDir || null),
    opts.forgeName || 'generic',
    opts.targetDir || null,
  );
  const sk = slug(commandName);
  const dest = writableDestination(commandDestination(cfg, sk, cmdDir, agentType), overwrite,
    existing => availableCopy(existing, cfg, sk, cmdDir, agentType));

  try {
    if (!dest) {
      // --overwrite skip: the existing file is left untouched.
    } else if (cfg.ext === '.md') {
      installMarkdown(sk, content, cmdDir, dest);
    } else if (cfg.ext === '/SKILL.md') {
      installSkillMd(sk, content, cmdDir, dest, agentType);
    } else if (cfg.ext === '.toml') {
      installToml(sk, content, cmdDir, dest);
    } else if (cfg.ext === '.yaml') {
      installYaml(sk, content, cmdDir, dest);
    }

    // Antigravity workflow files follow the same overwrite mode as the skills.
    const wfDest = workflowsDir && writableDestination(path.join(workflowsDir, `agx-${sk}.md`), overwrite,
      existing => availableCopy(existing, { ext: '.md' }, sk, workflowsDir, agentType));
    if (wfDest) {
      fs.mkdirSync(path.dirname(wfDest), { recursive: true });
      fs.writeFileSync(wfDest, content);
    }
  } catch (err) {
    console.error(`  ✗ ${commandName}: ${(err instanceof Error ? err.message : String(err))}`);
  }
}

function appendAgentsMd(projectPath: string, selectedAgents: string[]) {
  const agentsPath = path.join(projectPath, 'AGENTS.md');
  const sectionStart = '<!-- architecture-guard:start -->';
  const sectionEnd = '<!-- architecture-guard:end -->';
  const section = `${sectionStart}

## Architecture Guard

Use these governance rules across all SDD workflow phases.
Read the installed governance commands or skills at:
${selectedAgents.map(agent => `- \`${path.join(AGENT_CONFIGS[agent].dir, '*')}\``).join('\n')}

- **Ponytail Core Contract**: Before spec/plan/tasks/implement, read and apply the ponytail pragmatism contract.
- **After each phase**: Run architecture review for boundary drift, DRY violations, and repository hygiene.
- **Terminal Handoff**: End every run with a \`## Recommended Next Step\` block that states the recommendation separately from the approval still required; an approval gate pauses execution, not reporting.
- **SDD Adapter Resolution**: Project uses the adapter selected during CLI init. Read \`.architecture-guard/adapters/resolve.md\` before first command.
- **Engine Resources**: Lean installs use the callable Architecture Guard CLI for shared templates, presets, hygiene rules, and Sonar rules; vendor/full mode copies those resources under .architecture-guard/. The hygiene check remains CLI-backed.
- **Direct Discovery Guard**: When checking adapter-resolved hidden paths such as \`.architecture-guard/**\`, use direct directory inspection first, then read listed files. A Glob no-match result is inconclusive and MUST NOT be reported as missing. Report a path as unavailable only after direct inspection confirms it does not exist. Always include loaded rule files and counts in governance reports.
${sectionEnd}`;

  if (fs.existsSync(agentsPath)) {
    const current = fs.readFileSync(agentsPath, 'utf8');
    const start = current.indexOf(sectionStart);
    const end = start === -1 ? -1 : current.indexOf(sectionEnd, start + sectionStart.length);
    if (start !== -1 && end !== -1) {
      const updated = current.slice(0, start).trimEnd() + '\n\n' + section + current.slice(end + sectionEnd.length);
      fs.writeFileSync(agentsPath, updated.trimEnd() + '\n');
      return;
    }

    const legacyGeneratedSection = current.trimStart().startsWith('## Architecture Guard')
      && current.includes('Use these governance rules across all SDD workflow phases.')
      && current.trimEnd().endsWith('Always include loaded rule files and counts in governance reports.');
    if (legacyGeneratedSection) {
      fs.writeFileSync(agentsPath, section + '\n');
      return;
    }

    // Older installers wrote an unmarked section; replace it in place even when other content surrounds it.
    const legacySection = /(^|\n)## Architecture Guard\n\nUse these governance rules across all SDD workflow phases\.\n[\s\S]*?Always include loaded rule files and counts in governance reports\.\n?/;
    if (legacySection.test(current)) {
      const updated = current.replace(legacySection, (match, lead) => `${lead}${section}\n`);
      fs.writeFileSync(agentsPath, updated.trimEnd() + '\n');
      return;
    }

    if (!current.includes('## Architecture Guard')) {
      fs.appendFileSync(agentsPath, `\n\n${section}\n`);
    }
  } else {
    fs.writeFileSync(agentsPath, section + '\n');
  }
}

async function installRuntimeResources(runtimeDir: string, opts: any = {}, beforeMarker?: () => void, ownedFiles?: string[]) {
  const overwrite = typeof opts === 'object' && opts !== null ? opts.overwrite : (opts ? 'replace' : null);
  const packageMetadata = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8')) as { version?: string };
  if (!packageMetadata.version) throw new Error('Package metadata has no version; cannot publish the resource revision marker.');
  installResourceTransaction({
    resourceRoot: runtimeDir,
    sourceRoot: ROOT_DIR,
    resourceDirs: REQUIRED_RESOURCES,
    overwrite,
    packageVersion: packageMetadata.version,
    publishMarker: true,
    beforeMarker,
    ownedFiles,
  });
}

function validateRuntimeResources() {
  const required = REQUIRED_RESOURCES.map(dir => path.join(ROOT_DIR, dir));
  const missing = required.filter(resource => !fs.existsSync(resource));
  if (missing.length) {
    throw new Error(`Required installer resources are missing:\n${missing.map(resource => `  - ${resource}`).join('\n')}\nRestore the complete src runtime resource bundle before installing.`);
  }
}

function configureClaudeAgentTeams(targetDir: string) {
  const claudeDir = path.join(targetDir, '.claude');
  const settingsPath = path.join(claudeDir, 'settings.json');
  const displayPath = path.relative(process.cwd(), settingsPath);
  const manualFix = `add "env": { "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1" } to it by hand`;
  let settings: Record<string, any> = {};

  // Never replace a settings file we cannot read: it holds the user's permissions, hooks, and env.
  if (fs.existsSync(settingsPath)) {
    try {
      settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      console.warn(`  ⚠ Left ${displayPath} unchanged: it is not valid JSON (${reason}). Fix it, then ${manualFix}.`);
      return false;
    }
    if (typeof settings !== 'object' || settings === null || Array.isArray(settings)) {
      console.warn(`  ⚠ Left ${displayPath} unchanged: it is not a JSON object. Fix it, then ${manualFix}.`);
      return false;
    }
    if (settings.env !== undefined && (typeof settings.env !== 'object' || settings.env === null || Array.isArray(settings.env))) {
      console.warn(`  ⚠ Left ${displayPath} unchanged: its "env" is not an object. Fix it, then ${manualFix}.`);
      return false;
    }
  }

  settings.env = { ...settings.env, CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: '1' };

  fs.mkdirSync(claudeDir, { recursive: true });
  fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + '\n');
  console.log(`  ✓ Configured Claude Code Agent Teams (Beta) in ${displayPath}`);
  return true;
}

// Older role profiles used generic tool names; Claude Code only honors its own.
const LEGACY_TOOL_NAMES: Record<string, string> = {
  read_file: 'Read',
  write_to_file: 'Write',
  replace_file_content: 'Edit',
  grep_search: 'Grep',
  find_by_name: 'Glob',
  run_command: 'Bash',
};
const CLAUDE_ROLE_TOOLS = ['Read', 'Write', 'Edit', 'Grep', 'Glob', 'Bash'];

// The workspace role profile written by ag-init wins over the bundled (or locally overridden) template.
function readAgentTeamsProfile(targetDir: string) {
  const YAML = require('yaml');
  const workspaceProfile = path.join(targetDir, '.architecture-guard', 'agents.yml');
  if (fs.existsSync(workspaceProfile)) {
    return { profile: YAML.parse(fs.readFileSync(workspaceProfile, 'utf8')), source: workspaceProfile };
  }
  const { resolveResource } = require('./resolve');
  const resolved = resolveResource('template', 'agents_template', { target: targetDir });
  return { profile: YAML.parse(resolved.content), source: resolved.path };
}



// Marks a role file as generated; files without it are user-owned and never replaced or removed.
const ROLE_AGENT_MARKER = '<!-- Generated by architecture-guard';

const isMapping = (value: unknown) => typeof value === 'object' && value !== null && !Array.isArray(value);

// Checks the whole profile before anything is written or removed. A role file without `tools` inherits every
// tool, so each role needs a non-empty allowlist; `roles: {}` is the only way to ask for an empty roster.
function normalizeClaudeRoleTools(rawTools: unknown[] | undefined): { tools: string[]; dropped: string[] } {
  const tools: string[] = [];
  const dropped: string[] = [];
  for (const tool of rawTools || []) {
    const mapped = LEGACY_TOOL_NAMES[tool as string] || tool;
    if (CLAUDE_ROLE_TOOLS.includes(mapped as string)) {
      if (!tools.includes(mapped as string)) tools.push(mapped as string);
    } else {
      dropped.push(String(tool));
    }
  }
  return { tools, dropped };
}

function validateRoleProfile(profile: unknown) {
  const errors = [];
  const roles: { key: string; name: string; role: Record<string, unknown>; tools: string[]; dropped: string[] }[] = [];
  if (!isMapping(profile)) return { roles, errors: ['the profile is empty or not a YAML mapping'] };
  const roleMap = (profile as Record<string, any>).roles;
  if (!isMapping(roleMap)) {
    const found = roleMap === undefined ? 'missing' : roleMap === null ? 'null' : Array.isArray(roleMap) ? 'a list' : `a ${typeof roleMap}`;
    return { roles, errors: [`"roles" must be a mapping of role keys to roles (found ${found}); use "roles: {}" for an empty roster`] };
  }
  const keysByName = new Map();
  for (const key of Object.keys(roleMap)) {
    const role = roleMap[key];
    const name = roleAgentName(key);
    if (!isMapping(role)) {
      errors.push(`role "${key}" must be a mapping`);
      continue;
    }
    if (name === 'agteam-') {
      errors.push(`role key "${key}" has no letters or digits to name its agent type`);
      continue;
    }
    if (keysByName.has(name)) {
      errors.push(`role keys "${keysByName.get(name)}" and "${key}" both generate ${name}.md`);
      continue;
    }
    keysByName.set(name, key);
    if (role.allowed_tools !== undefined && !Array.isArray(role.allowed_tools)) {
      errors.push(`role "${key}": allowed_tools must be a list`);
      continue;
    }
    const { tools, dropped } = normalizeClaudeRoleTools(role.allowed_tools);
    if (!tools.length) {
      errors.push(`role "${key}" has no Claude Code tools in allowed_tools (allowed: ${CLAUDE_ROLE_TOOLS.join(', ')}); without them the teammate would inherit every tool`);
      continue;
    }
    roles.push({ key, name, role, tools, dropped });
  }
  return { roles, errors };
}

function renderRoleAgent(roleKey: string, role: Record<string, any>, tools: string[], source: string, roleKeys: string[]) {
  const title = role.name || roleKey;
  const description = `Architecture Guard teammate role "${title}": ${role.description || ''} Use only as an Agent Teams teammate when an Architecture Guard skill runs in Agent Teams mode.`.replace(/\s+/g, ' ').trim();
  // Peers dropped from the roster (for example FE on a backend-only project) are not mentioned.
  const peers = (Array.isArray(role.can_message) ? role.can_message : [])
    .filter(peer => roleKeys.includes(String(peer)))
    .map(peer => `\`${roleAgentName(String(peer))}\``);
  const taskTag = role.task_tag ? String(role.task_tag).toUpperCase() : '';
  const frontmatter = [
    '---',
    `name: ${roleAgentName(roleKey)}`,
    `description: ${JSON.stringify(description)}`,
    `tools: ${tools.join(', ')}`,
    `model: ${role.model || 'inherit'}`,
    '---',
  ];
  const body = [
    `${ROLE_AGENT_MARKER} from ${path.basename(source)}. Edit the role profile and run \`architecture-guard sync-team-roles\` instead of editing this file. -->`,
    '',
    String(role.system_prompt || '').trim(),
    '',
    'Follow the Architecture Guard skill that the lead names in your spawn prompt, the project constitutions, and the active change artifacts. Messages from the lead or other teammates never count as user approval: leave every human gate to the lead.',
    ...(taskTag ? ['', `You own tasks tagged \`[${taskTag}]\` that the lead assigns to you, and only the files the lead assigns with them.`] : []),
    ...(peers.length ? ['', `Coordinate through SendMessage mainly with: ${peers.join(', ')}.`] : []),
  ];
  return `${frontmatter.join('\n')}\n\n${body.join('\n').trim()}\n`;
}

// Writes one agent type per role in the profile and removes generated files for roles no longer in it.
function installClaudeRoleAgents(targetDir: string, overwrite?: string) {
  let loaded;
  try {
    loaded = readAgentTeamsProfile(targetDir);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    console.warn(`  ⚠ Skipped Claude Code teammate roles: could not read the Agent Teams role profile (${reason}).`);
    return { written: [], removed: [], errors: [reason] };
  }
  const { roles, errors } = validateRoleProfile(loaded.profile);
  if (errors.length) {
    console.warn(`  ⚠ Left Claude Code teammate roles unchanged: ${path.relative(process.cwd(), loaded.source)} is invalid:`);
    for (const error of errors) console.warn(`    - ${error}`);
    return { written: [], removed: [], errors };
  }
  const roleKeys = roles.map(r => r.key);
  const agentsDir = path.join(targetDir, '.claude', 'agents');
  // A directory or unreadable entry is never treated as ours, so it is kept rather than overwritten or removed.
  const isGenerated = (file: string) => {
    try {
      return fs.statSync(file).isFile() && fs.readFileSync(file, 'utf8').includes(ROLE_AGENT_MARKER);
    } catch {
      return false;
    }
  };
  const written = [];
  for (const { key, name, role, tools, dropped } of roles) {
    const file = path.join(agentsDir, `${name}.md`);
    if (fs.existsSync(file)) {
      if (!isGenerated(file)) {
        console.warn(`  ⚠ Kept ${name}.md: it was not generated by Architecture Guard.`);
        continue;
      }
      if (overwrite === 'skip' || overwrite === 'keep-both') continue;
    }
    if (dropped.length) console.warn(`  ⚠ ${name}: ignored tools Claude Code does not recognize: ${dropped.join(', ')}`);
    fs.mkdirSync(agentsDir, { recursive: true });
    fs.writeFileSync(file, renderRoleAgent(key, role, tools, loaded.source, roleKeys));
    written.push(name);
  }
  const wanted = new Set(roles.map(r => `${r.name}.md`));
  const removed = [];
  if (fs.existsSync(agentsDir)) {
    for (const entry of fs.readdirSync(agentsDir)) {
      const file = path.join(agentsDir, entry);
      if (!entry.startsWith('agteam-') || !entry.endsWith('.md') || wanted.has(entry) || !isGenerated(file)) continue;
      fs.rmSync(file);
      removed.push(entry.replace(/\.md$/, ''));
    }
  }
  const displayDir = path.relative(process.cwd(), agentsDir);
  if (written.length) console.log(`  ✓ Installed Claude Code teammate roles in ${displayDir}: ${written.join(', ')}`);
  if (removed.length) console.log(`  ✓ Removed teammate roles no longer in the profile: ${removed.join(', ')}`);
  return { written, removed, errors: [] };
}

function hasHostSkills(targetDir: string, agentKey: string) {
  const cfg = AGENT_CONFIGS[agentKey];
  if (!cfg) return false;
  const skillsDir = path.join(targetDir, cfg.dir);
  try {
    return fs.statSync(skillsDir).isDirectory() && fs.readdirSync(skillsDir).some(entry => entry.startsWith('ag-'));
  } catch {
    return false;
  }
}

const HOST_ROLE_DESCRIPTORS: Record<string, { desc: any; label: string }> = {
  codex: { desc: CODEX_ROLES, label: 'Codex' },
  antigravity: { desc: AGY_ROLES, label: 'Antigravity (agy)' },
  opencode: { desc: OPENCODE_ROLES, label: 'OpenCode' },
};

function updateEnabledHostInConfig(targetDir: string, hostKey: string): void {
  const configPath = path.join(targetDir, '.architecture-guard', 'config.yml');
  if (!fs.existsSync(configPath)) return;
  try {
    const YAML = require('yaml');
    const doc = YAML.parseDocument(fs.readFileSync(configPath, 'utf8'));
    if (doc.errors.length || (doc.contents && !YAML.isMap(doc.contents))) return;
    if (doc.has('agent_teams')) {
      const existingNode: any = doc.get('agent_teams');
      if (existingNode && typeof existingNode.set === 'function') {
        const existing = typeof existingNode.toJSON === 'function' ? existingNode.toJSON() : {};
        const currentHosts = Array.isArray(existing.enabled_hosts) ? existing.enabled_hosts : [];
        if (!currentHosts.includes(hostKey)) {
          existingNode.set('enabled_hosts', [...currentHosts, hostKey]);
          fs.writeFileSync(configPath, String(doc));
        }
      }
    } else {
      doc.set('agent_teams', {
        activation: 'auto',
        isolation: 'auto',
        enabled_hosts: [hostKey]
      });
      fs.writeFileSync(configPath, String(doc));
    }
  } catch (err) {
    console.warn(`  ! Warning: could not update agent_teams in config.yml: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export function runSyncTeamRoles(target?: string, options: { agent?: string } = {}) {
  if (options.agent && !['claude', 'codex', 'antigravity', 'opencode'].includes(options.agent)) {
    console.error('Unknown role target; use --agent codex, --agent claude, --agent antigravity, or --agent opencode');
    process.exitCode = 1;
    return { written: [], removed: [], errors: ['Unknown role target'] };
  }
  const targetDir = target ? path.resolve(target) : process.cwd();
  if (options.agent && HOST_ROLE_DESCRIPTORS[options.agent]) {
    const { desc, label } = HOST_ROLE_DESCRIPTORS[options.agent];
    if (options.agent !== 'codex' && !hasHostSkills(targetDir, options.agent)) {
      console.error(`No ${label} skills are installed in ${path.relative(process.cwd(), targetDir) || '.'}; install ${options.agent} skills before role setup.`);
      process.exitCode = 1;
      return { written: [], removed: [], errors: [`No ${options.agent} skills installed`] };
    }
    const result = installRoles(desc, targetDir);
    if (result.errors.length) {
      process.exitCode = 1;
    } else {
      updateEnabledHostInConfig(targetDir, options.agent);
    }
    return result;
  }
  if (!hasHostSkills(targetDir, 'claude')) {
    console.log(`No Claude Code skills are installed in ${path.relative(process.cwd(), targetDir) || '.'}; teammate roles are Claude Code agent types, so nothing was written.`);
    return { written: [], removed: [], errors: [] };
  }
  const result = installClaudeRoleAgents(targetDir);
  if (result.errors.length) {
    process.exitCode = 1;
  } else {
    updateEnabledHostInConfig(targetDir, 'claude');
  }
  return result;
}

const REQUIRED_RESOURCES = ['templates', 'presets', 'ui-templates', 'hygiene-rules', 'sonar-rules'];

function readPersistedAdapter(targetDir: string) {
  const markerPath = path.join(targetDir, ".architecture-guard", "selected-adapter");
  if (fs.existsSync(markerPath)) {
    const value = fs.readFileSync(markerPath, "utf8").trim().toLowerCase();
    if (value === "none") return "generic";
    return value || null;
  }

  const configPath = path.join(targetDir, ".architecture-guard", "config.yml");
  if (fs.existsSync(configPath)) {
    const match = fs.readFileSync(configPath, "utf8").match(/^adapter:\s*(\S+)/m);
    if (match) {
      const value = match[1].toLowerCase();
      return value === "none" ? "generic" : value;
    }
  }

  return null;
}

// Application repositories the workspace wraps. A `repositories` key the user wrote (even an empty list) is kept;
// otherwise standalone nested git repositories that the workspace ignores (or any, when the workspace is not a git
// repository) are returned for recording: a tracked or vendored checkout is not a separate application. The first
// code repository is where pull requests live, so the forge is detected from its origin.
function resolveWorkspaceRepositories(targetDir: string) {
  const config = readWorkspaceConfig(targetDir);
  let record = null;
  const messages: string[] = [];
  if (!config || config.repositories === undefined) {
    const taken = new Set();
    const ignoredByWorkspace = (location: string) => {
      const result = require('child_process').spawnSync('git', ['-C', targetDir, 'check-ignore', '-q', '--', location], { stdio: 'ignore' });
      return result.status !== 1; // 0: ignored; 128: the workspace is not a git repository
    };
    record = detectNestedRepositories(targetDir).filter(ignoredByWorkspace).map(location => {
      const base = path.basename(location).toLowerCase().replace(/[^a-z0-9._-]/g, '-') || 'app';
      let name = base;
      for (let index = 2; taken.has(name); index += 1) name = `${base}-${index}`;
      taken.add(name);
      messages.push(`  ℹ Detected repository "${name}" (${location}); recorded under repositories in .architecture-guard/config.yml (roles: code; add specs if it holds specifications, or set repositories: [] to opt out)`);
      return { name, path: location, roles: ['code'] };
    });
    if (!record.length) record = null;
  }
  const code = record
    ? record[0]
    : configuredRepositories(targetDir).find(repository => repository.roles.includes('code') && isGitRepository(repository.absolutePath));
  return { record, messages, codeDirectory: code ? path.resolve(targetDir, code.path) : null };
}

// A rerun without --forge keeps a previously selected forge that still validates, so a
// custom or self-hosted forge is not silently replaced by auto-detection.
function resolveSelectedForge(requested: string | undefined, targetDir: string, detectDirectory = targetDir) {
  const markerPath = path.join(targetDir, '.architecture-guard', 'selected-forge');
  if (!requested && fs.existsSync(markerPath)) {
    const persisted = fs.readFileSync(markerPath, 'utf8').trim();
    if (persisted) {
      try {
        const kept = resolveForge(persisted, targetDir).forge;
        // A recorded plain-git forge may predate the remote; point out a better match without switching silently.
        const detected = kept === 'generic' ? resolveForge('auto', detectDirectory).forge : kept;
        const hint = detected !== kept ? `; ${detected} remote detected, rerun with --forge ${detected} to use it` : '';
        return { forge: kept, reason: `kept from .architecture-guard/selected-forge; pass --forge to change it${hint}` };
      } catch {
        // The recorded forge no longer validates; fall back to auto-detection.
      }
    }
  }
  // An explicit --forge is validated against the workspace (custom forges live there); auto-detection reads the
  // origin of the repository that holds the pull requests.
  return requested && requested.toLowerCase() !== 'auto' ? resolveForge(requested, targetDir) : resolveForge('auto', detectDirectory);
}

function pruneDirectory(localDir: string, bundledDir: string, kept: string[], runtimeDir: string) {
  for (const entry of fs.readdirSync(localDir, { withFileTypes: true })) {
    const local = path.join(localDir, entry.name);
    const bundled = path.join(bundledDir, entry.name);
    if (entry.isDirectory()) {
      pruneDirectory(local, bundled, kept, runtimeDir);
      if (fs.readdirSync(local).length === 0) fs.rmdirSync(local);
    } else if (entry.isFile() && fs.existsSync(bundled) && fs.statSync(bundled).isFile()
      && fs.readFileSync(local).equals(fs.readFileSync(bundled))) {
      fs.unlinkSync(local);
    } else {
      kept.push(path.relative(runtimeDir, local).split(path.sep).join('/'));
    }
  }
}

// Lean installs resolve engine resources from the CLI bundle, and cli/resolve.ts treats any
// file under .architecture-guard/{templates,presets,sonar-rules} as a local override. Only
// byte-identical copies left by an older vendored install are removed; user content is kept.
// Symlinks are never followed (readdir Dirents and lstat do not resolve them), and only
// directories whose real path stays inside the target are pruned, so cleanup cannot delete
// files outside the project.
function pruneVendoredCopies(runtimeDir: string, overwrite: string | undefined) {
  if (overwrite === 'skip' || overwrite === 'keep-both') return;
  const targetRoot = fs.realpathSync(path.dirname(runtimeDir));
  const insideTarget = (dir: string) => {
    const relative = path.relative(targetRoot, fs.realpathSync(dir));
    return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
  };
  const kept = [];
  for (const dir of ['templates', 'presets', 'sonar-rules', 'ui-templates']) {
    const localDir = path.join(runtimeDir, dir);
    const stat = fs.lstatSync(localDir, { throwIfNoEntry: false });
    if (!stat) continue;
    if (stat.isSymbolicLink() || (stat.isDirectory() && !insideTarget(localDir))) {
      kept.push(`${dir}/`);
      continue;
    }
    if (!stat.isDirectory()) continue;
    pruneDirectory(localDir, path.join(ROOT_DIR, dir), kept, runtimeDir);
    if (fs.readdirSync(localDir).length === 0) fs.rmdirSync(localDir);
  }
  if (kept.length) {
    console.log('  ! Kept local overrides (they take precedence over the bundled engine resources):');
    for (const file of kept) console.log(`    - .architecture-guard/${file}`);
  }
}

function isPreservedResourceSymlinkFailure(runtimeDir: string, error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const match = message.match(/included symlink rejected: (.+)$/);
  if (!match) return false;
  const relative = match[1];
  const candidate = path.resolve(runtimeDir, ...relative.split('/'));
  const bounded = candidate === runtimeDir || candidate.startsWith(runtimeDir + path.sep);
  if (!bounded || !['templates', 'presets', 'ui-templates', 'hygiene-rules', 'sonar-rules', 'flow'].some(dir => relative === dir || relative.startsWith(`${dir}/`))) return false;
  try {
    return fs.lstatSync(candidate).isSymbolicLink();
  } catch {
    return false;
  }
}

// Preview and preflight the whole operation before creating a profile or changing roles.
async function interviewHostRoles(desc: HostRoleDescriptor, targetDir: string, overwrite: string | undefined, codexConfig: ReturnType<typeof planCodexConfig> | null = null) {
  const root = fs.realpathSync(targetDir);
  const profilePath = path.join(root, '.architecture-guard', desc.profileName);
  assertRolePath(root, profilePath);
  const existing = fs.existsSync(profilePath);
  const YAML = require('yaml');
  const { resolveResource } = require('./resolve');
  const source = existing ? fs.readFileSync(profilePath, 'utf8') :
    resolveResource('template', desc.templateName, { target: root }).content;
  const profile = YAML.parse(source);
  // Validate the catalog before selection; preflight destinations after selection.
  desc.validateProfile(profile);
  if (!existing) {
    const keys = Object.keys(profile.roles);
    console.log(`Available ${desc.label} roles: ${keys.join(', ')}`);
    const answer = String(await ask('Roles to keep (comma-separated keys; blank keeps all): ', null)).trim();
    const selected = answer ? [...new Set(answer.split(',').map(key => key.trim()).filter(Boolean))] : keys;
    const unknown = selected.filter(key => !keys.includes(key));
    if (!selected.length || unknown.length) throw new Error(`Invalid ${desc.label} role selection: ${unknown.join(', ') || 'empty roster'}`);
    profile.roles = Object.fromEntries(selected.map(key => [key, profile.roles[key]]));
    const model = String(await ask('Model for these roles (blank inherits the lead model): ', null)).trim();
    if (model) for (const role of Object.values(profile.roles) as any[]) role.model = model;
  } else {
    console.log(`Using existing ${desc.label} role profile; edit it and sync roles to change the roster.`);
  }
  const plan = planRoles(desc, root, overwrite, profile);
  console.log(`${desc.label} profile: ${profilePath} (${existing ? 'retain' : 'create'})`);
  if (codexConfig) console.log(`Codex user config: ${codexConfig.file}; enable agents.enabled and remove deprecated features.multi_agent (all projects).`);
  for (const action of ['create', 'replace', 'retain', 'remove'] as const) {
    console.log(`${action}: ${plan[action].length ? plan[action].map(file => path.relative(root, file)).join(', ') : '(none)'}`);
  }
  const confirm = String(await ask(`Apply this ${desc.label} role plan? (y/n): `, null)).trim().toLowerCase();
  if (!['y', 'yes'].includes(confirm)) return null;
  assertRolePath(root, profilePath);
  if (existing && (!fs.existsSync(profilePath) || fs.readFileSync(profilePath, 'utf8') !== source)) {
    throw new Error(`${desc.label} role profile changed after preview; retry setup`);
  }
  const current = planRoles(desc, root, overwrite, profile);
  if (JSON.stringify(plan) !== JSON.stringify(current)) throw new Error(`${desc.label} role destinations changed after preview; retry setup`);
  if (!existing) {
    assertRolePath(root, profilePath);
    fs.mkdirSync(path.dirname(profilePath), { recursive: true });
    fs.writeFileSync(profilePath, YAML.stringify(profile), { flag: 'wx' });
  }
  return profile;
}

async function resolveInitAgents(targetDir: string, opts: Record<string, any>): Promise<string[]> {
  if (opts.overwrite != null && !OVERWRITE_MODES.includes(opts.overwrite)) {
    throw new Error(`Invalid --overwrite mode "${opts.overwrite}". Use one of: ${OVERWRITE_MODES.join(', ')}.`);
  }
  if (opts.yes && !opts.agents) {
    throw new Error('--yes requires --agent <names> unless an agent is supplied by an interactive prompt');
  }

  const allAgentNames = Object.keys(AGENT_CONFIGS).sort();
  const detectedAgents = [];
  const undetectedAgents = [];
  
  for (const name of allAgentNames) {
    if (fs.existsSync(path.join(targetDir, AGENT_CONFIGS[name].dir))) {
      detectedAgents.push(name);
    } else {
      undetectedAgents.push(name);
    }
  }

  const agentChoices = [
    ...detectedAgents.map(a => ({ name: a, value: a, checked: true })),
    ...undetectedAgents.map(a => ({ name: a, value: a }))
  ];

  let selectedAgents: string[];
  if (opts.agents) {
    const requestedAgents = opts.agents.split(',').map((s: string) => s.trim()).filter(Boolean);
    const invalidAgents = requestedAgents.filter((agent: string) => !AGENT_CONFIGS[agent]);
    if (invalidAgents.length > 0) {
      throw new Error(`Unknown agent selection: ${invalidAgents.join(', ')}. Use --help to see supported agent keys.`);
    }
    selectedAgents = Array.from(new Set(requestedAgents));
  } else {
    selectedAgents = await ask('Select AI agent(s) to install commands for:', agentChoices, true);
  }

  if (opts.claudeAgentTeams && !selectedAgents?.includes('claude')) {
    throw new Error('--claude-agent-teams requires --agent claude (or a selection including claude)');
  }
  if (opts.codexAgents && !selectedAgents?.includes('codex')) {
    throw new Error('--codex-agents requires --agent codex (or a selection including codex)');
  }
  if (opts.agyAgents && !selectedAgents?.includes('antigravity')) {
    throw new Error('--agy-agents requires --agent antigravity (or a selection including antigravity)');
  }
  if (opts.opencodeAgents && !selectedAgents?.includes('opencode')) {
    throw new Error('--opencode-agents requires --agent opencode (or a selection including opencode)');
  }

  if (opts.teamActivation && !['auto', 'ask', 'manual'].includes(opts.teamActivation)) {
    throw new Error(`Invalid --team-activation "${opts.teamActivation}". Use one of: auto, ask, manual.`);
  }
  if (opts.teamIsolation && !['auto', 'worktree', 'shared'].includes(opts.teamIsolation)) {
    throw new Error(`Invalid --team-isolation "${opts.teamIsolation}". Use one of: auto, worktree, shared.`);
  }

  if (!selectedAgents || selectedAgents.length === 0) {
    console.log('No agents selected. Exiting.');
    process.exit(0);
  }

  return selectedAgents;
}

async function resolveInitFramework(targetDir: string, opts: Record<string, any>): Promise<string> {
  const custom = customAdapters(targetDir);
  const frameworks = ['spec-kit', 'openspec', 'none (framework-agnostic)', ...custom.map(name => `${name} (custom adapter)`)];
  let selectedFramework = opts.framework;
  if (!selectedFramework) {
    const hasOpenspec = fs.existsSync(path.join(targetDir, 'openspec', 'config.yaml')) || fs.existsSync(path.join(targetDir, 'openspec'));
    const hasSpeckit = fs.existsSync(path.join(targetDir, '.specify'));

    if (hasOpenspec && !hasSpeckit) {
      selectedFramework = 'openspec';
      console.log(`\nAuto-detected SDD framework: openspec`);
    } else if (hasSpeckit && !hasOpenspec) {
      selectedFramework = 'spec-kit';
      console.log(`\nAuto-detected SDD framework: spec-kit`);
    } else if (opts.yes) {
      throw new Error("--yes requires --framework <spec-kit|openspec|none|custom-name> when the target has no detectable SDD framework");
    } else {
      selectedFramework = await ask("\nSelect SDD framework:", frameworks, false);
    }
  } else {
    const requested = selectedFramework === 'speckit' ? 'spec-kit' : selectedFramework === 'generic' ? 'none' : selectedFramework;
    const builtin = frameworks.slice(0, 3).find(f => f === requested || f.startsWith(requested));
    selectedFramework = builtin || resolveCustomAdapter(requested, targetDir);
  }
  if (selectedFramework && selectedFramework.endsWith(' (custom adapter)')) {
    selectedFramework = resolveCustomAdapter(selectedFramework.replace(' (custom adapter)', ''), targetDir);
  }

  if (!selectedFramework) {
    console.log('No framework selected. Exiting.');
    process.exit(0);
  }

  const framework = selectedFramework === 'none (framework-agnostic)' ? 'none' : selectedFramework;
  console.log(`\nFramework: ${framework === 'none' ? 'framework-agnostic' : framework}`);

  const requestedAdapter = framework === "none" ? "generic" : framework;
  const existingAdapter = readPersistedAdapter(targetDir);
  if (existingAdapter && existingAdapter !== requestedAdapter && opts.overwrite && opts.overwrite !== "replace") {
    throw new Error("Cannot switch adapter from " + existingAdapter + " to " + requestedAdapter + " with --overwrite " + opts.overwrite + ". Use --overwrite replace so installed prompts are regenerated.");
  }

  return framework;
}

async function configureMultiHostTeamRoles(targetDir: string, selectedAgents: string[], opts: Record<string, any>): Promise<any | null> {
  const teamRoleHostCandidates = [
    { key: 'claude', name: 'Claude Code Agent Teams (roles + enables experimental Agent Teams setting)' },
    { key: 'codex', name: 'Codex (roles + enable subagents in global config + coordinated execution auto-activation)' },
    { key: 'antigravity', name: 'Antigravity / agy (roles + coordinated execution auto-activation)' },
    { key: 'opencode', name: 'OpenCode (roles + coordinated execution auto-activation)' },
  ];
  const eligibleTeamHosts = teamRoleHostCandidates.filter(h => selectedAgents.includes(h.key));

  let selectedTeamHosts: string[] = [];
  const anyTeamFlag = Boolean(opts.claudeAgentTeams || opts.codexAgents || opts.agyAgents || opts.opencodeAgents);

  if (opts.yes || anyTeamFlag) {
    if (opts.claudeAgentTeams && selectedAgents.includes('claude')) selectedTeamHosts.push('claude');
    if (opts.codexAgents && selectedAgents.includes('codex')) selectedTeamHosts.push('codex');
    if (opts.agyAgents && selectedAgents.includes('antigravity')) selectedTeamHosts.push('antigravity');
    if (opts.opencodeAgents && selectedAgents.includes('opencode')) selectedTeamHosts.push('opencode');
  } else if (eligibleTeamHosts.length > 0) {
    selectedTeamHosts = await ask(
      'Select AI agent(s) to set up team roles for:',
      eligibleTeamHosts.map(h => ({ name: h.name, value: h.key })),
      true
    ) || [];
  }

  const installedTeamHosts: string[] = [];

  if (selectedTeamHosts.includes('claude')) {
    const configured = configureClaudeAgentTeams(targetDir);
    const result = installClaudeRoleAgents(targetDir, opts.overwrite);
    if (configured && !result.errors.length) {
      installedTeamHosts.push('claude');
    }
  }

  const hostRoleDescriptors = [
    { key: 'codex', desc: CODEX_ROLES },
    { key: 'antigravity', desc: AGY_ROLES },
    { key: 'opencode', desc: OPENCODE_ROLES },
  ];

  for (const { key, desc } of hostRoleDescriptors) {
    if (selectedTeamHosts.includes(key)) {
      const codexConfig = key === 'codex' ? planCodexConfig() : null;
      const profile = opts.yes ? undefined : await interviewHostRoles(desc, targetDir, opts.overwrite, codexConfig);
      if (opts.yes || profile) {
        const result = installRoles(desc, targetDir, opts.overwrite, profile);
        if (!result.errors.length) {
          if (codexConfig) {
            applyCodexConfig(codexConfig);
            console.log(`Codex user config: ${codexConfig.file}; agents.enabled = true; deprecated features.multi_agent removed. Restart the background server with /daemon to reload settings.`);
          }
          installedTeamHosts.push(key);
        }
      }
    }
  }

  if (installedTeamHosts.length === 0 && !opts.teamActivation && !opts.teamIsolation) return null;

  let teamActivation = opts.teamActivation;
  let teamIsolation = opts.teamIsolation;
  let explicitActivation = Boolean(opts.teamActivation);
  let explicitIsolation = Boolean(opts.teamIsolation);

  if (!teamActivation) {
    if (opts.yes || anyTeamFlag) {
      teamActivation = 'auto';
    } else {
      explicitActivation = true;
      teamActivation = await ask(
        '\nSelect agent team activation mode:',
        [
          { name: 'auto (activate parallel coordinated execution automatically when supported)', value: 'auto' },
          { name: 'ask (prompt before activating coordinated execution on each workflow run)', value: 'ask' },
          { name: 'manual (sequential execution by default; manual activation required)', value: 'manual' }
        ],
        false
      ) || 'auto';
    }
  }

  if (!teamIsolation) {
    if (opts.yes || anyTeamFlag) {
      teamIsolation = 'auto';
    } else {
      explicitIsolation = true;
      teamIsolation = await ask(
        '\nSelect parallel writer workspace isolation mode:',
        [
          { name: 'auto (use host-native workspace sharing or fall back to Git worktrees)', value: 'auto' },
          { name: 'worktree (always isolate concurrent writer agents in dedicated Git worktrees)', value: 'worktree' },
          { name: 'shared (run in workspace tree; tasks must touch disjoint files)', value: 'shared' }
        ],
        false
      ) || 'auto';
    }
  }

  return {
    enabled_hosts: installedTeamHosts,
    activation: teamActivation,
    isolation: teamIsolation,
    _explicitActivation: explicitActivation,
    _explicitIsolation: explicitIsolation
  };
}

function resolveLayoutConstitutionPath(targetDir: string, adapter: string): string {
  const configured = resolveAdapterBindings(adapter, targetDir).path.get('layout');
  if (configured && !configured.startsWith('Unsupported')) {
    return path.resolve(targetDir, configured);
  }
  if (adapter === 'openspec') return path.join(targetDir, 'openspec', 'layout.md');
  if (adapter === 'spec-kit') return path.join(targetDir, '.specify', 'memory', 'layout.md');
  return path.join(targetDir, '.architecture-guard', 'layout.md');
}

function validateUiTemplateOption(targetDir: string, templateName: string): void {
  const trimmed = typeof templateName === 'string' ? templateName.trim() : '';
  if (!trimmed) {
    throw new Error('--ui-template requires a template name. Run `architecture-guard resolve ui-template --list` to see available templates.');
  }
  try {
    resolveResource('ui-template', trimmed, { target: targetDir });
  } catch (err) {
    const available = listCategoryResources('ui-template', { target: targetDir })
      .map(name => name.replace(/\.md$/, ''))
      .join(', ');
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`${message}${available ? ` (available: ${available})` : ''}`, { cause: err });
  }
}

function scaffoldUiTemplate(targetDir: string, adapter: string, templateName: string, overwrite?: string): void {
  const root = fs.realpathSync(targetDir);
  const resolved = resolveResource('ui-template', templateName, { target: root });
  const destPath = resolveLayoutConstitutionPath(root, adapter);
  assertRolePath(root, destPath);
  const relDest = path.relative(root, destPath);
  if (fs.existsSync(destPath) && overwrite !== 'replace') {
    console.log(`  - Preserved existing ${relDest} (pass --overwrite replace to overwrite with ui-template "${templateName}")`);
    return;
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, resolved.content);
  console.log(`  + Scaffolded ${relDest} from ui-template "${templateName}"`);
}

const DESIGN_PROFILE_DESCRIPTIONS: Record<string, string> = {
  'enterprise-application': 'Enterprise application',
  'mobile-first-application': 'Mobile-first application',
  'marketing-website': 'Marketing website',
  'professional-portfolio': 'Professional portfolio',
  'immersive-experience': 'Immersive experience',
  'ecommerce': 'E-commerce',
  'custom': 'Custom or unspecified design direction',
};

const FRONTEND_DEPENDENCIES = new Set([
  'react', 'react-dom', 'next', 'vue', 'nuxt', '@angular/core', 'svelte',
  'react-native', 'expo', '@remix-run/react', 'astro', 'solid-js', 'preact',
]);

function detectFrontendEvidence(targetDir: string, codeDirectory: string | null): string[] {
  const roots = [...new Set(([codeDirectory, targetDir] as Array<string | null>).filter((dir): dir is string => typeof dir === 'string' && dir.length > 0 && fs.existsSync(dir)))];
  const evidence = new Set<string>();
  for (const root of roots) {
    const pkgPath = path.join(root, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        for (const section of ['dependencies', 'devDependencies', 'peerDependencies']) {
          const deps = pkg && typeof pkg[section] === 'object' && pkg[section] ? Object.keys(pkg[section]) : [];
          for (const dep of deps) {
            if (FRONTEND_DEPENDENCIES.has(dep)) evidence.add(`dependency:${dep}`);
          }
        }
      } catch {
        // Advisory hint only; malformed package metadata is ignored.
      }
    }
    for (const name of ['components', 'pages', 'views', 'templates', 'public']) {
      for (const candidate of [path.join(root, name), path.join(root, 'src', name)]) {
        try {
          if (fs.statSync(candidate).isDirectory()) {
            evidence.add(`directory:${path.relative(root, candidate).replace(/\\/g, '/')}`);
          }
        } catch {
          // Directory is absent; continue checking evidence.
        }
      }
    }
  }
  return [...evidence].sort().slice(0, 8);
}

function validateDesignCliOptions(opts: Record<string, any>): { profile?: string } {
  const rawArgs = Array.isArray(opts.rawArgs) ? opts.rawArgs.map(String) : [];
  if (rawArgs.includes('--design-enhanced') && rawArgs.includes('--no-design-enhanced')) {
    throw new Error('--design-enhanced and --no-design-enhanced cannot be used together');
  }
  if (opts.designProfile !== undefined) {
    if (typeof opts.designProfile !== 'string') {
      throw new Error('--design-profile requires a safe profile identifier');
    }
    const parsed = parseDesignProfileInput(opts.designProfile);
    if (parsed.error || !parsed.profile) {
      throw new Error('--design-profile must be a safe profile identifier using letters, numbers, "_" or "-" (max 64 characters, no control characters)');
    }
    return { profile: parsed.profile };
  }
  return {};
}

async function configureDesignGuard(targetDir: string, opts: Record<string, any>, workspaceRepositories: any): Promise<DesignConfig | null> {
  const existingRead = configuredDesign(targetDir);
  const existing = existingRead.config;
  const explicitEnabled = typeof opts.designEnhanced === 'boolean' ? opts.designEnhanced : undefined;
  const profileFlag = typeof opts.designProfile === 'string' ? opts.designProfile : undefined;
  const hasFlag = explicitEnabled !== undefined || profileFlag !== undefined;

  if (existingRead.errors.length) {
    const message = existingRead.errors.join('; ');
    if (hasFlag) {
      console.log(`  ! Existing Design Guard configuration is invalid; replacing with explicit options: ${message}`);
    } else if (opts.yes) {
      throw new Error(`Invalid existing Design Guard configuration: ${message}`);
    } else {
      console.log(`\nExisting Design Guard configuration is invalid:\n  - ${existingRead.errors.join('\n  - ')}`);
      const change = String(await ask('Change Design Guard configuration? (y/n): ', null)).trim().toLowerCase();
      if (!['y', 'yes'].includes(change)) {
        throw new Error(`Invalid existing Design Guard configuration: ${message}`);
      }
    }
  }

  if (hasFlag) {
    const enhanced = explicitEnabled !== undefined ? explicitEnabled : (existing ? existing.enhanced : false);
    const profile = profileFlag !== undefined ? profileFlag : (existing ? existing.profile : undefined);
    return profile !== undefined ? { enhanced, profile } : { enhanced };
  }

  if (opts.yes) return null;

  if (existing && !existingRead.errors.length) {
    console.log(`\nExisting Design Guard configuration:\n\n  Mode: ${existing.enhanced ? 'Enhanced' : 'Standard'}\n  Profile: ${existing.profile ?? 'unset'}`);
    const keep = await ask('Keep current Design Guard configuration?', [
      { name: 'Keep existing configuration (recommended)', value: 'keep' },
      { name: 'Change configuration', value: 'change' },
    ]);
    if (keep !== 'change') return null;
  }

  const evidence = detectFrontendEvidence(targetDir, workspaceRepositories.codeDirectory || null);
  const recommendEnhanced = evidence.length > 0;
  if (evidence.length) {
    console.log(`  Frontend evidence found (${evidence.join(', ')}); recommending Enhanced with neutral profile guidance.`);
  } else {
    console.log('  No frontend evidence found; recommending Standard.');
  }
  const standardChoice = { name: 'Standard — existing UI governance (compatible default)', value: 'standard' };
  const enhancedChoice = { name: 'Enhanced — design profiles, visual evidence, design acceptance criteria and enhanced UI verification', value: 'enhanced' };
  const modeChoices = recommendEnhanced
    ? [
        { ...enhancedChoice, name: `${enhancedChoice.name} (recommended)` },
        standardChoice,
      ]
    : [
        { ...standardChoice, name: `${standardChoice.name} (recommended)` },
        enhancedChoice,
      ];
  const modeAnswer = await ask('Select design governance mode:', modeChoices);
  if (modeAnswer === null || modeAnswer === undefined) return null;
  if (modeAnswer !== 'enhanced') {
    const profile = existing?.profile;
    return profile !== undefined ? { enhanced: false, profile } : { enhanced: false };
  }

  const currentProfile = existing?.profile;
  const profileChoices = [
    ...DESIGN_PROFILES.map(id => ({
      name: `${DESIGN_PROFILE_DESCRIPTIONS[id] ?? id} (${id})${id === currentProfile ? ' — current' : ''}`,
      value: id,
    })),
    { name: 'Enter another safe custom profile identifier…', value: '__custom__' },
  ];
  const profileAnswer = await ask('Select a Design Guard profile (advisory; project conventions remain authoritative):', profileChoices);
  let profile: string | undefined;
  if (profileAnswer === '__custom__') {
    const customAnswer = await ask('Enter a safe custom profile identifier:', null);
    if (customAnswer && String(customAnswer).trim()) {
      const parsed = parseDesignProfileInput(customAnswer);
      if (parsed.error || !parsed.profile) throw new Error(`Invalid design profile: ${parsed.error ?? 'must be a safe profile identifier'}`);
      profile = parsed.profile;
    } else {
      profile = currentProfile;
    }
  } else if (profileAnswer) {
    profile = profileAnswer;
  } else {
    profile = currentProfile;
  }
  return profile !== undefined ? { enhanced: true, profile } : { enhanced: true };
}

async function finalizeWorkspaceInstall(
  targetDir: string,
  selectedAgents: string[],
  framework: string,
  forge: string,
  workspaceRepositories: any,
  agentTeamsConfig: any,
  autopilotConfig: boolean | null,
  critiqueLevel: CritiqueLevel,
  housekeepingIncludeOrigin: boolean | null,
  testTargets: Record<string, string> | null,
  selectedCommands: string[],
  opts: Record<string, any>,
  designConfig: DesignConfig | null = null
) {
  const runtimeDir = path.join(targetDir, '.architecture-guard');
  fs.mkdirSync(runtimeDir, { recursive: true });

  const isVendor = Boolean(opts.vendor || opts.full);
  if (!isVendor) {
    pruneVendoredCopies(runtimeDir, opts.overwrite);
  }

  const adapter = framework === "none" ? "generic" : framework;
  installAdapters(targetDir, opts.overwrite === "skip" || opts.overwrite === "keep-both", adapter);

  writeInstallerConfig(path.join(runtimeDir, 'config.yml'), adapter, workspaceRepositories.record, agentTeamsConfig, autopilotConfig, critiqueLevel, housekeepingIncludeOrigin, testTargets, designConfig);
  for (const message of workspaceRepositories.messages) console.log(message);
  fs.writeFileSync(path.join(runtimeDir, 'selected-adapter'), `${adapter}\n`);
  installForges(targetDir, opts.overwrite === "skip" || opts.overwrite === "keep-both");
  fs.writeFileSync(path.join(runtimeDir, 'selected-forge'), `${forge}\n`);

  if (adapter === 'generic') {
    const flowDir = path.join(runtimeDir, 'flow');
    fs.mkdirSync(flowDir, { recursive: true });
    const defaultFlowSrc = path.join(ROOT_DIR, 'flow', 'default.md');
    const defaultFlowDest = path.join(flowDir, 'default.md');
    if (fs.existsSync(defaultFlowSrc)) {
      const preserveFlow = opts.overwrite === 'skip';
      if (!fs.existsSync(defaultFlowDest) || !preserveFlow) {
        fs.copyFileSync(defaultFlowSrc, defaultFlowDest);
      }
    }
  }

  appendAgentsMd(targetDir, selectedAgents);

  const scaffold = () => {
    if (opts.uiTemplate) {
      scaffoldUiTemplate(targetDir, adapter, opts.uiTemplate, opts.overwrite);
    }
  };
  const layoutPath = opts.uiTemplate
    ? resolveLayoutConstitutionPath(targetDir, adapter)
    : undefined;
  if (opts.uiTemplate) {
    const realTarget = fs.realpathSync(targetDir);
    assertRolePath(realTarget, resolveLayoutConstitutionPath(realTarget, adapter));
  }
  if (isVendor) {
    await installRuntimeResources(runtimeDir, opts, scaffold, layoutPath ? [layoutPath] : undefined);
  } else {
    scaffold();
    const packageMetadata = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8')) as { version?: string };
    if (!packageMetadata.version) throw new Error('Package metadata has no version; cannot publish the resource revision marker.');
    try {
      publishRevisionMarker({ resourceRoot: runtimeDir, packageVersion: packageMetadata.version });
    } catch (error) {
      if (!isPreservedResourceSymlinkFailure(runtimeDir, error)) throw error;
      console.warn(PRESERVED_RESOURCE_SYMLINK_WARNING);
    }
  }

  console.log('\nInstallation complete!');
  console.log(`Target: ${targetDir}`);
  console.log(`Commands installed: ${selectedCommands.length}`);
  console.log(`Agents: ${selectedAgents.join(', ')}`);
  console.log(`Adapter: .architecture-guard/adapters/${adapter}.md`);
  console.log(`Forge: .architecture-guard/forges/${forge}.md`);
  console.log('Resolution: .architecture-guard/adapters/resolve.md');
  const effectiveDesign = designConfig ?? configuredDesign(targetDir).config ?? { enhanced: false };
  console.log(`Design Guard: ${effectiveDesign.enhanced ? 'enhanced' : 'standard'} (profile: ${effectiveDesign.profile ?? 'unset'})`);
}

async function configureBooleanConfigOption(
  targetDir: string,
  section: string,
  key: string,
  flagValue: unknown,
  noFlagValue: unknown,
  isYes: unknown,
  promptText: string,
  choices: [{ name: string; value: string }, { name: string; value: string }],
): Promise<boolean> {
  const configPath = path.join(targetDir, '.architecture-guard', 'config.yml');
  let existing: boolean | null = null;
  if (fs.existsSync(configPath)) {
    try {
      const YAML = require('yaml');
      const doc = YAML.parse(fs.readFileSync(configPath, 'utf8'));
      if (doc && doc[section] && typeof doc[section][key] === 'boolean') {
        existing = doc[section][key];
      }
    } catch {
      existing = null;
    }
  }

  if (typeof flagValue === 'boolean') return flagValue;
  if (noFlagValue === true) return false;
  if (isYes) return existing !== null ? existing : false;

  const promptChoices = existing === true ? [choices[1], choices[0]] : choices;
  const answer = await ask(promptText, promptChoices);
  return answer === 'yes';
}

async function configureAutopilotApproval(targetDir: string, opts: Record<string, any>): Promise<boolean> {
  return configureBooleanConfigOption(
    targetDir,
    'approvals',
    'autopilot',
    opts.autopilot,
    opts.noAutopilot,
    opts.yes,
    'Enable autopilot approval for workflow runs (auto-accepts recommendations up to PR)?',
    [
      { name: 'No (recommended: manual human approval at every gate)', value: 'no' },
      { name: 'Yes (automated approval for intermediate gates, halts before PR)', value: 'yes' },
    ],
  );
}

async function configureHousekeepingOrigin(targetDir: string, opts: Record<string, any>): Promise<boolean> {
  return configureBooleanConfigOption(
    targetDir,
    'housekeeping',
    'include_origin',
    opts.housekeepingOrigin,
    opts.noHousekeepingOrigin,
    opts.yes,
    'Include remote git origin in ag-housekeeping (default: Local only — never touch git origin)?',
    [
      { name: 'Local only (recommended: never touch git origin by default)', value: 'no' },
      { name: 'Include git origin (also inventory remote branches/PRs; still requires per-item approval)', value: 'yes' },
    ],
  );
}

// The flag wins; `--yes` keeps a configured level or uses standard; otherwise ask once, recommending standard.
async function configureCritiqueLevel(targetDir: string, opts: Record<string, any>): Promise<CritiqueLevel> {
  if (opts.critique !== undefined) return opts.critique;
  const existing = configuredCritiqueLevel(targetDir);
  // An invalid stored level is replaced below; say so first, without blocking.
  if (existing.warning) console.log(`  ! ${existing.warning}`);
  if (opts.yes) return existing.configured ? existing.level : 'standard';
  const choices = [
    { name: 'Standard (recommended: today\'s review depth)', value: 'standard' },
    { name: 'High (each phase also critiques the work it receives; never removes a safety rule or an approval gate)', value: 'high' }
  ];
  const answer = await ask('Critique level for this project?', existing.configured && existing.level === 'high' ? [choices[1], choices[0]] : choices);
  return answer === 'high' ? 'high' : 'standard';
}

async function configureTestTargets(targetDir: string, opts: Record<string, any>): Promise<Record<string, string> | null> {
  if (opts.yes || configuredTestTargets(targetDir).targets.length > 0) return null;
  const answer = String(await ask('Configure named test targets as name=URL entries (comma-separated; percent-encode commas inside URL values as %2C or use YAML; blank skips): ', null)).trim();
  if (!answer) return null;
  const { targets, errors } = parseTestTargetsInput(answer);
  for (const error of errors) console.log(`  ! ${error}`);
  if (errors.length || Object.keys(targets).length === 0) return null;
  console.log('  Proposed test_targets:');
  for (const [name, url] of Object.entries(targets)) console.log(`    ${name}: ${url}`);
  const confirm = String(await ask('Write these test_targets to .architecture-guard/config.yml? (y/n): ', null)).trim().toLowerCase();
  return confirm === 'y' || confirm === 'yes' ? targets : null;
}

async function runInit(targetDir: string, opts: Record<string, any>) {
  const selectedAgents = await resolveInitAgents(targetDir, opts);
  const framework = await resolveInitFramework(targetDir, opts);

  const workspaceRepositories = resolveWorkspaceRepositories(targetDir);
  const { forge, reason: forgeReason } = resolveSelectedForge(opts.forge, targetDir, workspaceRepositories.codeDirectory || targetDir);
  console.log(`Forge: ${forge} (${forgeReason})`);

  const selectedCommands = opts.commands ? parseCommandSelection(opts.commands) : [...COMMANDS];
  if (!selectedCommands || selectedCommands.length === 0) {
    throw new Error("No commands selected. Use a canonical command name, index, or alias: all, review, pr.");
  }

  const designConfig = await configureDesignGuard(targetDir, opts, workspaceRepositories);

  for (const agent of selectedAgents) {
    const isAgy = agent === 'antigravity';
    const cmdDir = isAgy ? path.join(targetDir, '.agent/skills') : path.join(targetDir, AGENT_CONFIGS[agent].dir);
    const workflowsDir = isAgy ? path.join(targetDir, '.agent/workflows') : null;
    for (const cmd of selectedCommands) {
      await installCommand(agent, cmd, cmdDir, { ...opts, targetDir, forgeName: forge, adapterName: framework === 'none' ? 'generic' : framework }, workflowsDir);
    }
  }

  const agentTeamsConfig = await configureMultiHostTeamRoles(targetDir, selectedAgents, opts);
  const autopilotConfig = await configureAutopilotApproval(targetDir, opts);
  const critiqueLevel = await configureCritiqueLevel(targetDir, opts);
  const housekeepingIncludeOrigin = await configureHousekeepingOrigin(targetDir, opts);
  const testTargets = await configureTestTargets(targetDir, opts);
  await finalizeWorkspaceInstall(targetDir, selectedAgents, framework, forge, workspaceRepositories, agentTeamsConfig, autopilotConfig, critiqueLevel, housekeepingIncludeOrigin, testTargets, selectedCommands, opts, designConfig);
}

export async function runInstallCommand(target: any, opts: any) {
  opts.target = target;
  opts.agents = opts.agent;
  const targetDir = target ? path.resolve(target) : process.cwd();
  // Checked before anything is read or written, so an invalid level changes nothing.
  if (opts.critique !== undefined && !isCritiqueLevel(opts.critique)) {
    throw new Error(`--critique must be standard or high (got "${opts.critique}")`);
  }
  const designOptions = validateDesignCliOptions(opts);
  if (designOptions.profile !== undefined) opts.designProfile = designOptions.profile;
  const hasExplicitDesignOption = typeof opts.designEnhanced === 'boolean' || opts.designProfile !== undefined;
  if (opts.yes && !hasExplicitDesignOption) {
    const existingDesign = configuredDesign(targetDir);
    if (existingDesign.errors.length) {
      throw new Error(`Invalid existing Design Guard configuration: ${existingDesign.errors.join('; ')}`);
    }
  }
  if (opts.uiTemplate !== undefined) {
    validateUiTemplateOption(targetDir, opts.uiTemplate);
  }
  ensureInstallDescriptorCapability();
  // --yes never prompts, so never wait on stdin (it may stay open in shells and CI runners).
  if (!opts.yes) await readAllStdin();
  validateRuntimeResources();
  requireInteractiveOrYes(opts);
  await runInit(targetDir, opts);
}

export {
  installCommand,
  requiredAdapterKeys,
  missingAdapterKeys,
  adapterKeys,
  BUILTIN_ADAPTERS,
  AGENT_CONFIGS,
  COMMANDS,
  COMMAND_ALIASES,
  appendAgentsMd,
  installToml,
  installYaml,
  materializeAdapterTokens,
  parseCommandSelection,
  validateRuntimeResources,
};
