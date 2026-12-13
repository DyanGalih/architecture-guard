# UI Governance Contract

Apply this contract only when a change includes a web frontend or another
rendered UI surface. For backend, CLI, documentation, and other non-UI work,
record **Not applicable** and do not invent frontend tasks.

## 1. Codebase Discovery

Before implementation guidance is final, inspect and record:

1. Framework, runtime, and routing model.
2. Styling engine, typography, spacing, color, and responsive tokens.
3. Existing component primitives and their composition conventions.
4. Iconography and illustration conventions.
5. State, data-fetching, and server/client boundaries.
6. Form and validation infrastructure.
7. Test, browser, and accessibility tooling already installed.

Reuse the discovered patterns. Do not guess a framework, token name, package,
component library, or test command.

## 2. Preservation Invariants

- Do not add a competing dependency when an existing equivalent is available.
- Reuse semantic project tokens instead of hardcoded visual values.
- Compose existing primitives instead of re-scaffolding buttons, dialogs, menus,
  inputs, or other shared controls.
- Keep product-specific copy and data. Mark synthetic examples as
  `[MOCK_DATA]` or `isMock: true`; never present fabricated metrics, users, or
  records as verified product data.
- Keep edits inside the approved feature scope. Do not overwrite root
  configuration, shared layouts, or unrelated files without approval.
- Keep durable business rules out of UI code; UI state and presentation do not
  replace server-side validation or authorization.

## 3. Applicable State Matrix

List only states relevant to the affected component:

| Component | Check when applicable |
| --- | --- |
| Button, link, tab, toggle | default, hover, focus-visible, active, disabled, loading |
| List, grid, table, collection | loading, empty, filtered-empty, error with recovery, partial/truncated |
| Form control | label, filled/valid, disabled/read-only, validation error |
| Modal or dialog | closed/open, Escape, focus containment, dismissal, focus restoration |
| Menu or popover | closed/open, keyboard navigation, light dismiss, clean Tab exit |
| Async flow | in progress, validation blocked, failure recovery, success |

Do not require collection, modal, or async states for a component that does not
own those behaviors.

## 4. Accessibility Baseline

- Prefer native links, buttons, form controls, headings, lists, and dialogs
  before adding ARIA.
- Give every interactive control an accessible name; every form field has an
  associated label, and icon-only controls have a descriptive label.
- Provide a keyboard path for every pointer action. Preserve natural Tab order;
  do not use positive `tabindex` values.
- Keep focus visibly indicated with the project's focus token or a verified
  browser indicator. Never remove the outline without a replacement.
- Link field errors with `aria-invalid` and `aria-describedby`; use `status`
  for non-urgent updates and `alert` only for urgent errors.
- Modal UI moves focus in, supports Escape, prevents unintended background
  interaction, and restores focus to its trigger. In-page forms and menus do
  not trap focus.
- Pair meaningful status color with text, an icon, or another non-color cue.
- Keep text usable at 200% zoom and reflow at 320px without horizontal
  scrolling. Use at least the applicable project or platform target-size
  guidance without breaking an established usable density.
- Run motion only under `prefers-reduced-motion: no-preference`; remove
  parallax, autoplay, and nonessential movement for reduced-motion users.

Report each accessibility failure with its WCAG criterion or concrete user
impact. Do not claim conformance from source inspection alone.

## 5. Rendered Verification

When the target application and browser tooling can run:

- Render the changed surface at one representative mobile width and one
  representative desktop width, plus any project-specific supported widths.
- Check responsive overflow, clipping, overlap, visible focus, and the
  applicable state matrix.
- Exercise the changed keyboard path and inspect accessible names and roles.
- Record console/runtime errors and the exact commands, URLs, viewports, and
  evidence used.

Use the project's existing browser or accessibility tooling. Do not install a
new package solely to satisfy this contract. If the application, browser, or
accessibility tooling cannot run, report each check as **Not verified** with
the exact blocker; never report an error-page capture or static source review
as rendered success.

## Evidence Summary

Return:

- **UI scope:** applicable / not applicable, with affected surface.
- **Discovery:** framework, styling/tokens, primitives, icons, state/data,
  forms, and test tooling.
- **State coverage:** applicable states and observed results.
- **Accessibility:** keyboard, names/labels, focus, motion, zoom/reflow, and
  automated audit results, each marked observed or not verified.
- **Rendered checks:** viewports, overflow, console/runtime result, and
  evidence paths or an explicit unavailable reason.
