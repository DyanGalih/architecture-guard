---
description: Orchestrate governed specification with memory, framework-native specification, Security Review, architecture validation, and an auto-fix loop.
---

# Governed Specification Command

## Ponytail Core Contract

Before continuing, you **MUST** read and apply `.specify/extensions/architecture-guard/templates/ponytail_core.md` (or `templates/ponytail_core.md` in the extension source checkout) as the authoritative shared contract. Phase instructions may narrow but not weaken its safety or verification floor.

## Capability Composition

Read and apply `.specify/extensions/architecture-guard/templates/capability_composition.md` (or `templates/capability_composition.md` in the extension source checkout) before delegating to another Architecture Guard capability. Resolve and read the installed sibling skill or command file directly; do not treat a capability name, slash-command spelling, or Markdown path as an invocation. On Spec Kit extension installs, resolve a capability `<capability>` to the registered `speckit.architecture-guard.ag-<capability>` command file in the agent's command directory, or to `.specify/extensions/architecture-guard/commands/<capability>.md`.

## Budgeted Context Contract

Read and apply `.specify/extensions/architecture-guard/templates/budgeted_context.md` (or `templates/budgeted_context.md` in the extension source checkout). Applicable constitutions and the newly generated active `spec.md` are authoritative. Flash-Mem and `system_context.md` may supplement but never replace them.

You are orchestrating the `ag-governed-spec` workflow for `architecture-guard`.

This command coordinates multiple extensions to ensure the initial specification respects architectural, historical, and security constraints, and provides a clear, validated foundation before planning begins.

## Goal

Provide a single command that ensures:
1. Historical lessons are applied from Flash-Mem when available.
2. A feature specification is generated (`/speckit.specify`).
3. The specification is clarified to resolve ambiguities (`/speckit.clarify`).
4. Security boundaries and architectural drift are checked.
5. The user is offered an interactive loop to automatically fix any discovered architectural gaps.

## Orchestration Flow

### Write Approval Gate

When the user supplies a Discovery Summary Draft, require recorded explicit approval of that draft before branch creation, feature-directory creation, or specification writes; invoking a workflow or citing an earlier unrelated approval does not satisfy the draft-approval gate.

Before the first mutation, resolve and preview the exact branch and target artifacts for feature creation, specification generation, clarification updates, discovery artifact persistence (`specs/<feature>/discovery.md` when a Discovery Summary Draft was supplied), approved testing-strategy configuration (`.architecture-guard/config.yml` `testing` block) or feature-override persistence when selected, and any `system_context.md` refresh, together with the planned operations. Obtain explicit user approval, then allow routine writes already previewed within this specification phase without per-file prompts. Newly discovered material scope or any new target path requires a new preview and renewed approval.

### Step 1 — Detect Optional Integrations

Check for the availability of:
- `flash-mem` MCP server
- Security Review integration

**Detection Logic**:
1. Detect `flash-mem` as an MCP-backed memory service in the current environment.
2. Inspect the installed list in `.specify/extensions.yml` for `security-review` or its compatibility alias `spec-kit-security-review`.
3. Manifest presence is not availability. Treat the SpecKit integration as available only if at least one phase command needed downstream (`/speckit.security-review.plan`, `/speckit.security-review.tasks`, or `/speckit.security-review.branch`) is registered and callable.
4. If no applicable SpecKit command is registered, detect an independently registered Architecture Guard-compatible Security Review host capability with a corresponding plan, tasks, or branch operation.
5. Record available operations and flag security-sensitive specification content for the applicable downstream review; this workflow need not invoke a phase command because it has no dedicated Security Review execution step.
6. If neither path is callable, record Security Review as `Unavailable` and degrade without claiming a pass.
7. If either optional integration is missing, degrade gracefully by skipping only its respective steps.

### Step 2 — Flash-Mem MCP Context Retrieval (Optional)

When Flash-Mem is available, use it first to gather the most relevant architectural context before generating the specification.

### Step 2.5 — Required Governance Inputs

Require the complete set of applicable constitution inputs as active inputs. Read the selected adapter's project configuration first (`openspec/config.yaml` for OpenSpec), inspect its `context` block for every referenced governance and constitution Markdown file, then explicitly read every declared or present constitution, architecture, security, and layout Markdown file. For OpenSpec, check `openspec/constitution.md`, `openspec/architecture.md`, `openspec/security.md`, and `openspec/layout.md`; for SpecKit, check `.specify/memory/constitution.md`, `.specify/memory/architecture_constitution.md`, `.specify/memory/security_constitution.md`, and any adapter-defined layout constitution. Never silently omit an existing file. If governance or architecture rules are missing, stop and direct the user to `/speckit.architecture-guard.ag-init`. If security rules are missing, report the gap and require explicit confirmation before continuing with baseline security checks and the available Security Review handoff.

### Step 3 — Branch Management

Before generating the specification, you MUST ensure work happens on a feature branch.
1. Check the current git branch.
2. If on `main`, `master`, `dev*` (e.g., `dev`, `develop`, `development`), or `staging`, require approval before any specification write. Do not create a separate `feature/*` branch: `/speckit.specify` creates and switches to the numbered Spec Kit feature branch (`NNN-<short-name>`), so preview that branch and run `/speckit.specify` only after explicit user approval. To continue an existing feature instead, select its existing feature branch after approval.
3. Stop if approval is declined or branch creation, selection, or checkout fails. Never continue on a protected branch.

### Step 4 — Orchestrate Spec Kit Specification

You must orchestrate the `/speckit.specify` workflow directly.

Before `/speckit.specify` writes or reconciles `spec.md`, apply the discovery persistence comparison and replacement-approval decision in Step 4.5. If replacement is declined, leave the existing discovery and specification unchanged and do not run the specification write.

1. **Seed from Discovery (if available)**: If a Discovery Summary Draft from `/speckit.architecture-guard.ag-governed-discover` is available, use it as the seed input for specification generation instead of starting from scratch. Carry forward its architecture alignment, rejected options, assumptions, and open questions with their recommendations; add a recommendation to any question that lacks one.
2. **Execute Specify**: Run `/speckit.specify` to generate and save `specs/<feature>/spec.md`.
3. **Apply Ponytail Pragmatism**: Instruct the agent to prevent over-specified, "future-proofed" requirements. Keep the specification minimal and focused purely on the immediate needs (YAGNI).
4. The specification process must incorporate the Project Constitution documents and memory synthesis. Use Flash-Mem first when available.

### Step 4.5 — Persist the Approved Discovery Summary Draft

When a Discovery Summary Draft was supplied, persist the approved draft to `specs/<feature>/discovery.md` after the Write Approval Gate when `/speckit.specify` creates or reuses the feature directory; include that target in the gate preview. `ag-governed-discover` remains strictly read-only and never writes this artifact.

When `specs/<feature>/discovery.md` already exists, compare it with the newly approved draft: reuse the existing artifact when the content matches; when the content differs, require explicit approval to replace it and mark dependent `spec.md`, `plan.md`, and `tasks.md` stale for re-review. If replacement is declined, leave the existing discovery and dependent specification, plan, and tasks unchanged and do not continue using the unpersisted draft. Never silently overwrite an existing artifact; report an unreadable existing target instead of overwriting it. A new feature directory creates the previewed discovery artifact from the approved draft.

The persisted discovery artifact MUST retain its `## Source Provenance` section, including any qualified Jira or GitHub issue link (`provider`, qualified identifier, `locator` URL, observed revision, and observed time) when an external issue origin exists, or an explicit conversation/local origin with no external source when none exists. When an approved draft is supplied, record or confirm its resolved discovery path in the feature's proposal or specification before continuing; if persistence is skipped or fails, retain that declaration and stop/report the failure rather than continuing as discovery-absent. After successful persistence or reuse, the declaration remains durable for later verification.

When the approved Discovery Summary Draft includes `## Testing Strategy` or an approved feature-level override, include the exact `.architecture-guard/config.yml` `testing` block and any change-level override artifact in the Write Approval Gate preview. Persist the approved project-level testing block and feature override reference only after that approval, preserving unrelated configuration and existing CI/CD unless explicitly approved. Never persist a strategy decision from an unapproved draft, never let Discovery write it, and never independently reinterpret or override the persisted strategy. When the draft has no testing strategy decision, write no testing configuration.

### Step 5 — Orchestrate Spec Kit Clarification

You must orchestrate the `/speckit.clarify` workflow directly.

1. **Execute Clarify**: Run `/speckit.clarify` to resolve ambiguities in the newly generated `spec.md`.
2. Ensure clarification reads the complete constitution set resolved from the selected configuration, including every declared or present governance, architecture, security, and layout Markdown file.
3. **Recommend on Every Question**: Apply the Ponytail Core Open Questions rule to each question clarification asks and each ambiguity it leaves open. If the clarification workflow asks a question without a recommendation, give yours with it.

### Step 6 — Architecture Validation

Run an inline architecture validation against the clarified specification.
Inputs to consider:
- The generated `spec.md`.
- Every declared or present governance, architecture, security, and layout Markdown file resolved from the selected configuration.
- Flash-Mem context (if available).

Detect any `Security-Architecture Conflict` or architectural drift present in the specification's assumptions or boundaries. Explicitly validate one canonical owner for repeated business rules, approvals, validation, DTO mapping, transformations, and orchestration (DRY), plus artifact placement, temporary/generated files, and repository hygiene.

### Step 7 — Proactive Durable Memory Preservation

If the specification process or architecture validation identified new architectural patterns or critical decisions:
1. **Proactive Proposal**: You **MUST automatically launch** the durable-memory capture flow in proposal-only mode.
2. **Approval Required**: Show the proposed entries and obtain explicit user approval before invoking any memory write tool.
3. **Standard**: Do not silently write memory inside or outside the capture flow.

### Step 8 — Generate Governance Summary

Produce a final `Governed Specification Summary` outlining memory context, architectural review status, and any violations found.

If `context.mode` is `budgeted` and `stale_policy` is `regenerate`, run `/speckit.architecture-guard.ag-consolidate-specs` after the specification and clarification changes are complete. If the policy is `targeted`, report that the existing fallback is stale and do not load it until refreshed.

### Step 9 — Interactive Auto-Fix Loop

If any architectural gaps, security boundary issues, or drift are detected in Step 6:
1. **Pause and Ask**: Conclude your response by asking the user:
   > *"I found [number] architectural gaps. Would you like me to automatically revise the specification to address these findings and re-run clarification?"*
2. **Execute if Approved**: If the user answers "yes" (or equivalent) in their next message, you must:
   - Automatically rewrite `specs/<feature>/spec.md` to resolve the detected gaps.
   - Run the clarification process again to ensure no new ambiguities were introduced.
   - Present the clean result.
   - Refresh `system_context.md` through `ag-consolidate-specs` when budgeted mode uses the `regenerate` policy.

## Output Structure

The command MUST return:

```markdown
# Governed Specification Summary

## Memory Context
- **Status**: [Synthesized / Skipped / Missing]
- **Key Constraints**: [Bullet points of architectural context used]

## Architecture & Security Review
- **Security Review Availability**: [Available operations / Unavailable]
- **Violations Detected**: [Drift findings, missing boundaries, or Security-Architecture Conflicts in the spec]
- **Consistency Risks**: [How the specification aligns with the Constitution]

## Recommended Actions
- **Durable Memory Preservation**: (Proactively triggered) Review the proposed memory entries below.
- *(If violations are present)* Ask the user if they want to trigger the auto-fix loop.
- *(If no violations are present)* Suggest continuing to `/speckit.architecture-guard.ag-governed-plan`.
```

## Guardrails

- **SDD-Tool-Agnostic**: Do not assume specific SDD tool conventions unless provided via a preset.
- **Ponytail Pragmatism**: Act as a lazy senior developer. Ensure the spec avoids bloat, complex abstractions, and over-engineering.
- **Specification Phase**: Do NOT generate refactor tasks. Code does not exist yet. Fixes should be applied directly to the specification via the auto-fix loop.
