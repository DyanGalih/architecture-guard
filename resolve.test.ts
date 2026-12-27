import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { resolveResource, listCategoryResources } from './cli/resolve';

test('source provenance is listed and resolved in lean installs with local override precedence', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-source-resource-'));
  try {
    assert.ok(listCategoryResources('template', { target: root }).includes('source_provenance.md'));
    const bundled = resolveResource('template', 'source_provenance', { target: root });
    assert.equal(bundled.source, 'bundled');
    assert.match(bundled.content, /# Source Provenance Contract/);
    const localDir = path.join(root, '.architecture-guard', 'templates');
    fs.mkdirSync(localDir, { recursive: true });
    fs.writeFileSync(path.join(localDir, 'source_provenance.md'), '# Project source policy');
    assert.equal(resolveResource('template', 'source_provenance', { target: root }).content, '# Project source policy');
    assert.equal(listCategoryResources('template', { target: root }).filter(name => name === 'source_provenance.md').length, 1);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('resolves bundled template ponytail_core', () => {
  const result = resolveResource('template', 'ponytail_core');
  assert.strictEqual(result.source, 'bundled');
  assert.strictEqual(result.category, 'templates');
  assert(result.content.includes('# Ponytail Core Contract'));
  assert(fs.existsSync(result.path));
});

test('resolves bundled template autopilot', () => {
  const result = resolveResource('template', 'autopilot');
  assert.strictEqual(result.source, 'bundled');
  assert.strictEqual(result.category, 'templates');
  assert(result.content.includes('# Autopilot Approval Governance Contract'));
  assert(fs.existsSync(result.path));
});

test('resolves bundled template production_boundary', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-production-boundary-'));
  try {
    const result = resolveResource('template', 'production_boundary', { target: root });
    assert.strictEqual(result.source, 'bundled');
    assert.strictEqual(result.category, 'templates');
    assert(result.content.includes('# Production Operation Boundary'));
    assert(fs.existsSync(result.path));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('resolves bundled template functional_tester', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-functional-tester-'));
  try {
    const result = resolveResource('template', 'functional_tester', { target: root });
    assert.strictEqual(result.source, 'bundled');
    assert.strictEqual(result.category, 'templates');
    assert(result.content.includes('# Functional Tester Contract'));
    assert(result.content.includes('## Modern Playwright & Interaction Rules'));
    assert(result.content.includes('SPA click-through navigation'));
    assert(result.content.includes('Per-run dynamic test data'));
    assert(result.content.includes('Real user keyboard and mouse interaction'));
    assert(result.content.includes('Bounded Step Recovery (Anti-Loop)'));
    assert(result.content.includes('Discovered Bugs List & Ticket Suggestion'));
    assert(fs.existsSync(result.path));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('resolves bundled template intelligent_testing', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-intelligent-testing-'));
  try {
    const result = resolveResource('template', 'intelligent_testing', { target: root });
    assert.strictEqual(result.source, 'bundled');
    assert.strictEqual(result.category, 'templates');
    assert(result.content.includes('# Intelligent Testing Contract'));
    assert(result.content.includes('Pre-Execution Capability Detection and Graceful Degradation'));
    assert(result.content.includes('Strict CI Exclusion'));
    assert(result.content.includes('Dynamic and Reproducible Test Data Policy'));
    assert(result.content.includes('Adaptive Exploration and Defect Triage'));
    assert(result.content.includes('Exploratory-to-Regression Promotion'));
    assert(fs.existsSync(result.path));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('resolves bundled preset backend/laravel/django/etc', () => {
  const result = resolveResource('preset', 'laravel');
  assert.strictEqual(result.source, 'bundled');
  assert.strictEqual(result.category, 'presets');
  assert(result.content.length > 0);
});

test('resolves bundled sonar rules by default without name', () => {
  const result = resolveResource('sonar-rules');
  assert.strictEqual(result.source, 'bundled');
  assert.strictEqual(result.category, 'sonar-rules');
  assert(result.name.includes('sonarlint-rules.json'));
});

test('prioritizes local workspace override when present', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-resolve-test-'));
  try {
    const localTemplatesDir = path.join(tmpDir, '.architecture-guard', 'templates');
    fs.mkdirSync(localTemplatesDir, { recursive: true });
    const customContent = '# Custom Ponytail Override\nCustom contract content';
    fs.writeFileSync(path.join(localTemplatesDir, 'ponytail_core.md'), customContent);

    const result = resolveResource('template', 'ponytail_core', { target: tmpDir });
    assert.strictEqual(result.source, 'local');
    assert.strictEqual(result.content, customContent);
    assert.strictEqual(result.path, path.join(localTemplatesDir, 'ponytail_core.md'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('resolves manifest config.yml from local workspace', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-resolve-manifest-test-'));
  try {
    const agDir = path.join(tmpDir, '.architecture-guard');
    fs.mkdirSync(agDir, { recursive: true });
    const configContent = 'adapter: openspec\npresets:\n  - backend\n';
    fs.writeFileSync(path.join(agDir, 'config.yml'), configContent);

    const result = resolveResource('manifest', undefined, { target: tmpDir });
    assert.strictEqual(result.source, 'local');
    assert.strictEqual(result.name, 'config.yml');
    assert.strictEqual(result.content, configContent);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('rejects path traversal attempts (CWE-22)', () => {
  assert.throws(() => {
    resolveResource('template', '../../etc/passwd');
  }, /path traversal detected/);

  assert.throws(() => {
    resolveResource('preset', '../something');
  }, /path traversal detected/);
});

test('lists available resources in category', () => {
  const presets = listCategoryResources('preset');
  assert(presets.length > 0);
  assert(presets.includes('laravel.md') || presets.includes('django.md'));
});

test('lists bundled resources and deduplicated workspace overrides', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-resolve-list-'));
  try {
    const localRulesDir = path.join(tmpDir, '.architecture-guard', 'hygiene-rules');
    fs.mkdirSync(localRulesDir, { recursive: true });
    fs.writeFileSync(path.join(localRulesDir, 'temporary-files.md'), '# Local override\n');
    fs.writeFileSync(path.join(localRulesDir, 'project-only.md'), '# Project rule\n');

    const resources = listCategoryResources('hygiene-rules', { target: tmpDir });
    assert(resources.includes('temporary-files.md'));
    assert.equal(resources.filter(name => name === 'temporary-files.md').length, 1);
    assert(resources.includes('project-only.md'));
    assert(resources.includes('duplicate-business-logic.md'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});


test("keeps adapter selection out of engine resource resolution", () => {
  assert.throws(() => resolveResource("adapter"), /Adapter selection is file-based/);
  assert.throws(() => listCategoryResources("adapter"), /Adapter selection is file-based/);
});

test('resolves bundled flow template default', () => {
  const result = resolveResource('flow', 'default');
  assert.strictEqual(result.source, 'bundled');
  assert.strictEqual(result.category, 'flow');
  assert(result.content.includes('# SDD Flow Template'));
  assert(fs.existsSync(result.path));
});

test('prioritizes local flow override when present', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-resolve-flow-test-'));
  try {
    const localFlowDir = path.join(tmpDir, '.architecture-guard', 'flow');
    fs.mkdirSync(localFlowDir, { recursive: true });
    const customContent = '# Custom Flow Override\nCustom single-file layout';
    fs.writeFileSync(path.join(localFlowDir, 'default.md'), customContent);

    const result = resolveResource('flow', 'default', { target: tmpDir });
    assert.strictEqual(result.source, 'local');
    assert.strictEqual(result.content, customContent);
    assert.strictEqual(result.path, path.join(localFlowDir, 'default.md'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('lists available flow templates', () => {
  const flows = listCategoryResources('flow');
  assert(flows.length > 0);
  assert(flows.includes('default.md'));
});

test('rejects path traversal attempts for flow category', () => {
  assert.throws(() => {
    resolveResource('flow', '../../etc/passwd');
  }, /path traversal detected/);
});

test('resolves bundled generic artifact templates', () => {
  for (const name of ['generic_spec', 'generic_plan', 'generic_tasks']) {
    const res = resolveResource('template', name);
    assert.strictEqual(res.source, 'bundled');
    assert(res.content.length > 0);
  }
});

test('resource and manifest resolution and listing reject symlink escapes', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-resolve-links-'));
  try {
    const root = path.join(base, 'workspace');
    const templates = path.join(root, '.architecture-guard', 'templates');
    fs.mkdirSync(templates, { recursive: true });
    const outside = path.join(base, 'outside.md');
    fs.writeFileSync(outside, 'private');
    const link = path.join(templates, 'escape.md');
    fs.symlinkSync(outside, link);
    assert.throws(() => resolveResource('template', 'escape', { target: root }), /Symlink resource/);
    assert.throws(() => listCategoryResources('template', { target: root }), /Symlink resource/);
    fs.unlinkSync(link);
    fs.symlinkSync(path.join(base, 'missing'), link);
    assert.throws(() => resolveResource('template', 'escape', { target: root }), /Symlink resource/);
    fs.unlinkSync(link);
    fs.symlinkSync(outside, path.join(root, '.architecture-guard', 'config.yml'));
    assert.throws(() => resolveResource('manifest', undefined, { target: root }), /Symlink resource/);
    fs.unlinkSync(path.join(root, '.architecture-guard', 'config.yml'));
    fs.writeFileSync(path.join(root, '.architecture-guard', 'config.yml'), 'valid: true');
    const validManifest = resolveResource('manifest', undefined, { target: root });
    assert.equal(validManifest.content, 'valid: true');
    fs.rmSync(templates, { recursive: true });
    fs.symlinkSync(base, templates);
    // Symlinked override folder resolves local override files directly
    const local = resolveResource('template', 'outside', { target: root });
    assert.equal(local.source, 'local');
    assert.equal(local.content, 'private');
    // Category listing includes files from symlinked override folder
    const listed = listCategoryResources('template', { target: root });
    assert.ok(listed.includes('outside.md'));
    // When override folder is a symlink, resolving a bundled resource still falls through cleanly
    const bundled = resolveResource('template', 'ponytail_core', { target: root });
    assert.equal(bundled.source, 'bundled');
    // An escaping symlink inside the symlinked override directory is still rejected
    const evil = path.join(base, 'evil.md');
    fs.symlinkSync(path.join(os.tmpdir(), 'nonexistent-evil'), evil);
    assert.throws(() => resolveResource('template', 'evil', { target: root }), /Symlink resource/);
    fs.unlinkSync(evil);

    // Workspace reached through a symlink resolves internal files without false rejection
    const symRoot = path.join(base, 'sym-workspace');
    fs.symlinkSync(root, symRoot);
    const fromSym = resolveResource('manifest', undefined, { target: symRoot });
    assert.equal(fromSym.content, 'valid: true');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('lists and resolves bundled ui-template ant with local override and traversal protection', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-ui-template-'));
  try {
    const listed = listCategoryResources('ui-template', { target: root });
    assert.ok(listed.includes('ant.md'));

    const bundled = resolveResource('ui-template', 'ant', { target: root });
    assert.strictEqual(bundled.source, 'bundled');
    assert.strictEqual(bundled.category, 'ui-templates');
    assert.match(bundled.content, /Ant Design/);

    const localDir = path.join(root, '.architecture-guard', 'ui-templates');
    fs.mkdirSync(localDir, { recursive: true });
    fs.writeFileSync(path.join(localDir, 'ant.md'), '# Custom Ant Override');
    fs.writeFileSync(path.join(localDir, 'material.md'), '# Material Template');

    const overridden = resolveResource('ui-template', 'ant', { target: root });
    assert.strictEqual(overridden.source, 'local');
    assert.strictEqual(overridden.content, '# Custom Ant Override');

    const updatedList = listCategoryResources('ui-template', { target: root });
    assert.ok(updatedList.includes('material.md'));
    assert.strictEqual(updatedList.filter(name => name === 'ant.md').length, 1);

    assert.throws(() => resolveResource('ui-template', '../secret', { target: root }), /path traversal detected/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('resolves ui_governance with local override precedence', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-ui-governance-'));
  try {
    const bundled = resolveResource('template', 'ui_governance', { target: root });
    assert.strictEqual(bundled.source, 'bundled');
    assert.match(bundled.content, /# UI Governance Contract/);
    const localDir = path.join(root, '.architecture-guard', 'templates');
    fs.mkdirSync(localDir, { recursive: true });
    fs.writeFileSync(path.join(localDir, 'ui_governance.md'), '# Local UI Governance');
    const overridden = resolveResource('template', 'ui_governance', { target: root });
    assert.strictEqual(overridden.source, 'local');
    assert.strictEqual(overridden.content, '# Local UI Governance');
    assert.throws(() => resolveResource('template', '../ui_governance', { target: root }), /path traversal detected/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
