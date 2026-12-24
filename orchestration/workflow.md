---
description: Run the governed SDD lifecycle from discovery or an active change through specification, planning, tasks, implementation, verification, and optional archival.
---

# Architecture Workflow Command

## SDD Adapter Resolution

Before executing this command, read `.architecture-guard/adapters/resolve.md` and resolve the adapter with its chain (explicit `--adapter` override, `.architecture-guard/selected-adapter`, `.architecture-guard/config.yml`, then filesystem markers), then load `.architecture-guard/adapters/{tool}.md` for path maps, command maps, and gap fills. Stop with `Unavailable` and the exact path if the adapter file is missing. Do not use the Architecture Guard resource resolver for adapter selection: adapter files are not a `resolve` resource category. Resolve every adapter path and command token before continuing; all paths and commands below use the loaded adapter.

## Standalone Resource Resolution

Architecture Guard engine resources are standalone package resources. Never search an SDD-tool directory, an extension directory, or a source checkout for them. An adapter path under `.architecture-guard` is an editable local override location, not proof that the resource was copied.

- Directly inspect the matching `.architecture-guard/<category>/` directory first for workspace overrides.
- If the named local resource exists, read it. Otherwise run `architecture-guard resolve <category> <name>` and use the returned content.
- For a resource collection, run `architecture-guard resolve <category> --list`, then resolve every returned name individually in deterministic order so local overrides replace bundled files without hiding bundled defaults.
- If the CLI is unavailable and a mandatory resource is not vendored locally, stop and report the missing runtime dependency. For optional resources, report `Unavailable` and continue only when this command explicitly permits degradation.

## Ponytail Core Contract

Before continuing, resolve and apply the `ponytail_core` template with `architecture-guard resolve template ponytail_core` as the authoritative shared contract. Phase instructions may narrow but not weaken its safety or verification floor.

## Autopilot Approval

Resolve and apply the `autopilot` template with `architecture-guard resolve template autopilot`. When `approvals.autopilot: true` is configured in `.architecture-guard/config.yml` (and not overridden by command argument `autopilot=off`), prompt once at run start: *"Autopilot is enabled for this project. Run this flow on autopilot until the PR step? (y/N)"*. When confirmed, auto-select the agent's recommended option at Human Gates 0, 1, 2, and 3 without pausing, unless an always-stop trigger occurs (P0 findings, degraded security, non-clean required reviews such as `Unavailable` or `Degraded`, architecture-performance conflicts, exhausted convergence loops, low-confidence recommendations, destructive/protected operations, production operations, production data or runtime external sync, coverage gaps, or stakeholder sign-off). Autopilot never authorizes deployment, production restart, production data or runtime external sync, or ingestion retry and ends at the PR handoff. The `ag-governed-test` lane's routine test-plan and test-tasks write gates are also eligible for auto-approval; human assistance, local demo recording, worktree cleanup, tracker writes, and `unsafe gap` coverage findings always stop for explicit human approval. Record every auto-approved gate in an `### Autopilot Audit Trail` block in the run output and PR summary; a run without that block reports the autopilot traversal as unverified and does not treat those gates as approved.

## Run Context Reuse

Resolve and apply `budgeted_context_sdd` with `architecture-guard resolve template budgeted_context_sdd`. Its run-local reuse and invalidation rules apply to all context loading below.

## Host Agent Execution

Resolve and apply `agent_execution` with `architecture-guard resolve template agent_execution`. It owns mode activation, delegation decisions, complete handoffs, role restrictions, and ownership. Preserve phase-specific gates below. All retrieval instructions below accept current sufficient run-local context under `budgeted_context_sdd`: reuse it instead of repeating calls. An exposed memory tool is not usable when this run has recorded an absent store; reuse that unavailable outcome until tools or environment change.

## Capability Composition

Resolve and apply the `capability_composition` template with `architecture-guard resolve template capability_composition` before delegating to another Architecture Guard capability. Resolve and read the installed sibling skill or command file directly; do not treat a capability name or Markdown path as an invocation.

## Production Operation Boundary

Resolve and apply `production_boundary` with `architecture-guard resolve template production_boundary`. Delivery workflows NEVER recommend or execute production operations; deployment, production migration or restart, production data or runtime external sync, and ingestion retry belong to a separate production workflow.

Use this command as the end-to-end Architecture Guard entry point. Delegate each phase to its registered Architecture Guard capability instead of reproducing that phase's internal prompt.

## Repository Context

Resolve and apply the `repository_context` template with `architecture-guard resolve template repository_context`. When `.architecture-guard/config.yml` lists `repositories`, every git, branch, test, hygiene, commit, push, and code-host step in this skill runs in the repository that owns the files it concerns, as that template defines, and paths are workspace-relative; rules, constitutions, and configuration still come from the workspace. Without `repositories`, the workspace is the only repository and nothing changes.

## Testing Strategy Consumption

Read the persisted project testing strategy from `.architecture-guard/config.yml` (`testing`) and any approved feature-level override in the active change artifacts, and resolve `testing_strategy` with `architecture-guard resolve template testing_strategy`. Before applying any persisted `testing` block, validate it through the config owner (`architecture-guard validate-setup <workspace>`); if `testing` is present and invalid, report the validation errors and resolve them before consuming that strategy—keep an invalid `testing` block distinct from an absent block so backward-compatible fallback never hides validation errors. On the testing-only route from discovery, apply the Discovery Summary Draft's `## Testing Strategy` (including any approved feature-level override) as the effective decision for this run even when a persisted `testing` block exists, without persisting it. Follow the selected strategy, automated E2E CI/CD decision, semi-automated CI exclusion, required capabilities, and quality-gate/revision policy without independently reinterpreting or silently overriding the approved decision. If no `testing` block exists, preserve existing behavior and do not invent a strategy.

## Execution Activation

Use the shared `agent_execution` contract for sequential, read-only subagents, and coordinated implementation. Coordinated implementation activates when explicitly selected for the current run OR when `agent_teams.activation: auto` is configured in `.architecture-guard/config.yml` (and the host is in `agent_teams.enabled_hosts`, with callable spawning, messaging, waiting, and interruption). When `agent_teams.activation: ask`, prompt the user before activating coordinated execution. Claude Code additionally requires its native `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` flag in `.claude/settings.json`. Codex, Antigravity (agy), and OpenCode never require Claude settings. Pass the full handoff, enforce tiered workspace isolation (`agent_teams.isolation: auto | worktree | shared`), and verify native role restrictions before spawning. In coordinated implementation mode, dispatch independent read-only review passes (`Analyst Reviewer` || Plan/Task `Security Review`, and `Code Reviewer` || Implementation `Security Review` || `E2E`) and role-tagged implementors (`[BE]`, `[FE]`, `[TEST]`, `[E2E]`) concurrently where supported.

## Lifecycle

### Step 1 - Resolve the Starting Point

1. Read Flash-Mem context when its tools are available; otherwise resolve the selected adapter's project configuration first (`{adapter_path:project-config}`), inspect it for references to further governance and constitution Markdown files (for example a `context` block), then explicitly read every declared or present constitution, architecture, security, and layout Markdown file. Check {adapter_path:constitution-set} when present, plus every corresponding path resolved by the adapter path map, including any layout or UI constitution path. Never silently omit an existing file.
2. Resolve any user-supplied change name and artifact paths before filesystem discovery.
3. Unless the user is resuming an existing active change, new work gets a Scope Assessment (`scope_assessment` template, `architecture-guard resolve template scope_assessment`) and a backlog queue check (`backlog_queue_check` template, `architecture-guard resolve template backlog_queue_check`), in that order, because the queue recommendation depends on the class. Keep both results in the run context so delegated skills do not ask again. Items 4 to 6 say where each comes from. Whatever the source, when the queue choice is **Add to queue**, run `ag-governed-delivery-team` to save the items, stop after its Phase 3, and report the handoff instead of continuing the lifecycle; when it is **Resume backlog first**, stop and recommend `ag-governed-backlog`.
4. When the user supplies a Discovery Summary Draft, use it as the specification seed and do not run discovery again. A supplied Discovery Summary Draft requires recorded explicit approval of that draft before branch, change, or specification writes; invoking this workflow or citing an earlier unrelated approval does not satisfy the draft-approval gate. Its `## Scope Assessment` and `## Backlog Queue` sections are the results: run the queue detection and the overlap check again, and ask the queue question again only when the current status differs from the draft's **Status** line or the overlap differs from its **Overlap** line. Whatever the earlier choice, when the work now overlaps a group that is `implementing` or `ready`, give the template's hard warning and require confirmation before continuing. When the draft's **Choice** is **Run directly** and neither line changed, that choice stands: do not ask the route question, because the queue choice wins over the route (`scope_assessment`). Continue as one flow, outside the queue and from the queue's recorded base, with every story of the draft in one specification and the large signals recorded as risks; this is the single-change path that `ag-governed-delivery-team`'s Phase 3 Stop / Handoff Gate hands multi-story work to, and when stakeholder approval is needed run it first only for that approval, as Step 2 says. Otherwise, when the draft's Scope Assessment Route is the backlog route (a large class whose breakdown has more than one group, or one group that contains a spike or needs stakeholder approval), say that `ag-governed-delivery-team` followed by `ag-governed-backlog` is the recommended route and ask which route to take. A large class whose breakdown forms one group with no spike, and needs no stakeholder approval, runs as one flow, with every story of the group in one specification. When the user accepts it, run `ag-governed-delivery-team` with the draft, stop after its Phase 3 handoff, and report it instead of continuing the lifecycle. Continue as one flow only when the user explicitly chooses that.
   **Testing request without criteria**: Before items 5 and 6, when the user asks to test existing functionality and supplied neither acceptance criteria nor a Discovery Summary Draft, including a large or ambiguous one, run the registered `ag-functional-audit` capability with the request, report its outcome, and end this workflow path without entering any gate. Decide this from what the user supplied: A draft created by this run's own discovery does not count as supplied. A named active change or artifact that contains criteria counts as supplied. When it is unclear whether the user wants testing or a change, ask first.
5. If the request is still exploratory or materially ambiguous, run the registered `ag-governed-discover` capability and use its Discovery Summary Draft as the specification seed. Discovery runs the Scope Assessment and the queue check and has already shared its route with the user, so do not ask again. When its route is not a single flow (the backlog route or an **Add to queue** choice), follow that route and stop the lifecycle after the `ag-governed-delivery-team` Phase 3 handoff.
6. Otherwise (a specific request, with no draft and no active change), apply the `scope_assessment` template to the request read-only, from the request and the files it names. When the class is **small**, apply the `backlog_queue_check` template next, with the class known. When the class is **large**, there is no breakdown yet to route or to record as the specification's stories: do not run the queue check yet, because the breakdown can name files the request did not. Run `ag-governed-discover` with the request so it decomposes the work, runs the queue check against the decomposed scope, and returns a Discovery Summary Draft, then continue as item 5 does.
7. Before any specification creation, determine the task type: use a Discovery Summary Draft's `## Task Type` when a draft exists, or apply `ag-governed-discover` Step 1.5's task-type detection read-only to the direct request when no draft exists, asking with a recommendation when ambiguous. When the Discovery Summary Draft's `## Task Type` is `testing-only`, or the direct request is classified `testing-only`, stop the development lifecycle before specification creation: do not run specification, planning, tasks, or implementation for the product change, and do not enter Gate 0, Gate 1, Gate 2, or Gate 3; run the registered `ag-governed-test` capability with the draft or the direct request as its seed and report its outcome, and end this workflow path. When the user supplied neither acceptance criteria nor a draft, use the audit route above instead. The test lane runs the test lane's internal phases — confirm scenarios, write and approve the test plan and test tasks, create or update the positive and negative Playwright tests and the narrated Playwright demo scene from the test cases or discovery result, run and verify against a safe local/test target, optionally record from Playwright only after explicit local demo opt-in and approval, and complete its internal read-only test review. The test lane writes only test code and artifacts; product defects are reported separately.
8. If no active specification exists, run the registered `ag-governed-spec` capability. Do not enter planning until specification creation and clarification succeed.
9. If an active specification already exists, confirm the intended active change when more than one candidate is plausible. When resuming an active change, reconcile the available governed evidence (specification/Gates, Artifact Review, Implementation Review, final verification against the destination branch, Gate 3 approval, PR merge, deployment target and deployed commit), report the first missing or `Blocked` governed phase, and resume there; never jump to production or retry ingestion, and treat missing required evidence as `Blocked`.

### Human Gate 0 - Approve Specification

After specification (and discovery, when it ran) in Step 1 succeeds, present the specification and any clarification outcomes. Obtain explicit user approval before delivery starts (or auto-approve the recommended option when running under confirmed autopilot without always-stop triggers). Skip this gate only when the user supplied an already-approved active specification and asked to resume from it.

### Step 2 - Governed Planning, Tasks, and Artifact Review Loop

- When stakeholder User Story approval is required, run the registered `ag-governed-delivery-team` capability, in the selected sequential or coordinated host mode. When the specification holds more than one story (the user chose one flow), its Phase 3 stops after the User Stories are approved: take that approval for the specification's `## Stories` and continue with the registered `ag-governed-delivery` capability for planning and tasks, instead of ending with the breakdown-only handoff.
- Otherwise run the registered `ag-governed-delivery` capability (with the active team profile in coordinated implementation mode).
- Let the delegated delivery prompt perform its own plan, task, security, architecture, analysis, and write-approval gates. It also owns the Artifact Review Convergence Loop (`ag-review-artifacts` plus Security Review on the plan and tasks, repaired through `ag-apply`, until a pass is clean). When the user has stated the destination branch, pass it to the delivery prompt as the **Base ref** for that loop. Do not restate or rerun that loop here; report its status and pass count.

### Human Gate 1 - Approve Plan and Tasks

Present the resolved plan and task artifacts, the **Artifact Review** status (Clean, Not converged, Blocked, or Unavailable, with qualifiers), and any blocking or open findings. If Artifact Review or any required review or verification result is `Unavailable` or `Degraded`, set the status to `Blocked`; do not approve or auto-approve Gate 1. Obtain explicit user approval before starting implementation (or auto-approve the recommended option when running under confirmed autopilot without always-stop triggers). Approval of artifacts does not approve unrelated writes or Git operations.

### Step 3 — Governed Implementation and Implementation Review Loop

Run the registered `ag-governed-implement` capability. It owns the Implementation Review Convergence Loop (architecture review plus Security Review on the code, fixed and rerun until a pass is clean). Do not restate or rerun that loop here; report its status and pass count. In coordinated implementation mode, the lead assigns non-overlapping task and file ownership before spawning implementors. If an overlap is discovered, pause one owner and coordinate a handoff; do not rely on an invented Git locking mechanism or allow concurrent edits to the same file.

For `development` work, after implementation passes its review and verification, continue with the registered `ag-governed-test` capability in workflow-bound mode for the active change and owning repository. It runs the same test lane phases: confirm scenarios, approve and write the test plan (`{adapter_path:test-plan}`) and traceable test tasks (`{adapter_path:test-tasks}`), create or update the positive and negative Playwright tests and the narrated Playwright demo scene from the confirmed test cases or discovery result — detailed per-step descriptions, step details, expected results, and drawn cursor mouse/click feedback — reusing the existing `ag-e2e-testing` and demo helper contracts, run and verify against a safe local/test target or the project's own approved remote test/staging target, and complete its internal read-only test review. Use the approved `- **Depth**:` answer from discovery or the specification without asking the test-depth question again. Recording runs only after explicit local demo opt-in and approval; CI stays recording-free. The test lane writes only test code and artifacts and reports product defects separately. Apply its rigor rules and confirm the coverage join (`AC -> case -> run result`), recording an approved `Skip` (non-behavioral, or behavioral after escalation and explicit user approval with a recorded reason) and `security-review`-owned criteria as `Not applicable — <reason>` and classifying any other missing link for an in-scope functional criterion, unrun required suite, or unexplained `Skip` as an `unsafe gap` finding that stops autopilot. Persist `test-report.md` beside the test tasks only when the lane's conditions require it. Include its test results, revision binding, red-first and regression outcomes, persisted report path, `Unmet` items, coverage findings, and any unmet evidence in Gate 2 instead of silently dropping them. When the change has a recorded `Skip` that is non-behavioral or an approved behavioral `Skip` recorded after escalation, do not dispatch `ag-governed-test`; preserve the Skip reason in the workflow outcome and summary, and base readiness on the mandatory implementation verification result. After the test lane writes test code, fixtures, or artifacts, including only a test plan or test tasks, rerun the mandatory verification gate from `ag-governed-implement` Step 7 before reporting completion or presenting Gate 2; do not rely on only the earlier verification result.

### Human Gate 2 - Review Implementation

Present modified files, completed tasks, the **Implementation Review** status, test results, revision binding, coverage confirmation (`AC -> case -> run result`), the persisted test report path when written, `Unmet` items, and the verification result. If Implementation Review or any required review or verification result is `Unavailable` or `Degraded`, set the status to `Blocked` and do not mark review tasks complete or report `Ready`; do not approve or auto-approve Gate 2. Obtain explicit user approval before the final review (or auto-approve the recommended option when running under confirmed autopilot without always-stop triggers).

### Step 4 - Final Review Against the Destination Branch

`ag-governed-implement` owns verification: its Mandatory Verification Gate already runs `ag-verify`, which applies the pull-request change checks and Security Review's branch operation over the whole branch diff against the target branch. Use that result; do not run verification a second time.

1. Confirm the destination branch that result used: the user's stated branch, the pull-request base, or the repository's default branch. If it cannot be determined, ask. Never accept `HEAD` as the base. With `repositories` configured, confirm it per owning repository.
2. Run `ag-verify` directly with `base=<destination branch>` only when the result is missing, stale (code or test-lane artifact changed after it ran), or used a different base. When the host can run a fresh subagent, run it in a fresh context so it does not grade work it produced. Rules come from the user's checkout, not from the branch under review.
3. A pass requires task and requirement evidence, architecture and security-policy compliance, repository hygiene results, and no unresolved blocking findings. Any required review or verification result reported `Unavailable` or `Degraded` is `Blocked`, never a pass or qualified `Clean`; do not equate unavailable integrations with a pass.
4. If the result reports findings that need code changes, return to Step 3 with those findings as input, then repeat this step. At most 2 such returns per run. If findings remain after the second, stop, report what each return changed, and ask the user how to proceed. A finding that needs a product or architecture decision goes to the user instead of back into the loop.

### Human Gate 3 - Approve Final Review

Present the final review result, the destination branch, and any accepted or advisory findings. If the final review or any required review or verification result is `Unavailable` or `Degraded`, set the status to `Blocked`; do not approve Gate 3 or suggest archival. Obtain explicit user approval before the archival handoff (or auto-approve the recommended option when running under confirmed autopilot without always-stop triggers).

### Step 5 - Optional Archival Handoff

Only after Gate 3 passes, present the final governance summary and suggest running `ag-governed-archive`. Archival, changelog, memory, Git, and cleanup actions retain the separate approvals required by that capability. If the user declines, leave the active work intact.

## Execution Mode

Report the actual sequential, read-only subagent, or coordinated implementation mode selected under `agent_execution`. Lifecycle steps and human gates remain ordered. Keep repairs with one owner per file; use independent fresh reviewers where authorized. Never claim parallel or subagent execution the host did not perform.

## Output

Return a concise lifecycle summary containing:

- selected adapter, mode, and active change/artifact paths;
- completed, skipped, blocked, and degraded phases;
- approvals obtained and approvals still required (Gates 0-3);
- Artifact Review, Implementation Review, and final review status with pass counts;
- destination branch and unresolved findings;
- execution mode used (sequential, read-only subagents, or coordinated implementation).

End every run with the `agent_execution` Terminal response handoff block, including a run that stops at a gate or blocks:

- **Recommendation**: [the next lifecycle action, or the fix that unblocks]
- **Approval required**: [gates or actions still awaiting explicit user approval, or None]
- **Options**: [available choices, or None]
- **Not executed**: [actions intentionally not performed, or None]
- **Remaining risk**: [skipped or degraded phases, or None]

## Guardrails

- Preserve the delegated phase prompts as the source of truth for phase behavior.
- Never skip specification merely because no active artifact exists. Discovery runs for exploratory requests and is skipped only when the request is specific or a Discovery Summary Draft or approved specification is supplied; the Scope Assessment runs either way.
- Never cross a human gate based on an earlier phase's approval.
- Do not duplicate the delegated convergence loops; they keep their own pass limits and stop conditions.
- Never suggest archival before the final review is clean and Gate 3 is approved.
- Never recommend or execute deployment, production migration or restart, production data or runtime external sync, or ingestion retry; production operations belong to a separate workflow governed by `production_boundary` and require every required evidence item before any production recommendation or action. Approved planning tracker synchronization (Jira/GitHub issue sync) keeps its existing explicit approval gate and is not a production operation.
- A required review or verification result reported `Unavailable` or `Degraded` is `Blocked`, never a pass or qualified clean; no gate or autopilot approval may cross it.
- Never claim Agent Teams behavior when the host capability is unavailable.
- Preserve unrelated and uncommitted work throughout the lifecycle.
