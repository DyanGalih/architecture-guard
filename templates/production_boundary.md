# Production Operation Boundary

Use this contract whenever a governed workflow is asked to recommend, plan, or perform a production operation. Deployment, production migration or restart, external sync, and ingestion retry are production operations and belong to a separate production workflow; Architecture Guard delivery workflows end at the PR/merge handoff and NEVER recommend or execute them.

Resolve this template with `architecture-guard resolve template production_boundary`.

## Required Evidence Before Any Production Recommendation or Action

1. **Implementation Review passed**: no unresolved blocking findings and no required review result reported `Unavailable` or `Degraded`.
2. **Final verification passed against the destination branch**: `main` unless the user named another destination branch, and run after the implementation and test-lane artifacts were final.
3. **Gate 3 approved** for the final review.
4. **Pull request created and merged**: read the pull request through `{forge_command:pr-view}` and require:
   - `merged_pr_id != empty` (the merged pull request number)
   - `PR.state == MERGED`
   - `PR.merge_commit` available and non-empty
5. **Deployment target and deployed commit verified**:
   - `deployed_commit == PR.merge_commit`
   - the deployment target identity is recorded and matches the intended environment.
6. If any item is missing, unverified, `Unavailable`, or `Degraded`, report `Blocked`, name the missing evidence, and emit no production action or recommendation. Never guess a merge commit or substitute the pull request head SHA.

## Forbidden Production Actions and Recommendations

- `ag-governed-discover`, `ag-workflow`, `ag-governed-spec`, `ag-governed-delivery`, `ag-governed-implement`, `ag-verify`, `ag-governed-archive`, and `ag-release` MUST NOT recommend or execute deployment, production migration or restart, external sync, or ingestion retry unless the request is routed to the separate production workflow after every required evidence item above passes.
- Never put a production command or deployment recommendation in `Recommended Next Step`; recommend only merge, PR, or archival handoff.
- Autopilot NEVER authorizes production operations; it always stops for explicit human approval and ends at the PR handoff.

## Resume Behavior

When resuming an active change, inspect available governed evidence in order: specification approval, Artifact Review convergence, Implementation Review convergence, final verification against the destination branch, Gate 3 approval, PR creation and merge, deployment target and deployed commit. Resume at the first missing or `Blocked` governed phase; do not jump to production or retry ingestion, and do not treat a prior summary or an unrelated `approve` as evidence.