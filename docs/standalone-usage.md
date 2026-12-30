# Standalone Usage Guide

Architecture Guard is an SDD-agnostic engineering orchestration and governance command installer. Install it once, then install the agent-native commands you want into a project using Spec Kit, OpenSpec, or a generic workflow.

The installer provides the current governance core. Agent teams and forge operations are conditional on host capabilities and permissions; Flash-Mem is an optional companion integration, while Security Review is a conditional host integration required for security-sensitive governed delivery — an unavailable or degraded required review blocks rather than passing. A generated role profile or installed command never proves that the host can enforce its required restrictions.

## 1. Install

```bash
npm install -g architecture-guard
architecture-guard
```

The installer runs interactively and asks three questions. The installer uses `@inquirer/prompts`. Installed commands are Markdown or skills, but lean installs require a callable `architecture-guard` CLI for resource resolution and CLI-backed hygiene; use `--vendor` to copy static engine resources under `.architecture-guard` and avoid bundled-resource lookup for those assets.

## 2. Choose Your AI Agent

You will see a list of 35+ supported AI agents. Pick one or more:

```
Select AI agent(s) to install commands for:
  1. agy
  2. amp
  ...
  24. opencode
  ...
  35. zed
```

Enter numbers separated by commas (e.g. `24` for OpenCode) or type `all`.
Architecture Guard writes `ag-*` governance commands in each agent's native format:

| Agent | Format | Directory |
| :--- | :--- | :--- |
| OpenCode, Junie, Amp, CodeBuddy, Forge, Cursor, etc. | `.md` | `.opencode/commands/`, `.cursor/skills/`, ... |
| Claude Code, Devin, Rovodev, etc. | `SKILL.md` | `.claude/skills/ag-{cmd}/SKILL.md` |
| Gemini CLI, Tabnine | `.toml` | `.gemini/commands/`, `.tabnine/agent/commands/` |
| Goose | `.yaml` | `.goose/recipes/` |

## 3. Choose Your SDD Tool

```
Select SDD tool or workflow:
  1. spec-kit
  2. openspec
  3. none (generic Markdown workflow)
```

Architecture Guard uses the adapter selected during CLI initialization:

| SDD Tool or Workflow | Detection Marker | Works When |
| :--- | :--- | :--- |
| **SpecKit** | `.specify/` directory exists | Legacy SpecKit projects, `extension.yml` installs |
| **OpenSpec** | `openspec/config.yaml` or `openspec/` exists | OpenSpec projects |
| **Generic** | No known markers, or user declines | Any project |

The selected adapter is persisted in `.architecture-guard/selected-adapter` and loaded at the start of every orchestration command. Filesystem markers are inspected only when no selection exists. If both markers exist during first-time initialization, the user must choose an adapter.

Override the persisted adapter for one installed command with its `--adapter` input (this is not an `architecture-guard init` option), or change the persisted selection by rerunning the CLI installer with a new `--framework`.

## 4. Choose Your Commands

Pick from 29 governance commands:

| Command | When |
| :--- | :--- |
| `init` | Greenfield project setup — creates constitutions |
| `init-brownfield` | Existing codebase — maps current state first |
| `governed-discover` | Idea-stage — shape raw requests into spec-ready direction |
| `governed-spec` | Specification — generate and clarify specs |
| `governed-plan` | Planning — technical plan against architecture rules |
| `governed-tasks` | Task — generate tasks, analyze gaps |
| `governed-delivery` | Delivery — full plan → tasks → analyse pipeline |
| `governed-delivery-team` | Team delivery — approved User Story, plan, and tasks |
| `governed-backlog` | Queue prioritized Jira, Beads, or local backlog items through approved delivery gates |
| `governed-implement` | Implement — apply tasks, then review |
| `review-artifacts` | Review artifacts — boundary drift, DRY violations, and hygiene |
| `review-implementation` | Review implementation — security and architecture findings |
| `review-pr` | Review someone else's pull request through a supported forge adapter or plain Git — drafts the review, posts only when you choose |
| `pr-feedback` | Work through review feedback on your own pull request — triage, fix, reply, and optionally resolve, with approval at each step |
| `pr-queue` | One command for your pull-request work — scans the repository and runs `pr-feedback` on your unapproved pull requests and `review-pr` on your team's, with batched approval gates |
| `verify` | Final validation — tasks vs code evidence |
| `e2e-testing` | Decide whether a feature needs end-to-end tests, then write them with Playwright (UI or API-only), or skip when the spec is not end-to-end |
| `governed-test` | Run the test lane: derive and confirm positive/negative scenarios and case types, write and approve `test-plan` and `test-tasks`, create Playwright tests and a narrated demo scene with detailed descriptions and drawn cursor mouse/click, run/verify against a safe target, review tests read-only, and record locally through the demo helper only on explicit opt-in (directly for testing-only tasks with criteria or a draft when code is already implemented) |
| `test-guide` | Write a manual test checklist with an evidence table for the criteria automated tests can't cover |
| `test-catalog` | List Architecture Guard-managed functional/E2E tests with method labels, configure validated named non-production `test_targets` (credentials stay in environment variables at run time and are never stored), and re-run selected tests through existing governed test capabilities; deterministic E2E stays in blocking deployment CI while manual/QA and AI-interactive stay out by default |
| `audit` | Audit a whole codebase against its rules, read-only, and propose an evidence-ready backlog |
| `apply` | Apply approved refactors into plans/tasks |
| `workflow` | End-to-end review across all workflow phases |
| `violation-detection` | Detect architecture drift invariants |
| `refactor-generator` | Turn violations into structured refactor tasks |
| `consolidate-specs` | Budgeted/offline spec index (optional) |
| `governed-archive` | Archive — verify, then finalize a completed feature |
| `housekeeping` | Inventory completed SDD work, repositories, worktrees, and queues, then propose explicitly approved cleanup |
| `release` | Canonical manifest version bump, synchronized docs and release notes, approved local commit and annotated tag, and explicit Gate 2 host release publication through the forge adapter |

You can select one, several, or `all`. The `review` alias selects `review-artifacts` and `review-implementation`, and the `pr` alias selects the pull-request skills; the installer writes only the commands you pick.

## 5. What Gets Installed

After you select agents, an SDD tool or workflow, and commands, `architecture-guard init` writes:

- **Command files** in your agent's directory (markdown, skill, TOML, or YAML)
- **Adapters** — `.architecture-guard/adapters/`: `resolve.md`, the built-in `spec-kit.md`, `openspec.md`, and `generic.md` (refreshed on every install), plus any custom adapters you add (never overwritten)
- **Runtime resources** — lean installs resolve bundled templates, presets, hygiene rules, and Sonar rules through the CLI; `--vendor` copies them under `.architecture-guard/`
- **AGENTS.md managed Architecture Guard section** — created or updated by init

## 6. Using the Installed Commands

After installation, invoke the agent-native command:

```
ag-review-artifacts
```

Or use the slash command registered by your agent:

```
ag-review-artifacts
```

The agent command detects the persisted SDD adapter, loads its path and command map, resolves engine resources through the `architecture-guard` CLI in lean mode, and runs the governance workflow in your project context. `architecture-guard` does not execute governance workflows itself; its `resolve` and `hygiene` subcommands provide runtime resources and checks requested by installed prompts.

## 7. Non-Interactive / CI Usage

For CI pipelines, `init` runs without prompts through `--yes`:

```bash
architecture-guard init . --yes --agent opencode --framework openspec --commands init,review
```

With `--yes`:
- Existing files: **replaced** by default (idempotent CI runs). Set `--overwrite keep-both` to preserve. Exception: `templates/ui_governance.md`, local overrides under `templates/design-craft/`, and differing local UI template overrides are preserved on vendor upgrades unless `--overwrite replace` is explicit. If a vendored project with `design.enhanced: true` preserves an older `templates/ui_governance.md` that predates Native Design Craft, add the Design Craft pointer manually or rerun with `--overwrite replace` (which also replaces local overrides).
- `AGENTS.md` rules: the managed Architecture Guard section is updated in place; unrelated guidance is preserved.

Flags:

| Flag | Value | Description |
| :--- | :--- | :--- |
| `--yes` | (none) | Skip prompts; provide `--agent` and `--framework` unless the framework is auto-detected. |
| `--agent` | `opencode,claude` | Comma-separated agent keys |
| `--framework` | `spec-kit \| openspec \| none` | Framework to target |
| `--commands` | `all`, `review`, or `init,governed-plan` | Comma-separated canonical names, indices, or aliases |
| `--overwrite` | `replace` (default) / `skip` / `keep-both` | Existing file policy with `--yes` |
| `--codex-agents` | (none) | Install native Codex roles for a selection including `codex`; enable global `agents.enabled` and remove deprecated `features.multi_agent`. |
| `--agy-agents` | (none) | Optional: install native Antigravity (agy) roles for a selection including `antigravity`. |
| `--opencode-agents` | (none) | Optional: install native OpenCode roles for a selection including `opencode`. |
| `--claude-agent-teams` | (none) | Enable Claude Code Agent Teams (Beta / Experimental): sets `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` in `.claude/settings.json` and generates one agent type per role in `.claude/agents/agteam-<role>.md`. |
| `--team-activation` | `auto \| ask \| manual` | Coordinated execution activation mode (default: `auto` when team roles are enabled). |
| `--team-isolation` | `auto \| worktree \| shared` | Workspace isolation for concurrent writer implementors (default: `auto`). |
| `--design-enhanced` | (none) | Enable Enhanced Design Guard for rendered UI work. |
| `--no-design-enhanced` | (none) | Select Standard Design Guard mode while retaining a valid existing profile. |
| `--design-profile <profile>` | `professional-portfolio`, `enterprise-application`, … | Set the advisory Design Guard profile; alone it does not activate Enhanced mode. |

Positional target:

```bash
architecture-guard init /path/to/project --yes --agent claude --framework openspec --commands init
```

The target argument specifies which directory to install into (default: current directory).

## Design Guard Configuration

Design Guard has two modes: **Standard** (existing UI governance, the backward-compatible default) and **Enhanced** (advisory design profiles, visual evidence, design acceptance criteria, and enhanced UI verification for rendered UI work only; non-UI tasks remain unaffected). Interactive `architecture-guard init` asks for this before performing installation writes and explains both modes; existing valid configuration shows a Keep/Change choice, and invalid existing configuration is reported rather than silently replaced.

Non-interactive examples:

```bash
# Standard mode remains the default and preserves existing valid settings
architecture-guard init . --yes --agent codex --framework openspec --commands init

# Enable Enhanced with a supported profile
architecture-guard init . --yes --agent codex --framework openspec --commands init \
  --design-enhanced --design-profile professional-portfolio

# Disable Enhanced while retaining a valid profile preference
architecture-guard init . --yes --agent codex --framework openspec --commands init \
  --no-design-enhanced
```

Precedence is explicit CLI options > explicit interactive selection > existing valid workspace configuration > effective Standard default. `--design-profile` alone updates the profile preference without activating Enhanced; Enhanced without a profile leaves `profile` unset; simultaneous `--design-enhanced` and `--no-design-enhanced` is rejected before writes; repeated same options follow Commander last-value behavior; invalid profile identifiers fail with actionable errors before workspace changes. `--yes` never prompts and preserves existing valid Design Guard settings when no design option is supplied.

Supported profile identifiers (all advisory; existing project conventions remain authoritative): `enterprise-application`, `mobile-first-application`, `marketing-website`, `professional-portfolio`, `immersive-experience`, `ecommerce`, and `custom`; safe custom identifiers matching letters, numbers, `_` or `-` (max 64 characters, no control characters) are also accepted. Manual YAML configuration in `.architecture-guard/config.yml` is supported:

```yaml
design:
  enhanced: true
  profile: professional-portfolio
```

Design Guard configuration is independent from `--ui-template` scaffolding and never overwrites an existing layout constitution. Run `architecture-guard validate-setup .` to see `Design: enhanced|standard (profile: <profile-or-unset>)` and the final init summary prints the effective `Design Guard:` value. When `design.enhanced: true` and significant rendered UI work is in scope, enhanced Design Guard selectively loads native Design Craft guidance (`design-craft/core`, `design-craft/profiles`, and—only when relevant—`design-craft/motion-and-interactions`, `design-craft/references`, and `design-craft/visual-critique`) via `architecture-guard resolve template <name> --target <workspace root>`; Standard mode, non-UI work, and minor UI tweaks load zero Design Craft resources. MotionSites AI is acknowledged in README credits as an external creative design reference only, not a dependency or bundled integration; optional external design references remain read-only under the Reference Manual policy.

## 8. SDD Adapter Resolution in Practice

When an orchestration command runs, it:

1. Reads `.architecture-guard/adapters/resolve.md` and loads the persisted adapter selection
2. Loads `.architecture-guard/adapters/{name}.md` — the built-in or custom adapter for that SDD tool (see [ADAPTERS.md](../ADAPTERS.md#custom-adapters) for writing your own)
3. Resolves every `{adapter_path:key}` and `{adapter_command:key}` from the adapter
4. Executes the command body using adapter-resolved paths and commands

The same orchestration command `governed-spec` creates:

- SpecKit project: `specs/<feature>/spec.md` via `/speckit.specify`
- OpenSpec project: `openspec/changes/{change}/specs/{capability}/spec.md` via `openspec new change` + inline spec writes

You choose the SDD tool once; Architecture Guard adapts the rest.

### Workspaces with separate application repositories

The specifications and governance can live in one repository (the workspace, which holds `.architecture-guard/`) while the code lives in another, nested inside it (for example a gitignored `src/` with its own `origin`). `architecture-guard init` detects such standalone repositories and records them in `.architecture-guard/config.yml`:

```yaml
repositories:
  - name: app
    path: src
    roles: [code]
```

Edit the roles (`code`, `specs`) as needed, or set `repositories: []` to opt out. The forge is detected from the first code repository. With repositories configured:

- `architecture-guard detect-changed-files --json` lists the workspace's changes and every repository's, as workspace-relative paths (`src/app/...`); `--repo <name>` limits it to one repository. Run inside a configured repository, it still uses the workspace's settings.
- `architecture-guard hygiene --target .` scans the workspace and every configured repository.
- `architecture-guard validate-setup` checks each repository.
- The skills run git, branch checks, tests, commits, pushes and code-host actions in the repository that owns the files, and propose one commit per repository (`templates/repository_context.md`).

A project whose specifications and code share one repository needs none of this.

## 9. Cross-Tool Upgrade

SpecKit user switching to OpenSpec:

1. Rerun `architecture-guard init` in the project — choose `openspec`
2. Architecture Guard writes the OpenSpec adapter and command files
3. The OpenSpec adapter reads SpecKit constitutions and proposes OpenSpec config.yaml equivalents during `init`
4. Original `commands/*.md` remain untouched; original SpecKit format path stays workable in parallel

## 10. Next Steps

- Full adapter contract reference: [ADAPTERS.md](../ADAPTERS.md)
- OpenSpec integration guide: [OPENSPEC-INTEGRATION.md](../OPENSPEC-INTEGRATION.md)
- Spec Kit integration guide: [SPECKIT-INTEGRATION.md](../SPECKIT-INTEGRATION.md)
- Governance workflows: [workflows.md](workflows.md)
- Beginner guide: [beginner-guide.md](beginner-guide.md)


## Team Roles

Architecture Guard supports parallel agent team roles across Claude Code, OpenAI Codex, Google Antigravity (`agy`), and OpenCode.

## OpenCode Roles

```bash
architecture-guard init . --yes --agent opencode --framework openspec --opencode-agents
architecture-guard sync-team-roles --agent opencode
```

Customize `.architecture-guard/opencode-agents.yml` from `architecture-guard resolve template opencode_agents_template`. Roles generate `.opencode/agents/agteam-<role>.md` with YAML frontmatter specifying `mode: subagent` and tools allow/deny configuration (`tools: { write: boolean, edit: boolean, bash: boolean }`). Reviewer roles (`analyst_reviewer`, `code_reviewer`) are strictly generated with `write: false`, `edit: false`, and `bash: false` to enforce read-only execution.

## Antigravity (agy) Roles

```bash
architecture-guard init . --yes --agent antigravity --framework openspec --agy-agents
architecture-guard sync-team-roles --agent antigravity
```

Customize `.architecture-guard/agy-agents.yml` from `architecture-guard resolve template agy_agents_template`. Roles generate `.agents/agents/agteam-<role>.md` with YAML frontmatter. Agy role configuration includes `read_only: true|false`. Reviewer roles require host-enforced write restrictions; if write restrictions cannot be enforced by the host, the role is not activated and execution falls back sequentially.

## Codex Roles

```bash
architecture-guard init . --yes --agent codex --framework openspec --codex-agents
architecture-guard sync-team-roles --agent codex
```

Customize `.architecture-guard/codex-agents.yml` from `architecture-guard resolve template codex_agents_template`. Roles generate `.codex/agents/agteam-<role>.toml`; a missing profile uses the bundled or local template. Keep only roles needed by the project. The legacy no-option `sync-team-roles` still targets Claude; `--agent claude` is explicit. Mixed installations use separate profiles and outputs. Reinstalling skills is a separate normal installer operation.

Selecting Codex team setup in interactive init, or passing `--codex-agents`, also enables native subagent tools in the user configuration: `$CODEX_HOME/config.toml`, otherwise `~/.codex/config.toml`. A nonempty `CODEX_HOME` must already name a directory. The installer sets `[agents] enabled = true`, including replacing an explicit `false`, and removes deprecated `[features] multi_agent`. This affects all projects using that Codex home. Interactive role confirmation shows the exact global target; the noninteractive flag selects this action explicitly. Skills-only init, declining the role plan, and `sync-team-roles` leave global configuration unchanged.

Other settings, comments, and `features.multi_agent_v2` remain intact. The installer validates TOML before and after editing, preserves existing file permissions, creates new config files with mode `0600`, and atomically replaces the file after checking for concurrent edits. Symlink paths, malformed input, and layouts it cannot safely edit (such as inline tables for these settings) fail without replacing the config. Normalize the affected settings into `[agents]` and `[features]` tables and retry. Errors never print configuration source excerpts. Restart the Codex background server with `/daemon` to reload the migrated configuration; project, profile, session, or managed settings can still override user-level activation.

Codex profiles use `version: 1`, `topology: codex-subagents`, and a `roles` mapping. Each role has `description`, `system_prompt`, an optional unique uppercase `task_tag`, optional `model` (`inherit` omits the native model override), and explicit `features` reductions. Supported feature names are `shell_tool`, `apps`, `plugins`, `memories`, and `request_permissions_tool`; each configured value must be `false`. Unknown fields and required controls are rejected rather than ignored. Do not copy Claude `allowed_tools` lists into this profile.

The full profile and output namespace are validated before mutation. Invalid profiles, normalized name collisions, path/symlink escapes, and user-owned output conflicts fail without changing role files. Only marked generated files are replaced/removed; `skip`/`keep-both` preserve existing outputs. I/O failures list actual changes. Unrelated settings are untouched.

Native roles inherit parent sandbox, approval, and MCP configuration; role prompts do not enforce permissions. Feature reductions do not prove a complete filesystem read-only boundary. Before activation verify supported role dispatch and required restrictions. If a restriction cannot be verified, do not activate that role and report an authorized sequential fallback. Coordinated implementation mode activates automatically when configured with `agent_teams.activation: auto` in `.architecture-guard/config.yml` or when explicitly selected for the run. Live host discovery/enforcement must be checked separately from fixture tests; unavailable runtime verification is a release-readiness limitation. See [official Codex subagent configuration](https://learn.chatgpt.com/docs/agent-configuration/subagents).
