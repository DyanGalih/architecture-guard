# Native Design Craft — Motion Choreography, Signature Interactions & Visual Storytelling

Advisory creative guidance for enhanced Design Guard (`design.enhanced: true`).
Existing `ui_governance.md` motion governance, animation technology assessment, accessibility rules, `prefers-reduced-motion`, and approved project motion tokens remain authoritative. No external animation library is required.

---

## 1. Motion Choreography Patterns

Use motion purposefully to orient attention, explain state changes, or reinforce brand character—never as constant noise.

### Advisory Candidate Timing Ranges

| Motion Type | Candidate Duration | Notes |
| --- | --- | --- |
| Immediate feedback | 100–150 ms | Press/active states, toggles, subtle color shifts |
| Micro-interaction | 150–250 ms | Button hover/focus, icon nudges, tooltip fade |
| Component transition | 200–350 ms | Menus, accordions, tab indicators, theme switches |
| Section entrance | 350–700 ms | Viewport-triggered reveal with subtle displacement |
| Hero entrance | 500–900 ms | Coordinated initial fold choreography |
| Stagger interval | 50–120 ms | Cap total stagger so later items never feel sluggish |

Approved project motion tokens always take precedence over these starting points.

### Core Choreography Patterns

- **Coordinated hero entrance** — Sequence focal heading, supporting copy, primary CTA, and portrait/media with minimal stagger; keep primary content immediately readable.
- **Staggered content reveal** — Use light, consistent offsets for related sibling items without delaying task completion.
- **Masked text / image reveal** — Prefer GPU-friendly `clip-path` or `transform` + `opacity` reveals with zero layout thrash.
- **Professional portrait entrance** — Reveal once with restraint; keep the portrait immediately visible when reduced motion is enabled. Never leave dead CSS hooks or unstyled placeholders.
- **Controlled scale transitions** — Keep scale deltas subtle (avoid jarring zoom bursts or blur-heavy transitions).
- **Viewport-triggered section reveal** — Trigger when the section enters the viewport (not on page load) so off-screen choreography actually plays when reached.
- **Navigation, button, card, icon & theme transitions** — Keep interactive feedback snappy, consistent across states, and smoothly interruptible.
- **Progressive diagrams & loading states** — Communicate structure or progress clearly; never block comprehension behind long animations.
- **Shared-element transitions** — Use only when framework-native or simple CSS techniques suffice and preserve direct URLs, history, and instant fallback.
- **Interruption & cancellation** — Rapid clicks, hovers, route changes, or reduced-motion toggles must never leave elements stuck hidden or half-transitioned.

### Page-Load vs Viewport-Triggered Animations (Critical Rule)

Do **not** combine a page-load entrance animation (e.g. `.motion-enter`) with a viewport-triggered reveal (e.g. `<RevealOnView>`) on the same below-the-fold section. That duplicates entrance logic and causes off-screen animations to complete before the visitor scrolls to them. Above-the-fold heroes use page-load choreography; below-the-fold sections use viewport-triggered reveals only.

---

## 2. Optional Signature Interaction Methodology

A **signature interaction** is one memorable, purposeful visual or interactive idea (for example: a portrait reveal, interactive capability/architecture diagram, animated product walkthrough, progressive workflow visualization, distinctive typography composition, or project-specific technical illustration).

Prefer **one dominant idea** with restrained supporting motion. Evaluate each candidate against these 10 factors:

1. **Communication purpose** — What real fact about the product, person, or workflow does it explain?
2. **Audience relevance** — Does it help the target audience orient or decide faster?
3. **Visual originality** — Does it feel authentic to this project rather than copied?
4. **Interaction model** — Keyboard, touch, pointer, and direct-access paths all work?
5. **Accessibility** — Focus, contrast, semantics, and `prefers-reduced-motion` preserved?
6. **Performance** — Compositor-friendly, bounded main-thread work, no heavy idle loops?
7. **Mobile behavior** — Remains usable and lightweight on narrow touch screens?
8. **Implementation cost** — Achievable with native CSS/platform features or existing deps?
9. **Maintenance cost** — Clear ownership, no brittle magic numbers or dead hooks?
10. **Static fallback** — Still completely understandable without hover, motion, or JS?

Signature interactions are **strictly optional**. Do **not** add decorative signature effects to routine enterprise, financial, accounting, administrative, or minor UI changes.

---

## 3. Visual Storytelling (Grounded in Verified Content)

Use visuals and progressive motion to clarify **real, verified** project content:

- Progressive capability or architecture diagrams
- Engineering workflow visualizations
- Case-study narratives and before/after comparisons
- Chronological timelines and step-by-step explanations
- Interactive process explanations

**Truthfulness and Static-First Rules:**

- Never fabricate internal software architecture, metrics, accomplishments, customer outcomes, or product capabilities.
- Label conceptual relationship views honestly (do not imply they depict live internal topology unless verified).
- Ensure the core meaning remains understandable in static form without hover, motion, JavaScript, or color alone.
