# Pull Request Reviewing Skill Implementation Plan

> Execute with flow-executing-plans, task by task.

**Goal:** Add a concise `flow-reviewing-prs` skill that reviews an exact pull request head with applicable independent specialists, verifies their findings, and posts an approved GitHub or Forgejo verdict safely.
**Spec:** `docs/flow/specs/2026-08-21-pr-reviewing-skill-design.md`

## Global constraints

- The skill reviews an existing pull request; it does not review a local pre-pull-request branch.
- Requests to fetch, receive, or check reviews left on the user's own pull request are forge-status retrieval and must not trigger code review.
- The active checkout, index, branch, and uncommitted files remain untouched.
- No code is inspected before the temporary review worktree's `HEAD` equals the forge-reported head object identifier.
- The remote head is queried again immediately before publication; a moved head invalidates the draft.
- The general lens always runs; tests, silent failures, comments, types and Domain-Driven Design (DDD), and simplicity run only when applicable.
- Specialists are read-only, independent, and dispatched in parallel.
- The dispatcher selects an explicit model from the injected model ladder for each lens; higher risk uses a stronger model, and no provider or concrete model is hard-coded.
- The controller verifies every finding itself; agent reports are claims, not evidence.
- New executable code or changed behavior without proven behavioral test coverage is `Important` and blocking.
- DDD checks apply only when the repository already documents or demonstrates DDD.
- Clean-code review checks unnecessary comments, cohesion, naming, duplication, nesting, mixed responsibilities, oversized concerns, and needless abstractions without rigid line thresholds.
- `Critical` and `Important` findings request changes; `Minor` findings are non-blocking and always appear under `Future follow-ups`.
- The formal action is approve, request changes, or comment. The user approves the exact action, summary, and inline comments before publication.
- Inline comments are conditional on cross-module behavior, listed high-risk areas, or at least three independent actionable findings.
- A successful posted verdict invokes `journal-update`, then removes the disposable worktree and ref.
- The default line ceiling for every current and future `flow-*` `SKILL.md` is 120 lines.
- Shared skill content stays harness-neutral and freshly worded; do not copy Anthropic's prompts verbatim.
- Field validation remains pending until two or three clean real pull request reviews.

### Task 1: Raise the flow skill line ceiling

**Files:**
- Modify: `tests/flow-skills.test.mjs`

- [ ] Write the failing test. Replace the existing `LINE_CAPS` block with this deliberately red contract and change the loop to use `DEFAULT_LINE_CAP`:

```js
// One concise ceiling for every current and future flow skill.
const DEFAULT_LINE_CAP = 85;
check(
	"default flow skill line cap is 120",
	DEFAULT_LINE_CAP === 120,
);
```

Replace:

```js
const cap = LINE_CAPS[name] ?? 80;
```

with:

```js
const cap = DEFAULT_LINE_CAP;
```

- [ ] Run `node tests/flow-skills.test.mjs`. Confirm it exits nonzero only because `default flow skill line cap is 120` fails.
- [ ] Write the minimal implementation by changing the constant to:

```js
const DEFAULT_LINE_CAP = 120;
```

The named 85-line exception for `flow-executing-plans` is removed with the old `LINE_CAPS` object.
- [ ] Run `node tests/flow-skills.test.mjs`, then `bash tests/run.sh`. Confirm both pass.
- [ ] Commit exactly:

```bash
git add tests/flow-skills.test.mjs
git commit -m "test: raise flow skill line cap"
```

### Task 2: Define the specialist review lenses

**Files:**
- Create: `tests/flow-reviewing-prs.test.mjs`
- Create: `shared/skills/flow-reviewing-prs/references/review-lenses.md`

- [ ] Write the failing test by creating `tests/flow-reviewing-prs.test.mjs` with this content:

```js
// Structural contracts for flow-reviewing-prs and its concise references.
// Dependency-free. Run: node tests/flow-reviewing-prs.test.mjs
import { existsSync, readFileSync } from "node:fs";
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

const lensesPath = path.join(
	skillsDir,
	"flow-reviewing-prs/references/review-lenses.md",
);
const lenses = load(lensesPath);

check("review lenses reference exists", lenses.length > 0);
for (const heading of [
	"Shared contract",
	"Applicability",
	"General — always",
	"Tests",
	"Silent failures",
	"Comments",
	"Types and DDD",
	"Simplicity and clean code",
]) check(`lenses include ${heading}`, has(lenses, `## ${heading}`));

for (const phrase of [
	"Review is read-only",
	"Confidence: 0-100",
	"file:line",
	"new executable code or changed behavior",
	"existing behavioral test",
	"Do not infer test-first chronology",
	"Domain-Driven Design",
	"Never impose DDD",
	"comments explain why",
	"unnecessary inline comments",
	"no rigid line-count threshold",
	"8a8e81d098cbd0fae4ee5b9c853542945fe87016",
]) check(`lenses contain ${phrase}`, has(lenses, phrase));

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
```

- [ ] Run `node tests/flow-reviewing-prs.test.mjs`. Confirm it exits nonzero because the lens reference is absent and every lens assertion fails.
- [ ] Write the minimal implementation by creating `shared/skills/flow-reviewing-prs/references/review-lenses.md` with this content:

````markdown
# Pull request review lenses

Read the Shared contract and only the assigned lens. These lenses review code;
they never edit the contributor's branch.

## Shared contract

- Review is read-only. Confirm `pwd` equals the supplied review worktree before
  reading code. Do not change files, refs, the index, or `HEAD`.
- State the supplied head object identifier in the report. Stop on a mismatch.
- Start at the pull request diff. Trace only the surrounding definitions,
  callers, tests, contracts, and project rules needed to prove a finding.
- Existing review comments are context, not truth. Do not repeat a resolved or
  duplicate finding.
- Report strengths and `Cannot verify` items. Do not present a concern as a
  defect without concrete evidence.

Return each finding in this form:

```text
ID: LENS-N
Severity: Critical | Important | Minor
Confidence: 0-100
Location: file:line
Title: concise defect statement
Evidence: violated rule or reproducible failure path
Impact: user, correctness, security, or maintenance consequence
Remedy: specific direction, not a full patch
Verification: code traced and command run, or static evidence only
```

`Critical` means security compromise, data loss, outage, destructive behavior,
or broken primary functionality. `Important` means a verified defect,
requirement miss, regression, missing behavioral test, silent failure, contract
break, or architecture violation with concrete risk. `Minor` is useful
non-blocking cleanup or clarity work.

## Applicability

- General always runs.
- Tests runs for new executable code, changed behavior, fixes, migrations,
  validation, or test changes.
- Silent failures runs for errors, catches, fallbacks, retries, default-on-error
  behavior, async failures, optional access, or logging changes.
- Comments runs for changed documentation or behavior that may stale nearby
  comments.
- Types and DDD runs for types, schemas, models, validation, state,
  serialization, APIs, or established DDD boundaries.
- Simplicity runs for non-trivial logic, abstractions, cross-module refactors,
  nesting, duplication, or mixed responsibilities.

## General — always

Check requirements and project rules first. Then check correctness, regressions,
edge cases, compatibility, architecture, security, performance, concurrency,
and unintended side effects. Distinguish changed defects from pre-existing code.

## Tests

Map every new executable code or changed behavior to a new or existing
behavioral test that would fail on regression. Name the exact existing test when
it supplies coverage. No proven coverage is `Important`.

Check boundaries, negative cases, errors, async behavior, integrations, and
contracts. Prefer behavior assertions over implementation coupling. Do not
infer test-first chronology from combined commits; report a Test-Driven
Development (TDD) process violation only when history proves it.

## Silent failures

Trace every changed failure path. Check swallowed errors, overly broad catches,
unjustified fallbacks, hidden retries, misleading defaults, missing cleanup,
weak diagnostics, and unactionable user errors. Follow the repository's error
contract; do not demand logging where propagation is correct.

## Comments

Verify comments against the implementation. Code explains what through naming
and structure; comments explain why, invariants, constraints, or non-obvious
context. Flag stale or misleading text, redundant narration, temporary claims,
and unnecessary inline comments.

## Types and DDD

Check invalid states, encapsulation, construction and mutation boundaries,
serialization, and compatibility. Apply Domain-Driven Design (DDD) checks only
when repository documentation or established structure proves DDD is in use.
Then check dependency direction, aggregate boundaries, domain purity,
repository placement, and ubiquitous language. Never impose DDD on another
architecture.

## Simplicity and clean code

Check cohesion, precise names, duplication, deep nesting, mixed
responsibilities, needless abstractions, and functions or classes containing
separable concerns. Use no rigid line-count threshold. Normally grade polish as
`Minor`; use `Important` only for a concrete correctness or maintenance risk.

## Provenance

The lens split is inspired by Anthropic's `pr-review-toolkit` at upstream commit
`8a8e81d098cbd0fae4ee5b9c853542945fe87016`. This wording is original and does
not copy the upstream prompts.
````

- [ ] Run `node tests/flow-reviewing-prs.test.mjs`, then `bash tests/run.sh`. Confirm both pass.
- [ ] Commit exactly:

```bash
git add tests/flow-reviewing-prs.test.mjs \
  shared/skills/flow-reviewing-prs/references/review-lenses.md
git commit -m "feat: define pull request review lenses"
```

### Task 3: Document exact GitHub and Forgejo operations

**Files:**
- Modify: `tests/flow-reviewing-prs.test.mjs`
- Create: `shared/skills/flow-reviewing-prs/references/forge-operations.md`

- [ ] Write the failing test. After the `lenses` declaration in `tests/flow-reviewing-prs.test.mjs`, add:

```js
const forgePath = path.join(
	skillsDir,
	"flow-reviewing-prs/references/forge-operations.md",
);
const forge = load(forgePath);
```

Before the final `console.log`, add:

```js
check("forge operations reference exists", forge.length > 0);
for (const phrase of [
	"github.com",
	"git.fiatcode.dev",
	"gh api user",
	"gh repo view",
	"tea api /user",
	"head_oid=$(jq",
	"git fetch --prune",
	"git worktree add --detach",
	"headRefOid",
	".head.sha",
	"pulls/$number/reviews",
	"gh pr checks",
	"branch_protections",
	"APPROVE",
	"APPROVED",
	"REQUEST_CHANGES",
	"new_position",
	"second head check",
	"never retry blindly",
]) check(`forge operations contain ${phrase}`, has(forge, phrase));
```

- [ ] Run `node tests/flow-reviewing-prs.test.mjs`. Confirm only the forge-reference checks fail.
- [ ] Write the minimal implementation by creating `shared/skills/flow-reviewing-prs/references/forge-operations.md` with this content:

````markdown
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

```bash
remote_url=$(git remote get-url origin)
```

- `github.com` uses `gh`. Run `gh auth status` and obtain the account with
  `gh api user --jq .login`.
- `git.fiatcode.dev` uses `tea`. Confirm its login with
  `tea login list --output json` and obtain the account with
  `tea api /user | jq -r .login`.
- A missing, unsupported, or ambiguous remote stops the review.

The API helpers use stored credentials. Never read, print, or copy a token into
a command.

## GitHub packet

```bash
base_repo=$(gh repo view --json nameWithOwner --jq .nameWithOwner)
gh pr view "$pr" --json \
  number,url,title,body,baseRefName,baseRefOid,headRefName,headRefOid,\
headRepository,headRepositoryOwner,isCrossRepository,commits,files,reviewDecision \
  > "$packet_dir/pr.json"
number=$(jq -r .number "$packet_dir/pr.json")
head_oid=$(jq -r .headRefOid "$packet_dir/pr.json")
base_oid=$(jq -r .baseRefOid "$packet_dir/pr.json")
head_ref="refs/pull/$number/head"
gh api --paginate --slurp \
  "repos/$base_repo/pulls/$number/reviews?per_page=100" \
  > "$packet_dir/reviews-pages.json"
gh api --paginate --slurp \
  "repos/$base_repo/pulls/$number/comments?per_page=100" \
  > "$packet_dir/review-comments-pages.json"
gh pr checks "$pr" --required \
  --json name,state,bucket,description,link,workflow \
  > "$packet_dir/required-checks.json"
```

Read `headRefOid` as the authoritative head. The latest submitted review by the
current account supplies its `commit_id`; fetch its review comments by review
identifier when re-reviewing. Exit code 8 from `gh pr checks` means pending.
An empty required-check list means no required checks are configured.

## Forgejo packet

```bash
tea api "/repos/{owner}/{repo}/pulls/$number" > "$packet_dir/pr.json"
head_oid=$(jq -r .head.sha "$packet_dir/pr.json")
base_oid=$(jq -r .base.sha "$packet_dir/pr.json")
head_ref=$(jq -r .head.ref "$packet_dir/pr.json")
tea api "/repos/{owner}/{repo}/pulls/$number/reviews?limit=50" \
  > "$packet_dir/reviews.json"
tea api "/repos/{owner}/{repo}/pulls/$number/files?limit=50" \
  > "$packet_dir/files.json"
tea api "/repos/{owner}/{repo}/commits/$head_oid/status" \
  > "$packet_dir/status.json"
tea api "/repos/{owner}/{repo}/branch_protections" \
  > "$packet_dir/branch-protections.json"
```

Repeat Forgejo requests with increasing `page=` values until a page contains
fewer than the requested limit; concatenate the pages before filtering.

Read `.head.sha`, `.head.ref`, `.head.repo.clone_url`, `.base.sha`, and
`.merge_base` from the pull request response. Filter reviews by `.user.login`,
then choose the unique latest submitted review and its `.commit_id`. On a
re-review, set `review_id` from that review and fetch
`/repos/{owner}/{repo}/pulls/$number/reviews/$review_id/comments?limit=50`.
Required Forgejo checks are enabled branch-protection `status_check_contexts`; match them
to the combined status response. If the applicable protection rule cannot be
proved, checks are unavailable and the verdict can only be comment.

## Exact-head worktree

Set `head_oid` from forge metadata, not local Git. GitHub exposes the pull head
as `refs/pull/$number/head`; Forgejo returns the fetchable `.head.ref`.

```bash
review_ref="refs/flow-review/pr-$number"
review_root=$(mktemp -d "${TMPDIR:-/tmp}/flow-pr-review.XXXXXX")
review_dir="$review_root/worktree"
git fetch --prune origin
git fetch origin "$head_ref:$review_ref"
test "$(git rev-parse "$review_ref")" = "$head_oid"
git worktree add --detach "$review_dir" "$review_ref"
git -C "$review_dir" reset --hard "$head_oid"
test "$(git -C "$review_dir" rev-parse HEAD)" = "$head_oid"
merge_base=$(git -C "$review_dir" merge-base "$base_oid" "$head_oid")
git -C "$review_dir" diff --find-renames --stat "$merge_base..$head_oid" \
  > "$packet_dir/full.stat"
git -C "$review_dir" diff --find-renames -U10 "$merge_base..$head_oid" \
  > "$packet_dir/full.diff"
```

Only after both equality checks may code be read. For re-review, also compare
the prior reviewed tree to `head_oid`; this remains valid after a force-push.
If the prior object is absent locally, fetch it from the reported head repository
before comparing; failure to recover it makes the re-review lens incomplete.

Cleanup after a declined draft or successful publication, once no specialist is
using the worktree:

```bash
git worktree remove --force "$review_dir"
git update-ref -d "$review_ref"
rmdir "$review_root"
rm -rf -- "${packet_dir:?packet directory not set}"
```

## Publication payloads

Create the publication files under the packet directory:

```bash
summary_file="$packet_dir/summary.md"
inline_file="$packet_dir/inline.json"
payload_file="$packet_dir/review.json"
```

Write `[]` to `inline_file` when the inline heuristic does not apply. GitHub
inline entries contain `path`, diff `position`,
and `body`. Forgejo entries contain `path`, `body`, `new_position` for a head
line or `old_position` for a deleted line, and `extra_lines_count`.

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

Show the user the exact summary, action, and inline array. If the authenticated
account authored the pull request, approve and request-changes are forbidden;
offer a comment action and state why. After approval, perform the second head
check against fresh forge metadata. A mismatch posts nothing and restarts the
review at the new head.

Validate every inline position against the current diff, then submit one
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

Verified against GitHub CLI 2.92.0 documentation and the GitHub REST API
version 2026-03-10; and against `tea` 0.14.1 plus the Forgejo 16.0.2 OpenAPI and
review implementation on 2026-08-21.
````

- [ ] Run `node tests/flow-reviewing-prs.test.mjs`, then `bash tests/run.sh`. Confirm both pass.
- [ ] Commit exactly:

```bash
git add tests/flow-reviewing-prs.test.mjs \
  shared/skills/flow-reviewing-prs/references/forge-operations.md
git commit -m "feat: document pull request forge operations"
```

### Task 4: Add and register the review orchestrator

**Files:**
- Modify: `tests/flow-skills.test.mjs`
- Modify: `tests/flow-reviewing-prs.test.mjs`
- Modify: `shared/skills/flow-using-skills/SKILL.md`
- Create: `shared/skills/flow-reviewing-prs/SKILL.md`

- [ ] Write the failing tests. In `tests/flow-skills.test.mjs`, add `"flow-reviewing-prs"` to the required phrases for `flow-using-skills`, and add this `EXPECTED` entry before `flow-finishing`:

```js
"flow-reviewing-prs": [
	"existing pull request",
	"general lens always runs",
	"injected model ladder",
	"Agent reports are claims",
	"Future follow-ups",
	"request changes",
	"explicit approval",
	"journal-update",
],
```

In `tests/flow-reviewing-prs.test.mjs`, add these declarations after the forge declarations:

```js
const skillPath = path.join(skillsDir, "flow-reviewing-prs/SKILL.md");
const usingPath = path.join(skillsDir, "flow-using-skills/SKILL.md");
const skill = load(skillPath);
const usingSkills = load(usingPath);
```

Before the final `console.log`, add:

```js
check("review skill exists", skill.length > 0);
check("review skill stays within 120 lines", skill.split("\n").length <= 120);
check(
	"review skill frontmatter name matches",
	has(skill, "name: flow-reviewing-prs"),
);
check(
	"review skill description starts with Use when",
	/^---\n[\s\S]*description: Use when/m.test(skill),
);
check(
	"review skill links both references",
	has(skill, "references/review-lenses.md") &&
		has(skill, "references/forge-operations.md"),
);
check("flow-using-skills lists review skill", has(usingSkills, "flow-reviewing-prs"));
for (const phrase of [
	"existing pull request",
	"forge-status retrieval",
	"exact head",
	"general lens always runs",
	"in parallel",
	"injected model ladder",
	"stronger model",
	"Agent reports are claims",
	"previous review",
	"force-push",
	"Future follow-ups",
	"failing required check",
	"request changes",
	"explicit approval",
	"head moved",
	"authentication",
	"pre-publication",
	"journal-update",
]) check(`review skill contains ${phrase}`, has(skill, phrase));
check(
	"review skill hard-codes no model",
	!/(openai-codex|gpt-\d|opus|sonnet|haiku|minimax|qwen)/i.test(skill),
);
```

- [ ] Run `node tests/flow-skills.test.mjs` and `node tests/flow-reviewing-prs.test.mjs`. Confirm they fail because the new skill and table entry do not exist.
- [ ] Write the minimal implementation. Add this row to the skill table in `shared/skills/flow-using-skills/SKILL.md`:

```markdown
| flow-reviewing-prs  | The user wants to review or re-review an existing pull request             |
```

Create `shared/skills/flow-reviewing-prs/SKILL.md` with this content:

```markdown
---
name: flow-reviewing-prs
description: Use when asked to review or re-review code in an existing pull request on GitHub or Forgejo; not when asked to fetch review feedback on the user's own pull request
---

# Reviewing pull requests

Review as a reviewer. Never modify the contributor's branch.

## Scope guard

- An existing pull request is required. Local pre-pull-request review stays in
  the implementation workflow.
- "Fetch/receive/check the review on our pull request" means forge-status
  retrieval, not this code-review workflow.
- Detect GitHub or Forgejo from the remote. Unsupported or ambiguous: stop.

## Hard gates

- Read [`references/forge-operations.md`](references/forge-operations.md).
- Keep the active checkout untouched. Use a disposable review worktree.
- Read no code until worktree `HEAD` equals the forge-reported exact head.
- Specialists are read-only. The controller owns every final judgment.
- Posting needs explicit approval of the exact action, summary, and inline set.

## 1. Build the review packet

1. Verify forge authentication and resolve pull request metadata.
2. Fetch with pruning, fetch the pull head ref, create the worktree, hard-reset
   it to the reported head, and prove equality.
3. In that worktree, read project instructions, architecture docs, pull request
   text, linked requirements, commits, checks, and existing review threads.
4. Conflict between requirements? Stop and ask which text governs.
5. Record full merge-base-to-head diff, changed-line map, tests, and risk areas.
   Start at the diff; trace related unchanged code only as needed.

## Re-review after fixes

Read the current account's latest previous review, its reviewed commit, summary,
inline comments, and unresolved findings. Compare that tree to the new head to
verify each fix and inspect new code, even after a force-push. Also review the
full pull request range for regressions. Ambiguous prior commit: ask, never
guess.

## 2. Select and dispatch lenses

Read [`references/review-lenses.md`](references/review-lenses.md). The general lens always runs.
Add tests, silent failures, comments, types and Domain-Driven Design, and
simplicity only when their applicability rules match.

For each lens, assess risk and judgment load. Choose an explicit model from the
injected model ladder; higher risk gets a stronger model. Use no fixed provider
or model. Dispatch all applicable specialists in parallel, blind to one
another. Give each the absolute worktree, exact head, packet, Shared contract,
and only its lens.

One failed specialist gets one retry; reasoning failure gets a stronger model.
A second failure makes the review incomplete and comment-only.

## 3. Verify and synthesize

Agent reports are claims, not evidence. For every finding, read the cited and
surrounding code, check project rules, and run targeted tests or diagnostics
when they add proof. Remove unsupported claims; merge duplicates; investigate
conflicts instead of voting.

New executable code or changed behavior without a named new or existing
behavioral test is `Important`. Apply DDD only where already established.
Clean-code concerns use cohesion and concrete risk, never rigid size limits.

## 4. Draft the verdict

- Any verified `Critical` or `Important`: **request changes**.
- No blockers and all configured required checks green: **approve**.
- Incomplete evidence, pending checks, unresolved conflict, or failed lens:
  **comment**.
- A failing required check is `Important`; unavailable required-check evidence is
  comment-only.
- Put every `Minor` item under **Future follow-ups** so the author can fold it
  into this pull request or track it separately.

Always draft one summary with head identifier, scope, verification, strengths,
blockers, clarification needs, follow-ups, and formal action. Add inline
comments only when behavior crosses modules, risk touches authentication,
authorization, secrets, payments, destructive operations, migrations,
concurrency, or external contracts, or the review has at least three independent
actionable findings. Each must target a changed line.

Show the exact draft and wait. Declined: post nothing and clean up.

## 5. Publish safely

Immediately query the remote head again. If the head moved, the draft is stale:
post nothing and restart against the new head. Validate every inline position,
then use the detected forge's batched review endpoint.

Partial write: report exactly what posted and never retry blindly. Success:
report the review URL, invoke `journal-update` with head/action/blocker/follow-up
counts, then remove the worktree and disposable ref. On any pre-publication
stop, clean up too; report the retained path or ref if cleanup fails.
```

- [ ] Run `node tests/flow-skills.test.mjs`, `node tests/flow-reviewing-prs.test.mjs`, and `node tests/skills-content-guard.test.mjs`. Confirm all pass and the new `SKILL.md` is at most 120 lines.
- [ ] Run `bash tests/run.sh` and `scripts/ai-stack verify`. Confirm the complete suite and installed Pi wiring verification pass with no warnings.
- [ ] Run language-server diagnostics on `tests/flow-skills.test.mjs` and `tests/flow-reviewing-prs.test.mjs`, then `lens_diagnostics mode=all` for every edited file. Fix every blocking finding.
- [ ] Compare `git diff b6435b6 -- shared/skills tests` against `docs/flow/specs/2026-08-21-pr-reviewing-skill-design.md` section by section. Confirm every acceptance criterion is implemented and no extra behavior was added.
- [ ] Commit exactly:

```bash
git add tests/flow-skills.test.mjs tests/flow-reviewing-prs.test.mjs \
  shared/skills/flow-using-skills/SKILL.md \
  shared/skills/flow-reviewing-prs/SKILL.md
git commit -m "feat: add pull request reviewing flow"
```

## Final review notes

- Review GitHub publication fields against the current `gh` manual and GitHub REST review endpoint before accepting Task 3.
- Review Forgejo publication fields against the literal target instance OpenAPI response and installed `tea api --help`; do not trust a subagent summary of those fields.
- Keep `flow-reviewing-prs` under 120 lines during review. If content does not fit, tighten prose instead of moving core safety gates out of the orchestrator.
- Do not mark the skill field-stable during implementation. Two or three real pull request reviews are still required.
