export const REQUIRED_MANIFEST_FIELDS = ['target', 'revision', 'routes', 'viewports', 'themes', 'method', 'capturedAt', 'entries'];

export function evaluateEvidence({ toolingAvailable, targetReady, baselinePresent, manifest, expectedRevision }) {
  if (!toolingAvailable) return { status: 'Unmet', reason: 'Required Playwright/browser tooling is unavailable' };
  if (!targetReady) return { status: 'Unmet', reason: 'Approved local static target is unavailable' };
  if (!baselinePresent) return { status: 'Unmet', reason: 'Baseline evidence or revision binding is unavailable' };
  if (!manifest || typeof manifest !== 'object') return { status: 'Unmet', reason: 'Evidence manifest is missing or unreadable' };
  const missing = REQUIRED_MANIFEST_FIELDS.filter((field) => manifest[field] === undefined || manifest[field] === null || manifest[field] === '');
  if (missing.length) return { status: 'Unmet', reason: `Evidence manifest is missing fields: ${missing.join(', ')}` };
  if (expectedRevision && manifest.revision !== expectedRevision) {
    return { status: 'Unmet', reason: `Evidence revision mismatch: expected ${expectedRevision}, found ${manifest.revision}` };
  }
  if (!Array.isArray(manifest.entries) || manifest.entries.length === 0) {
    return { status: 'Unmet', reason: 'Evidence manifest has no captured entries' };
  }
  return { status: 'Pass', reason: 'Evidence manifest is complete and bound to the approved target revision' };
}
