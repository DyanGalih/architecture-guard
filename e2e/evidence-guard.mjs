import fs from 'node:fs';
import path from 'node:path';

export const REQUIRED_MANIFEST_FIELDS = ['label', 'target', 'revision', 'targetDigest', 'routes', 'viewports', 'themes', 'method', 'capturedAt', 'entries'];

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

export function evaluateEvidence({ toolingAvailable, targetReady, baselinePresent, manifest, expectedRevision, expectedTargetDigest }) {
  if (!toolingAvailable) return { status: 'Unmet', reason: 'Required Playwright/browser tooling is unavailable' };
  if (!targetReady) return { status: 'Unmet', reason: 'Approved local static target is unavailable' };
  if (!baselinePresent) return { status: 'Unmet', reason: 'Baseline evidence or revision binding is unavailable' };
  if (!manifest || typeof manifest !== 'object') return { status: 'Unmet', reason: 'Evidence manifest is missing or unreadable' };
  const missing = REQUIRED_MANIFEST_FIELDS.filter((field) => manifest[field] === undefined || manifest[field] === null || manifest[field] === '');
  if (missing.length) return { status: 'Unmet', reason: `Evidence manifest is missing fields: ${missing.join(', ')}` };
  if (!isNonEmptyString(manifest.revision) || manifest.revision.trim().toLowerCase() === 'unknown') {
    return { status: 'Unmet', reason: 'Evidence revision binding is unavailable' };
  }
  if (expectedRevision !== undefined && (!isNonEmptyString(expectedRevision) || expectedRevision.trim().toLowerCase() === 'unknown')) {
    return { status: 'Unmet', reason: 'Evidence revision binding is unavailable' };
  }
  if (manifest.label !== 'before' && manifest.label !== 'after') {
    return { status: 'Unmet', reason: `Evidence manifest has an invalid label: ${manifest.label}` };
  }
  if (typeof manifest.targetDigest !== 'string' || !/^[a-f0-9]{64}$/i.test(manifest.targetDigest)) {
    return { status: 'Unmet', reason: 'Evidence manifest has an invalid target digest' };
  }
  if (!Array.isArray(manifest.routes) || manifest.routes.length === 0 || manifest.routes.some((route) => !isNonEmptyString(route))) {
    return { status: 'Unmet', reason: 'Evidence manifest has an invalid route matrix' };
  }
  if (!Array.isArray(manifest.themes) || manifest.themes.length === 0 || manifest.themes.some((theme) => !isNonEmptyString(theme))) {
    return { status: 'Unmet', reason: 'Evidence manifest has an invalid theme matrix' };
  }
  if (!Array.isArray(manifest.viewports) || manifest.viewports.length === 0 || manifest.viewports.some((viewport) => !viewport || !isNonEmptyString(viewport.name))) {
    return { status: 'Unmet', reason: 'Evidence manifest has an invalid viewport matrix' };
  }
  if (manifest.label === 'after' && !expectedRevision) {
    return { status: 'Unmet', reason: 'Evidence revision binding is unavailable' };
  }
  if (manifest.label === 'after' && !expectedTargetDigest) {
    return { status: 'Unmet', reason: 'Evidence target digest binding is unavailable' };
  }
  if (expectedTargetDigest !== undefined && (typeof expectedTargetDigest !== 'string' || !/^[a-f0-9]{64}$/i.test(expectedTargetDigest))) {
    return { status: 'Unmet', reason: 'Evidence target digest binding is invalid' };
  }
  if (expectedRevision && manifest.revision !== expectedRevision) {
    return { status: 'Unmet', reason: `Evidence revision mismatch: expected ${expectedRevision}, found ${manifest.revision}` };
  }
  if (expectedTargetDigest && manifest.targetDigest !== expectedTargetDigest) {
    return { status: 'Unmet', reason: `Evidence target digest mismatch: expected ${expectedTargetDigest}, found ${manifest.targetDigest}` };
  }
  if (!Array.isArray(manifest.entries) || manifest.entries.length === 0) {
    return { status: 'Unmet', reason: 'Evidence manifest has no captured entries' };
  }
  const viewportNames = manifest.viewports.map((viewport) => viewport.name);
  const invalidEntry = manifest.entries.find((entry) => !entry
    || !isNonEmptyString(entry.path)
    || !manifest.routes.includes(entry.route)
    || !manifest.themes.includes(entry.theme)
    || !viewportNames.includes(entry.viewport));
  if (invalidEntry) {
    return { status: 'Unmet', reason: 'Evidence manifest contains an invalid capture entry' };
  }
  const missingMatrix = [];
  for (const route of manifest.routes) {
    for (const theme of manifest.themes) {
      for (const viewport of viewportNames) {
        if (!manifest.entries.some((entry) => entry.route === route && entry.theme === theme && entry.viewport === viewport)) {
          missingMatrix.push(`${route}/${theme}/${viewport}`);
        }
      }
    }
  }
  if (missingMatrix.length) {
    const sample = missingMatrix.slice(0, 5).join(', ');
    const suffix = missingMatrix.length > 5 ? ` (+${missingMatrix.length - 5} more)` : '';
    return { status: 'Unmet', reason: `Evidence manifest is missing matrix captures: ${sample}${suffix}` };
  }
  return { status: 'Pass', reason: 'Evidence manifest is complete and bound to the approved target revision and digest' };
}

export function hasValidBaselineEvidence(worktree) {
  try {
    const realWorktree = fs.realpathSync(worktree);
    const expectedBaselineRoot = path.join(realWorktree, 'e2e', 'evidence', 'before');
    if (fs.lstatSync(expectedBaselineRoot).isSymbolicLink()) return false;
    const realBaselineRoot = fs.realpathSync(expectedBaselineRoot);
    if (realBaselineRoot !== expectedBaselineRoot) return false;
    const manifestFile = path.join(realBaselineRoot, 'manifest.json');
    if (fs.lstatSync(manifestFile).isSymbolicLink()) return false;
    const realManifestFile = fs.realpathSync(manifestFile);
    if (path.relative(realBaselineRoot, realManifestFile) !== 'manifest.json') return false;
    const manifest = JSON.parse(fs.readFileSync(realManifestFile, 'utf8'));
    if (manifest.label !== 'before' || evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest }).status !== 'Pass') return false;
    return manifest.entries.every((entry) => {
      if (!entry || typeof entry.path !== 'string' || entry.path.trim() === '') return false;
      const file = path.resolve(realWorktree, entry.path);
      const lexicalRelative = path.relative(realBaselineRoot, file);
      if (!lexicalRelative || lexicalRelative === '..' || lexicalRelative.startsWith(`..${path.sep}`) || path.isAbsolute(lexicalRelative)) return false;
      const realFile = fs.realpathSync(file);
      const resolvedRelative = path.relative(realBaselineRoot, realFile);
      if (!resolvedRelative || resolvedRelative === '..' || resolvedRelative.startsWith(`..${path.sep}`) || path.isAbsolute(resolvedRelative)) return false;
      const stats = fs.statSync(realFile);
      return stats.isFile() && stats.size > 0;
    });
  } catch {
    return false;
  }
}
