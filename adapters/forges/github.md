# GitHub Forge

Use this forge for repositories hosted on GitHub (`github.com`, and GitHub Enterprise hosts named `github.*` or `*.ghe.com`). Placeholders: `<n>` is the pull-request number; `{owner}` and `{repo}` are filled in by `gh api` from the current repository's remote. A `<... file>` is a temporary file created outside the repository with `mktemp` and deleted after the call.

## Access

- **MCP**: the official GitHub MCP server (`github/github-mcp-server`). Its `pull_request_read` tool covers metadata, diff, files, reviews, review comments, and check runs; review and reply tools cover posting.
- **CLI**: `gh`, authenticated (`gh auth status`). Use `gh api` for REST and GraphQL calls.
- **Permissions**: posting and resolving need write access to pull requests (`pull-requests: write` for fine-grained tokens).

## Command Map

| Canonical Key | GitHub Invocation or Fallback |
|---|---|
| pr-view | MCP pull_request_read (get); CLI `gh pr view <n> --json number,title,body,author,baseRefName,headRefName,headRefOid,state,url,isDraft,files` |
| pr-diff | MCP pull_request_read (get_diff, get_files); CLI `gh pr diff <n> --color never` for the diff and `gh pr diff <n> --name-only` for changed files |
| pr-checkout | In a review worktree, CLI `gh pr checkout <n> --detach` (no local branch is created); on your own branch `gh pr checkout <n>` (refuse if local changes would be lost); fallback `git fetch origin pull/<n>/head` then `git switch --detach FETCH_HEAD` |
| pr-threads | MCP pull_request_read (get_review_comments); CLI `architecture-guard pr threads <n> --json` or `gh api graphql -f query='query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){reviewThreads(first:100){pageInfo{hasNextPage endCursor} nodes{id isResolved isOutdated path line startLine diffSide comments(first:100){nodes{id databaseId author{login} body createdAt}}}}}}}' -F o='{owner}' -F r='{repo}' -F n=<n>`; page with the cursor when hasNextPage is true |
| pr-reviews | MCP pull_request_read (get_reviews); CLI `gh pr view <n> --json reviews,latestReviews,reviewDecision` (each review has author.login, state APPROVED, CHANGES_REQUESTED, COMMENTED, or DISMISSED, body, submittedAt, and commit.oid; latestReviews holds each reviewer's latest verdict and reviewDecision the overall state; latestReviews can omit a comment-only review and has no commit.oid, so read commits from reviews; a reply in a thread can appear as an empty-body COMMENTED review) |
| pr-comments | MCP issue_read (get_comments) on the pull request's number; CLI `gh pr view <n> --json comments` (author.login, body, createdAt, url); these are the conversation comments outside review threads |
| review-post | MCP pending-review tools (create a pending review, add_comment_to_pending_review per inline comment, then submit it as a comment-only review); CLI write the JSON body {"commit_id": head SHA from pr-view, "event": "COMMENT", "body": summary, "comments": [{"path", "line", "side": "RIGHT", "body"}]} to a review file outside the repository, then `gh api -X POST repos/{owner}/{repo}/pulls/<n>/reviews --input <review file>` and delete the file; never use event APPROVE or REQUEST_CHANGES here (approval is review-approve) |
| review-approve | Post the comments and the approval as one review at the head SHA: the review-post JSON body with "event": "APPROVE" and the summary as "body", sent the same way; MCP submit the pending review with event APPROVE. GitHub rejects approving your own pull request |
| thread-reply | MCP add_reply_to_pull_request_comment with the numeric databaseId of a comment in the thread; CLI write the reply text to a reply file outside the repository, then `gh api graphql -f query='mutation($t:ID!,$b:String!){addPullRequestReviewThreadReply(input:{pullRequestReviewThreadId:$t,body:$b}){comment{id}}}' -f t=<thread id> -F b=@<reply file>` (the GraphQL thread id, PRRT_...) and delete the file, or use `architecture-guard pr reply --thread <thread id>` (supports --body, --file <file>, or piped stdin) |
| thread-resolve | MCP pull_request_review_write (resolve_thread); CLI `gh api graphql -f query='mutation($t:ID!){resolveReviewThread(input:{threadId:$t}){thread{id isResolved}}}' -f t=<thread id>`, or use `architecture-guard pr resolve --thread <thread id>` (supports --unresolve) |
| pr-comment | MCP add_issue_comment on the pull request's number; CLI write the comment text to a comment file outside the repository, then `gh pr comment <n> --body-file <comment file>`, or use `architecture-guard pr comment <n>` (supports --body, --file <file>, or piped stdin) |
| checks-status | MCP pull_request_read (get_check_runs); CLI `gh pr checks <n> --json name,state,bucket,link,workflow` (bucket is pass, fail, pending, skipping, or cancel); older gh releases without `--json` (for example 2.45): `gh pr checks <n>` and read the table; a non-zero exit (8 means checks are pending) reports check status, not a command failure |
| current-user | MCP get_me; CLI `gh api user --jq .login`, adding `--hostname <host>` when the remote is not on github.com (compare with the author's login from pr-view) |
| pr-list | MCP list_pull_requests (state open); CLI `gh pr list -R <owner>/<repo>`, or `-R <host>/<owner>/<repo>` when the remote is not on github.com, with `--state open --limit 200 --json number,title,author,isDraft,reviewDecision,baseRefName,headRefName,headRefOid,additions,deletions,statusCheckRollup,createdAt,url` (reviewDecision APPROVED means approved, and it can be empty; if exactly 200 come back, the list may be cut short) |
| pr-merge | Read the base's protection first: `gh api repos/{owner}/{repo}` for `permissions.admin`, `gh api repos/{owner}/{repo}/branches/<base>/protection` (a 404 counts as unprotected only when the token is admin; otherwise treat it as protected), and `gh api repos/{owner}/{repo}/rulesets` for a rule naming the base; any failed or inconclusive read means protected; show the allowed methods (`allow_merge_commit`, `allow_squash_merge`, `allow_rebase_merge`) at the gate and use the one shown and approved (the only allowed one when there is just one); then MCP merge_pull_request with the approved head SHA as `expectedHeadSha` (no force); CLI `gh pr merge <n> --merge`, `--squash`, or `--rebase` to match with `--match-head-commit <approved head SHA>`, never `--admin` and never `--delete-branch`; re-read the checks, reviews, threads, and comments immediately before merging |
| pr-update-branch | MCP update_pull_request_branch; CLI `gh pr update-branch <n>` (the host updates the head from its base; no local rewrite and no force-push) |

## Notes

- Never put review or reply text inside a shell command: it comes from pull-request content and reviewers, and `gh api -F` treats a value starting with `@` as a file to read and converts `true`, `false`, `null`, and integers. Write the text to a temporary file outside the repository and pass it with `--input <file>` or `-F field=@<file>`; delete the file afterwards and never create it in the working tree.
- Ids differ by access path: the MCP reply tool takes a comment's numeric `databaseId`, while the GraphQL mutations take the thread `id` (`PRRT_...`). Use the ids returned by the same access path you post with.
- Inline comments use the file line on the new side (`side: RIGHT`; `LEFT` for deleted lines) and must fall inside a diff hunk, or GitHub rejects the review. Multi-line comments add `start_line` and `start_side`.
- Anchor every review to the current head SHA (`headRefOid`); re-read it right before posting.
- GraphQL connections return at most 100 items per page; follow `pageInfo` for large pull requests.
- GitHub does not allow approving or requesting changes on your own pull request; comment-only reviews always work.
