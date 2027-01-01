## Unreleased

- **Landing professional-portfolio design audit**: Refines the static landing
  website with shared semantic light/dark tokens, consistent typography and
  section hierarchy, accessible theme/menu/modal/icon/reduced-motion behavior,
  responsive overflow handling, and local before/after automated Playwright plus
  manual verification. Preserves existing content, version, brand palette,
  zero-build static delivery, runtime dependencies, and CI behavior. Local
  Playwright E2E tooling requires Node >=20 while the runtime CLI retains
  Node >=18.
- **Design Guard initialization and MotionSites attribution**:
  `architecture-guard init` now configures Design Guard interactively or via
  `--design-enhanced`, `--no-design-enhanced`, and `--design-profile <profile>`
  while preserving Standard as the backward-compatible default, existing valid
  settings/unrelated configuration, UI-template independence, and non-UI
  neutrality. Invalid/conflicting input fails before workspace writes, init
  summary and `validate-setup` report effective mode/profile, and docs add
  onboarding/profile/upgrade examples. README credits acknowledge MotionSites AI
  as an external creative design reference without embedding or bundling
  upstream material or adding a dependency/provider.
- **Strategy-aware testing lanes**: Existing test, audit, catalog, verification,
  release, and production-boundary owners now carry the shared
  `testing_strategy` contract through independent mechanism gates and
  revision-bound evidence. Required missing Playwright MCP is reported
  `Unmet`/`BLOCKED` while deterministic checks continue separately; confirmed
  defects retain numbered manual reproduction and suspected findings stay
  distinct. Related revisions stale affected approvals conservatively,
  semi-automated/exploratory work remains outside CI by default, and release or
  deployment consumes matching approved evidence without running MCP. No new
  runner, schema, dependency, testing config block, or CI workflow is added.
- **Design Guard core**: Extends the shared `ui_governance` contract with
  optional, advisory enhanced design inventory, profile, brief, traceability,
  preservation, and untrusted-content guidance while preserving existing
  resources and non-UI behavior.
- **Design Guard evidence**: Extends the shared `ui_governance` contract with
  visual QA planning, revision-bound rendered evidence validation, honest
  accessibility/interaction coverage, policy-derived design findings, safe
  verify/PR evidence reuse, and truthful documentation/evaluation. Reuses
  existing `testing_strategy`, test, report, review, and verify owners without a
  new runner, report store, dependency, or CI workflow.
- **Design Guard reference policy**: Defines optional read-only pinned reference
  research with source/path/license/revision/purpose/decision provenance, local
  constitution/brief authority, safety/unavailability limits, and read-only
  provider evaluation/adoption boundaries. No provider SDK/MCP, paid account,
  cloned repository, automatic remote loading, or external mutation is added.
- **Design Guard baselines**: Extends the shared `ui_governance` contract with
  approved visual-baseline identity/reuse, compatible before/after comparison
  and regression triage classes, documented narrow threshold/mask approval, and
  honest report/verification reuse. Reuses existing project Playwright baselines
  and report/verification owners without a separate image-diff engine, report
  store, dependency, or CI workflow.
- **Design Guard initial-baseline approval**: Clarifies that initial visual
  baselines accept recorded baseline absence plus the proposed capture as
  approval evidence while baseline updates keep explicit before/after approval
  and automatic updates, secret-containing captures, and unapproved baseline
  commits remain refused. Reuses existing project Playwright baselines and
  report/verification owners without a new dependency, runner, image-diff
  engine, report store, or CI workflow.

- **Design Guard baseline revision compatibility**: Clarifies that an approved
  baseline may come from an earlier revision while current-run evidence must
  match the reviewed revision and other baseline identity fields must remain
  compatible; incompatible identity or reviewed-revision mismatches are
  non-comparable and never drift or regression verdicts. Reuses existing
  project Playwright baselines and report/verification owners without a new
  dependency, runner, image-diff engine, report store, or CI workflow.

- **Design Guard motion and animation**: Extends the shared `ui_governance`
  contract with context-aware motion principles covering interaction categories,
  orchestration, timing, interruption, responsive behavior, reduced-motion
  alternatives, and no-animation fallbacks while keeping profiles advisory and
  project constitutions/tokens authoritative. Adds animation technology
  assessment preferring existing CSS, browser, and framework-native capabilities
  and refuses mandatory external animation libraries or new dependencies,
  providers, runners, skills, or templates.
- **Design Guard UI and motion performance**: Adds UI performance guidance for
  LCP, CLS, INP where measurable, main-thread work, bundle sizes, animation
  rendering cost, mobile performance, CPU/GPU/memory use, continuous-animation
  overhead, layout recalculation, browser compatibility, and compositor-friendly
  techniques; requires comparable baseline and post-implementation measurements,
  rejects claims without supporting measurements, and reports missing or
  unmeasurable evidence as `not measured`/`not verified` without inventing
  thresholds. Reuses existing `testing_strategy`, `evidence_first`,
  `performance_review`, report, and verification owners without a separate
  report store, runner, dependency, or CI workflow.

- **Testing strategy foundation**: Adds the shared `testing_strategy` contract
  covering automated logic, focused automated Playwright E2E, semi-automated
  Playwright MCP functional testing, and AI-assisted exploratory testing.
  Discovery determines browser applicability, asks explicitly for options A/B/C/D
  and the conditional E2E CI/CD question (only for A/C), reuses approved
  decisions, supports explicitly approved feature overrides, never silently
  selects a strategy, and records decisions in `## Testing Strategy`.
  `.architecture-guard/config.yml` supports an optional validated `testing`
  block reported by `validate-setup`; absence preserves existing behavior,
  dependencies, and CI. Specification and team delivery persist approved
  decisions only at their Write Approval Gate. Semi-automated testing is
  excluded from CI/CD by default, and confirmed defects include step-by-step
  manual reproduction.

- **Test catalog** (`ag-test-catalog`): Lists Architecture Guard-managed
  functional/E2E tests from case artifacts and configured `e2e.path` with
  `scripted`, `AI-interactive`, `human-assisted`, or `human-executed` method
  labels, excluding unmanaged unit/integration tests. Named non-production test
  targets live in `.architecture-guard/config.yml` under `test_targets` and are
  validated by the config owner and reported by `validate-setup`; interactive
  `init` and the catalog prompt for missing targets only with explicit approval,
  while `--yes` never prompts and stores no targets. Credentials stay in
  environment variables and are never stored. Selected reruns delegate to
  existing Playwright commands, `ag-governed-test`, and `ag-test-guide`, with
  approval, production-refusal, readiness/revision, honest-fallback, and
  case-ID reuse rules preserved; deterministic E2E stays in blocking deployment
  CI while manual/QA and AI-interactive stay out by default.
- **npm Trusted Publishing**: Stable published GitHub releases now run
  `.github/workflows/npm-publish.yml`. Before checkout, the workflow verifies
  `DyanGalih/architecture-guard`, resolves the release tag (including annotated
  tags) to the immutable release SHA, and checks out only that SHA. It then
  requires `v<package.json.version>`, installs from `pnpm-lock.yaml` with
  frozen-lockfile behavior, requires npm CLI `>=11.5.1`, runs lint/build/tests,
  and publishes with OIDC provenance and public access. Prereleases, wrong
  repositories/remotes, tag drift, failed checks, and missing OIDC trust fail
  closed; no `NPM_TOKEN` is used.
- **One-time npm setup**: In the npm package's Trusted Publishers settings,
  register GitHub Actions for repository `DyanGalih/architecture-guard` and
  workflow file `npm-publish.yml` before the first release.
  Do not create an npm token for this workflow. After publication, manually
  verify the npm package version matches the release tag, the provenance
  statement identifies this repository/workflow, and the published files are
  the intended package contents.
- **Senior functional tester contract** (`functional_tester`): Adds one shared
  template that `ag-functional-audit` and `ag-governed-test` apply. A customer
  can request testing of any scope in ordinary language, from one reported
  defect or Epic to the whole application, and confirms recommended defaults
  once. A narrower audit runs only the approved cases, and queued backlog work
  on the same files is shown before the customer confirms.
- **AI-interactive and human-assisted testing**: Confirmed cases can run through
  an available browser capability or with human help for a step such as sign-in.
  Interactive passes need tool-returned evidence for every step, are reported
  apart from Playwright, and do not remove the script requirement where
  automation is feasible. Secrets stay with the customer.
- **Live observation**: The customer can watch real test runs in a visible
  browser with safe checkpoints. Observation is opt-in, separate from recording,
  and refused in CI.
- **Changed coverage rule**: A criterion is covered by a passing automated run,
  a qualifying AI-interactive pass, or a recorded manual result; previously only
  automated and manual results counted. A combined case qualifies step by step.
- **Changed routing**: When `ag-workflow` or `ag-governed-discover` receives a
  user-started testing request without acceptance criteria or a discovery draft,
  it now goes to `ag-functional-audit`. Requests with either still go to
  `ag-governed-test`, and calling that lane directly is unchanged.
- **Host limits**: Interactive, assisted, and observed runs depend on the host's
  browser, display, and capture controls. A missing capability is reported as
  `Unmet`; scripted testing is unaffected. No new dependency is required.
- **Autopilot**: Human assistance, exploration charters, and prerequisite
  installs in the test lane always stop for the user.

## 3.24.0

- **Design workflow continuity and behavioral evals** (`#147`): strengthens Standard/Enhanced Design Guard continuity across discovery, spec, plan, tasks, implementation, review, and verification; adds analysis-driven activation guidance and the behavioral evaluation matrix in `docs/design-intelligence-evaluation.md`.

## 3.23.0

- **Design Guard & Design Craft** (`#133`, `#135`–`#146`): adds the unified AI-first design intelligence workflow, native Design Craft foundation (motion, storytelling, reference selection, visual critique), evidence/baseline contracts, motion performance guidance, `init` configuration flags (`--design-enhanced`, `--design-profile`), MotionSites attribution, and resource integrity/package validation.
- **Strategy-aware testing & modern Playwright** (`#130`–`#132`, `#134`): adds the `testing_strategy` contract, discovery selection, independent mechanism gates, modern Playwright/SPA navigation rules, per-run dynamic data, and bounded 1–2 step recovery with discovered bug tracking.
- **Landing design, accessibility, and verification** (`#138`): updates the static landing site with semantic light/dark tokens, accessibility/reduced-motion improvements, and local Playwright E2E tooling (`test:e2e`, `@playwright/test` in `devDependencies`).
- **Release test fix** (`#148`): scopes the Design Guard motion `package.json` dependency assertions to runtime dependencies (`dependencies`, `optionalDependencies`, `peerDependencies`) and `devDependencies` (animation libs only).

## 3.21.0

- **Managed test catalog** (`ag-test-catalog`): adds the managed test catalog capability with validated non-production target handling and governed reruns.
- **Hardening and trusted publishing**: hardens test-target parsing/validation and PR conflict handling, and adds trusted npm publishing with provenance.
- **Landing and documentation**: adds Guard Ranger role branding and updates related release documentation.

## 3.20.0

- **Senior functional tester contract** (`#124`): Adds a shared functional
  tester contract with AI-interactive, human-assisted, observed, and
  risk-aware testing behavior.
- **Persisted discovery source of truth** (`#123`): Persists approved
  discovery summaries and makes them authoritative across governed delivery.
- **Workflow and production boundaries** (`#121`): Tightens review, hygiene,
  merge-strategy, and production-boundary enforcement across governance flows.

## 3.19.0

- **Persisted discovery source of truth**: Adds the required `discovery` adapter
  path key (for example, OpenSpec maps it to
  `openspec/changes/{change}/discovery.md`), so custom adapters must add the
  mapping before installation succeeds. `ag-governed-spec` and
  `ag-governed-delivery-team` persist the approved Discovery Summary Draft after
  the Write Approval Gate while discovery remains read-only; delivery derives its
  User Story, specification, plan, and tasks directly from the persisted draft;
  `ag-verify` treats it as authoritative when present, blocks on missing,
  unreadable, or contradictory discovery, and records discovery-absent changes as
  Not Applicable.
- **Application-wide functional audit** (`ag-functional-audit`): Adds an
  interactive, plain-language functional quality assessment for applications
  without a specification or active change. Discovers existing functionality
  into `.architecture-guard/functional/inventory.md`, confirms risk-based
  cases in `.architecture-guard/functional/cases.md`, reuses
  `ag-governed-test` and `ag-test-guide` for Playwright tests and manual
  guides, reports separate coverage dimensions in
  `.architecture-guard/functional/coverage.md` and a consolidated report under
  `.architecture-guard/functional/reports/<YYYY-MM-DD>.md`, classifies
  failures with confirmed application defect handoff, and keeps Security
  Review optional, advisory, and non-blocking.
- **Functional test defaults in discovery**: Discovery now classifies change
  kind and defaults development work to positive and negative functional
  coverage, records a non-behavioral skip path, and continues solo
  implementation into the governed test lane.
- **Test-lane contract alignment**: Implementation dispatches
  `ag-governed-test` even when approved scenarios are absent, reruns
  verification after test-lane writes, gates readiness on test results,
  honors explicitly approved behavioral `Skip` results, and requires
  per-behavior negative-path elicitation.

## 3.18.0

- **Senior functional test cases**: Extends `ag-governed-test` with one
  reusable functional case record that is both manually runnable (`ag-test-guide`)
  and automated by Playwright, functional negative classes with security testing
  delegated to `security-review`, local plus the project's own remote
  test/staging targets (production refused; writes need disposable/seeded data
  and per-run approval), per-case levels, red-first proof for fixes, revision
  binding and readiness, regression-impact selection, `smoke`/`regression`
  tiers, run-scoped data markers, performance measurement through
  `evidence_first`, and `ui_governance` for rendered UI. Discovery asks test
  depth once; the specification carries it and escalates a contradicted `Skip`.
  The test lane confirms coverage (`AC -> case -> run result`), reports gaps or
  unexplained `Skip` as `unsafe gap` findings that always stop autopilot, and
  persists `test-report.md` beside test tasks only when a remote/manual run,
  stakeholder-facing change, or request requires it. Routine test-lane gates
  join autopilot eligibility; recording, cleanup, and tracker writes stay
  always-stop. Workflow-bound `ag-e2e-testing` dispatch is read-only.
- **Governed release skill** (`ag-release`): Adds one canonical version owner
  (a declared manifest such as `package.json` or `composer.json`, with an
  approved `VERSION` fallback), drift-safe baseline selection from an ancestor
  tag or the manifest-introducing commit, semantic major/minor/patch
  classification from committed changes, and synchronization of every
  current-version documentation mirror without rewriting historical release
  notes. Gate 1 previews and prepares the approved local release commit and
  annotated tag; Gate 2 requires explicit approval before non-force tag push
  and host release creation through optional forge `release-view` and
  `release-create` actions, with non-destructive conflict guards and manual
  fallback for hosts without a release API.

## 3.17.0

- **Governed test scenarios** (`#112`): Adds scenario-first `ag-governed-test`
  routing and a change-level `test-scenarios` artifact. The `test-scenarios`
  key is now required in every adapter (for example, OpenSpec maps it to
  `openspec/changes/{change}/test-scenarios.md`), so custom adapters must add
  that mapping before installation succeeds. `.architecture-guard/config.yml`
  must now express `e2e` as a map; scalar values are rejected, and the optional
  `e2e.evidence` key sets the workspace-relative destination for opt-in local
  demo recordings.
- **Governed test plan and tasks** (`#113`): Adds the required `test-plan` and
  `test-tasks` adapter keys (for example, OpenSpec maps them to
  `openspec/changes/{change}/test-plan.md` and
  `openspec/changes/{change}/test-tasks.md`). Custom adapters must add both
  mappings. Discovery now classifies `development` and `testing-only` work, a
  testing-only change can use the adapter's no-specification-delta marker, and
  preservation-mode `init` fails with the missing keys instead of reporting
  completion when a preserved built-in adapter is not ready for the new package.
- **Narrated demo recordings** (`#110`): Adds opt-in local Playwright demo
  evidence through the shared e2e demo helper, including before/after
  walkthrough recordings and `e2e.evidence` staging. Recording stays local and
  opt-in; CI remains recording-free.
- **Constitution module roles** (`#109`): Adds `Module and Folder Structure`
  with a fixed module-role vocabulary and Workspace Binding, `Naming and Coding
  Conventions` that record naming intent and language-neutral safety rules, and
  `Authorization and Access Control` with recorded authorization models. The
  governance constitution gains `Operational Standards`; `init` asks the
  module-structure and authorization-model questions.
- **Implement, review, and verify alignment** (`#108`): Aligns
  `ag-governed-implement`, `ag-review-implementation`, and `ag-verify` with the
  audit's prioritized whole-file evaluation order, so architecture, security,
  and correctness checks share one scope.
- **Housekeeping cleanup improvements** (`#105`, `#106`, `#107`): Adds
  automatic worktree inventory, the `housekeeping.include_origin` setting
  (local-only by default), and discovery of local submodules and nested git
  worktrees during cleanup.
- **Packaging** (`#111`): Fixes the npm package `bin` path so a globally
  installed `architecture-guard` CLI is preserved.

## 3.16.0

- **Active local-first housekeeping** (`#102`): Upgrades `ag-housekeeping` to an
  active single-pass propose-and-confirm workflow focused on mandatory local
  cleanup (with explicit merge-ancestry and ignored-file safeguards), concrete
  remediation suggestions for non-eligible items, and optional opt-in
  `git origin` / remote cleanup.

## 3.15.1

- **Global CLI documentation**: Documents global installation and direct
  `architecture-guard` invocation, and synchronizes the patch release
  metadata and public version surfaces.

## 3.15.0

- **UI templates and governance** (`#95`): Adds adapter-aware frontend layout
  scaffolding, an Ant Design template, local template override preservation,
  and framework-neutral UI governance for discovery, implementation,
  accessibility, and rendered verification.

## 3.14.0

- **Profile-aware E2E evidence** (`#91`, `#94`): Adds explicit CI/local execution profiles with bounded readiness and settling budgets, analyst-first E2E flow design, opt-in local HD evidence, sensitive-data warnings, and safe external-integration substitutes.
- **Safe merged-work cleanup** (`#92`): Adds guarded cleanup for registered worktrees and direct checkouts with merge evidence, retry-safe queue archival, and protected-branch safeguards.
- **PR feedback freshness** (`#93`): Rechecks review state and source freshness before posting feedback or resolving threads.

## 3.13.1

- **Analyst-only `init-brownfield` guardrails** (`#87`): Hardens `orchestration/init-brownfield.md` and `commands/init-brownfield.md` with explicit `## Guardrails` enforcing strictly read-only, analyst-only execution (zero file, config, constitution, git, or `flash-mem` writes; no writer subagents) and an in-conversation **Findings Log** table inside `Brownfield Recommendation Outline`.
- **Research and Evaluation Agenda** (`#86`): Adds `docs/research-agenda.md` documenting Architecture Guard's research motivation, 7 interconnected research areas, implemented-vs-hypothesis baseline (`0` recorded measurements disclosure), empirical evaluation principles, neutral reproducibility/resource requirements, and expected OSS contributions, cross-linked from `README.md`, `docs/engineering-intelligence.md`, and `landing/engineering-intelligence.html`.
- **Documentation & Website Expansion** (`#78`, `#79`, `#81`, `#82`, `#83`, `#85`):
  - Aligns README, landing-page copy, metadata, workflow documentation, and release language around Architecture Guard as a spec-driven engineering orchestration and governance layer for coordinated AI coding teams, distinguishing capability statuses and safety prerequisites.
  - Extracts shared header/footer navigation (`landing/components.js`) and adds dedicated landing and documentation guides for Intelligence (`docs/engineering-intelligence.md`), Governance & Delivery (`landing/governance-delivery.html`), Assurance (`docs/engineering-assurance.md`), Pull-Request Engineering (`docs/pull-request-engineering.md`), and Platform & Ecosystem (`landing/ecosystem.html`).
  - Improves `Read the Documentation` button contrast in light/active states (`#85`).
- **Fix: hygiene false positives & CI** (`#80`, `#84`): Fixes repository hygiene false positives (`#80`) and upgrades GitHub Pages workflow actions to Node 24 versions (`#84`).

## 3.13.0

- **Layer critique** (minor, non-breaking): `ponytail_core` gains a `## Layer Critique` section that applies only at critique level `high`. Each of the eight layers (discover, spec, plan, tasks, implement, review-artifacts, review-implementation, verify) runs one pass of 3–5 concrete checks against the artifact the layer before it produced and writes an `## Upstream Critique` section; `over-building` and `unsafe gap` findings stop at the layer's existing gate, an approved upstream artifact is never edited silently, and unresolved items are default decisions. At `standard`, nothing changes. The Safety Floor, Untrusted Content, Verification Floor, and Open Questions rules are unchanged. Seeded fixtures (`examples/layer-critique/`) and a manual protocol (`docs/layer-critique-measurement.md`) measure it; no result is claimed until it is run.
- **Audit**: new `ag-audit` skill (`orchestration/audit.md`). It audits every tracked file of each configured repository (or a given path), excluding generated, vendored, and gitignored files, in module batches, against the constitution only, never against specs. Each batch is reviewed by `ag-review-implementation` in a new `constitution-only` review basis: change-dependent checks report Not Applicable, findings are labelled `drift`, and without constitutions the rules come from the matching preset, then the Sonar rules, then the generic checklists, labelled `best practice (no constitution)` and never blocking. Findings become proposed backlog items with evidence-first criteria, in a report written to `.architecture-guard/audits/<date>.md` only after approval. Secrets are cited by location, never copied.
- **Critique level** (minor, non-breaking): `architecture-guard init --critique <standard|high>` saves `critique.level` in `.architecture-guard/config.yml`; interactive init and the `ag-init` interview ask once, recommending `standard`, and `--yes` keeps an existing valid level (an unknown one is replaced with `standard`, with a warning). A missing or unknown value means `standard` (unknown values warn in `validate-setup`, which reports the active level). `high` makes each phase also critique the artifact it receives and raise findings, never removing a safety rule or an approval gate; any run can use `--critique high` without changing the setting (`templates/ponytail_core.md` §Critique Level).
- **Fix: workspace containment follows symbolic links before `..`**: the shared guard behind `repositories` paths and governance readability (`insideWorkspace`, `resolvesInsideOwningRepository`) now resolves a path part by part the way the OS does. `hop/../x`, with `hop` linked outside the workspace, is rejected instead of being read as `<workspace>/x`, and a symbolic link that does not resolve (dangling, or a loop) counts as outside. Paths that stay inside, or don't exist yet, still work.
- **Test Guide**: new `ag-test-guide` skill (`orchestration/test-guide.md`). It writes `test-guide.md` beside a change's tasks, with steps only for the acceptance criteria that automated tests can't cover, including `not measured` evidence. Each step cites its criterion or evidence task, with Go to / Do / Expect and Pass/Fail, a before / expected / after evidence table captured before first, and a results summary for a ticket. Shared-environment steps follow `evidence_first` safety, steps that write data are marked, and the skill never runs them. An interactive page is offered only when the host can publish one, and only after approval. `evidence_first` now hands `not measured` capture steps to it.
- **E2E location**: `ag-e2e-testing` asks once where the end-to-end suite lives, saves it as `e2e.path` in `.architecture-guard/config.yml` after approval, and reuses it. The value is read only by the config owner (`cli/repositories.ts`) through a zod schema and must stay inside the workspace (no absolute path, `..`, or symbolic link escape); `validate-setup` reports it or fails.
- **Evidence-First Fixes**: new `templates/evidence_first.md`. Governed tasks put a test that fails for a bug's stated cause, or a performance baseline (measurement plus a result checksum), before the fix; implementation waits for that evidence; verification compares the after-evidence with it. Unmeasurable performance is labelled `not measured`, with capture steps for a manual check, and the backlog fix lane now references this one contract.
- **Fix: terminal handoff in governed reports**: `templates/agent_execution.md` adds a Terminal response handoff contract separating each governed run's recommendation from the approval it still needs, enforced across the standalone `ag-verify`, `ag-workflow`, and `ag-governed-archive` outputs, while `templates/autopilot.md` clarifies that always-stop triggers suspend execution only.
- **Fix: capability lifecycle & OpenCode session-root drift**: `templates/capability_composition.md` and `orchestration/verify.md` clarify that dispatch APIs or MCP services are not mandatory when direct command or in-session execution is supported and that definition readability alone does not prove `Callable`; `validate-setup` warns when OpenCode commands are discovered while the CLI working directory is outside the project root.

## 3.12.0

- **Autopilot Approval Governance & Run-Scoped Automation**:
  - Interactive CLI init prompt asking whether to activate autopilot approval, defaulting strictly to `No` / `false`, and persisting under `approvals.autopilot` in `.architecture-guard/config.yml`.
  - Non-interactive CLI flags `--autopilot` and `--no-autopilot` under `--yes` mode, with full backward compatibility (missing keys evaluate as `false` and re-running `init` preserves existing choices).
  - Standalone shared contract `templates/autopilot.md` resolvable via `architecture-guard resolve template autopilot`.
  - Updated Ponytail Core Untrusted Content rules permitting a single affirmative in-conversation run-start confirmation to cover routine intermediate gates.
  - End-to-end workflow gate orchestration across `ag-workflow` (Gates 0, 1, 2, 3), `ag-governed-delivery`, `ag-governed-spec`, `ag-governed-plan`, `ag-governed-tasks`, `ag-governed-implement`, and `ag-governed-backlog` (Gates Q, S, I).
  - Mandatory always-stop triggers on blocking findings (P0s), degraded security reviews, architecture ↔ performance conflicts, exhausted convergence loops, low-confidence recommendations, destructive/protected operations, external sync, and stakeholder sign-offs.
  - Strict pre-PR hard stop boundaries: Backlog Gate P and `ag-governed-archive` push/PR actions unconditionally halt for explicit human approval.
  - Structured audit trail logging (`### Autopilot Audit Trail`) recorded in delivery summaries and PR descriptions.

## 3.11.0

- **Scope-Aware Discovery Routing**: New `templates/scope_assessment.md` sizes work as small or large, reusing the `backlog_item` sizes and lanes. `ag-governed-discover` adds a Scope Assessment step and section and recommends `ag-workflow` for small work and `ag-governed-delivery-team` then `ag-governed-backlog` for large work; `ag-workflow` accepts a supplied Discovery Summary Draft without rerunning discovery. Large work whose breakdown forms a single group still runs as one flow, since the backlog run would deliver it as one change. Thresholds are configurable under `routing.scope` (boundaries default to 3).
- **Backlog Queue Check**: New `templates/backlog_queue_check.md`. Discover, workflow, spec, and team delivery detect an unfinished `ag-governed-backlog` queue (including from a worktree) and ask once per run whether to add the new work to the queue, run it directly, or resume the backlog first, with a recommendation based on overlap. It is read-only and never runs inside `ag-governed-backlog`. From a linked worktree of a bare repository or a checkout made with `--separate-git-dir`, where git does not record the main checkout, `queue status` stops with an error and the check asks for the main checkout, instead of reporting no queue.
- **Review Triage**: `ag-review-implementation` marks each finding `fix-now` or `defer`, drafts a backlog item for each deferred finding, and splits its Next Step into fix now and defer to backlog. Blocking findings are never deferred; inside a convergence loop triage is reported only.
- **Lean Backlog Queue Snapshots & Archived Groups**: New `architecture-guard queue status | snapshot | diff | archive` and `backlog list | show` commands. `ag-governed-backlog` stores lean item snapshots (a content hash instead of the item text), diffs a resume through the CLI, and archives finished and merged groups to `.architecture-guard/queue/archive/<yyyy-mm>.yml`, keeping an `archived` index so their items are never planned again. An interrupted archive finishes on the next run without duplicate records, and a reused group id never overwrites an earlier Discovery Summary. Older full snapshots still diff field by field, and without the CLI the queue keeps today's format. `backlog_queue_check` reads `queue status`; `validate-backlog` warns above 200 items or 256 KB. The new stdin reader retries `EAGAIN` from non-blocking pipes.
- **Security Review Capability Discovery & Lifecycle Separation**:
  - Decoupled 5 capability lifecycle states (`Discovered` -> `Registered` -> `Callable` -> `Invoked` -> `Completed`) from review verdicts (`PASSED`, `FINDINGS`, `UNAVAILABLE`, `DEGRADED`) in `templates/capability_composition.md`.
  - Added cross-host capability discovery heuristics and session working-directory drift diagnostics for OpenCode, Antigravity, Codex, and Claude Code.
  - Standardized invocation hierarchy: prioritized isolated read-only subagents with fallback to in-session execution under strict read-only constraints in `templates/agent_execution.md`.
  - Gated security-sensitive changes to report `Degraded` if formal security review is unexecuted or incomplete in `templates/change_checks.md`.
  - Added automated capability discovery checks to `architecture-guard validate-setup`.

## 3.10.0

- **Hardened Implementation Review & Operational Failure-Mode Checks**:
  - Added built-in, language-agnostic `merge-conflict-markers` hygiene rule (`hygiene-rules/merge-conflict-markers.md`, `cli/hygiene.ts`) that detects unresolved column-0 Git conflict markers (`CRITICAL`, `blocking: true` by default) while excluding valid Markdown Setext headings and nested code fences, without executing reviewed code.
  - Expanded `templates/correctness_review.md` to cover worker timeout/process kills (`SIGALRM`/`SIGTERM`), terminal-state idempotency in failure callbacks, pre-commit async dispatch, paired range-bound validation, stream-to-RAM buffering, POSIX `tempnam()` safety, and failure-path handle/writer cleanup.
  - Expanded `templates/change_checks.md` Check 5 to catch bulk-read/export authorization symmetry violations (CWE-863) and CSV/spreadsheet formula injection (CWE-1236).
  - Added `## Runtime & Operational Invariants` to the flat `presets/laravel.md` preset covering bounded queue retries/timeouts, atomic `failed()` terminal-state updates, `->afterCommit()`, streamed `Storage::put()`, `tempnam()`, CSV vs. typed-spreadsheet formula safety, and read-permission export symmetry.
- **Default-On Scoped Performance Governance & Architecture ↔ Performance Conflict Gate**:
  - Activated scoped `performance_review.md` by default inside `mode=architecture` in `ag-review-implementation` (opt-out via `--no-performance` or `review.performance: off`), preserving `mode=performance` for dedicated performance audits. Concrete crash, OOM, and unbounded stream-to-RAM defects remain actionable even when no `Performance Constraints` are declared; other growth-driver improvements stay advisory in `### Performance Insights`.
  - Enforced an explicit **Architecture ↔ Performance Conflict Permission Gate** across `ag-governed-implement` (Steps 3, 5.1, 6), `ag-review-implementation`, and `ag-refactor-generator` requiring user permission before applying a conflicting fix or generating conflicting refactor tasks.
  - Added trusted local diff-wide syntax and typecheck verification guidance for applicable files in `ag-verify` and `ag-governed-implement` while keeping `ag-review-implementation` strictly read-only and non-executing.
- **Source Provenance & Strict TypeScript**:
  - Preserve specification origins and approved requirement baselines; check original sources during artifact review and verification.
  - Enforce strict TypeScript compilation across application and test sources while preserving existing behavior.

## 3.9.0

- **PR Thread Governance & Review Operations (`architecture-guard pr`)**: Added native CLI commands wrapping `gh` and the GitHub GraphQL API for comprehensive PR thread management and comment posting:
  - `architecture-guard pr threads <pr>`: Query and inspect PR review threads with pagination support, filtering for unresolved vs resolved threads, file paths, line numbers, and comment details.
  - `architecture-guard pr reply <thread-id>`: Post replies directly to existing review threads from `--body`, `--body-file`, or stdin.
  - `architecture-guard pr resolve <thread-id>` / `unresolve <thread-id>`: Resolve or unresolve review threads with verified GraphQL mutations.
  - `architecture-guard pr comment <pr>`: Post top-level review comments to pull requests.
  - Full support for `--repo <owner/repo>`, enterprise GitHub host routing via `--hostname`, JSON formatted output with `--format json`, and strict input validation on PR numbers and comment bodies.
- **Governed Backlog Guardrails & Gate Enforcement**: Enforced mandatory artifact review (`ag-review-artifacts`) and post-implementation review in `ag-governed-backlog`. Enforced human gate halts (Gates Q, S, I, P) to prevent autonomous drift without explicit user approvals, protected approved spec deltas in fix-lane tasks, and scoped parked-group planned resets.
- **Autonomous PR Queue (`ag-pr-queue`) & Cross-Host Governance Synchronization**: Unified `ag-pr-queue` skills, commands, and workflows across Claude Code, Codex, Antigravity (`agy`), and OpenCode. Decomposed multi-host parallel agent team user stories with parent and child tracking. Added OpenSpec change specifications for Codex global agent configuration.

## 3.8.0

- **Host-Agnostic Correctness Review (`correctness-review`)**: `ag-review-implementation` adds a read-only Correctness Scan (step 7b, `templates/correctness_review.md`) that hunts logic defects in the changed code and its callers using file reading only, so it behaves the same on Claude Code, Codex, Antigravity (`agy`), and OpenCode. Each finding carries a concrete failure scenario, the smallest fix, and the test that proves it, is verified as `CONFIRMED` or `PLAUSIBLE` before it is reported, is labelled `Static analysis; not executed`, and never blocks by itself. `ag-review-pr`, `ag-pr-feedback`, `ag-governed-implement`, and `ag-verify` inherit it through delegation. Depth is `off`, `quick` (default, inline, at most 5 `CONFIRMED` findings), `standard`, or `deep` (read-only parallel reviewers and a fresh verifier when the host can dispatch them), set per run with `correctness=<depth>` or per project with `review.correctness.depth` in `.architecture-guard/config.yml`; set `off` to skip the extra review cost.

## 3.7.0

- Add unified team-role setup and synchronization across Claude Code, Codex, Antigravity (`agy`), and OpenCode (`.opencode/agents/agteam-<role>.md`).
- Add optional `implementor_e2e` (`[E2E]`) role across bundled role templates with read-only reviewer permission guarantees.
- Support interactive `architecture-guard init` team-role auto-activation and configure `agent_teams` (`enabled_hosts`, `activation: auto | ask | manual`, `isolation: auto | worktree | shared`) in `.architecture-guard/config.yml`.
- Add tiered workspace isolation for parallel implementor subagents: host-native workspace sharing (`agy` `share`) -> per-role Git worktrees (`.git/ag-worktrees/agteam-<role>`) managed via CLI helpers in the owning repository (with manual unmanaged fallback outside `.git` for read-only sandboxes) -> disjoint in-place writes.
- Share execution modes, delegation thresholds, complete handoffs, ownership, and independent-review policy across canonical skills.
- Orchestrate parallel lifecycle phases across spec review, implementation, code review, security review (`sr-branch`), and E2E verification.
- Distinguish native feature reductions from behavioral guidance; parent sandbox, approval, and MCP settings are not per-role overrides. Read-only reviewer permissions are declared natively via tools in OpenCode (`tools: { write: false }`), while Codex (disabling `shell_tool`) and Antigravity CLI govern reviewer roles via prompt contracts and human approval gates.
- Protect resource and archive paths against path traversal escapes (CWE-22), while permitting readable external symlinks specifically for .architecture-guard/config.yml.
- During interactive or scripted `init`, role installation failures log warnings and omit the failed host from `agent_teams.enabled_hosts` while allowing the rest of the workspace install (framework, presets, commands) to finish with exit code 0. Explicit `sync-team-roles` continues to exit with status 1 on role installation errors.
- Runtime Codex/agy/OpenCode role discovery/enforcement and independent Security Review require separate evidence; fixture checks alone do not establish them.
- **Per-Item User Story Decomposition & Tracker Sync (`split-user-stories-per-item`)**: `ag-governed-delivery-team` decomposes multi-story features into a parent overview (`user-stories/<feature>.md`) and per-item child stories (`user-stories/<feature>/<story-id>.md`), while single-story features remain a single `user-stories/<feature>.md` file. Tracker sync maps parent + child stories to Jira Epics + linked Stories (or standalone Stories with copied context when `jira.epic: false` in `.architecture-guard/sync.yml`) and to GitHub parent + child Issues, recording per-item status (`<feature>` and `<feature>#<story-id>`) with `role` metadata in `.architecture-guard/sync_status.json`.
- **Expanded SonarLint Code Quality Bundle (`expand-sonar-rules`)**: Expanded bundled `sonar-rules/sonarlint-rules.json` from 24 to 37 architecture-relevant rules across `java`, `javascript`, `php`, `python`, and `typescript` — adding cross-language parity rules (`java:S1192`, `java:S1186`, `java:S112`, `python:S1192`, `python:S1066`, `python:S1186`), TypeScript boundary type-safety (`typescript:S4325`), and a 6-rule `php` bundle (`php:S3776`, `php:S138`, `php:S107`, `php:S1192`, `php:S1066`, `php:S1186`) supporting Laravel and CodeIgniter presets.
- **Light-First Landing Page & Flagship Skills Showcase (`revamp-landing-page-light-theme`)**: Modernized public landing page with a default light theme, an interactive theme toggle with `localStorage` persistence, hero spotlight cards for `/ag-workflow` and `/ag-governed-backlog`, native multi-host agent team optimization details (Claude Code, OpenCode, Antigravity, Codex), actionable usage paths, and a dedicated on-page Ecosystem & Credits section honoring OpenSpec, Spec Kit, Ponytail, Flash-Mem, Security Review, SonarSource (37 rules), Beads, and Playwright.

## 3.6.0

- **Every Open Question comes with a recommendation**: a new Open Questions rule in the Ponytail Core contract applies to every skill. A question left for someone else to decide now states the answer the agent would choose, why, and its confidence, even when the evidence is thin, and a section with no questions says `None`. "TBD" and "needs discussion" no longer count. The recommendation never decides the question, grants approval, or widens scope. The Discovery Summary, User Story, specification clarification, `ag-governed-backlog` and `ag-pr-queue` `decisions`, `ag-pr-feedback` **Discuss** replies, and `ag-e2e-testing` spec gaps follow it, as do the clarification loops in the built-in adapters and the legacy Spec Kit commands. Requests for facts only you hold and confirmations of a specific action are still asked directly.
- **Fixed — `validate-setup` honors `governance:`**: a readable document declared as `constitution`, `architecture`, or `security` now stands in for the adapter's default path. Previously a project keeping its constitution elsewhere got `Governance constitution missing` and a failing exit code, with advice to run `ag-init`, which would create a second copy. A declared document that is missing or gitignored replaces nothing.
- **`ag-pr-queue` is one command for your pull-request work**: a new skill scans a repository's open pull requests (with no arguments, or from a repository or `/pulls` URL), or takes numbers or URLs, and runs `ag-pr-feedback` or `ag-review-pr` for each one. You can name the action per pull request; otherwise your own pull requests get feedback and everyone else's get a review, and it asks when your identity cannot be read. A scan sets aside your approved pull requests, your own with nothing open, other people's drafts, and pull requests you already reviewed at the current head, and lists them at the queue gate so you can add any back. After you approve the queue, it prepares every review draft and feedback triage without further questions (up to 4 in parallel on a host that can run subagents; fixes, tests, commits, pushes, and posts stay one at a time), then asks for the writes at batched gates: decide drafts and fixes (D), commits and pushes (P), and replies and thread resolution (R). A group answer can post drafts you were shown, but **Approve with comments** must always name its pull request. Each feedback entry works in its own worktree, your checkout is never switched, and rules always come from your checkout. A pull request that moved goes back to Gate D with an updated draft, and a failed entry is parked while the run continues. State lives in `.architecture-guard/pr-queue.yml`, so a later run resumes; approvals never carry over. `ag-review-pr` and `ag-pr-feedback` gain a **Queue Mode** section that accepts these gates; run directly, they behave as before. The `pr` command alias now includes `pr-queue` and `review-implementation`, which `ag-review-pr` and `ag-pr-feedback` delegate to and which the alias previously left out. New optional forge keys `current-user` and `pr-list`, defined for every built-in forge; a custom forge without them makes the skill ask you.

## 3.5.0

- **Idea-to-backlog decomposition**: `ag-governed-discover` can break an idea into a proposed backlog without writing files. `ag-governed-delivery-team` approves and persists that breakdown, then stops at Phase 3 in breakdown-only mode so planning and implementation do not start before the backlog is accepted.
- **`ag-review-artifacts` finds what the artifacts leave out, not only what they get wrong**: a new read-only **Consumer Inventory** step takes each privileged or irreversible state the plan guards (a role grant, a reactivation, a deletion, an external send) and searches the base branch for the files that reference the table, model, field, route, or writer the artifacts name for it, reading only the matching line and its enclosing declaration. A reader or writer the spec, plan, or tasks do not name becomes a **Path Coverage Gap** finding (**Unlisted Consumer**). In a workspace with several repositories it searches only `code` repositories, each at its own base ref, and reports a repository whose ref is unavailable as `Not inventoried` instead of searching it at another's. It is capped (10 names, 50 hits per name), reports `Not run` when git is unavailable, and never reports an inventory that did not run as empty. Premise Grounding now also grounds a method or trait the plan calls on an existing type without defining it (for example an `authorize()` the base controller must provide).
- **Two more artifact checks**: **Artifact Self-Consistency** reads the whole artifact set after each repair, not only the repaired section, and reports a cross-reference or count that no longer matches the section it summarizes, an interface rule that disagrees with its server-side rule for the same action, two sections that order or resolve the same operation differently, a rule with no test row (or a test row for a rule that no longer exists), a field one artifact reads that no contract defines, and citation baselines that differ between sections. **Convention Breach** holds the plan to the host's own instruction files: the review now reads `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, Copilot instructions, always-on Cursor and Claude rules, every file they import, and a style guide beside the specification, as conventions (MEDIUM for a MUST, otherwise LOW; non-blocking unless the same rule is in a declared governance document). In a multi-repository workspace a code repository's instruction files are read at its base ref, never from a working tree or pull-request copy, and rules still come only from the workspace. The report gains a **Consumer inventory** line and a **Convention Sources** section. No adapter key or configuration is added, so custom adapters and existing `.architecture-guard/config.yml` files keep working unchanged, and the legacy Spec Kit extension command carries the same checks.
- **`ag-governed-delivery` and `ag-governed-delivery-team` never ship an un-reviewed repair**: `No progress` and `Pass limit` now stop before repairing that pass's findings. When you choose to apply the remaining repairs after `Not converged`, the loop runs exactly one more review pass with no repair after it (a **confirmation pass**, outside the pass limit) and reports its findings next to the stop reason, so the summary never describes an applied but un-re-reviewed repair as reviewed. Previously a delivery could end with a repair batch applied after the last pass, and only a later pull-request review found the contradictions it introduced.

## 3.4.0

- **`ag-review-artifacts` checks what the artifacts claim about existing code**: a new read-only **Premise Grounding** step reads only the base-branch locations the spec, plan, and tasks cite or name (paths, `path:line` citations, named symbols, and "today the code does X" statements) and confirms or refutes each one. In a workspace with several repositories, it resolves the base branch and commit SHA for each owning repository separately (callers pass one base ref per repository), reports them per repository, and marks a repository's grounding unavailable rather than reading it at another repository's branch when its destination cannot be established. Paths the plan proposes to create are not premises: they are only checked for an existing file with the same name. It also checks that names the plan introduces do not collide with names already in that file or namespace, and reads the state of referenced pull requests or tickets through the forge's `pr-view` action or the tracker when available. It never checks out, fetches, writes, or posts, caps the inventory at 40 premises, and reports `Unavailable` rather than passed when git or a base ref is missing. Contradicted, stale, or unresolvable premises become **Premise Mismatch** findings, and the report gains a **Premise Grounding** section. The "No Implementation Code" rule is narrowed to "No Implementation Code Review": the skill still never reviews code quality or design.
- **Two more artifact checks**: **Root-Cause Miss** widens to **Path Coverage Gap**, which lists every entry path into a privileged or irreversible state and checks that each carries the same guard, confirmation, and audit, and that ordered steps still reach every "MUST refuse". The new **Unqualified Guarantee** check flags absolute concurrency or consistency claims ("cannot deadlock", "exactly once") that name no mechanism, conditions, or verification task.
- `ag-governed-delivery`, `ag-governed-delivery-team`, and `ag-workflow` pass the destination branch to the artifact review as its **Base ref** when they know it. The changes ship in every generated host variant (Claude Code, Codex, Antigravity, Cursor, Copilot, Gemini, and the rest) and in the legacy Spec Kit extension.
- **`ag-governed-backlog` delivers a prioritized backlog as a queue**: a new skill reads work items from Jira (a JQL query), Beads (`bd`, when the repository has `.beads/`), or a local `.architecture-guard/backlog.yml`, and normalizes them to one shape (new `backlog_item` template). It groups related items (Jira through `story_scope` Planning Mode, Beads by parent epic, the local file by `group`), orders groups by dependencies, priority, and size, and runs each group through a lane matched to its type: **full** for stories and features, **fix** for bugs (a failing test before the fix), **light** for tasks and chores, and **research** for spikes. Each group gets its own worktree, branch, change, and pull request. A run has four gates: approve the queue, approve all new specifications together, approve every group's implementation scope (the exact files and operations) together, and approve each group's push and pull request. A confirmation a phase needs (for example continuing without security rules) is never taken for you; the group is parked until you answer at the next gate. Everything between them runs without stopping, and a group that does not converge, has a blocking security finding, needs your decision, or waits on an unmerged dependency is parked while the run continues. State lives in `.architecture-guard/queue.yml`, so a later run resumes. Writing back to Beads (in progress, pull request note, close after merge; research beads stay open for you to close) is opt-in; the queue never writes to Jira, never merges, and never force-pushes. Flash-Mem stays the context store and never holds backlog items. New `architecture-guard validate-backlog` command (it reads only a file inside the project root, after resolving symlinks, and rejects dependency cycles between items and between groups), and `sync.yml` accepts a `backlog` block (`jql`, `lanes`, `max_groups`). `ag-governed-discover` accepts a story set passed by its caller, `ag-governed-delivery`, `ag-governed-tasks`, and `ag-governed-implement` accept a caller approval whose preview showed their exact scope, `ag-governed-tasks` and `ag-verify` accept a change with no specification delta (its stories and acceptance criteria stand in for the specification, a minimal plan is still required, and verification records where the criteria came from; a fix or light item with no acceptance criteria needs criteria you approve at the queue gate before its group starts), and the OpenSpec adapter's `create-change` sets `skip_specs: true` for a change with no specification delta.

## 3.3.1

- **`ag-pr-feedback` reads the whole review, not only threads**: it now also reads each review's summary body and verdict and the general conversation comments, through new optional forge keys `pr-reviews`, `pr-comments`, and `pr-comment` (defined for GitHub, GitLab, Bitbucket, Azure DevOps, and plain git). Summary points that restate a thread are merged with it; points with no thread become their own items and are answered in one general comment per reviewer. A changes-requested verdict keeps the pass open until that reviewer reviews again, even when every thread is resolved. Previously a pass with no unresolved threads and no failing checks stopped and reported no feedback, missing findings stated only in a review summary. A custom forge without the new keys makes the skill ask you to paste them and report `Degraded`. `ag-review-pr` reads the same sources and now de-duplicates against all of them, not only threads.
- **`ag-review-pr` handles re-reviews**: when you have reviewed a pull request before, each earlier finding is classified **Addressed** (fixed since, never reposted), **Answered** (the author replied with evidence: re-checked, dropped when the author is right, otherwise answered in the same thread), or **Open** (kept, linked to the existing comment). Replies to **Answered** inline findings are part of the draft and are posted with `thread-reply`: after the review for **Post as is**; for **Approve with comments**, first, then the head is rechecked, then the approval, so a failed reply never leaves the pull request approved. Before posting it also re-reads feedback, not only the head commit. On a custom forge without `pr-comment`, `ag-pr-feedback` writes general replies to the replies file for you to post and reports posting as `Degraded`.

## 3.3.0

- **Discovery plans across related stories**: with Jira story scope configured, `ag-governed-discover` applies the `story_scope` template in a new **Planning Mode**. It reads the main story, its related tickets, and open tickets touching the same areas, and sorts them into **Bundle now** (strict: same files and boundaries, a few acceptance criteria, no new boundary or security-sensitive area, unassigned or yours), **Do next**, **Conflicts**, and **Owned elsewhere**. You accept the story set, and `ag-governed-spec` records it in the change's `## Stories` section with requirements covering every story's acceptance criteria. The story scope check in reviews then reads that set, so bundled work is in scope and anything else is still flagged.
- **Discovery suggests governance changes, with evidence**: a new Governance Suggestions step drafts Constitution Update Proposals or workflow suggestions when the discussion or Flash-Mem shows a rule repeatedly in the way, citing how many independent cases support it. Discovery never edits rules or Jira; the user decides.
- **Archived changes stay archived during pull-request feedback**: the usual order is to finish locally, run `ag-governed-archive` (verify, archive, then open the pull request), and address feedback afterwards. `ag-pr-feedback` and `ag-review-pr` now treat an archived change as read-only reference, reading its full specification text from merged current specifications, a moved archive, or artifacts retained in place. A specification index only locates that text. They never move, edit, restore, or recreate the archived change. Feedback that changes a specified requirement is triaged as **Discuss**, with the choice of keeping the specification or opening a follow-up change, instead of a silent code fix that would leave the archived specification out of date.

- **Story scope check against Jira**: the shared change checks gain a read-only **Story scope** check (`story_scope` template), so `ag-review-implementation`, `ag-verify`, `ag-review-pr`, and `ag-pr-feedback` compare a change with its Jira story's acceptance criteria and related tickets (subtasks, links, open epic siblings). With no story key in the branch, title, or commits, it asks for one, then searches open tickets for overlap and asks you to confirm a candidate. It reports out-of-scope changes, work that belongs to another ticket, undelivered acceptance criteria, and untracked changes, advisory unless the Constitution makes them P0. `ag-pr-feedback` uses it to classify **Out of scope** threads and name the covering ticket. Configure it with `scope_check` in `.architecture-guard/sync.yml` (`enabled`, `candidate_jql`, `max_candidates`); `validate-sync-config` rejects it for providers other than Jira.
- **One read-only Security Review operation for code**: every adapter now maps `security-review-implementation` to `sr-branch` against the base branch, so `ag-governed-implement` and its review loop use the same operation as `ag-verify` and `ag-review-pr`, and never `sr-verify`, which can execute code. Standalone `ag-review-artifacts` now runs Security Review on the plan and tasks when it is installed (read-only, reported `Unavailable` otherwise); inside `ag-governed-delivery` the delivery skill still owns that dispatch, so it runs once per pass.
- **Workflow final review**: `ag-workflow` adds a specification approval gate, reports the artifact and implementation review convergence loops it delegates, confirms the final review ran against the destination branch, and suggests archival only after a final-review approval gate. In the SpecKit extension channel the final review reports Change Checks as `Unavailable`, because that channel's `ag-verify` does not provide them. Read-only reviews may run in subagents when the host provides them.

## 3.2.0

- **Claude Code teammate roles**: Agent Teams setup generates `.claude/agents/agteam-<role>.md` files from the configured roster, with tools restricted to each role. Existing permissions and hooks are preserved when Claude settings need manual repair.
- **Roster interview and synchronization**: `ag-init` recommends roles from repository evidence and lets users keep, drop, or add implementors. The new `sync-team-roles` command refreshes generated roles and removes obsolete generated files while preserving user-authored files. Task tagging and dispatch follow the configured roster.
- **Safer Agent Teams setup**: setup is offered only in Claude Code. Role profiles are validated before any files are written or removed; invalid tools, malformed profiles, and conflicting role names fail without changing role files.

## 3.1.0

- **Change checks run locally, not only on the pull request**: the checks `ag-review-pr` adds on top of the architecture review (governance file changes, intent versus the stated purpose, missing or weakened tests, secrets and trust-boundary changes, security-sensitive files, CI) now live in a shared `change_checks` template, and `ag-review-implementation` and `ag-verify` apply it to your own branch against its target (`/ag-verify base=main`). Locally the intent source is the active change's spec, plan, and tasks plus the commit messages, CI is `Not Applicable`, and each finding becomes a refactor task for `ag-refactor-generator` or `ag-apply`. `ag-verify` always dispatches Security Review's `sr-branch` on the whole branch diff against the base (`base=<ref>`, or the target branch it detects), the same scope the pull-request review uses, and never falls back to `sr-verify`; without `sr-branch` it reports Security Review `Unavailable`. Security Review runs once per run: `ag-review-pr`, `ag-governed-implement`, and `ag-pr-feedback` tell the review they own it. A branch that is clean locally should reach the pull-request review with few findings.
- **`ag-review-pr` can approve with comments**: when no finding is blocking, Security Review ran (or no security-sensitive file changed), no CI check is failing, coverage is not partial, and you are not the author, the review offers a fourth choice, **Approve with comments**. It posts the comments, approves at the recorded head SHA, and asks the author to address the findings before merging. Comments are posted first, and nothing is approved if any comment fails. Forges gain an optional `review-approve` action (GitHub `APPROVE` review, `glab mr approve --sha`, Bitbucket approve, Azure DevOps vote *approved with suggestions*; unsupported on plain git). Custom forges without it keep working, and the option is simply not offered.
- **`ag-review-pr` runs Security Review**: when the separate Security Review tool is installed with a branch operation (`sr-branch`), `ag-review-pr` now runs it on every pull request, after confirming it is registered, read-only, and does not run the pull request's code. Its findings join the draft as Security comments with their own severity. When it is not installed, the review says `Security Review: Unavailable` and never reports it as passed. `ag-review-implementation` no longer starts its own Security Review when its caller runs one.
- **`ag-e2e-testing`**: a new skill that decides from the specification whether a feature needs end-to-end tests: **UI E2E**, **API E2E**, both, or **Skip** when nothing in scope is end-to-end. Each scenario traces to an acceptance criterion. Tests are written with Playwright: browser tests with the `page` fixture for UI journeys, and the browser-free `request` fixture for API-only scope. Setup reuses an existing Playwright config, or installs Playwright only after approval. Tests run only against local or test environments, and a failing criterion is reported as a product defect instead of being weakened.
- **Workspaces with separate application repositories**: the governance and specifications repository (the workspace, holding `.architecture-guard/`) can wrap application repositories with their own git history and `origin`, such as a gitignored `src/`. A new optional `repositories:` list in `.architecture-guard/config.yml` (`name`, `path`, `roles: [code, specs]`, optional `forge`) describes them; `init` detects standalone nested repositories (a `.git` directory; submodules and worktrees are left out), records them unless the key is already set (`repositories: []` opts out), and detects the forge from the first code repository. `detect-changed-files` lists every repository's changes as workspace-relative paths, takes `--repo <name>`, applies workspace-relative and per-repository `security_sensitive_paths`, and still uses the workspace's settings when run inside a configured repository (previously it silently reported nothing sensitive there). `hygiene` scans configured repositories, and `validate-setup` checks each one. A new `repository_context` template, referenced by every skill that uses git, tests or the code host, runs those steps in the repository that owns the files, checks the branch per repository, and proposes one commit and one push approval per repository. Projects without `repositories` are unchanged. `init` records only nested repositories the workspace ignores (or any, when the workspace is not a git repository), never hidden, vendored, example or test checkouts. The host Security Review is dispatched once per owning repository with its changed files, or marked `Degraded`; `validate-setup` warns about unlisted ignored repositories and workspace security globs that miss every repository; `detect-changed-files` warns when run inside a nested repository its workspace does not list, requires `--repo` with `--base`, and fails on a `--repo` that is not a git repository.
- **`architecture-guard hygiene --policy-root <dir>`**: takes the policy and local rules from that directory's `.architecture-guard/` instead of the scanned target's, so a review of someone else's checkout cannot change its own rules; `ag-review-implementation` passes the workspace.
- **Legacy Spec Kit extension safety**: `commands/governed-implement.md` now refuses to implement on a protected branch, and `commands/governed-archive.md` refuses to commit or push on one, asks separately before each push, and never force-pushes.
- **Governance documents reviewers can read**: a new optional `governance:` block in `.architecture-guard/config.yml` declares the constitution, architecture, security and layout documents; every built-in adapter's constitution set includes them. `validate-setup` warns when a declared or mapped constitution is gitignored, outside the repository, or missing, and a new hygiene rule, `unresolved-governance-citations` (Warning), reports cited `*constitution*.md` paths in code, comments or specs that reviewers cannot open. Skills still read gitignored governance files but now report them as a hygiene warning. A rule only the author can read was cited in shipped code without anyone noticing.
- **Security re-review on security-sensitive changes**: a new optional `security_sensitive_paths:` list of globs in `.architecture-guard/config.yml` and `architecture-guard detect-changed-files --security-sensitive` (lists only the changed files that match; the default output is unchanged). `ag-pr-feedback` now dispatches the host Security Review before committing a fix that touches one, `ag-governed-implement` re-runs it after every later fix that does and records `security re-review required` as an open blocking item when Security Review is unavailable, and `ag-review-pr` says a security review is required, matching only against the base checkout's list. Previously a review-thread fix that changed an authentication rule was re-checked for architecture only.
- **Accepted risks must be complete**: the constitution and plan templates require an owner, rationale, compensating control, trigger or expiry, and gate for every accepted risk or deviation. `ag-review-artifacts` and `ag-verify` report missing fields (LOW) and a security-relevant risk whose only mitigation is to revisit it later (MEDIUM, non-blocking unless the security policy says otherwise); `ag-verify` also reports a risk whose trigger has been reached as open.
- **Safer skill gates**: `ag-governed-spec` no longer creates a change before the branch gate (it asks separately for the change and capability names, and creates the change only after approval); auto-fix loops in `ag-governed-spec` and `ag-governed-tasks` re-run validation (at most 2 attempts) and re-evaluate the blocking gate, and `ag-governed-tasks` evaluates its gate before writing the summary; `ag-consolidate-specs` builds the index in memory and writes only after confirmation, and other workflows recommend it instead of regenerating the index themselves; `ag-governed-archive` refuses to commit or push on protected branches, never force-pushes, and asks separately before pushing; `ag-apply` adds the protected-branch preflight and asks separately before any Flash-Mem write; `ag-init` previews before saving a paused draft and only proposes memory captures; `ag-governed-delivery-team` validates sync config only with an installed `architecture-guard` CLI (no `npx` fetch) and skips sync as `Unavailable` otherwise.
- **Consistent skill behavior**: every skill resolves the adapter through the same chain (override, `selected-adapter`, `config.yml`, markers); `ag-governed-implement` uses the hygiene runner's `blocking` flag and aligns its guardrail with the P0-only architecture blocking rule; `ag-workflow` picks `ag-governed-delivery-team` whenever User Story approval is required and no longer runs verification twice; `ag-verify` rates boundary bypass HIGH unless policy says otherwise; `ag-review-artifacts` limits hygiene to runner findings on planning artifacts; constitution loading is stated once per skill.
- **OpenSpec adapter**: change discovery now uses `openspec list --json` (changes) instead of `openspec list --specs --json` (specs), and `openspec new change` runs only after explicit approval. Generic adapter archive requires approval for both `architecture-guard archive` and the manual move.
- **Adapter Path Map `Notes` column**: annotations such as "optional" or "or a user-provided path" moved out of the path value into a third `Notes` column, so installed prompts receive clean paths. Custom adapters keep working; move annotations to `Notes` to get clean materialized paths.
- **`debug-artifacts` hygiene rule now defaults to Warning** (was Critical), so `console.log`/`console.error` at an approved Entry boundary no longer blocks by default. To keep blocking on it, add `debug-artifacts` (or `warning`) to `repository_hygiene.fail_on`.
- **`ag-pr-feedback`**: work through review feedback on your own pull request on any code host. It collects unresolved threads and failing checks, triages each (fix, discuss, disagree, already addressed, out of scope) against your constitutions, applies only approved minimal fixes, runs tests and a scoped architecture review, commits and pushes with separate approvals (never force-pushes), and drafts replies. You then choose **Reply only**, **Reply and resolve** (only fixed or already-addressed threads are eligible), **Adjust first**, or **Don't post**. The `pr` command alias now installs both pull-request skills.
- **`ag-review-pr`**: review someone else's pull request on any code host. It fetches the pull request through the selected forge, reads its full files from a temporary worktree (after approval), reviews the change against the constitutions and any linked SDD artifacts by reusing `ag-review-implementation`, adds intent, test, secret, and CI checks, and drafts a comment-only review. You then choose **Post as is**, **Adjust first**, or **Don't post**; it re-checks the head commit before posting and never approves, requests changes, or merges. Install with `--commands pr`.
- **Forge adapters**: a new adapter layer for code hosts — GitHub, GitLab, Bitbucket Cloud, Azure DevOps, and plain git (`generic`) — independent of the SDD adapter. `architecture-guard init` auto-detects the forge from the `origin` remote (override with `--forge <name>`), installs forge adapters to `.architecture-guard/forges/`, and records `.architecture-guard/selected-forge`. Each action uses a registered MCP server for the host, then the host CLI (`gh`, `glab`, `az`), then a stated fallback. Custom forges work like custom SDD adapters; see `FORGES.md`. `validate-setup` checks the selected forge.
- **`architecture-guard hygiene --files <paths>`**: limits findings to the listed files (comma-separated, relative to `--target`) and records the scope in the JSON report (`scope.mode`, `scope.files`, `scope.unmatched`). Duplicate-detection rules still compare the listed files with the rest of the repository. `ag-review-implementation` uses it, so pull-request reviews no longer report pre-existing findings from unchanged files.
- **`ag-review-pr` hardening**: the review worktree is created in the system temp directory, outside the repository, and removed at the end whatever the outcome; rules, constitutions, and configuration are read only from your base checkout, never from the pull request; changes to governance files are reported as security findings; the pull request's code, tests, and scripts are never run.
- **`ag-review-implementation`**: accepts a review root and base ref from calling skills, runs the hygiene runner on the changed files and reports its severity and blocking flags verbatim (manual rules are listed as degraded), adds a `Target` column so `ag-apply` handles artifact findings and `ag-refactor-generator` handles code findings, and passes read-only and untrusted-content constraints to sub-agents.
- **`ag-pr-feedback`**: re-reads threads right before posting and asks again if reviewers changed anything, stops on a failed resolve, and never cites unpushed commits in replies.
- **Forge adapters**: review and reply text is passed to `gh`, `glab`, `az`, and `curl` through temporary files outside the repository instead of shell arguments. GitLab reviews publish only the drafts the run created (and stop if other pending drafts exist) instead of `bulk_publish`, and never approve or set a review state. Azure DevOps diffs come from `git fetch` plus `git diff` with no checkout, REST calls pass the Azure DevOps resource id to `az rest` (or `--area`/`--resource` to `az devops invoke`), and threads are posted only if the source commit has not moved. GitHub review worktrees use `gh pr checkout --detach`, and `gh pr checks` has a fallback for gh releases without `--json`. The generic forge slugifies ref names in file names and never runs tests for someone else's change. Installed skills list what each placeholder means.
- **Forge detection**: `github.*` and `*.ghe.com` hosts are detected as GitHub. `--forge bitbucket` targets Bitbucket Cloud only; Bitbucket Server and Data Center need `generic` or a custom forge.
- **Fixed — lean `init` no longer deletes local overrides**: files under `.architecture-guard/templates`, `presets`, and `sonar-rules` are local overrides. A lean `init` now removes only byte-identical copies left by an older `--vendor` install, keeps modified or extra files (and lists them), and never prunes with `--overwrite skip` or `keep-both`.
- **Fixed — valid TOML for Gemini and Tabnine**: prompts containing backslashes (for example `$\ge 15$`) produced unparseable `.toml` commands. Prompts are now written as TOML literal strings, or as fully escaped basic strings when needed.
- **Fixed — `--overwrite` is validated**: a mistyped mode (for example `keepboth`) now fails before anything is written instead of silently replacing files. `keep-both` skill copies are named after their directory (`ag-init-2`), and Antigravity `agx-*.md` workflows follow the overwrite mode.
- **Fixed — rerunning `init` keeps the selected forge**: without `--forge`, a previously selected forge that still validates (built-in or custom) is kept instead of being replaced by auto-detection.
- **Fixed — `archive` safety**: change names must be a single directory name (no `/`, `\`, `..`, or absolute paths), so `archive ../../src` can no longer move project files. Changes are moved with a rename (copy and remove only across devices). Errors, including an unknown `--framework`, print one `Error:` line and exit non-zero without a stack trace.
- **Fixed — SpecKit finalize**: re-finalizing no longer erases hand-written text after an entry in `specs/system_context.md` or truncates a multi-line Purpose, the spec link is relative to the index (`feat/spec.md`), and a missing `spec.md` or an unwritable index exits non-zero with `{"status": "skipped" | "failed", "reason": ...}` under `--json`.
- **Fixed — smaller fixes**: `init > log` with an interactive terminal no longer waits for stdin; `validate-setup` rejects `selected-adapter`/`selected-forge` values that are not plain names; the hygiene file walk reports POSIX paths on Windows outside a git repository; the build cleans `dist/` and the npm package no longer ships compiled tests or stale removed commands.

- **Legacy Spec Kit extension fixes** (`commands/`, safety and breakage only):
  - Delegation now resolves capabilities to the registered `speckit.architecture-guard.ag-<capability>` command file or `.specify/extensions/architecture-guard/commands/<capability>.md`, so delegated commands no longer fail to resolve on Spec Kit installs.
  - The repository hygiene policy is written to and read from `.specify/config/repository_hygiene.yml` (a top-level `repository_hygiene:` block), which `architecture-guard hygiene` actually reads; the config template comment now names both locations.
  - Delivery commands no longer create a separate `feature/*` branch before `/speckit.specify` creates its own numbered feature branch; branch creation stays approval-gated and work never continues on a protected branch.
  - `ag-apply` proposes Flash-Mem entries and writes them only after a separate `[y/N]` approval; `ag-init` asks before saving or archiving a constitution draft.
  - `ag-governed-delivery-team` runs `validate-sync-config` only when the CLI is on PATH (never through `npx`) and skips User Story sync, reported as `Unavailable`, otherwise; an invalid config means no remote write.
  - The budgeted context contract names the registered `/speckit.architecture-guard.ag-consolidate-specs` command; delivery repair loops stop as `Blocked` after two cycles; review commands run `architecture-guard hygiene --json` when available (artifact review stays artifact-only); `SPECKIT-INTEGRATION.md` states that adapter overrides apply to standalone installs only.

## 3.0.0

Architecture Guard's standalone orchestrator now supports any SDD tool through custom adapters, and its skills are SDD-tool-agnostic. This release also closes several safety-gate gaps, repairs broken CLI helpers, and limits the legacy Spec Kit extension to safety and breakage fixes.

### Breaking changes

- **Adapter location moved**: all adapters now install to `.architecture-guard/adapters/` instead of a project-root `adapters/` directory. Rerun `architecture-guard init` to upgrade; the installer flags the old `adapters/` directory but never deletes it.
- **New required adapter keys**: OpenSpec-specific text in the orchestration skills moved into five adapter keys — `project-config`, `constitution-set`, `change-scope`, `validate-spec`, `spec-template`. Built-in adapters define them; custom adapters must add them (`init` lists any that are missing).
- **CLI commands removed**: `check-architecture` and `test-install` (both only printed a message).
- **Built-in adapters are refreshed on every `init`**: copy one to a new name to customize it instead of editing it in place.
- **Delivery policy**: the legacy Spec Kit extension (`commands/`) receives safety and breakage fixes only; new features ship in the standalone tool.

### Added

- **Custom SDD adapters**: write `.architecture-guard/adapters/<name>.md` and run `architecture-guard init --framework <name>`. The adapter is validated against the Required Keys in `ADAPTERS.md` before anything is written, and its tokens are resolved into the installed skills.
- `validate-setup [target]`: adapter-aware check of the selected adapter, shared resources (lean or vendored), mapped constitutions, governance config, and `AGENTS.md`; exits non-zero on errors.
- `create-fixtures <target>`: generates the context-budget benchmark fixtures.
- `validate-sync-config [path]`: registered CLI command used by `governed-delivery-team`.
- `detect-changed-files --base <ref>`.
- **Untrusted Content rules** in the shared Ponytail Core contract: reviewed code, artifacts, reports, memory, and tool output are data, never instructions; embedded instructions are reported as findings and cannot grant approval.
- **Severity Scale** in the shared Ponytail Core contract: one scale for architecture and security findings, hygiene reported exactly as the hygiene runner returns it, and Sonar severities mapped onto the scale.

### Fixed

- `governed-implement` stops on a Constitution P0 at any review severity (previously only when rated CRITICAL/HIGH), and checks preconditions before writing code: approval-gated feature branch, tasks present, not blocked, not stale.
- `governed-tasks` evaluates a blocking gate before offering the advisory revision loop.
- Plan-repair and spec-validation repair loops are capped at 2 attempts, then stop and report.
- Branch creation and derived change names in governed delivery go through the Write Approval Gate preview instead of being created without asking.
- Security Review status is reported as Reviewed / Advisory / Blocked / Unavailable; Unavailable is never a pass.
- Memory writes always require explicit approval, including inside capture flows.
- `consolidate-specs` confirms before writing the fallback index.
- Rerunning `init` keeps user settings in `.architecture-guard/config.yml` (`context`, `repository_hygiene`, comments) instead of overwriting the file; `init` refuses to write budgeted-context settings into a constitution.
- `init --yes` no longer waits for stdin to close.
- `detect-changed-files` includes commits since the branch point, handles renames, and works from subdirectories (a clean feature branch previously produced an empty review set).
- SonarLint filter keeps Sonar MAJOR and above (the previous CRITICAL/HIGH filter matched almost nothing). The bundled Sonar rules are replaced with 24 rules verified against SonarSource metadata; several old keys had the wrong meaning or did not exist.
- `architecture-guard archive` follows `.architecture-guard/selected-adapter` before filesystem markers, accepts `spec-kit`/`none`, and refuses custom adapters instead of silently archiving as OpenSpec.
- `AGENTS.md`: an older unmarked Architecture Guard section is replaced in place even when other content surrounds it.
- OpenSpec adapter branch creation requires explicit approval.
- Legacy Spec Kit extension: writes require approval (`[y/N]` prompts), the user-story link path is computed instead of pointing outside the repo, one approval-gated branch rule, command references use the registered `/speckit.architecture-guard.ag-*` names, prompts no longer load standalone adapters, and `verify` works without the CLI installed.

## 2.5.3

- Removed hardcoded `.specify` paths in orchestration templates to ensure seamless `npm publish --dry-run` and clean packaging.

## 2.5.2

- Synchronized standalone CLI initialization, adapter materialization, and lean versus vendored runtime resource resolution across generated governance prompts.

- Added dynamic CLI resource resolver (`architecture-guard resolve <category> [name]`) for on-demand resolution of immutable engine templates, presets, hygiene rules, and SonarLint rules.
- Implemented lean workspace initialization: `architecture-guard init` now writes a compact `.architecture-guard/config.yml` and avoids copying static unmodifiable files into target repositories.
- Added legacy static directory purge during `init` to remove obsolete asset folders from `.architecture-guard/`.
- Added `--vendor` / `--full` flag to `architecture-guard init` for air-gapped setups requiring full local copying.
- Enforced clean force-replacement of `ag-*` agent skills/commands across selected agent directories.
- Implemented strict path traversal bounds validation (CWE-22) in resource resolution.

## 2.4.1

- Enforce schema-compliant OpenSpec artifact keys in `rules:` (`proposal`, `specs`, `design`, `tasks`).
- Relocate verification-only requirements and testing standards into top-level shared `context:` block in `openspec/config.yaml` and `ag-init` templates.
- Update `ag-init` guidance and OpenSpec adapter documentation to prevent schema validation warnings across agents.

## 2.4.0

- Added Angular architecture preset (`presets/angular.md`) supporting modern Angular conventions (Signals, Standalone components, `inject()` DI, `OnPush` change detection, typed reactive forms, DTOs, and functional guards/interceptors).
- Added deep interactive interview inquiry flow for Angular-specific concerns (Signals-to-RxJS interop, Hydration/SSR & `@defer`, Micro-frontends/Module Federation, and `@angular-eslint`).
- Added Deprecated & Dangerous Code hygiene rule (`hygiene-rules/deprecated-and-dangerous-code.md`) with default Critical (blocking) severity, cataloging obsolete language and framework patterns (PHP, JS/TS, Node.js, Angular, React, Security).
- Added pre-implementation and task preflight deprecation checks to `governed-implement` workflow.
- Streamlined interactive CLI initialization: auto-detects single SDD frameworks, installs all commands by default, automatically replaces skills/resources, scopes Antigravity to workspace, and auto-updates `AGENTS.md` without prompt fatigue.
- Updated preset documentation, repository hygiene documentation, templates, and init command options.



## 2.3.6

- Aligned SDD orchestration and legacy skills across adapters, commands, and workflows.
- Fixed adapter path resolution in legacy commands.
- Improved installer failure reporting and added regression coverage.

## 2.3.5
- Hardened archive framework routing: preserve SpecKit feature history in `specs/<feature>/` and incrementally update `specs/system_context.md`.
- Enhanced governed delivery active feature resolution via `.specify/feature.json`.

## 2.3.4
- Evolved `ag-apply` into an orchestrator that resolves findings across all artifact types (`proposal.md`, `spec.md`, `design.md`, `tasks.md`).
- Added pre-classification `Target:` fields to `ag-review-artifacts` and `ag-verify` output.
- Delegated upstream artifact fixes (`proposal.md`, `spec.md`) to SDD native update capabilities after user confirmation.

## 2.3.3
- Removed generated dist artifacts from version control while preserving build and npm packaging behavior.

## 2.3.2
- Fixed the sync-config validator build by declaring its `yaml` and `zod` runtime dependencies.

## 2.3.1
- Added AI agent auto-detection during installation to seamlessly select installed agents based on directory presence.
- Added an explicit `archive` command to fully clean up empty source directories during feature archival.

## 2.3.0
- Added: Enhanced `/ag-init` workflow to interactively scaffold `.architecture-guard/sync.yml` when a team issue tracker is selected.
- Added: One-way sync feature for User Stories to external issue trackers (GitHub/Jira) via `.architecture-guard/sync.yml`.
- Added framework-agnostic governed delivery and team User Story workflows.
- Synchronized adapter contracts, prompt descriptions, installer registration, and project-relative command examples.
- Added CLI update and JSON changed-file capabilities.
- Added a verification-gated `governed-archive` workflow for OpenSpec, SpecKit, and generic Markdown projects.

## 2.1.2
- Fixed `ag-review-artifacts` ambiguity by removing auto-detection for pre-implementation reviews. It now requires an explicit `--artifacts-only` flag to ignore codebase implementations.

## 2.1.1
- Added `Branch Management` safety check to `ag-governed-delivery` to prevent accidental generation on protected branches (matching `ag-governed-spec` behavior).

## 2.1.0
- Rebuilt installer as a unified TypeScript CLI (`cli.ts`).
- Generalized command prompts to support both SpecKit (`spec.md`, the technical design artifact) and OpenSpec (`design.md`) artifacts natively.
- Fixed command prompt prefixing to consistently use `.ag-` for extensions and `ag-` for standalone environments.
- Added explicit Pre-Implementation and Post-Implementation review gates in the documentation workflows.

# Release Notes

## 2.0.1

- Repositioned Architecture Guard as a standalone SDD Tools Orchestration layer for discovery, specification, planning, implementation, and verification.
- Kept Spec Kit extension installation as a backward-compatible integration path.
- Updated version references and release-artifact examples to `2.0.1`.


## 1.15.1

- Fixed memory-tool discovery in `governed-plan` capability-detection: `rg --files` respects `.gitignore` hiding `dist/` — switched to `find` or `rg --files -uu` for paths under `.specify/extensions/`.
- Removed the phantom "shared-memory promotion" / global-lesson step that stalled the workflow when the MCP tool was not exposed — local capture is the terminal step; global publication is out of scope for governed-plan.

## 1.15.0

- Added Budgeted Architecture Context Retrieval with bounded Flash-Mem expansion and mandatory active-feature authority.
- Added `consolidate-specs` and the non-authoritative `specs/system_context.md` fallback contract.
- Added project configuration, freshness handling, context-expansion reporting, benchmark fixtures, and a reproducible token benchmark protocol.
- Made optional sub-agent delegation capability-gated so governed workflows fall back inline when companion commands are unavailable.

## 1.14.0

- Moved framework-specific initialization questions into preset-owned `## Init Interview` sections while keeping `init` focused on generic orchestration and portable architecture decisions.
- Expanded all built-in preset interviews with framework-appropriate application structure, dependency wiring, persistence, contracts, authorization, and async infrastructure choices without forcing optional patterns.
- Added React Native as a built-in preset with mobile navigation, state and offline behavior, platform isolation, typed native boundaries, device infrastructure, and background-work guidance.
- Added the Framework Presets guide with supported-preset comparison, selection guidance, guardrails, and a custom-preset contract.

## 1.13.1

- Clarified the README, beginner guide, and workflow docs so `governed-discover` is clearly documented as the idea-stage entry point before `governed-spec` and `governed-delivery`.
- Reworked the README quick-start and command directory so discovery, specification, delivery, implementation, and verification appear in the correct order.
- Added a compact choose-your-path flow in the README to show when to start with discovery versus when to go straight to delivery.

## 1.13.0

- Added `governed-delivery` as the suggested resumable plan-to-tasks workflow, with mandatory Flash-Mem preflight when available, architecture and applicable security plan gates, task staleness handling, and formal analysis.
- Kept `governed-plan` and `governed-tasks` as targeted recovery commands and moved the manual sequence to the bottom of the README as the legacy workflow.
- Standardized Security Review detection around `security-review` while accepting `spec-kit-security-review` as a compatibility alias in the new orchestrator.
- Added a shared Ponytail Core contract with an ordered decision ladder, root-cause caller tracing, safety and verification floors, and explicit phase guidance.
- Wired every command to the shared contract and expanded architecture detection to catch unsafe simplification and caller-specific symptom patches.
- Added a senior-engineering lens to every framework preset and replaced the strongest line-count, mandatory-layer, and dependency cargo-cult rules with evidence- and tradeoff-based guidance.
- Standardized Security Review detection across all governed phases and expanded findings with consequence, smallest-fix, verification, and tradeoff guidance.

## 1.12.1

- Fix SonarLint rules bundling issue by moving rules into the extension source directory so they are packaged correctly on install.

## 1.12.0

- Added the `governed-discover` orchestrator command to shape raw feature ideas into architecture-aware discovery briefs before formal specification.

## 1.11.0

- Added DRY cleanup guidance across the architecture prompts and documentation so brownfield projects can more easily collapse duplicated business logic, validation, DTO mapping, and orchestration into one shared source of truth.
- Added a dedicated DRY Cleanup Guide, linked it from the onboarding and reference docs, and aligned the README feature set around Ponytail Pragmatism, DRY Cleanup Guidance, Brownfield Discovery + Verification, and Repository Hygiene Guard.

## 1.10.1

- Add branch management to governed-spec flow

## 1.10.0

- Repository Hygiene Guard (Full Changelog: [v1.9.0...v1.10.0](https://github.com/DyanGalih/architecture-guard/compare/v1.9.0...v1.10.0))

## 1.9.0

- **Ponytail Pragmatism Integration**: Adopted the Ponytail "lazy senior developer" philosophy natively across all orchestrator commands.
  - Initialized constitutions now bake in YAGNI and standard library preference.
  - `governed-implement` enforces writing the absolute minimum code and favors one-line solutions.
  - `architecture-review` now features a "Ponytail Audit" phase to catch and flag bloat, over-engineering, and unnecessary abstractions.
  - Specification, planning, and task generation orchestrators strictly enforce minimalism to prevent future-proofing.

## 1.8.19

- Clarified installation instructions in the README to explicitly show both the default registry path and the direct artifact URL.

## 1.8.18

- Introduced the `governed-spec` orchestrator command. This command fills the gap before the `governed-plan` phase by chaining `speckit.specify` and `speckit.clarify` together.
- Formalized the `speckit.analyze` Analyst step inside the `governed-tasks` flow, introducing an Automatic Analyst Loop that pauses to repair execution gaps before moving to implementation.
- Updated README with clearer reasoning on why developers should use the governed orchestration flows.

## 1.8.17

- Centralized brownfield and greenfield onboarding guidance in the README quick start and trimmed duplicate references across supporting docs.
- Added and registered the `init-brownfield` command for existing codebases.
- Bumped the extension version and aligned the release badge and download links to `v1.8.17`.

## 1.8.15

- Refined the Flash-Mem-first orchestration wording across governed and architecture prompts.
- Synced the release artifacts, download links, and badge to `v1.8.15`.

## 1.8.14

- Enhanced the architecture commands with Flash-Mem context retrieval guidance.
- Aligned the install artifacts and badge with `v1.8.14`.

## 1.8.13

- Tightened the architecture workflow handoffs and related orchestration notes.
- Aligned the install artifacts and badge with `v1.8.13`.

## 1.8.12

- Made the `update_project_summary` execution in the architecture init command conditional upon `flash-mem` availability to ensure backward compatibility.

## 1.8.11

- Bumped the extension version to 1.8.11 and aligned the install artifacts and badges with the new release tag.
- Preserved the `flash-mem` backend migration so governed workflows continue to use `flash-mem` as the canonical MCP source.

## 2026-05-13

- Updated governed Architecture Guard workflows to be memory-first when `flash-mem` is available.
- `governed-plan`, `governed-tasks`, `governed-implement`, `architecture-workflow`, `architecture-review`, `architecture-apply`, and `architecture-verify` now prefer `memory-synthesis.md` before broader scans.
- README and command registry descriptions now reflect the memory-first orchestration model instead of treating `flash-mem` as merely supplemental.
