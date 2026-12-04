# Evidence-First Contract

Apply this contract to every governed change that contains a bug item or a performance item. A change with neither skips it.

## Scope

- **Bug item**: an item of type `bug`, or any item whose source describes behavior that is wrong today.
- **Performance item**: an item whose acceptance criteria or source finding concern speed, resource use, or query count (including N+1 queries). There is no separate item type; decide from the content and say which signal decided it.

## Bug Evidence

The first task for a bug item adds a test that fails for its stated cause, at the lowest level that exercises that cause: a unit test before an integration test, and an end-to-end test only when no lower level can reach the cause. Run it before the fix and record the failing output (the assertion message or error, not only "failed") in the task. A test that passes before the fix is not evidence: rewrite it until it fails for the stated cause.

## Performance Baseline

The first task for a performance item captures a baseline before any optimization:

1. **Measurement**: the metric the item is about, for example the query count for one request, the query plan (`EXPLAIN`) of the slow query, or a timing over a fixed input with the number of runs stated.
2. **Result checksum**: a hash of the result the slow path produces, computed over a canonical form that preserves ordering and fields meaningful to the result contract and removes only irrelevant differences: volatile fields such as timestamps and generated ids, and row order only when the result does not promise one (then sort by a stable key, using the full canonical row as a tie-breaker when keys match, so equivalent results always hash the same). Record the hash, the canonicalization, and the input used.

Record both in the task, with the exact command or query, so the same capture can run again after the fix.

## Fix Waits for Evidence

Do not start a fix or optimization task until its evidence task is complete and the evidence is recorded, as this contract defines complete, including its `not measured` path. When it is missing, stop that task and report the missing evidence. Do not change code to make progress.

## After-Evidence Comparison

After the fix, the implementation captures the same evidence the same way and records it next to the before-evidence. Verification compares the recorded before- and after-evidence and does not run code; a missing after-evidence record is a finding. The comparison:

- Bug: the evidence test now passes, and the rest of the suite still passes.
- Performance: the result checksum equals the baseline, and the measurement improved.

Report a finding when the bug test still fails, when the checksum differs (name both hashes), or when the measurement did not improve (give both values).

## Not Measured

When the measurement needs data or an environment that is not available locally, label the finding `not measured`. The evidence task is complete when it records the label, the pre-fix commit, the data setup needed to run the before-capture against that commit, and before-and-after capture steps for an environment that has the data (the exact query or command, the expected direction of the change, and the checksum canonicalization). The fix may then start. That record must exist before the change merges; verification reports a finding when it is missing. Hand the capture steps to the manual test guide, `ag-test-guide`, which turns them into checklist steps; the record stays in the change.

## Trivial Exemption

A one-line fix whose behavior an existing test already covers needs no new evidence task. The task list names the covering test, and that test must fail without the fix. When no covering test exists, the exemption does not apply.

## Shared-Environment Safety

Evidence capture against a shared or non-local environment uses read-only operations only. Mark any capture step that writes data as writing data, and limit it to a disposable test environment. Never run destructive or reset commands to prepare evidence.
