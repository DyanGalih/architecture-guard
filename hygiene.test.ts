import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { scanHygiene } from './cli/hygiene';

function temporaryProject() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'architecture-guard-hygiene-'));
}

test('runs selected built-in hygiene checks and applies blocking policy', () => {
  const target = temporaryProject();
  try {
    fs.mkdirSync(path.join(target, '.architecture-guard'), { recursive: true });
    fs.writeFileSync(
      path.join(target, '.architecture-guard', 'config.yml'),
      [
        'repository_hygiene:',
        '  enabled: true',
        '  fail_on:',
        '    - critical',
        '    - debug-artifacts',
      ].join('\n') + '\n'
    );
    fs.writeFileSync(path.join(target, 'debug.ts'), "console.log('leftover debug output');\n");
    fs.writeFileSync(path.join(target, 'scratch.tmp'), 'temporary\n');

    const report = scanHygiene({
      target,
      rules: 'debug-artifacts,temporary-files',
    });

    assert.equal(report.status, 'failed');
    assert.equal(report.counts.loadedRules, 2);
    assert.equal(report.counts.executedRules, 2);
    assert.ok(report.findings.some(finding => finding.rule === 'debug-artifacts'));
    assert.ok(report.findings.some(finding => finding.rule === 'temporary-files'));
    assert.ok(report.findings.some(finding => finding.blocking && finding.severity === 'CRITICAL'));
    const debugRule = report.rules.find(rule => rule.identifier === 'debug-artifacts');
    assert.ok(debugRule, 'debug-artifacts rule must be present');
    assert.equal(debugRule.severity, 'CRITICAL');
    assert.equal(debugRule.blocking, true);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('debug artifacts are a non-blocking warning unless the project fails on them', () => {
  const target = temporaryProject();
  try {
    fs.writeFileSync(path.join(target, 'debug.ts'), "console.log('entry boundary output');\n");
    const report = scanHygiene({ target, rules: 'debug-artifacts' });
    const rule = report.rules.find(entry => entry.identifier === 'debug-artifacts');
    assert.ok(rule, 'debug-artifacts rule must be present');
    assert.equal(rule.severity, 'WARNING');
    assert.equal(rule.blocking, false);
    assert.equal(report.counts.blocking, 0);
    assert.ok(report.findings.some(finding => finding.rule === 'debug-artifacts' && finding.severity === 'WARNING'));
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('applies configured path exclusions before running built-in checks', () => {
  const target = temporaryProject();
  try {
    fs.mkdirSync(path.join(target, '.architecture-guard'), { recursive: true });
    fs.mkdirSync(path.join(target, 'scratch'), { recursive: true });
    fs.writeFileSync(
      path.join(target, '.architecture-guard', 'config.yml'),
      [
        'repository_hygiene:',
        '  ignore:',
        '    paths:',
        '      - scratch/**',
      ].join('\n') + '\n'
    );
    fs.writeFileSync(path.join(target, 'scratch', 'debug.ts'), "console.log('ignored');\n");

    const report = scanHygiene({
      target,
      rules: 'debug-artifacts',
    });

    assert.equal(report.status, 'passed');
    assert.equal(report.counts.findings, 0);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('reports custom Markdown rules as manual degraded coverage', () => {
  const target = temporaryProject();
  try {
    const rulesDir = path.join(target, '.architecture-guard', 'hygiene-rules');
    fs.mkdirSync(rulesDir, { recursive: true });
    fs.writeFileSync(
      path.join(rulesDir, 'project-rule.md'),
      [
        '# Rule: Project Rule',
        '',
        '**Identifier**: project-rule',
        '**Default Severity**: Warning',
        '**Recommendation**: Review the project-specific finding.',
        '',
        '## Detection Logic',
        '',
        'A human reviewer evaluates this rule.',
      ].join('\n') + '\n'
    );

    const report = scanHygiene({
      target,
      rules: 'project-rule',
    });

    assert.equal(report.status, 'degraded');
    assert.deepEqual(report.manualRules, ['project-rule']);
    assert.equal(report.counts.executedRules, 0);
    assert.equal(report.rules[0].source, 'local');
    assert.equal(report.rules[0].execution, 'manual');
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});


test('uses repository_hygiene policy embedded in a constitution when no standalone config exists', () => {
  const target = temporaryProject();
  try {
    const constitutionDir = path.join(target, '.specify', 'memory');
    fs.mkdirSync(constitutionDir, { recursive: true });
    fs.writeFileSync(
      path.join(constitutionDir, 'architecture_constitution.md'),
      [
        '# Architecture Constitution',
        '',
        'repository_hygiene:',
        '  fail_on:',
        '    - debug-artifacts',
      ].join('\n') + '\n'
    );
    fs.writeFileSync(path.join(target, 'debug.ts'), "console.log('constitution policy');\n");

    const report = scanHygiene({ target, rules: 'debug-artifacts' });

    assert.equal(report.status, 'failed');
    assert.equal(report.counts.blocking, 1);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('walks a non-repository target with POSIX relative paths so nested detectors match', () => {
  const target = temporaryProject();
  try {
    fs.mkdirSync(path.join(target, 'src', 'tmp'), { recursive: true });
    fs.writeFileSync(path.join(target, 'src', 'tmp', 'notes.md'), 'scratch\n');

    const report = scanHygiene({ target, rules: 'temporary-files' });

    assert.deepEqual(report.findings.map(finding => finding.relativePath), ['src/tmp/notes.md']);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('--files limits findings to the listed files and records the scope', () => {
  const target = temporaryProject();
  try {
    fs.mkdirSync(path.join(target, 'src'), { recursive: true });
    fs.writeFileSync(path.join(target, 'src', 'changed.ts'), "console.log('new debug output');\n");
    fs.writeFileSync(path.join(target, 'legacy.ts'), "console.log('pre-existing debug output');\n");

    const scoped = scanHygiene({ target, rules: 'debug-artifacts', files: 'src/changed.ts, ./src/removed.ts' });
    assert.deepEqual(scoped.findings.map(finding => finding.relativePath), ['src/changed.ts']);
    assert.equal(scoped.scope.mode, 'files');
    assert.deepEqual(scoped.scope.files, ['src/changed.ts', 'src/removed.ts']);
    assert.deepEqual(scoped.scope.unmatched, ['src/removed.ts']);

    const outside = scanHygiene({ target, rules: 'debug-artifacts', files: 'src/clean.ts' });
    assert.equal(outside.counts.findings, 0, 'a finding outside the scope is not reported');

    const whole = scanHygiene({ target, rules: 'debug-artifacts' });
    assert.equal(whole.scope.mode, 'repository');
    assert.equal(whole.counts.findings, 2);

    assert.throws(() => scanHygiene({ target, files: '../elsewhere.ts' }), /outside the target directory/);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('--files still compares a changed file with unchanged files for duplicate rules', () => {
  const target = temporaryProject();
  try {
    const logic = 'export function price(total: number) {\n'
      + '  return total > 100 ? total * 0.9 : total; // shared discount rule for orders\n'.repeat(3)
      + '}\n';
    fs.writeFileSync(path.join(target, 'existing.ts'), logic);
    fs.writeFileSync(path.join(target, 'copied.ts'), logic);

    const report = scanHygiene({ target, rules: 'duplicate-business-logic', files: 'copied.ts' });
    assert.deepEqual(report.findings.map(finding => finding.relativePath), ['copied.ts']);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('allows user-facing CLI output while retaining debug detection elsewhere', () => {
  const target = temporaryProject();
  try {
    fs.mkdirSync(path.join(target, 'cli', 'commands'), { recursive: true });
    fs.writeFileSync(path.join(target, 'cli', 'commands', 'status.ts'), "console.log('status');\nconsole.error('failure');\n");
    fs.writeFileSync(path.join(target, 'service.ts'), "console.log('leftover debug output');\n");

    const report = scanHygiene({ target, rules: 'debug-artifacts' });

    assert.deepEqual(report.findings.map(finding => finding.relativePath), ['service.ts']);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('still flags non-console debug calls inside CLI directories and nested cli repositories', () => {
  const target = temporaryProject();
  try {
    fs.mkdirSync(path.join(target, 'cli'), { recursive: true });
    fs.writeFileSync(path.join(target, 'cli', 'command.php'), "<?php\ndd($result);\n");

    const nestedRepo = path.join(target, 'cli-repo');
    // Also verify a nested repository configured at path "cli" does not exempt non-CLI source files.
    const workspace = temporaryProject();
    try {
      execFileSync('git', ['init', '-q', workspace]);
      fs.writeFileSync(path.join(workspace, '.gitignore'), 'cli/\n');
      fs.mkdirSync(path.join(workspace, '.architecture-guard'), { recursive: true });
      fs.writeFileSync(path.join(workspace, '.architecture-guard', 'config.yml'), "repositories:\n  - name: cli-app\n    path: cli\n");
      const cliRepo = path.join(workspace, 'cli');
      fs.mkdirSync(path.join(cliRepo, 'src'), { recursive: true });
      execFileSync('git', ['init', '-q', cliRepo]);
      fs.writeFileSync(path.join(cliRepo, 'src', 'service.ts'), "console.log('nested debug');\n");

      const wsReport = scanHygiene({ target: workspace, rules: 'debug-artifacts' });
      assert.deepEqual(wsReport.findings.map(finding => finding.relativePath), ['cli/src/service.ts']);
    } finally {
      fs.rmSync(workspace, { recursive: true, force: true });
      fs.rmSync(nestedRepo, { recursive: true, force: true });
    }

    const report = scanHygiene({ target, rules: 'debug-artifacts' });
    assert.deepEqual(report.findings.map(finding => finding.relativePath), ['cli/command.php']);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('does not treat Vitest table tests as deprecated each calls while preserving PHP concatenation checks', () => {
  const target = temporaryProject();
  try {
    const bareEachCall = ['each', '(values);'].join('');
    fs.writeFileSync(path.join(target, 'table.test.ts'), [
      "it.each([['case']])('%s', () => undefined);",
      "it . each([['case']])('%s', () => undefined);",
      bareEachCall,
    ].join('\n') + '\n');
    fs.writeFileSync(path.join(target, 'legacy.php'), "<?php\necho 'prefix'.each($values);\n");

    const report = scanHygiene({ target, rules: 'deprecated-and-dangerous-code' });

    assert.deepEqual(
      report.findings.map(finding => `${finding.relativePath}:${finding.line}`),
      ['legacy.php:2', 'table.test.ts:3'],
    );
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('unresolved-governance-citations flags cited constitutions reviewers cannot open', () => {
  const target = temporaryProject();
  try {
    execFileSync('git', ['init', '-q', target]);
    fs.mkdirSync(path.join(target, 'docs'), { recursive: true });
    fs.mkdirSync(path.join(target, 'specs'), { recursive: true });
    fs.mkdirSync(path.join(target, 'config'), { recursive: true });
    fs.writeFileSync(path.join(target, '.gitignore'), 'docs/private_constitution.md\n');
    fs.writeFileSync(path.join(target, 'docs', 'security_constitution.md'), '# Security\n');
    fs.writeFileSync(path.join(target, 'docs', 'private_constitution.md'), '# Private\n');
    fs.writeFileSync(path.join(target, 'specs', 'feature.md'), [
      'Aligns to [security](../docs/security_constitution.md#7-audit) and the governance in `constitution.md`.',
      'Also [the old link](../../docs/security_constitution.md).',
      'And [private rules](../docs/private_constitution.md) and [gone](../docs/missing_constitution.md).',
      'External [example](https://example.com/constitution.md).',
    ].join('\n'));
    fs.writeFileSync(path.join(target, 'config', 'audit.php'), "<?php // Credentials never reach audits (docs/security_constitution.md §7).\n");

    const report = scanHygiene({ target, rules: 'unresolved-governance-citations' });
    const found = report.findings.map(finding => `${finding.relativePath}:${finding.line} ${finding.message}`);
    assert.equal(found.length, 3, found.join('\n'));
    assert.match(found.join('\n'), /specs\/feature\.md:2 .*outside the repository/);
    assert.match(found.join('\n'), /specs\/feature\.md:3 .*gitignored or excluded/);
    assert.match(found.join('\n'), /specs\/feature\.md:3 .*does not exist/);
    assert.ok(report.findings.every(finding => finding.severity === 'WARNING' && !finding.blocking));
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('unresolved-governance-citations flags a cited constitution that is a symlink to outside the repository', () => {
  const target = temporaryProject();
  const outside = temporaryProject();
  try {
    execFileSync('git', ['init', '-q', target]);
    fs.writeFileSync(path.join(outside, 'security_constitution.md'), '# Private\n');
    fs.mkdirSync(path.join(target, 'docs'), { recursive: true });
    fs.mkdirSync(path.join(target, 'specs'), { recursive: true });
    fs.writeFileSync(path.join(target, 'docs', 'constitution.md'), '# Governance\n');
    fs.symlinkSync(path.join(outside, 'security_constitution.md'), path.join(target, 'docs', 'security_constitution.md'));
    fs.symlinkSync(path.join(target, 'docs', 'constitution.md'), path.join(target, 'docs', 'alias_constitution.md'));
    fs.writeFileSync(path.join(target, 'specs', 'feature.md'), [
      'Aligns to [security](../docs/security_constitution.md).',
      'And [alias](../docs/alias_constitution.md).',
    ].join('\n'));

    const report = scanHygiene({ target, rules: 'unresolved-governance-citations' });
    const found = report.findings.map(finding => `${finding.relativePath}:${finding.line} ${finding.message}`);
    assert.equal(found.length, 1, found.join('\n'));
    assert.match(found[0], /specs\/feature\.md:1 .*security_constitution\.md resolves outside the repository through a symlink/);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});

test('unresolved-governance-citations accepts a citation into a nested repository that tracks the file', () => {
  const target = temporaryProject();
  try {
    execFileSync('git', ['init', '-q', target]);
    fs.writeFileSync(path.join(target, '.gitignore'), 'src/\n');
    fs.mkdirSync(path.join(target, 'src', 'docs'), { recursive: true });
    execFileSync('git', ['init', '-q', path.join(target, 'src')]);
    fs.writeFileSync(path.join(target, 'src', 'docs', 'constitution.md'), '# Governance\n');
    fs.writeFileSync(path.join(target, 'README.md'), 'Rules: [governance](src/docs/constitution.md) and [gone](src/docs/missing_constitution.md).\n');

    const report = scanHygiene({ target, rules: 'unresolved-governance-citations' });
    assert.deepEqual(report.findings.map(finding => finding.message), ['Cited governance document src/docs/missing_constitution.md does not exist.']);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('a workspace target also scans the application repositories it configures', () => {
  const target = temporaryProject();
  try {
    execFileSync('git', ['init', '-q', target]);
    fs.writeFileSync(path.join(target, '.gitignore'), 'src/\n');
    fs.mkdirSync(path.join(target, '.architecture-guard'), { recursive: true });
    fs.writeFileSync(path.join(target, '.architecture-guard', 'config.yml'), 'repositories:\n  - name: app\n    path: src\n');
    fs.mkdirSync(path.join(target, 'src', 'lib'), { recursive: true });
    execFileSync('git', ['init', '-q', path.join(target, 'src')]);
    fs.writeFileSync(path.join(target, 'src', 'lib', 'a.ts'), '// TODO: finish\n');
    fs.writeFileSync(path.join(target, 'notes.md'), 'TODO: write\n');

    const report = scanHygiene({ target, rules: 'todo-comments' });
    assert.deepEqual(report.findings.map(finding => finding.relativePath).sort(), ['notes.md', 'src/lib/a.ts']);
    const scoped = scanHygiene({ target, rules: 'todo-comments', files: 'src/lib/a.ts' });
    assert.deepEqual(scoped.findings.map(finding => finding.relativePath), ['src/lib/a.ts']);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('--policy-root takes the policy and local rules from the workspace, not the scanned target', () => {
  const workspace = temporaryProject();
  const target = temporaryProject();
  try {
    fs.mkdirSync(path.join(workspace, '.architecture-guard'), { recursive: true });
    fs.writeFileSync(path.join(workspace, '.architecture-guard', 'config.yml'), 'repository_hygiene:\n  fail_on:\n    - todo-comments\n');
    fs.mkdirSync(path.join(target, '.architecture-guard'), { recursive: true });
    fs.writeFileSync(path.join(target, '.architecture-guard', 'config.yml'), 'repository_hygiene:\n  enabled: false\n');
    fs.writeFileSync(path.join(target, 'a.ts'), '// TODO: finish\n');
    const report = scanHygiene({ target, policyRoot: workspace, rules: 'todo-comments' });
    assert.equal(report.counts.findings, 1, 'the target\'s own config cannot switch hygiene off');
    assert.equal(report.findings[0].blocking, true, 'the workspace policy applies');
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('unresolved-governance-citations flags a repository file citing a document only the workspace holds', () => {
  const target = temporaryProject();
  try {
    execFileSync('git', ['init', '-q', target]);
    fs.writeFileSync(path.join(target, '.gitignore'), 'src/\n');
    fs.mkdirSync(path.join(target, '.architecture-guard'), { recursive: true });
    fs.writeFileSync(path.join(target, '.architecture-guard', 'config.yml'), 'repositories:\n  - name: app\n    path: src\n');
    fs.mkdirSync(path.join(target, 'docs'), { recursive: true });
    fs.writeFileSync(path.join(target, 'docs', 'security_constitution.md'), '# Workspace only\n');
    fs.mkdirSync(path.join(target, 'src', 'docs'), { recursive: true });
    fs.mkdirSync(path.join(target, 'src', 'config'), { recursive: true });
    execFileSync('git', ['init', '-q', path.join(target, 'src')]);
    fs.writeFileSync(path.join(target, 'src', 'docs', 'constitution.md'), '# App\n');
    fs.writeFileSync(path.join(target, 'src', 'config', 'audit.php'), '<?php // see docs/constitution.md and docs/security_constitution.md\n');

    const report = scanHygiene({ target, rules: 'unresolved-governance-citations' });
    assert.deepEqual(report.findings.map(finding => `${finding.relativePath} ${finding.message}`), [
      'src/config/audit.php Cited governance document docs/security_constitution.md is outside repository "app" (src); reviewers of that repository cannot open it.',
    ]);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('unresolved-governance-citations skips hidden tool and agent directories', () => {
  const target = temporaryProject();
  try {
    execFileSync('git', ['init', '-q', target]);
    fs.mkdirSync(path.join(target, '.claude', 'skills', 'ag-apply'), { recursive: true });
    fs.writeFileSync(path.join(target, '.claude', 'skills', 'ag-apply', 'SKILL.md'), 'For OpenSpec, check `openspec/constitution.md`.\n');
    fs.writeFileSync(path.join(target, 'notes.md'), 'See [rules](docs/missing_constitution.md).\n');
    const report = scanHygiene({ target, rules: 'unresolved-governance-citations' });
    assert.deepEqual(report.findings.map(finding => finding.relativePath), ['notes.md']);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('merge-conflict-markers flags column-0 conflict markers as CRITICAL and blocking by default', () => {
  const target = temporaryProject();
  try {
    const broken = [
      '<?php',
      '<'.repeat(7) + ' HEAD',
      '$a = 1;',
      '='.repeat(7),
      '$a = 2;',
      '>'.repeat(7) + ' feature/payments',
    ].join('\n') + '\n';
    fs.writeFileSync(path.join(target, 'Controller.php'), broken);

    const report = scanHygiene({ target, rules: 'merge-conflict-markers', files: 'Controller.php' });
    assert.equal(report.status, 'failed');
    assert.equal(report.counts.executedRules, 1);
    assert.equal(report.counts.blocking, 3);
    assert.deepEqual(
      report.findings.map(finding => ({ line: finding.line, severity: finding.severity, blocking: finding.blocking })),
      [
        { line: 2, severity: 'CRITICAL', blocking: true },
        { line: 4, severity: 'CRITICAL', blocking: true },
        { line: 6, severity: 'CRITICAL', blocking: true },
      ]
    );
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('merge-conflict-markers respects policy warn_on override and ignores non-marker syntax', () => {
  const target = temporaryProject();
  try {
    fs.mkdirSync(path.join(target, '.architecture-guard'), { recursive: true });
    fs.writeFileSync(
      path.join(target, '.architecture-guard', 'config.yml'),
      'repository_hygiene:\n  warn_on:\n    - merge-conflict-markers\n'
    );
    fs.writeFileSync(
      path.join(target, 'clean.ts'),
      [
        'export const same = (a: number, b: number) => a === b;',
        '  // indented ' + '<'.repeat(7) + ' example',
        '='.repeat(8),
        '---',
      ].join('\n') + '\n'
    );
    fs.writeFileSync(path.join(target, 'conflict.txt'), '<'.repeat(7) + ' ours\n');

    const cleanReport = scanHygiene({ target, rules: 'merge-conflict-markers', files: 'clean.ts' });
    assert.equal(cleanReport.status, 'passed');
    assert.equal(cleanReport.counts.findings, 0);

    const warnReport = scanHygiene({ target, rules: 'merge-conflict-markers', files: 'conflict.txt' });
    assert.equal(warnReport.status, 'passed');
    assert.equal(warnReport.counts.findings, 1);
    assert.equal(warnReport.findings[0].severity, 'WARNING');
    assert.equal(warnReport.findings[0].blocking, false);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('merge-conflict-markers excludes Markdown Setext headings while flagging conflict blocks in Markdown', () => {
  const target = temporaryProject();
  try {
    fs.writeFileSync(
      path.join(target, 'README.md'),
      ['Example', '='.repeat(7), '', 'Body text.'].join('\n') + '\n'
    );
    fs.writeFileSync(
      path.join(target, 'BROKEN.md'),
      ['# Notes', '<'.repeat(7) + ' HEAD', 'ours', '='.repeat(7), 'theirs', '>'.repeat(7) + ' main'].join('\n') + '\n'
    );
    fs.writeFileSync(
      path.join(target, 'ATX_SEP.md'),
      ['# Notes', '='.repeat(7), 'Body text.'].join('\n') + '\n'
    );
    fs.writeFileSync(
      path.join(target, 'FENCED_HEADING.md'),
      ['~~~~', '~~~', '~~~~', 'Title', '='.repeat(7)].join('\n') + '\n'
    );

    const headingReport = scanHygiene({ target, rules: 'merge-conflict-markers', files: 'README.md' });
    assert.equal(headingReport.status, 'passed');
    assert.equal(headingReport.counts.findings, 0);

    const conflictReport = scanHygiene({ target, rules: 'merge-conflict-markers', files: 'BROKEN.md' });
    assert.equal(conflictReport.status, 'failed');
    assert.deepEqual(
      conflictReport.findings.map(finding => finding.line),
      [2, 4, 6]
    );

    const atxSepReport = scanHygiene({ target, rules: 'merge-conflict-markers', files: 'ATX_SEP.md' });
    assert.equal(atxSepReport.status, 'failed');
    assert.deepEqual(
      atxSepReport.findings.map(finding => finding.line),
      [2]
    );

    const fencedHeadingReport = scanHygiene({ target, rules: 'merge-conflict-markers', files: 'FENCED_HEADING.md' });
    assert.equal(fencedHeadingReport.status, 'passed');
    assert.equal(fencedHeadingReport.counts.findings, 0);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
});
