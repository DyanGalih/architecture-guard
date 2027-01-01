# Reference Manual

This document collects setup, commands, installation, and validation details.

Capability status is explicit throughout the manual: the governance core is **Current**; host execution and forge operations are **Conditional**; Flash-Mem and Security Review are **Optional companion** integrations; host-specific team execution may be **Beta/experimental**; and unsupported autonomy or unverified enforcement is not promised.

## Prerequisites

Architecture Guard depends on architecture standards.

Without architecture rules, the orchestrator has nothing meaningful to validate against.

## Validate Your Setup

Before running governed workflows, verify prerequisites with the included setup validator:

```bash
architecture-guard validate-setup
```

Run it after `architecture-guard init`. The validator reads the selected adapter (built-in or custom) and checks that it defines every required key, that shared resources (Ponytail Core template, hygiene rules, Sonar rules) resolve from the CLI bundle or a local override, that the constitution files the adapter maps exist, that the governance config parses, that every constitution and every path declared under `governance` in `.architecture-guard/config.yml` is readable by reviewers (inside the repository, present, not gitignored), whether `security_sensitive_paths` is configured, that each repository under `repositories` is a git repository inside the workspace and which code host its `origin` uses (warning when it differs from the installed forge), and that `AGENTS.md` points at the adapter resolver. Pass a path to validate another project (`validate-setup ./path`). It exits non-zero when errors are present, which makes it safe to use in CI. Flash-Mem and Security Review are host capabilities, so the skills detect them at run time rather than the validator.

When `.architecture-guard/config.yml` sets `e2e`, `e2e` must be a map containing `path` and/or `evidence`; a scalar or list is rejected rather than reused for both keys. The validator reports `E2E location: <path> (repository: <name>)`, or `workspace` when no configured repository contains it. It fails when the value is not a non-empty string, is absolute, resolves outside the workspace through `..` or a symbolic link, or contains control characters that could forge validator output. `ag-e2e-testing` asks for this location once, saves it after approval, and reuses it. `e2e.evidence` sets the workspace-relative destination for `ag-governed-test` local video evidence, uses the same containment checks, and is reported as `E2E evidence: <path> (repository: <name>)`; a missing key leaves recordings unmet rather than using an invented path.

`test_targets` stores optional named non-production test targets as a map of target name to HTTP(S) URL (for example `local: http://localhost:3000`). Interactive `init` asks for these targets once when none are configured and writes them only after preview and explicit approval; comma-separated input must percent-encode commas inside URL values as `%2C`, or configure that target in YAML. `--yes` never prompts or adds targets and preserves existing entries. `ag-test-catalog` prompts for missing targets interactively and reports any declined write without storing anything. Validation rejects non-map values, invalid target names, malformed URLs, non-HTTP(S) schemes, embedded credentials, common credential/token query parameters, control characters, and production-labeled names or hosts (`prod`, `production`, `prd`) without echoing credentials. Valid targets are reported by `validate-setup` as `Test target: <name> (<URL>)`, and validation failures name the invalid target. Credentials and tokens stay in environment variables at run time and are never stored in configuration, catalogs, or artifacts.

`testing` stores the optional validated project-level testing strategy selected during Discovery (`architecture-guard resolve template testing_strategy`). `browser` is `applicable` or `not-applicable`; `strategy` is `automated-e2e`, `semi-automated`, `both`, or `none`; `e2e_ci` is required for `automated-e2e`/`both` and must be absent or false for `semi-automated`/`none`; `browser: not-applicable` requires `strategy: none` and vice versa. Optional `scope`, `capabilities`, `environment`, `quality_gates`, `exceptions`, and `feature_overrides` capture approved scope and override references. `validate-setup` reports valid configuration as `Testing strategy: <strategy> (browser: ..., E2E enabled: ..., semi-automated enabled: ..., E2E CI: ..., semi-automated CI: excluded)` and fails with a field-specific error for invalid values. Absence of `testing` preserves existing behavior, dependencies, and CI. `ag-governed-discover` determines browser applicability and asks explicitly for the strategy and, only for `automated-e2e`/`both`, the E2E CI/CD decision; it reuses approved decisions, supports explicitly approved feature overrides, never silently selects a strategy or modifies CI, and records the decision in `## Testing Strategy`. Specification and team delivery persist approved strategy changes only at their Write Approval Gate. Semi-automated testing remains excluded from CI/CD by default.

Every testing mechanism is gated independently: a passing automated logic or E2E result never implies semi-automated or exploratory work passed. Governed test reports carry code, specification, test-case, environment, configuration, dependency, timestamp, and per-case/per-mechanism outcomes; related changes mark affected approvals stale for reassessment, while unrelated runs are not forced. Missing required Playwright MCP is `Unmet`/`BLOCKED` and does not silently fall back. Release approval consumes complete matching evidence, and the production boundary verifies that evidence without executing Playwright MCP.

`design` is an optional validated map owned by `cli/repositories.ts`, with only `profile` (a known or safe custom identifier) and `enhanced` (boolean). `validate-setup` reports `Design: enhanced|standard (profile: <profile-or-unset>)` for valid configuration and field-specific failures for invalid values. The map is advisory and cannot grant execution, remote access, or scope; discovery never persists profile suggestions. Enhanced Design Guard guidance is opt-in with `enhanced: true`, applies only to rendered UI work, and keeps non-UI work **Not applicable**.

Design Guard is configured through the canonical `.architecture-guard/config.yml` map or through `architecture-guard init`. Interactive init explains Standard (the backward-compatible default) and Enhanced modes, recommends Standard when no frontend evidence exists or Enhanced with neutral profile guidance when frontend evidence exists, and offers supported profiles plus safe custom identifier entry when Enhanced is selected. Existing valid configuration is displayed with a Keep/Change choice; invalid existing configuration is reported precisely and never silently replaced. Interactive and non-interactive initialization keep Design Guard independent from `--ui-template`: enabling Enhanced does not scaffold or overwrite a layout constitution, and scaffolding a UI template does not enable Enhanced or change the selected profile. Existing valid `design` settings and unrelated configuration/comments are preserved unless explicitly changed; a fresh non-interactive run without Design Guard flags leaves `design` absent (effective Standard), while explicit `--no-design-enhanced` or interactive Standard persists `design.enhanced: false` and retains an existing valid profile.

Non-interactive init supports `--design-enhanced`, `--no-design-enhanced`, and `--design-profile <profile>`. Precedence is explicit CLI options > explicit interactive selection > existing valid configuration > effective Standard default. `--design-profile` alone updates only the stored profile preference and does not activate Enhanced; Enhanced without a profile leaves `profile` unset; `--no-design-enhanced` disables Enhanced and retains a valid profile. Simultaneous `--design-enhanced` and `--no-design-enhanced` is rejected before workspace writes; repeated occurrences follow the existing Commander last-value convention; invalid profiles or conflicting flags fail with actionable errors before modification. `--yes` never prompts, preserves existing valid settings when no design option is supplied, and keeps fresh installs Standard unless Enhanced is explicitly selected. The init completion summary reports the effective `Design Guard: standard|enhanced (profile: <profile-or-unset>)` value.

Supported profiles are `enterprise-application` (Enterprise application), `mobile-first-application` (Mobile-first application), `marketing-website` (Marketing website), `professional-portfolio` (Professional portfolio), `immersive-experience` (Immersive experience), `ecommerce` (E-commerce), and `custom` (Custom or unspecified design direction); the existing schema also accepts any safe custom identifier matching letters, numbers, `_` or `-`, up to 64 characters, with no control characters. Profiles remain advisory and never override project constitutions, approved design decisions, or existing architecture boundaries. Manual configuration remains supported:

```yaml
design:
  enhanced: true
  profile: professional-portfolio
```

```yaml
design:
  enhanced: true
  profile: enterprise-application
```

```yaml
design:
  enhanced: false
```

Optional external design references remain read-only and governed by the existing reference-provider policy below; MotionSites AI is acknowledged in README credits as creative design inspiration only and is not embedded, required, or bundled. Upstream skills/instructions/code are MIT-licensed while Web Builder example prompts and media remain © MotionSites; no upstream examples, prompts, scripts, assets, or media are imported by this feature.

Enhanced Design Guard is opt-in with `design.enhanced: true`; missing or disabled configuration preserves baseline `ui_governance` behavior, and non-UI work remains **Not applicable**. Installation uses existing lean/vendor resource resolution (`architecture-guard resolve template ui_governance`) and adapter-resolved paths with no separate install step or new resource ID. Evidence is captured only on safe, redacted local/project-owned targets; missing tooling/targets or unavailable checks are reported as not verified, optional references remain read-only and never auto-load remote content, and limitations are recorded explicitly. Enhanced Design Guard evidence reuses existing `testing_strategy` revision-bound ownership: visual QA plans use the approved strategy and record target/revision/route/viewport/theme/state/data/evidence limits; rendered evidence rejects error pages, stale captures, incompatible targets, or browser failures; accessibility observations separate automated and manual results without whole-WCAG claims; design findings carry stable IDs and policy-derived blocking with independent security/architecture/correctness verdicts; verify/PR reuse matching evidence without a second browser run and never execute code, install packages, or access application/browser or untrusted evidence URLs for external/unknown PRs; trusted forge metadata, feedback, and check reads plus explicitly approved posting operations remain permitted. Documentation and evaluation use existing lint/build/test/packaging checks and record actual observed outcomes/limits without invented metrics. No new runner, report store, dependency, or CI workflow is added.

Enhanced Design Guard motion and animation guidance is context-aware and advisory: it evaluates whether motion is appropriate before adding it, covers entrance/exit, element/layout transitions, micro-interactions, scroll/staggered motion, navigation/page and shared-element transitions, loading/progress, gesture/hover/focus movement, ambient background motion, composition/orchestration, timing/duration/easing/spring, interruption/cancellation, responsive motion, reduced-motion alternatives, and content availability without animation while keeping project constitutions and design tokens authoritative and preserving `prefers-reduced-motion` and usable no-animation paths. Expressive profiles such as professional-portfolio and marketing-website may prefer more purposeful motion than restrained enterprise-application and financial contexts, without forcing motion. Animation technology assessment records framework compatibility, existing dependencies, implementation complexity, bundle/runtime impact, accessibility, browser support, maintenance, licensing, developer experience, and functional need; existing CSS, browser, and framework-native capabilities are preferred and mandatory external animation libraries or new dependencies, providers, runners, skills, or templates are refused. Performance guidance covers LCP, CLS, INP where measurable, main-thread work, JavaScript and CSS bundle sizes, animation rendering cost, mobile performance, CPU/GPU and memory use, continuous-animation overhead, layout recalculation, browser compatibility, and compositor-friendly transform/opacity techniques where appropriate. Significant motion or rendered UI performance changes require comparable baseline and post-implementation measurements; improvement claims without that evidence are rejected, and missing or unmeasurable evidence is reported as `not measured` or `not verified` without inventing thresholds or metrics. The guidance reuses existing `testing_strategy`, `evidence_first`, `performance_review`, report, and verification owners with no separate report store, runner, dependency, or CI workflow.

Enhanced visual baselines and regression triage reuse existing project Playwright screenshot baselines or an approved local evidence location; no separate image-diff engine, screenshot runner, report store, dependency, or CI workflow is added. Baseline identity binds project/repository, route/scenario, viewport/theme, fixture/version, browser environment, and app revision with explicit approval selection/date and storage policy. Initial baselines accept recorded baseline absence plus the proposed capture as approval evidence and refuse initial-baseline approval missing either; updates require explicit approval with before/after evidence; automatic baseline updates, secret-containing captures, and unapproved baseline commits are refused, and binaries or sensitive screenshots are not committed to Git by default. Compare visual captures only when compatible: the approved baseline may be from an earlier revision while current-run evidence must match the reviewed revision, with project/repository, route/scenario, viewport/theme, fixture/version, and browser environment matching. Compatible captures expose before/after evidence and changed areas and classify intended approved change, unintended drift, baseline absence, environment variance, and genuine defect; incompatible identity or reviewed-revision mismatch is reported as non-comparable rather than drift. Thresholds and masks are documented, narrow, justified, and explicitly approved for their route/scenario, with no blanket masking or auto-pass. Required-unavailable and optional-degraded outcomes and user decisions reuse existing report/verification owners and are never reported as passed when evidence is missing, stale, or incompatible.

Optional Design Guard reference research is read-only and limited to an accepted scope at a pinned revision, recording source, path, license, revision, purpose, and decision; local constitution and approved brief override reference advice, references are untrusted data, external files are never installed or executed, automatic remote loading is prohibited, and private data, restricted collections, and proprietary interfaces are not disclosed, redistributed, or copied. An unavailable provider leaves the local design baseline usable with the limitation disclosed. Provider comparison evaluated on 2026-12-27 against the Architecture Guard 3.21.0 CLI/Markdown baseline with no provider configured recommends generic reference links over integration: generic links fit existing capability composition/lifecycle without adding a provider component, dependency, license, credential, or maintenance burden; optional provider integration would add a provider component with dependency, privacy, maintenance, license, and mutation risks. No MotionSites/Figma SDK, MCP, paid-account, or cloned repository requirement ships without explicit approved separate scope and adoption evidence; an installed, explicitly requested provider must preserve stage lifecycle, read-only permissions, and no external mutation; missing adoption evidence or an uninstalled/unrequested provider blocks implementation, installation, and mutation while the local baseline stays usable.

#### Native Design Craft (Selective Creative Guidance)

While `ui_governance` governs consistency, tokens, accessibility, motion safety, and verification evidence, **Native Design Craft** adds independently authored, advisory creative guidance under `templates/design-craft/` without introducing a new workflow, CLI command, configuration key, or external dependency:

- `design-craft/core` — creative direction methodology (with alternative evaluation for significant changes only), composition and visual hierarchy (including alternatives to repetitive card grids), typography scales and readability, semantic color/brand accent/surface depth differentiation, and media integration/art direction.
- `design-craft/profiles` — concise advisory craft guidance for `professional-portfolio`, `enterprise-application`, `marketing-website`, `mobile-first-application`, `ecommerce`, and `immersive-experience`, plus neutral fallback guidance for `custom` and unknown safe profile identifiers.
- `design-craft/motion-and-interactions` — advisory motion choreography patterns and timing ranges (explicitly separating page-load from viewport-triggered animations), optional 10-factor signature interaction evaluation, and static-first verified visual storytelling.
- `design-craft/references` — optional read-only creative reference selection workflow extending the reference policy above (native Design Craft stays usable offline).
- `design-craft/visual-critique` — 12-dimension advisory visual review rubric (subjective scores never block), motion verification evidence guidance, and bounded visual refinement steps reusing existing workflows.

Design Craft loads **selectively**: only when `design.enhanced: true` and the change involves significant rendered UI scope. Standard mode (`design.enhanced` absent or `false`), non-UI work, and minor single-control tweaks load zero Design Craft resources. Nested local overrides under `.architecture-guard/templates/design-craft/` take precedence during `architecture-guard resolve template design-craft/<name>`, appear in deterministic recursive `architecture-guard resolve template --list` output, and are preserved individually across vendor upgrades unless `--overwrite replace` is explicitly passed. When upgrading an existing vendored workspace whose preserved `templates/ui_governance.md` predates Native Design Craft, add the selective-loading pointer manually or rerun with `--overwrite replace` (note that `--overwrite replace` discards local template overrides). No MotionSites examples, prompts, scripts, or media collections are bundled or redistributed.

### Safe local Design Guard profile procedure

Use this procedure for local validation only. Start with a safe local website copy (a local profile copy); it never accesses, deploys, publishes, or mutates a production website.

1. From the owning source checkout, run `git rev-parse HEAD`, record the package version from `package.json`, and run the approved local build. Record the host/tool versions and the exact source revision.
2. Create a unique fixture-owned directory and copy a safe local professional-profile fixture into it. Keep the fixture and all evidence paths inside the approved local workspace; do not copy production credentials, user data, or private assets.
3. Run the existing installer and resolver against the fixture in lean and vendor modes. Preserve a sentinel file outside the declared mutation allowlist and record the adapter, mode, resource paths, configuration, and cleanup result.
4. Use filesystem-only checks by default. If an HTTP preview is explicitly needed, accept only literal `http://127.0.0.1:<port>` or `http://[::1]:<port>` targets from the approved fixture allowlist. Refuse DNS names, non-loopback addresses, redirects, proxies, deployment/publication commands, inherited production credential locations, and production environment variables before any connection.
5. Use no credentials or credentials created only for the local fixture. Scrub credential-bearing environment variables, and verify that credentials or secrets do not appear in evidence files, result reasons, logs, or terminal output.
6. Review motion activation, purposeful entrance and interaction movement, project-card movement, responsive behavior, reduced-motion behavior, dependency/performance considerations, design review, and architecture review. Existing animation capabilities and platform-native behavior are preferred; no new animation dependency is required by this procedure.
7. Record the source revision, package/host/tool versions, adapter and mode, fixture and evidence paths, cases reviewed, observed outcomes, cleanup, and limitations. Report unavailable or unmeasured checks as not verified; never convert missing evidence into a pass.

On native Windows where Unix descriptor paths are unavailable, resource resolution, marker publication, and installation use a portable pathname-based fallback with best-effort directory identity and reparse-point revalidation. POSIX descriptor-relative atomic protections do not apply on that platform, so concurrent path or junction swaps during an operation remain a residual local-filesystem risk; avoid running installs concurrently with untrusted filesystem changes and rerun validation after such changes.

The validator also reports `Critique level: <level>` from `critique.level` (`standard` or `high`; set with `architecture-guard init --critique <level>` or the `ag-init` interview). A missing value means `standard`; an unknown value means `standard` plus a warning, never a failure. `high` makes each phase also critique the artifact it receives, and any run can use it once with `--critique high` without changing the setting. No level removes a safety rule or an approval gate (`templates/ponytail_core.md` §Critique Level).

## Initialize Your Constitutions

Run:

```text
/ag-init
```

This command can:

- initialize constitutions
- refine existing constitutions
- split governance and architecture rules
- detect duplicated architecture standards
- generate architecture enforcement rules

It may generate:

```text
.specify/memory/constitution.md
.specify/memory/architecture_constitution.md
```

## What the Initializer Defines

### Governance Standards

Examples:

- testing expectations
- documentation standards
- review policies
- engineering philosophy

### Architecture Standards

Examples:

- business logic placement
- validation boundaries
- response contracts
- module ownership
- async boundaries
- layering rules

## Architecture Evolution Support

The initializer also supports:

- constitution refinement
- architecture evolution
- migration planning
- architecture standard extraction

By using explicit markdown files, extensions remain decoupled, and all constraints and decisions are fully reviewable in Git.

## Quick Start

Choose the path that matches the repository state.

### Brownfield Quick Start

Use this path when the repository already contains application code.

1. Install

```text
specify extension add architecture-guard
```

2. Map the existing codebase

```text
/ag-init-brownfield
```

This is the Brownfield Discovery + Verification entrypoint.
If you are specifically cleaning up duplicated logic, follow the [DRY Cleanup Guide](dry-cleanup.md) after the brownfield mapping pass.

3. Run Architecture Workflow

```text
ag-workflow
```

Outputs:

- architecture alignment status
- detected violations with severity and priority
- suggested refactor tasks
- evolution proposals

4. Review Violations and Apply Fixes

```text
ag-apply
```

This injects refactor tasks into the technical design and task artifacts so the AI has explicit guidance to fix architectural debt while implementing features.

### Greenfield Quick Start

Use this path when the repository is greenfield.

1. Install

```text
specify extension add architecture-guard
```

2. Initialize Constitutions

```text
/ag-init
```

This creates or updates:

- `.specify/memory/constitution.md` - governance and engineering standards
- `.specify/memory/architecture_constitution.md` - architecture rules and boundaries
- `.specify/memory/security_constitution.md` - security standards

3. Run Architecture Workflow

```text
ag-workflow
```

4. Review Violations and Apply Fixes

```text
ag-apply
```

This injects refactor tasks into the technical design and task artifacts so the AI has explicit guidance to fix architectural debt while implementing features.


## Commands

| Command | Phase | Output | When To Use |
| --- | --- | --- | --- |
| `init-brownfield` | Setup | Current-state baseline, app root detection, boundary map, and brownfield notes | When the repository already contains application code and you need to understand the existing system first |
| `init` | Setup | `.specify/memory/constitution.md`, `.specify/memory/architecture_constitution.md`, `.specify/memory/security_constitution.md` | Once at project start; rerun to refine standards |
| `consolidate-specs` | Context maintenance | `specs/system_context.md` | Refresh the compact local fallback used only when Flash-Mem is unavailable or insufficient |
| `governed-discover` | Orchestration | Architecture-aware discovery brief with alignment notes, rejected options, assumptions, and handoff prompt | Use before specification when the feature idea needs discussion against existing architecture constraints |
| `governed-spec` | Orchestration | Specification and Clarification with `flash-mem` synthesis first + security + architecture, plus auto-fix loop | Use when `flash-mem` and Security Review are installed to start from specification |
| `governed-delivery` | Orchestration | Resume governed delivery from an active specification through plan and task generation, with optional memory context, gates, reconciliation, and analysis | Recommended entry point after specification |
| `governed-delivery-team` | Orchestration | Team delivery flow with approved User Stories (`user-stories/<feature>.md` + per-item `user-stories/<feature>/<story-id>.md`), optional `.architecture-guard/backlog.yml` breakdown, and optional Jira/GitHub Issues sync before planning and task generation | Use when stakeholders need to approve business intent or decompose a feature into stories/backlog items before engineering proceeds |
| `governed-archive` | Finalization | Archives a completed feature after verification, with explicit approval for changelog, memory, Git, and cleanup actions | Use only after implementation is verified |
| `governed-backlog` | Orchestration | Run report of a queue of groups from Jira, [Beads (`bd`)](https://github.com/steveyegge/beads), or `backlog.yml`: lane, state, pull request, and park reason per group, with resumable state in `.architecture-guard/queue.yml` | Use when several prioritized stories, bugs, and tasks should be delivered as one pull request per group |
| `review-pr` | Review | Read-only pull-request review draft with inline comments, severity/blocking labels, re-review tracking, and optional **Approve with comments** | Use when reviewing someone else's pull request on GitHub, GitLab, Bitbucket, Azure DevOps, or plain git |
| `pr-feedback` | Review / Triage | Three-gate feedback flow (local: triage, fixes, tests; remote: commits, push, replies, threads; merge), green own-PR merge with a just-in-time re-check, post-merge base sync, head-branch deletion, and linked-worktree cleanup suggestion | Use when addressing review feedback and CI checks on your own pull request, or when merging it once green |
| `pr-queue` | Orchestration | Run report of a queue of pull requests: the action chosen and why, state, result, and park reason per entry, with resumable state in `.architecture-guard/pr-queue.yml` | Use when you have several pull requests to review or to answer feedback on |
| `ag-workflow` | General Review | Violations, severity and priority, refactor tasks, evolution proposals | Entry point for end-to-end review; good for dashboards |
| `ag-review-artifacts` | Validation | Validates planning artifacts (spec, plan) against constitution without reviewing code; reads only the base-branch locations the artifacts cite to confirm their premises | After `/specify` or `/plan` |
| `ag-review-implementation` | Validation | Validates implementation codebase against planning artifacts, constitution, and the 37-rule [SonarLint Code Quality Bundle](../sonar-rules/README.md) (`java`, `javascript`, `php`, `python`, `typescript`) | After `/implement` |
| `violation-detection` | Detection | Drift summary, boundary violations, module coupling | Focus on specific architecture problems |
| `refactor-generator` | Planning | Refactor task generation | After review; convert violations to non-blocking refactor tasks |
| `ag-apply` | Implementation | After refactor decisions | Inject refactor tasks into `tasks.md` and the technical design artifact using the approved review context |
| `ag-verify` | Verification | Implementation verification report with task fulfillment, architecture, and hygiene findings | Final gate after implementation to ensure all tasks are delivered, with cached memory context if available |
| `ag-e2e-testing` | Testing | E2E decision (UI, API, both, or Skip) with Playwright scenarios traced to acceptance criteria; follows the persisted testing strategy and focused critical-journey/critical-negative policy; workflow-bound dispatch during implementation is read-only verification, while authoring belongs to `ag-governed-test`; a remote target must be the project's own approved test/staging environment (production refused) with readiness check and served revision | After the spec is accepted, to plan e2e coverage, or after implementation to write and run the tests |
| `ag-governed-test` | Testing | Senior functional test SDD lane for local and the project's own remote test/staging target: follows the persisted `testing_strategy` contract and approved feature overrides; functional case records (manual and automated renditions) with confirmed case types, change-level `test-scenarios`, `test-plan`, and `test-tasks` artifacts, case-first comprehensive positive/negative cases for semi-automated Playwright MCP testing, functional negative classes with security attacks excluded to `security-review` while requirement-named permission/role/tenant behavior uses authorized accounts, per-case levels, red-first proof, revision binding, regression impact and suite tiers, run-scoped data, performance measurement via `evidence_first`, `ui_governance` for rendered UI, scripted, AI-interactive, human-assisted, and human-executed methods with step evidence and named performers, optional live observation, test-code-only writes with separate product defect reporting (including step-by-step manual reproduction), positive/negative Playwright tests, narrated demo scene, run/verify, coverage confirmation with `unsafe gap` classification, conditional `test-report.md`, internal read-only test review, and before/after evidence for non-feature cases. Opt-in explicit application-scope paths let `ag-functional-audit` reuse the lane without an active change while change-scoped behavior remains the default | During discovery/spec generation, directly for testing-only tasks with criteria or a draft when code is already implemented, or after development implementation to create tests and record visual proof |
| `ag-test-guide` | Testing | Manual rendition of the same confirmed functional cases (Go to / Do / Expect / Pass-Fail + evidence, same case IDs), including `not measured` evidence and lower-level cases; no disjoint checklist. Accepts an explicit case artifact path and checklist destination without an active change; when both case and evidence sets are empty it writes nothing | After the test lane or implementation, when a person runs or verifies a case manually |
| `ag-test-catalog` | Testing | Lists Architecture Guard-managed functional and E2E tests from case artifacts and configured `e2e.path` with `scripted`, `AI-interactive`, `human-assisted`, or `human-executed` method labels; configures validated named non-production `test_targets` when missing without storing credentials (credentials stay in environment variables) or writing under `--yes`; delegates selected reruns to existing Playwright commands, `ag-governed-test`, and `ag-test-guide` with approval, production-refusal, readiness/revision, honest-fallback, and case-ID reuse rules; keeps deterministic E2E in blocking deployment CI while manual/QA and AI-interactive stay out by default | To see which functional/E2E tests exist, configure named test targets, or re-run selected tests through existing capabilities |
| `ag-functional-audit` | Testing | Customer entry point for functional testing of any scope, independent of a change: plain-language goals, scope, depth, and safe environment in one confirmation; Epic and controlled exploratory scope through the shared `functional_tester` contract; read-only functional discovery into `.architecture-guard/functional/inventory.md`; authoritative cases in `.architecture-guard/functional/cases.md`; separate coverage dimensions in `.architecture-guard/functional/coverage.md`; delegated Playwright tests and manual guides through `ag-governed-test` and `ag-test-guide`; failure classification and defect handoff; consolidated report in `.architecture-guard/functional/reports/<YYYY-MM-DD>.md`; persistent baseline; optional non-blocking Security Review. Tests and evidence stay in the application repository under `e2e.path` and `e2e.evidence` | Testing existing functionality, from one defect to the whole application, without acceptance criteria or a specification |
| `ag-release` | Release | Canonical manifest version owner, drift-safe semantic bump classification from committed changes, synchronized current-version docs and release notes without history rewrites, approved local commit and annotated tag, and an explicit Gate 2 host release publication through the forge adapter with conflict guards | When preparing a release from committed changes and syncing all documented version surfaces |
| `ag-audit` | Audit | Whole-codebase drift, correctness, and performance report against the constitution (or best-practice fallbacks), with proposed evidence-first backlog items | Adopting Architecture Guard on an existing codebase, or checking for drift; read-only, report written only after approval |

### Artifact premise grounding

`ag-review-artifacts` checks claims about existing paths, named symbols, and current behavior against the destination branch without reviewing implementation quality. Pass the destination as **Base ref** when known; for a multi-repository change, name a base ref for each owning repository. Otherwise the review uses each repository's fetched default branch. It reports the ref and commit per repository, and marks grounding unavailable for repositories whose destination cannot be resolved.

Paths proposed for creation are checked for name collisions, not reported missing. Grounding covers up to 40 premises by default and records remaining ones as not grounded. Referenced pull requests or tickets are checked read-only when a host action is available; otherwise their state is not checked. The review also checks coverage of privileged or irreversible paths and flags absolute guarantees that lack a mechanism or verification task.

### Scope routing and review triage

`templates/scope_assessment.md` sizes work as **small** or **large** from the number of stories, declared boundaries or repositories touched, dependencies between items, the largest item size, and unknowns, using the `backlog_item` size scale and lanes. Security-sensitive work takes the full lane and Security Review, and raises work with more than one item to large. `ag-governed-discover` uses it to recommend `ag-workflow` (small work, or large work that forms one group with no spike, when neither needs stakeholder User Story approval), `ag-governed-delivery-team` for small work that needs that approval, or `ag-governed-delivery-team` followed by `ag-governed-backlog` (large work with more than one group, or one group that contains a spike or needs stakeholder User Story approval). `ag-review-implementation` uses its `## Triage` rules to mark each finding `fix-now` or `defer`, and drafts a backlog item for each deferred one without writing it; blocking findings are never deferred. Thresholds live under `routing.scope` (`large_at_stories`, `large_at_boundaries`, `large_at_size`, `fix_now_max_size`).

`templates/backlog_queue_check.md` runs in discover, workflow, spec, and team delivery when they start new work. It reads `.architecture-guard/queue.yml` from the main checkout (also from a worktree), and when a backlog run is unfinished it offers **Add to queue**, **Run directly**, or **Resume backlog first** with a recommendation based on overlap with the queued groups. `ag-functional-audit` uses only its detection and overlap check, and shows any overlap in its single confirmation.

### Evidence-first fixes

`templates/evidence_first.md` applies to every governed change with a bug or performance item. Tasks start with a test that fails for the bug's stated cause, or a baseline that records a measurement and a checksum of the result. Implementation does not start the fix until that evidence is recorded, and verification captures it again and compares. A measurement that cannot be taken locally is labelled `not measured` and handed off as manual capture steps. A one-line fix covered by an existing test is exempt when the task list names that test.

### Ponytail Core

All commands load `templates/ponytail_core.md`. The contract applies an ordered YAGNI-to-minimum-code ladder, requires root-cause caller tracing, preserves a correctness and safety floor, requires a runnable check for non-trivial logic, and requires a recommendation on every Open Question. Framework presets add vocabulary but cannot require a layer or dependency without repository evidence.

See [Framework Presets](presets.md) for the supported built-in frameworks, init interview coverage, review boundaries, guardrails, and custom-preset structure.

# Optimizer-Aware Memory Flow

Architecture Guard integrates with `flash-mem` as the runtime SQLite-backed optimizer to provide high-performance, token-efficient reviews. The legacy `memory-hub` name is reference-only and deprecated.

### Enabling the Optimizer

In your local Spec-Kit project, ensure the optimizer is enabled:

```yaml
# .specify/extensions/memory-md/config.yml
optimizer:
  enabled: true
```

### Benefits

- targeted retrieval: only reads architectural decisions relevant to the current feature
- self-learning: reviews trigger the durable-memory capture alias, and the formal capture flow proposes entries and requests user approval
- lower latency: reduces context window bloat by avoiding massive markdown file reads

| Command | Phase | Optimizer-Aware Output | When To Use |
| --- | --- | --- | --- |
| `governed-discover` | Orchestration | Discovery brief with `flash-mem` synthesis first + architecture-aware discussion + governed-spec handoff | Use when companion extensions are installed and feature ideas should be shaped before specification |
| `governed-spec` | Orchestration | Specification and Clarification with `flash-mem` synthesis first + security + architecture + auto-fix loop | Use when `flash-mem` and Security Review are installed to start from specification |
| `governed-delivery` | Orchestration | Resume governed delivery from an active specification through plan and task generation, with optional memory context, security review, architecture gates, task reconciliation, and analysis | Suggested flow after specification; rerun safely to resume |
| `governed-delivery-team` | Orchestration | Team delivery flow with an approved User Story before planning and task generation | Suggested for stakeholder-reviewed delivery |
| `governed-archive` | Finalization | Archives a completed feature after verification, with explicit approval for changelog, memory, Git, and cleanup actions | Use only after implementation is verified |
| `governed-plan` | Orchestration | Generate and validate a technical plan with optional memory context, Security Review, and Architecture Guard checks | Use when `flash-mem` and Security Review are installed |
| `governed-tasks` | Orchestration | Generate or reconcile implementation tasks, then analyze security, architecture, migration, and refactor coverage | Use when companion extensions are installed |
| `governed-implement` | Orchestration | Execute implementation tasks, then review the result against available security and architecture constraints | Use for end-to-end implementation with governance |

> Use `ag-governed-delivery` as the suggested plan-to-tasks flow. Use `ag-workflow`, `ag-review-artifacts` or `ag-review-implementation` directly for standalone reviews; the individual `ag-governed-plan` and `ag-governed-tasks` commands remain available for targeted recovery.

> `ag-apply` targets the technical design and task artifacts. If architectural issues are found in the specification stage, refine the specification before generating a technical plan. When `flash-mem` is available, use the cached synthesis and approved review output before writing back.

## Budgeted Architecture Context Retrieval

Create `.specify/config/architecture_guard.yml` from the bundled `templates/architecture_guard_config.yml`:

```yaml
schema_version: "1.0"

context:
  mode: budgeted
  fallback_file: specs/system_context.md
  stale_policy: regenerate
  flash_mem:
    initial_result_limit: 5
    full_entry_limit: 3
```

Missing or invalid configuration preserves targeted Flash-Mem-first behavior. In budgeted mode, commands load mandatory active artifacts and constitutions, query at most five Flash-Mem summaries initially, and expand at most three full entries unless a named conflict requires more. A sufficient Flash-Mem result prevents `system_context.md` from loading.

The fallback is stale when its manifest omits a current spec, lists a missing spec, a source is newer, current artifacts materially conflict, or freshness cannot be established. `regenerate` refreshes it through `consolidate-specs`; `targeted` skips it and opens only sources required for named gaps.

This mode is designed to reduce repeated historical-spec context, not mandatory active-feature context. Verify savings with representative project workflows before describing them as an optimization.

Use the [Budgeted Context Benchmark](context-budget-benchmark.md) for the required fixture profiles, scenarios, measurements, and acceptance criteria.

Use the [Layer Critique Measurement](layer-critique-measurement.md) to measure whether critique level `high` catches seeded defects at the expected layer.

## Installation

### From Registry

```text
specify extension add architecture-guard
```

### From a Release Artifact (ZIP)

These examples use the `v3.23.0` release tag.

```text
specify extension add architecture-guard --from \
  https://github.com/DyanGalih/architecture-guard/archive/refs/tags/v3.23.0.zip
```

### Global Preset Usage

Built-in presets are documented in [Framework Presets](presets.md). Use a global preset when the built-in adapter does not cover an organization-specific convention or an additional framework.

If you manage multiple projects using the same framework (e.g., Laravel), you can create a global preset and link it to Architecture Guard for greenfield setups.

**Example: Global Laravel Preset**

1. Create your preset somewhere on your system (e.g., `~/.specify/presets/laravel-architecture.md`).
2. Add the Architecture Guard extension and apply the preset URL:

```bash
specify extension add architecture-guard --from \
  https://github.com/DyanGalih/architecture-guard/archive/refs/tags/v3.23.0.zip
```

### From a Local Developer Artifact

```text
specify extension add architecture-guard --dev /path/to/architecture-guard
```

### From GitHub

```text
specify extension add architecture-guard --from \
  https://github.com/DyanGalih/architecture-guard/archive/refs/tags/v3.23.0.zip
```

## Source provenance

The shared `source_provenance` contract owns source identity, approved baselines, comparison, and coverage reporting. Resolve it with `architecture-guard resolve template source_provenance`; existing local overrides and lean/vendor resource rules apply.

Store `## Source Provenance` in the adapter-resolved proposal, otherwise the spec. Use one owner for multiple specs. No-delta changes use the existing Stories owner. Story artifacts preserve the section when handed to specification generation.

| Field | Meaning |
| --- | --- |
| source_id / role | Stable local ID; `origin` or `sync-destination` |
| provider / identifier | GitHub host plus owner/repository#number; Jira site plus key; local owning repository/path; or explicit conversation/other provider |
| locator | Canonical URL or workspace-relative local path; none for an unlinked conversation |
| observed_revision / observed_at | Actual version/update metadata and ISO UTC read time, or an explicit unavailable reason |

Baseline rows retain source ID, stable criterion ID, sanitized criterion text, local requirement IDs (or Stories IDs), included/excluded disposition, and approval evidence. Exclusions require an approved rationale. Do not retain full tickets, secrets, or unnecessary personal data. A sync destination in sync_status.json does not establish an origin. A bare #123 or Jira key without site context is ambiguous.

Source Alignment reports each source's retrieval, baseline, mappings, findings and drift. Overall status is `Aligned`, `Findings`, `Degraded`, or `Not Applicable`. An unreadable source is `Unavailable` individually and Degraded overall; partial/redacted reads and missing baselines also degrade coverage. A legacy spec without provenance is Degraded, while explicit conversation-only work has no external alignment to check. Mixed sets retain every source's result.

Verification uses `Verified`, `Partial`, `Missing`, `Contradicted`, or `Not Applicable` for approved criteria, with code/test evidence or explicit gaps; Not Applicable needs an approved rationale. Latest-source drift stays separate from approved-baseline delivery. Only explicit project policy requiring source access at the applicable gate makes unavailable access blocking. No new sync configuration key is required.

Retrieval uses registered exact-target GitHub/Jira read capabilities or contained local paths, including symlink checks; unsupported providers retain references with unavailable coverage. No arbitrary URL fallback, token request, embedded command execution, tracker write, or automatic scope expansion is authorized. These prompts establish workflow obligations; they do not implement a provider client or guarantee live provider availability.


---

## Additional Operational Guides & Configuration Notes

- **Related Guides**: [Pull Request Engineering](pull-request-engineering.md) · [Engineering Assurance](engineering-assurance.md) · [Engineering Intelligence](engineering-intelligence.md) · [Standalone Usage](standalone-usage.md)
- **Critique Level (`critique.level: high`)**: Configured in `.architecture-guard/config.yml`; runs one upstream artifact critique pass per SDLC layer (`## Upstream Critique`), halting at human gates on `over-building` or `unsafe gap` findings.
- **GitHub PR Helper (`architecture-guard pr`)**: Subcommands `threads`, `reply --thread <id> --file <path>`, `resolve --thread <id>`, and `comment <number> --file <path>` wrap GitHub GraphQL/REST safely without passing body text inline on the shell.
- **Multi-Repository Symlink Containment**: Configured `repositories` in `.architecture-guard/config.yml` resolve strictly inside the workspace root. `archive` rejects symlinked source/destination/changes paths escaping the repository, `resolve` rejects traversal and symlinked resource files escaping their owning root (though a symlinked local template override directory itself can still resolve outside), and `hygiene` checks owning-repository containment for cited governance documents rather than every scanned file.
- **Distribution Boundary**: The npm package (`package.json`) is the authoritative CLI distribution; `extension.yml` provides legacy SpecKit extension metadata and does not govern standalone CLI resolution.
