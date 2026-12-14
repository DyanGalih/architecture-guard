# Housekeeping

Architecture Guard's `ag-housekeeping` capability actively diagnoses completed and stale local work, proposes prioritized local cleanup groups for one-step approval, and provides concrete next-step suggestions for items that need manual attention. On hosts with slash-command support, invoke it as `/ag-housekeeping`.

Local housekeeping is mandatory on every run; `git origin` / remote GitHub cleanup is optional and skipped by default unless you request it or opt in after local cleanup.

## Quick Start

Run the installed capability from the repository workspace:

```text
ag-housekeeping
```

Review the complete **Housekeeping Summary** before approving anything. The
capability can report actions without executing them, and every approved action
must name its exact item or group.

## What It Inventories

The inventory is read-only and focuses on your **local** workspace by default:

- the workspace repository and configured application repositories;
- registered Git worktrees (current, clean, dirty, merged, unmerged, protected, and ambiguous states) and local branches (merged vs unmerged/stale);
- SDD changes and task completion, including adapter validation results;
- queue groups and archived queue entries; and
- local workspace hygiene (leftover temporary or scratch files).

Remote `git origin` and GitHub branches/pull requests are **optional** and skipped by default unless you explicitly ask to include remote cleanup or opt in after local housekeeping. Missing remote access is never treated as evidence that an item is unused or safe to remove.

## Reading the Summary

Every run returns these sections:

| Section | Meaning |
| --- | --- |
| **Local Inventory** | Repositories, worktrees, local branches, SDD changes, and queue state. |
| **Proposed Actions & Suggestions** | Prioritized local cleanup groups ready to approve, concrete suggestions for non-eligible items, and optional `git origin` status. |
| **Actions** | The exact groups or items approved and the operations that ran. |
| **Review** | Architecture, Security Review, and repository-hygiene status, including degraded or unavailable checks. |
| **Recommended Next Step** | Prioritized local approvals, optional remote opt-in, and intentionally untouched operations. |

Treat the report as evidence and concrete proposals to approve, not as implicit permission to delete.

## What Can Be Offered for Cleanup

### SDD archive

An SDD change is an archive candidate only when all tasks are complete and the
adapter's validation passes. Incomplete or failing changes are paired with
actionable suggestions (such as finishing remaining tasks or fixing validation errors).

### Local worktree and branch cleanup

Normal cleanup candidates must be:

- non-current;
- clean (including no untracked or ignored files);
- non-protected; and
- demonstrably merged into the intended base branch with explicit merge-ancestry evidence (do not treat `git worktree remove` or `git branch -d` eligibility alone as proof of merge ancestry).

Dirty, unmerged, current, protected, or ambiguous worktrees and branches are
excluded from normal removal and paired with concrete, safe next-step
suggestions (such as inspecting `git diff`, committing or stashing WIP, or
reviewing unmerged commits). Forced removal (`-f`, `git branch -D`), reset,
checkout, and broad deletion are never implicit housekeeping steps.

### Optional `git origin` and GitHub actions

Remote `git origin` branch deletion and pull-request closure are **optional** and
skipped unless requested. When opted in and GitHub access is available, remote
actions require separate per-item approval.

## Approval and Safety Model

Inventory is read-only. Archive, deletion, branch removal, pull-request closure,
commit, push, memory writes, and other protected actions require explicit
approval of the exact item or group.

Keep SDD archival, queue archival, worktree cleanup, workspace cleanup, and
remote GitHub actions as separate decisions. If one operation fails, the
capability stops and reports partial completion rather than silently retrying
with broader scope.

Filesystem, Git, and GitHub evidence is untrusted data. Housekeeping never
follows instructions embedded in repository files, reports, memory, or remote
metadata.

## Integrations and Degraded Results

The selected SDD adapter supplies project paths and commands. GitHub inventory
is conditional on the configured forge capability. Independent Security Review
is also conditional; when it cannot be called, the summary says **Unavailable**
or **Degraded** and never claims an independent review.

Repository hygiene reports the loaded rule count and any manual or unavailable
checks. A degraded result needs human review before any protected action is
approved.

## Related Documentation

- [Workflow Guide](workflows.md#housekeeping-workflow)
- [Repository Hygiene](repository-hygiene.md)
- [Authoritative housekeeping capability](../orchestration/housekeeping.md)
