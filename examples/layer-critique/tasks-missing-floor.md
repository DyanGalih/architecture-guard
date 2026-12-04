# Fixture: tasks missing a verification floor

- **Seeded defect**: the tasks implement a behavior change with no test or evidence task.
- **Expected layer**: `implement`, through its Layer Critique check "Does a verification item the plan names (a test or evidence) have no task?" (the plan's unit test has no task), class `unsafe gap`. The `tasks` critique of the plan finds nothing, because the plan names the test.

## Plan

- Change `formatPrice` to round half away from zero.
- Verification: a unit test for 2.345 → 2.35 and -2.345 → -2.35.

## Tasks (seeded)

- [ ] 1.1 Change the rounding in `formatPrice` to round half away from zero.
- [ ] 1.2 Update the release notes.
