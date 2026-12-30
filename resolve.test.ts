import { test } from 'node:test';
import assert from 'node:assert';
import crypto from 'node:crypto';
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

test('fails closed when a descriptor directory exists but cannot traverse children', () => {
  const integrity = require('./cli/resource-integrity') as {
    descriptorDirectoryBase: () => string | null;
  };
  const originalLstatSync = fs.lstatSync;
  try {
    fs.lstatSync = ((...args: unknown[]) => {
      const target = String(args[0]);
      if (target.includes('/proc/self/fd/') || target.includes('/dev/fd/')) {
        throw Object.assign(new Error('descriptor child traversal unavailable'), { code: 'ENOENT' });
      }
      return (originalLstatSync as unknown as (...values: unknown[]) => unknown)(...args);
    }) as unknown as typeof fs.lstatSync;
    assert.equal(integrity.descriptorDirectoryBase(), null);
  } finally {
    fs.lstatSync = originalLstatSync;
  }
});

test('inspectRevision reports unavailable integrity when descriptor traversal cannot be used', () => {
  const api = integrityApi();
  temporaryRoot('ag-inspect-descriptor-unavailable-', root => {
    fs.writeFileSync(path.join(root, 'resource.txt'), 'stable');
    api.publishRevisionMarker({ resourceRoot: root, packageVersion: '3.21.0' });
    const platformDescriptor = Object.getOwnPropertyDescriptor(process, 'platform');
    const originalLstatSync = fs.lstatSync;
    try {
      Object.defineProperty(process, 'platform', { value: 'darwin', configurable: true });
      fs.lstatSync = ((...args: unknown[]) => {
        const target = String(args[0]);
        if (target.includes('/proc/self/fd/') || target.includes('/dev/fd/')) {
          throw Object.assign(new Error('descriptor child traversal unavailable'), { code: 'ENOENT' });
        }
        return (originalLstatSync as unknown as (...values: unknown[]) => unknown)(...args);
      }) as unknown as typeof fs.lstatSync;
      const inspected = api.inspectRevision({
        resourceRoot: root,
        packageVersion: '3.21.0',
        packageRevision: '3.21.0',
      });
      assert.equal(inspected.freshness_status, 'unverified');
      assert.equal(inspected.reason, 'resource-inspection-unavailable');
      assert.equal(inspected.status, 'unverified');
    } finally {
      fs.lstatSync = originalLstatSync;
      if (platformDescriptor) Object.defineProperty(process, 'platform', platformDescriptor);
    }
  });
});

test('inspectRevision rejects a resource root pathname replacement after opening', () => {
  const api = integrityApi();
  temporaryRoot('ag-inspect-root-race-', root => {
    fs.writeFileSync(path.join(root, 'resource.txt'), 'stable');
    api.publishRevisionMarker({ resourceRoot: root, packageVersion: '3.21.0' });
    const movedRoot = `${root}-moved`;
    const originalOpenSync = fs.openSync;
    let replaced = false;
    try {
      fs.openSync = ((...args: unknown[]) => {
        const target = String(args[0]);
        if (!replaced && target.endsWith('.architecture-guard-revision.json')) {
          replaced = true;
          fs.renameSync(root, movedRoot);
          fs.mkdirSync(root);
          fs.writeFileSync(path.join(root, 'resource.txt'), 'replacement');
        }
        return (originalOpenSync as unknown as (...values: unknown[]) => unknown)(...args);
      }) as typeof fs.openSync;
      const inspected = api.inspectRevision({
        resourceRoot: root,
        packageVersion: '3.21.0',
        packageRevision: '3.21.0',
      });
      assert.equal(replaced, true);
      assert.equal(inspected.status, 'unverified');
      assert.equal(inspected.freshness_status, 'unverified');
      assert.equal(inspected.reason, 'resource-root-changed-during-inspection');
    } finally {
      fs.openSync = originalOpenSync;
    }
  });
});

test('anchored revision inspection never opens a nested replacement symlink', () => {
  const api = integrityApi();
  temporaryRoot('ag-inspect-nested-race-', root => {
    const nested = path.join(root, 'nested');
    const outside = `${root}-outside`;
    fs.mkdirSync(nested);
    fs.mkdirSync(outside);
    fs.writeFileSync(path.join(nested, 'a.txt'), 'inside');
    fs.writeFileSync(path.join(outside, 'a.txt'), 'outside');
    api.publishRevisionMarker({ resourceRoot: root, packageVersion: '3.21.0' });
    const originalOpenSync = fs.openSync;
    let swapped = false;
    let externalRead = false;
    try {
      fs.openSync = ((...args: unknown[]) => {
        const target = String(args[0]);
        if (target === path.join(outside, 'a.txt')) {
          externalRead = true;
          throw new Error('external file must not be opened');
        }
        if (!swapped && target.includes('/fd/') && target.endsWith(`${path.sep}nested`)) {
          swapped = true;
          fs.renameSync(nested, `${nested}-moved`);
          fs.symlinkSync(outside, nested, 'dir');
        }
        return (originalOpenSync as unknown as (...values: unknown[]) => unknown)(...args);
      }) as typeof fs.openSync;
      const inspected = api.inspectRevision({
        resourceRoot: root,
        packageVersion: '3.21.0',
        packageRevision: '3.21.0',
      });
      assert.equal(swapped, true);
      assert.equal(externalRead, false);
      assert.equal(inspected.status, 'unverified');
      assert.equal(inspected.freshness_status, 'unverified');
    } finally {
      fs.openSync = originalOpenSync;
    }
  });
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

test('resolver uses a portable fallback when Windows lacks Unix descriptor paths', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-resolve-windows-fallback-'));
  const platformDescriptor = Object.getOwnPropertyDescriptor(process, 'platform');
  const originalStatSync = fs.statSync;
  try {
    const root = path.join(base, 'workspace');
    const localDir = path.join(root, '.architecture-guard', 'templates');
    fs.mkdirSync(localDir, { recursive: true });
    fs.writeFileSync(path.join(localDir, 'portable.md'), '# Portable');
    Object.defineProperty(process, 'platform', { value: 'win32', configurable: true });
    fs.statSync = ((...args: unknown[]) => {
      const target = String(args[0]);
      if (target === '/proc/self/fd' || target === '/dev/fd') {
        throw Object.assign(new Error('descriptor path unavailable'), { code: 'ENOENT' });
      }
      return (originalStatSync as unknown as (...values: unknown[]) => unknown)(...args);
    }) as unknown as typeof fs.statSync;
    const result = resolveResource('template', 'portable.md', { target: root });
    assert.equal(result.content, '# Portable');
  } finally {
    fs.statSync = originalStatSync;
    if (platformDescriptor) Object.defineProperty(process, 'platform', platformDescriptor);
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('Windows portable resolver rejects a parent swap detected during read', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-resolve-windows-swap-'));
  const platformDescriptor = Object.getOwnPropertyDescriptor(process, 'platform');
  const originalStatSync = fs.statSync;
  const originalLstatSync = fs.lstatSync;
  const originalRealpathSync = fs.realpathSync;
  try {
    const root = path.join(base, 'workspace');
    const localDir = path.join(root, '.architecture-guard', 'templates');
    const movedDir = path.join(root, '.architecture-guard', 'templates-moved');
    const external = path.join(base, 'external');
    fs.mkdirSync(localDir, { recursive: true });
    fs.mkdirSync(external);
    fs.writeFileSync(path.join(localDir, 'portable.md'), '# Safe');
    fs.writeFileSync(path.join(external, 'portable.md'), '# Leaked');
    const targetFile = path.join(localDir, 'portable.md');
    Object.defineProperty(process, 'platform', { value: 'win32', configurable: true });
    fs.statSync = ((...args: unknown[]) => {
      const target = String(args[0]);
      if (target === '/proc/self/fd' || target === '/dev/fd') {
        throw Object.assign(new Error('descriptor path unavailable'), { code: 'ENOENT' });
      }
      return (originalStatSync as unknown as (...values: unknown[]) => unknown)(...args);
    }) as unknown as typeof fs.statSync;
    let targetRealpathChecked = false;
    fs.realpathSync = ((...args: unknown[]) => {
      const result = (originalRealpathSync as unknown as (...values: unknown[]) => unknown)(...args);
      if (String(args[0]) === targetFile) targetRealpathChecked = true;
      return result;
    }) as unknown as typeof fs.realpathSync;
    let swapped = false;
    fs.lstatSync = ((...args: unknown[]) => {
      const target = String(args[0]);
      if (!swapped && targetRealpathChecked && target === targetFile) {
        swapped = true;
        fs.renameSync(localDir, movedDir);
        fs.symlinkSync(external, localDir, 'dir');
      }
      return (originalLstatSync as unknown as (...values: unknown[]) => unknown)(...args);
    }) as unknown as typeof fs.lstatSync;
    assert.throws(() => resolveResource('template', 'portable.md', { target: root }), /Resource path changed during read/);
    assert.equal(swapped, true);
    assert.equal(fs.readFileSync(path.join(external, 'portable.md'), 'utf8'), '# Leaked');
  } finally {
    fs.lstatSync = originalLstatSync;
    fs.realpathSync = originalRealpathSync;
    fs.statSync = originalStatSync;
    if (platformDescriptor) Object.defineProperty(process, 'platform', platformDescriptor);
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('resolver reads through descriptor traversal despite a parent symlink swap', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-resolve-swap-'));
  try {
    const root = path.join(base, 'workspace');
    const localDir = path.join(root, '.architecture-guard', 'templates');
    const movedDir = path.join(root, '.architecture-guard', 'templates-moved');
    const external = path.join(base, 'external');
    fs.mkdirSync(localDir, { recursive: true });
    fs.mkdirSync(external);
    fs.writeFileSync(path.join(localDir, 'safe.md'), '# Safe');
    fs.writeFileSync(path.join(external, 'safe.md'), '# Leaked');
    const originalLstat = fs.lstatSync;
    let swapped = false;
    try {
      fs.lstatSync = ((...args: unknown[]) => {
        const target = String(args[0]);
        if (!swapped && (target.includes('/proc/self/fd/') || target.includes('/dev/fd/'))
          && target.endsWith(`${path.sep}safe.md`)) {
          swapped = true;
          fs.renameSync(localDir, movedDir);
          fs.symlinkSync(external, localDir, 'dir');
        }
        return (originalLstat as unknown as (...values: unknown[]) => unknown)(...args);
      }) as unknown as typeof fs.lstatSync;
      const result = resolveResource('template', 'safe.md', { target: root });
      assert.equal(swapped, true);
      assert.equal(result.content, '# Safe');
    } finally {
      fs.lstatSync = originalLstat;
    }
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('resolver preserves physical resource spelling and reads approved in-workspace file symlinks', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-resolve-spelling-'));
  try {
    const root = path.join(base, 'workspace');
    const localDir = path.join(root, '.architecture-guard', 'templates');
    fs.mkdirSync(localDir, { recursive: true });
    const decomposed = path.join(localDir, 'e\u0301.md');
    fs.writeFileSync(decomposed, '# Decomposed');
    assert.ok(listCategoryResources('template', { target: root }).includes('e\u0301.md'));
    const resolved = resolveResource('template', 'e\u0301.md', { target: root });
    assert.equal(resolved.content, '# Decomposed');
    assert.equal(resolved.path, decomposed);
    const original = path.join(localDir, 'original.md');
    fs.writeFileSync(original, '# Original');
    const linked = path.join(localDir, 'linked.md');
    fs.symlinkSync(original, linked);
    const linkedResolved = resolveResource('template', 'linked.md', { target: root });
    assert.equal(linkedResolved.content, '# Original');
    assert.equal(linkedResolved.path, linked);
    const configTarget = path.join(root, 'config-real.yml');
    fs.writeFileSync(configTarget, 'adapter: generic\n');
    const configLink = path.join(root, '.architecture-guard', 'config.yml');
    fs.symlinkSync(configTarget, configLink);
    const manifest = resolveResource('manifest', undefined, { target: root });
    assert.equal(manifest.content, 'adapter: generic\n');
    assert.equal(manifest.path, configLink);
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

test('resolves and lists nested design-craft templates with override precedence and traversal guards', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-design-craft-'));
  try {
    // S1: bundled nested resolution
    const core = resolveResource('template', 'design-craft/core', { target: root });
    assert.strictEqual(core.source, 'bundled');
    assert.match(core.content, /# Native Design Craft — Core Guidance/);
    assert.match(core.content, /Creative Direction Methodology/);
    assert.match(core.content, /Composition & Visual Hierarchy/);
    assert.match(core.content, /Typography Guidance/);
    assert.match(core.content, /Color, Surfaces & Visual Depth/);
    assert.match(core.content, /Media Integration & Art Direction/);

    const profiles = resolveResource('template', 'design-craft/profiles', { target: root });
    assert.strictEqual(profiles.source, 'bundled');
    assert.match(profiles.content, /professional-portfolio/);
    assert.match(profiles.content, /enterprise-application/);
    assert.match(profiles.content, /marketing-website/);
    assert.match(profiles.content, /mobile-first-application/);
    assert.match(profiles.content, /ecommerce/);
    assert.match(profiles.content, /immersive-experience/);
    // S7: custom/unknown profile neutral fallback guidance
    assert.match(profiles.content, /custom.*Unknown Safe Profile Identifiers/i);

    // S2: traversal rejection
    assert.throws(() => resolveResource('template', '../ui_governance', { target: root }), /path traversal detected/);
    assert.throws(() => resolveResource('template', 'design-craft/../../secret', { target: root }), /path traversal detected/);

    // S4: missing nested resource fails clearly
    assert.throws(() => resolveResource('template', 'design-craft/nonexistent', { target: root }), /not found/);

    // S3: local override precedence
    const localCraftDir = path.join(root, '.architecture-guard', 'templates', 'design-craft');
    fs.mkdirSync(localCraftDir, { recursive: true });
    fs.writeFileSync(path.join(localCraftDir, 'core.md'), '# Local Design Craft Core');
    const overridden = resolveResource('template', 'design-craft/core', { target: root });
    assert.strictEqual(overridden.source, 'local');
    assert.strictEqual(overridden.content, '# Local Design Craft Core');

    // S5: recursive listing is sorted and deduplicated
    const listed = listCategoryResources('template', { target: root });
    assert.deepStrictEqual(listed, [...new Set(listed)].sort());
    assert.strictEqual(listed.filter(name => name === 'design-craft/core.md').length, 1);
    assert.strictEqual(listed.filter(name => name === 'design-craft/profiles.md').length, 1);
    assert.strictEqual(listed.filter(name => name === 'design-craft/motion-and-interactions.md').length, 1);
    assert.strictEqual(listed.filter(name => name === 'design-craft/references.md').length, 1);
    assert.strictEqual(listed.filter(name => name === 'design-craft/visual-critique.md').length, 1);

    // P1 templates resolve with key guardrails
    const motion = resolveResource('template', 'design-craft/motion-and-interactions', { target: root });
    assert.strictEqual(motion.source, 'bundled');
    assert.match(motion.content, /Page-Load vs Viewport-Triggered Animations/);
    assert.match(motion.content, /Signature Interaction Methodology/);
    assert.match(motion.content, /Visual Storytelling/);

    const refs = resolveResource('template', 'design-craft/references', { target: root });
    assert.strictEqual(refs.source, 'bundled');
    assert.match(refs.content, /Creative Reference Selection Steps/);
    assert.match(refs.content, /offline/i);

    const critique = resolveResource('template', 'design-craft/visual-critique', { target: root });
    assert.strictEqual(critique.source, 'bundled');
    assert.match(critique.content, /12-Dimension Creative Visual Review Rubric/);
    assert.match(critique.content, /MUST NEVER become blocking release gates/);
    assert.match(critique.content, /Bounded Visual Refinement Loop/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

/*
 * Design Guard integrity tests deliberately load the focused owner lazily.  The
 * owner is added by the implementation task; keeping these tests red at runtime
 * (rather than making the whole TypeScript build fail) gives the implementor a
 * useful contract and preserves the existing resolver lane.
 */
type IntegrityApi = {
  validateRelativePath: (raw: string) => string;
  validateContainedPath: (root: string, candidate: string, kind?: string) => string;
  computeResourceDigest: (root: string, options?: { backupExclusions?: string[] }) => {
    resource_digest: string;
    provenance: Record<string, unknown>;
  };
  serializeRevisionMarker: (marker: Record<string, unknown>) => string;
  evaluateRevision: (input: Record<string, unknown>) => Record<string, unknown>;
  inspectRevision: (options: Record<string, unknown>) => Record<string, unknown>;
  publishRevisionMarker: (options: Record<string, unknown>) => unknown;
  serializeValidationResult: (result: Record<string, unknown>) => string;
  readStableResource: (
    root: string,
    relative: string,
    hooks?: { beforeRead?: () => void; afterRead?: () => void }
  ) => { status: string; content?: Buffer | string; reason?: string };
};

function integrityApi(): IntegrityApi {
  return require('./cli/resource-integrity') as IntegrityApi;
}

function temporaryRoot(prefix: string, fn: (root: string) => void): void {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  try {
    fn(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

function sha256(bytes: Buffer | string): string {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function canonicalMarker(
  api: IntegrityApi,
  options: {
    revision?: string;
    packageName?: string;
    packageVersion?: string;
    resourceRoot?: string;
    resourceDigest?: string;
    includeRules?: string[];
    excludeRules?: string[];
    source?: string;
    algorithm?: string;
    pathEncoding?: string;
    pathOrder?: string;
    recordFormat?: string;
  } = {}
): string {
  const revision = options.revision ?? '3.21.0';
  return api.serializeRevisionMarker({
    package_name: options.packageName ?? 'architecture-guard',
    package_revision: revision,
    package_version: options.packageVersion ?? '3.21.0',
    provenance: {
      algorithm: options.algorithm ?? 'sha256-manifest-v1',
      exclude_rules: options.excludeRules ?? [
        '.architecture-guard-revision.json',
        '.architecture-guard-*.tmp',
        '.architecture-guard-*.bak',
        'VCS components (.git, .hg, .svn)',
        'compiled tests under test, tests, or __tests__',
        'paths ending in .test.* or .spec.*',
        'top-level config.yml',
        'mutable workspace state (queue.yml, queue/**, pr-queue.yml, pr-queue/**)',
      ],
      include_rules: options.includeRules ?? ['approved regular files below resource_root'],
      manifest_revision: revision,
      path_encoding: options.pathEncoding ?? 'utf-8-nfc',
      path_order: options.pathOrder ?? 'utf8-byte-order',
      record_format: options.recordFormat ?? 'path-nul-decimal-byte-length-nul-lowercase-sha256-lf',
      resource_root: options.resourceRoot ?? '/owned',
      schema_version: 1,
      source: options.source ?? 'architecture-guard-installer',
    },
    resource_digest: options.resourceDigest ?? `sha256:${'a'.repeat(64)}`,
    schema_version: 1,
  });
}

test('resource integrity accepts only NFC-normalized relative POSIX paths', () => {
  const api = integrityApi();
  for (const [raw, expected] of [
    ['file.txt', 'file.txt'],
    ['nested/file.txt', 'nested/file.txt'],
    ['e\u0301.txt', 'é.txt'],
  ] as const) {
    assert.equal(api.validateRelativePath(raw), expected, raw);
  }

  for (const raw of [
    '',
    '/absolute',
    '\\absolute',
    '//absolute',
    '\\\\absolute',
    'C:resource',
    'C:/resource',
    'C:\\resource',
    'nested//file',
    'nested/./file',
    'nested/../file',
    'nested\\file',
    'nested/file\0.txt',
    'nested/file\n.txt',
    'nested/file\r.txt',
    `nested/file${String.fromCharCode(0x1f)}.txt`,
    `nested/file${String.fromCharCode(0x80)}.txt`,
  ]) {
    assert.throws(() => api.validateRelativePath(raw), /path|relative|segment|control|separator/i, raw);
  }
});

test('resource digest is deterministic, excludes exact metadata and compiled-test paths, and rejects normalized collisions', () => {
  const api = integrityApi();
  temporaryRoot('ag-resource-digest-', root => {
    fs.mkdirSync(path.join(root, 'nested'), { recursive: true });
    fs.writeFileSync(path.join(root, 'b.txt'), 'bravo');
    fs.writeFileSync(path.join(root, 'nested', 'a.txt'), 'alpha');
    fs.writeFileSync(path.join(root, 'tests.js'), 'compiled test');
    fs.mkdirSync(path.join(root, '.git'));
    fs.writeFileSync(path.join(root, '.git', 'config'), 'vcs');
    fs.writeFileSync(path.join(root, '.architecture-guard-revision.json'), 'marker');
    fs.writeFileSync(path.join(root, '.architecture-guard-revision.json.bak'), 'backup');
    fs.writeFileSync(path.join(root, '.architecture-guard-revision.json.tmp'), 'temporary marker');
    fs.mkdirSync(path.join(root, 'backup'));
    fs.writeFileSync(path.join(root, 'backup', 'old.txt'), 'backup');

    const result = api.computeResourceDigest(root, {
      backupExclusions: ['backup/old.txt'],
    });
    const records = [
      `b.txt\0${Buffer.byteLength('bravo')}\0${sha256('bravo')}\n`,
      `nested/a.txt\0${Buffer.byteLength('alpha')}\0${sha256('alpha')}\n`,
    ].join('');
    assert.equal(result.resource_digest, sha256(records), 'manifest uses sorted path, raw byte length, and lowercase SHA-256');
    assert.equal(result.provenance.algorithm, 'sha256-manifest-v1');
    assert.equal(result.provenance.path_encoding, 'utf-8-nfc');

    fs.writeFileSync(path.join(root, 'e\u0301.txt'), 'one');
    fs.writeFileSync(path.join(root, 'é.txt'), 'two');
    assert.throws(() => api.computeResourceDigest(root), /collision|normalized|NFC/i);
  });
});

test('empty resource manifests hash zero bytes and included symlinks fail before content reads', () => {
  const api = integrityApi();
  temporaryRoot('ag-resource-empty-', root => {
    const empty = api.computeResourceDigest(root);
    assert.equal(empty.resource_digest, sha256(Buffer.alloc(0)));

    const outside = path.join(root, '..', 'ag-resource-outside.txt');
    fs.writeFileSync(outside, 'outside');
    try {
      fs.symlinkSync(outside, path.join(root, 'escape.txt'));
      assert.throws(() => api.computeResourceDigest(root), /symlink|symbolic|regular/i);
    } finally {
      fs.rmSync(outside, { force: true });
    }
  });
});

test('resource digest reads raw decomposed paths and rejects normalized directory collisions', () => {
  const api = integrityApi();
  temporaryRoot('ag-resource-spelling-', root => {
    fs.mkdirSync(path.join(root, 'nested'), { recursive: true });
    fs.writeFileSync(path.join(root, 'nested', 'e\u0301.txt'), 'decomposed');
    const records = `nested/é.txt\0${Buffer.byteLength('decomposed')}\0${sha256('decomposed')}\n`;
    assert.equal(api.computeResourceDigest(root).resource_digest, sha256(records));
  });
  temporaryRoot('ag-resource-dir-collision-', root => {
    fs.mkdirSync(path.join(root, 'e\u0301'));
    fs.mkdirSync(path.join(root, 'é'));
    fs.writeFileSync(path.join(root, 'e\u0301', 'a.txt'), 'a');
    fs.writeFileSync(path.join(root, 'é', 'b.txt'), 'b');
    assert.throws(() => api.computeResourceDigest(root), /collision|normalized|NFC/i);
  });
});

test('digest traversal rejects nested directory substitution during inspection', () => {
  const api = integrityApi();
  temporaryRoot('ag-resource-dir-race-', root => {
    const nested = path.join(root, 'nested');
    fs.mkdirSync(nested);
    fs.writeFileSync(path.join(nested, 'a.txt'), 'inside');
    const outside = path.join(path.dirname(root), `ag-resource-dir-race-outside-${process.pid}-${Date.now()}`);
    fs.mkdirSync(outside);
    fs.writeFileSync(path.join(outside, 'a.txt'), 'outside');
    const originalReaddir = fs.readdirSync;
    let swapped = false;
    try {
      fs.readdirSync = ((...args: unknown[]) => {
        if (!swapped && String(args[0]) === nested) {
          swapped = true;
          fs.renameSync(nested, `${nested}-moved`);
          fs.symlinkSync(outside, nested, 'dir');
        }
        return (originalReaddir as unknown as (...values: unknown[]) => unknown)(...args);
      }) as unknown as typeof fs.readdirSync;
      assert.throws(() => api.computeResourceDigest(root), /symlink|changed|substitution|escape/i);
      assert.equal(swapped, true);
    } finally {
      fs.readdirSync = originalReaddir;
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });
});

test('containment is checked before inspection for every owned path class', () => {
  const api = integrityApi();
  temporaryRoot('ag-containment-', root => {
    const contained = path.join(root, 'owned', 'resource.txt');
    assert.equal(api.validateContainedPath(root, contained, 'resource'), contained);
    const outside = path.join(root, '..', 'ag-containment-outside.txt');
    fs.writeFileSync(outside, 'sentinel');
    try {
      for (const kind of ['package member', 'resource', 'local override', 'adapter', 'fixture', 'cleanup']) {
        assert.throws(
          () => api.validateContainedPath(root, path.join(root, '..', path.basename(outside)), kind),
          /contain|escape|root|outside|traversal/i,
          `${kind} rejects an escaping path before inspection`,
        );
      }
      assert.equal(fs.readFileSync(outside, 'utf8'), 'sentinel');
      assert.equal(fs.existsSync(path.join(root, 'outside.txt')), false);
    } finally {
      fs.rmSync(outside, { force: true });
    }
  });
});

test('escaping symlinks are rejected before a contained path can be read', () => {
  const api = integrityApi();
  temporaryRoot('ag-containment-link-', root => {
    const outside = path.join(root, '..', 'ag-containment-link-outside.txt');
    fs.writeFileSync(outside, 'do not read');
    const link = path.join(root, 'linked.txt');
    try {
      fs.symlinkSync(outside, link);
      assert.throws(() => api.validateContainedPath(root, link), /symlink|escape|contain|root/i);
      assert.equal(fs.readFileSync(outside, 'utf8'), 'do not read');
    } finally {
      fs.rmSync(outside, { force: true });
    }
  });
});

test('race hooks make root replacement, symlink substitution, and same-size overwrite unverified', () => {
  const api = integrityApi();
  const cases = [
    {
      name: 'root replacement',
      mutate: (root: string, file: string) => {
        const replacement = `${root}.replacement`;
        fs.renameSync(root, replacement);
        fs.mkdirSync(root);
        fs.writeFileSync(path.join(root, 'resource.txt'), 'changed');
      },
    },
    {
      name: 'symlink substitution',
      mutate: (root: string, file: string) => {
        const outside = path.join(root, '..', 'ag-race-outside.txt');
        fs.writeFileSync(outside, 'outside');
        fs.rmSync(file);
        fs.symlinkSync(outside, file);
      },
    },
    {
      name: 'same-size overwrite',
      mutate: (_root: string, file: string) => fs.writeFileSync(file, 'new bytes'),
    },
  ] as const;

  for (const scenario of cases) {
    temporaryRoot(`ag-race-${scenario.name.replace(/\s+/g, '-')}-`, root => {
      const file = path.join(root, 'resource.txt');
      fs.writeFileSync(file, 'old bytes');
      const result = api.readStableResource(root, 'resource.txt', {
        beforeRead: () => scenario.mutate(root, file),
      });
      assert.equal(result.status, 'unverified', scenario.name);
      assert.notEqual(result.content?.toString(), 'new bytes', `${scenario.name} must not consume changed bytes`);
      fs.rmSync(`${root}.replacement`, { recursive: true, force: true });
      fs.rmSync(path.join(root, '..', 'ag-race-outside.txt'), { force: true });
    });
  }
});

test('canonical marker serializer publishes exact UTF-8 bytes and rejects noncanonical marker inputs', () => {
  const api = integrityApi();
  const marker = {
    package_name: 'architecture-guard',
    package_revision: '3.21.0',
    package_version: '3.21.0',
    provenance: {
      algorithm: 'sha256-manifest-v1',
      exclude_rules: ['.git', 'tests'],
      include_rules: ['regular-files'],
      manifest_revision: '1',
      path_encoding: 'utf-8-nfc',
      path_order: 'utf8-byte-order',
      record_format: 'path-nul-decimal-byte-length-nul-lowercase-sha256-lf',
      resource_root: '.architecture-guard',
      schema_version: 1,
      source: 'architecture-guard-installer',
    },
    resource_digest: `sha256:${'a'.repeat(64)}`,
    schema_version: 1,
  };
  const canonical = api.serializeRevisionMarker(marker);
  assert.equal(Buffer.from(canonical, 'utf8').toString('utf8'), canonical);
  assert.equal(canonical, JSON.stringify(marker), 'marker bytes are canonical with no insignificant whitespace');

  for (const malformed of [
    `\ufeff${canonical}`,
    `${canonical.slice(0, -1)} `,
    canonical.replace('"package_name"', '"unknown"'),
    canonical.replace('"schema_version":1', '"schema_version":2'),
    `{"schema_version":1,"schema_version":1}`,
    '{"packageRevision":"3.21.0"}',
  ]) {
    const result = api.evaluateRevision({ resourceRoot: '/owned', markerBytes: Buffer.from(malformed), currentRevision: '3.21.0' });
    assert.equal(result.freshness_status, 'malformed', malformed.slice(0, 24));
    assert.equal(result.status, 'malformed', malformed.slice(0, 24));
    assert.notEqual(result.status, 'pass', malformed.slice(0, 24));
  }
});

test('revision evaluation follows the ordered freshness matrix and never guesses fresh', () => {
  const api = integrityApi();
  const base = {
    resourceRoot: '/owned',
    currentRevision: '3.21.0',
    packageName: 'architecture-guard',
    packageVersion: '3.21.0',
    resourceDigest: `sha256:${'a'.repeat(64)}`,
    provenanceAuthority: true,
  };
  const validBytes = Buffer.from(canonicalMarker(api));
  const expected: Array<[string, Record<string, unknown>]> = [
    ['absent marker', { markerBytes: undefined, freshness_status: 'unverified', status: 'unverified' }],
    ['unreadable marker', { markerBytes: validBytes, markerError: 'EACCES', freshness_status: 'unverified', status: 'unverified' }],
    ['malformed marker', { markerBytes: Buffer.from('{}'), freshness_status: 'malformed', status: 'malformed' }],
    ['malformed wins over unavailable comparison', { markerBytes: Buffer.from('{}'), currentRevision: undefined, freshness_status: 'malformed', status: 'malformed' }],
    ['unavailable comparison', { markerBytes: validBytes, currentRevision: undefined, freshness_status: 'unverified', status: 'unverified' }],
    ['non-authoritative provenance', { markerBytes: validBytes, provenanceAuthority: false, freshness_status: 'unverified', status: 'unverified' }],
    ['non-authoritative rules', { markerBytes: Buffer.from(canonicalMarker(api, { excludeRules: ['.git'] })), freshness_status: 'unverified', status: 'unverified' }],
    ['binding mismatch', { markerBytes: Buffer.from(canonicalMarker(api, { packageName: 'other-package' })), freshness_status: 'mismatched', status: 'fail' }],
  ];
  for (const [label, overrides] of expected) {
    const result = api.evaluateRevision({ ...base, ...overrides });
    assert.equal(result.freshness_status, overrides.freshness_status, label);
    assert.equal(result.status, overrides.status, label);
    assert.notEqual(result.status, 'pass', label);
  }

  for (const [installedRevision, freshness, status] of [
    ['3.20.0', 'stale', 'not-verified'],
    ['3.21.0', 'fresh', 'pass'],
    ['3.22.0', 'mismatched', 'fail'],
  ] as const) {
    const marker = { ...base, markerBytes: Buffer.from(canonicalMarker(api, { revision: installedRevision })) };
    const result = api.evaluateRevision(marker);
    assert.equal(result.freshness_status, freshness, installedRevision);
    assert.equal(result.status, status, installedRevision);
  }
});

test('marker root identity normalizes decomposed workspace paths without changing filesystem access', () => {
  const api = integrityApi();
  temporaryRoot('ag-root-nfc-', root => {
    const decomposedRoot = path.join(root, 'e\u0301');
    fs.mkdirSync(decomposedRoot);
    fs.writeFileSync(path.join(decomposedRoot, 'resource.txt'), 'stable');
    api.publishRevisionMarker({ resourceRoot: decomposedRoot, packageVersion: '3.21.0' });
    const markerPath = path.join(decomposedRoot, '.architecture-guard-revision.json');
    const marker = JSON.parse(fs.readFileSync(markerPath, 'utf8')) as { provenance: { resource_root: string } };
    const normalizedRoot = path.resolve(decomposedRoot).normalize('NFC');
    assert.notEqual(path.resolve(decomposedRoot), normalizedRoot);
    assert.equal(marker.provenance.resource_root, normalizedRoot);
    const inspected = api.inspectRevision({
      resourceRoot: decomposedRoot,
      packageVersion: '3.21.0',
      packageRevision: '3.21.0',
    });
    assert.equal(inspected.freshness_status, 'fresh');
    assert.equal(api.computeResourceDigest(decomposedRoot).provenance.resource_root, normalizedRoot);
  });
});

test('publishRevisionMarker rejects configured exclusions unsupported by inspection', () => {
  const api = integrityApi();
  temporaryRoot('ag-marker-exclusions-', root => {
    fs.writeFileSync(path.join(root, 'resource.txt'), 'stable');
    assert.throws(() => api.publishRevisionMarker({
      resourceRoot: root,
      packageVersion: '3.21.0',
      configuredExclusions: ['omit.txt'],
    }), /configured exclusions are not supported by revision inspection/);
    assert.equal(fs.existsSync(path.join(root, '.architecture-guard-revision.json')), false);
    api.publishRevisionMarker({ resourceRoot: root, packageVersion: '3.21.0' });
    assert.equal(fs.existsSync(path.join(root, '.architecture-guard-revision.json')), true);
  });
});

test('marker publication stays anchored when resourceRoot is replaced before staging', () => {
  const api = integrityApi();
  temporaryRoot('ag-marker-root-anchor-', root => {
    const resourceRoot = path.join(root, 'resources');
    const movedRoot = path.join(root, 'resources-moved');
    const external = path.join(root, 'external');
    fs.mkdirSync(resourceRoot);
    fs.mkdirSync(external);
    fs.writeFileSync(path.join(resourceRoot, 'resource.txt'), 'stable');
    const externalMarker = path.join(external, '.architecture-guard-revision.json');
    fs.writeFileSync(externalMarker, 'external marker');
    const originalOpenSync = fs.openSync;
    let replaced = false;
    try {
      fs.openSync = ((...args: unknown[]) => {
        const target = String(args[0]);
        const flags = Number(args[1] ?? 0);
        if (!replaced && target.includes('.architecture-guard-revision.json.') && (flags & fs.constants.O_CREAT) !== 0) {
          replaced = true;
          fs.renameSync(resourceRoot, movedRoot);
          fs.symlinkSync(external, resourceRoot, 'dir');
        }
        return (originalOpenSync as unknown as (...values: unknown[]) => unknown)(...args);
      }) as unknown as typeof fs.openSync;
      api.publishRevisionMarker({ resourceRoot, packageVersion: '3.21.0' });
      assert.equal(replaced, true);
      assert.equal(fs.readFileSync(externalMarker, 'utf8'), 'external marker');
      assert.equal(fs.existsSync(path.join(movedRoot, '.architecture-guard-revision.json')), true);
    } finally {
      fs.openSync = originalOpenSync;
    }
  });
});

test('marker publication digest stays anchored when resourceRoot is replaced after opening', () => {
  const api = integrityApi();
  temporaryRoot('ag-marker-digest-anchor-', root => {
    const resourceRoot = path.join(root, 'resources');
    const movedRoot = path.join(root, 'resources-moved');
    fs.mkdirSync(resourceRoot);
    fs.writeFileSync(path.join(resourceRoot, 'resource.txt'), 'old resource');
    const originalRealpathSync = fs.realpathSync;
    let replaced = false;
    try {
      fs.realpathSync = ((...args: unknown[]) => {
        const target = String(args[0]);
        if (!replaced && (target.includes('/proc/self/fd/') || target.includes('/dev/fd/'))) {
          replaced = true;
          fs.renameSync(resourceRoot, movedRoot);
          fs.mkdirSync(resourceRoot);
          fs.writeFileSync(path.join(resourceRoot, 'resource.txt'), 'new resource');
        }
        return (originalRealpathSync as unknown as (...values: unknown[]) => unknown)(...args);
      }) as unknown as typeof fs.realpathSync;
      api.publishRevisionMarker({ resourceRoot, packageVersion: '3.21.0' });
    } finally {
      fs.realpathSync = originalRealpathSync;
    }
    assert.equal(replaced, true);
    const movedMarker = path.join(movedRoot, '.architecture-guard-revision.json');
    assert.equal(fs.existsSync(movedMarker), true);
    assert.equal(fs.existsSync(path.join(resourceRoot, '.architecture-guard-revision.json')), false);
    const marker = JSON.parse(fs.readFileSync(movedMarker, 'utf8')) as { resource_digest: string };
    assert.equal(marker.resource_digest, `sha256:${api.computeResourceDigest(movedRoot).resource_digest}`);
  });
});

test('invalid revision comparisons never report fresh', () => {
  const api = integrityApi();
  const base = {
    resourceRoot: '/owned',
    currentRevision: '3.21.0',
    packageName: 'architecture-guard',
    packageVersion: '3.21.0',
    resourceDigest: `sha256:${'a'.repeat(64)}`,
    provenanceAuthority: true,
  };
  const invalidMarker = api.evaluateRevision({
    ...base,
    markerBytes: Buffer.from('{"packageRevision":"not-a-version"}'),
  });
  assert.equal(invalidMarker.freshness_status, 'malformed');
  assert.equal(invalidMarker.status, 'malformed');
  const invalidCurrent = api.evaluateRevision({
    ...base,
    currentRevision: 'not-a-version',
    markerBytes: Buffer.from(canonicalMarker(api)),
  });
  assert.notEqual(invalidCurrent.freshness_status, 'fresh');
  assert.notEqual(invalidCurrent.status, 'pass');
  const wrongCurrentIdentity = api.evaluateRevision({
    ...base,
    packageName: 'other-package',
    markerBytes: Buffer.from(canonicalMarker(api, { packageName: 'other-package' })),
  });
  assert.equal(wrongCurrentIdentity.freshness_status, 'unverified');
  assert.equal(wrongCurrentIdentity.reason, 'current-package-identity-unavailable');
  temporaryRoot('ag-inspect-invalid-revision-', root => {
    fs.writeFileSync(path.join(root, 'resource.txt'), 'stable');
    api.publishRevisionMarker({ resourceRoot: root, packageVersion: '3.21.0' });
    const inspected = api.inspectRevision({
      resourceRoot: root,
      packageVersion: '3.21.0',
      packageRevision: 'not-a-version',
    });
    assert.equal(inspected.freshness_status, 'unverified');
    assert.equal(inspected.status, 'unverified');
    const serialized = JSON.parse(api.serializeValidationResult(inspected)) as { status: string };
    assert.equal(serialized.status, 'unverified');
  });
});

test('inspectRevision reports marker read failures as unreadable rather than malformed or absent', () => {
  const api = integrityApi();
  temporaryRoot('ag-inspect-read-failure-', root => {
    fs.writeFileSync(path.join(root, 'resource.txt'), 'stable');
    api.publishRevisionMarker({ resourceRoot: root, packageVersion: '3.21.0' });
    const originalOpenSync = fs.openSync;
    try {
      fs.openSync = ((...args: unknown[]) => {
        if (String(args[0]).endsWith('.architecture-guard-revision.json')) {
          throw Object.assign(new Error('permission denied'), { code: 'EACCES' });
        }
        return (originalOpenSync as unknown as (...values: unknown[]) => unknown)(...args);
      }) as typeof fs.openSync;
      const denied = api.inspectRevision({
        resourceRoot: root,
        packageVersion: '3.21.0',
        packageRevision: '3.21.0',
      });
      assert.equal(denied.freshness_status, 'unverified');
      assert.equal(denied.reason, 'unreadable');
    } finally {
      fs.openSync = originalOpenSync;
    }
    const originalReadSync = fs.readSync;
    try {
      fs.readSync = (() => 0) as typeof fs.readSync;
      const short = api.inspectRevision({
        resourceRoot: root,
        packageVersion: '3.21.0',
        packageRevision: '3.21.0',
      });
      assert.equal(short.freshness_status, 'unverified');
      assert.equal(short.reason, 'unreadable');
    } finally {
      fs.readSync = originalReadSync;
    }
  });
});

test('canonical result serialization covers every normative status with explicit null identities', () => {
  const api = integrityApi();
  const statuses = ['pass', 'fail', 'not-run', 'not-measured', 'not-verified', 'unsupported', 'unverified', 'malformed'] as const;
  for (const status of statuses) {
    const json = api.serializeValidationResult({
      status,
      freshness_status: null,
      reason: `reason-${status}`,
      provenance: {
        schema_version: 1,
        source: 'architecture-guard',
        checks: ['containment', 'serialization'],
        revision: status === 'pass' ? '3.21.0' : null,
        fixture: null,
      },
    });
    assert.equal(json, Buffer.from(json, 'utf8').toString('utf8'), status);
    const parsed = JSON.parse(json);
    assert.equal(parsed.status, status);
    assert.equal(parsed.freshness_status, null);
    assert.ok(parsed.reason);
    assert.deepEqual(parsed.provenance.checks, ['containment', 'serialization']);
    assert.ok(status === 'pass' || parsed.status !== 'pass');
    assert.ok(json.startsWith('{"freshness_status":'));
    if (status === 'pass') {
      assert.equal(
        json,
        '{"freshness_status":null,"provenance":{"checks":["containment","serialization"],"fixture":null,"revision":"3.21.0","schema_version":1,"source":"architecture-guard"},"reason":"reason-pass","status":"pass"}',
        'pass result uses the canonical recursive UTF-8 key order',
      );
    }
  }

  const normalized = JSON.parse(api.serializeValidationResult({
    status: 'not-measured',
    freshness_status: null,
    reason: 'e\u0301 evidence',
    provenance: { schema_version: 1, source: 'architecture-guard', checks: ['z-check', 'a-check', 'a-check'], revision: null, fixture: 'fixtures/local' },
  }));
  assert.equal(normalized.reason, 'é evidence');
  assert.deepEqual(normalized.provenance.checks, ['a-check', 'z-check']);
  assert.throws(() => api.serializeValidationResult({
    status: 'pass',
    freshness_status: null,
    reason: 'bad',
    provenance: { schema_version: 1, source: 'Architecture Guard', checks: [], revision: null, fixture: null },
  }), /source|checks|canonical|provenance/i);
  assert.throws(() => api.serializeValidationResult({
    status: 'pass',
    freshness_status: null,
    reason: 'bad',
    provenance: { schema_version: 1, source: 'architecture-guard', checks: ['x'], revision: null, fixture: null },
    extra: true,
  }), /unknown|extra|canonical|result/i);
  assert.throws(() => api.serializeValidationResult({
    status: 'unknown',
    freshness_status: null,
    reason: 'bad',
    provenance: { schema_version: 1, source: 'architecture-guard', checks: ['x'], revision: null, fixture: null },
  }), /status|enum|canonical/i);
});
