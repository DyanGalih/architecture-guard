# Production Operation Boundary

Use this contract whenever a governed workflow is asked to recommend, plan, or perform a production operation. Deployment, production migration or restart, production data or runtime external sync, and ingestion retry are production operations and belong to a separate production workflow; Architecture Guard delivery workflows end at the PR/merge handoff and NEVER recommend or execute them. Approved planning tracker synchronization (for example Jira or GitHub issue sync in `ag-governed-delivery-team` or backlog delivery) is not a production operation and keeps its existing explicit approval gates.

Resolve this template with `architecture-guard resolve template production_boundary`.

## Pre-deployment Authorization Evidence

Before the separate production workflow may deploy a merged revision, require:
1. **Implementation Review passed** for `approved_revision`: no unresolved blocking findings and no required review result reported `Unavailable` or `Degraded`.
2. **Final verification passed against `main`**: run it after the implementation and test-lane artifacts were final.
3. **Gate 3 approved** for the final review.
4. **Approved revision recorded**: record the pull-request head SHA that passed Implementation Review, final verification, and Gate 3 as `approved_revision`.
5. **Pull request created and merged**: read the pull request through `{forge_command:pr-view}` and require:
   - `merged_pr_id != empty` (the merged pull request number)
   - normalize the host-reported merged state to canonical `PR.state`: GitHub merged/MERGED, GitLab `merged`, Bitbucket merged/MERGED, Azure DevOps completed status; require `PR.state == MERGED` and reject unknown or non-merged states as `Blocked`
   - resolve a single `landed_revision` using host-verifiable landed evidence corresponding to `approved_revision` under the host's merge strategy:
     - **Merge commit**: `PR.merge_commit` available and non-empty; verify the pull request head recorded at merge equals `approved_revision` and that the landed merge result contains it (for example `approved_revision` is a parent of `PR.merge_commit`, or the host reports the same merged head).
     - **Squash merge**: verify the pull request head recorded at merge equals `approved_revision`, and verify the host-reported landed squash commit was produced from that approved head (compare the landed commit or merged content with `approved_revision` when the host does not report the source head).
     - **Rebase merge**: verify the landed rebased commits correspond to `approved_revision` using the host-reported merged head or patch/tree equivalence between the rebased result and `approved_revision`.
     - **Fast-forward merge**: accept the source head SHA as the landed revision only when host-verifiable evidence confirms the specific pull request used a non-squash fast-forward merge and its head at merge equals `approved_revision`. Target-branch containment alone is never sufficient evidence. If the host cannot confirm both conditions, report `Unavailable` or `Blocked`.
     - For merge-commit, squash, and rebase strategies, never substitute the pull request head SHA. If the pull request head changed after approval or the host cannot supply evidence tying the landed result to `approved_revision`, require renewed review and approval and report `Blocked`; never guess or use a branch name or branch tip as evidence.
6. **Deployment target and intended deployment commit verified**:
   - the deployment target identity is recorded and matches the intended environment.
   - the intended deployment commit equals `landed_revision`.
7. If any item is missing, unverified, `Unavailable`, or `Degraded`, report `Blocked`, name the missing evidence, and emit no production action or recommendation. Never guess a landed revision or substitute the pull request head SHA except under the confirmed fast-forward exception.

## Testing Strategy Handoff

Before deployment authorization, consume the existing governed-test summary/report and final verification evidence through `testing_strategy`. Automated logic, automated E2E, structured semi-automated, and exploratory obligations MUST remain independent and carry code, specification, test-case, environment, configuration, dependency, timestamp, and per-case/per-mechanism outcome metadata. Required stale, missing, mismatched, `Unmet`, `BLOCKED`, `PARTIAL`, skipped, or unexecuted evidence blocks authorization. Deployment is read-only with respect to test execution: it MUST NOT run Playwright MCP, semi-automated testing, or exploratory testing, and it MUST NOT treat one passing mechanism as another mechanism's approval.

## Post-deployment Verification Evidence

After the separate production workflow deploys the revision, require:
1. `deployed_commit == landed_revision` for the landed revision resolved above.
2. The deployment target identity is verified and matches the intended environment.
3. Post-deployment verification is required before any later production operation (for example production migration or restart, production data or runtime external sync, or ingestion retry) or any claim that the revision is deployed.
4. If `deployed_commit` or target identity is missing, mismatched, unverified, `Unavailable`, or `Degraded`, report `Blocked`, name the missing evidence, and emit no later production action or recommendation. Never guess `deployed_commit` or substitute the pull request head SHA for `landed_revision` except under the confirmed fast-forward exception.

## Forbidden Production Actions and Recommendations

- `ag-governed-discover`, `ag-workflow`, `ag-governed-spec`, `ag-governed-delivery`, `ag-governed-implement`, `ag-verify`, `ag-governed-archive`, and `ag-release` MUST NOT recommend or execute deployment, production migration or restart, production data or runtime external sync, or ingestion retry unless the request is routed to the separate production workflow after all pre-deployment authorization evidence above passes. The separate production workflow executes deployment only through its own explicit approval, and post-deployment verification evidence is required before any later production operation. Approved planning tracker synchronization (for example Jira or GitHub issue sync) keeps its existing explicit approval gates and is not a production operation.
- Never put a production command or deployment recommendation in `Recommended Next Step`; governed workflow handoffs such as `ag-governed-test`, `ag-workflow`, or `ag-governed-delivery-team`, and merge, PR, or archival handoff, remain allowed.
- Autopilot NEVER authorizes production operations; it always stops for explicit human approval and ends at the PR handoff.

## Resume Behavior

When resuming an active change, inspect available governed evidence in order: specification approval, Artifact Review convergence, Implementation Review convergence, final verification against `main`, Gate 3 approval, PR creation and merge, pre-deployment authorization evidence, deployment target, and post-deployment deployed commit. Resume at the first missing or `Blocked` governed phase; do not jump to production or retry ingestion, and do not treat a prior summary or an unrelated `approve` as evidence.
