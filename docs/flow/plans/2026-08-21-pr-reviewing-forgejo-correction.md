# Pull Request Reviewing Forgejo Correction Implementation Plan

> Execute with flow-executing-plans, task by task.

**Goal:** Replace the unsafe Forgejo packet commands with a behaviorally tested read-only collector, correct the forge reference, and finish the pull request review orchestrator.
**Spec:** `docs/flow/specs/2026-08-21-pr-reviewing-skill-design.md`
**Supersedes:** Tasks 3 and 4 of `docs/flow/plans/2026-08-21-pr-reviewing-skill.md`

## Global constraints

- Tasks 1 and 2 of the original plan remain complete in commits `30e5dc3` and `0fb7190`.
- Commits `ad8593b` and `20c628f` contain superseded Forgejo reference logic; correct them forward rather than rewriting history.
- The collector is authenticated and read-only. Git fetching, worktree creation, finding interpretation, and publication remain outside it.
- The collector requires a private empty packet directory that is not a symbolic link.
- Only pull commits, pull files, pull reviews, and combined commit status are paged.
- Issue comments, each review's comments, and branch protections are requested exactly once.
- Forgejo requests time out after 30 seconds. Paged endpoints stop at an empty page, abort on overlapping stable keys, and never exceed 100 pages.
- Stable keys have endpoint-specific types: integer review and status identifiers, string commit SHA, and string filename.
- Combined-status collection retains `.statuses` from every page.
- Prior-review selection preserves Forgejo's source-guaranteed creation order, filters to `APPROVED`, `REQUEST_CHANGES`, and `COMMENT`, and selects the last eligible record without lexically sorting timestamps.
- `PENDING` and `REQUEST_REVIEW` never replace the last submitted verdict.
- Forgejo thread resolution is unknown because the REST response has no thread identifier; preserve all prior comments and recheck every prior finding.
- The active checkout, index, branch, and uncommitted files remain untouched by the review workflow.
- No pull request code is inspected before the temporary worktree matches the forge-reported head object identifier.
- The general lens always runs; other lenses run only when applicable and use explicit models from the injected ladder.
- Agent reports are claims. The controller verifies every finding and owns the final verdict.
- New behavior without proven behavioral coverage is `Important` and blocking.
- The user approves the exact formal action, summary, and inline comments before publication.
- The remote head is checked again immediately before publication; a moved head invalidates the draft.
- Successful publication invokes `journal-update` and removes temporary review state.
- Every `flow-*` `SKILL.md` stays within 120 lines.

### Task 1: Add the tested Forgejo context collector

> **Approved fix-round amendment:** The initial red/green snippets below remain
> the execution record. Before checking this task, also add behavioral cases for
> malformed stable-key types, checked review-ID extraction, a 30-second request
> timeout, the 100-page ceiling, private empty packet directories, and review
> ordering across differing timezone offsets. Preserve Forgejo API order instead
> of calling `sort_by` on `submitted_at`.

**Files:**

- Create: `tests/forgejo-context-collector.test.mjs`
- Create: `shared/skills/flow-reviewing-prs/scripts/collect-forgejo-context.sh`

- [x] Write the failing test by creating `tests/forgejo-context-collector.test.mjs` with this content:

```js
// Behavioral contracts for the read-only Forgejo review packet collector.
// Dependency-free. Run: node tests/forgejo-context-collector.test.mjs
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const collector = path.resolve(
  here,
  "../shared/skills/flow-reviewing-prs/scripts/collect-forgejo-context.sh",
);
let checks = 0;
let failures = 0;
function check(name, condition) {
  checks++;
  if (condition) console.log(`ok   - ${name}`);
  else {
    failures++;
    console.log(`FAIL - ${name}`);
  }
}

function loadJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

check("Forgejo collector exists", existsSync(collector));
if (!existsSync(collector)) {
  console.log(`\n${checks - failures}/${checks} passed`);
  process.exit(1);
}

// arrange
const sandbox = mkdtempSync(path.join(os.tmpdir(), "forgejo-collector-test-"));
process.on("exit", () => rmSync(sandbox, { recursive: true, force: true }));
const fakeBin = path.join(sandbox, "bin");
mkdirSync(fakeBin);
const fakeTea = path.join(fakeBin, "tea");
writeFileSync(
  fakeTea,
  String.raw`#!/usr/bin/env node
import { appendFileSync } from "node:fs";

const [command, endpoint] = process.argv.slice(2);
if (command !== "api" || !endpoint) {
  console.error("fake tea accepts only: tea api ENDPOINT");
  process.exit(2);
}
appendFileSync(process.env.FAKE_TEA_LOG, endpoint + "\n");
const [pathname, query = ""] = endpoint.split("?");
const params = new URLSearchParams(query);
const page = Number(params.get("page") || "1");
const scenario = process.env.FAKE_TEA_SCENARIO || "complete";
const reviews = [
  {id:10, user:{login:"reviewer"}, state:"APPROVED",
   submitted_at:"2026-08-20T10:00:00Z", commit_id:"old-head", dismissed:false},
  {id:11, user:{login:"reviewer"}, state:"REQUEST_REVIEW",
   submitted_at:"2026-08-21T10:00:00Z", commit_id:"request-head", dismissed:false},
  {id:12, user:{login:"reviewer"}, state:"PENDING",
   submitted_at:"2026-08-22T10:00:00Z", commit_id:"pending-head", dismissed:false},
  {id:13, user:{login:"someone-else"}, state:"COMMENT",
   submitted_at:"2026-08-23T10:00:00Z", commit_id:"other-head", dismissed:false},
];
let body;
if (pathname === "/user") {
  body = {login:"reviewer"};
} else if (pathname === "/repos/{owner}/{repo}/pulls/7") {
  body = {
    user:{login:"author"}, base:{sha:"base-head"},
    head:{sha:"new-head", ref:"feature",
          repo:{clone_url:"https://git.fiatcode.dev/fork/repo.git"}},
  };
} else if (pathname.endsWith("/pulls/7/reviews")) {
  if (page === 1) body = reviews.slice(0, 2);
  else if (page === 2) body = reviews.slice(2);
  else body = [];
} else if (pathname.endsWith("/pulls/7/commits")) {
  if (scenario === "repeat") body = [{sha:"commit-1"}];
  else if (page === 1) body = [{sha:"commit-1"}];
  else if (page === 2) body = [{sha:"commit-2"}];
  else body = [];
} else if (pathname.endsWith("/pulls/7/files")) {
  if (page === 1) body = [{filename:"src/a.js"}];
  else if (page === 2) body = [{filename:"src/b.js"}];
  else body = [];
} else if (pathname.endsWith("/issues/7/comments")) {
  body = Array.from({length:55}, (_, id) =>
    ({id:id + 1, body:"issue-" + (id + 1)}));
} else if (pathname.endsWith("/branch_protections")) {
  body = Array.from({length:55}, (_, id) =>
    ({id:id + 1, branch_name:"branch-" + (id + 1)}));
} else if (pathname.endsWith("/commits/new-head/status")) {
  if (page === 1) {
    body = {statuses:[{id:101, context:"ci/test", status:"success"}]};
  } else if (page === 2) {
    body = {statuses:[{id:102, context:"required/late", status:"success"}]};
  } else body = {};
} else {
  const match = pathname.match(/\/pulls\/7\/reviews\/(\d+)\/comments$/);
  if (!match) {
    console.error("unexpected endpoint: " + endpoint);
    process.exit(3);
  }
  const reviewId = Number(match[1]);
  body = reviewId === 10
    ? [
        {id:201, pull_request_review_id:10, body:"root",
         resolver:{login:"maintainer"}},
        {id:202, pull_request_review_id:10, body:"reply", resolver:null},
      ]
    : [];
}
process.stdout.write(JSON.stringify(body) + "\n");
`,
);
chmodSync(fakeTea, 0o755);

function runCollector(scenario) {
  const packet = path.join(sandbox, scenario);
  const log = path.join(sandbox, `${scenario}.log`);
  mkdirSync(packet);
  const result = spawnSync("bash", [collector, "7", packet], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${fakeBin}:${process.env.PATH}`,
      FAKE_TEA_LOG: log,
      FAKE_TEA_SCENARIO: scenario,
    },
  });
  const calls = existsSync(log)
    ? readFileSync(log, "utf8").trim().split("\n").filter(Boolean)
    : [];
  return { packet, calls, result };
}

// act
const complete = runCollector("complete");
if (complete.result.status !== 0) {
  console.error(complete.result.stderr);
  console.error(complete.result.stdout);
}

// assert
check("complete collection exits zero", complete.result.status === 0);
check(
  "55 issue comments require exactly one request",
  complete.calls.filter((call) => call.includes("/issues/7/comments")).length === 1,
);
check(
  "55 branch protections require exactly one request",
  complete.calls.filter((call) => call.includes("/branch_protections")).length === 1,
);
const reviewCommentCalls = complete.calls.filter((call) =>
  /\/reviews\/\d+\/comments/.test(call),
);
check("each review comments endpoint is requested once", reviewCommentCalls.length === 4);
check(
  "nonpaged endpoints receive no page parameter",
  [...complete.calls.filter((call) =>
    call.includes("/issues/7/comments") || call.includes("/branch_protections"),
  ), ...reviewCommentCalls].every((call) => !call.includes("page=")),
);
for (const resource of ["reviews", "commits", "files"]) {
  check(
    `${resource} collection reads through the empty terminal page`,
    complete.calls.filter((call) => call.includes(`/pulls/7/${resource}`) &&
      !/\/reviews\/\d+\/comments/.test(call)).length === 3,
  );
  check(
    `all ${resource} pages are merged`,
    loadJson(path.join(complete.packet, `${resource}.json`)).length ===
      (resource === "reviews" ? 4 : 2),
  );
}
check(
  "status collection reads through the empty terminal page",
  complete.calls.filter((call) =>
    call.includes("/commits/new-head/status")).length === 3,
);
const statuses = loadJson(path.join(complete.packet, "statuses.json"));
check("all status pages are merged", statuses.length === 2);
check(
  "required status found only on a later page is retained",
  statuses.some((status) => status.context === "required/late"),
);
const previous = loadJson(path.join(complete.packet, "previous-review.json"));
check("later request and pending records are not prior verdicts", previous.id === 10);
const previousContext = loadJson(
  path.join(complete.packet, "previous-review-context.json"),
);
check(
  "Forgejo thread resolution remains unknown",
  previousContext.thread_resolution === "unknown",
);
check("every prior finding must be rechecked", previousContext.recheck_all_findings === true);
check(
  "resolved root and resolver-less reply are both preserved",
  previousContext.comments.length === 2,
);
check(
  "resolver-less replies are not emitted as unresolved findings",
  !existsSync(path.join(complete.packet, "unresolved-review-comments.json")),
);
check(
  "all nonpaged issue comments are retained",
  loadJson(path.join(complete.packet, "issue-comments.json")).length === 55,
);
check(
  "all nonpaged branch protections are retained",
  loadJson(path.join(complete.packet, "branch-protections.json")).length === 55,
);

// arrange
// The fake server deliberately ignores page for commits in this scenario.

// act
const repeated = runCollector("repeat");

// assert
check("a repeated non-empty page fails", repeated.result.status !== 0);
check(
  "repeat failure names pagination progress",
  repeated.result.stderr.includes("pagination made no progress for commits"),
);
check(
  "repeat detection stops after the second commit page",
  repeated.calls.filter((call) => call.includes("/pulls/7/commits")).length === 2,
);

console.log(`\n${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
```

- [x] Run `node tests/forgejo-context-collector.test.mjs`. Confirm it exits nonzero only because the collector does not exist.
- [x] Write the minimal implementation by creating `shared/skills/flow-reviewing-prs/scripts/collect-forgejo-context.sh` with this content:

```bash
#!/usr/bin/env bash
set -euo pipefail

fail() {
  printf 'collect-forgejo-context: %s\n' "$*" >&2
  exit 1
}

if [[ $# -ne 2 ]]; then
  fail "usage: $0 PR_NUMBER PACKET_DIRECTORY"
fi

number=$1
packet_dir=$2
[[ $number =~ ^[1-9][0-9]*$ ]] || fail "pull-request number must be positive"
command -v tea >/dev/null 2>&1 || fail "tea is required"
command -v jq >/dev/null 2>&1 || fail "jq is required"
mkdir -p "$packet_dir"
raw_dir="$packet_dir/forgejo-pages"
[[ ! -e $raw_dir ]] || fail "diagnostic directory already exists: $raw_dir"
mkdir -p "$raw_dir"

assert_array() {
  local file=$1 label=$2
  jq -e 'type == "array"' "$file" >/dev/null ||
    fail "$label returned a non-array response"
}

record_page_keys() {
  local file=$1 key_expr=$2 seen=$3 label=$4 keys
  keys="$file.keys"
  jq -e "all(.[]; (($key_expr) != null and (($key_expr | tostring) | length) > 0))" \
    "$file" >/dev/null || fail "$label returned an item without a stable key"
  jq -r ".[] | ($key_expr | tostring | @base64)" "$file" > "$keys"
  if [[ -n $(sort "$keys" | uniq -d) ]]; then
    fail "pagination made no progress for $label: duplicate key in one page"
  fi
  if [[ -s $seen ]] && grep -Fxf "$seen" "$keys" >/dev/null; then
    fail "pagination made no progress for $label: repeated key"
  fi
  cat "$keys" >> "$seen"
}

fetch_array_pages() {
  local endpoint=$1 label=$2 key_expr=$3 output=$4
  local dir="$raw_dir/$label" seen="$raw_dir/$label.seen"
  local page=1 separator page_file count
  mkdir -p "$dir"
  : > "$seen"
  case "$endpoint" in *\?*) separator='&' ;; *) separator='?' ;; esac
  while :; do
    page_file=$(printf '%s/page-%06d.json' "$dir" "$page")
    tea api "${endpoint}${separator}limit=50&page=$page" > "$page_file"
    assert_array "$page_file" "$label page $page"
    count=$(jq 'length' "$page_file")
    [[ $count -eq 0 ]] && break
    record_page_keys "$page_file" "$key_expr" "$seen" "$label"
    page=$((page + 1))
  done
  jq -s 'add // []' "$dir"/page-*.json > "$output"
}

fetch_status_pages() {
  local endpoint=$1 output=$2
  local dir="$raw_dir/statuses" seen="$raw_dir/statuses.seen"
  local page=1 separator page_file items_file count
  mkdir -p "$dir"
  : > "$seen"
  case "$endpoint" in *\?*) separator='&' ;; *) separator='?' ;; esac
  while :; do
    page_file=$(printf '%s/raw-%06d.json' "$dir" "$page")
    items_file=$(printf '%s/page-%06d.json' "$dir" "$page")
    tea api "${endpoint}${separator}limit=50&page=$page" > "$page_file"
    jq -e 'type == "object" and
      (.statuses == null or (.statuses | type == "array"))' \
      "$page_file" >/dev/null ||
      fail "status page $page returned an invalid response"
    jq '.statuses // []' "$page_file" > "$items_file"
    count=$(jq 'length' "$items_file")
    [[ $count -eq 0 ]] && break
    record_page_keys "$items_file" '.id' "$seen" "statuses"
    page=$((page + 1))
  done
  jq -s 'add // []' "$dir"/page-*.json > "$output"
}

fetch_array_once() {
  local endpoint=$1 label=$2 output=$3
  tea api "$endpoint" > "$output"
  assert_array "$output" "$label"
}

tea api /user > "$packet_dir/reviewer.json"
jq -e 'type == "object" and
  (.login | type == "string" and length > 0)' \
  "$packet_dir/reviewer.json" >/dev/null ||
  fail "authenticated user response is invalid"
reviewer_login=$(jq -r '.login' "$packet_dir/reviewer.json")

tea api "/repos/{owner}/{repo}/pulls/$number" > "$packet_dir/pr.json"
jq -e 'type == "object" and
  (.head.sha | type == "string" and length > 0) and
  (.base.sha | type == "string" and length > 0) and
  (.user.login | type == "string" and length > 0)' \
  "$packet_dir/pr.json" >/dev/null || fail "pull request response is invalid"
head_oid=$(jq -r '.head.sha' "$packet_dir/pr.json")

fetch_array_pages "/repos/{owner}/{repo}/pulls/$number/reviews" \
  reviews '.id' "$packet_dir/reviews.json"
fetch_array_pages "/repos/{owner}/{repo}/pulls/$number/commits?verification=false&files=false" \
  commits '.sha' "$packet_dir/commits.json"
fetch_array_pages "/repos/{owner}/{repo}/pulls/$number/files" \
  files '.filename' "$packet_dir/files.json"
fetch_array_once "/repos/{owner}/{repo}/issues/$number/comments" \
  "issue comments" "$packet_dir/issue-comments.json"
fetch_array_once "/repos/{owner}/{repo}/branch_protections" \
  "branch protections" "$packet_dir/branch-protections.json"
fetch_status_pages "/repos/{owner}/{repo}/commits/$head_oid/status" \
  "$packet_dir/statuses.json"

printf '[]\n' > "$packet_dir/all-review-comments.json"
while IFS= read -r review_id; do
  comments_file="$raw_dir/review-$review_id-comments.json"
  fetch_array_once \
    "/repos/{owner}/{repo}/pulls/$number/reviews/$review_id/comments" \
    "review $review_id comments" "$comments_file"
  jq -e --argjson id "$review_id" \
    'all(.[]; .pull_request_review_id == $id)' \
    "$comments_file" >/dev/null ||
    fail "review $review_id returned a comment for another review"
  jq -s '.[0] + .[1]' "$packet_dir/all-review-comments.json" \
    "$comments_file" > "$packet_dir/all-review-comments.next.json"
  mv "$packet_dir/all-review-comments.next.json" \
    "$packet_dir/all-review-comments.json"
done < <(jq -r '.[].id' "$packet_dir/reviews.json")

jq --arg login "$reviewer_login" '
  [ .[]
    | select(.user.login? == $login)
    | select(.state == "APPROVED" or
             .state == "REQUEST_CHANGES" or
             .state == "COMMENT")
  ]
  | sort_by([.submitted_at, .id])
  | last // null
' "$packet_dir/reviews.json" > "$packet_dir/previous-review.json"

if jq -e '. != null' "$packet_dir/previous-review.json" >/dev/null; then
  jq -e '(.id != null) and
    (.submitted_at | type == "string" and length > 0) and
    (.commit_id | type == "string" and length > 0)' \
    "$packet_dir/previous-review.json" >/dev/null ||
    fail "selected prior review has no usable commit identity"
  previous_review_id=$(jq '.id' "$packet_dir/previous-review.json")
  jq --argjson id "$previous_review_id" \
    '[.[] | select(.pull_request_review_id == $id)]' \
    "$packet_dir/all-review-comments.json" \
    > "$packet_dir/previous-review-comments.json"
else
  printf '[]\n' > "$packet_dir/previous-review-comments.json"
fi

jq -n \
  --slurpfile review "$packet_dir/previous-review.json" \
  --slurpfile comments "$packet_dir/previous-review-comments.json" '
  if $review[0] == null then
    {mode:"initial", review:null, comments:[],
     thread_resolution:"not_applicable", recheck_all_findings:false}
  else
    {mode:"rereview", review:$review[0], comments:$comments[0],
     thread_resolution:"unknown", recheck_all_findings:true}
  end
' > "$packet_dir/previous-review-context.json"
```

Make the collector executable:

```bash
chmod +x shared/skills/flow-reviewing-prs/scripts/collect-forgejo-context.sh
```

- [x] Run `node tests/forgejo-context-collector.test.mjs`. Confirm every original and fix-round collector check passes.
- [x] Run `bash -n shared/skills/flow-reviewing-prs/scripts/collect-forgejo-context.sh`, then `bash tests/run.sh`. Confirm both pass.
- [x] Commit exactly:

```bash
git add tests/forgejo-context-collector.test.mjs \
  shared/skills/flow-reviewing-prs/scripts/collect-forgejo-context.sh
git commit -m "fix: collect Forgejo review context safely"
```

### Task 2: Correct the Forgejo operations reference

**Files:**

- Modify: `tests/flow-reviewing-prs.test.mjs`
- Modify: `shared/skills/flow-reviewing-prs/references/forge-operations.md`

- [x] Write the failing test. Replace the forge phrase loop in `tests/flow-reviewing-prs.test.mjs` with:

```js
check("forge operations reference exists", forge.length > 0);
for (const phrase of [
  "github.com",
  "git.fiatcode.dev",
  "gh api user",
  "gh repo view",
  "head_oid=$(jq",
  "author,baseRefName",
  "pr_author=$(jq",
  "refs/pull/$number/head",
  "canonical base-repository ref first",
  'git fetch "$head_clone_url"',
  "head_clone_url",
  "reviewThreads",
  "collect-forgejo-context.sh",
  ".head.ref",
  "statuses.json",
  "thread resolution is unknown",
  "REQUEST_REVIEW",
  "recheck every prior finding",
  "git fetch --prune",
  "git worktree add --detach",
  "headRefOid",
  ".head.sha",
  "gh pr checks",
  "branch_protections",
  "APPROVE",
  "APPROVED",
  "REQUEST_CHANGES",
  "new_position",
  "second head check",
  "never retry blindly",
]) check(`forge operations contain ${phrase}`, has(forge, phrase));
check(
  "forge operations do not infer unresolved replies",
  !has(forge, ".resolver == null"),
);
check(
  "forge operations embed no generic Forgejo pager",
  !has(forge, "fetch_forgejo_pages"),
);
```

- [x] Run `node tests/flow-reviewing-prs.test.mjs`. Confirm it fails because the reference still embeds the generic pager, selects `REQUEST_REVIEW`, and infers unresolved state from every null resolver.
- [x] Replace the complete `## Forgejo packet` section through the line before `## Exact-head worktree` in `shared/skills/flow-reviewing-prs/references/forge-operations.md` with:

````markdown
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
````

In the final verification paragraph, replace the Forgejo clause with:

```markdown
and against `tea` 0.14.1 plus the literal Forgejo 16.0.2 routes, response
structs, and review implementation on 2026-08-21.
```

- [x] Run `node tests/flow-reviewing-prs.test.mjs` and `node tests/forgejo-context-collector.test.mjs`. Confirm both pass.
- [x] Run `bash tests/run.sh`. Confirm the full suite passes.
- [x] Commit exactly:

```bash
git add tests/flow-reviewing-prs.test.mjs \
  shared/skills/flow-reviewing-prs/references/forge-operations.md
git commit -m "fix: use tested Forgejo review collection"
```

> **Executed with one approved addition:** Task 2 also replaced GitHub's
> deprecated diff-relative `position` inline field with `line` and `side`
> (plus `start_line`/`start_side` for ranges), and re-verified both forges
> against live sources on 2026-08-22. Commits `19dd239` and `df0415a`.

### Task 3: Add and register the review orchestrator

**Files:**

- Modify: `tests/flow-skills.test.mjs`
- Modify: `tests/flow-reviewing-prs.test.mjs`
- Modify: `shared/skills/flow-using-skills/SKILL.md`
- Create: `shared/skills/flow-reviewing-prs/SKILL.md`

- [x] Write the failing tests. In `tests/flow-skills.test.mjs`, add `"flow-reviewing-prs"` to the required phrases for `flow-using-skills`, and add this `EXPECTED` entry before `flow-finishing`:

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
check(
  "flow-using-skills lists review skill",
  has(usingSkills, "flow-reviewing-prs"),
);
for (const phrase of [
  "existing pull request",
  "forge-status retrieval",
  "exact head",
  "general lens always runs",
  "in parallel",
  "injected model ladder",
  "stronger model",
  "Agent reports are claims",
  "submitted verdict",
  "thread resolution is unknown",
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

- [x] Run `node tests/flow-skills.test.mjs` and `node tests/flow-reviewing-prs.test.mjs`. Confirm they fail because the new skill and table entry do not exist.
- [x] Add this row to the skill table in `shared/skills/flow-using-skills/SKILL.md`:

```markdown
| flow-reviewing-prs  | The user wants to review or re-review an existing pull request             |
```

Create `shared/skills/flow-reviewing-prs/SKILL.md` with:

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

Read the current account's latest submitted verdict, reviewed commit, summary,
inline comments, and findings not proven resolved. Forgejo thread resolution is
unknown: recheck every prior finding. Compare that tree to the new head to
verify each fix and inspect new code, even after a force-push. Also review the
full pull request range for regressions. Ambiguous prior commit: ask, never
guess.

## 2. Select and dispatch lenses

The general lens always runs. Read
[`references/review-lenses.md`](references/review-lenses.md). Add tests, silent
failures, comments, types and Domain-Driven Design, and simplicity only when
their applicability rules match.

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
- A failing required check is `Important`; unavailable required-check evidence
  is comment-only.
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

- [x] Run `node tests/flow-skills.test.mjs`, `node tests/flow-reviewing-prs.test.mjs`, `node tests/forgejo-context-collector.test.mjs`, and `node tests/skills-content-guard.test.mjs`. Confirm all pass and the new `SKILL.md` is at most 120 lines.
- [x] Run `bash tests/run.sh` and `scripts/ai-stack verify`. Confirm the full suite and Pi wiring verification pass.
- [x] Run language-server diagnostics on all edited JavaScript and Markdown files, `bash -n` on the collector, and `lens_diagnostics mode=all`. Fix every blocking finding.
- [x] Compare `git diff d09ad51..HEAD -- shared/skills tests` against the approved specification section by section. Confirm every acceptance criterion is implemented and no extra behavior was added.
- [x] Commit exactly:

```bash
git add tests/flow-skills.test.mjs tests/flow-reviewing-prs.test.mjs \
  shared/skills/flow-using-skills/SKILL.md \
  shared/skills/flow-reviewing-prs/SKILL.md
git commit -m "feat: add pull request reviewing flow"
```

## Review notes

- Forgejo 16.0.2 source at tag `v16.0.2` proves that pull reviews, pull commits, pull files, and combined commit status accept page and limit parameters.
- The same source proves that issue comments, per-review comments, and branch protections do not accept page or limit parameters.
- Combined status defaults to a limited page and wraps page items in `.statuses`.
- The web conversation template resolves only the first comment, while the REST comment object has no parent or thread identifier. Resolver-less replies therefore do not prove an unresolved thread.
- `REQUEST_REVIEW` is a distinct review state, not a submitted verdict.
- Review GitHub publication fields against the current `gh` manual and REST endpoint before final acceptance.
- Keep field validation pending until two or three clean real pull request reviews.
