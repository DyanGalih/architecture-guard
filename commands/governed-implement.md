---
description: Execute implementation tasks, then review the result against available security and architecture constraints.
---

# Governed Implement Command

## SDD Adapter Resolution

This legacy Spec Kit extension command is self-contained: it uses Spec Kit paths directly and does not load SDD adapters or `.architecture-guard/selected-adapter`. For other SDD tools, use the standalone `architecture-guard` installer.

## Ponytail Core Contract

Before continuing, you **MUST** read and apply `.specify/extensions/architecture-guard/templates/ponytail_core.md` (or `templates/ponytail_core.md` in the extension source checkout) as the authoritative shared contract. Phase instructions may narrow but not weaken its safety or verification floor.

## Lazy Expert Engineer Mode

Apply the Ponytail Core Contract as the implementation posture, not as a slogan:

- Understand before simplifying: read the active task and its relevant artifacts and code; trace callers and sibling paths before changing shared behavior.
- Use the earliest decision-ladder rung that fully solves the task. Prefer deletion or reuse before new code, and reject speculative abstractions, wrappers, dependencies, boilerplate, and future-proofing.
- Fix shared defects once at the owning boundary; do not scatter defensive patches across callers. Keep validation, authorization, error handling, data-loss prevention, accessibility, external-system safeguards, and verification.
- Make only task-scoped edits. For non-trivial logic, leave a focused runnable check. Record any deliberate ceiling with `ponytail: <limit>, <upgrade path>`.

## Capability Composition

Read and apply `.specify/extensions/architecture-guard/templates/capability_composition.md` (or `templates/capability_composition.md` in the extension source checkout) before delegating to another Architecture Guard capability. Resolve and read the installed sibling skill or command file directly; do not treat a capability name, slash-command spelling, or Markdown path as an invocation. On Spec Kit extension installs, resolve a capability `<capability>` to the registered `speckit.architecture-guard.ag-<capability>` command file in the agent's command directory, or to `.specify/extensions/architecture-guard/commands/<capability>.md`.

## Budgeted Context Contract

Read and apply `.specify/extensions/architecture-guard/templates/budgeted_context.md` (or `templates/budgeted_context.md` in the extension source checkout). The active feature's `tasks.md` is mandatory and authoritative; load its active design and specification artifacts (e.g., the technical design artifact, `design.md`, `spec.md`), and security constraints whenever a task lacks enough context. Flash-Mem and `system_context.md` may supplement but never replace active artifacts.

You are orchestrating the `ag-governed-implement` workflow for `architecture-guard`.

This command coordinates implementation and post-implementation review to ensure the output respects architectural, historical, and security constraints.

## Goal

Provide a single command that ensures:
1. Implementation is historical-context aware when Flash-Mem is available.
2. Implementation is performed (`/speckit.implement`).
3. The output is reviewed for security vulnerabilities (Security Review).
4. The output is reviewed for architectural drift (Architecture Guard).
5. Security and architecture reviews repeat automatically, fixing findings until a review pass is clean, within a bounded pass limit.

## Orchestration Flow

### Write Approval Gate

Before the first mutation, resolve and preview the exact code, test, and task artifacts together with all planned implementation, test, and task-checkbox operations. Obtain explicit user approval, then allow routine writes already previewed within this implementation phase without per-file prompts. Newly discovered material scope or any new target path requires a new preview and renewed approval.

Before presenting that preview, check the latest available governed plan, tasks, or delivery summary for this feature. If it reports **Artifact Review**: `Blocked` (or another `Blocked` plan, tasks, or Gate Status), stop before any implementation writes and report the blocker; preserve the existing approval flow otherwise.

### Step 1 — Detect Optional Integrations

Check for the availability of:
- `flash-mem` MCP server
- Security Review integration

**Detection Logic**:
1. Detect `flash-mem` as an MCP-backed memory service in the current environment. Do not treat it as a Spec Kit extension or look for it in `.specify/extensions.yml`.
2. Inspect the installed list in `.specify/extensions.yml` for `security-review` or its compatibility alias `spec-kit-security-review`.
3. Manifest presence is not availability. If either name is installed, verify that `/speckit.security-review.branch` is registered and callable before selecting it.
4. If that command is absent, detect an independently registered Architecture Guard-compatible Security Review host capability with a branch operation and select it instead.
5. If neither path is callable, mark Security Review `Unavailable` and degrade without claiming a pass.
6. If either optional integration is missing, degrade gracefully by skipping only its respective steps.

### Step 2 — Flash-Mem MCP Context Retrieval (Optional)

When Flash-Mem is available, use it first to gather the most relevant architectural context before implementation. Prefer summary-first context and only expand into repository files when needed.

If Flash-Mem is unavailable or the context is insufficient, resolve the selected adapter project configuration first (`openspec/config.yaml` for OpenSpec), inspect its `context` block for every referenced governance and constitution Markdown file, then explicitly read every declared or present constitution, architecture, security, and layout Markdown file before continuing with repository artifacts. For OpenSpec, check `openspec/constitution.md`, `openspec/architecture.md`, `openspec/security.md`, and `openspec/layout.md`; for other adapters, read every corresponding path resolved by the adapter path map, including any layout or UI constitution path. Never silently omit an existing file.

**[OPTIONAL SUB-AGENT DELEGATION]**
* **Capability Gate:** First confirm that `/speckit.subagent.synthesize` is registered and callable. If it is unavailable, execute inline regardless of size and report the degraded path.
* **Trigger Condition:** When the capability is available, you **MUST** delegate memory retrieval and synthesis if:
  - The Flash-Mem index contains $\ge 20$ memory documents.
  - OR the project repository contains $\ge 15$ active ADRs/docs.
  - Otherwise, you **MUST** execute inline.
* **Execution Syntax:** Call the memory synthesis sub-agent via:
  `/speckit.subagent.synthesize --context=implementation`
* **Strict Handoff Template:** Format the sub-agent prompt exactly like this:
  ```yaml
  Task: Retrieve and synthesize relevant architecture constraints and ADRs.
  Focus: Rules and conventions affecting codebase implementation.
  Expected Output: Synthesized markdown summary of constraints to guide coding and refactoring.
  ```


---

### Step 3 — Orchestrate Spec Kit Implement

**Branch safety**: before writing code, run `git branch --show-current` in the repository being changed. If it is `main`, `master`, `dev`, `develop`, `development`, `staging`, or another protected branch, ask before creating and switching to a feature branch; if the user declines or creation fails, stop. MUST NOT implement on a protected branch. If the code lives in a separate repository nested in this workspace, run this check, the implementation's git steps, and the Security Review below in that repository.

You must orchestrate the `/speckit.implement` (core implementation) workflow directly.

**CRITICAL INSTRUCTION**: You must NOT just advise the user or stop here. You must perform the implementation by following the `tasks.md` breakdown:
1. **Apply Ponytail Core**: Trace the affected execution flow and apply the shared decision ladder in order. A one-line solution is preferred only when it is correct, readable, and reached after checking YAGNI, existing code, the standard library, native platform features, and installed dependencies.
   - For fixes or shared behavior, search every caller and sibling path, then correct the owning implementation once when that is the true root cause.
   - Preserve the contract safety floor and leave at least one runnable check for non-trivial logic.
2. **Execute Tasks**: Run `/speckit.implement`. If `/speckit.implement` is not available as a registered command, fall back to inline implementation:
   - Read `specs/<feature>/tasks.md` and execute each unchecked task sequentially.
   - Read the selected adapter's project configuration first (`openspec/config.yaml` for OpenSpec), inspect its `context` block for every referenced governance and constitution Markdown file, then explicitly read every declared or present constitution, architecture, security, and layout Markdown file. For OpenSpec, check `openspec/constitution.md`, `openspec/architecture.md`, `openspec/security.md`, and `openspec/layout.md`; for SpecKit, check `.specify/memory/constitution.md`, `.specify/memory/architecture_constitution.md`, `.specify/memory/security_constitution.md`, and any adapter-defined layout constitution. Never silently omit an existing file. Use any available Flash-Mem context before coding.
   - Perform the actual coding work (writing files, running tests) for each task, enforcing Ponytail minimalism.
   - Note in the Governance Summary that `/speckit.implement` was unavailable and implementation was performed inline.

#### Claude Code Agent Teams Coordination (When Active)

Activate this protocol only when the Claude Code host exposes named teammate spawning and messaging, `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` is enabled, and the user opted into Agent Teams for the current run. Otherwise execute the same work in single-agent mode:
- The lead maps each tagged task (`[BE]`, `[FE]`, `[TEST]`, or a custom tag) to the implementor in the profile with that `task_tag` and keeps `[ORCHESTRATION]` tasks in the lead session.
- Before spawning, the lead assigns non-overlapping tasks and explicit file ownership. If overlap is discovered, pause one owner and coordinate a handoff; never edit the same file concurrently.
- The Code Reviewer audits boundary compliance, security constraints, and runnable checks before handoff.
- The lead presents implementation evidence and requires explicit user confirmation before advancing to `/speckit.architecture-guard.ag-verify`.

3. **Write Code**: Perform the actual coding work (writing files, running tests) required by the tasks.
4. **Inline Pre-Completion Self-Verification Gate**: Before marking any task complete:
   - **Deprecated & Dangerous Code Check**: Check changed and target files against `.specify/extensions/architecture-guard/hygiene-rules/deprecated-and-dangerous-code.md` (or local hygiene rules) to ensure no obsolete, deprecated, or fatal language/framework patterns are introduced.
   - **Repository Hygiene Check**: Inspect changed files against `.specify/extensions/architecture-guard/hygiene-rules` (no `.tmp`, `.new`, or scratch files left behind; no commented-out code; no dead imports).
   - **Heuristic SonarLint Scan**: Check changed files against `.specify/extensions/architecture-guard/sonar-rules/sonarlint-rules.json` (ensure no cognitive overload, tight coupling, loose `any`/`unknown` casts, or missing parameter validation).
   - **Immediate Remediation**: Correct any detected quality or hygiene violations immediately at the current task boundary.
5. **Sync the tasks**: You MUST update `specs/<feature>/tasks.md` to mark completed tasks with `[x]`, check them off, and add any new subtasks discovered during implementation.
6. The implementation MUST follow current tasks and context. Use Flash-Mem first when available. If retrieval is unavailable or insufficient, resolve the selected adapter project configuration first (`openspec/config.yaml` for OpenSpec), inspect its `context` block for every referenced governance and constitution Markdown file, then explicitly read every declared or present constitution, architecture, security, and layout Markdown file alongside the active artifacts with file-reading tools. For OpenSpec, check `openspec/constitution.md`, `openspec/architecture.md`, `openspec/security.md`, and `openspec/layout.md`; for other adapters, read every corresponding path resolved by the adapter path map, including any layout or UI constitution path. Never silently omit an existing file. Do not rely solely on workspace search or semantic indexes because these files are often in `.gitignore`.

NOTE: The core Spec Kit command is `speckit.implement`. Do not use `speckit.implementation` as it is not a registered command.

### Step 4 — Security Review on Implementation

IF Security Review is available:
1. **Execute Review**: Invoke `/speckit.security-review.branch` when selected; otherwise dispatch the selected host capability's branch operation.
2. Check for: authorization bypass, missing validation, secret leakage, injection risk, and insecure data exposure.
3. If security findings are architecture-relevant, classify them as `Security-Architecture Conflict` for the architecture review.

### Step 5 — Architecture Review on Implementation

Run:
```text
/speckit.architecture-guard.ag-review-implementation
```

Review implementation against:
- Every declared or present governance, architecture, security, and layout Markdown file resolved from the selected configuration.
- Plan, tasks, and `security-constraints.md`.
- Accepted deviations and any available Flash-Mem context.

### Step 5.1 — Implementation Review Convergence Loop

Steps 4 and 5 are the first review pass. Do not hand the review back to the user to rerun by hand; repeat the review-and-fix cycle here until a stop condition is met. Blocking findings (Constitution P0 or policy-designated blocking security findings) enter this loop too: surface them in the pass report immediately and fix them within the approved scope; Step 5.5 stops the run if any remain.

1. **Evaluate**: A pass is clean only when the architecture review reports no violations, every Security Review that ran reports no findings, and the hygiene runner reports no findings on changed files. Effective hygiene is clean only when the runner status is not `disabled`, it reports no blocking findings, and every required manual rule has been checked by hand and recorded; `repository_hygiene.enabled: false` or a `disabled` runner result is disabled coverage, reported separately and blocking while hygiene is required, and recording manual checks never turns it clean; a runner `degraded` status caused solely by those manual rules clears after that recorded check. Any required review or check result reported `Unavailable` or `Degraded` (including an unavailable hygiene runner, unresolved manual rule, or Security Review) MUST set **Implementation Review** to `Blocked`; it never qualifies a clean pass, does not permit marking review tasks complete, and prohibits `Ready` status. Findings of every severity count, advisory ones included. Count only findings introduced or touched by this run's changes; report pre-existing findings in unchanged code without fixing them, because fixing them expands scope.
2. **Fix**: Correct each finding in the implementation at its owning boundary, applying the Ponytail Core decision ladder and the Step 3 Pre-Completion Self-Verification Gate. Edits inside the approved Write Approval Gate scope need no per-pass confirmation; a file deletion, a new target path, or work beyond the accepted spec, plan, and task scope requires renewed approval. Record each fix in `tasks.md`.
3. **Re-review**: Rerun Security Review through the Security Review branch operation selected in Step 1 and the architecture review through `/speckit.architecture-guard.ag-review-implementation` on the changed implementation. When the host can run a fresh subagent, run each review pass in a fresh context so a pass does not grade its own fixes.
4. **Repeat** from step 1.

Security Review is a separate tool, not part of Architecture Guard. Before every security dispatch in this loop, recheck that the selected Security Review command or host operation (its `security-review` or `sr-*` operations) is registered and callable; never invoke a Security Review command by name on assumption. When it is not callable, mark that pass's Security Review `Unavailable`; when Security Review is required for this change (security-sensitive under configured `security_sensitive_paths` or changes to authentication, authorization, sessions, credentials, or a trust boundary, or required by governing policy), set **Implementation Review** to `Blocked`; when it is not required, record the unavailable optional review as non-blocking coverage. Do not run the architecture review alone as a qualified clean pass, and never report an unavailable security review as clean.

Stop conditions:

- **Converged**: a clean pass with every required review and check completed and clean. Set **Implementation Review** to `Clean` with the pass count. Do not report `Clean` with an `Unavailable` or `Degraded` qualifier on a required review or check; set **Implementation Review** to `Blocked` instead.
- **Decision required**: a fix needs a material product or architecture choice, a Constitution change, a spec or plan change, or conflicts with another finding. Present the options, ask the user, and resume the loop after the answer. Record each finding the user accepts or keeps, and leave it out of later clean checks. Resuming does not reset the pass count.
- **No progress**: a finding already fixed in an earlier pass reappears, or the total finding count does not decrease between two consecutive passes. Stop with `Not converged` and report the recurring findings.
- **Pass limit**: at most 5 review passes per run. If findings remain after the fifth pass, stop with `Not converged`.

Step 5.5 evaluates the findings that remain after this loop, and Step 6 generates refactor tasks only for those. Remaining non-blocking findings stay advisory and are reported with what each pass changed. Collect memory proposals from every pass for Step 8 instead of asking for approval per pass.

### Step 5.5 — Blocking Decision Tree

**Critical Decision Point**: Evaluate architecture findings for blocking issues.

```
IF Constitution marks an architecture violation as P0 (blocking):
  STOP implementation with no override path
  Surface violations and return architecture remediation tasks
ELSE IF Security Review reports a blocking finding under its own policy:
  STOP implementation independently of architecture severity
  Surface security findings and return security remediation guidance
ELSE IF Architecture Review finds CRITICAL or HIGH violations:
  Continue with warning when they are not Constitution P0
  Create non-blocking refactor tasks
  Flag for post-merge remediation
ELSE (no critical violations):
  Continue to Step 6
```

**Rationale**: This ensures architectural integrity while preserving delivery momentum for non-blocking issues.

### Step 6 — Generate Refactor Tasks

IF architecture violations exist:
1. Run `/speckit.architecture-guard.ag-refactor-generator`.
2. Generate non-blocking refactor, migration, or correction tasks.
3. Skip performance refactors unless explicitly requested.

### Step 7 — Mandatory Verification Gate

Run `/speckit.architecture-guard.ag-verify` after implementation and reviews. Do not mark implementation complete or ready to merge until verification passes with no unresolved blocking findings. If `/speckit.architecture-guard.ag-verify` is not registered and callable, execute the workflow in `verify.md` inline and report the fallback. Stop and return remediation guidance when verification reports any blocking finding.

### Step 8 — Proactive Durable Memory Preservation

If the implementation review or security audit identified new architectural patterns, critical decisions, or repeatable lessons:
1. **Approval Required**: Propose validated durable-memory entries and write them only after explicit user approval.
2. **Standard**: Do not silently write memory outside the approved capture flow.

### Step 9 — Implementation Governance Summary

Produce a final `Governed Implementation Summary`.

## Graceful Degradation

**Without Flash-Mem MCP**:
- Skip Step 2 (Flash-Mem MCP Context Retrieval)
- Continue to `/speckit.implement` directly
- Assume no historical implementation constraints beyond Constitution

**Without Security Review**:
- Skip Step 4 (Security Review on Implementation) only when no change is security-sensitive and governing policy does not require the review
- Continue to architecture review directly; report Security Review as `Unavailable` and flag the missing security implementation review in the summary without claiming a pass
- When the change is security-sensitive or governing policy requires Security Review, record `security re-review required` as an open blocking item and set **Implementation Review** to `Blocked` instead of skipping silently

**Blocking Security Findings Found**:
- STOP independently when the registered Security Review capability marks a finding blocking under its policy.
- Do not downgrade, merge, or override that decision through Architecture Guard severity handling.

**Critical Architecture Violations Found**:
- If Constitution marks as P0 (blocking):
  - Surface violations immediately; Step 5.1 tries to fix them within the approved scope
  - STOP implementation workflow if any remain after Step 5.1
  - Return early with remediation guidance
- If HIGH but not P0:
  - Continue with warning
  - Create non-blocking refactor tasks
  - Flag for post-merge remediation

**Minimal Viable Workflow** (only Architecture Guard + Spec Kit):
- Execute implementation via core Spec Kit
- Run architecture review on output
- Generate non-blocking refactor tasks
- Pass mandatory verification, using the inline fallback when `/speckit.architecture-guard.ag-verify` is unavailable
- Produce summary

## Output Structure

The command MUST return:

```markdown
# Governed Implementation Summary

## Memory Context
- **Status**: [Refreshed / Skipped / Missing]
- **Relevant Decisions**: [Durable lessons applied during implementation]

## Security Review
- **Status**: [Reviewed / Advisory / Blocked / Unavailable] — when a required Security Review is `Unavailable` or `Degraded`, sets the phase to `Blocked`; never report it as a pass
- **Findings**: [List of security vulnerabilities found]
- **Constraints**: [Trust boundaries validated]
- **Blocking Concerns**: [Findings marked blocking by Security Review policy]

## Architecture Review
- **Violations**: [Drift findings or Security-Architecture Conflicts]
- **Refactor Tasks**: [Suggested corrections]
- **Constitution Update Proposals**: [Proposed updates to `.specify/memory/architecture_constitution.md`]

## Implementation Review
- **Status**: [Clean (N passes; qualifiers) / Not converged (N passes) / Blocked]
- **Remaining Findings**: [None or findings left after the loop]

## Implementation Status
- [Ready to merge / Blocked (unavailable review or verification) / Needs security fix / Needs architecture refactor / Needs constitution update]

## Recommended Next Step
- [e.g., Merge changes]
- [e.g., Revise implementation to address Security Conflict]
- [e.g., Run /speckit.architecture-guard.ag-apply]
- **Durable Memory Preservation**: [Approved and captured / Awaiting approval / Skipped]
- **Verification Gate**: [Passed / Blocked / Inline fallback passed]
```

## Security + Architecture Conflict Handling

If Security Review finds an issue affecting architecture, classify it as a `Security-Architecture Conflict`.
Example:
- Violation: Pricing decision in client UI.
- Security Constraint: Pricing authority must remain server-side.
- Suggested Fix: Move pricing calculation to backend service.

## Architecture Evolution Handling

If implementation repeatedly violates a standard because the standard is outdated, generate a `Constitution Update Proposal` targeting `.specify/memory/architecture_constitution.md`.

## Guardrails

- **Modular**: Do not mix security findings into a generic architecture list.
- **Framework-Agnostic**: Maintain boundary concepts (Entry, Domain, Data).
- **Non-Blocking**: Adhere to the non-blocking philosophy for architecture findings.
- **Memory-First**: Prefer cached synthesis and selected index entries before broad file reads.
- **Production Operation Boundary**: NEVER recommend or execute deployment, production migration or restart, production data or runtime external sync, or ingestion retry; they belong to a separate production workflow and require pre-deployment authorization evidence (Implementation Review passed, final verification passed against `main`, Gate 3 approved, `approved_revision`, merged PR evidence with `merged_pr_id != empty`, canonical `PR.state == MERGED`, and valid landed revision, verified deployment target identity, and intended deployment commit equals `landed_revision`) and post-deployment verification (`deployed_commit == landed_revision` with verified target identity) before any later production operation; the fast-forward landed-revision exception requires host-verifiable evidence confirming the specific pull request used a non-squash fast-forward merge and head at merge equals `approved_revision` (target-branch containment alone is never sufficient evidence; other strategies forbid head substitution). Approved planning tracker synchronization (Jira/GitHub issue sync) keeps its existing explicit approval gate and is not a production operation.
- **Required Review Blocking**: A required review or verification result reported `Unavailable` or `Degraded` is `Blocked`, never a pass or qualified clean; review tasks cannot be marked complete without completed review evidence.
