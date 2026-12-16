# Architecture Constitution

> This is the architecture enforcement document that Architecture Guard reviews against.
> Keep project-level governance in the governance constitution.
> If a section does not apply, mark it as "Not applicable" rather than deleting it.

## Architecture Style

- **Style**: [Monolith / Modular Monolith / Microservices / Event-driven / Hybrid / Other]
- **Primary stack**: [e.g., Laravel + Vue, NestJS + React, Django + HTMX]
- **Preset guidance**: [None / Angular / CodeIgniter / Django / Express / Laravel / NestJS / Next.js / Node.js CLI / Nuxt / React / React Native / Spring Boot / Vue]

## Layer Boundaries

> This table defines dependency direction only. Role ownership and file locations are defined in `Module and Folder Structure`, where the `Data` layer corresponds to the `Persistence` role.

| Layer | Owns | May Depend On | Must Not Depend On |
| --- | --- | --- | --- |
| Entry | [HTTP, UI, CLI, queue entrypoints] | [Application, Contracts] | [Domain internals, Persistence drivers] |
| Application | [Use cases, orchestration] | [Domain, Contracts, Data abstractions] | [Entry points, UI framework] |
| Domain | [Business rules, policies, invariants] | [Domain types only] | [HTTP, database, queues, framework runtime] |
| Data | [Persistence and query abstractions] | [Domain contracts, persistence drivers] | [Entry points, UI, application decisions] |
| External | [Third-party integrations] | [Integration contracts] | [Domain internals] |

## Module and Folder Structure

> `Layer Boundaries` answers which direction a dependency may point. This section answers where a file belongs. A role is defined by what it owns, never by a directory name alone; the Workspace Binding below records where each role lives in this project.

| Role | Owns | Must not contain |
| --- | --- | --- |
| Entry | HTTP routes, controllers, CLI commands, page handlers, and queue entrypoints | Business rules, durable decisions, direct persistence logic |
| Contracts | Request, response, and event shapes plus the interfaces that cross a boundary | Behavior, persistence, framework request objects |
| Application | Use cases, orchestration, transaction scope | Framework HTTP types, query construction, presentation |
| Domain | Business rules, invariants, policies, and durable transformations | HTTP, ORM models, queues, framework runtime |
| Persistence | Storage mapping, query construction, repositories, gateways | Business decisions, presentation, cross-module direct table access |
| Composition | Wiring, container registration, module assembly, bootstrap | Business rules, request handling |
| Cross-cutting | Input-validation wiring, error translation, logging, and authorization enforcement helpers, each implemented once | A second implementation of a concern that already has an owner |
| Configuration | Environment and config loading, validation, and secret references | Secret values, hardcoded origins or endpoints |
| Migrations and seeders | Ordered, reviewed schema migrations and seed data | Destructive resets outside an isolated or disposable environment, inline schema changes |
| Workers | Background jobs, schedulers, and batch processing outside the request | Dependence on request-scoped state, work that blocks the request path |
| Observability | Logger setup, metrics, tracing, instrumentation | Business rules, and any config or log content the governance constitution forbids |
| Build output | Nothing that is authored; compiled bundles, caches, logs, generated code | Being committed as source or edited by hand |
| Tests | Runnable checks per behavior, including the deny path of a protected entry | Being the only place a rule lives |

### Workspace Binding

> Fill one row per role during initialization. Use a project-relative path: an absolute path, a home-relative path, or one that escapes the project root is normalized or refused, never recorded. Record `Not applicable` only when the role truly has no home here; for `Entry`, `Cross-cutting`, `Persistence`, and `Migrations and seeders`, pair it with an entry under `Accepted Architecture Deviations` carrying the owner, rationale, compensating control, trigger or expiry, and gate that `constitution.md` defines for any accepted risk.

A recorded binding overrides any preset or framework default, and a preset proposal never replaces a recorded value. Paths are project-relative. Any tooling that resolves a binding must resolve it against the project root and reject an entry that escapes it; nothing in this repository resolves a binding today, so this is a requirement on consumers, not an existing guarantee.

| Role | This project's path and namespace | Notes |
| --- | --- | --- |
| Entry | [e.g., app/Http/Controllers, src/routes] | |
| Contracts | [e.g., app/DTOs, src/contracts] | |
| Application | [e.g., app/Actions, src/use-cases] | |
| Domain | [e.g., app/Domain, src/domain] | |
| Persistence | [e.g., app/Repositories, src/persistence] | |
| Composition | [e.g., bootstrap/, src/app.module.ts] | |
| Cross-cutting | [e.g., app/Support, src/shared] | Authorization enforcement: [native mechanism] |
| Configuration | [e.g., config/, src/config] | |
| Migrations and seeders | [e.g., database/migrations, src/migrations] | |
| Workers | [e.g., app/Jobs, src/workers] | |
| Observability | [e.g., config/logging, src/observability] | |
| Build output | [e.g., dist/, public/build, storage/logs] | |
| Tests | [e.g., tests/, src/**/*.spec.ts] | |
| Naming and namespace convention | [e.g., PSR-4 under App\, PEP 8 snake_case, Java camelCase members] | |

## Naming and Coding Conventions

> Casing, prefixes, and namespace style come from the `Naming and namespace convention` row of the Workspace Binding. This section records intent that holds in any language.

- A type name reveals its role, so a reader can tell an entry point from a use case, a policy, and a storage adapter without opening it.
- Action names are verbs; lookups read as questions.
- Boolean names read as predicates (`is`, `has`, `can`, `should`).
- Constants and enum members are distinguishable from locals, and a meaningful value is never repeated as a bare literal at its use sites.
- One concept keeps one name across modules; a rename updates every call site rather than adding an alias.
- File and folder names describe the role the file plays, not a framework version or a temporary phase.

Lint, format, line length, and import order are owned by the project's tooling configuration. Those values are not governance rules and are not restated here.

### Safety rules that hold in any language

- No dynamic execution of constructed code strings.
- Queries are parameterized; input is never concatenated into a query.
- Shell commands are never built by concatenating input.
- Security-relevant values use a cryptographic random generator.
- Asynchronous outcomes are never ignored.
- No mutable module-level state is shared across requests.
- No member is duplicated that already exists in a reusable owner.

## Business Logic Placement

- [e.g., Entry points must validate, map, and delegate only.]
- [e.g., Business decisions live in application services, actions, use cases, or domain policies.]
- [e.g., UI components must not own durable business rules.]
- Core business rules, validations, and durable transformations must live in one shared source of truth, not duplicated across modules or layers.

## Contracts and Validation

- **Request contracts**: [e.g., DTOs / Form Requests / Zod schemas / interfaces]
- **Response contracts**: [e.g., Resource classes / response DTOs / typed interfaces]
- **Event contracts**: [e.g., Event classes / message schemas]
- **Validation boundary**: [e.g., External input is validated before application or domain logic.]

## Data Access Rules

- [e.g., Data access must go through repositories, query services, gateways, or an approved equivalent.]
- [e.g., Domain logic must not depend on ORM models or database drivers.]
- [e.g., Cross-module data access must use public module contracts.]

## Async and Integration Rules

- [e.g., Background jobs must delegate business decisions to application/domain logic.]
- [e.g., Events must use explicit contracts and stable payloads.]
- [e.g., External service calls must be isolated behind gateways or clients.]

## Performance Constraints

> Optional. List only targets and limits the project commits to; reviews treat them as constitution rules. Write "Not applicable" if there are none, and performance findings stay advisory.

- [e.g., List endpoints return at most 100 items per page.]
- [e.g., p95 latency for checkout endpoints stays under 300 ms.]
- [e.g., Report generation runs in a background job, never in the request.]

## Module Boundaries

| Module | Owns | Public Contracts | Must Not |
| --- | --- | --- | --- |
| [Module] | [Responsibilities] | [APIs/events/services exposed] | [Forbidden dependencies or data access] |

## Framework-Specific Architecture Rules

- [e.g., Laravel controllers must delegate to Actions or Services.]
- [e.g., NestJS modules must expose dependencies through explicit exports.]
- [e.g., Next.js Server Actions must delegate business rules to services.]

## Authorization and Access Control

- **Recorded model**: [UNSET — choose exactly one: No authorization surface / Single authenticated principal / Role-based / Permission-based]
- **Enforcement point**: [e.g., route middleware, guard, policy attribute — the single place a decision is made]
- **Permission registry and seeding path**: [permission-based model only: where identifiers are declared and where they are seeded]

Authentication is owned by the governance constitution (`constitution.md`). This section owns the authorization model, its invariants, and its enforcement point, and does not restate authentication rules.

A constitution that still reads `UNSET`, or that keeps any bracketed example in the fields above, has not recorded a decision. An unfilled field is an unanswered question, not a decision to run without authorization; the fields a model marks Required must carry a real value.

### What applies to each model

| Rule | No authorization surface | Single authenticated principal | Role-based | Permission-based |
| --- | --- | --- | --- | --- |
| Deny by default at a named enforcement point | Not applicable | Required (deny any request without the recorded principal) | Required | Required |
| Decision reads the resolved principal, never request-supplied identity | Not applicable | Required | Required | Required |
| Access to an existing record resolves against the caller's scope | Not applicable | Required | Required | Required |
| Deny-path check per protected entry | Not applicable | Required | Required | Required |
| Central permission registry, no permission literals | Not applicable | Not applicable | Not applicable | Required |
| System roles identifiable and protected from deletion | Not applicable | Not applicable | Not applicable | Required |

### Recorded model obligations

- **No authorization surface**: the constitution states that no privileged operation is reachable, enumerates any anonymous entry point, and names the event that requires re-evaluation.
- **Single authenticated principal**: the constitution states the compensating controls in force — host or network isolation, absence of a public route, transport security, secret handling for that identity, and audit of that identity — names the enforcement point, and names the event that requires revisiting them, such as a second principal, a tenant, or a public route. A request that does not carry the recorded principal is refused, and at least one check asserts that refusal.
- **Role-based and permission-based**: access is denied unless an explicit decision allows it, the decision is made at a named enforcement point covering every protected entry, and presentation code never makes the decision. Every protected entry has at least one check asserting that a caller without the required access is refused.

### Rules for every model that makes a decision

- The decision reads the principal from the resolved identity source. Identity supplied in the request is never trusted as the principal.
- Access to an existing record resolves against the caller's scope — ownership, tenant, or assignment — at the boundary that fetches it. A permission naming a resource type is never sufficient for a record instance.
- Where the framework ships permissions, policies, guards, or method security, that native mechanism is required. A parallel mechanism needs an accepted deviation under `Accepted Architecture Deviations`, using the record fields `constitution.md` defines.

### Permission lifecycle (permission-based model only)

A permission is defined once in the central registry, persisted, assigned to roles, enforced at the entry that needs it, and applied through the project's seeding path. Identifiers follow `<Resource>:<Action>` and are never repeated as string literals at enforcement points. System roles are identifiable and protected from deletion.

## Blocking Architecture Violations (P0)

> By default, violations are non-blocking. List only rules that must stop release.

- [e.g., P0: Core business logic or validation rules must not be duplicated across modules or layers (DRY violation).]
- [e.g., P0: Duplicate business logic is not allowed when a shared source of truth already exists and is reasonably reusable.]
- [e.g., P0: No public endpoint may process unvalidated external input.]
- [e.g., P0: No module may directly access another module's private database tables.]

## Accepted Architecture Deviations

- [e.g., The reports module uses direct SQL for approved aggregate queries. Owner: [name]. Rationale: [why]. Compensating control: [what limits the impact]. Trigger or expiry: Q3 migration. Gate: no.]

A deviation from a rule in this document is recorded here in that shape, including an excluded Workspace Binding role and a parallel authorization mechanism.

## Architecture Evolution Policy

- [e.g., Repeated drift should produce a Constitution Update Proposal.]
- [e.g., Accepted new patterns require explicit approval before becoming standards.]
- [e.g., Migration plans should be incremental and module-scoped.]

## Refactor and Drift Handling

- [e.g., P1 drift should become near-term refactor tasks.]
- [e.g., P2 drift may be tracked as scheduled technical debt.]
- [e.g., P3 cleanup is opportunistic and should not block feature delivery.]
