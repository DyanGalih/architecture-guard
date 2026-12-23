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
    CollectFeedback --> ConflictState: pr-view mergeability
    ConflictState --> GateL_Triage: conflicted (actionable feedback)
    ConflictState --> GateL_Triage: unknown/unavailable (fail closed)
    ConflictState --> GreenCheck: clean + available
    CollectFeedback --> GateL_Triage: Local gate (triage + fix preview + test plan)
    GateL_Triage --> ApplyFixes: User approves
    ApplyFixes --> GateR_Publish: Remote gate (commits + push + replies + threads)
    GateR_Publish --> GreenCheck: User approves
    GreenCheck --> GateM_Merge: Green, own, non-queue run
    GreenCheck --> [*]: Not green or not own
    GateM_Merge --> PostMerge: User approves and names the base
    PostMerge --> WorktreeSuggestion: switch base, pull --ff-only, delete head branches
    WorktreeSuggestion --> [*]: Suggest cleanup of a linked worktree
    RouteTeammatePR --> ReadDiff: ag-review-pr (trusted base ref)
    ReadDiff --> GateR_Review: Draft findings & 6-condition approval check
    GateR_Review --> [*]: Post review / approve (after human choice)
```

## 1. Reviewing Teammate Pull Requests (`ag-review-pr`)
- **Trusted Base Diffing**: Diffs PR changes against the locally fetched destination base (`git fetch` / merge-base), never trusting PR-supplied rules or constitutions (`--policy-root` stays the user's checkout).
- **Multi-Angle Analysis**: Evaluates architecture constitution boundaries, DRY/duplication, repository hygiene, correctness, performance, and optional Security Review (`sr-branch`).
- **6-Condition Approval Gate**: Approves with comments only when no blocking architecture/security/hygiene/correctness findings remain, no degraded/unavailable mandatory checks exist, and the user explicitly chooses to post approval.

## 2. Addressing Own-PR Feedback (`ag-pr-feedback`)
- **3-Source Collection**: Reads unresolved review threads (`pr-threads`), submitted review verdicts and summary bodies (`pr-reviews`), general conversation comments (`pr-comments`), and CI status (`checks-status`).
- **Triage Categories**: Classifies each item as `Fix`, `Discuss`, `Disagree`, `Already addressed`, or `Out of scope` against the story/change spec (archived specs remain read-only).
- **Three Gates**: One local gate covers triage, the exact fix preview, and the test plan; one remote gate covers the commit messages, the push target, the replies, and the eligible threads; one merge gate covers a green pull request. A fix that grows beyond its preview stops and asks.
- **Green Merge**: Offers a merge only for your own pull request when every check passes and no thread, review verdict, review summary, or general comment is open. Re-reads that state immediately before merging, merges into the recorded base, requires an approval that names the base, treats unknown protection as protected, and never force-pushes.
- **Conflict State**: Forge results normalize to `clean`, `conflicted`, or `unknown`, with availability tracked separately. Unknown/unavailable is fail-closed; the local fallback is read-only. Resolution requires an exact preview, the canonical repository and single-origin policy, validated `refs/heads/<branch>` refs, immutable head/base SHAs rechecked before fix approval and merge eligibility, no markers, no reset/rebase/force-push, separate fix/commit/push approvals, and conditional Security Review for security-sensitive paths.
- **Post-Merge Cleanup**: After merging, syncs the base with a fast-forward-only pull (returned to the caller in queue mode), offers to delete the remote and local head branches, and detects with `git worktree list --porcelain` whether a linked worktree still checks out the merged head, suggesting its removal. Cleanup is suggestion-only and skips uncommitted or unpushed work.

## 3. Multi-PR Queue Scheduler (`ag-pr-queue`)
- Scans open PRs (or an explicit list), persists resumable queue state in `.architecture-guard/pr-queue.yml`, and interleaves `ag-pr-feedback` and `ag-review-pr` across batched human gates (**Gate D**, **Gate P**, **Gate R**).
- **Queue conflict handling**: A conflicted or unknown own PR remains open work. Gate D carries the conflict triage and preview; queue mode preserves caller-owned gates and never adds an automatic merge gate.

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
