# Governance Model

This document explains how Architecture Guard separates governance, architecture, and execution behavior.

## Layered Constitution Model

Architecture Guard separates engineering governance and architecture enforcement into different documents.

| Artifact | Purpose | Location |
| --- | --- | --- |
| `constitution.md` | Engineering philosophy and high-level governance | `.specify/memory/constitution.md` |
| `architecture_constitution.md` | Layer boundaries, module ownership, and architectural rules | `.specify/memory/architecture_constitution.md` |
| `security_constitution.md` | Repository-wide security rules and trust boundaries | `.specify/memory/security_constitution.md` |

Architecture Guard primarily validates against:

```text
.specify/memory/architecture_constitution.md
```

See the Quick Start in the README for the brownfield and greenfield entrypoints.

This separation prevents implementation-level architecture rules from polluting broader engineering governance.

## Non-Blocking Governance

Architecture Guard is intentionally non-blocking by default.

Violations are turned into:

- refactor tasks
- migration tasks
- architecture proposals

Only rules explicitly marked as `P0` in the architecture constitution should block delivery.

## Host Agent Execution

Agent-team execution is a **Conditional, Beta/experimental** capability: role files and configuration are bundled, but activation still requires callable host capabilities, supported permissions, explicit selection or configured activation, and verified workspace isolation. Sequential execution remains the default fallback. Security Review is an **Optional companion** capability and is reported as unavailable when its separate tool is not installed or callable.

The canonical `agent_execution` template defines three modes: sequential (default), read-only subagents, and coordinated implementation. Coordinated implementation activates when explicitly selected for the current run OR when `agent_teams.activation: auto` is configured in `.architecture-guard/config.yml` (provided callable host capabilities exist). Callable host capabilities and session policy govern every delegation across Claude Code, Codex, Antigravity (agy), and OpenCode. Claude Code additionally requires its native `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` setting; Codex, agy, and OpenCode do not require Claude settings. Concurrent writer roles (`[BE]`, `[FE]`, `[TEST]`, `[E2E]`) use tiered workspace isolation: host-native workspace sharing (`agy` `share`) -> per-role Git worktrees under `.git/ag-worktrees/agteam-<role>` in the owning repository (or unmanaged manual fallback worktrees outside `.git` when host sandboxes restrict `.git` writes) -> disjoint in-place execution. Subagent read-only tool restrictions are enforced natively at agent declaration time for OpenCode (`tools: { write: false }`), while Codex (disabling `shell_tool` and execution features) and Antigravity CLI enforce reviewer read-only behavior via prompt contracts and human approval gates. Lead sessions reconcile worktrees and prune them before hygiene checks.

| Work | Delegation threshold when permitted |
| --- | --- |
| Review analysis | 15 changed files or 500 changed lines |
| Memory synthesis | 20 relevant memory results or 15 relevant active decision documents |
| Independent convergence/final review | Prefer a fresh reviewer regardless of size |

Below the thresholds execute inline. Explicit inline/delegate preferences affect thresholds only; they cannot override authorization, host capabilities, required permissions, or read-only constraints. These are skill arguments when the host supports them, not standalone CLI flags. A fresh reviewer never recursively delegates the same complete scope.

Handoffs include the workspace, owning repository, adapter/change, artifact paths, trusted rule sources, constraints, approval scope, and expected evidence; reviews also need changed files, review root, and destination base. The lead assigns files before parallel implementation, serializes overlaps, respects concurrency limits, and merges findings. Unavailable external Security Review remains unavailable.

Context is reused only while current content and trust roots match. Context loss requires reloading; a missing memory store uses repository fallback without repeated identical probes or implicit initialization. Caller approval is reusable only for the identical action, phase, exact targets, and repository. Distinct human gates, expanded scope, memory writes, and external effects still require approval.


## Enforcement Boundary Architecture (`DIAG-01`)

```mermaid
flowchart LR
    CLI[Deterministic CLI Checks
hygiene, validate-setup, validate-backlog, pr.ts] -->|Hard Exit Code| Pass[Verified Deterministically]
    Prompts[Prompt-Orchestrated Contracts
Ponytail Core, 5-pass loops, stop triggers] -->|Agent Adherence| Review[Human Approval Gates]
    Ext[Optional External Tools
Flash-Mem, Security Review, Forge APIs] -->|Unavailable| Degrade[Graceful Degradation / Qualified Status]
```

| Layer | Mechanism | Enforcement Type |
|---|---|---|
| Deterministic CLI | `hygiene`, `validate-setup`, `validate-backlog`, `pr`, `queue` | Deterministic exit codes & JSON schemas |
| Prompt Contracts | Ponytail 7-rung ladder, Safety/Verification/Evidence-First floors, convergence pass caps | Agent instruction-driven + human gates |
| External Tools | Flash-Mem MCP, `sr-*`, Playwright, Git forge APIs | Conditional / optional (`Degraded` when absent) |

## Ponytail Core 7-Rung Decision Ladder & Unified Severity Scale
- **Decision Ladder**: (1) YAGNI -> (2) reuse existing code -> (3) language stdlib -> (4) native framework -> (5) installed dependency -> (6) one-line readable fix -> (7) minimal new code.
- **Unified Severity Scale**: Architecture `P0` blocks progression; advisory `P1`/`P2` become refactor tasks via `ag-refactor-generator`. Security severities (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`) block only when governing policy designates them blocking.
