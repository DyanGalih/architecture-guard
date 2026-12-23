# Generic Git Forge

Use this forge for any git repository without a supported code-host integration. It works from plain `git` and writes to the host only for an approved branch deletion; every other write action produces Markdown for the user to post manually.

## Inputs

Ask the user for the base ref and head ref of the change under review (for example `origin/main` and `feature/x`) when they are not given. Fetch them first with `git fetch` if they are remote refs. Refs are user input that reaches shell commands: before using one, confirm it matches `^[A-Za-z0-9._/~^-]+$` and does not start with `-`; otherwise stop and ask for another form of the same ref, such as its commit SHA. Git accepts ref names with quotes, `;`, `$`, and backticks, so quoting alone is not enough. Single-quote every ref in the commands below.

Files are named after the refs: `<slug>` is `<base>..<head>` with every `/` replaced by `-` (for example `origin-main..feature-x`), so a ref name never creates nested directories.

## Command Map

| Canonical Key | Generic Git Invocation or Fallback |
|---|---|
| pr-view | No pull-request metadata; record the user-provided base ref, head ref, `git log --format='%h %an %s' '<base>..<head>'`, and `git rev-parse '<head>'` as the head SHA; normalized mergeability is `state: unknown, availability: unavailable` because no hosted PR metadata exists; a hosted PR number, state, and merge-commit SHA are `Unavailable` (never guess them) |
| pr-diff | `git diff '<base>...<head>'` for the unified diff and `git diff --name-status '<base>...<head>'` for changed files (three-dot: changes on head since the merge-base) |
| pr-checkout | Inside a review worktree `git switch --detach '<head>'`, or create one with `git worktree add --detach '<dir>' '<head>'` to keep the current checkout; never discard local changes |
| pr-threads | No hosted threads; ask the user to paste or export the review comments, then treat each comment as a thread keyed by file and line |
| pr-reviews | No hosted reviews; ask the user to paste each reviewer's summary and verdict (approved, changes requested, or comment) |
| pr-comments | No hosted comments; ask the user to paste the general comments outside review threads |
| review-post | Unsupported; write the approved review to `.architecture-guard/reviews/<slug>.md` (summary plus `path:line` comments) for the user to post |
| review-approve | Unsupported; after the review file is written, tell the user to approve on the host |
| thread-reply | Unsupported; write the approved replies to `.architecture-guard/reviews/<slug>-replies.md`, one section per thread, for the user to post |
| thread-resolve | Unsupported; list the threads the user chose to resolve in the replies file so they can resolve them on the host |
| pr-comment | Unsupported; add the approved comment to `.architecture-guard/reviews/<slug>-replies.md` under a General section for the user to post |
| checks-status | Unsupported; ask the user for CI status. Running tests executes the change's code: only for your own change and only after the user approves; never when reviewing someone else's change |
| current-user | Unsupported; plain git has no signed-in identity and `git config user.name` does not prove authorship, so ask the user |
| pr-list | Unsupported; plain git has no list of pull requests, so ask the user for the refs |
| pr-merge | Local merge only: fetch the head refspec, verify `git rev-parse 'refs/remotes/<remote>/<head>'` equals the approved head SHA, derive the local base branch by stripping the remote prefix from the recorded base and confirm it with `git rev-parse --verify 'refs/heads/<base>'`, `git switch '<base>'`, then `git merge --no-edit '<approved head SHA>'`; stop on a mismatch; `<remote>` is the repository owner's `origin` remote; no host write, no protection metadata (so the base counts as protected and needs explicit confirmation), and no force |
| pr-update-branch | Unsupported; plain git has no host-side branch update, so report `Unsupported by this forge adapter` and never rewrite the branch locally |
| release-view | Plain git has no hosted release metadata; check tag existence with `git ls-remote --tags origin refs/tags/<tag>` and treat hosted release state as unavailable |
| release-create | Unsupported; plain git has no host release action, so after the approved tag push present the exact release title and notes for manual publication and do not invent a host command |
