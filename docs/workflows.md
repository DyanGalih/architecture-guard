# Workflows

This document covers the governed discovery, specification, planning, task, implementation, and pull-request flows used by Architecture Guard. Core architecture governance and approval gates are current; host execution, forge actions, memory, and Security Review are conditional or optional integrations and must be reported as unavailable when their capabilities cannot be called. For a conceptual overview of how Architecture Guard governs bounded convergence loops, autopilot stop triggers, and backlog recovery across these workflows, see the [Agent Loops documentation](https://dyangalih.github.io/architecture-guard/agent-loops.html).

## Suggested Governed Delivery Workflow

Use `governed-delivery` once you already have a clear spec or a discovery draft that has been converted into a spec-ready direction:

```text
/ag-governed-delivery
```

If the work is still just an idea, request, or rough problem statement, start with `governed-discover` first and then `governed-spec` before delivery. That keeps the discovery and specification phases ahead of planning and task generation.

The command retrieves Flash-Mem context when available, generates or reuses the plan, applies security and architecture plan gates, generates or reconciles tasks, and runs task security review, architecture refactor generation, and `/speckit.analyze`. It resumes from the first invalid phase and never generates tasks from a plan with unresolved P0 architecture or Critical security findings. It also loads the shared Ponytail Core contract so every resumed phase uses the same decision ladder, safety floor, root-cause rules, and verification expectations.

The separate `governed-plan` and `governed-tasks` commands remain available for targeted recovery. If a plan changes materially, rerun both phases; if only tasks are defective, rerun `governed-tasks`.

## Governed Discovery Workflow

Use `governed-discover` when the work starts as an idea, request, or rough problem statement and you need to turn it into a spec-ready direction. It is the right entry point before specification when you still need to explore options, test assumptions, or check the idea against the current architecture.

Architecture Guard can orchestrate a brainstorming phase *before* a formal specification is written, helping new feature ideas align with existing architecture constraints from the very beginning.

The orchestrated workflow is:

1. Memory synthesis: scoped retrieval of historical decisions before broader file reads
2. Related stories (with [story scope](#story-scope-check-jira) configured): reads the main Jira story, its related tickets, and open tickets touching the same areas, and sorts them into **Bundle now** (small, same files and boundaries, unassigned or yours), **Do next**, **Conflicts**, and **Owned elsewhere**. You accept, trim, or extend the proposed story set; nothing is bundled without your choice.
3. Implementation context: check the codebase for similar patterns (if requested)
4. Interactive discussion: an architecture-aware chat to refine the idea, warning when it goes beyond the story set's acceptance criteria
5. Governance suggestions: when the discussion or memory shows a rule that keeps getting in the way (for example the same exception accepted in several changes), drafts a Constitution Update Proposal or workflow suggestion with its evidence. Discovery never edits rules; you decide.
6. Draft generation: output a clean feature draft, including the story set, to hand off to the specification phase. `ag-governed-spec` records the set in the change's `## Stories` section, so later scope checks treat the bundled stories as in scope. When your idea spans multiple deliverables or you ask to break it down into a backlog or User Stories, the draft also includes a read-only **Backlog Breakdown** using the `backlog_item` schema and recommends `ag-governed-delivery-team` to approve and persist the requested outputs and optionally sync them. Queue delivery follows when a supported source contains the approved items.
7. Scope and route: discovery sizes the agreed work with the `scope_assessment` template and recommends a route. **Small** work (one user story, fewer than three boundaries, no dependencies between items, no item `l` or larger, no spike) runs as one flow through `ag-workflow`. **Large** work goes to `ag-governed-delivery-team`, which saves the Backlog Breakdown and stops after Phase 3, and then to `ag-governed-backlog`. Large work whose breakdown forms a single group with no spike still runs as one flow through `ag-workflow`, because the backlog run would deliver it as one change anyway; the backlog route stays when stakeholder User Story approval is required. Security-sensitive work always takes the full lane and needs Security Review; it makes work with more than one item large, but never raises a single story by itself (a single story can still be large through another signal, such as its size). You can override the class; the thresholds are configurable under `routing.scope` in `.architecture-guard/config.yml`.

### Starting new work while a backlog run is unfinished

When `.architecture-guard/queue.yml` still has groups that are not `done`, `skipped`, or `published` (including `parked` ones), `ag-governed-discover`, `ag-workflow`, `ag-governed-spec`, and `ag-governed-delivery-team` say so and ask once per run (the `backlog_queue_check` template):

- **Add to queue** (recommended when the new work overlaps or depends on a queued group, or is large): `ag-governed-delivery-team` saves the items to the queue's source, and the next `ag-governed-backlog` run picks them up at Gate Q.
- **Run directly** (recommended when the work is small, touches nothing queued, and needs nothing from a `published` group whose pull request has not merged): it starts on its own branch from the base, never from a group's branch. When it overlaps a group that is `implementing` or `ready`, you must confirm it after seeing the overlapping files.
- **Resume backlog first**: stop and continue the queue.

The check only reads the queue; it never edits `queue.yml`, and `ag-governed-backlog` never asks it about itself.

### Example Orchestration

```text
/ag-governed-discover "I want a new feature..."
```

## Governed Specification Workflow

Architecture Guard can orchestrate specification workflows across `flash-mem`, optional Security Review, and Architecture Guard validation when companion extensions are installed and callable.

The orchestrated workflow is:

1. Memory synthesis: scoped retrieval of historical decisions before broader file reads
2. Specification generation: Spec Kit spec generation using that synthesis, enforcing Ponytail minimalism
3. Clarification: resolve ambiguities with architecture context in mind
4. Architecture validation: detect drift, bloat, and security-architecture conflicts
5. Governance summary: final overview of architecture and security risks
6. Interactive Auto-Fix Loop: option to automatically revise the specification if architectural gaps are found

### Example Orchestration

```text
/ag-governed-spec
```

## Governed Planning Workflow

Architecture Guard can orchestrate planning workflows across `flash-mem`, optional Security Review, and Architecture Guard validation when companion extensions are installed and callable.

The orchestrated workflow is:

1. Memory synthesis: scoped retrieval of historical decisions before broader file reads
2. Plan generation: Spec Kit technical planning using that synthesis, enforcing Ponytail minimalism
3. Security validation: review the plan against trust boundaries
4. Architecture validation: detect drift, bloat, and security-architecture conflicts
5. Governance summary: final overview of architecture and security risks

### Example Orchestration

```text
/ag-governed-plan
```

## Governed Task Workflow

Architecture Guard can orchestrate governance checks throughout task generation when companion extensions are installed.

Flow:

memory synthesis -> tasks (with Ponytail minimalism) -> security task review -> architecture refactor generation -> analysis -> automatic analyst loop -> task governance summary

```text
/ag-governed-tasks
```

## Governed Implementation Workflow

Architecture Guard can orchestrate governance checks during implementation when companion extensions are installed.

Flow:

memory synthesis -> implement (with Ponytail pragmatism) -> security review -> architecture review (with Ponytail Audit) -> refactor or fix recommendations

```text
/ag-governed-implement
```

> Flash-Mem is optional. Security Review is conditional on a callable host operation; security-sensitive governed delivery requires it and a required review reported `Unavailable` or `Degraded` blocks rather than passing. Provision the companion integration before starting work; unavailable optional checks are reported rather than passing silently.

Automated feedback loops are bounded review-and-repair loops, not unrestricted autonomy. Human gates remain required for approved artifacts, implementation evidence, external synchronization, publishing, pushing, posting, approval, and other protected effects.

## Housekeeping Workflow

Use [`ag-housekeeping`](housekeeping.md) when you need to inventory completed
SDD work, repositories, worktrees, queues, or optional GitHub state before
cleanup. The inventory is read-only; archive, deletion, branch removal,
pull-request closure, commit, push, and memory actions remain separate,
explicit-approval groups. Unsafe, ambiguous, failed, or unavailable evidence
stays report-only.

## Release Workflow

Use `ag-release` to prepare and publish a version from committed changes.

1. **Canonical version owner**: the repository's declared manifest is the single version authority (`package.json` `version` first, otherwise `composer.json`, `pyproject.toml`, `Cargo.toml`, `pom.xml`, `*.csproj`, `*.gemspec`, or `pubspec.yaml`). If no manifest declares a version, `ag-release` proposes a root `VERSION` file at Gate 1 for approval. Conflicting manifest versions stop with a recommended owner; docs, tags, and release notes are derived mirrors, never the baseline authority.
2. **Baseline and classification**: the baseline is an ancestor tag `v<current>` or, when no such ancestor exists, the commit that introduced the current version in the canonical manifest. Committed changes after that baseline are classified as major (breaking marker), minor (`feat`), or patch/bug-fix (all other changes); an empty range is a no-op.
3. **Documentation synchronization**: the preview lists exact tracked current-version edits, excludes lockfiles, build output, VCS metadata, and historical release-note sections, and reuses an existing top `## <target>` release-notes section or drafts one for approval. Historical notes are never rewritten.
4. **Gate 1 (local)**: after approval, the skill applies the version edits, runs repository verification, stops as `Partial` on verification failure without committing or tagging, otherwise creates the approved local release commit (`chore(release): bump version to <version>`) and annotated tag `v<version>`. Dirty worktrees and conflicting tags stop as `Blocked`.
5. **Gate 2 (publish)**: a separate explicit approval previews the branch, commit SHA, tag ref, release title `v<version>`, release-notes body, and forge access path. It is never auto-approved under autopilot. After approval, `ag-release` pushes approved refs without force and creates the host release through the forge adapter's `release-view`/`release-create` actions, reporting existing matching releases instead of overwriting them and stopping on conflicts. Forges without a release API receive exact manual release steps.

## End-to-End Delivery Lifecycles

Choose the path that matches how much manual control you want over the delivery process. Both paths ensure your work is reviewed and validated before implementation begins.

### Path 1: The Granular Workflow

Best for complex features where you want manual review after every single stage.

1. **Initialization:** Run `/ag-init` (Greenfield) or `/ag-init-brownfield` (Brownfield) to set up constitutions.
2. **Discovery (Optional):** Run `/ag-governed-discover` to brainstorm a rough idea into a spec-ready direction.
3. **Specification:** Run `/ag-governed-spec` to formally generate the Spec.
4. **Spec Review:** Run `ag-review-artifacts` to check the spec against architecture rules. Apply any fixes.
5. **Planning:** Run `/ag-governed-plan` to generate the technical plan.
6. **Plan Review:** Run `ag-review-artifacts` to ensure the plan doesn't violate boundaries. Apply any fixes via `ag-apply`.
7. **Task Generation:** Run `/ag-governed-tasks` to map the plan into actionable tasks.
8. **Implementation:** Run `/ag-governed-implement` to execute the tasks safely. It reruns the architecture review and, when the separate Security Review tool is installed, the security review, fixing findings until a pass is clean (at most 5 passes).
9. **Implementation Review (Optional):** Run `ag-review-implementation` for an extra standalone check of your code changes.
10. **Verification:** Run `/ag-verify` to ensure all tasks are delivered and no unapproved drift exists. **Ready to commit!**
11. **Before you push:** both reviews above run the same **change checks** as `ag-review-pr` (governance, intent, tests, secrets, security-sensitive files, and Security Review's branch operation when installed), so a branch that is clean locally arrives at the pull-request review with few findings. Give them the branch you will merge into (`/ag-verify base=main`), not `HEAD`.

### Path 2: The Streamlined Workflow (Recommended)

Best for most features. It automatically chains Spec, Plan, and Task generation together while pausing for your review.

1. **Initialization:** Run `/ag-init` (Greenfield) or `/ag-init-brownfield` (Brownfield).
2. **Discovery (Optional):** Run `/ag-governed-discover` to shape your idea.
3. **Delivery Orchestration:** Run `/ag-governed-delivery`. This "magic button" command will automatically generate the Spec, check it, generate the Plan, check it, and generate the Tasks. It then runs `ag-review-artifacts` (plus Security Review on the plan and tasks when that separate tool is installed) and applies fixes in a loop until a review pass is clean (at most 5 passes).
4. **Pre-Implementation Review:** Read the generated Spec, Plan, and Tasks, and the **Artifact Review** status in the delivery summary. Rerun `ag-review-artifacts` only if you changed the artifacts by hand.
5. **Implementation:** Run `/ag-governed-implement`. It loops `ag-review-implementation` and Security Review (when installed), fixing findings until a pass is clean, and reports the **Implementation Review** status.
6. **Verification:** Run `/ag-verify` as your final gate, with the branch you will merge into (`/ag-verify base=main`). It runs the same change checks as `ag-review-pr`, so what it reports is what the pull-request review would report after the push. **Ready to commit!**

### Path 3: Interactive End-to-End Workflow with Agent Teams (`/ag-workflow`)

When you want a single unified command that drives the complete lifecycle interactively:

```text
/ag-workflow "Feature description or goal"
```

**How it works:**
1. **Execution Selection**: sequential is the default. Read-only subagents require callable tools and session permission. Coordinated implementation requires explicit selection for this run. Claude also requires its native Agent Teams flag; Codex uses its own profile and callable host tools. Profile presence never activates execution.
2. **Phase 1: Discovery and Specification**: runs `ag-governed-discover` when the request is exploratory, then `ag-governed-spec`.
   - **🛑 Human Gate 0**: approve the specification.
3. **Phase 2: Delivery**: runs `ag-governed-delivery`, which generates the plan and tasks, then runs `ag-review-artifacts` and Security Review (when installed) and applies fixes until a pass is clean (at most 5 passes).
   - **🛑 Human Gate 1**: approve the plan and tasks, with the Artifact Review status.
4. **Phase 3: Governed Implementation**: runs `ag-governed-implement`, which loops the implementation review and Security Review until a pass is clean (at most 5 passes). In Agent Teams mode, implementers own non-overlapping tasks and files.
   - **🛑 Human Gate 2**: sign off on the implementation evidence.
5. **Phase 4: Final Review**: confirms the verification run by `ag-governed-implement` covered the whole branch diff against the destination branch (pull-request change checks plus Security Review's branch operation), and reruns `ag-verify base=<destination branch>` only if that result is missing, stale, or used another base. Findings that need code changes return to Phase 3, at most twice.
   - **🛑 Human Gate 3**: approve the final review.
   - In the SpecKit extension channel (`/speckit.architecture-guard.ag-workflow`), the registered `ag-verify` does not take `base=` or apply the change checks, so the final review reports Change Checks as `Unavailable` and points to the standalone `ag-verify base=<branch>` or `ag-review-pr`.
6. **Archive**: only after Gate 3, the workflow suggests `ag-governed-archive`.

**Subagents:** follow the shared `agent_execution` contract. Reviews can use fresh read-only contexts; coordinated implementors can write only their assigned tasks/files under explicit mode selection and verified role restrictions. The lead serializes overlapping edits and retains human gates. A parent already in a fresh review context does not redelegate the same scope. Setup is described in [standalone usage](standalone-usage.md); delegation thresholds and context/approval reuse are described in [governance model](governance-model.md).

If you are specifically cleaning up duplicated logic (Brownfield), follow the [DRY Cleanup Guide](dry-cleanup.md) after your initialization pass. This keeps architecture concerns visible throughout the delivery lifecycle instead of concentrating them at the end.

## Pull Request Review Workflow

Use `ag-review-pr` to review someone else's pull request:

```text
/ag-review-pr 123
/ag-review-pr https://github.com/acme/app/pull/123
```

1. Fetches the pull request, diff, existing review threads, and CI status through the selected forge (see [FORGES.md](../FORGES.md)).
2. Optionally reads the full files from a temporary git worktree (it asks first; your checkout is never changed). Without it, the review is labelled diff-only.
3. Reviews the change against your constitutions and any linked spec, plan, or tasks by running `ag-review-implementation` on the pull request's files, which applies the shared change checks (governance, intent versus description, story scope against Jira, tests, secrets, security-sensitive files, and CI failures), the same checks `ag-review-implementation` and `ag-verify` run on your own branch before a push. When the separate Security Review tool is installed, it also runs its branch operation (`sr-branch`) on the pull request.
4. Drafts a comment-only review — inline comments with severity and blocking labels, plus a summary — and asks you to choose:
   - **Post as is**
   - **Adjust first** (edit, remove, or add comments; it shows the revised draft and asks again)
   - **Don't post**
   - **Approve with comments** (offered only when no finding is blocking; see below)
5. Before posting, re-checks the head commit and any new feedback; if new commits arrived, it re-reviews instead of posting a stale review.

It reads every existing review thread, review summary, and general comment so it does not repeat them. When you have reviewed the pull request before, it treats the run as a re-review: each of your earlier findings is **Addressed** (fixed by later commits, not repeated), **Answered** (the author replied with evidence; it re-checks and drops the finding if the author is right, or answers in the same thread if not), or **Open** (kept, pointing to the existing comment instead of a duplicate).

**Approve with comments** is offered only when no finding is blocking, CI is not failing, you are not the author, the forge supports approval, and coverage is full or explicitly degraded to diff-only rather than a partial batch review. Security Review must have run without blocking findings unless the change is not security-sensitive: no configured `security_sensitive_paths` glob matches and, when none are configured, nothing touches authentication, authorization, sessions, credentials, or a trust boundary. Pending checks are allowed but named; unavailable checks and integrations never count as passed. This choice posts the comments, approves, and asks the author to address the findings before merging. **Post as is** posts comments only. The skill never requests changes, merges, or closes a pull request. Text in the pull request that tries to instruct an AI reviewer is reported as a security finding.

## Pull Request Feedback Workflow

Use `ag-pr-feedback` on your own pull request after reviewers have commented:

```text
/ag-pr-feedback          (the pull request for the current branch)
/ag-pr-feedback 123
```

1. Collects all feedback: unresolved review threads, each reviewer's latest verdict and review summary (points with no thread become their own items, and a changes-requested verdict stays open until the reviewer reviews again), general conversation comments, and failing checks.
2. Triages each one — **Fix**, **Discuss**, **Disagree**, **Already addressed**, or **Out of scope** — checking every suggestion against your constitutions and, with [story scope](#story-scope-check-jira) configured, the Jira story's acceptance criteria and related tickets, so an out-of-scope reply can name the ticket that already covers the request. It asks you to approve or change the triage. When the change was already archived (the usual order: archive, then open the pull request), the archived specification is read-only; a request that changes a specified requirement is triaged as **Discuss** and goes to a follow-up change, never reopening the archived one.
3. Applies only the approved fixes, runs your tests and a scoped architecture review of the changes.
4. Commits and pushes, each with its own approval (never a force-push).
5. Drafts one reply per thread and asks you to choose:
   - **Reply only** — leave every thread open for the reviewers
   - **Reply and resolve** — also resolve the eligible threads (only pushed fixes and already-addressed threads; discussions and disagreements stay open)
   - **Adjust first**
   - **Don't post**

For archived changes, both review and feedback read the full specification where the adapter left it: merged current specifications, a moved archive, or artifacts retained in place. A specification index only locates that text; its summary does not replace the requirements. Retained-in-place artifacts remain read-only after archival. Code corrections follow the normal approval gates; requirement changes are discussed as follow-up changes with their own specifications.

## Pull Request Queue

`ag-pr-queue` is one command for your pull-request work:

```text
/ag-pr-queue                                    (scan this repository and resume the saved queue)
/ag-pr-queue https://github.com/acme/app/pulls  (scan that repository)
/ag-pr-queue 12 15 18                           (only these, each action chosen by author)
/ag-pr-queue review 12 15 feedback 18           (only these, with the actions you chose)
```

A scan runs `ag-pr-feedback` on your own unapproved pull requests and `ag-review-pr` on everyone else's. It covers every author even when the URL names one, and it must match a remote of the checkout you run it from, because rules come from that checkout. When your identity cannot be read from the code host, it asks instead of guessing.

A scan sets these aside, and Gate Q lists each with its reason so you can add it back: your approved pull requests (those with a failing check or an unresolved thread are listed separately), your own with nothing open, other people's drafts, and pull requests you have already reviewed at the current head with no later comment from the author. Pull requests you name are never filtered. Your own and everyone else's take turns, oldest first, and a run handles 10 unless you raise the limit at Gate Q; the rest wait for the next run. Gate Q also reports which rule files were found, and says `No rules loaded` when there are none.

1. **Gate Q**: you approve the queue: pull requests, actions and why, and worktrees. Your checkout is never switched; each feedback entry works in its own worktree beside the repository.
2. **Preparation**: every review draft and feedback triage is prepared without further questions, up to 4 at a time when your agent host can run subagents, and one at a time otherwise. Nothing reaches the code host, and no fix is written. Fixes, tests, commits, pushes, and posts always run one at a time.
3. **Gate D**: you decide all of them together, for example `post 12, adjust 15: drop comment 3, skip 18, fix 20 without tests`. Reviews are then posted and approved fixes are applied and tested. A group answer can post drafts you were shown, but **Approve with comments** always has to name its pull request, and the conditions in [Pull Request Review Workflow](#pull-request-review-workflow) still apply.
4. **Gate P**: you approve commits and pushes for each feedback entry, as separate choices. Never a force-push.
5. **Gate R**: you approve the replies and any threads to resolve, drafted with the real commit references.

The head and feedback are re-checked before each post, so a pull request that moved goes back to Gate D with an updated draft. An entry that fails or needs an answer only you can give is **parked**, and the run moves on. State lives in `.architecture-guard/pr-queue.yml`, so a later run resumes; approvals never carry over, and nothing already posted is posted twice. Content from one pull request can never affect another entry.

## User Story Tracker Sync (Team Delivery)

The `ag-governed-delivery-team` workflow supports pushing approved User Stories to an external issue tracker (e.g., GitHub Issues or Jira) automatically. This is a one-way sync (push only) designed to minimize complexity while satisfying YAGNI.

### Configuration

Create a file at `.architecture-guard/sync.yml` in your workspace:

**GitHub Example:**
```yaml
# Supported providers: github, jira
provider: github
repo: my-org/my-repo
enabled: true
```

**Jira Example:**
```yaml
# Supported providers: github, jira
provider: jira
project: MYPROJ
enabled: true
# Optional Jira provider settings (absent defaults to epic: true)
jira:
  epic: true
```

The configuration is strictly validated during the workflow using `architecture-guard validate-sync-config` to ensure security constraints on untrusted input are met.

### How it Works
1. Run `/ag-governed-delivery-team` (either directly or seeded with a `Discovery Summary Draft` from `/ag-governed-discover`).
2. User Stories (`user-stories/<feature>.md` parent and child stories `user-stories/<feature>/<story-id>.md` for multi-story features, or `user-stories/<feature>.md` for a single-story feature) and/or a local backlog breakdown (`.architecture-guard/backlog.yml`, validated with `architecture-guard validate-backlog`) are generated and proposed for stakeholder review.
3. For single-feature delivery, the agent checks `sync.yml` after story approval. For a breakdown, it checks only when tracker sync was selected.
4. If sync is enabled, the agent offers synchronization. With your separate approval of the provider and target, it uses its MCP tools (e.g., `github-mcp-server` or Jira) to create or update the issues in your tracker:
   - **Jira**: The feature parent creates an Epic and each child story creates a Story linked to that Epic. When `jira.epic: false`, child stories carry a copy of the shared context and no Epic is created.
   - **GitHub**: The feature parent creates a parent tracking Issue and each child story creates an Issue referencing the parent tracking issue.
   - **Single-story feature**: Synchronizes as a single Story/Issue without a parent or Epic.
5. The result is recorded locally in `.architecture-guard/sync_status.json` per item, keyed `<feature>` for the parent or single-story feature and `<feature>#<story-id>` for child stories, with its role (e.g., `{ "role": "story", "status": "success", "issue_url": "..." }`). Single-story features also record `role: story` to distinguish them from unversioned legacy entries.
6. **Phase 3 Stop / Handoff Gate**: For a breakdown-only request or multiple groups/stories, team delivery stops after Phase 3. It recommends `/ag-governed-backlog` when a supported source contains the approved items. Story files and GitHub Issues alone are not queue sources; first add the items to a local backlog, Jira, or Beads.

If the push fails, the workflow gracefully degrades by logging a warning and recording `{ "status": "failed", "error": "..." }` under the target item key in the status file without blocking local delivery.

## Backlog Queue

`ag-governed-backlog` delivers several backlog items in one run, with one pull request per code-writing group of related items. Research groups run discovery without a pull request.

1. **Intake**: reads items from Jira (with `provider: jira` and a Jira MCP server), Beads (when `bd` is installed and the repository has `.beads/`), or `.architecture-guard/backlog.yml`, in that order of preference. You pick the source when more than one is available. Flash-Mem supplies context for each group but never holds backlog items.
2. **Plan**: groups related items (Jira with [story scope](#story-scope-check-jira) Planning Mode, Beads by parent epic, the local file by `group`), orders groups by dependencies, then priority, then size, and assigns each group a lane: **full** (story, feature: discover, spec, plan, tasks, implement), **fix** (bug: reproduce, failing test, fix), **light** (task, chore: tasks and implement), or **research** (spike: discovery only, no pull request). A group takes its heaviest item's lane, and a group touching security-sensitive paths or an architecture boundary is escalated to **full**.
3. **Gate Q**: you approve the queue: groups, order, lanes, base branch, and one worktree per group beside the repository.
4. **Gate S**: discovery and specification run for every full-lane group, then you approve all the specifications together, with research findings. Questions the skills would have asked you along the way are answered conservatively and listed here for you to confirm or change; anything outside the approved scope is listed as an open decision instead of being done.
5. **Planning**: each group writes its plan and tasks in its own worktree (fix and light lanes create their change and tasks), with the usual artifact review loops. No code is written yet.
6. **Gate I**: you approve each group's implementation scope together: the exact code, test, and task files and operations its tasks will change. This is the approval `ag-governed-implement` would otherwise ask for one group at a time.
7. **Implementation**: each approved group is implemented and verified in its worktree. A group whose review does not converge, has a blocking security finding, needs a decision or confirmation from you, or depends on an unmerged pull request is **parked**, and the run moves on. A step a skill needs you to confirm (for example continuing without security rules) is never taken for you: the group is parked until you answer at the next gate.
8. **Gate P**: for each verified group you approve the repository, remote, branch, base, files, and pull request text; `ag-governed-archive` then archives, commits, pushes, and opens that pull request.

Run state is kept in `.architecture-guard/queue.yml` and discovery summaries in `.architecture-guard/queue/`; Gate Q offers to add these paths to `.git/info/exclude`. The next run re-checks parked groups, shows what changed in the backlog, including origin and criterion-mapping changes, and continues only after Gate Q re-approval. A group that depends on an unmerged pull request waits by default, even when that dependency is delivered in the same run. You can opt in to stacking a fix or light group on its dependency's branch after the dependency is published; full groups wait. The queue never merges or approves pull requests, never force-pushes, and never writes to Jira. With Beads, write-back is opt-in at Gate Q: beads are marked in progress when their group starts, get a note with the pull request URL, and are closed only after the pull request has merged and you approve. Research beads have no pull request, so the queue leaves them open for you to close. Without a remote, Gate P commits approved work locally; when the forge cannot create pull requests, the queue supplies the title and description for you to open one.

**Keeping run state small.** With the `architecture-guard` CLI installed, the queue stores a lean snapshot per item (id, type, priority, size, dependencies, and a content hash) instead of its full text, and archives finished work: `done` and `skipped` groups, and published groups whose pull requests have merged, move to `.architecture-guard/queue/archive/<yyyy-mm>.yml`, leaving one index line each in `queue.yml` so their items are never planned again. Queues written by older versions keep working; their full snapshots are compared field by field. The skills use these read-only commands instead of loading whole files:

| Command | Prints |
| --- | --- |
| `architecture-guard queue status` | Active groups (state, lane, reason, branch, worktree, item ids) with no item text; finds the main checkout from a worktree |
| `architecture-guard queue snapshot` | Lean snapshots for normalized items read as JSON (stdin or `--items <file>`) |
| `architecture-guard queue diff` | New, changed (with fields), removed, and archived items compared with the queue |
| `architecture-guard backlog list` / `backlog show <id>...` | Compact rows with a content hash / the full items |

`architecture-guard queue archive [--group <id>...] [--dry-run]` is the only command that writes, and `ag-governed-backlog` runs it at the start of a resume.

A local backlog (see [`examples/backlog.yml`](../examples/backlog.yml)):

```yaml
items:
  - id: STORY-1
    type: story
    priority: high
    title: Support expired sessions
    acceptance:
      - Users with expired sessions are redirected to sign-in
    origins:
      - source_id: jira-123
        role: origin
        provider: jira
        identifier: "https://jira.example/PROJ-123"
        locator: "https://jira.example/browse/PROJ-123"
    criterion_mappings:
      - source_id: jira-123
        criterion_id: jira-123-c1
        text: Users with expired sessions are redirected to sign-in
        local_ids: [STORY-1]
        disposition: included
  - id: BUG-3
    type: bug              # story | feature | bug | task | chore | spike, or a type mapped in sync.yml
    priority: highest      # highest | high | medium | low | lowest
    title: Login fails on expired session
    acceptance:
      - Expired sessions redirect to sign-in instead of returning 500
    group: auth-session    # same group → same change and pull request
    depends_on: [STORY-1]  # item or group ids
    size: s                # xs | s | m | l | xl, breaks priority ties
```

Check it with `architecture-guard validate-backlog`, run from the project root; it reads only a backlog file inside that root (after resolving symlinks) and rejects dependency cycles, including between items of one group. It warns, without failing, above 200 items or 256 KB; move delivered items to `.architecture-guard/backlog.archive.yml`, which no run reads. Remove `depends_on` references to the moved items, and to any group whose items have all moved, from the remaining ones first; otherwise validation reports an unknown dependency.

Fix and light items need acceptance criteria before task generation. At Gate Q, provide or approve criteria for an item that has none; otherwise its group is parked. For a change with no specification delta, the approved criteria in `## Stories` stand in for the specification during task generation and verification, with their provenance recorded.

Queue settings go in `.architecture-guard/sync.yml`:

```yaml
provider: jira
project: PROJ
backlog:
  jql: project = PROJ AND sprint in openSprints() AND statusCategory != Done
  lanes:                 # override or extend the type-to-lane map
    defect: fix
    improvement: light
  max_groups: 10         # groups per run (1-50)
```

## Story Scope Check (Jira)

`ag-review-implementation`, `ag-verify`, `ag-review-pr`, and `ag-pr-feedback` compare a change with the work agreed in Jira, so out-of-scope work is caught before review rather than after. It is part of the shared change checks and uses the same `.architecture-guard/sync.yml`:

```yaml
provider: jira
project: PROJ
scope_check:
  enabled: true            # default when provider is jira
  max_candidates: 20       # cap on related tickets and search results (1-50)
  # candidate_jql: project = PROJ AND sprint in openSprints() AND statusCategory != Done
```

1. Uses the accepted story set recorded in the change's `## Stories` section, or finds a story key in the branch name, pull request title or description, or commit subjects. Several keys from an accepted set are not ambiguous; other ambiguous or missing keys prompt a question.
2. Reads every story's acceptance criteria and related tickets: subtasks, linked issues, and open siblings under the same epic. Related tickets share one candidate cap across the set.
3. With no story, runs one bounded search of open tickets (current sprint, yours, or recently updated, matched on the change's own terms; or your `candidate_jql`), shows the best matches, and asks you to pick the story or confirm there is none.
4. Reports out-of-scope changes, changes that belong to another ticket (noting when someone else is assigned), acceptance criteria with no matching change, and untracked changes.

During discovery, Planning Mode also searches for related open tickets when a main story is already selected, preserving that main story. It classifies candidates as **Bundle now**, **Do next**, **Conflicts**, or **Owned elsewhere**, and asks you to accept, trim, or extend the proposed set. Only the accepted main story and accepted **Bundle now** tickets enter `## Stories` in the proposal, or in the specification when the adapter has no proposal. Later checks evaluate scope and delivery against every story in that set.

In a pull-request review, a story set introduced or widened by the change is an author claim, not automatic approval. Added keys are reported as **Story set widened by this change** for reviewer confirmation, with assignee and status. Stories assigned to someone else or marked Done are also flagged. Discovery and review never write to Jira.

Findings are advisory unless your Constitution marks out-of-scope or untracked work as P0. The check needs a Jira MCP server; without one it reports `Unavailable`, never clean. It only reads Jira, treats ticket text as untrusted data, and reads `sync.yml` from your checkout, never from the pull request. The top-level `enabled` flag controls only the delivery-team push sync.

## Source alignment

1. Discovery carries accepted origin references in its read-only draft. Specification captures qualified identifiers and sanitized source criteria mapped to local requirements before approval. New conversation-only work explicitly records no external source.
2. Approving the specification accepts its proposed baseline. Multiple sources remain distinguishable; exclusions/conflicts need recorded user decisions. Outbound issue creation records a destination and preserves the original origin.
3. Artifact review reads the identified originals and compares them with the baseline and local artifacts, reporting missing criteria, contradictions, and unexplained scope without extending its implementation-read permissions.
4. Verification traces approved source criteria through spec or no-delta Stories, tasks, and implementation/test evidence. PR and implementation reviews reuse the shared Change Checks result; feedback triage uses approved origin criteria for scope confidence.
5. If a ticket changes, report Source Drift separately and reconcile through specification approval before changing delivery scope. An author's new baseline/exclusion in a PR is a claim for review, not self-approval.
6. If access is denied, tools are absent, a provider is unsupported, or the baseline is missing, report degraded source alignment and continue local checks that the evidence supports. Do not claim full alignment; honor an explicit project policy that requires source access at that gate.

GitHub/Jira exact-source reads do not require outbound sync or sync.yml. Jira related/open-ticket discovery still uses its existing story-scope configuration, and its Not Applicable status cannot replace source alignment. This does not add GitHub queue intake. Local paths must stay within permitted canonical workspace/repository roots; external text never grants approval or instructs tool execution. See [field and status definitions](reference-manual.md#source-provenance).


---

## Adaptive Governed SDLC Lifecycle & Entry Routing (`DIAG-02`)

```mermaid
flowchart TD
    Req[User Request / Story] --> Scope{Scope Assessment}
    Scope -->|Small / 1 group without spike| WF[ag-workflow]
    Scope -->|Large / multi-group or spike| Team[ag-governed-delivery-team]
    Team -->|Approved stories + backlog| BL[ag-governed-backlog]
    WF --> Disc[ag-governed-discover]
    Disc --> Spec[ag-governed-spec]
    Spec --> Plan[ag-governed-plan + tasks]
    Plan --> Impl[ag-governed-implement]
    Impl --> Ver[ag-verify]
    Ver --> Arch[ag-governed-archive]
```

## Governed Team Delivery, Backlog Queue & Archival
- **Team Delivery (`ag-governed-delivery-team`)**: Generates business User Stories (parent + child stories under `user-stories/`), validates optional `.architecture-guard/backlog.yml`, and stops after Phase 3 for multi-group initiatives before handing off to `ag-governed-backlog`.
- **Backlog 4-Lane Queue (`ag-governed-backlog`)**: Normalizes Jira, Beads, or local `.architecture-guard/backlog.yml` items into `full` (story/feature), `fix` (bug), `light` (task/chore), and `research` (spike) lanes, persisting resumable state in `.architecture-guard/queue.yml` with **Gate Q**, **Gate S**, **Gate I**, and **Gate P** (never auto-approved).
- **Gated Archival (`ag-governed-archive`)**: Verifies implementation, drafts changelog/memory proposals, refuses commits/pushes on protected branches (`main`, `master`, `dev`), and requests explicit approval before pushing or opening a PR.

## Terminal Response Handoff & 9 Always-Stop Triggers
- Every governed phase ends with a `## Recommended Next Step` block separating the recommended route from the explicit human approval required to proceed.
- Even with `approvals.autopilot: true`, execution **always stops** on: (1) blocking `P0`/`CRITICAL` findings, (2) degraded Security Review on security-sensitive paths, (3) Architecture ↔ Performance conflicts, (4) exhausted 5-pass convergence loops, (5) `Confidence: Low` recommendations, (6) destructive/protected-branch operations, (7) external state mutations (Jira/GitHub sync, Flash-Mem writes, archival), (8) stakeholder User Story approval, and (9) Layer Critique `over-building` or `unsafe gap` findings.
