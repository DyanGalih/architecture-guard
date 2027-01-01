import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { getRevision, resolveEvidenceFile, resolveEvidenceRoot } from '../capture-evidence.mjs';
import { evaluateEvidence, hasValidBaselineEvidence } from '../evidence-guard.mjs';
import { createStaticServer } from '../server.mjs';

const e2eDir = path.dirname(fileURLToPath(import.meta.url));

const ROUTES = [
  '/',
  '/agent-loops.html',
  '/engineering-assurance.html',
  '/engineering-intelligence.html',
  '/ecosystem.html',
  '/governance-delivery.html',
];

const REQUIRED_TOKENS = [
  '--bg-page',
  '--bg-surface',
  '--bg-surface-elevated',
  '--bg-section',
  '--text-primary',
  '--text-secondary',
  '--text-muted',
  '--text-strong',
  '--text-body-role',
  '--border-color',
  '--card-bg',
  '--nav-bg',
  '--accent-primary',
  '--accent-secondary',
  '--accent-purple',
  '--status-success',
  '--focus-ring',
  '--font-display',
  '--font-section',
  '--font-card',
];

function readVisibleThemeControlCount() {
  return [...document.querySelectorAll('#theme-toggle-btn, #theme-toggle-btn-mobile')]
    .filter((element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.visibility !== 'hidden' && style.display !== 'none' && rect.width > 0 && rect.height > 0;
    }).length;
}

function readSemanticTokens(tokens) {
  const style = getComputedStyle(document.documentElement);
  return Object.fromEntries(tokens.map((token) => [token, style.getPropertyValue(token).trim()]));
}

function auditSemanticTokens(tokens, pageName) {
  const missing = REQUIRED_TOKENS.filter((token) => !tokens[token]);
  if (missing.length) throw new Error(`[DESIGN-01] ${pageName} is missing semantic tokens: ${missing.join(', ')}`);
}

function auditThemeControls(visibleCount, viewportWidth) {
  if (visibleCount !== 1) {
    throw new Error(`[DESIGN-02] expected exactly one visible theme control at ${viewportWidth}px, found ${visibleCount}`);
  }
}

function auditHorizontalOverflow(scrollWidth, clientWidth, pageName) {
  if (scrollWidth > clientWidth + 1) {
    throw new Error(`[DESIGN-06] unintended horizontal overflow on ${pageName}: ${scrollWidth}px > ${clientWidth}px`);
  }
}

function auditHeadingHierarchy(levels, pageName) {
  if (levels.length === 0 || levels[0] !== 1) {
    throw new Error(`[DESIGN-03] ${pageName} must start its heading outline with h1`);
  }
  for (let index = 1; index < levels.length; index += 1) {
    const previous = levels[index - 1];
    const current = levels[index];
    if (current > previous + 1) {
      throw new Error(`[DESIGN-03] ${pageName} skips heading level h${previous} -> h${current}`);
    }
  }
}

async function waitForSharedLayout(page) {
  await expect(page.locator('#ag-shared-header header')).toBeAttached();
  await expect(page.locator('#mobile-menu-btn')).toBeAttached();
}

async function readHeadingLevels(page) {
  return page.locator('h1, h2, h3, h4, h5, h6').evaluateAll((elements) => elements.map((element) => Number(element.tagName.slice(1))));
}

test('S1 semantic theme tokens and theme control', async ({ page }) => {
  await page.goto('/');
  await waitForSharedLayout(page);
  await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);

  for (const route of ROUTES) {
    await page.evaluate(() => localStorage.setItem('ag-theme', 'light'));
    await page.goto(route);
    await waitForSharedLayout(page);

    const lightTokens = await page.evaluate(readSemanticTokens, REQUIRED_TOKENS);
    auditSemanticTokens(lightTokens, `${route} (light)`);
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
    assert.equal(await page.evaluate(readVisibleThemeControlCount), 1, `${route} must expose one theme control`);

    const visibleThemeButton = page.locator('#theme-toggle-btn:visible, #theme-toggle-btn-mobile:visible');
    await expect(visibleThemeButton).toHaveCount(1);
    await expect(visibleThemeButton).toHaveAttribute('aria-pressed', 'false');
    await visibleThemeButton.click();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await expect(visibleThemeButton).toHaveAttribute('aria-pressed', 'true');

    const darkTokens = await page.evaluate(readSemanticTokens, REQUIRED_TOKENS);
    auditSemanticTokens(darkTokens, `${route} (dark)`);
    assert.notEqual(darkTokens['--bg-page'], lightTokens['--bg-page'], `${route} must change page surface between themes`);
    assert.notEqual(darkTokens['--text-primary'], lightTokens['--text-primary'], `${route} must change text role between themes`);

    await page.reload();
    await waitForSharedLayout(page);
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await expect(page.locator('#theme-toggle-btn:visible, #theme-toggle-btn-mobile:visible')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#theme-toggle-icon:visible, #theme-toggle-icon-mobile:visible')).toHaveAttribute('aria-hidden', 'true');
  }

  await page.evaluate(() => localStorage.setItem('ag-theme', 'light'));
  for (const width of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await waitForSharedLayout(page);
    const count = await page.evaluate(readVisibleThemeControlCount);
    auditThemeControls(count, width);
    await expect(page.locator('#theme-toggle-btn:visible, #theme-toggle-btn-mobile:visible')).toHaveCount(1);
  }
});

test('S2 negative token, control, and overflow guards', async ({ page }) => {
  assert.throws(() => auditSemanticTokens({ '--bg-page': '#fff' }, 'missing-token-fixture'), /DESIGN-01/);
  assert.throws(() => auditThemeControls(2, 768), /DESIGN-02/);
  assert.throws(() => auditHorizontalOverflow(900, 375, 'overflow-fixture'), /DESIGN-06/);

  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ROUTES) {
      await page.goto(route);
      await waitForSharedLayout(page);
      const audit = await page.evaluate(() => ({
        controls: [...document.querySelectorAll('#theme-toggle-btn, #theme-toggle-btn-mobile')].filter((element) => {
          const style = getComputedStyle(element);
          const rect = element.getBoundingClientRect();
          return style.visibility !== 'hidden' && style.display !== 'none' && rect.width > 0 && rect.height > 0;
        }).length,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      auditThemeControls(audit.controls, width);
      auditHorizontalOverflow(audit.scrollWidth, audit.clientWidth, `${route} @ ${width}px`);
    }
  }

  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/agent-loops.html');
  await waitForSharedLayout(page);
  for (const label of ['Agent loop comparison table', 'Convergence loop diagram']) {
    const region = page.getByRole('region', { name: label });
    await expect(region).toBeVisible();
    await expect(region).toHaveAttribute('tabindex', '0');
    const scrollable = await region.evaluate((element) => element.scrollWidth > element.clientWidth);
    assert.equal(scrollable, true, `${label} should be an explicit scroll region at mobile width`);
  }
});

test('S3 typography hierarchy, section differentiation, and content preservation', async ({ page }) => {
  for (const route of ROUTES) {
    await page.goto(route);
    await waitForSharedLayout(page);

    const levels = await readHeadingLevels(page);
    auditHeadingHierarchy(levels, route);

    const typography = await page.evaluate(() => {
      const fontSize = (selector) => {
        const element = document.querySelector(selector);
        return element ? parseFloat(getComputedStyle(element).fontSize) : 0;
      };
      const sections = [...document.querySelectorAll('main > section')];
      const secondSection = sections[1];
      return {
        h1: fontSize('h1'),
        h2: fontSize('h2'),
        h3: fontSize('h3'),
        p: fontSize('main p'),
        sectionCount: sections.length,
        secondSectionBorderTop: secondSection ? getComputedStyle(secondSection).borderTopStyle : 'none',
        semanticRoleUses: document.querySelectorAll('.text-strong, .text-body-role, .text-muted-role, .accent-text, .accent-secondary, .accent-purple, .status-success').length,
        icons: [...document.querySelectorAll('i[class*="fa-"]')].map((icon) => ({
          hidden: icon.getAttribute('aria-hidden'),
          className: icon.className,
        })),
        logoAlt: document.querySelector('header img')?.getAttribute('alt') || '',
        bodyText: document.body.innerText,
      };
    });

    assert.ok(typography.h1 > typography.h2, `${route} h1 should be larger than h2`);
    if (typography.h3 > 0) {
      assert.ok(typography.h2 > typography.h3, `${route} h2 should be larger than h3`);
      assert.ok(typography.h3 > typography.p, `${route} h3 should be larger than body copy`);
    } else {
      assert.ok(typography.h2 > typography.p, `${route} h2 should be larger than body copy`);
    }
    assert.ok(typography.sectionCount >= 1, `${route} should have main sections`);
    if (typography.sectionCount > 1) assert.equal(typography.secondSectionBorderTop, 'solid', `${route} sections should be visually separated`);
    assert.ok(typography.semanticRoleUses > 0, `${route} should consume semantic role classes`);
    assert.ok(typography.icons.length > 0, `${route} should render existing iconography`);
    assert.equal(typography.icons.filter((icon) => icon.hidden !== 'true').length, 0, `${route} has decorative icons without aria-hidden="true"`);
    assert.ok(typography.logoAlt.length > 0, `${route} logo needs descriptive alt text`);
    assert.match(typography.bodyText, /v3\.23\.0/, `${route} should preserve version reference`);
    assert.match(typography.bodyText, /Architecture Guard/, `${route} should preserve project identity`);
  }

  await page.goto('/');
  await waitForSharedLayout(page);
  await expect(page.getByText('Latest Release v3.23.0: Senior Tester, Release & Repository Operations')).toBeVisible();
  await expect(page.locator('body')).toContainText('Whole-Codebase Audit');
  await expect(page.locator('body')).toContainText('ag-governed-test');
});

test('S4 accessibility and interaction failure paths', async ({ page }) => {
  await page.goto('/');
  await waitForSharedLayout(page);

  await expect(page.locator('main#main-content')).toBeVisible();
  await page.keyboard.press('Tab');
  const skipLinkFocused = await page.evaluate(() => {
    const active = document.activeElement;
    if (!active || !active.classList.contains('skip-link')) return null;
    const style = getComputedStyle(active);
    return { href: active.getAttribute('href'), outlineStyle: style.outlineStyle, outlineWidth: parseFloat(style.outlineWidth) };
  });
  assert.ok(skipLinkFocused, 'first Tab should focus the skip link');
  assert.equal(skipLinkFocused.href, '#main-content');
  assert.equal(skipLinkFocused.outlineStyle, 'solid');
  assert.ok(skipLinkFocused.outlineWidth >= 2);

  const getStartedTrigger = page.locator('button[onclick="openModal()"]:visible').first();
  await getStartedTrigger.click();
  const getStartedModal = page.locator('#get-started-modal');
  await expect(getStartedModal).toBeVisible();
  await expect(getStartedModal).toHaveAttribute('role', 'dialog');
  await expect(getStartedModal).toHaveAttribute('aria-modal', 'true');
  await expect(getStartedModal).toHaveAttribute('aria-labelledby', 'get-started-title');
  await expect(getStartedModal.locator('button[aria-label="Close Modal"]')).toBeFocused();
  const getStartedFocusCycle = await getStartedModal.evaluate((modal) => {
    const focusable = [...modal.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')];
    focusable[focusable.length - 1].focus();
    return focusable[0].getAttribute('aria-label') || focusable[0].textContent.trim();
  });
  assert.ok(getStartedFocusCycle.length > 0);
  await page.keyboard.press('Tab');
  await expect(getStartedModal.locator('button[aria-label="Close Modal"]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(getStartedModal).toBeHidden();
  await expect(getStartedTrigger).toBeFocused();

  const docsTrigger = page.locator('[onclick*="openDocsModal()"]:visible').first();
  await docsTrigger.click();
  const docsModal = page.locator('#docs-modal');
  await expect(docsModal).toBeVisible();
  await expect(docsModal).toHaveAttribute('role', 'dialog');
  await expect(docsModal).toHaveAttribute('aria-modal', 'true');
  await expect(docsModal).toHaveAttribute('aria-labelledby', 'docs-title');
  await expect(docsModal.locator('button[aria-label="Close Documentation Modal"]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(docsModal).toBeHidden();
  await expect(docsTrigger).toBeFocused();

  await page.evaluate(() => window.showToast('Accessibility check complete'));
  const toast = page.locator('#toast');
  await expect(toast).toBeVisible();
  await expect(toast).toHaveAttribute('role', 'status');
  await expect(toast).toHaveAttribute('aria-live', 'polite');
  await expect(toast).toContainText('Accessibility check complete');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const motion = await page.evaluate(() => ({
    scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
    bodyTransition: getComputedStyle(document.body).transitionDuration,
  }));
  assert.equal(motion.scrollBehavior, 'auto');
  const durations = motion.bodyTransition.split(',').map((value) => parseFloat(value));
  assert.ok(durations.every((value) => value < 0.01), `reduced motion should suppress transitions, got ${motion.bodyTransition}`);

  const iconSemantics = await page.locator('i[class*="fa-"]').evaluateAll((icons) => icons.map((icon) => icon.getAttribute('aria-hidden')));
  assert.ok(iconSemantics.length > 0);
  assert.equal(iconSemantics.filter((value) => value !== 'true').length, 0);
  const iconOnlyButtons = await page.locator('button:has(i[class*="fa-"])').evaluateAll((buttons) => buttons.map((button) => ({
    label: button.getAttribute('aria-label') || button.textContent.trim(),
  })));
  assert.ok(iconOnlyButtons.every((button) => button.label.length > 0), 'icon controls need accessible labels');

  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/');
  await waitForSharedLayout(page);
  const menuButton = page.locator('#mobile-menu-btn');
  const mobileMenu = page.locator('#mobile-menu');
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
  await expect(menuButton).toHaveAttribute('aria-controls', 'mobile-menu');
  await expect(mobileMenu).toBeHidden();
  await menuButton.click();
  await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
  await expect(mobileMenu).toBeVisible();
  await expect(mobileMenu).toHaveAttribute('role', 'navigation');
  await page.keyboard.press('Escape');
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
  await expect(mobileMenu).toBeHidden();
  await expect(menuButton).toBeFocused();
  await menuButton.click();
  await mobileMenu.locator('a[href="#overview"]').click();
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
  await expect(mobileMenu).toBeHidden();
});

function createCompleteManifest(overrides = {}) {
  const viewports = [
    { name: 'mobile', width: 375, height: 812 },
    { name: 'tablet', width: 768, height: 1024 },
    { name: 'desktop', width: 1440, height: 900 },
  ];
  const themes = ['light', 'dark'];
  const routes = ['/'];
  const entries = routes.flatMap((route) => themes.flatMap((theme) => viewports.map((viewport) => ({
    route,
    theme,
    viewport: viewport.name,
    path: `after/index-${theme}-${viewport.name}.png`,
  }))));
  return {
    label: 'after',
    target: 'http://127.0.0.1:4174',
    revision: 'abc123',
    targetDigest: 'a'.repeat(64),
    routes,
    viewports,
    themes,
    method: 'playwright-screenshot-local',
    capturedAt: '2026-12-27T00:00:00.000Z',
    entries,
    ...overrides,
  };
}

test('S4 mobile modal focus restoration falls back to visible menu control', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/');
  await waitForSharedLayout(page);
  const menuButton = page.locator('#mobile-menu-btn');
  const mobileMenu = page.locator('#mobile-menu');
  const docsModal = page.locator('#docs-modal');
  const getStartedModal = page.locator('#get-started-modal');

  await menuButton.click();
  await expect(mobileMenu).toBeVisible();
  await mobileMenu.locator('a[onclick*="openDocsModal()"]').click();
  await expect(docsModal).toBeVisible();
  await expect(mobileMenu).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(docsModal).toBeHidden();
  await expect(menuButton).toBeFocused();

  await menuButton.click();
  await expect(mobileMenu).toBeVisible();
  await mobileMenu.locator('button[onclick="openModal()"]').click();
  await expect(getStartedModal).toBeVisible();
  await expect(mobileMenu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(getStartedModal).toBeHidden();
  await expect(mobileMenu).toBeHidden();
  await expect(menuButton).toBeFocused();
});

test('S5 verification unavailable guard and bound target', async ({ request }) => {
  const completeManifest = createCompleteManifest();
  const targetDigest = completeManifest.targetDigest;
  assert.deepEqual(evaluateEvidence({
    toolingAvailable: false,
    targetReady: true,
    baselinePresent: true,
    manifest: completeManifest,
    expectedRevision: 'abc123',
    expectedTargetDigest: targetDigest,
  }), { status: 'Unmet', reason: 'Required Playwright/browser tooling is unavailable' });
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: false, baselinePresent: true, manifest: completeManifest }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: false, manifest: completeManifest }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: completeManifest, expectedRevision: 'different', expectedTargetDigest: targetDigest }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: { ...completeManifest, entries: [] }, expectedRevision: 'abc123', expectedTargetDigest: targetDigest }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: { ...completeManifest, revision: 'unknown' }, expectedRevision: 'unknown', expectedTargetDigest: targetDigest }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: completeManifest, expectedRevision: 'unknown', expectedTargetDigest: targetDigest }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: completeManifest, expectedRevision: 'abc123', expectedTargetDigest: 'b'.repeat(64) }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: completeManifest, expectedRevision: 'abc123' }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: { ...completeManifest, entries: completeManifest.entries.slice(1) }, expectedRevision: 'abc123', expectedTargetDigest: targetDigest }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: { ...completeManifest, revision: '   ' }, expectedRevision: 'abc123', expectedTargetDigest: targetDigest }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: { ...completeManifest, revision: 123 }, expectedRevision: 'abc123', expectedTargetDigest: targetDigest }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: { ...completeManifest, revision: 'UNKNOWN' }, expectedRevision: 'UNKNOWN', expectedTargetDigest: targetDigest }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: completeManifest, expectedRevision: '   ', expectedTargetDigest: targetDigest }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: completeManifest, expectedRevision: 'abc123', expectedTargetDigest: 'not-a-digest' }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: { ...completeManifest, targetDigest: 'not-a-digest' }, expectedRevision: 'abc123', expectedTargetDigest: targetDigest }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: { ...completeManifest, routes: [] }, expectedRevision: 'abc123', expectedTargetDigest: targetDigest }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: { ...completeManifest, themes: 'light' }, expectedRevision: 'abc123', expectedTargetDigest: targetDigest }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: { ...completeManifest, viewports: [{}] }, expectedRevision: 'abc123', expectedTargetDigest: targetDigest }).status, 'Unmet');
  const missingTargetManifest = { ...completeManifest };
  delete missingTargetManifest.target;
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: missingTargetManifest, expectedRevision: 'abc123', expectedTargetDigest: targetDigest }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: completeManifest, expectedRevision: undefined, expectedTargetDigest: targetDigest }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: completeManifest, expectedRevision: 'abc123', expectedTargetDigest: targetDigest }).status, 'Pass');

  const response = await request.get('/');
  assert.equal(response.status(), 200);
  const body = await response.text();
  assert.match(body, /Architecture Guard/);
});

function createEvidenceFixture(prefix) {
  const evidenceRoot = path.join(e2eDir, '..', 'evidence');
  fs.mkdirSync(evidenceRoot, { recursive: true });
  return fs.mkdtempSync(path.join(evidenceRoot, prefix));
}

test('baseline evidence requires a valid manifest and contained captures', () => {
  const fixture = createEvidenceFixture('baseline-test-');
  const outside = createEvidenceFixture('baseline-outside-');
  try {
    const before = path.join(fixture, 'e2e', 'evidence', 'before');
    fs.mkdirSync(before, { recursive: true });
    const manifestPath = path.join(before, 'manifest.json');
    const capture = path.join(before, 'index-light-mobile.png');
    const manifest = {
      label: 'before',
      target: 'http://127.0.0.1:4174',
      revision: 'abc123',
      targetDigest: 'a'.repeat(64),
      routes: ['/index.html'],
      viewports: [{ name: 'mobile', width: 375, height: 812 }],
      themes: ['light'],
      method: 'playwright-screenshot-local',
      capturedAt: '2026-12-27T00:00:00.000Z',
      entries: [{ route: '/index.html', theme: 'light', viewport: 'mobile', path: 'e2e/evidence/before/index-light-mobile.png' }],
    };

    assert.equal(hasValidBaselineEvidence(fixture), false, 'missing manifest must be invalid');
    fs.writeFileSync(manifestPath, '');
    assert.equal(hasValidBaselineEvidence(fixture), false, 'empty manifest must be invalid');
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    assert.equal(hasValidBaselineEvidence(fixture), false, 'missing capture must be invalid');
    fs.writeFileSync(capture, 'png');
    assert.equal(hasValidBaselineEvidence(fixture), true, 'valid manifest and capture must pass');
    manifest.entries = [{ ...manifest.entries[0], path: 'package.json' }];
    fs.writeFileSync(path.join(fixture, 'package.json'), 'outside');
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    assert.equal(hasValidBaselineEvidence(fixture), false, 'capture outside baseline directory must be rejected');
    manifest.entries = [{ route: '/index.html', theme: 'light', viewport: 'mobile', path: 'e2e/evidence/before/index-light-mobile.png' }];
    fs.writeFileSync(manifestPath, JSON.stringify({ ...manifest, label: 'after' }));
    assert.equal(hasValidBaselineEvidence(fixture), false, 'non-before baseline manifest must be rejected');
    fs.rmSync(manifestPath);
    const outsideManifest = path.join(outside, 'manifest.json');
    fs.writeFileSync(outsideManifest, JSON.stringify(manifest));
    fs.symlinkSync(outsideManifest, manifestPath);
    assert.equal(hasValidBaselineEvidence(fixture), false, 'symlinked baseline manifest must be rejected');

    const outsideBefore = path.join(outside, 'e2e', 'evidence', 'before');
    fs.mkdirSync(outsideBefore, { recursive: true });
    fs.writeFileSync(path.join(outsideBefore, 'manifest.json'), JSON.stringify(manifest));
    fs.writeFileSync(path.join(outsideBefore, 'index-light-mobile.png'), 'png');
    fs.rmSync(path.join(fixture, 'e2e', 'evidence', 'before'), { recursive: true, force: true });
    fs.symlinkSync(outsideBefore, path.join(fixture, 'e2e', 'evidence', 'before'));
    assert.equal(hasValidBaselineEvidence(fixture), false, 'symlinked baseline root outside worktree must be rejected');
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});

test('evidence output root rejects symlink and worktree-root escapes', () => {
  const fixture = createEvidenceFixture('evidence-root-test-');
  const outside = createEvidenceFixture('evidence-root-outside-');
  try {
    const worktree = fs.realpathSync(fixture);
    assert.equal(
      resolveEvidenceRoot(worktree, path.join(worktree, 'e2e', 'evidence', 'after')),
      path.join(worktree, 'e2e', 'evidence', 'after'),
    );
    assert.throws(() => resolveEvidenceRoot(worktree, worktree));
    assert.throws(() => resolveEvidenceRoot(worktree, path.join(worktree, 'e2e', 'evidence', '.git')));
    const afterRoot = path.join(worktree, 'e2e', 'evidence', 'after');
    fs.mkdirSync(afterRoot, { recursive: true });
    const safeOutput = path.join(afterRoot, 'ok.png');
    assert.equal(resolveEvidenceFile(afterRoot, safeOutput), safeOutput);
    const outsideFile = path.join(outside, 'outside.json');
    fs.writeFileSync(outsideFile, '{}');
    fs.symlinkSync(outsideFile, path.join(afterRoot, 'manifest.json'));
    assert.throws(() => resolveEvidenceFile(afterRoot, path.join(afterRoot, 'manifest.json')));
    fs.rmSync(path.join(worktree, 'e2e', 'evidence'), { recursive: true, force: true });
    fs.mkdirSync(path.join(worktree, 'e2e'), { recursive: true });
    fs.symlinkSync(outside, path.join(worktree, 'e2e', 'evidence'));
    assert.throws(() => resolveEvidenceRoot(worktree, path.join(worktree, 'e2e', 'evidence', 'after')));
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});

test('dirty revision identity includes the landing target digest', () => {
  const fixture = createEvidenceFixture('revision-test-');
  try {
    execFileSync('git', ['init', '-q'], { cwd: fixture });
    execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: fixture });
    execFileSync('git', ['config', 'user.name', 'Test User'], { cwd: fixture });
    fs.mkdirSync(path.join(fixture, 'landing'));
    fs.writeFileSync(path.join(fixture, 'landing', 'index.html'), 'first');
    execFileSync('git', ['add', '.'], { cwd: fixture });
    execFileSync('git', ['commit', '-qm', 'initial'], { cwd: fixture });
    fs.writeFileSync(path.join(fixture, 'landing', 'index.html'), 'second');
    const first = getRevision(fixture, 'a'.repeat(64));
    const second = getRevision(fixture, 'b'.repeat(64));
    assert.match(first, /-dirty-aaaaaaaaaaaa$/);
    assert.match(second, /-dirty-bbbbbbbbbbbb$/);
    assert.notEqual(first, second);
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
});

test('capture-evidence fails with Unmet when revision discovery fails', () => {
  const fixture = createEvidenceFixture('capture-test-');
  try {
    fs.mkdirSync(path.join(fixture, 'landing'), { recursive: true });
    fs.writeFileSync(path.join(fixture, '.gitignore'), 'e2e/evidence/\n');
    fs.writeFileSync(path.join(fixture, 'landing', 'index.html'), '<!doctype html>\n');
    const captureScript = path.join(e2eDir, '..', 'capture-evidence.mjs');
    let failure;
    try {
      execFileSync(process.execPath, [captureScript, 'after'], {
        cwd: fixture,
        env: {
          ...process.env,
          WORKTREE: fixture,
          EVIDENCE_DIR: path.join(fixture, 'e2e', 'evidence', 'after'),
          GIT_DIR: path.join(fixture, 'missing-git-dir'),
        },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      failure = error;
    }
    assert.ok(failure, 'capture-evidence must fail when Git revision discovery fails');
    assert.equal(failure.status, 1);
    assert.match(`${failure.stdout}${failure.stderr}`, /Unmet: Revision discovery failed/);
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
});

test('local static server rejects malformed paths and out-of-root symlinks', async () => {
  const fixture = createEvidenceFixture('server-test-');
  const root = path.join(fixture, 'root');
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'index.html'), '<!doctype html><title>ok</title>');
  const outside = path.join(fixture, 'outside.txt');
  fs.writeFileSync(outside, 'outside');
  if (process.platform !== 'win32') {
    fs.symlinkSync(path.join(root, 'index.html'), path.join(root, 'internal-link.txt'));
    fs.symlinkSync(outside, path.join(root, 'external-link.txt'));
  }
  const server = createStaticServer(root);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const get = (pathname) => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: pathname, method: 'GET', agent: false }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('error', reject);
    req.end();
  });
  try {
    assert.equal((await get('/%00')).status, 400);
    assert.equal((await get('/%zz')).status, 400);
    const index = await get('/');
    assert.equal(index.status, 200);
    assert.match(index.body, /<title>ok<\/title>/);
    if (process.platform !== 'win32') {
      assert.equal((await get('/external-link.txt')).status, 403);
      assert.equal((await get('/internal-link.txt')).status, 200);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(fixture, { recursive: true, force: true });
  }
});
