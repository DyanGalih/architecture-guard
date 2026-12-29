import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createStaticServer } from './server.mjs';
import { evaluateEvidence, hasValidBaselineEvidence } from './evidence-guard.mjs';

const ROUTES = [
  { name: 'index', url: '/index.html' },
  { name: 'agent-loops', url: '/agent-loops.html' },
  { name: 'engineering-assurance', url: '/engineering-assurance.html' },
  { name: 'engineering-intelligence', url: '/engineering-intelligence.html' },
  { name: 'ecosystem', url: '/ecosystem.html' },
  { name: 'governance-delivery', url: '/governance-delivery.html' },
];
const VIEWPORTS = [
  { name: 'mobile', width: 375, height: 812 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
];
const THEMES = ['light', 'dark'];

export function getRevision(worktree, targetDigest) {
  try {
    const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: worktree, encoding: 'utf8' }).trim();
    const dirty = execFileSync('git', ['status', '--porcelain'], { cwd: worktree, encoding: 'utf8' }).trim().length > 0;
    return dirty ? `${sha}-dirty-${targetDigest.slice(0, 12)}` : sha;
  } catch (error) {
    throw new Error(`Revision discovery failed for ${worktree}: ${error.message}`, { cause: error });
  }
}

function existingAncestor(target) {
  let current = target;
  const tail = [];
  while (true) {
    try {
      fs.lstatSync(current);
      return { ancestor: current, tail };
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      const parent = path.dirname(current);
      if (parent === current) throw error;
      tail.unshift(path.basename(current));
      current = parent;
    }
  }
}

function rejectExistingSymlink(target) {
  try {
    if (fs.lstatSync(target).isSymbolicLink()) throw new Error(`Evidence path must not be a symbolic link: ${target}`);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

export function resolveEvidenceRoot(worktree, evidenceRootInput) {
  const realWorktree = fs.realpathSync(worktree);
  const allowedRoot = path.join(realWorktree, 'e2e', 'evidence');
  const evidenceRoot = path.resolve(evidenceRootInput);
  const lexicalRelative = path.relative(allowedRoot, evidenceRoot);
  if (!lexicalRelative
    || lexicalRelative === '..'
    || lexicalRelative.startsWith(`..${path.sep}`)
    || path.isAbsolute(lexicalRelative)
    || lexicalRelative.split(path.sep).some((part) => part === '' || part === '.' || part === '..' || part === '.git')) {
    throw new Error(`Evidence directory must stay inside ${allowedRoot}: ${evidenceRoot}`);
  }
  rejectExistingSymlink(allowedRoot);
  rejectExistingSymlink(evidenceRoot);
  const { ancestor, tail } = existingAncestor(evidenceRoot);
  const realEvidenceRoot = path.join(fs.realpathSync(ancestor), ...tail);
  const realRelative = path.relative(allowedRoot, realEvidenceRoot);
  if (!realRelative
    || realRelative === '..'
    || realRelative.startsWith(`..${path.sep}`)
    || path.isAbsolute(realRelative)) {
    throw new Error(`Evidence directory must stay inside ${allowedRoot}: ${evidenceRoot}`);
  }
  return realEvidenceRoot;
}

export function resolveEvidenceFile(evidenceRoot, file) {
  const root = path.resolve(evidenceRoot);
  const resolved = path.resolve(file);
  const relative = path.relative(root, resolved);
  if (!relative
    || relative === '..'
    || relative.startsWith(`..${path.sep}`)
    || path.isAbsolute(relative)
    || relative.split(path.sep).some((part) => part === '' || part === '.' || part === '..' || part === '.git')) {
    throw new Error(`Evidence file must stay inside ${root}: ${resolved}`);
  }
  if (fs.realpathSync(root) !== root) throw new Error(`Evidence root must not be a symbolic link: ${root}`);
  const parentRelative = path.relative(root, fs.realpathSync(path.dirname(resolved)));
  if (parentRelative === '..' || parentRelative.startsWith(`..${path.sep}`) || path.isAbsolute(parentRelative)) {
    throw new Error(`Evidence parent must stay inside ${root}: ${resolved}`);
  }
  rejectExistingSymlink(resolved);
  return resolved;
}

function hashLandingTarget(landingRoot) {
  const hash = createHash('sha256');
  const files = [];
  const walk = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(full);
      else files.push(full);
    }
  };
  walk(landingRoot);
  for (const file of files) {
    hash.update(path.relative(landingRoot, file).replace(/\\/g, '/'));
    hash.update('\0');
    hash.update(fs.readFileSync(file));
    hash.update('\0');
  }
  return hash.digest('hex');
}

async function main() {
  const label = process.argv[2] || 'after';
  if (!['before', 'after'].includes(label)) throw new Error('Usage: node capture-evidence.mjs <before|after> [evidence-root]');
  const worktree = fs.realpathSync(path.resolve(process.env.WORKTREE || process.cwd()));
  const evidenceInput = process.env.EVIDENCE_DIR
    ? path.resolve(process.env.EVIDENCE_DIR)
    : path.join(worktree, 'e2e', 'evidence', label);
  const evidenceRoot = resolveEvidenceRoot(worktree, evidenceInput);
  if (!fs.existsSync(path.join(worktree, '.gitignore')) || !fs.readFileSync(path.join(worktree, '.gitignore'), 'utf8').includes('e2e/evidence/')) {
    throw new Error('Unmet: e2e/evidence/ must be ignored before writing evidence');
  }
  const landingRoot = path.join(worktree, 'landing');
  if (!fs.existsSync(path.join(landingRoot, 'index.html'))) throw new Error(`Unmet: landing target unavailable at ${landingRoot}`);

  const targetDigest = hashLandingTarget(landingRoot);
  const revision = getRevision(worktree, targetDigest);
  const server = createStaticServer(landingRoot);
  const port = Number(process.env.PORT || 4175);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  const target = `http://127.0.0.1:${port}`;
  let browser;
  const entries = [];
  const errors = [];
  try {
    browser = await chromium.launch({ headless: true });
    for (const theme of THEMES) {
      for (const viewport of VIEWPORTS) {
        const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, colorScheme: theme });
        await context.addInitScript((value) => localStorage.setItem('ag-theme', value), theme);
        const page = await context.newPage();
        page.on('pageerror', (error) => errors.push(`${theme}/${viewport.name}: ${error.message}`));
        for (const route of ROUTES) {
          await page.goto(`${target}${route.url}`, { waitUntil: 'domcontentloaded' });
          await page.locator('#ag-shared-header header').waitFor({ state: 'attached' });
          await page.evaluate((value) => {
            if (value === 'dark') document.documentElement.classList.add('dark');
            else document.documentElement.classList.remove('dark');
          }, theme);
          const file = path.join(evidenceRoot, `${route.name}-${theme}-${viewport.name}.png`);
          fs.mkdirSync(path.dirname(file), { recursive: true });
          const safeFile = resolveEvidenceFile(evidenceRoot, file);
          await page.screenshot({ path: safeFile, fullPage: false });
          entries.push({ route: route.url, theme, viewport: viewport.name, path: path.relative(worktree, safeFile) });
        }
        if (label === 'after' && viewport.name !== 'desktop') {
          const page = await context.newPage();
          await page.goto(`${target}/index.html`, { waitUntil: 'domcontentloaded' });
          await page.locator('#ag-shared-header header').waitFor({ state: 'attached' });
          await page.locator('#mobile-menu-btn').click();
          const menuFile = path.join(evidenceRoot, `index-mobile-menu-${theme}-${viewport.name}.png`);
          fs.mkdirSync(path.dirname(menuFile), { recursive: true });
          const safeMenuFile = resolveEvidenceFile(evidenceRoot, menuFile);
          await page.screenshot({ path: safeMenuFile, fullPage: false });
          entries.push({ route: '/index.html', state: 'mobile-menu-open', theme, viewport: viewport.name, path: path.relative(worktree, safeMenuFile) });
          await page.close();
        }
        await context.close();
      }
    }
    if (label === 'after') {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await context.addInitScript(() => localStorage.setItem('ag-theme', 'light'));
      const page = await context.newPage();
      await page.goto(`${target}/index.html`, { waitUntil: 'domcontentloaded' });
      await page.locator('#ag-shared-header header').waitFor({ state: 'attached' });
      await page.locator('button[onclick="openModal()"]:visible').first().click();
      const modalFile = path.join(evidenceRoot, 'index-get-started-modal-light-desktop.png');
      fs.mkdirSync(path.dirname(modalFile), { recursive: true });
      const safeModalFile = resolveEvidenceFile(evidenceRoot, modalFile);
      await page.screenshot({ path: safeModalFile, fullPage: false });
      entries.push({ route: '/index.html', state: 'get-started-modal-open', theme: 'light', viewport: 'desktop', path: path.relative(worktree, safeModalFile) });
      await page.keyboard.press('Escape');
      await page.locator('[onclick*="openDocsModal()"]:visible').first().click();
      const docsFile = path.join(evidenceRoot, 'index-docs-modal-light-desktop.png');
      fs.mkdirSync(path.dirname(docsFile), { recursive: true });
      const safeDocsFile = resolveEvidenceFile(evidenceRoot, docsFile);
      await page.screenshot({ path: safeDocsFile, fullPage: false });
      entries.push({ route: '/index.html', state: 'docs-modal-open', theme: 'light', viewport: 'desktop', path: path.relative(worktree, safeDocsFile) });
      await context.close();
    }
    const manifest = {
      label,
      target: `${target} (local static landing/)`,
      revision,
      targetDigest,
      routes: ROUTES.map((route) => route.url),
      viewports: VIEWPORTS,
      themes: THEMES,
      method: 'playwright-chromium-local-screenshots',
      capturedAt: new Date().toISOString(),
      limitations: [
        'Local static target only; external Tailwind/Font Awesome/Google Fonts CDNs and GitHub stars API may be unavailable or cached.',
        'Screenshots document rendered presentation and do not claim whole-WCAG conformance.',
        ...(errors.length ? [`Page errors observed: ${errors.join(' | ')}`] : []),
      ],
      entries,
    };
    const manifestFile = resolveEvidenceFile(evidenceRoot, path.join(evidenceRoot, 'manifest.json'));
    fs.writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
    const verdict = evaluateEvidence({
      toolingAvailable: true,
      targetReady: true,
      baselinePresent: label === 'after' ? hasValidBaselineEvidence(worktree) : true,
      manifest,
      expectedRevision: revision,
      expectedTargetDigest: targetDigest,
    });
    console.log(JSON.stringify({ verdict, manifestPath: manifestFile, entries: entries.length }, null, 2));
    if (verdict.status !== 'Pass') process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(`Unmet: ${error.message}`);
    process.exitCode = 1;
  });
}
