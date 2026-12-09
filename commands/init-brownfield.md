---
description: Perform brownfield-first project initialization and discovery for existing codebases.
---

# init-brownfield

## Ponytail Core Contract

Before continuing, you **MUST** read and apply `.specify/extensions/architecture-guard/templates/ponytail_core.md` (or `templates/ponytail_core.md` in the extension source checkout) as the authoritative shared contract. Phase instructions may narrow but not weaken its safety or verification floor.

## Capability Composition

Read and apply `.specify/extensions/architecture-guard/templates/capability_composition.md` (or `templates/capability_composition.md` in the extension source checkout) before delegating to another Architecture Guard capability. Resolve and read the installed sibling skill or command file directly; do not treat a capability name, slash-command spelling, or Markdown path as an invocation. On Spec Kit extension installs, resolve a capability `<capability>` to the registered `speckit.architecture-guard.ag-<capability>` command file in the agent's command directory, or to `.specify/extensions/architecture-guard/commands/<capability>.md`.

## Input & Context Loading

Before mapping the current system, read these inputs explicitly with file-reading tools:

1. **Manifest & Configuration**: Read `openspec/config.yaml` first when the OpenSpec adapter is active (otherwise read the selected adapter project configuration), then inspect its `context` block for every referenced governance and constitution Markdown file. Never rely on a hardcoded partial list.
2. **Authoritative Constitutions (read all that exist)**: Read every declared or present governance, constitution, architecture, security, and layout Markdown file. For OpenSpec, explicitly check `openspec/constitution.md`, `openspec/architecture.md`, `openspec/security.md`, and `openspec/layout.md`. For SpecKit, use the adapter-resolved `.specify/memory/constitution.md`, `.specify/memory/architecture_constitution.md`, `.specify/memory/security_constitution.md`, and any adapter-defined layout constitution. Never silently omit an existing file.
3. **Current-State Artifacts**: Read the repository and active planning artifacts required for the brownfield baseline.

Brownfield-first project initialization for existing codebases.

Use this command when the repository already contains application code and you want to understand the current system before proposing structure, governance, or refactor work. After the current state is mapped, move to `/speckit.architecture-guard.ag-init` if you need to define or refine constitutions before continuing into planning or implementation.

## Goal

Create a reliable current-state baseline before any architectural or delivery guidance is drafted.

## What it should do

1. Identify the actual application root and primary entrypoints.
2. Map the existing architecture, **design patterns** (e.g., MVC, Repository, Service Layer, CQRS, DI), framework/language stack, boundaries, and integration points.
3. Note any current conventions, constraints, and risky areas.
4. Capture known gaps between the current codebase and the desired governance model.
5. Identify existing pragmatic patterns (Ponytail principles: YAGNI, standard library preference, minimal abstractions) to preserve in the constitution.
6. Produce a **Brownfield Recommendation Outline** instead of assuming a greenfield setup, including concrete suggestions and best-practice recommendations grounded in the review for `/speckit.architecture-guard.ag-init`—with **no unresolved Open Questions**.
7. Count and estimate the size of active `specs/**/spec.md` files, excluding generated or explicitly archived artifacts.
8. Offer Budgeted Architecture Context Retrieval when repeated historical-spec loading is likely to be material.

## Good outputs

- Current-state summary (application root, entrypoints, framework/language stack)
- System boundaries, **identified design patterns**, and dependency map
- Existing conventions and exceptions
- Migration or refactor candidates
- **In-Conversation Findings Log**: Structured table (`Domain`, `Severity`, `Evidence / Location`, `Unknowns`, `Recommended Init Follow-Up`) covering architecture boundaries, security entrypoints/trust boundaries, DRY risks, and repository hygiene—logged directly in the response without writing any file
- **Brownfield Recommendation Outline** (init seed): Concrete best-practice suggestions and recommended governance stance (`follow-current` vs. `refactor-to-best-practice`) grounded in the review, with **zero unresolved Open Questions**

## Guardrails

- **Strictly Read-Only & Analyst-Only**: Modify no file, create no file, stage nothing, commit nothing, and write no configuration, constitution, fallback index, or `flash-mem` entry.
- **No Writer Subagents**: Execute only read-only analyst inspection; never dispatch writer roles or invoke write tools.
- **Log In-Conversation Only**: Report all findings and the `Brownfield Recommendation Outline` in the conversation response only; hand off to `/speckit.architecture-guard.ag-init` for any file or constitution creation.
- **No Open Questions (Zero OQ)**: Do not leave unanswered questions for the user; provide concrete observations and recommended best practices ready for `/speckit.architecture-guard.ag-init`.

## Guidance

- Prefer observation over assumption.
- Treat existing code as the source of truth.
- Keep the first pass lightweight and non-destructive.
- Establish a read-only baseline of current boundary drift, security-sensitive areas and trust boundaries, duplicated business rules or orchestration (DRY risk), and repository hygiene issues such as misplaced, generated, or temporary artifacts.
- Ask for confirmation before suggesting broad refactors.
- Recommend targeted mode for small spec sets. For larger histories, explain that budgeted mode queries Flash-Mem first, loads `specs/system_context.md` only as an offline fallback, and never replaces active feature artifacts.
- If the user wants budgeted mode, record the recommendation in the brownfield output and hand it to `/speckit.architecture-guard.ag-init`. Do not create configuration or generate `system_context.md` during this non-destructive mapping pass.
- Do not promise token savings before representative measurement and do not write operational settings into constitution files.

## When to use

- The repo already has production or prototype code.
- You need to onboard an existing project into Spec Kit governance.
- You want brownfield discovery before any greenfield-style scaffolding.
