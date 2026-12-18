# E2E Demo Helper

Reference contract and implementation for narrated local recordings. A project copies this into its own suite — for example `tests/support/demo.ts` — and owns the copy afterwards. It is **documentation, not runtime configuration**: the demo Playwright configuration is created in the owning application repository after write approval, and this engine repository never holds a runnable Playwright config.

## When it applies

The helper does nothing unless demo mode is on. Demo is one value of the existing local `evidence` setting, honored only under the `local` profile, and refused under `ci` by two guards: the generated demo configuration refuses to run when a CI signal is present, and **every exported overlay or pacing mutator below calls `assertDemoAllowed()` first**, so a project that bypasses one guard still aborts in the other. `ensureEvidenceDir` creates a folder only and is intentionally unguarded. The launcher calls `attestLocalTerminal()` and the workers call `assertDemoAllowed()` from this same module, so both read one exported `CI_INDICATORS` list rather than two copies that can drift apart. The launcher-side attestation is what closes an indicator-less host.

Narration text is **trusted author input only** — story keys, titles, and step text written in the test. Never pass page content, API responses, or raw ticket fields into these functions. The implementation still escapes structurally rather than trusting that rule, because the copy outlives the warning: nodes are built with `createElement` and `textContent`, never from an HTML string.

## Invariants the copy must keep

1. **CI guard** — a union of host indicators, not one variable.
2. **Terminal check** — `attestLocalTerminal()` aborts in the process that launches Playwright when no interactive terminal is present; it is never called from the config file or a fixture, and no environment flag replaces it.
3. **Inert overlays** — every injected node carries `pointer-events: none` and `aria-hidden="true"`, and its content renders inside a **closed** shadow root. `aria-hidden` alone is not enough: Playwright pierces shadow DOM by default and only closed roots are unreachable, so without it a caption such as "Order confirmed" is matchable by `getByText('Order confirmed')` and can satisfy the assertion it was meant to illustrate.
4. **Caption re-application** — navigation destroys injected DOM, so narration is replayed from module memory after every load, never re-read from the page. Replay state is held **per page and per scene**: a new scene clears its page's state, so an earlier scene's caption or summary can never reappear.
5. **Condition before pause** — a fixed pause is reachable only after the caller has awaited the element or state; it never substitutes for a readiness or settling wait.
6. **Name sanitization** — output path components carry no separator and no parent segment.
7. **Structural text only** — overlays are built from a fixed tag allow-list and `textContent`; no HTML string is ever parsed, and an unknown tag is dropped rather than created.


**Where each check runs.** Call `attestLocalTerminal()` in the process that starts Playwright — a demo launch script or an npm script — before the runner is invoked. Do **not** call it from the Playwright config file, a fixture, or a test: Playwright forks its runner and worker processes with `stdio: ['ignore', …]`, so `process.stdin.isTTY` is falsy there even during an interactive local run, and an attestation inside config evaluation aborts every legitimate demo before the first scene. Passing a boolean from the launcher to workers through an environment value is no substitute either, since any caller could claim locality; the launcher aborts before workers exist. Workers keep the CI-indicator check, which they can evaluate honestly. Never delete either branch: dropping the terminal check converts a missed recording into a CI capture.

A project may additionally write output with follow-refusing flags where its platform offers them. Canonical path checks still race a same-user symlink swap between verification and open; the engine cannot close that from here.

## Contract

| Function | Behavior when demo is off | Behavior when demo is on |
| --- | --- | --- |
| `intro(page, { key, title, points })` | returns immediately | clears that page's replay state, then shows the intro card: story key, title, one line per acceptance criterion |
| `caption(page, text)` | returns immediately | step caption, replayed after navigation |
| `highlight(target)` | returns immediately | outline on the element under test; call `caption` separately for the step text |
| `pointer(page, x, y, { click })` | returns immediately | drawn cursor with click ripple; headless video omits the real one |
| `beat()` | returns immediately, no timer started | pacing pause using the configured value, or an error if pacing was never configured |
| `outro(page, shown)` | returns immediately | summary card listing what the scene showed |
| `reattach(page)` | returns immediately | re-plays that page's current scene only, from module memory |

## Reference implementation

```ts
import { existsSync } from 'node:fs';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from '@playwright/test';

const CI_INDICATORS = ['CI', 'CONTINUOUS_INTEGRATION', 'BUILD_NUMBER', 'GITHUB_ACTIONS', 'GITLAB_CI', 'JENKINS_URL'];
const DEMO = process.env.E2E_DEMO === '1';
const CONFIGURED_PAUSE = process.env.E2E_DEMO_PAUSE ? Number(process.env.E2E_DEMO_PAUSE) : null;

export const demoEnabled = (): boolean => DEMO;

export function assertDemoAllowed(): void {
  if (!DEMO) return;
  if (CI_INDICATORS.some((name) => process.env[name])) throw new Error('demo mode is refused in CI');
}

/**
 * Terminal attestation runs in the process that launched the runner, not in a worker.
 * Call this from the demo launch script or npm script before starting Playwright. Workers
 * may not own a TTY even in an interactive local run, so checking there fails closed and
 * silently drops recordings. An environment variable is not a substitute: only this process
 * can observe the terminal.
 */
export function attestLocalTerminal(): void {
  if (!DEMO) return;
  if (!process.stdin.isTTY) throw new Error('demo mode needs an interactive terminal; run locally or drop E2E_DEMO');
}

type Block = { tag: 'strong' | 'p' | 'li'; text: string };
const overlays = new WeakMap<Page, Map<string, Block[]>>();
const sceneOverlays = (page: Page): Map<string, Block[]> => {
  let scene = overlays.get(page);
  if (!scene) { scene = new Map(); overlays.set(page, scene); }
  return scene;
};

export function composeEvidencePath(root: string, key: string, scene: string, env: string, date: string): string {
  const part = (value: string): string => value.replace(/[^A-Za-z0-9._-]/g, '-').replace(/^\.+$/, '');
  const evidence = path.resolve(root);
  const dir = path.resolve(evidence, [key, scene, env, date].map(part).join('-'));
  if (!dir.startsWith(evidence + path.sep)) throw new Error('evidence run folder must stay strictly inside the configured directory');
  return dir;
}

/**
 * Validate before creating. A fresh run folder does not exist yet, so realpath on the
 * target itself rejects ENOENT and proves nothing, and mkdir -p creates the directory
 * through a symlinked ancestor. Walk up to the nearest existing ancestor instead.
 */
export async function ensureEvidenceDir(dir: string, evidenceRoot: string): Promise<void> {
  const root = path.resolve(evidenceRoot);
  let rootProbe = root;
  while (!existsSync(rootProbe)) {
    const parent = path.dirname(rootProbe);
    if (parent === rootProbe) throw new Error(`no existing ancestor for ${evidenceRoot}`);
    rootProbe = parent;
  }
  const canonicalParent = await fs.realpath(rootProbe);
  if (canonicalParent !== rootProbe) throw new Error(`evidence root resolves through ${rootProbe}`);
  await fs.mkdir(root, { recursive: true });
  const canonicalRoot = await fs.realpath(root);
  let probe = path.resolve(dir);
  while (!existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) throw new Error(`no existing ancestor for ${dir}`);
    probe = parent;
  }
  const canonicalProbe = await fs.realpath(probe);
  if (canonicalProbe !== canonicalRoot && !canonicalProbe.startsWith(canonicalRoot + path.sep)) {
    throw new Error(`evidence path escapes its directory through ${probe}`);
  }
  await fs.mkdir(path.resolve(dir), { recursive: false });
}

async function paint(page: Page, id: string, blocks: Block[]): Promise<void> {
  sceneOverlays(page).set(id, blocks);
  await page.evaluate(
    ({ id, blocks }) => {
      document.getElementById(id)?.remove();
      let stack = document.getElementById('e2e-demo-stack');
      if (!stack) {
        stack = document.createElement('div');
        stack.id = 'e2e-demo-stack';
        stack.setAttribute('aria-hidden', 'true');
        Object.assign(stack.style, {
          position: 'fixed', left: '0', right: '0', top: '12px', zIndex: '2147483647',
          pointerEvents: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px',
        });
        document.body.appendChild(stack);
      }
      const host = document.createElement('div');
      host.id = id;
      host.setAttribute('aria-hidden', 'true');
      Object.assign(host.style, {
        width: '100%', pointerEvents: 'none', display: 'flex', justifyContent: 'center', fontFamily: 'system-ui, sans-serif',
      });
      const card = document.createElement('div');
      Object.assign(card.style, {
        background: '#111827', color: '#fff', padding: '12px 16px', borderRadius: '8px',
        maxWidth: 'min(720px, 90vw)', boxShadow: '0 2px 12px rgba(0,0,0,.35)',
      });
      const SAFE_TAGS = new Set(['strong', 'p', 'li']);
      let list: HTMLUListElement | null = null;
      for (const block of blocks) {
        if (!SAFE_TAGS.has(block.tag)) continue;
        if (block.tag === 'li') {
          if (!list) { list = document.createElement('ul'); card.appendChild(list); }
          const item = document.createElement('li');
          item.textContent = block.text;
          list.appendChild(item);
          continue;
        }
        const node = document.createElement(block.tag);
        node.textContent = block.text;
        card.appendChild(node);
      }
      // Closed mode: Playwright's locators pierce open shadow roots but not closed ones.
      host.attachShadow({ mode: 'closed' }).appendChild(card);
      stack.appendChild(host);
    },
    { id, blocks },
  );
}

export async function intro(page: Page, meta: { key: string; title: string; points: string[] }): Promise<void> {
  if (!demoEnabled()) return;
  assertDemoAllowed();
  const blocks: Block[] = [
    { tag: 'strong', text: `${meta.key}  ${meta.title}` },
    ...meta.points.map((text) => ({ tag: 'li' as const, text })),
  ];
  await page.evaluate(() => {
    for (const id of ['e2e-demo-intro', 'e2e-demo-caption', 'e2e-demo-summary']) document.getElementById(id)?.remove();
  });
  overlays.set(page, new Map());            // a new scene starts with no replayed state
  await paint(page, 'e2e-demo-intro', blocks);
}

export async function caption(page: Page, text: string): Promise<void> {
  if (!demoEnabled()) return;
  assertDemoAllowed();
  await paint(page, 'e2e-demo-caption', [{ tag: 'p', text }]);
}

/** Replay this page's current scene only: injected DOM does not survive a page load, page state is never trusted input, and a previous scene's cards must not reappear. */
export async function reattach(page: Page): Promise<void> {
  if (!demoEnabled()) return;
  assertDemoAllowed();
  for (const [id, blocks] of sceneOverlays(page)) await paint(page, id, blocks);
}

export async function highlight(target: Locator): Promise<void> {
  if (!demoEnabled()) return;
  assertDemoAllowed();
  await target.evaluate((node) => {
    node.style.outline = '3px solid #f59e0b';
    node.style.outlineOffset = '2px';
  });
}

/** Drawn cursor: headless capture records no real pointer. */
export async function pointer(page: Page, x: number, y: number, options: { click?: boolean } = {}): Promise<void> {
  if (!demoEnabled()) return;
  assertDemoAllowed();
  await page.evaluate(({ x, y, click }) => {
    document.getElementById('e2e-demo-pointer')?.remove();
    const host = document.createElement('div');
    host.id = 'e2e-demo-pointer';
    host.setAttribute('aria-hidden', 'true');
    Object.assign(host.style, { position: 'fixed', left: `${x}px`, top: `${y}px`, pointerEvents: 'none', zIndex: '2147483647' });
    const dot = document.createElement('div');
    Object.assign(dot.style, { width: '18px', height: '18px', borderRadius: '50%', background: '#f59e0b', boxShadow: '0 0 0 4px rgba(245,158,11,.35)' });
    const root = host.attachShadow({ mode: 'closed' });
    root.appendChild(dot);
    if (click) {
      const ripple = document.createElement('div');
      Object.assign(ripple.style, { position: 'absolute', left: '-14px', top: '-14px', width: '28px', height: '28px', border: '3px solid #f59e0b', borderRadius: '50%' });
      root.appendChild(ripple);
    }
    document.body.appendChild(host);
  }, { x, y, click: Boolean(options.click) });
}

/**
 * Pacing only. Call this AFTER the element or state has already been awaited.
 * It is never a readiness or settling wait, and it starts no timer when demo is off.
 */
export async function beat(): Promise<void> {
  if (!demoEnabled()) return;
  assertDemoAllowed();
  if (CONFIGURED_PAUSE === null || !Number.isFinite(CONFIGURED_PAUSE) || CONFIGURED_PAUSE <= 0 || CONFIGURED_PAUSE > 2147483647) {
    throw new Error('demo pacing is unconfigured or out of range; set E2E_DEMO_PAUSE to a positive number of milliseconds instead of inventing a value');
  }
  await new Promise((resolve) => setTimeout(resolve, CONFIGURED_PAUSE));
}

export async function outro(page: Page, shown: string[]): Promise<void> {
  if (!demoEnabled()) return;
  assertDemoAllowed();
  const blocks: Block[] = [{ tag: 'strong', text: 'Shown' }, ...shown.map((text) => ({ tag: 'li' as const, text }))];
  await paint(page, 'e2e-demo-summary', blocks);
}
```

## Scene shape

One scene per acceptance criterion by default. An optional continuous scene walks a whole story in a single recording; switch acting identity inside the **same browser context** so the story stays one video. Use a fresh folder per run so same-day runs never overwrite each other, and offer cleanup of the folder and any stored authentication state after handoff or a configured retention period.

Each step's detailed description/caption and expected result are authored from the confirmed test case or discovery result — what happens, the data or input used, the expected outcome, and the source criterion. Show the drawn cursor pointer with mouse movement and click feedback before the real action, and keep the Playwright test as the source of truth; the recording is produced from the Playwright run, never a separate recorder.
