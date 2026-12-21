# Functional Audit Fixture App

Minimal local application used only to validate the application-wide functional audit workflow.

## Documented behavior

- `GET /` shows a greeting form with a labeled name field and a Greet button.
- `GET /greet?name=<value>` shows `Hello, <name>!` for a non-empty name and `Name is required` with HTTP 400 when the name is empty.
- `GET /api/greet?name=<value>` returns `{ "greeting": "Hello, <name>!" }` or `{ "error": "Name is required" }` with HTTP 400.
- `GET /api/missing-path` returns HTTP 404 with a JSON not-found error.

## Local target

Run `npm start` to serve `http://127.0.0.1:4173` or use the Playwright test in `tests/greet.spec.mjs` for a local-only test run.
