# Native Design Craft — Core Guidance

Advisory creative design guidance for enhanced Design Guard (`design.enhanced: true`).
Use this resource selectively for **significant** rendered UI changes (new pages, major redesigns, multi-section layouts, or visual-system updates). Skip it for Standard mode, non-UI work, and minor tweaks (such as a single button state or spacing fix).

Existing project constitutions, approved design decisions, semantic tokens, accessibility requirements, security boundaries, and performance budgets remain strictly authoritative over every recommendation below.

---

## 1. Creative Direction Methodology

Before designing a significant UI surface, establish and record the brief inside the existing discovery or specification artifact:

1. **Purpose** — What problem the product or surface solves.
2. **Target audience** — Who uses it and what they expect immediately.
3. **Primary user goals** — The 1–3 actions or answers visitors must reach first.
4. **Brand identity** — Voice, credibility cues, and existing visual assets.
5. **Desired visual character** — Restrained, editorial, technical, expressive, utilitarian, etc.
6. **Existing design system** — Tokens, type ramp, primitives, iconography, themes already in use.
7. **Content hierarchy** — What leads, what supports, and what stays secondary or progressive.
8. **Intended impression** — Emotional or professional takeaway grounded in real content.
9. **Platform conventions** — Web, mobile web, desktop workspace, or static documentation norms.
10. **Constraints** — Architecture, accessibility, performance, privacy, and approved scope.

### Alternative Evaluation (Significant Changes Only)

When the change introduces a major visual direction, evaluate 2–3 reasonable alternatives before choosing one. For each alternative, summarize:

- Design concept and visual character
- Composition, typography, color/media treatment, and motion posture
- Audience fit
- Implementation, accessibility, performance, and maintenance implications

Recommend the best-fitting direction with concrete justification. Do **not** generate multiple concepts for minor UI updates, and never impose aesthetics unrelated to the user's goals.

---

## 2. Composition & Visual Hierarchy

Aim for deliberate visual structure rather than uniform boilerplate:

- **Focal point & reading flow** — One dominant visual anchor per viewport; clear scan path from primary heading/action to supporting detail.
- **Alignment & grids** — Use a consistent spacing rhythm and grid baseline; break symmetry intentionally only to emphasize hierarchy (for example, split hero or asymmetric editorial column).
- **Whitespace & density** — Match breathing room to the profile (generous editorial rhythm for portfolios/marketing; efficient, scannable density for enterprise dashboards).
- **Section rhythm** — Vary visual pacing across sections so pages do not feel monolithic.
- **Surface differentiation** — Separate layers with subtle background shifts, spacing, or hairlines instead of heavy nested borders and shadows.

### Avoid Repetitive Card Layouts

Before wrapping every section in identical rounded cards, consider better-fitting alternatives:

- Editorial text layouts
- Structured key-value or definition lists
- Split text-and-media compositions
- Chronological or process timelines
- Project-specific technical diagrams
- Data tables with clear column alignment
- Asymmetrical content grids
- Progressive disclosure sections

Do not add decorative structure where an existing simple layout already serves the user clearly.

---

## 3. Typography Guidance

Reuse existing project typography tokens and approved brand fonts before introducing any font dependency.

| Role | Advisory Guidance |
| --- | --- |
| **Display / Hero** | Strong contrast in scale and weight; tight-to-neutral tracking; avoid awkward wrapping at mobile widths |
| **Section Headings** | Clear step down from display; consistent vertical rhythm above and below |
| **Body Text** | Comfortable reading measure (roughly 55–75 characters per line where space permits); generous line-height |
| **Supporting Labels** | Smaller, legible, sufficient contrast; avoid ultra-light weights or low-contrast grays |
| **Numeric Data** | Prefer tabular numerals (`font-variant-numeric: tabular-nums`) in tables, prices, KPIs, and aligned metrics |
| **Responsive Scaling** | Use existing fluid or breakpoint tokens; verify readability at 320px reflow and 200% zoom |
| **Font Loading** | Avoid unnecessary weights and extra font families; keep fallback metrics stable to minimize layout shift |

Candidate values are context-dependent starting points, never universal thresholds.

---

## 4. Color, Surfaces & Visual Depth

Extend existing semantic color tokens rather than inventing hardcoded values:

- **Primary brand vs semantic colors** — Keep primary brand accents distinct from functional semantic colors (`success`, `warning`, `error`, `info`). A portfolio may use restrained category accents alongside one primary brand color; an enterprise app may need a fuller status palette.
- **Background & surface elevation** — Establish clear hierarchy between page background, secondary bands, elevated surfaces, and interactive states.
- **Borders & shadows** — Prefer crisp, restrained separation; avoid heavy drop shadows, gratuitous gradients, or frosted-glass effects unless justified by the approved direction.
- **Contrast & non-color cues** — Maintain readable foreground/background contrast in both light and dark themes; pair status colors with text, icons, or shape cues.
- **Theme parity** — Verify light and dark modes preserve hierarchy, borders, focus rings, and media legibility.

---

## 5. Media Integration & Art Direction

Evaluate every portrait, screenshot, photograph, illustration, diagram, SVG, or video for real purpose:

- **Provenance & truthfulness** — Prioritize user-provided assets. Never fabricate media URLs, project screenshots, portraits, customer logos, or product photography and present them as real.
- **Framing & aspect ratio** — Choose intrinsic aspect ratios and responsive cropping (`object-cover` / focal positioning) so subjects stay well framed across viewports without distortion or clipped faces.
- **Text readability** — Ensure text over imagery maintains verified contrast (scrim, solid backing, or separate text column).
- **Reuse with intent** — In personal portfolios, a portrait reused across Home and About pages should vary framing, crop, or contextual layout rather than duplicating the entire composition.
- **Performance & accessibility** — Provide meaningful `alt` text (empty for purely decorative visuals), lazy-load off-screen media appropriately, reserve dimensions to prevent layout shift, and keep static fallbacks usable.
- **Licensing** — Verify provenance and usage rights before adopting external media; avoid unnecessary heavy external asset requests.
