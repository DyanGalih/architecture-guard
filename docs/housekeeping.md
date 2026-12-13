# Housekeeping

Architecture Guard's `ag-housekeeping` capability inventories completed work
before offering cleanup. On hosts with slash-command support, invoke it as
`/ag-housekeeping`.

Housekeeping is inventory-first. It reports what is eligible, what is unsafe or
ambiguous, and which integrations are unavailable before asking you to approve
any protected action.

## Quick Start

Run the installed capability from the repository workspace:

```text
ag-housekeeping
```

Review the complete **Housekeeping Summary** before approving anything. The
capability can report actions without executing them, and every approved action
must name its exact item or group.

## What It Inventories

The inventory is read-only and is limited to:

- the workspace repository and configured application repositories;
- registered Git worktrees, including current, clean, dirty, merged, unmerged,
  protected, and ambiguous states;
- SDD changes and task completion, including adapter validation results;
- queue groups and archived queue entries; and
- GitHub branches and pull requests only when an independent GitHub capability
  is available.

It also reports skipped checks and unavailable integrations. Missing access is
not evidence that an item is unused or safe to remove.

## Reading the Summary

Every run returns these sections:

| Section | Meaning |
| --- | --- |
| **Inventory** | Repositories, SDD/archive candidates, local cleanup candidates, and GitHub evidence. |
| **Actions** | The exact groups or items approved and the operations that ran. |
| **Review** | Architecture, Security Review, and repository-hygiene status, including degraded or unavailable checks. |
| **Recommended Next Step** | Remaining approvals, intentionally untouched operations, and evidence gaps. |

Treat the report as evidence to review, not as permission to act.

## What Can Be Offered for Cleanup

### SDD archive

An SDD change is an archive candidate only when all tasks are complete and the
adapter's validation passes. Incomplete, failed, degraded, or unavailable
validation remains report-only.

### Local worktree and workspace cleanup

Normal cleanup candidates must be:

- non-current;
- clean;
- non-protected; and
- demonstrably merged.

Dirty, unmerged, current, protected, or ambiguous worktrees are reported but
are not offered as normal removal candidates. Forced removal, reset, checkout,
broad deletion, and branch deletion are never implicit housekeeping steps.

### Queue and GitHub actions

Queue archival, remote branch deletion, and pull-request closure remain separate
approval groups. GitHub actions require an available GitHub capability and
per-item approval; unavailable access is reported, never treated as approval.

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
