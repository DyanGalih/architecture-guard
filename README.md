# 🛡️ Architecture Guard

<p align="center">
  <img src="landing/ag_logo.png" alt="Architecture Guard Logo" width="200" />
</p>

> Keep AI-generated code aligned with your architecture, specs, and delivery workflow.

[![Version](https://img.shields.io/badge/version-3.23.0-22c55e)](extension.yml)
[![OpenSpec](https://img.shields.io/badge/OpenSpec-compatible-8b5cf6)](https://github.com/Fission-AI/OpenSpec)
[![Spec Kit](https://img.shields.io/badge/Spec%20Kit-compatible-2563eb)](https://spec-kit.dev)
[![Non-blocking](https://img.shields.io/badge/style-non--blocking-10b981)](https://spec-kit.dev)
[![Orchestration](https://img.shields.io/badge/role-governance--orchestrator-blue)](https://spec-kit.dev)

**Architecture Guard** turns AI coding agents into coordinated engineering teams through spec-driven workflows, architectural governance, independent reviews, bounded automated feedback loops, and configurable human oversight.

AI agents (like Claude Code, Gemini, and OpenCode) are incredibly fast but often create architectural drift, duplicate business logic, and ignore established patterns. Architecture Guard addresses this by wrapping agent actions in structured, prompt-orchestrated workflows paired with deterministic CLI checks. Its contracts instruct agents to check historical memory, validate plans against architecture rules, and apply pragmatic engineering constraints before writing code (actual runtime adherence depends on the host agent, except where enforced by deterministic CLI runners such as `hygiene` and `validate-setup`).

It orchestrates the full delivery path—from discovery and specification through planning, implementation, and verification—while adapting to the project's existing SDD tool. It works with **OpenSpec**, **Spec Kit**, or a generic Markdown workflow without replacing them.

Capability status is explicit: **Current** means bundled and documented (note: automated tests verify the 35-target harness registry, adapter token materialization, and representative OpenCode installation, while `0/35` harnesses currently have live end-to-end AG workflow runtime verification and benchmark templates such as [context-budget-benchmark.md](docs/context-budget-benchmark.md) and [layer-critique-measurement.md](docs/layer-critique-measurement.md) currently have `0` recorded measurements); **Conditional** means dependent on host capabilities or project configuration; **Optional companion** means supplied by a separate tool; **Beta/experimental** means runtime support still needs host-specific evidence; **Planned** means not part of the current release; and **Unsupported** means Architecture Guard does not promise the behavior.

---

## 🌟 Core Features: Built for AI Engineering

Architecture Guard doesn't just manage files; it actively constraints AI behavior using proven engineering practices:

* **OpenSpec & Spec Kit Governance:** Detects the active SDD tool and applies the matching artifact paths, commands, and gap fills.
* **Jira Story Scope:** Discovery proposes related stories for you to accept, and specifications record the accepted set for later scope checks. Jira access is read-only during discovery and review. [Story scope guide →](docs/workflows.md#story-scope-check-jira)
* **Governance Suggestions:** Discovery can propose rule or workflow changes with supporting evidence; applying them requires a separately approved edit. [Discovery workflow →](docs/workflows.md#governed-discovery-workflow)
* **Ponytail Core:** Applies one shared decision ladder across discovery, planning, tasks, implementation, and review. Includes root-cause caller tracing, a safety floor, and runnable checks for non-trivial logic. *(Inspired by the [Ponytail Pragmatism Skill](https://github.com/DietrichGebert/ponytail))*
* **DRY Cleanup Guidance:** Prevents agents from blindly copying code. It helps find duplicated business logic, validation, DTO mapping, and orchestration, turning them into small refactor tasks instead of silent drift.
* **Scope-Aware Routing:** Discovery sizes the work and recommends one flow (`ag-workflow`) for small changes or a saved backlog run (`ag-governed-delivery-team` then `ag-governed-backlog`) for large ones. Starting new work while a backlog run is unfinished asks whether to add it to the queue or run it directly, and `ag-review-implementation` sorts findings into fix now and defer to the backlog. [Discovery workflow →](docs/workflows.md#governed-discovery-workflow)
* **Correctness Review:** `ag-review-implementation` also hunts logic defects in the changed code and its callers, on every host. Each finding gives a concrete failure scenario, the smallest fix, and the test that proves it, and only findings that survive a verification pass are reported. It is read-only, never runs the reviewed code, and never blocks by itself. Set `review.correctness.depth` in `.architecture-guard/config.yml` to `off`, `quick` (default), `standard`, or `deep`.
* **Strategy-Aware Testing Gates:** The shared `testing_strategy` contract keeps automated logic, focused automated E2E, structured semi-automated MCP testing, and exploratory work as independent mechanisms. Required MCP-unavailable work is reported `Unmet`/`BLOCKED`, evidence is bound to revisions and marked stale conservatively, semi-automated/exploratory work stays outside CI by default, and release/deployment consumes approved evidence without running MCP.
* **Design Guard:** The shared `ui_governance` contract has optional enhanced guidance for rendered UI work. A validated advisory `design` map may set `profile` and `enhanced`; `architecture-guard init` configures it interactively or with `--design-enhanced`, `--no-design-enhanced`, and `--design-profile <profile>`. Standard remains the default, existing valid settings and unrelated configuration are preserved, and non-UI work remains **Not applicable**. [Design Guard setup →](docs/reference-manual.md#validate-your-setup)
* **Flash-Mem Context Injection (Optional companion):** When [Flash-Mem](https://github.com/DyanGalih/flash-mem) is available, queries it first to inject historical architectural decisions before the AI generates any new plans or specs; repository fallback remains available.
* **Repository Hygiene Guard:** Deterministically scans for built-in hygiene issues (such as stray `*-copy.ts` drafts and debug artifacts) before they hit your main branch; rules without an automated detector (such as orphaned-code review) are reported as `manual` (`degraded`) for human/agent verification. [Learn more →](docs/repository-hygiene.md)
* **Housekeeping:** Inventories completed SDD work, repositories, worktrees, queues, and optional GitHub state before offering separate, explicitly approved cleanup actions. [Housekeeping guide →](docs/housekeeping.md)
* **Sonar-Inspired Static Heuristic Bundle:** Ships 37 architecture-relevant heuristic rules across Java, JavaScript, TypeScript, Python, and PHP (derived from [SonarSource](https://rules.sonarsource.com)) evaluated by prompt-driven implementation reviews—not a SonarLint/SonarQube runtime engine. [Sonar rules guide →](sonar-rules/README.md)
* **Multi-Host Agent Teams (Conditional; Beta/experimental execution):** Coordinates specialist subagents (`analyst_reviewer`, `code_reviewer`, `implementor_be`, `implementor_fe`, `implementor_test`, `implementor_e2e`) across Claude Code, OpenAI Codex, Google Antigravity (`agy`), and OpenCode when callable host capabilities, permissions, activation, and workspace isolation are available. [Team roles guide →](docs/standalone-usage.md#team-roles)

---

## 🚀 Installation & Setup

Architecture Guard is published on npm as a standalone SDD orchestration tool and installer for agent-native workflows. Install it globally before use:

```bash
npm install -g architecture-guard
architecture-guard
```

To update a globally installed CLI explicitly, run `architecture-guard update` (or `architecture-guard self-update`).

The installer launches a setup wizard that asks you to select:
1. **AI agent(s)** — OpenCode, Claude Code, Gemini CLI, etc.
2. **SDD tool** — Spec Kit, OpenSpec, a generic Markdown workflow, or any other SDD tool through a [custom adapter](ADAPTERS.md#custom-adapters).
   The **code host** (GitHub, GitLab, Bitbucket, Azure DevOps, or plain git) is auto-detected from the `origin` remote for pull-request work; override it with `--forge`. See [FORGES.md](FORGES.md).
3.  **Governed workflows** — Pick the orchestration and governance workflows you need.
4. **Design Guard** — Standard (backward-compatible default) or Enhanced with an advisory design profile. Configure it interactively, non-interactively with `--design-enhanced`, `--no-design-enhanced`, and `--design-profile <profile>`, or by editing `.architecture-guard/config.yml`.
5. **Critique level** — `standard` (recommended) or `high`, where each phase also critiques the work it receives. Set it with `--critique <level>`; a single run can use `--critique high` without changing it. No level removes a safety rule or an approval gate.

It installs the necessary command files directly into the agent command or skill directory. The installer uses `@inquirer/prompts`; lean prompts require a callable `architecture-guard` CLI for resource resolution and CLI-backed hygiene, while `--vendor` copies static engine resources locally and avoids bundled-resource lookup for those assets. See the [Reference Manual](docs/reference-manual.md#validate-your-setup) and [Standalone Usage Guide](docs/standalone-usage.md#design-guard-configuration) for Design Guard modes, profiles, precedence, and upgrade behavior.

---

## 🧭 The Governed Workflows

Instead of letting AI agents run wild, Architecture Guard provides structured entry points that guide them from idea to implementation safely:

| Workflow Command | When To Use | What It Does |
| :--- | :--- | :--- |
| **`ag-governed-discover`**<br>*(or `/speckit.architecture-guard.ag-governed-discover`)* | Idea-stage | Shapes a rough request into a spec-ready direction *before* formal specification, including browser-applicability and explicit A/B/C/D testing-strategy selection with the conditional E2E CI/CD question, reuse of approved strategy, and feature overrides recorded in `## Testing Strategy`. |
| **`ag-governed-delivery`**<br>*(or `/speckit.architecture-guard.ag-governed-delivery`)* | Delivery stage | Resumes governed delivery from an active specification through plan and task generation, with optional memory context, security and architecture gates, task reconciliation, analysis, and an automatic artifact review loop that repairs findings until a review pass is clean. |
| **`ag-governed-delivery-team`**<br>*(or `/speckit.architecture-guard.ag-governed-delivery-team`)* | Team delivery | Creates stakeholder-approved User Stories (single-story `user-stories/<feature>.md` or decomposed parent + per-item child stories `user-stories/<feature>/<story-id>.md`) and optional `.architecture-guard/backlog.yml` breakdowns, with optional one-way sync to Jira (Epic + Stories) or GitHub Issues before planning and task generation. |
| **`ag-governed-archive`**<br>*(or `/speckit.architecture-guard.ag-governed-archive`)* | Finalization | Archives a completed feature after verification, with explicit approval for changelog, memory, Git, and cleanup actions. |
| **`ag-governed-implement`**<br>*(or `/speckit.architecture-guard.ag-governed-implement`)* | Implementation | Executes the generated tasks while strictly following the plan and architecture rules. |
| **`ag-governed-backlog`** | Several stories, bugs, and tasks at once | Reads a prioritized backlog from Jira, Beads, or a local `backlog.yml`, groups related items, and delivers code-writing groups as separate changes and pull requests; research groups run discovery only. You approve the queue, specifications, implementation scope, and publishing; blocked groups are parked. [Backlog queue →](docs/workflows.md#backlog-queue) |
| **`ag-e2e-testing`** | Testing a feature end to end | Decides from the spec whether the feature needs end-to-end tests. If it does, it designs scenarios from the acceptance criteria and writes them with Playwright: browser tests for UI journeys, API-only tests for API scope. If the spec isn't end-to-end, it skips them and names the lower-level tests to write instead. |
| **`ag-governed-test`** | Scenario-first testing and visual proof | Runs one semi-automatic test SDD lane: derives positive/normal and named negative scenarios from discovery or the spec, confirms each case type (feature, bug fix, performance improvement, enhancement), writes and approves adapter-resolved `test-plan` and `test-tasks` artifacts, then authors Playwright tests and a narrated Playwright demo scene with detailed step descriptions and drawn cursor mouse/click feedback from those cases, runs and verifies against a safe local/test target, performs an internal read-only test review, and records through the demo helper only after local `e2e.evidence` opt-in. Cases can also run by AI interaction in a browser, with human help for a step such as sign-in, or while the customer watches, when the host supports it; each result names its method, performer, and evidence. Testing lane writes only test code and artifacts and reports product defects separately. Discovery routes testing-only tasks with acceptance criteria or a draft directly here when code is already implemented; development workflows continue here after implementation. Reuses `ag-e2e-testing`; CI stays recording-free. |
| **`ag-test-guide`** | Checking what automated tests can't | Writes a manual checklist, `test-guide.md` beside the change's tasks, only for acceptance criteria that automated tests can't cover: Go to / Do / Expect steps with Pass/Fail, a before / expected / after evidence table, and a results summary to paste into a ticket. Every step cites its criterion or evidence task; it never runs the steps. Also accepts an explicit case artifact path and checklist destination without an active change, and writes nothing when both case and evidence sets are empty. |
| **`ag-test-catalog`** | Listing and re-running managed tests | Lists Architecture Guard-managed functional and E2E tests from case artifacts and configured `e2e.path`, labels each `scripted`, `AI-interactive`, `human-assisted`, or `human-executed`, and configures validated named non-production `test_targets` in `.architecture-guard/config.yml` when missing (never under `--yes`; credentials stay in environment variables at run time and are never stored). Selected reruns delegate to existing Playwright commands, `ag-governed-test`, and `ag-test-guide` with approval, production-refusal, readiness/revision, honest-fallback, and case-ID reuse rules preserved. Deterministic E2E stays in blocking deployment CI; manual/QA and AI-interactive stay out by default. |
| **`ag-functional-audit`** | Functional testing of any scope | The customer's entry point for testing existing functionality, from one reported defect to the whole application, in plain language and without a specification or change: recommends scope and depth in one confirmation, discovers functionality into `.architecture-guard/functional/inventory.md`, confirms risk-based cases in `.architecture-guard/functional/cases.md`, reuses `ag-governed-test` and `ag-test-guide` for Playwright tests and manual guides, reports separate coverage dimensions in `.architecture-guard/functional/coverage.md` and a consolidated report under `.architecture-guard/functional/reports/<YYYY-MM-DD>.md`, opens the report with a customer summary, classifies failures and hands off confirmed application defects, and keeps Security Review optional and non-blocking. |
| **`ag-audit`** | Checking a whole codebase against its rules | Audits every tracked file (or a path you give), read-only, against the constitution, or best-practice fallbacks when there is none, never against specs. Reviews module batches with `ag-review-implementation` (architecture, correctness, and performance including N+1), triages each finding into a proposed backlog item with evidence-first criteria, and writes `.architecture-guard/audits/<date>.md` only after you approve. Secrets are cited by location, never copied. |
| **`ag-review-pr`** | Reviewing someone else's pull request | Fetches the pull request from your code host (GitHub, GitLab, Bitbucket, Azure DevOps, or plain git), reviews it against your architecture, security, and hygiene rules, runs Security Review (`sr-branch`) when that separate tool is installed, and drafts a comment-only review that is posted only when you choose. When no finding is blocking, you can instead approve it with comments asking the author to address the findings before merging. |
| **`ag-pr-feedback`** | Feedback on your own pull request | Triages unresolved review threads and failing checks, applies the fixes you approve, drafts replies, and lets you choose to reply only or reply and resolve. |
| **`ag-pr-queue`** | All your pull-request work in one command | Scans the repository's open pull requests, or takes a list, then runs `ag-pr-feedback` on your unapproved ones and `ag-review-pr` on your team's. It prepares every draft and triage first, then you decide them together at batched gates. Nothing is posted, pushed, or approved without your explicit choice. |
| **`ag-release`** | Releasing a version | Resolves one canonical version manifest, classifies the next semantic version from committed changes, synchronizes current-version documentation mirrors without rewriting historical release notes, and prepares an approved local release commit and annotated tag. Remote tag push and host release creation require a separate explicit Gate 2 approval through the forge adapter. |

*(Note: Granular commands like `ag-governed-spec`, `ag-governed-plan`, and `ag-governed-tasks` are still available if you want manual control. See the [Workflow Guide](docs/workflows.md).)*

### Suggested Feature Delivery Flow

```text
/ag-governed-discover (optional, to brainstorm an idea)
  → /ag-governed-spec (creates and clarifies the specification)
  → /ag-governed-delivery (generates or reconciles the plan and tasks)
  → /ag-governed-implement (writes the code)
  → /ag-verify base=main (checks for unapproved drift and runs the same change checks as the pull-request review)
```

### Suggested Pull Request Flow

```text
/ag-review-pr <number or URL>   (reviewing a teammate's pull request)
/ag-pr-feedback                 (working through feedback on your own pull request)
/ag-pr-queue                    (all of it in one command: feedback on your open pull requests, reviews for your team's)
```

Both skills reach your code host through a [forge adapter](FORGES.md): a registered MCP server for the host, then its CLI (`gh`, `glab`, `az`), then plain git. Nothing is posted, pushed, or resolved without your approval.

---

## 📚 Technical Documentation Map

We split the Architecture Guard manual into focused technical resources:

```
architecture-guard/
├── README.md                  ← Readable, high-level project summary
└── docs/
    ├── beginner-guide.md       ← Plain-language explanation and first workflow
    ├── architecture-overview.md ← Problem statement, value, and behavior
    ├── governance-model.md      ← Constitution layers and delegation model
    ├── workflows.md             ← Governed discovery, specification, planning, task, implementation, and pull-request flows
    ├── reference-manual.md      ← Setup, commands, install, and validation details
    ├── presets.md               ← Supported framework presets (Angular, React, Vue, Next.js, Laravel, NestJS, etc.)
    ├── dry-cleanup.md           ← Brownfield DRY cleanup flow and duplication signals
    ├── repository-hygiene.md    ← Repository Hygiene rules and configuration
    ├── housekeeping.md           ← Safe inventory and approval-gated cleanup
    ├── research-agenda.md       ← Research motivation, 7 investigation areas, and evaluation principles
    └── release-notes.md         ← Change history and workflow updates
```

### Direct Links
- [Standalone Usage Guide](docs/standalone-usage.md)
- [Workflow Guide](docs/workflows.md)
- [Adapter Reference](ADAPTERS.md)
- [Forge Reference (code hosts and pull-request skills)](FORGES.md)
- [Spec Kit Integration Guide](SPECKIT-INTEGRATION.md)
- [OpenSpec Integration Guide](OPENSPEC-INTEGRATION.md)
- [Beginner Guide](docs/beginner-guide.md)
- [Architecture Overview](docs/architecture-overview.md)
- [Governance Model](docs/governance-model.md)
- [Workflows](docs/workflows.md)
- [Reference Manual](docs/reference-manual.md)
- [Framework Presets](docs/presets.md)
- [DRY Cleanup Guide](docs/dry-cleanup.md)
- [Repository Hygiene](docs/repository-hygiene.md)
- [Housekeeping](docs/housekeeping.md)
- [Research & Evaluation Agenda](docs/research-agenda.md)
- [SonarLint Rules Bundle](sonar-rules/README.md)
- [Release Notes](docs/release-notes.md)

---

## ⚙️ Design Philosophy

- **Non-blocking by default**: violations become refactor tasks unless a rule is explicitly marked blocking.
- **Reviewable in Git**: the rules live in markdown files, not hidden state.
- **Architecture first**: orchestration keeps boundaries, ownership, and drift visible across the delivery lifecycle.
- **Ponytail Core**: one shared ladder prevents both over-building and unsafe under-building across every delivery phase.

## 🔄 Spec Kit Compatibility

The standalone orchestrator is the primary experience, and all new features ship there. The legacy Spec Kit extension (`extension.yml` installation) remains available for existing Spec Kit users with limited support: it receives safety and breakage fixes only, not new features. New Spec Kit projects should use the standalone installer with `--framework spec-kit`.

If your project is already centered on Spec Kit, you can continue installing Architecture Guard as a native Spec Kit extension. See the [Spec Kit Integration Guide](SPECKIT-INTEGRATION.md).

### Multi-host Agent Teams (Conditional; Claude, Codex, Antigravity, OpenCode)

Install skills and optional native team roles with `architecture-guard init . --yes --agent <host> --<host>-agents` (supports `claude` with `--claude-agent-teams`, `codex` with `--codex-agents`, `antigravity` with `--agy-agents`, and `opencode` with `--opencode-agents`). Interactive CLI setup asks a unified multi-select across all selected team-role hosts, interviews for custom rosters/models, and configures auto-activation (`agent_teams.activation: auto | ask | manual`) and workspace isolation (`agent_teams.isolation: auto | worktree | shared`) in `.architecture-guard/config.yml`. These profiles do not activate a team by themselves: the selected host must expose the required callable capabilities and restrictions. Refresh roles anytime with `architecture-guard sync-team-roles --agent <host>`. Profiles and role files remain separate per host (`.codex/agents/*.toml`, `.agents/agents/*.md`, `.opencode/agents/*.md`, `.claude/agents/*.md`).

Selecting Codex team setup also sets `[agents] enabled = true` and removes deprecated `[features] multi_agent` in `$CODEX_HOME/config.toml` (default `~/.codex/config.toml`). This user-level change affects all projects; unrelated settings, comments, and `multi_agent_v2` are preserved. Skills-only init and `sync-team-roles` do not change global activation. Restart the Codex background server with `/daemon` after migration. See [Codex setup details](docs/standalone-usage.md#codex-roles).

Sequential execution is the default when unconfigured. Coordinated implementation activates automatically when configured with `agent_teams.activation: auto` or when explicitly selected for the run, dispatching parallel read-only review passes (`Analyst Reviewer` || Plan/Task `Security Review`, and `Code Reviewer` || Implementation `Security Review` || `E2E`) and concurrent writer implementors (`[BE]`, `[FE]`, `[TEST]`, `[E2E]`). Concurrent writers run with tiered workspace isolation: host-native workspace sharing (`agy` `share`) or per-role Git worktrees (`.git/ag-worktrees/agteam-<role>`) in the owning repository for shared-tree hosts (`codex`, `opencode`). Lead sessions reconcile worktrees, halt on conflicts, and prune temporary worktrees before hygiene checks. Parent permissions apply; Codex and OpenCode role files cannot override sandbox, approval, or MCP settings. Unsupported required restrictions prevent role activation.

Shared contracts govern delegation, complete handoffs, current-context reuse, and exact-scope approval reuse. Distinct human gates and external effects retain approval. See [setup and permission details](docs/standalone-usage.md#team-roles) and [execution policy](docs/governance-model.md#host-agent-execution). Fixture tests do not prove runtime host enforcement; unavailable host/security checks are reported explicitly.

Resource overrides and generic/OpenSpec archive paths must not contain symbolic links below the workspace root; the CLI rejects them to prevent paths escaping the workspace. These checks assume the workspace is not concurrently modified by an untrusted process while the CLI runs.

---

## 🙏 Credits, Inspirations & Ecosystem References

Architecture Guard is built alongside and inspired by open-source tools, methodologies, and specifications across the AI-assisted engineering ecosystem:

### Spec-Driven Development (SDD) Frameworks
- **[Spec Kit](https://github.com/github/spec-kit)** ([spec-kit.dev](https://spec-kit.dev)) — Constitutional Spec-Driven Development toolkit that inspired Architecture Guard's layered constitution model and legacy extension format.
- **[OpenSpec](https://github.com/Fission-AI/OpenSpec)** — Spec-driven change lifecycle (`propose → specs → design → tasks → apply → archive`) supported as a first-class built-in SDD adapter.

### Engineering Methodology & Pragmatism
- **[Ponytail Pragmatism Skill](https://github.com/DietrichGebert/ponytail)** by Dietrich Gebert — Direct inspiration for the **Ponytail Core** contract (`templates/ponytail_core.md`), enforcing an ordered YAGNI decision ladder, root-cause caller tracing, a non-negotiable safety floor, and runnable verification.

### UI/UX Design & Visual Engineering
- **[MotionSites Web Builder](https://github.com/Motionsites-AI/claude-skill)** by MotionSites AI — An external creative design reference considered during the development of enhanced Design Guard, particularly for reference-driven design, motion design, visual quality assessment, and screenshot-based review. Architecture Guard implements its own design governance workflow independently, including its selectively loaded native Design Craft guidance (`templates/design-craft/`); MotionSites is not a required dependency. Upstream skill instructions and code are MIT-licensed, while Web Builder example prompts and media remain © MotionSites; no upstream examples, prompts, scripts, or media are bundled or imported here.

### Companion Governance, Memory & Testing Ecosystem
- **[Flash-Mem](https://github.com/DyanGalih/flash-mem)** — SQLite-backed Model Context Protocol (MCP) server for durable project memory, typed knowledge objects, and token-budgeted context retrieval.
- **[Security Review](https://github.com/DyanGalih/security-review)** — Companion whitebox security governance skill suite (`sr-init`, `sr-plan`, `sr-tasks`, `sr-branch`, `sr-audit`, `sr-verify`) for OWASP/CWE verification across plans, tasks, branches, and pull requests.
- **[Spec-Kit E2E Stream](https://github.com/DyanGalih/spec-kit-e2e-stream)** & **[Playwright](https://playwright.dev)** ([`microsoft/playwright`](https://github.com/microsoft/playwright)) — End-to-end UI and API verification patterns powering `ag-e2e-testing`.

### Code Quality & Static Analysis Rule Catalogs
- **[SonarSource Rules Catalog](https://rules.sonarsource.com)** — Upstream rule metadata, severities, and complexity/coupling semantics from **[sonar-java](https://github.com/SonarSource/sonar-java)**, **[SonarJS](https://github.com/SonarSource/SonarJS)**, **[sonar-python](https://github.com/SonarSource/sonar-python)**, and **[sonar-php](https://github.com/SonarSource/sonar-php)** powering the 37 architecture-focused rules in [`sonar-rules/sonarlint-rules.json`](sonar-rules/README.md).

### Backlog, Issue Tracking & Code Host Protocols
- **[Beads (`bd`)](https://github.com/steveyegge/beads)** by Steve Yegge — Distributed, git-backed issue tracker for AI coding agents integrated as a native queue source in `ag-governed-backlog`.
- **[Model Context Protocol (MCP)](https://modelcontextprotocol.io)** & **[GitHub MCP Server](https://github.com/github/github-mcp-server)** — Standardized tool protocol used for Jira story-scope checks, User Story tracker sync, and code-host forge operations.

### Multi-Host Agent & Subagent Runtimes
- **[Claude Code & Agent Teams](https://docs.anthropic.com/en/docs/agents-and-tools/claude-code/overview)** — Native `agteam-*` subagent definitions and experimental team orchestration.
- **[OpenAI Codex CLI](https://github.com/openai/codex)** ([Subagent Configuration](https://learn.chatgpt.com/docs/agent-configuration/subagents)) — Scoped `.codex/agents/agteam-*.toml` role profiles and feature reductions.
- **[Google Antigravity (`agy`)](https://idx.dev)** — Native `.agents/agents/agteam-*.md` subagent invocation and `share` workspace isolation.
- **[OpenCode](https://github.com/sst/opencode)** ([opencode.ai](https://opencode.ai)) — Native `.opencode/agents/agteam-*.md` subagents with declarative read-only tool envelopes.

## Source traceability

Specifications retain their originating GitHub issues, Jira tickets, or local documents with qualified identifiers and an approved requirements baseline. Artifact review checks those originals; verification traces their criteria through requirements and tasks to code/test evidence. Later ticket edits are reported as drift and require scope reconciliation. Unreadable sources permit local checks but prevent a claim of complete source alignment. This works independently of outbound sync; Jira related-ticket discovery remains separately configured. See the [source alignment workflow](docs/workflows.md#source-alignment) and [provenance fields](docs/reference-manual.md#source-provenance).
