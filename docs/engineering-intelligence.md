# Engineering Intelligence, Memory & Context Budgeting

Architecture Guard optimizes agent reasoning quality and token usage through budgeted SDD context retrieval, optional durable memory integration, and graceful degradation when external tools are absent.

> **Verification & Scope Disclosures**:
> - Benchmark templates ([context-budget-benchmark.md](context-budget-benchmark.md) and [layer-critique-measurement.md](layer-critique-measurement.md)) currently have **`0` recorded measurements**.
> - External workspace-local MCP tools not bundled or referenced in Architecture Guard source are outside product scope.

## Optional Intelligence & Graceful Degradation (`DIAG-05`)

```mermaid
flowchart LR
    Need[Need Historical / Structural Context] --> FM{Flash-Mem MCP\nCallable?}
    FM -->|Yes| FMRead[get_project_summary + search_memory\nBounded: max 5 summaries, 3 full entries]
    FM -->|No / Missing Store| MD[Local Fallback\nopenspec/config.yaml + constitutions + specs/system_context.md]
    FMRead --> Cache[Run-Local Context Reuse\nInvalidate only on content/trust-root change]
    MD --> Cache
```

## 1. Budgeted & Targeted SDD Context Retrieval (`AG-CAP-CTX-01`)
- Defined by the bundled `budgeted_context_sdd` template (`architecture-guard resolve template budgeted_context_sdd`).
- Always treats active change artifacts (`spec.md`, `design.md`, `tasks.md`) and project constitutions as authoritative.
- Caps Flash-Mem retrieval to **at most 5 summaries** initially and expands **at most 3 full entries** unless an explicit conflict requires deeper inspection.
- Reuses run-local context within a session until underlying files or trust roots change.

## 2. External Memory Integration (`AG-CAP-CTX-04`)
- **Primary**: [Flash-Mem](https://github.com/DyanGalih/flash-mem) MCP server for durable decisions, constraints, and lessons.
- **Fallback**: When Flash-Mem is unavailable or unconfigured, workflows degrade cleanly to reading repository constitutions and local `specs/system_context.md` (updated only on explicit approval via `ag-consolidate-specs`).
- **Write Gate**: Memory mutations during discovery or review are proposed first and written only after explicit user approval.

## 3. Upstream Layer Critique (`AG-CAP-ENG-04`)
- Configured via `critique.level: high` in `.architecture-guard/config.yml`.
- Runs one pass per SDLC layer checking the upstream artifact (`discover`, `spec`, `plan`, `tasks`, `implement`, `review-artifacts`, `review-implementation`, `verify`) and outputs `## Upstream Critique`.
- `over-building` and `unsafe gap` findings pause at the layer's human gate (never auto-approved by autopilot).

## 4. Benchmark Fixture Harness (`AG-CAP-CTX-05`)
- `src/docs/context-budget-benchmark.md` and `src/docs/layer-critique-measurement.md` define evaluation fixtures and rubrics; empirical measurements remain unrecorded (`0` runs).

See [Research & Evaluation Agenda](research-agenda.md), [Architecture Overview](architecture-overview.md), and [Governance Model](governance-model.md).
