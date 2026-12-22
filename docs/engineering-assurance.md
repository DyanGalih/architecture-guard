# Engineering Assurance, Verification & Testing Suite

Architecture Guard pairs deterministic CLI checks (`hygiene`, `validate-setup`) with prompt-orchestrated review, verification, audit, and testing skills across the SDLC.

> **Important Boundaries**:
> - Code-quality rules in `sonar-rules/` are **37 static heuristic Markdown patterns** inspired by SonarSource—not a SonarLint/SonarQube runtime engine.
> - Governed workflows (`ag-governed-implement`, `ag-verify`, `ag-review-pr`) explicitly **forbid** invoking `sr-verify`; use `sr-branch`, `sr-plan`, and `sr-tasks` paired with `ag-verify`.

## Assurance Decision Tree (`DIAG-04`)

```mermaid
flowchart TD
    Start[Need Assurance Check?] --> Stage{Lifecycle Stage}
    Stage -->|Pre-implementation| Art[ag-review-artifacts\nPremise grounding + consumer inventory]
    Stage -->|Implementation / Branch| Impl[ag-review-implementation\nBoundaries + Correctness + Sonar heuristics]
    Stage -->|Drift / Follow-up| Ref[ag-refactor-generator + ag-apply\nNon-blocking refactor tasks]
    Stage -->|Post-implementation| Ver[ag-verify base=main\n4-tier scope + 8-point change checks]
    Stage -->|Whole Codebase| Aud[ag-audit\nRead-only constitution audit]
    Stage -->|Deterministic CI| Hyg[architecture-guard hygiene\n14 rules + policy]
    Ver --> TestChoice{Acceptance Scope}
    TestChoice -->|End-to-End UI / API| E2E[ag-e2e-testing\nPlaywright authoring]
    TestChoice -->|Manual-only Criteria| Guide[ag-test-guide\nChecklist + evidence table]
```

## 1. Pre-Implementation Artifact Review (`ag-review-artifacts`)
- Validates specification, technical plan (`design.md`), and `tasks.md` **before** implementation code is written.
- Performs **Premise Grounding** (reads only base-branch locations cited by artifacts) and **Consumer Inventory** (searches base branch for callers/files touching guarded states) to surface missing edge cases early.

## 2. Implementation Review (`ag-review-implementation`)
- Read-only review of changed code against active specs, architecture/security constitutions, Ponytail Core pragmatism, correctness (`review.correctness.depth`: `off` | `quick` | `standard` | `deep`), performance, and the 37 static heuristic Sonar rules.
- Triages findings into `fix-now` vs `defer` (`scope_assessment` triage rules); never edits code directly.

## 3. Bounded Drift Detection & Refactoring (`ag-refactor-generator`, `ag-apply`)
- `ag-refactor-generator` converts non-blocking architecture violations into small, structured refactor tasks without halting delivery.
- `ag-apply` updates `design.md` and `tasks.md` with approved refactors after protected-branch preflight and explicit user approval.

## 4. Post-Implementation Verification (`ag-verify`) & 8-Point Change Checks
- Runs read-only verification across 4 tiers (spec -> design -> tasks -> implementation/tests) against the destination base (`base=main`).
- Includes 8-point change checks, source provenance alignment, and deterministic hygiene (`architecture-guard hygiene`).

## 5. Whole-Codebase Audit (`ag-audit`)
- Read-only full-codebase audit against project constitutions (or built-in best-practice fallbacks) producing an evidence-ready backlog proposal—written to disk only after user approval.

## 6. End-to-End & Manual Testing (`ag-e2e-testing`, `ag-test-guide`, `ag-functional-audit`)
- `ag-e2e-testing`: Evaluates whether a feature requires end-to-end coverage and authors Playwright browser or API tests (requires Playwright in target project).
- `ag-test-guide`: Generates a manual test checklist and evidence table for acceptance criteria automated tests cannot cover; explicit application-scope mode renders from a caller-supplied case artifact path without an active change and writes nothing when both case and evidence sets are empty.
- `ag-functional-audit`: Runs an interactive functional quality assessment of any scope, from one reported defect to the whole application, without an active change. It applies the shared `functional_tester` contract, asks for one plain-language confirmation, discovers functionality into `.architecture-guard/functional/inventory.md`, keeps authoritative cases in `.architecture-guard/functional/cases.md`, delegates Playwright authoring/execution/evidence and manual guides to `ag-governed-test` and `ag-test-guide`, reports separate coverage dimensions in `.architecture-guard/functional/coverage.md` (never one combined percentage, with AI-interactive and human verification apart from Playwright), writes a consolidated report under `.architecture-guard/functional/reports/<YYYY-MM-DD>.md`, and keeps a persistent workspace baseline. Playwright tests and evidence stay in the application repository under `e2e.path` and `e2e.evidence`. Security Review remains optional, advisory, non-blocking, and never auto-invoked.

## 7. Unified Severity Scale
- Architecture (`P0` blocking vs advisory `P1`/`P2`), Security (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW` with OWASP/CWE IDs), and Hygiene (`CRITICAL`..`INFO`, blocking only per `repository_hygiene.fail_on` policy) are evaluated independently so advisory findings never silently mask `P0` blocks.

See [Repository Hygiene](repository-hygiene.md), [Workflows](workflows.md), and [Governance Model](governance-model.md).
