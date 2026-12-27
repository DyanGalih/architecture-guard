import assert from 'node:assert/strict';
import { test, expect } from '@playwright/test';
import { evaluateEvidence } from '../evidence-guard.mjs';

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
    assert.match(typography.bodyText, /v3\.21\.0/, `${route} should preserve version reference`);
    assert.match(typography.bodyText, /Architecture Guard/, `${route} should preserve project identity`);
  }

  await page.goto('/');
  await waitForSharedLayout(page);
  await expect(page.getByText('Latest Release v3.21.0: Senior Tester, Release & Repository Operations')).toBeVisible();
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

test('S5 verification unavailable guard and bound target', async ({ request }) => {
  const completeManifest = {
    target: 'http://127.0.0.1:4174',
    revision: 'abc123',
    routes: ROUTES,
    viewports: [{ name: 'mobile', width: 375 }, { name: 'tablet', width: 768 }, { name: 'desktop', width: 1440 }],
    themes: ['light', 'dark'],
    method: 'playwright-screenshot-local',
    capturedAt: '2026-12-27T00:00:00.000Z',
    entries: [{ path: 'after/index-light-desktop.png' }],
  };
  assert.deepEqual(evaluateEvidence({
    toolingAvailable: false,
    targetReady: true,
    baselinePresent: true,
    manifest: completeManifest,
    expectedRevision: 'abc123',
  }), { status: 'Unmet', reason: 'Required Playwright/browser tooling is unavailable' });
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: false, baselinePresent: true, manifest: completeManifest }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: false, manifest: completeManifest }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: completeManifest, expectedRevision: 'different' }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: { ...completeManifest, entries: [] } }).status, 'Unmet');
  assert.equal(evaluateEvidence({ toolingAvailable: true, targetReady: true, baselinePresent: true, manifest: completeManifest, expectedRevision: 'abc123' }).status, 'Pass');

  const response = await request.get('/');
  assert.equal(response.status(), 200);
  const body = await response.text();
  assert.match(body, /Architecture Guard/);
});
