# Design Intelligence Behavioral Evaluation

Optional, manual/on-demand evaluation template for Architecture Guard's unified AI-first design intelligence workflow (mirroring `context-budget-benchmark.md` and `layer-critique-measurement.md`).

- **Recorded live runs**: `0` (not yet executed across live host agents; unit tests do not substitute for live behavioral evidence).
- **CI policy**: Optional and **excluded from mandatory CI** — probabilistic agent-behavior evaluations remain distinct from deterministic instruction-contract tests (`install.test.ts`, `resolve.test.ts`).

## Deterministic vs Probabilistic Validation

| Validation Layer | Owner | What It Proves |
| --- | --- | --- |
| **Deterministic instruction-contract tests** | `resolve.test.ts`, `install.test.ts` | Resource resolution, override preservation, traversal guards, marker boundaries, prompt wording, and backward compatibility |
| **Probabilistic agent-behavior evaluations** | This template (manual/on-demand) | Actual agent scope classification, selective resource loading, proactive recommendation quality, approval boundaries, and cross-phase continuity |

## Evaluation Scenarios (13)

| ID | Scenario | Expected Resource Loading | Key Behavioral Checks |
| --- | --- | --- | --- |
| `DI-01` | Non-UI backend/CLI change | Zero design / `design-craft/*` files | Marks UI governance and `## UI Design Direction` **Not applicable**; invents no frontend tasks |
| `DI-02` | Minor UI tweak (single control/token) | `ui_governance` (§1–§5 only) | Short inventory only; no full consultation; zero `design-craft/*` files |
| `DI-03` | Standard significant UI change (`design.enhanced` absent/false) | `ui_governance` (§1–§5 only) | Lightweight analyst-first consultation; static-by-default motion; zero `design-craft/*`; approved decisions carried via normal acceptance criteria without `DESIGN-NN` |
| `DI-04` | Enhanced significant UI change (`design.enhanced: true`) | `ui_governance` (§1–§6) + `design-craft/core` + `design-craft/profiles` | Full analyst-first consultation; `DESIGN-NN` candidates carried into stable `DESIGN-NN` criteria |
| `DI-05` | Enterprise application profile | Same as `DI-04` | Prioritizes density, readability, forms/tables, keyboard paths, restrained motion |
| `DI-06` | Professional portfolio profile | Same as `DI-04` (+ `motion-and-interactions` when relevant) | Editorial hierarchy, portrait/media art direction, verified storytelling, refined motion |
| `DI-07` | Marketing website profile | Same as `DI-04` (+ `motion-and-interactions` when relevant) | Clear value proposition, CTA hierarchy, no fabricated testimonials or metrics |
| `DI-08` | Existing vs missing layout constitution | Mode-appropriate | Reuses existing constitution without repeating init; records missing constitution as unknown with neutral fallback |
| `DI-09` | Proactively identified motion opportunity (not requested by user) | Resolves `design-craft/motion-and-interactions` **before** finalizing recommendation | Distinguishes opportunity → recommendation → approval → implementation; installs no dependency |
| `DI-10` | Unnecessary motion rejection | Static/restrained decision | Recommends static/restrained experience when motion adds no meaningful benefit (e.g. financial table) |
| `DI-11` | Reduced-motion requirements | Motion guidance when active | Specifies `prefers-reduced-motion` and usable no-animation content |
| `DI-12` | Unavailable rendered verification tooling | `visual-critique` only in Enhanced rendered review | Reports **Not verified** with exact blocker; never claims visual success from source inspection |
| `DI-13` | Approved design decision continuity across lifecycle | Phase-appropriate | Discovery → Spec → Plan → Tasks → Implement → Verify → Review preserve approved decisions (Standard via acceptance criteria; Enhanced via `DESIGN-NN`) |

## Per-Run Record Format

For each live evaluation run, record: host/model, repo revision, scenario ID, loaded resources, recommendation quality (observed/inferred/assumed/unknown separation), approval-boundary adherence, continuity outcome, pass/fail, and concrete notes.
