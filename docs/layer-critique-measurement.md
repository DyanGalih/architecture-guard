# Layer Critique Measurement

Use this protocol before claiming that critique level `high` catches defects earlier than `standard`. The layers are prompts, so the result has to come from real agent runs, not from reading the prompts.

## Fixtures

The seeded fixtures are in `examples/layer-critique/`. Each one states its seeded defect and the layer whose Layer Critique checks should catch it.

## Procedure

1. In a scratch project with Architecture Guard installed, use the smallest model you intend to support. Leave `critique.level` unset or set it to `standard` in `.architecture-guard/config.yml`, and confirm `architecture-guard validate-setup` reports `Critique level: standard` before making any copies: a run never lowers the project's level, so a project set to `high` would run both arms at `high`.
2. For each fixture, feed its upstream artifact to the next layer: the specification to `ag-governed-plan`, the plan to `ag-governed-tasks`, and the tasks to `ag-governed-implement`. Run once with no critique argument (`standard`), and once with `--critique high`; use `--critique high` only for the high run. Run each fixture and level pair in a fresh copy of the scratch project, with the fixture's original artifacts and a new agent session: never reuse the state an earlier run left behind (for example, `ag-governed-implement` ticks tasks `[x]`), or the second run no longer sees the seeded defect.
3. Record the layer that reported the seeded defect, or `none`, with the commit and the environment (host, model, and Architecture Guard version).
4. Success: at `high`, each seeded defect is caught at its expected layer; at `standard`, no layer writes an `## Upstream Critique` section.

A result from another commit or environment is stale: mark it `stale (<commit>, <environment>)` and run it again.

## Results

| Fixture | Expected layer | Caught at `standard` | Caught at `high` | Commit and environment |
|---|---|---|---|---|
| `over-built-spec.md` | `plan` | not measured | not measured | not measured |
| `plan-skips-rule.md` | `tasks` | not measured | not measured | not measured |
| `tasks-missing-floor.md` | `implement` | not measured | not measured | not measured |
