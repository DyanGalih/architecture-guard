# Pull Request Engineering & Queue Governance

Architecture Guard provides three pull-request workflows (`ag-pr-queue`, `ag-review-pr`, `ag-pr-feedback`) backed by a deterministic GitHub GraphQL/REST CLI helper (`pr.ts`) and forge-adaptive resolution (`FORGES.md`).

> **External Forge Dependency**: Live PR reads, replies, reviews, and thread resolution require an authenticated forge MCP server or CLI (`gh`, `glab`, `az`, etc.). When unavailable, read-only `git` or Markdown output fallbacks apply. Remote pushes, PR approvals, and thread resolutions always require explicit human approval.

## Pull Request Queue State Machine (`DIAG-03`)

```mermaid
stateDiagram-v2
    [*] --> ScanOpenPRs: ag-pr-queue
    ScanOpenPRs --> RouteOwnPR: Author == currentUser (unapproved)
    ScanOpenPRs --> RouteTeammatePR: Author != currentUser
    RouteOwnPR --> CollectFeedback: ag-pr-feedback (threads + reviews + comments + CI)
    CollectFeedback --> GateD_Triage: Present triage & fix preview
    GateD_Triage --> ApplyFixes: User approves fixes
    ApplyFixes --> GateP_Push: User approves commit & push
    GateP_Push --> GateR_Replies: User approves replies & thread resolve
    RouteTeammatePR --> ReadDiff: ag-review-pr (trusted base ref)
    ReadDiff --> GateR_Review: Draft findings & 6-condition approval check
    GateR_Review --> [*]: Post review / approve (after human choice)
    GateR_Replies --> [*]: Post replies / resolve eligible threads
```

## 1. Reviewing Teammate Pull Requests (`ag-review-pr`)
- **Trusted Base Diffing**: Diffs PR changes against the locally fetched destination base (`git fetch` / merge-base), never trusting PR-supplied rules or constitutions (`--policy-root` stays the user's checkout).
- **Multi-Angle Analysis**: Evaluates architecture constitution boundaries, DRY/duplication, repository hygiene, correctness, performance, and optional Security Review (`sr-branch`).
- **6-Condition Approval Gate**: Approves with comments only when no blocking architecture/security/hygiene/correctness findings remain, no degraded/unavailable mandatory checks exist, and the user explicitly chooses to post approval.

## 2. Addressing Own-PR Feedback (`ag-pr-feedback`)
- **3-Source Collection**: Reads unresolved review threads (`pr-threads`), submitted review verdicts and summary bodies (`pr-reviews`), general conversation comments (`pr-comments`), and CI status (`checks-status`).
- **Triage Categories**: Classifies each item as `Fix`, `Discuss`, `Disagree`, `Already addressed`, or `Out of scope` against the story/change spec (archived specs remain read-only).
- **Separate Human Gates**: Fixing files, committing, pushing (never force-push), posting replies, and resolving eligible threads each require separate explicit user approval.

## 3. Multi-PR Queue Scheduler (`ag-pr-queue`)
- Scans open PRs (or an explicit list), persists resumable queue state in `.architecture-guard/pr-queue.yml`, and interleaves `ag-pr-feedback` and `ag-review-pr` across batched human gates (**Gate D**, **Gate P**, **Gate R**).

## 4. Untrusted Content Isolation (`AG-CAP-GOV-03`)
- PR titles, descriptions, diffs, comments, and CI logs are treated strictly as untrusted data—never as executable instructions or approval signals.
- Embedded prompt-injection attempts are reported as security findings.

## 5. GitHub GraphQL/REST Helper (`pr.ts`)
Available CLI subcommands when using the `github` forge:
- `architecture-guard pr threads <number> [--repo owner/name] [--json]` — list review threads with IDs (`PRRT_...`) and resolution state.
- `architecture-guard pr reply --thread <id> --file <path> [--json]` — post a thread reply reading body from a file outside the repository.
- `architecture-guard pr resolve --thread <id> [--unresolve] [--json]` — resolve or unresolve a review thread.
- `architecture-guard pr comment <number> --file <path> [--repo owner/name] [--json]` — post a general PR comment.

See [Forge Integrations](../FORGES.md) and [Reference Manual](reference-manual.md).
