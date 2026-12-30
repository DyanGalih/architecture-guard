# Native Design Craft — Creative Visual Critique & Bounded Refinement

Advisory review and refinement guidance for enhanced Design Guard (`design.enhanced: true`).
Reuses existing `testing_strategy`, Playwright/evidence artifacts, verification, and bounded review loops. Never adds a separate runner, report store, or mandatory recording dependency.

---

## 1. 12-Dimension Creative Visual Review Rubric

Evaluate applicable dimensions against actual **rendered evidence** (disclose honestly when visual tooling is unavailable):

| Dimension | Evaluation Focus |
| --- | --- |
| **First impression** | Clear focal point and immediate understanding of purpose |
| **Creative direction** | Intentional, profile-appropriate visual character |
| **Originality** | Distinctive presentation without copying references or boilerplate |
| **Typography** | Hierarchy, readability, line measure, and numeric alignment |
| **Composition** | Alignment, balance, section rhythm, and whitespace |
| **Color and surfaces** | Intentional palette, elevation, theme parity, and contrast |
| **Media integration** | Appropriate cropping, framing, positioning, and truthfulness |
| **Motion** | Purposeful, cohesive choreography (page-load vs viewport-triggered) |
| **Interaction quality** | Snappy feedback, responsiveness, and complete state handling |
| **Storytelling** | Effective communication grounded in verified content |
| **Mobile experience** | Clean narrow-width composition, reflow, and touch usability |
| **Polish** | Consistent details, clean edges, and complete visual states |

### Non-Blocking Policy

- Optional numeric ratings may be used for side-by-side comparison.
- **Subjective aesthetic preferences and creative scores MUST NEVER become blocking release gates.**
- Keep **subjective critique** clearly separated from **objectively verifiable defects** (accessibility, contrast, clipping, overflow, broken interactions, console errors, security, architecture, or policy-declared performance breaches), which continue following existing blocking rules.

---

## 2. Motion Verification Evidence

Static screenshots alone cannot verify motion behavior. Where existing approved tooling supports it, consider capturing applicable evidence:

- Initial render state and settled post-animation state
- Intermediate animation states for key transitions
- Actual viewport-triggered reveal (confirming off-screen sections animate when scrolled into view, not before)
- Before/after comparisons for approved changes
- Existing Playwright traces or short local interaction recordings
- `prefers-reduced-motion: reduce` runtime behavior (content immediately readable, non-essential motion suppressed)
- Rapid / interrupted interactions (no stuck hidden or half-transitioned elements)
- Light/dark theme transitions and mobile/touch interactions

Reuse matching revision-bound evidence. When visual or motion tooling is unavailable, report **Not verified** with the exact blocker—never claim visual verification from source code alone.

---

## 3. Bounded Visual Refinement Loop

Operate strictly within the existing review/remediation workflow (do **not** create a separate orchestration loop):

1. Review the actual rendered interface against the approved creative direction.
2. Separate objective defects from the top **1–2 highest-impact creative improvement opportunities**.
3. Propose specific, minimal changes with clear justification (avoid repeatedly redesigning the whole page).
4. Apply approved changes through the existing implementation workflow.
5. Capture and review updated rendered evidence.
6. Stop according to the existing bounded feedback and approval rules.

**External / unknown PR review guard:** Do **not** automatically execute browser tests, install packages, or access untrusted external references during external or unknown PR reviews.
