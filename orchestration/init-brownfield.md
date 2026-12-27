---
description: Perform brownfield-first project initialization and discovery for existing codebases.
---

# init-brownfield

## SDD Adapter Resolution

Before executing this command, read `.architecture-guard/adapters/resolve.md` and resolve the adapter with its chain (explicit `--adapter` override, `.architecture-guard/selected-adapter`, `.architecture-guard/config.yml`, then filesystem markers), then load `.architecture-guard/adapters/{tool}.md` for path maps, command maps, and gap fills. Stop with `Unavailable` and the exact path if the adapter file is missing. Do not use the Architecture Guard resource resolver for adapter selection: adapter files are not a `resolve` resource category. Resolve every adapter path and command token before continuing; all paths and commands below use the loaded adapter.

## Standalone Resource Resolution

Architecture Guard engine resources are standalone package resources. Never search an SDD-tool directory, an extension directory, or a source checkout for them. An adapter path under `.architecture-guard` is an editable local override location, not proof that the resource was copied.

- Directly inspect the matching `.architecture-guard/<category>/` directory first for workspace overrides.
- If the named local resource exists, read it. Otherwise run `architecture-guard resolve <category> <name>` and use the returned content.
- For a resource collection, run `architecture-guard resolve <category> --list`, then resolve every returned name individually in deterministic order so local overrides replace bundled files without hiding bundled defaults.
- If the CLI is unavailable and a mandatory resource is not vendored locally, stop and report the missing runtime dependency. For optional resources, report `Unavailable` and continue only when this command explicitly permits degradation.

## Ponytail Core Contract

Before continuing, you **MUST** resolve and apply the `ponytail_core` template with `architecture-guard resolve template ponytail_core` as the authoritative shared contract. Phase instructions may narrow but not weaken its safety or verification floor.

## Run Context Reuse

Resolve and apply `budgeted_context_sdd` with `architecture-guard resolve template budgeted_context_sdd`. Its run-local reuse and invalidation rules apply to all context loading below.

## Host Agent Execution

Resolve and apply `agent_execution` with `architecture-guard resolve template agent_execution`. It owns mode activation, delegation decisions, complete handoffs, role restrictions, and ownership. Preserve phase-specific gates below. All retrieval instructions below accept current sufficient run-local context under `budgeted_context_sdd`: reuse it instead of repeating calls. An exposed memory tool is not usable when this run has recorded an absent store; reuse that unavailable outcome until tools or environment change.

## Capability Composition

Resolve and apply the `capability_composition` template with `architecture-guard resolve template capability_composition` before delegating to another Architecture Guard capability. Resolve and read the installed sibling skill or command file directly; do not treat a capability name or Markdown path as an invocation.

## Input & Context Loading

Before mapping the current system, read these inputs explicitly with file-reading tools:

1. **Manifest & Configuration**: Read the selected adapter's project configuration (`{adapter_path:project-config}`) first, then inspect it for references to further governance and constitution Markdown files (for example a `context` block). Never rely on a hardcoded partial list.
2. **Authoritative Constitutions (read all that exist)**: Read every declared or present governance, constitution, architecture, security, and layout Markdown file. Explicitly check {adapter_path:constitution-set} when present, plus every corresponding path resolved by the adapter path map, including any layout or UI constitution path. Never silently omit an existing file.
3. **Current-State Artifacts**: Read the repository and active planning artifacts required for the brownfield baseline.

Brownfield-first project initialization for existing codebases.

Use this command when the repository already contains application code and you want to understand the current system before proposing structure, governance, or refactor work. After the current state is mapped, move to the adapter-registered init capability if you need to define or refine constitutions before continuing into planning or implementation.

## Goal

Create a reliable current-state baseline before any architectural or delivery guidance is drafted.

## What it should do

1. Identify the actual application root and primary entrypoints.
2. Map the existing architecture, **design patterns** (e.g., MVC, Repository, Service Layer, CQRS, DI), framework/language stack, boundaries, and integration points.
3. Note any current conventions, constraints, and risky areas.
4. Capture known gaps between the current codebase and the desired governance model.
5. Identify existing pragmatic patterns (Ponytail principles: YAGNI, standard library preference, minimal abstractions) to preserve in the constitution.
6. Produce a `Brownfield Recommendation Outline` for bringing the project under governance (not the canonical `{adapter_path:plan}`), including concrete suggestions and best-practice recommendations grounded in the review for `ag-init`—with **no unresolved Open Questions**.
7. Use {adapter_command:list-specs} to count and estimate active `{adapter_path:spec}` artifacts, excluding generated or explicitly archived artifacts.
8. Offer Budgeted Architecture Context Retrieval when repeated historical-spec loading is likely to be material.
9. When a web frontend stack is detected and the selected adapter's constitution set contains no layout constitution, note available UI templates from `architecture-guard resolve ui-template --list` (e.g., `ant`) in the `Brownfield Recommendation Outline` for `ag-init` to scaffold.
10. When a web frontend stack is detected, you may note in the `Brownfield Recommendation Outline` that enhanced Design Guard profiles are configured through standalone `architecture-guard init` or `.architecture-guard/config.yml` and remain independent from UI template scaffolding. Do not write or rewrite Design Guard configuration during this read-only review; any profile recommendation requires explicit user approval through the CLI/manual config path.

## Good outputs

- Current-state summary (application root, entrypoints, framework/language stack)
- System boundaries, **identified design patterns**, and dependency map
- Existing conventions and exceptions
- Migration or refactor candidates
- **In-Conversation Findings Log**: Structured table (`Domain`, `Severity`, `Evidence / Location`, `Unknowns`, `Recommended ag-init Follow-Up`) covering architecture boundaries, security entrypoints/trust boundaries, DRY risks, and repository hygiene—logged directly in the response without writing any file
- **Brownfield Recommendation Outline** (ag-init seed): Concrete best-practice suggestions and recommended governance stance (`follow-current` vs. `refactor-to-best-practice`) grounded in the review, with **zero unresolved Open Questions**

## Guardrails

- **Strictly Read-Only & Analyst-Only**: Modify no file, create no file, stage nothing, commit nothing, and write no `.architecture-guard/` configuration, constitution, fallback index, or `flash-mem` entry.
- **No Writer Subagents**: Under `agent_execution`, execute only in-session read-only analysis or dispatch strictly read-only analyst/researcher roles; never dispatch writer roles or enable write tools even when `agent_teams.activation: auto`.
- **Log In-Conversation Only**: Report all findings and the `Brownfield Recommendation Outline` in the conversation response only; hand off to `ag-init` for any file or constitution creation.
- **No Open Questions (Zero OQ)**: Do not leave unanswered questions for the user; provide concrete observations and recommended best practices ready for `ag-init`.

## Guidance

- Before recommendations, run a read-only baseline gate covering architecture boundaries and dependency direction, security-sensitive entrypoints and trust boundaries, duplicated business rules/validation/mapping/orchestration (DRY), and repository hygiene. Report evidence, severity, and unknowns; do not mutate artifacts or code.
- Prefer observation over assumption.
- Treat existing code as the source of truth.
- Keep the first pass lightweight and non-destructive.
- Ask for confirmation before suggesting broad refactors.
- Recommend targeted mode for small spec sets. For larger histories, explain that budgeted mode queries Flash-Mem first, uses `{adapter_path:fallback-spec-index}` only when supported, and never replaces active artifacts.
- If the user wants budgeted mode, record the recommendation in the brownfield output and hand it to the adapter-registered init capability. Do not create configuration or generate the fallback spec index (adapter mapping: {adapter_path:fallback-spec-index}) during this non-destructive mapping pass.
- Do not promise token savings before representative measurement and do not write operational settings into constitution files.
- Label the result `Brownfield Recommendation Outline`. The canonical technical plan is created later by the adapter-registered governed-plan capability after active constitutions and a specification exist.

## When to use

- The repo already has production or prototype code.
- You need to onboard an existing project into SDD governance.
- You want brownfield discovery before any greenfield-style scaffolding.
