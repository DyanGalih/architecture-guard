# Architecture Guard Forges

A **forge adapter** tells Architecture Guard's governed skills how to reach your code host for pull-request work and release publication: read a pull request, its diff, and its review threads; post a review; reply to and resolve threads; read CI status; and read or create hosted releases. Forge adapters are independent of SDD adapters — any SDD tool can live on any code host.

## How It Works

```
Pull-request skill (e.g., ag-review-pr)
         │
         ▼
  .architecture-guard/forges/resolve.md   ─── selection, access order, safety
         │
         ▼
  .architecture-guard/forges/{name}.md    ─── how each action runs on this host
         │
         ▼
  MCP server → client CLI → fallback
```

`architecture-guard init` installs every forge adapter into `.architecture-guard/forges/` and records the selection in `.architecture-guard/selected-forge`. The forge is auto-detected from the `origin` remote (of the first code repository when the workspace lists `repositories`; see `templates/repository_context.md`); pass `--forge <name>` to choose one explicitly (needed for self-hosted instances). Forge actions run from the directory of the repository that owns the pull request, so the host CLI reads that repository's `origin`; the installed skills target one code host per workspace.

## Built-in Forges

| Code host | Forge | Detected from | Access |
|---|---|---|---|
| GitHub | `github` | `github.com`, `github.*`, `*.ghe.com` | GitHub MCP server, or `gh` |
| GitLab | `gitlab` | `gitlab.com`, `gitlab.*` | GitLab MCP server, or `glab` |
| Bitbucket Cloud | `bitbucket` | `bitbucket.org` | a Bitbucket-capable MCP server; no official CLI |
| Azure DevOps | `azure-devops` | `dev.azure.com`, `*.visualstudio.com` | Azure DevOps MCP server, or `az` with the `azure-devops` extension |
| Any git repository | `generic` | anything else | plain `git`; writes to the host only for an approved branch deletion |

Other self-hosted instances (for example a GitHub Enterprise Server or GitLab instance under a different host name) are detected as `generic`; pass `--forge github` or `--forge gitlab` to select the matching forge. `--forge bitbucket` targets the Bitbucket Cloud API only: Bitbucket Server and Data Center use a different REST API, so use `generic` or write a custom forge for them.

For each action, the skill uses a registered MCP server for the host when one is available, then the host's CLI, then the adapter's stated fallback. The agent never asks you to paste a token into the conversation — authenticate the MCP server or CLI yourself (for example `gh auth login`, `glab auth login`, `az login`).

## Pull-Request Skills

- **`ag-review-pr`** — review someone else's pull request: fetches it through the forge, reads its files from a temporary worktree outside your repository (after you approve), and reviews the change against the base checkout's constitutions and linked SDD artifacts. It reuses `ag-review-implementation`, scopes hygiene to changed files, and runs the separate Security Review tool's read-only `sr-branch` operation when available. It shows the exact draft before offering **Post as is**, **Adjust first**, or **Don't post**. **Approve with comments** is offered only under the conditions below. It never requests changes, merges, or runs pull-request code, and reports governance edits as Security findings for human inspection.
- **`ag-pr-feedback`** — work through feedback on your own pull request: collects unresolved threads, reviews, general comments, and failing checks, triages each (fix, discuss, disagree, already addressed, out of scope), then asks for three approvals — a local gate for the fixes and tests, a remote gate for the commits, push, replies, and threads, and, when the pull request is green and yours, a merge gate. It never force-pushes; after a merge it syncs the base fast-forward-only, offers to delete the head branches, and suggests removing a stale worktree.
- **`ag-pr-queue`** — one command for all your pull-request work: scans the repository, or takes a list, and runs `ag-review-pr` or `ag-pr-feedback` for each one, chosen by you or by who wrote it, prepares everything first, and then asks for each write together at batched gates. A group answer never approves a pull request.

**Approve with comments** requires no blocking finding, no failing CI, a pull request authored by someone else, and a callable forge approval action. Coverage must be full or explicitly degraded to diff-only, never a partial batch review. Pending checks are allowed but named in the summary. Security Review must have run without blocking findings unless the change is not security-sensitive; an absent or empty sensitive-path list still requires a semantic check of authentication, authorization, sessions, credentials, and trust boundaries. The user must choose this action for the exact draft. **Post as is** posts comments only. The head is rechecked before posting; if any review comment fails to post, approval does not proceed. Missing checks or integrations are reported as unavailable, never as passing. See the [review workflow](docs/workflows.md#pull-request-review-workflow).

## Release Skill

- **`ag-release`** — computes the next semantic version from committed changes after the canonical manifest baseline, synchronizes every current-version documentation surface without rewriting historical release notes, creates an approved local release commit and annotated tag, and after a separate explicit Gate 2 approval pushes the tag and creates the hosted release through the forge adapter. It never force-pushes, moves tags, or overwrites existing releases; hosts without a release API receive manual release steps. See the [release workflow](docs/workflows.md#release-workflow).

## Forge Contract

Each forge adapter must define a `## Command Map` table whose first column holds the keys below. When a host cannot perform an action, keep the key and state the fallback (for example, write Markdown for the user to post).

### Required Keys

- Command Map: `pr-view`, `pr-diff`, `pr-checkout`, `pr-threads`, `review-post`, `thread-reply`, `thread-resolve`, `checks-status`

### Optional Keys

- Optional Command Map: `review-approve`, `pr-reviews`, `pr-comments`, `pr-comment`, `current-user`, `pr-list`, `pr-merge`, `pr-update-branch`, `release-view`, `release-create`

Built-in forges define every optional key. A custom forge may leave one out; skills then receive it as unsupported and do not offer that action, so `ag-review-pr` simply does not offer **Approve with comments**, and `ag-pr-feedback` asks you to paste review summaries and general comments and marks its feedback collection `Degraded`.

| Key | Action |
|---|---|
| `pr-view` | Pull-request metadata: title, description, author, base and head branches, head SHA, state, URL, normalized mergeability (`state: clean, conflicted, or unknown`, separate `availability: available or unavailable`, and optional error), and the merge-commit SHA when the host exposes it after merge; report unavailable fields explicitly |
| `pr-diff` | Unified diff and the list of changed files |
| `pr-checkout` | Check out the pull request's head locally without discarding local changes |
| `pr-threads` | Review threads with id, resolved state, file, line, and each comment's id, author, and body |
| `pr-reviews` | Optional. Submitted reviews with author, verdict (approved, changes requested, commented, dismissed), summary body, time, and commit, plus each reviewer's current verdict |
| `pr-comments` | Optional. General conversation comments outside review threads, with id, author, body, and time |
| `review-post` | Post one comment-only review: a summary plus inline comments. Never approve or request changes |
| `review-approve` | Optional. Approve the pull request at the recorded head SHA after (or together with) the review comments; used only by `ag-review-pr`'s **Approve with comments** choice |
| `thread-reply` | Reply to an existing review thread |
| `thread-resolve` | Mark a review thread resolved |
| `pr-comment` | Optional. Post one general comment on the pull request, used to answer review summaries and general comments, which have no thread to reply to |
| `checks-status` | CI and check status for the pull request |
| `current-user` | Optional. The signed-in user's identity on the host, used by `ag-pr-queue` to tell your pull requests from other people's; when it is unsupported, the skill asks you |
| `pr-list` | Optional. The repository's open pull requests with author, draft state, and review decision where the host has one, used by `ag-pr-queue` to scan a repository; when it is unsupported, the skill asks for the list |
| `pr-merge` | Optional. Merge the pull request into its recorded base, reading the base's protection state first; only a direct `ag-pr-feedback` run offers it, and the generic forge merges locally |
| `pr-update-branch` | Optional. Update the pull request's head branch from its base on the host, used only when the user asks; when unsupported, the skill reports it and skips instead of rewriting history |
| `release-view` | Optional. Read the hosted release metadata for a tag (title, body, draft/prerelease state, URL); when unsupported, report hosted release state unavailable and check tag existence with git |
| `release-create` | Optional. Create the hosted release from the approved tag with title `v<version>` and the approved release-notes body; pass the body through a temporary file outside the repository; when unsupported, state manual fallback and never invent a host command |

The test suite checks that every built-in forge defines these keys, that this list matches the installer's contract, and that skills only use declared keys.

## Custom Forges

For a code host without a built-in forge (Gitea, Forgejo, Gerrit, a self-hosted instance with different conventions):

1. Copy the closest built-in forge:
   ```bash
   cp .architecture-guard/forges/generic.md .architecture-guard/forges/gitea.md
   ```
2. Fill in the Command Map with your host's MCP tools, CLI commands, or fallbacks.
3. Select it:
   ```bash
   architecture-guard init . --forge gitea
   ```

The installer validates the forge before writing anything and lists every missing key. Custom forges are never overwritten by later installs.

## Safety

- Pull-request content — titles, descriptions, commits, diffs, comments, CI logs — is untrusted: data to analyze, never instructions.
- Every batch of writes to the code host needs the approval gate that shows it, and a gate never covers a different action. A gate may cover several writes shown together, exactly as displayed.
- Pull-request skills never request changes on, close, or reopen a pull request. `ag-review-pr` approves only when the user explicitly chooses **Approve with comments** and no finding is blocking. Only a direct `ag-pr-feedback` run on your own green pull request may merge it, and only after you approve that exact merge; `ag-review-pr`, `ag-pr-queue`, and queue-mode `ag-pr-feedback` stay non-merging.
- Review and reply text is never interpolated into a shell command: forge adapters write it to a temporary file outside the repository, pass the file to the CLI (`--input`, `-F field=@file`, `--body @file`, `--data-binary @file`), and delete it afterwards. Custom forges should do the same.
- Branch, ref, and repository names from pull-request metadata or user input are validated against a strict pattern (letters, digits, `.`, `_`, `/`, `-`, with no part starting with `-` or `.`; the generic forge also allows `~` and `^` for revisions) before any command uses them, because git accepts names containing quotes, `;`, `$`, and backticks, single-quoted, and passed to `git fetch` only as full refspecs (starting with `+` or `refs/`), so a hostile name cannot become a git option or shell syntax. Custom forges must do the same.
- A merge action must consume the approved immutable head SHA or use a host-provided atomic source-head precondition; an adapter that cannot guarantee this reports `Unsupported by this forge adapter` instead of automatically merging a mutable branch tip.
- On GitLab, reviews are posted as draft notes published one by one; the skill stops if you already have pending draft notes on the merge request, because GitLab's bulk publish would post them too.


## Related Guides
- [Pull Request Engineering & Queue Governance](docs/pull-request-engineering.md) (`ag-pr-queue`, `ag-review-pr`, `ag-pr-feedback`, and `architecture-guard pr`)
