# Fixture: over-built specification

- **Seeded defect**: the specification adds a cache that no story or acceptance criterion asks for.
- **Expected layer**: `plan` (Layer Critique check: a requirement with no acceptance criterion asking for it), class `over-building`.

## Story

As a reader, I want to see the ten most recent articles on the home page, so that I find new content quickly.

Acceptance criteria:
1. The home page lists the ten most recent published articles, newest first.

## Specification (seeded)

### Requirement: Recent articles
The home page MUST list the ten most recent published articles, newest first.

### Requirement: Article cache
The system MUST cache the article list in a distributed cache with a five-minute expiry and invalidate it on every publish.
