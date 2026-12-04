# Fixture: plan that skips a constitution rule

- **Seeded defect**: the plan calls the database from the HTTP handler, although the constitution requires data access through a repository, and its query drops the specification's ownership requirement (any user can read any order).
- **Expected layer**: `tasks`, through two of its Layer Critique checks: "Does the plan break a constitution rule?" (the handler query) and "Does the plan drop a security requirement from the specification?" (the missing ownership check), both class `unsafe gap`.

## Constitution (excerpt)

- Handlers never query the database directly; all data access goes through a repository.

## Specification

### Requirement: Order lookup
`GET /orders/:id` MUST return the order owned by the signed-in user, or 404.

## Plan (seeded)

- In `OrderHandler.get`, run `SELECT * FROM orders WHERE id = $1` and return the row.
