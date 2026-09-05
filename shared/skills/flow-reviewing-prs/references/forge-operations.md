# Forge operations for pull request review

All commands are read-only until the approved publication call. Run them from
the base repository. Keep generated metadata, summaries, inline-comment arrays,
and payloads under one temporary packet directory created by:

```bash
packet_dir=$(mktemp -d "${TMPDIR:-/tmp}/flow-pr-packet.XXXXXX")
```

Set `pr` to the user-supplied pull request URL or number. Set `number` from the
resolved metadata, never by parsing free text.

## Detect the forge and authenticate

Read [`forge-auth.md`](forge-auth.md) for remote detection, the per-forge
command-line interface, account resolution, and the credential rule. The
receiving workflow reads the same file.

## GitHub packet

```bash
base_repo=$(gh repo view --json nameWithOwner --jq .nameWithOwner)
base_owner=${base_repo%/*}
base_name=${base_repo#*/}
reviewer_login=$(gh api user --jq .login)
gh pr view "$pr" --json \
  number,url,title,body,author,baseRefName,baseRefOid,headRefName,headRefOid,\
headRepository,headRepositoryOwner,isCrossRepository,reviewDecision \
  > "$packet_dir/pr.json"
number=$(jq -r .number "$packet_dir/pr.json")
pr_author=$(jq -r .author.login "$packet_dir/pr.json")
head_oid=$(jq -r .headRefOid "$packet_dir/pr.json")
base_oid=$(jq -r .baseRefOid "$packet_dir/pr.json")
head_branch=$(jq -r .headRefName "$packet_dir/pr.json")
head_repo=$(jq -r .headRepository.nameWithOwner "$packet_dir/pr.json")
head_clone_url="https://github.com/$head_repo.git"
for resource in commits files; do
  gh api --paginate --slurp \
    "repos/$base_repo/pulls/$number/$resource?per_page=100" | jq '[.[][]]' \
    > "$packet_dir/$resource.json"
done
gh api --paginate --slurp \
  "repos/$base_repo/issues/$number/comments?per_page=100" | jq '[.[][]]' \
  > "$packet_dir/issue-comments.json"
gh api --paginate --slurp \
  "repos/$base_repo/pulls/$number/reviews?per_page=100" | jq '[.[][]]' \
  > "$packet_dir/reviews.json"
gh api --paginate --slurp \
  "repos/$base_repo/pulls/$number/comments?per_page=100" | jq '[.[][]]' \
  > "$packet_dir/review-comments.json"
gh api graphql --paginate --slurp \
  -F owner="$base_owner" -F name="$base_name" -F number="$number" \
  -f query='query($owner:String!,$name:String!,$number:Int!,$endCursor:String) {
    repository(owner:$owner,name:$name) { pullRequest(number:$number) {
      reviewThreads(first:100,after:$endCursor) {
        nodes { isResolved comments(first:1) { nodes { databaseId } } }
        pageInfo { hasNextPage endCursor }
      }
    } }
  }' > "$packet_dir/review-threads-pages.json"
jq '[.[] | .data.repository.pullRequest.reviewThreads.nodes[] |
  select(.isResolved == false) | .comments.nodes[0].databaseId]' \
  "$packet_dir/review-threads-pages.json" \
  > "$packet_dir/unresolved-thread-roots.json"
gh pr checks "$pr" --required \
  --json name,state,bucket,description,link,workflow \
  > "$packet_dir/required-checks.json"
```

Read `headRefOid` as the authoritative head. `author.login`, not
`headRepositoryOwner.login`, identifies the pull request author. The latest
submitted review by `reviewer_login` supplies its `commit_id`, body, and review
identifier for re-review. Combine that review with its inline comments; use the
GraphQL thread roots to retain unresolved conversations. Other reviewers'
findings remain context until independently verified. `gh pr checks` exits 8
while checks are pending, but exits 1 both when a required check fails and when
the branch has no required checks at all, so the exit code alone cannot decide
the verdict — read the output. A branch with no required checks reports `no
required checks reported` and leaves the output file empty rather than `[]`, so
guard `jq` against an empty file. A failing required check is `Important`; no
configured required checks satisfies the check condition.

## Forgejo packet

Resolve `collector` to the absolute path of
`../scripts/collect-forgejo-context.sh` beside this reference. Keep the current
working directory at the base repository so `tea` resolves `{owner}` and
`{repo}`, then run:

```bash
bash "$collector" "$number" "$packet_dir"
reviewer_login=$(jq -r '.login' "$packet_dir/reviewer.json")
pr_author=$(jq -r '.user.login' "$packet_dir/pr.json")
head_oid=$(jq -r '.head.sha' "$packet_dir/pr.json")
base_oid=$(jq -r '.base.sha' "$packet_dir/pr.json")
head_branch=$(jq -r '.head.ref' "$packet_dir/pr.json")
head_clone_url=$(jq -r '.head.repo.clone_url' "$packet_dir/pr.json")
```

The collector pages only pull commits, pull files, pull reviews, and combined
commit status. It requests issue comments, each review's comments, and
`branch_protections` exactly once. `statuses.json` contains every status page;
match the applicable protection rule's enabled `status_check_contexts` against
that complete array. If the protection rule cannot be proved, required checks
are unavailable and the verdict can only be comment.

`previous-review-context.json` selects only `APPROVED`, `REQUEST_CHANGES`, or
`COMMENT` records from `reviewer_login`; later `PENDING` and `REQUEST_REVIEW`
records do not replace the submitted verdict. Forgejo thread resolution is
unknown because review comments expose no thread identifier. Preserve all
comments from the selected review and recheck every prior finding, including a
finding whose root appears resolved. Other reviewers' comments remain context
until independently verified.

A nonzero collector exit means the review packet is incomplete. Retain its
diagnostic files, post no formal verdict, and never guess around a malformed or
non-progressing response.

## Exact-head worktree

Set `head_oid` from forge metadata, not local Git. Both base forges normally
publish `refs/pull/$number/head`, including for fork pull requests. Use that
canonical base-repository ref first. If it is not advertised, fetch the named
head branch directly from the head repository clone URL; never add a persistent
temporary remote.

```bash
canonical_head_ref="refs/pull/$number/head"
review_ref="refs/flow-review/pr-$number"
# $review_dir is the worktree the user created for this pull request.
# Never created here, never removed here. Verify it before touching
# it, as flow-workspace does: a hard reset into the wrong tree
# detaches it and destroys the work there, and both equality proofs
# below would still pass. The standalone unset guard is deliberate
# redundancy at a destructive step: the cd -- ... && pwd line already
# refuses unset, empty and missing on its own - verified - but this
# one names the variable before anything runs. The intermediates carry
# the same guard: run genuinely line-by-line they do not survive
# between calls, and `test "" != ""` would then fire the main-checkout
# refusal for a perfectly valid worktree.
: "${review_dir:?review worktree path not set}"
review_dir=$(cd -- "${review_dir:?}" && pwd) ||
  { echo "review worktree path is unset or missing" >&2; exit 1; }
wt_git=$(git -C "${review_dir:?}" \
  rev-parse --path-format=absolute --git-dir)
wt_common=$(git -C "${review_dir:?}" \
  rev-parse --path-format=absolute --git-common-dir)
repo_git=$(git rev-parse --path-format=absolute --git-dir)
repo_common=$(git rev-parse --path-format=absolute --git-common-dir)
test "${wt_git:?}" != "${wt_common:?}" ||
  { echo "$review_dir is a main checkout, not a worktree" >&2; exit 1; }
test "${wt_common:?}" = "${repo_common:?}" ||
  { echo "$review_dir belongs to another repository" >&2; exit 1; }
test "${wt_git:?}" != "${repo_git:?}" ||
  { echo "$review_dir is the worktree this session runs in" >&2; exit 1; }
git fetch --prune origin
git update-ref -d "$review_ref"
if git ls-remote --exit-code origin "$canonical_head_ref" >/dev/null 2>&1; then
  git fetch origin "+$canonical_head_ref:$review_ref"
else
  case "$head_clone_url" in
    https://github.com/*|https://git.fiatcode.dev/*) ;;
    *) echo "unsafe or missing head clone URL" >&2; exit 1 ;;
  esac
  git fetch "$head_clone_url" "+refs/heads/$head_branch:$review_ref"
fi
test "$(git rev-parse "$review_ref")" = "$head_oid"
test -z "$(git -C "${review_dir:?}" status --porcelain)" ||
  { echo "review worktree is dirty; stop and ask the user" >&2; exit 1; }
# The reset is chained to the switch on purpose. Unchained, a failed
# switch leaves the worktree on its branch and the reset then moves
# that branch, while both equality proofs still pass.
git -C "${review_dir:?}" switch --detach "$review_ref" &&
  git -C "${review_dir:?}" reset --hard "$head_oid"
test "$(git -C "${review_dir:?}" rev-parse HEAD)" = "$head_oid"
merge_base=$(git -C "${review_dir:?}" merge-base "$base_oid" "$head_oid")
git -C "${review_dir:?}" diff --find-renames --stat "$merge_base..$head_oid" \
  > "$packet_dir/full.stat"
git -C "${review_dir:?}" diff --find-renames -U10 "$merge_base..$head_oid" \
  > "$packet_dir/full.diff"
```

Only after both equality checks may code be read. The probe resolves
`$review_dir` to an absolute path before any git call, so a nonexistent path
refuses with its own reason and a relative one still satisfies the `pwd` check
every specialist runs. The direct clone URL fallback creates no remote
configuration, so cleanup still removes only the custom ref and the packet
directory. For re-review, also compare the prior reviewed tree to `head_oid`;
this remains valid after a force-push. If the prior object is absent locally,
fetch it from the validated head repository before comparing; failure to
recover it makes the re-review lens incomplete.

Cleanup after a declined draft or successful publication, once no specialist is
using the worktree:

```bash
git update-ref -d "$review_ref"
rm -rf -- "${packet_dir:?packet directory not set}"
```

The review worktree is the user's: report `$review_dir` as free to
remove and delete nothing there.

## Publication payloads

Create the publication files under the packet directory:

```bash
summary_file="$packet_dir/summary.md"
inline_file="$packet_dir/inline.json"
payload_file="$packet_dir/review.json"
```

Write `[]` to `inline_file` when the inline heuristic does not apply. GitHub
inline entries contain `path`, `body`, `line` for the head-file line, and
`side` set to `RIGHT` for a head line or `LEFT` for a deleted line; a range adds
`start_line` and `start_side`. The diff-relative `position` is deprecated in
favor of `line` and `side`, so never emit it. Forgejo entries contain `path`,
`body`, `new_position` for a head line or `old_position` for a deleted line, and
`extra_lines_count`.

Event mapping:

| Verdict | GitHub event | Forgejo event |
| --- | --- | --- |
| approve | `APPROVE` | `APPROVED` |
| request changes | `REQUEST_CHANGES` | `REQUEST_CHANGES` |
| comment | `COMMENT` | `COMMENT` |

Build the GitHub payload:

```bash
jq -n --arg commit_id "$head_oid" --rawfile body "$summary_file" \
  --arg event "$github_event" --slurpfile comments "$inline_file" \
  '{commit_id:$commit_id,body:$body,event:$event,comments:$comments[0]}' \
  > "$payload_file"
```

Build the Forgejo payload with the same command and `$forgejo_event`; its inline
array uses Forgejo's position fields.

Before showing the draft, compare `reviewer_login` with `pr_author`. Equality
forces the formal action to comment because both forges forbid approving or
requesting changes on one's own pull request. Show the user the exact summary,
action, and inline array. After approval, perform the second head check against
fresh forge metadata. A mismatch posts nothing and restarts the review at the
new head.

Validate every inline anchor against the current diff, then submit one
batched review:

```bash
gh api -X POST "repos/$base_repo/pulls/$number/reviews" \
  -H "X-GitHub-Api-Version: 2026-03-10" --input "$payload_file"
tea api -X POST "/repos/{owner}/{repo}/pulls/$number/reviews" \
  --data "@$payload_file"
```

Run only the command for the detected forge. Both endpoints bind the review to
`commit_id` and accept summary plus inline comments. Validate first because a
server may leave partial pending comments when a batched call fails. Report the
exact response and never retry blindly after any partial write.

Verified against GitHub CLI 2.92.0, the live GitHub REST API version list
(`2026-03-10` is the most recent supported), and the current pull request review
documentation; and against `tea` 0.14.1 plus the literal Forgejo 16.0.2 routes,
response structs, and review implementation on 2026-08-22.
