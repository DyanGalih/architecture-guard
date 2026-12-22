# Functional Audit Fixture App

Minimal local application used only to validate the application-wide functional audit workflow.

## Documented behavior

- `GET /` shows a greeting form with a labeled name field and a Greet button.
- `GET /greet?name=<value>` shows `Hello, <name>!` for a non-empty name and `Name is required` with HTTP 400 when the name is empty.
- `GET /api/greet?name=<value>` returns `{ "greeting": "Hello, <name>!" }` or `{ "error": "Name is required" }` with HTTP 400.
- `GET /api/missing-path` returns HTTP 404 with a JSON not-found error.
- `GET /account` shows a sign-in form, or `Signed in` with a Sign out button after signing in.
- `POST /sign-in` accepts the configured code and opens `/account`. A wrong code shows `Code not recognised` with HTTP 401, a body over 1 KB returns HTTP 413, and sign-in returns HTTP 503 when no code is configured.
- `POST /sign-out` ends the session and shows the sign-in form again.

## Local target

Run `npm start` to serve `http://127.0.0.1:4173` or use the Playwright test in `tests/greet.spec.mjs` for a local-only test run.

To watch the tests, run one with a visible browser and a delay in milliseconds, for example `E2E_OBSERVE_SLOWMO=500 npx playwright test tests/greet.spec.mjs --headed`. The delay is refused in CI.

## Signing in by hand

Start the server in your own terminal with a one-off code that you do not use anywhere else. Use at least 12 letters and digits. Typing it at this prompt keeps it out of the screen and shell history:

```bash
read -rs FIXTURE_SIGN_IN_CODE && export FIXTURE_SIGN_IN_CODE && npm start
```

Open `http://127.0.0.1:4173/account` and enter the code yourself. Do not give it to the tester.

## Checking that nothing leaked

After testing, stop the server and run this in the same terminal (Bash or Zsh, with `unzip` installed). Replace the three paths with the test workspace, its evidence folder, and the validation record. It prints only the number of matches; both must be `0`.

```bash
(
  set -o pipefail
  set -- /path/to/workspace /path/to/evidence /path/to/validation-evidence.md
  [ -n "$FIXTURE_SIGN_IN_CODE" ] || { echo 'FIXTURE_SIGN_IN_CODE is not set' >&2; exit 1; }
  command -v unzip >/dev/null || { echo 'unzip is not installed' >&2; exit 1; }
  for location in "$@"; do
    [ -e "$location" ] || { echo "Not found: $location" >&2; exit 1; }
  done
  contents() {
    find -H "$@" -type f ! -name '*.zip' -exec cat {} + || return 1
    find -H "$@" -type f -name '*.zip' -exec sh -c 'for f do unzip -p "$f" || exit 1; done' sh {} + || return 1
    for location in "$@"; do
      [ ! -e "$location/.git" ] || git -C "$location" log --all --reflog -m -p --text --no-color --no-ext-diff --no-textconv || return 1
    done
  }
  count() { { LC_ALL=C grep -ao "$@"; [ $? -le 1 ]; } | wc -l; }
  contents "$@" >/dev/null || { echo 'Search incomplete: some content could not be read' >&2; exit 1; }
  uuid='[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}'
  code=$(contents "$@" | count -F -f <(printf '%s\n' "$FIXTURE_SIGN_IN_CODE")) &&
    session=$(contents "$@" | LC_ALL=C tr '\n' ' ' | count -E "fixture_session.{0,60}$uuid") ||
    { echo 'Search failed: no result' >&2; exit 1; }
  printf 'code matches: %s\nsession matches: %s\n' "$code" "$session"
)
```

The search reads plain files, zip archives such as Playwright traces, and the Git history of each location that is a repository. It stops when something cannot be read. It cannot read text inside screenshots or videos, an archive embedded in an HTML report, a zip archive that exists only in Git history, or a file that was staged but never committed. It does not follow links inside a location or search the history of a repository nested in it, and it does not cover the conversation with the tester.
