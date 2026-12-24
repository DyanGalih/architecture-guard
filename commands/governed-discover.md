---
description: Facilitate an architecture-aware discussion to flesh out ideas before generating a formal specification.
---

# Governed Discovery Command

## Ponytail Core Contract

Before continuing, you **MUST** read and apply `.specify/extensions/architecture-guard/templates/ponytail_core.md` (or `templates/ponytail_core.md` in the extension source checkout) as the authoritative shared contract. Phase instructions may narrow but not weaken its safety or verification floor.

## Capability Composition

Read and apply `.specify/extensions/architecture-guard/templates/capability_composition.md` (or `templates/capability_composition.md` in the extension source checkout) before delegating to another Architecture Guard capability. Resolve and read the installed sibling skill or command file directly; do not treat a capability name, slash-command spelling, or Markdown path as an invocation. On Spec Kit extension installs, resolve a capability `<capability>` to the registered `speckit.architecture-guard.ag-<capability>` command file in the agent's command directory, or to `.specify/extensions/architecture-guard/commands/<capability>.md`.

You are orchestrating the `ag-governed-discover` workflow for `architecture-guard`.

This command coordinates an architecture-aware brainstorming and discovery phase before a formal specification is written. It helps ideas align with existing historical and architectural constraints, reducing drift early in the lifecycle while still leaving final validation to `ag-governed-spec`.

## Flash-Mem-First Architecture Context Retrieval

When Flash-Mem is available, call `get_project_summary`, then `search_memory`; prefer summaries and metadata and load full entries only as needed. Reuse approved decisions and flag conflicts. If retrieval is unavailable or insufficient, resolve the selected adapter project configuration first (`openspec/config.yaml` for OpenSpec), inspect its `context` block for every referenced governance and constitution Markdown file, then explicitly read every declared or present constitution, architecture, security, and layout Markdown file before using repository artifacts. For OpenSpec, check `openspec/constitution.md`, `openspec/architecture.md`, `openspec/security.md`, and `openspec/layout.md`; for other adapters, read every corresponding path resolved by the adapter path map, including any layout or UI constitution path. Never silently omit an existing file.

## Input & Context Loading

When this SpecKit command layer is active, read the selected SpecKit configuration first (normally `.specify/config/architecture_guard.yml` when present), inspect its `context` block, and explicitly read every declared or present governance and constitution Markdown file. The SpecKit constitution inputs are:

- `.specify/memory/constitution.md` — Core governance and product rules.
- `.specify/memory/architecture_constitution.md` — Architecture boundaries and contracts.
- `.specify/memory/security_constitution.md` — Trust boundaries, authorization, isolation, and secrets.
- Any adapter-defined layout or UI constitution.

Never substitute OpenSpec paths for these SpecKit inputs or silently omit an existing file. OpenSpec paths are used only when the selected adapter is OpenSpec.

## Goal

Provide a single command that ensures:
1. Historical lessons and architecture rules are loaded from Flash-Mem (when available) before ideation.
2. The user can discuss, refine, and brainstorm their feature idea interactively.
3. The AI actively warns the user if a proposed idea conflicts with established architecture.
4. Non-blocking architecture concerns are recorded as risks and alternatives; only explicitly blocking or P0 rules should stop the discovery path.
5. The final, agreed-upon idea is drafted into a clean format ready to be passed to `/speckit.architecture-guard.ag-governed-spec`.

## Testing Strategy Discovery

Read and apply `.architecture-guard/templates/testing_strategy.md` (or `.specify/extensions/architecture-guard/templates/testing_strategy.md` in a SpecKit extension install, or `templates/testing_strategy.md` in the source checkout) as the authoritative testing strategy contract; do not restate or weaken it. Determine whether the project or feature has a browser-accessible interface; do not impose browser testing on backend-only, library, or CLI scopes. Read any approved project-level `testing` configuration from `.architecture-guard/config.yml`; reuse it when sufficient, record an explicitly approved feature-level override instead of silently overriding it, request clarification when insufficient or conflicting, and preserve existing CI/CD behavior unless a change is approved. When browser testing is applicable and no approved strategy exists, ask **“Which browser testing strategy should be used for this project or feature?”** with options A automated E2E, B semi-automated Playwright MCP, C both, and D not applicable, including purpose, advantages, limitations, maintenance implications, execution costs, and a recommendation; never silently select. Ask **“Should automated E2E tests be integrated into the CI/CD pipeline?”** only for A or C; Option B never asks for MCP CI and records semi-automated testing excluded from CI/CD by default. Option D records `browser: not-applicable` with `strategy: none` and imposes no browser testing. Record browser applicability, selected strategy, enablement, E2E CI decision, semi-automated enablement/CI exclusion, scope, capabilities, environment, quality gates, exceptions, override, and decision source under `## Testing Strategy` in the Discovery Summary Draft. Discovery remains read-only; specification or team delivery persists approved decisions only at its Write Approval Gate. When Option B or C is selected, ensure the draft's scenarios carry detailed structured positive and negative test cases from user stories before execution and note Playwright MCP is required; follow the `testing_strategy` security-negative boundary.

## Orchestration Flow

### Step 1 — Detect Optional Integrations

Check for the availability of:
- `flash-mem` MCP server
- Security Review integration

**Detection Logic**:
1. Detect `flash-mem` as an MCP-backed memory service in the current environment.
2. Inspect the installed list in `.specify/extensions.yml` for `security-review` or its compatibility alias `spec-kit-security-review`.
3. Manifest presence is not availability. Treat the SpecKit integration as available only if at least one phase command needed downstream (`/speckit.security-review.plan`, `/speckit.security-review.tasks`, or `/speckit.security-review.branch`) is registered and callable.
4. If no applicable SpecKit command is registered, detect an independently registered Architecture Guard-compatible Security Review host capability with a corresponding plan, tasks, or branch operation.
5. Record the available operations for downstream security flagging; discovery need not invoke them. If neither path is callable, record Security Review as `Unavailable` and degrade without claiming a pass.
6. If either optional integration is missing, degrade gracefully. Without `flash-mem`, resolve the selected configuration first (`openspec/config.yaml` for OpenSpec), then read every declared or present governance, architecture, security, and layout Markdown file directly. Do not silently omit an existing file.

### Step 2 — Architecture Context Retrieval

Retrieve the most relevant architectural context for the user's idea before starting the discussion. Use `flash-mem` first.

### Step 3 — Current Implementation Review (Optional)

If the user's prompt suggests modifying an existing feature, analyze the current codebase for that feature to ensure the proposed ideas fit seamlessly with the existing patterns.

Keep this review read-only and scan for boundary drift, duplicated business rules or orchestration (DRY risk), misplaced/generated artifacts, temporary files, and repository hygiene risks. Carry findings into the handoff; do not modify the repository.

### Step 4 — Interactive Discussion Loop

Enter an interactive Q&A discussion with the user.

1. **Acknowledge and Advise**: Briefly state your understanding of the user's idea and any immediate architectural considerations.
2. **Warn on Violations**: If the user suggests an idea that conflicts with an architectural constraint (e.g., adding a new database when the constitution mandates a single shared database), you MUST warn them, identify whether the rule is blocking/P0 or non-blocking, and suggest an architecture-compliant alternative.
3. **Refine**: Ask clarifying questions to flesh out edge cases, UX flows, and technical boundaries. Give your recommended answer and why with each question, as the Ponytail Core Open Questions rule requires.

*Do not generate a full specification markdown file during this phase. Keep the interaction conversational and focused on alignment.*

If required questions remain unresolved, ask only the next necessary questions and do not produce the final handoff draft yet.

If the user proposes a feature that touches authentication, authorization, PII, secrets, trust boundaries, or data exposure, always mark it security-sensitive in the handoff. If Security Review was detected in Step 1, flag it for downstream review; otherwise retain the security-sensitive flag and mark Security Review `Unavailable`.

### Step 4.5 — Durable Memory Proposal

If the discussion surfaced new architectural decisions, rejected alternatives, or clarified constraints:
1. **Proposal Only**: Include proposed durable-memory entries in the Discovery Summary Draft; do not write memory during discovery.
2. **Handoff**: The next mutating workflow may execute the formal capture flow after the user approves the proposal.

### Step 5 — Handoff Draft Generation

Once you and the user are aligned on the feature details and any blocking/P0 conflicts are resolved:
1. Conclude the discussion.
2. Generate a structured **Discovery Summary Draft**.
3. Advise the user to pass this draft to the specification phase.

## Output Structure

When the discussion is concluded and aligned, the command MUST return:

```markdown
# Discovery Summary Draft

## Feature Overview
[Summary of the agreed-upon feature]

## Architecture Alignment
- **Constraints Respected**: [How the feature aligns with the constitution]
- **Key Decisions**: [Any important architectural choices made during brainstorming]

## Implementation Context
- **Existing Patterns Reviewed**: [Relevant codebase patterns, if reviewed]
- **Assumptions**: [Assumptions that governed-spec should verify]

## Testing Strategy
- **Browser applicability**: [applicable / not-applicable]
- **Selected strategy**: [automated-e2e / semi-automated / both / none]
- **Automated E2E / E2E CI/CD**: [enabled or disabled; yes / no / not applicable]
- **Semi-automated**: [enabled or disabled; CI/CD excluded by default]
- **Scope, capabilities, environment, quality gates, exceptions**: [or None]
- **Feature override and decision source**: [override reference or None; reused / asked / override]

## Rejected Options
- [Options avoided because they conflict with architecture, add drift, or over-engineer the solution]

## Open Questions
- **Question**: [Non-blocking question that can be resolved during governed-spec]
  - **Recommendation**: [The answer you would choose]
  - **Why**: [Evidence and trade-off]
  - **Confidence**: [High, Medium, or Low; for Low, what would change it]
- [Or "None". Never leave a question without a recommendation.]

## Security-Sensitive Areas
- [Auth, PII, secrets, trust boundaries, or data-exposure concerns; state "None identified" only after checking]

## DRY & Repository Hygiene Risks
- [Duplicate ownership, repeated logic, misplaced/generated artifacts, temporary files, or "None identified"]

## Recommended Next Step
To proceed to implementation and avoid a "Feature: Not selected" error, you must initialize the Spec Kit feature (which `/speckit.specify` does, creating the numbered feature directory and branch after approval) before running a delivery phase.

You can now run:
1. `/speckit.architecture-guard.ag-governed-spec` (which runs `/speckit.specify`) to create the new feature (Suggested name: `<suggested-feature-name>`).
2. Then choose a delivery workflow with this Discovery Summary Draft as input:
   - For solo developers: run `/speckit.architecture-guard.ag-governed-delivery` or `/speckit.architecture-guard.ag-governed-spec`.
   - For teams: run `/speckit.architecture-guard.ag-governed-delivery-team` to generate a User Story for business review first.
   - For multi-item backlog decomposition (`.architecture-guard/backlog.yml`), more than one user story per feature, and queued backlog delivery (`ag-governed-backlog`), use the dedicated standalone `architecture-guard` CLI installation instead of the legacy Spec Kit extension channel.
```

The Discovery Summary Draft MUST end with an explicit request for the user's approval of the draft and of the transition to delivery. Do not create a branch, feature directory, or artifact or write code until the user explicitly approves the draft and transition. `Recommended Next Step` MUST name only a governed capability and MUST NOT include production, migration, deployment, restart, or ingestion commands or recommendations; production operations belong to a separate production workflow.

## Guardrails

- **Conversational**: The goal is discussion and alignment, not outputting massive markdown files immediately.
- **Testing strategy explicit**: Determine browser applicability, read and reuse approved persisted strategy, ask strategy and conditional E2E CI/CD questions only when needed, support explicitly approved feature overrides, never silently select a strategy or modify CI/CD configuration, and record the decision in `## Testing Strategy`; discovery writes no strategy artifact.
- **Non-Blocking Governance**: Treat the architecture constitution as authoritative context. Clearly warn on drift, recommend compliant alternatives, and only stop the path when a rule is explicitly blocking or P0.
- **Ponytail Pragmatism**: Advocate for the simplest, lowest-effort solution that satisfies the user's goal without over-engineering.
- **Strictly Read-Only**: Discovery is strictly read-only. Do not create branches, commits, or SDD change artifacts, or modify, delete, install, upgrade, or format source files, dependency manifests, lockfiles, tests, specs, plans, tasks, or configuration; do not run production, migration, deployment, restart, or ingestion commands; do not include production or deployment recommendations in the draft or `Recommended Next Step`. Only inspect files, memory, and governance and discuss options. Discovery MUST stop after the Discovery Summary Draft and request explicit approval of that draft and of the transition; without that recorded approval, do not create a branch, feature directory, or artifact or write code. Implementation requires that explicit transition to governed-spec, governed-plan, or governed-implement.
- **Production Operation Boundary**: NEVER recommend or execute deployment, production migration or restart, production data or runtime external sync, or ingestion retry; production operations belong to a separate production workflow and require pre-deployment authorization evidence (Implementation Review passed, final verification passed against `main`, Gate 3 approved, `approved_revision`, merged PR evidence with `merged_pr_id != empty`, canonical `PR.state == MERGED`, and valid landed revision, verified deployment target identity, and intended deployment commit equals `landed_revision`) and post-deployment verification (`deployed_commit == landed_revision` with verified target identity) before any later production operation; the fast-forward landed-revision exception requires host-verifiable evidence confirming the specific pull request used a non-squash fast-forward merge and head at merge equals `approved_revision` (target-branch containment alone is never sufficient evidence; other strategies forbid head substitution). Approved planning tracker synchronization (Jira/GitHub issue sync) keeps its existing explicit approval gate and is not a production operation. Never include production operations in `Recommended Next Step`.
- **Override Handling**: If the user attempts to skip, override, or prematurely exit the discovery stage, you MUST pause and ask them to choose one of three paths: 1) Create the Discovery Summary Draft based on the discussion so far, 2) Exit discovery immediately (warning them that current discovery context will be lost), or 3) Continue the discovery discussion.

## Graceful Degradation

**Without Flash-Mem MCP**:
- Skip Step 2 (Architecture Context Retrieval from Flash-Mem)
- Fall back to reading the selected configuration first (`openspec/config.yaml` for OpenSpec), then every declared or present governance, architecture, security, and layout Markdown file directly. Do not silently omit an existing file.

**Without Security Review**:
- Still flag security-sensitive ideas for downstream review, but mark Security Review `Unavailable`
- Note missing security review capability in the Discovery Summary Draft; do not claim a pass

**Minimal Viable Workflow** (only Architecture Guard):
- Read the selected adapter's project configuration first (`openspec/config.yaml` for OpenSpec), then every declared or present governance, architecture, security, and layout Markdown file directly. Do not silently omit an existing file.
- Enter interactive discussion
- Generate handoff draft
