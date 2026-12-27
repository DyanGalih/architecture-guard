import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { createStaticServer } from './server.mjs';
import { evaluateEvidence } from './evidence-guard.mjs';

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

function getRevision(worktree) {
  try {
    const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: worktree, encoding: 'utf8' }).trim();
    const dirty = execFileSync('git', ['status', '--porcelain'], { cwd: worktree, encoding: 'utf8' }).trim().length > 0;
    return dirty ? `${sha}-dirty` : sha;
  } catch {
    return 'unknown';
  }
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
  const worktree = path.resolve(process.env.WORKTREE || process.cwd());
  const evidenceRoot = path.resolve(process.env.EVIDENCE_DIR || path.join(worktree, 'e2e', 'evidence', label));
  const relativeEvidence = path.relative(worktree, evidenceRoot);
  if (relativeEvidence.startsWith('..') || path.isAbsolute(relativeEvidence)) {
    throw new Error(`Evidence directory must stay inside the approved worktree: ${evidenceRoot}`);
  }
  if (!fs.existsSync(path.join(worktree, '.gitignore')) || !fs.readFileSync(path.join(worktree, '.gitignore'), 'utf8').includes('e2e/evidence/')) {
    throw new Error('Unmet: e2e/evidence/ must be ignored before writing evidence');
  }
  const landingRoot = path.join(worktree, 'landing');
  if (!fs.existsSync(path.join(landingRoot, 'index.html'))) throw new Error(`Unmet: landing target unavailable at ${landingRoot}`);

  const revision = getRevision(worktree);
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
          await page.screenshot({ path: file, fullPage: false });
          entries.push({ route: route.url, theme, viewport: viewport.name, path: path.relative(worktree, file) });
        }
        if (label === 'after' && viewport.name !== 'desktop') {
          const page = await context.newPage();
          await page.goto(`${target}/index.html`, { waitUntil: 'domcontentloaded' });
          await page.locator('#ag-shared-header header').waitFor({ state: 'attached' });
          await page.locator('#mobile-menu-btn').click();
          const menuFile = path.join(evidenceRoot, `index-mobile-menu-${theme}-${viewport.name}.png`);
          await page.screenshot({ path: menuFile, fullPage: false });
          entries.push({ route: '/index.html', state: 'mobile-menu-open', theme, viewport: viewport.name, path: path.relative(worktree, menuFile) });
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
      await page.screenshot({ path: modalFile, fullPage: false });
      entries.push({ route: '/index.html', state: 'get-started-modal-open', theme: 'light', viewport: 'desktop', path: path.relative(worktree, modalFile) });
      await page.keyboard.press('Escape');
      await page.locator('[onclick*="openDocsModal()"]:visible').first().click();
      const docsFile = path.join(evidenceRoot, 'index-docs-modal-light-desktop.png');
      await page.screenshot({ path: docsFile, fullPage: false });
      entries.push({ route: '/index.html', state: 'docs-modal-open', theme: 'light', viewport: 'desktop', path: path.relative(worktree, docsFile) });
      await context.close();
    }
    const manifest = {
      label,
      target: `${target} (local static landing/)`,
      revision,
      targetDigest: hashLandingTarget(landingRoot),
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
    fs.writeFileSync(path.join(evidenceRoot, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    const verdict = evaluateEvidence({
      toolingAvailable: true,
      targetReady: true,
      baselinePresent: label === 'after' ? fs.existsSync(path.join(worktree, 'e2e', 'evidence', 'before', 'manifest.json')) : true,
      manifest,
      expectedRevision: revision,
    });
    console.log(JSON.stringify({ verdict, manifestPath: path.join(evidenceRoot, 'manifest.json'), entries: entries.length }, null, 2));
  } finally {
    if (browser) await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((error) => {
  console.error(`Unmet: ${error.message}`);
  process.exitCode = 1;
});
