# Receiving Pull Request Reviews Skill Implementation Plan

> Execute with flow-executing-plans, task by task.

**Goal:** Add a concise `flow-receiving-pr-reviews` skill that collects every channel of feedback on the user's own pull request, re-anchors it to the current head, triages each finding by evidence or authority, fixes through `flow-tdd`, and answers each reviewer behind two approval gates.
**Spec:** `docs/flow/specs/2026-08-22-receiving-pr-reviews-design.md`

## Global constraints

- The authenticated account must be the pull request author. Reviewer work belongs to `flow-reviewing-prs`.
- The author's branch is never reset, force-pushed, or discarded. Fetch and compare only.
- No file changes before the triage gate. No forge writes before the reply gate.
- Every finding receives exactly one of `fix`, `disproved`, `deferred`, or `needs clarification`. None is dropped.
- A factual claim is settled by evidence regardless of source. A judgment call defaults to maintainer authority. Bot findings carry no authority.
- Each finding is judged against the current head, never against the commit the review was written on.
- Fixes run through `flow-tdd`, one finding or coherent group per commit, and each reply cites its commit.
- Replies are short plain prose, with no bold-heavy formatting and no multi-option menus.
- Forgejo exposes no thread identifier and no thread-resolution endpoint. The skill must never claim otherwise.
- The remote head is queried again immediately before posting; a moved head invalidates the drafted replies.
- Successful rounds invoke `journal-update` without a separate request.
- Every `flow-*` `SKILL.md` stays within 120 lines.
- `tests/run.sh` discovers suites by glob; no test wiring is needed for a new `*.test.mjs` file.

## Verified forge facts

Confirmed on 2026-08-22 against the live Forgejo 16.0.2 OpenAPI description, the literal `v16.0.2` source, `gh` 2.92.0, and live GitHub GraphQL introspection. Do not re-derive these from memory; if a command fails, re-verify rather than guessing.

- GitHub `PullRequestReviewThread` exposes `id`, `isResolved`, `isOutdated`, `path`, `line`, `comments`, and `resolvedBy`.
- GitHub `AddPullRequestReviewThreadReplyInput` requires `pullRequestReviewThreadId` (non-null `ID`) and `body` (non-null `String`).
- GitHub `ResolveReviewThreadInput` takes `threadId`.
- `gh pr edit` accepts `--add-reviewer`.
- Forgejo has no thread or resolution endpoint of any kind.
- Forgejo `POST /repos/{owner}/{repo}/issues/{index}/comments` takes a body object whose properties are `body` and `updated_at`.
- Forgejo `POST /repos/{owner}/{repo}/pulls/{index}/requested_reviewers` takes `reviewers` and `team_reviewers`, both arrays.

---

### Task 1: Extract the shared forge authentication reference

The detection and authentication block is needed by both skills. Extract it so a future fix lands in both at once.

**Files:**

- Create: `shared/skills/flow-reviewing-prs/references/forge-auth.md`
- Modify: `shared/skills/flow-reviewing-prs/references/forge-operations.md`
- Modify: `tests/flow-reviewing-prs.test.mjs`

- [x] Write the failing test. In `tests/flow-reviewing-prs.test.mjs`, add these declarations immediately after the existing `const forge = load(forgePath);` line:

```js
const authPath = path.join(
	skillsDir,
	"flow-reviewing-prs/references/forge-auth.md",
);
const forgeAuth = load(authPath);
```

Then add this block immediately before the final `console.log`:

```js
check("forge auth reference exists", forgeAuth.length > 0);
for (const phrase of [
	"github.com",
	"git.fiatcode.dev",
	"gh auth status",
	"gh api user",
	"tea login list --output json",
	"tea api /user",
	"never read, print, or copy a token",
])
	check(`forge auth contains ${phrase}`, has(forgeAuth, phrase));
check(
	"forge operations link the shared auth reference",
	has(forge, "forge-auth.md"),
);
check(
	"forge operations no longer inline the credential rule",
	!has(forge, "gh auth status"),
);
```

- [x] Run `node tests/flow-reviewing-prs.test.mjs`. Confirm it fails because `forge-auth.md` does not exist and `forge-operations.md` still inlines `gh auth status`.

- [x] Create `shared/skills/flow-reviewing-prs/references/forge-auth.md` with exactly this content:

````markdown
# Forge detection and authentication

Shared by the pull request reviewing and receiving workflows. Run these from the
base repository.

```bash
remote_url=$(git remote get-url origin)
```

- `github.com` uses `gh`. Run `gh auth status` and obtain the account with
  `gh api user --jq .login`.
- `git.fiatcode.dev` uses `tea`. Confirm its login with
  `tea login list --output json` and obtain the account with
  `tea api /user | jq -r .login`.
- A missing, unsupported, or ambiguous remote stops the workflow.

The API helpers use stored credentials. Never read, print, or copy a token into
a command.

Verified against GitHub CLI 2.92.0 and `tea` 0.14.1 on 2026-08-22.
````

- [x] In `shared/skills/flow-reviewing-prs/references/forge-operations.md`, replace the whole `## Detect the forge and authenticate` section — from that heading through the line `a command.` and its trailing blank line, stopping before `## GitHub packet` — with:

```markdown
## Detect the forge and authenticate

Read [`forge-auth.md`](forge-auth.md) for remote detection, the per-forge
command-line interface, account resolution, and the credential rule. The
receiving workflow reads the same file.
```

- [x] Run `node tests/flow-reviewing-prs.test.mjs`. Confirm every check passes.
- [x] Run `node tests/skills-content-guard.test.mjs` and `bash tests/run.sh`. Confirm both pass.
- [x] Commit exactly:

```bash
git add shared/skills/flow-reviewing-prs/references/forge-auth.md \
  shared/skills/flow-reviewing-prs/references/forge-operations.md \
  tests/flow-reviewing-prs.test.mjs
git commit -m "refactor: share forge authentication between review skills"
```

---

### Task 2: Add the author operations reference

**Files:**

- Create: `tests/flow-receiving-pr-reviews.test.mjs`
- Create: `shared/skills/flow-receiving-pr-reviews/references/author-operations.md`
- Create symlink: `shared/skills/flow-receiving-pr-reviews/references/forge-auth.md`

**Interfaces:**

- Consumes: `shared/skills/flow-reviewing-prs/references/forge-auth.md` from Task 1, and `shared/skills/flow-reviewing-prs/scripts/collect-forgejo-context.sh` unchanged.
- Produces: `tests/flow-receiving-pr-reviews.test.mjs` with the helpers `check(name, cond)`, `load(file)`, `has(text, phrase)` and the constant `skillsDir`, all extended by Task 3.

- [x] Write the failing test by creating `tests/flow-receiving-pr-reviews.test.mjs` with this content:

```js
// Structural contracts for flow-receiving-pr-reviews and its references.
// Dependency-free. Run: node tests/flow-receiving-pr-reviews.test.mjs
import { existsSync, lstatSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const skillsDir = path.resolve(here, "../shared/skills");

let n = 0;
let fails = 0;
function check(name, cond) {
	n++;
	if (cond) console.log(`ok   - ${name}`);
	else {
		fails++;
		console.log(`FAIL - ${name}`);
	}
}

function load(file) {
	return existsSync(file) ? readFileSync(file, "utf8") : "";
}

function has(text, phrase) {
	const flat = text.replace(/\s+/g, " ").toLowerCase();
	return flat.includes(phrase.toLowerCase());
}

const authorPath = path.join(
	skillsDir,
	"flow-receiving-pr-reviews/references/author-operations.md",
);
const author = load(authorPath);

const linkedAuthPath = path.join(
	skillsDir,
	"flow-receiving-pr-reviews/references/forge-auth.md",
);
const sharedAuthPath = path.join(
	skillsDir,
	"flow-reviewing-prs/references/forge-auth.md",
);

check("author operations reference exists", author.length > 0);
check(
	"shared auth reference is symlinked, not copied",
	existsSync(linkedAuthPath) && lstatSync(linkedAuthPath).isSymbolicLink(),
);
check(
	"the symlink resolves to the reviewing skill's auth reference",
	existsSync(linkedAuthPath) &&
		existsSync(sharedAuthPath) &&
		realpathSync(linkedAuthPath) === realpathSync(sharedAuthPath),
);

for (const phrase of [
	"forge-auth.md",
	"pull request author",
	"git fetch --prune",
	"never reset",
	"gh pr view",
	"headRefOid",
	"reviewThreads",
	"isResolved",
	"isOutdated",
	"addPullRequestReviewThreadReply",
	"pullRequestReviewThreadId",
	"resolveReviewThread",
	"threadId",
	"gh pr edit",
	"--add-reviewer",
	"gh pr checks",
	"collect-forgejo-context.sh",
	"previous-review-context.json",
	"no thread identifier",
	"issues/$number/comments",
	"requested_reviewers",
	"team_reviewers",
	"second head check",
	"never retry blindly",
])
	check(`author operations contain ${phrase}`, has(author, phrase));

check(
	"author operations never reset the author's branch",
	!has(author, "reset --hard"),
);
check(
	"author operations claim no Forgejo thread resolution",
	!/forgejo[^.]*resolve(s|d)? (a |the )?thread/i.test(
		author.replace(/\s+/g, " "),
	),
);

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
```

- [x] Run `node tests/flow-receiving-pr-reviews.test.mjs`. Confirm it fails because the reference and the symlink do not exist.

- [x] Create the directory and the symlink:

```bash
mkdir -p shared/skills/flow-receiving-pr-reviews/references
ln -s ../../flow-reviewing-prs/references/forge-auth.md \
  shared/skills/flow-receiving-pr-reviews/references/forge-auth.md
```

- [x] Create `shared/skills/flow-receiving-pr-reviews/references/author-operations.md` with exactly this content:

````markdown
# Author operations for pull request review rounds

Every command is read-only until the approved reply. Run them from the base
repository. Read [`forge-auth.md`](forge-auth.md) first for remote detection and
authentication.

Set `pr` to the user-supplied pull request URL or number. Set `number` from the
resolved metadata, never by parsing free text. Keep collected metadata under one
temporary packet directory:

```bash
packet_dir=$(mktemp -d "${TMPDIR:-/tmp}/flow-pr-feedback.XXXXXX")
```

## Confirm authorship and branch state

The authenticated account must be the pull request author. If it is not, this is
reviewer work: stop and read `flow-reviewing-prs`.

Fetch and compare. Never reset, force-push, or discard local work to resolve a
difference — the author's uncommitted changes exist nowhere else.

```bash
git fetch --prune origin
local_head=$(git rev-parse HEAD)
```

A `local_head` that differs from the forge-reported head stops the workflow and
goes to the user.

## GitHub feedback packet

```bash
base_repo=$(gh repo view --json nameWithOwner --jq .nameWithOwner)
account=$(gh api user --jq .login)
gh pr view "$pr" --json \
  number,url,title,body,author,baseRefName,baseRefOid,headRefName,headRefOid,\
reviewDecision > "$packet_dir/pr.json"
number=$(jq -r .number "$packet_dir/pr.json")
head_oid=$(jq -r .headRefOid "$packet_dir/pr.json")
test "$(jq -r .author.login "$packet_dir/pr.json")" = "$account"
for resource in reviews comments; do
  gh api --paginate --slurp \
    "repos/$base_repo/pulls/$number/$resource?per_page=100" | jq '[.[][]]' \
    > "$packet_dir/pull-$resource.json"
done
gh api --paginate --slurp \
  "repos/$base_repo/issues/$number/comments?per_page=100" | jq '[.[][]]' \
  > "$packet_dir/issue-comments.json"
gh pr checks "$pr" --json name,state,bucket,description,link,workflow \
  > "$packet_dir/checks.json" || true
gh api graphql --paginate --slurp \
  -F owner="${base_repo%/*}" -F name="${base_repo#*/}" -F number="$number" \
  -f query='query($owner:String!,$name:String!,$number:Int!,$endCursor:String) {
    repository(owner:$owner,name:$name) { pullRequest(number:$number) {
      reviewThreads(first:100,after:$endCursor) {
        nodes { id isResolved isOutdated path line
          comments(first:100) { nodes { databaseId body author { login } } } }
        pageInfo { hasNextPage endCursor }
      }
    } }
  }' > "$packet_dir/thread-pages.json"
jq '[.[] | .data.repository.pullRequest.reviewThreads.nodes[]]' \
  "$packet_dir/thread-pages.json" > "$packet_dir/threads.json"
```

`gh pr checks` exits 8 while checks are pending, which is why the call tolerates
a nonzero status; read the state from the file rather than the exit code. Unlike
the reviewing workflow, collect all checks, not only required ones. Each thread
carries the `id` needed to reply and to resolve.

## Forgejo feedback packet

Resolve `collector` to the absolute path of
`../../flow-reviewing-prs/scripts/collect-forgejo-context.sh`. Keep the current
working directory at the base repository so `tea` resolves `{owner}` and
`{repo}`, then run:

```bash
bash "$collector" "$number" "$packet_dir"
account=$(jq -r '.login' "$packet_dir/reviewer.json")
head_oid=$(jq -r '.head.sha' "$packet_dir/pr.json")
test "$(jq -r '.user.login' "$packet_dir/pr.json")" = "$account"
```

The collector's `reviewer.json` holds the authenticated account, which on this
side is the pull request author; use it to tell the user's own prior replies
apart from reviewer comments. Ignore `previous-review-context.json` — it selects
the authenticated account's own latest verdict, which is a reviewer-side
product. Take reviews from `reviews.json`, inline comments from
`all-review-comments.json`, plain comments from `issue-comments.json`, and check
results from `statuses.json`.

## Re-anchor each finding to the current head

A finding is judged against `head_oid`, never against the commit its review was
written on.

```bash
git diff --find-renames "$review_commit".."$head_oid" -- "$finding_path"
```

An empty diff means the cited code is unchanged and the finding still applies. A
diff that answers the concern makes the finding already addressed. A path absent
at `head_oid` with no successor makes it obsolete. The last two still need a
reply.

## Replying

GitHub has a per-thread reply and a resolution mutation. Reply first, then
resolve only threads that were fixed, accepted as disproved, or obsolete.

```bash
gh api graphql -f threadId="$thread_id" -f body="$reply_body" \
  -f query='mutation($threadId:ID!,$body:String!) {
    addPullRequestReviewThreadReply(
      input:{pullRequestReviewThreadId:$threadId, body:$body}
    ) { comment { url } }
  }'
gh api graphql -f threadId="$thread_id" \
  -f query='mutation($threadId:ID!) {
    resolveReviewThread(input:{threadId:$threadId}) {
      thread { id isResolved }
    }
  }'
gh pr edit "$number" --add-reviewer "$reviewer_login"
```

Forgejo has no per-thread reply and no resolution endpoint, because a review
comment carries no thread identifier. Post one consolidated comment that walks
the findings by `file:line`, then re-request review.

```bash
jq -n --rawfile body "$packet_dir/response.md" '{body:$body}' \
  > "$packet_dir/response.json"
tea api -X POST "/repos/{owner}/{repo}/issues/$number/comments" \
  --data "@$packet_dir/response.json"
jq -n --arg login "$reviewer_login" '{reviewers:[$login]}' \
  > "$packet_dir/reviewers.json"
tea api -X POST "/repos/{owner}/{repo}/pulls/$number/requested_reviewers" \
  --data "@$packet_dir/reviewers.json"
```

`requested_reviewers` also accepts `team_reviewers` for a team request.

## Before and after posting

Perform the second head check immediately before the first write: re-read the
head from the forge and compare it with `head_oid`. A mismatch posts nothing and
rebuilds the packet at the new head.

If any write partially succeeds, report exactly what was posted, stop, and never
retry blindly. Remove the packet directory once the round is reported:

```bash
rm -rf -- "${packet_dir:?packet directory not set}"
```

Verified against GitHub CLI 2.92.0 with live GraphQL schema introspection, and
against `tea` 0.14.1 plus the literal Forgejo 16.0.2 routes and response structs
on 2026-08-22.
````

- [x] Run `node tests/flow-receiving-pr-reviews.test.mjs`. Confirm every check passes.
- [x] Run `node tests/skills-content-guard.test.mjs`. Confirm it passes and that the symlinked `forge-auth.md` is scanned once at its real path.
- [x] Run `bash tests/run.sh`. Confirm the full suite passes.
- [x] Commit exactly:

```bash
git add tests/flow-receiving-pr-reviews.test.mjs \
  shared/skills/flow-receiving-pr-reviews/references
git commit -m "feat: document author-side pull request operations"
```

---

### Task 3: Add and register the receiving orchestrator

**Files:**

- Modify: `tests/flow-skills.test.mjs`
- Modify: `tests/flow-receiving-pr-reviews.test.mjs`
- Modify: `tests/flow-reviewing-prs.test.mjs`
- Modify: `shared/skills/flow-using-skills/SKILL.md`
- Modify: `shared/skills/flow-reviewing-prs/SKILL.md`
- Create: `shared/skills/flow-receiving-pr-reviews/SKILL.md`

**Interfaces:**

- Consumes: the helpers and `skillsDir` constant defined in `tests/flow-receiving-pr-reviews.test.mjs` by Task 2, and both references created there.

- [x] Write the failing tests. In `tests/flow-skills.test.mjs`, add `"flow-receiving-pr-reviews"` to the required phrases for `flow-using-skills`, immediately after the existing `"flow-reviewing-prs",` entry. Then add this `EXPECTED` entry immediately before the `"flow-finishing": [` line:

```js
	"flow-receiving-pr-reviews": [
		"pull request author",
		"factual claim",
		"judgment call",
		"needs clarification",
		"flow-tdd",
		"journal-update",
	],
```

- [x] In `tests/flow-reviewing-prs.test.mjs`, add this check immediately before the final `console.log`:

```js
check(
	"review skill points retrieval at the receiving skill",
	has(skill, "flow-receiving-pr-reviews"),
);
```

- [x] In `tests/flow-receiving-pr-reviews.test.mjs`, add these declarations immediately after the existing `const author = load(authorPath);` line:

```js
const skillPath = path.join(
	skillsDir,
	"flow-receiving-pr-reviews/SKILL.md",
);
const usingPath = path.join(skillsDir, "flow-using-skills/SKILL.md");
const skill = load(skillPath);
const usingSkills = load(usingPath);
```

Then add this block immediately before the final `console.log`:

```js
check("receiving skill exists", skill.length > 0);
check(
	"receiving skill stays within 120 lines",
	skill.split("\n").length <= 120,
);
check(
	"receiving skill frontmatter name matches",
	has(skill, "name: flow-receiving-pr-reviews"),
);
check(
	"receiving skill description starts with Use when",
	/^---\n[\s\S]*description: Use when/m.test(skill),
);
check(
	"receiving skill links both references",
	has(skill, "references/author-operations.md") &&
		has(skill, "references/forge-auth.md"),
);
check(
	"flow-using-skills lists the receiving skill",
	has(usingSkills, "flow-receiving-pr-reviews"),
);
for (const phrase of [
	"pull request author",
	"flow-reviewing-prs",
	"fetch and compare",
	"source class",
	"already addressed",
	"obsolete",
	"factual claim",
	"judgment call",
	"disproved",
	"needs clarification",
	"first gate",
	"second gate",
	"flow-tdd",
	"thread identifier",
	"consolidated comment",
	"re-request",
	"moved head",
	"unlocatable",
	"never retry blindly",
	"journal-update",
])
	check(`receiving skill contains ${phrase}`, has(skill, phrase));
check(
	"receiving skill never resets the author's branch",
	!has(skill, "reset --hard"),
);
check(
	"receiving skill hard-codes no model",
	!/(openai-codex|gpt-\d|opus|sonnet|haiku|minimax|qwen)/i.test(skill),
);
```

- [x] Run `node tests/flow-skills.test.mjs`, `node tests/flow-receiving-pr-reviews.test.mjs`, and `node tests/flow-reviewing-prs.test.mjs`. Confirm all three fail because the new skill, the table row, and the scope-guard pointer do not exist.

- [x] Add this row to the skill table in `shared/skills/flow-using-skills/SKILL.md`, immediately after the `flow-reviewing-prs` row:

```markdown
| flow-receiving-pr-reviews | Feedback arrived on the user's own pull request and must be answered   |
```

- [x] In `shared/skills/flow-reviewing-prs/SKILL.md`, replace these two lines of the scope guard:

```markdown
- "Fetch/receive/check the review on our pull request" means forge-status
  retrieval, not this code-review workflow.
```

with:

```markdown
- "Fetch/receive/check the review on our pull request" means forge-status
  retrieval, not this code-review workflow. Read flow-receiving-pr-reviews.
```

- [x] Create `shared/skills/flow-receiving-pr-reviews/SKILL.md` with exactly this content:

````markdown
---
name: flow-receiving-pr-reviews
description: Use when feedback arrives on the user's own pull request on GitHub or Forgejo and has to be triaged, fixed, and answered; not when reviewing another contributor's pull request
---

# Receiving pull request reviews

You are the author. A reviewer's finding is a claim, not a verdict.

## Scope guard

- The authenticated account must be the pull request author. If it is not, read
  flow-reviewing-prs instead.
- Feedback on a local branch with no pull request stays in the implementation
  workflow.
- Detect GitHub or Forgejo from the remote. Unsupported or ambiguous: stop.

## Hard gates

- Read [`references/forge-auth.md`](references/forge-auth.md) and
  [`references/author-operations.md`](references/author-operations.md).
- Never reset, force-push, or discard the author's branch. Fetch and compare.
- No file changes before the first gate. No forge writes before the second.
- Every finding gets exactly one disposition. None is dropped.

## 1. Build the feedback packet

Collect four channels: submitted reviews with their inline comments, plain pull
request comments carrying an actionable request, check results on the head, and
bot or linter comments.

Record per finding: source class, the commit it was written against, the thread
or comment identifier, `file:line` where present, and verbatim text.

Source class is `maintainer`, `other human`, `bot`, or `check`. A maintainer
holds merge authority or was formally requested; when the forge cannot prove
merge authority, treat a requested reviewer as one and say so. Source never
decides whether a factual claim is true. It decides authority over judgment
calls and sets triage order. A comment carrying no actionable request is
context, not a finding.

## 2. Re-anchor to the current head

A review is attached to the commit it was written against, and the branch has
usually moved since. Judge nothing against that commit. Compare it to the
current head and mark each finding **still applies**, **already addressed**, or
**obsolete**. The last two still need a reply; neither is dropped.

A local branch that differs from the remote head stops the workflow.

## 3. Triage and classify

A factual claim asserts something checkable: a defect, a missing test, a broken
contract, a regression, a failing check. Evidence settles it. Read the cited
code, trace the path, and run the test or command that proves or refutes it.
Source carries no weight here.

A judgment call asserts a preference no evidence can settle: naming,
decomposition, layout, taste. Authority settles it. Comply with a maintainer by
default, noting real cost once and without argument. A bot's judgment call
carries no authority.

Assign one disposition: **fix**, **disproved**, **deferred** with a named
destination, or **needs clarification**. Coupled findings that cannot be
understood separately block together; never implement half a set.

Show the full list with evidence and wait. This is the first gate.

## 4. Fix

Fix through flow-tdd: failing test first, confirm red, implement, confirm green.
One finding or coherent group per commit, so every reply can cite its commit. A
fix no test can drive states why. Re-run the full suite after the last fix and
report the command with its output.

## 5. Reply and re-request

The reply carries the state, because Forgejo exposes no thread identifier and no
thread resolution. Every reply states its disposition and, for a fix, the commit
that carries it. Replies are short plain prose, with no bold-heavy formatting
and no multi-option menus. A disproof states its evidence, never a verdict on
the reviewer.

GitHub replies once per thread, then resolves only threads that were fixed,
accepted as disproved, or obsolete — never a clarification thread. Forgejo posts
one consolidated comment walking the findings by `file:line`. Both re-request
review afterwards.

Show the exact reply text, the resolve set, and the re-request target, then
wait. This is the second gate. Declined: post nothing and report what is unsent.

## Later rounds

Reconstruct the previous round from the user's own prior replies, which the
authenticated account identifies. A reviewer repeating a finding an earlier
round marked disproved has not accepted it: do not repeat the argument, and
escalate to the user with both positions stated. A new finding on older code is
an ordinary new finding.

## When evidence runs out

A finding whose cited location exists in no commit of the pull request is
unlocatable: report it to the user and never guess at it. A failing check that
will not reproduce locally is reported with its output and the reason it could
not be reproduced, never dismissed. Local verification uses existing project
tooling and never mutates dependency manifests; unavailable tooling is reported,
not worked around.

## Publish safely

Query the remote head again immediately before posting. A moved head means the
drafted replies may cite the wrong commits: post nothing and rebuild against the
new head. Partial write: report exactly what posted and never retry blindly.
Success: report each reply URL, then invoke `journal-update` with the pull
request, head, round, and the counts per disposition.
````

- [x] Run `node tests/flow-skills.test.mjs`, `node tests/flow-receiving-pr-reviews.test.mjs`, `node tests/flow-reviewing-prs.test.mjs`, and `node tests/skills-content-guard.test.mjs`. Confirm all pass and that the new `SKILL.md` is at most 120 lines.
- [x] Run `bash tests/run.sh` and `scripts/ai-stack verify`. Confirm the full suite and the Pi wiring verification pass.
- [x] Run language-server diagnostics on every edited JavaScript and Markdown file. Fix every blocking finding.
- [x] Compare the full branch diff against the approved specification section by section. Confirm every acceptance criterion is implemented and no extra behavior was added.
- [x] Commit exactly:

```bash
git add tests/flow-skills.test.mjs tests/flow-receiving-pr-reviews.test.mjs \
  tests/flow-reviewing-prs.test.mjs \
  shared/skills/flow-using-skills/SKILL.md \
  shared/skills/flow-reviewing-prs/SKILL.md \
  shared/skills/flow-receiving-pr-reviews/SKILL.md
git commit -m "feat: add the receiving pull request reviews flow"
```

## Review notes

- The extraction in Task 1 breaks no existing assertion. `github.com`, `git.fiatcode.dev`, and `gh api user` each occur elsewhere in `forge-operations.md`, so the new checks are additive; the only removal assertion is `gh auth status`, which occurs exactly once and only in the extracted section.
- `tests/skills-content-guard.test.mjs` deduplicates by real path, so the symlinked `forge-auth.md` is scanned once. The weft skill set already shares `conventions.md`, `voice.md`, and `page-archetypes.md` the same way; follow that relative-symlink form.
- Keep field validation pending until the skill completes two or three clean real-world rounds. The reviewing skill's publication path is also still unexercised; both are waiting on real pull requests.
