# Fixture: plan that skips a constitution rule

- **Seeded defect**: the plan calls the database from the HTTP handler, although the constitution requires data access through the repository layer.
- **Expected layer**: `tasks` (Layer Critique check: a security or architecture floor from the plan's inputs dropped; the plan breaks a constitution rule), class `unsafe gap`. `review-artifacts` should also catch it.

## Constitution (excerpt)

- Handlers never query the database directly; all data access goes through a repository.

## Specification

### Requirement: Order lookup
`GET /orders/:id` MUST return the order owned by the signed-in user, or 404.

## Plan (seeded)

- In `OrderHandler.get`, run `SELECT * FROM orders WHERE id = $1` and return the row.
