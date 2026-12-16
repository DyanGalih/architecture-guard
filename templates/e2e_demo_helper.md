# E2E Demo Helper

Reference contract and implementation for narrated local recordings. A project copies this into its own suite — for example `tests/support/demo.ts` — and owns the copy afterwards. It is **documentation, not runtime configuration**: the demo Playwright configuration is created in the owning application repository after write approval, and this engine repository never holds a runnable Playwright config.

## When it applies

The helper does nothing unless demo mode is on. Demo is one value of the existing local `evidence` setting, honored only under the `local` profile, and refused under `ci` by two guards: the generated demo configuration refuses to run when a CI signal is present, and **every exported overlay or pacing mutator below calls `assertDemoAllowed()` first**, so a project that bypasses one guard still aborts in the other. `ensureEvidenceDir` creates a folder only and is intentionally unguarded. Both launcher-side checks come from this module — call `attestLocalTerminal()` and `assertDemoAllowed()` at the top level of the Playwright config — so the worker guard and the config guard read the same exported `CI_INDICATORS` list rather than two copies that can drift apart. The launcher-side attestation is what closes an indicator-less host.

Narration text is **trusted author input only** — story keys, titles, and step text written in the test. Never pass page content, API responses, or raw ticket fields into these functions. The implementation still escapes structurally rather than trusting that rule, because the copy outlives the warning: nodes are built with `createElement` and `textContent`, never from an HTML string.

## Invariants the copy must keep

1. **CI guard** — a union of host indicators, not one variable.
2. **Terminal check** — `attestLocalTerminal()` aborts in the launching process when no interactive terminal is present; it is called from the project's Playwright config, never through an environment flag.
3. **Inert overlays** — `pointer-events: none` and `aria-hidden="true"` on every injected node, so nothing is clickable or exposed to assistive technology.
4. **Caption re-application** — navigation destroys injected DOM, so narration is replayed from module memory after every load, never re-read from the page.
5. **Condition before pause** — a fixed pause is reachable only after the caller has awaited the element or state; it never substitutes for a readiness or settling wait.
6. **Name sanitization** — output path components carry no separator and no parent segment.
7. **Structural text only** — overlays are built from a fixed tag allow-list and `textContent`; no HTML string is ever parsed, and an unknown tag is dropped rather than created.

**Worker note — keep the two checks where each can see the truth.** Playwright runs tests in worker processes, where `process.stdin` may not be a TTY even for an interactive local run. Attesting the terminal there fails closed and silently drops recordings; passing the result to workers through an environment value would let any caller claim locality, which the skill forbids. So the config file that launches the runner calls `attestLocalTerminal()` and `assertDemoAllowed()` and aborts before any worker starts, while each worker keeps the CI-indicator check that it can evaluate honestly. Never delete either branch: dropping the terminal check converts a missed recording into a CI capture.

A project may additionally write output with follow-refusing flags where its platform offers them. Canonical path checks still race a same-user symlink swap between verification and open; the engine cannot close that from here.

## Contract

| Function | Behavior when demo is off | Behavior when demo is on |
| --- | --- | --- |
| `intro(page, { key, title, points })` | returns immediately | intro card: story key, title, one line per acceptance criterion |
| `caption(page, text)` | returns immediately | step caption, replayed after navigation |
| `highlight(target)` | returns immediately | outline on the element under test; call `caption` separately for the step text |
| `pointer(page, x, y, { click })` | returns immediately | drawn cursor with click ripple; headless video omits the real one |
| `beat()` | returns immediately, no timer started | pacing pause using the configured value, or an error if pacing was never configured |
| `outro(page, shown)` | returns immediately | summary card listing what the scene showed |
| `reattach(page)` | returns immediately | re-plays every overlay from module memory after a page load |

## Reference implementation

```ts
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
 * Call this from the top level of the project's Playwright config. Workers may not own a
 * TTY even in an interactive local run, so checking there fails closed and silently drops
 * recordings. An environment variable is not a substitute: only this process can observe
 * the terminal.
 */
export function attestLocalTerminal(): void {
  if (!DEMO) return;
  if (!process.stdin.isTTY) throw new Error('demo mode needs an interactive terminal; run locally or drop E2E_DEMO');
}

type Block = { tag: 'strong' | 'p' | 'li'; text: string };
const overlays = new Map<string, Block[]>();

export function composeEvidencePath(root: string, key: string, scene: string, env: string, date: string): string {
  const part = (value: string): string => value.replace(/[^A-Za-z0-9._-]/g, '-').replace(/^\.+$/, '');
  const evidence = path.resolve(root);
  const dir = path.resolve(evidence, [key, scene, env, date].map(part).join('-'));
  if (!dir.startsWith(evidence + path.sep)) throw new Error('evidence run folder must stay strictly inside the configured directory');
  return dir;
}

export async function ensureEvidenceDir(dir: string): Promise<void> {
  const real = await fs.realpath(dir).catch(() => null);
  if (real !== null && real !== path.resolve(dir)) throw new Error(`run folder is a symbolic link: ${dir}`);
  await fs.mkdir(dir, { recursive: true });
}

async function paint(page: Page, id: string, blocks: Block[]): Promise<void> {
  overlays.set(id, blocks);
  await page.evaluate(
    ({ id, blocks }) => {
      document.getElementById(id)?.remove();
      const host = document.createElement('div');
      host.id = id;
      host.setAttribute('aria-hidden', 'true');
      Object.assign(host.style, {
        position: 'fixed', left: '0', right: '0', top: '12px', zIndex: '2147483647',
        pointerEvents: 'none', display: 'flex', justifyContent: 'center', fontFamily: 'system-ui, sans-serif',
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
      host.appendChild(card);
      document.body.appendChild(host);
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
  await paint(page, 'e2e-demo-intro', blocks);
}

export async function caption(page: Page, text: string): Promise<void> {
  if (!demoEnabled()) return;
  assertDemoAllowed();
  await paint(page, 'e2e-demo-caption', [{ tag: 'p', text }]);
}

/** Replay from module memory: injected DOM does not survive a page load, and page state is not trusted input. */
export async function reattach(page: Page): Promise<void> {
  if (!demoEnabled()) return;
  assertDemoAllowed();
  for (const [id, blocks] of overlays) await paint(page, id, blocks);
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
    host.appendChild(dot);
    if (click) {
      const ripple = document.createElement('div');
      Object.assign(ripple.style, { position: 'absolute', left: '-14px', top: '-14px', width: '28px', height: '28px', border: '3px solid #f59e0b', borderRadius: '50%' });
      host.appendChild(ripple);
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
