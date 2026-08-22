// Behavioral contracts for the read-only Forgejo review packet collector.
// Dependency-free. Run: node tests/forgejo-context-collector.test.mjs
// tier: shared
import { spawnSync } from "node:child_process";
import {
  accessSync,
  chmodSync,
  constants as fsConstants,
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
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

function resolveExecutable(name) {
  for (const directory of (process.env.PATH ?? "").split(path.delimiter)) {
    const candidate = path.join(directory || ".", name);
    try {
      accessSync(candidate, fsConstants.X_OK);
      return candidate;
    } catch {
      continue;
    }
  }
  throw new Error(`cannot resolve ${name} from the parent PATH`);
}

const realExecutables = Object.fromEntries(
  ["jq", "sort", "uniq", "grep", "stat"].map((name) => [
    name,
    resolveExecutable(name),
  ]),
);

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
const latestCommit = scenario === "empty-selected-commit" ? "" : "later-head";
const latestReview = scenario === "request-changes"
  ? {id:15, user:{login:"reviewer"}, state:"REQUEST_CHANGES",
     submitted_at:"2026-11-01T01:15:00-05:00", commit_id:latestCommit,
     dismissed:false}
  : scenario === "dismissed-verdict"
    ? {id:16, user:{login:"reviewer"}, state:"APPROVED",
       submitted_at:"2026-11-01T01:15:00-05:00", commit_id:latestCommit,
       dismissed:true}
    : {id:14, user:{login:"reviewer"}, state:"COMMENT",
       submitted_at:"2026-11-01T01:15:00-05:00", commit_id:latestCommit,
       dismissed:false};
const reviews = [
  {id:10, user:{login:"reviewer"}, state:"APPROVED",
   submitted_at:"2026-11-01T01:30:00-04:00", commit_id:"old-head", dismissed:false},
  {id:11, user:{login:"reviewer"}, state:"REQUEST_REVIEW",
   submitted_at:"2026-11-01T01:45:00-04:00", commit_id:"request-head", dismissed:false},
  {id:12, user:{login:"reviewer"}, state:"PENDING",
   submitted_at:"2026-11-01T01:00:00-05:00", commit_id:"pending-head", dismissed:false},
  {id:13, user:{login:"someone-else"}, state:"COMMENT",
   submitted_at:"2026-11-01T01:10:00-05:00", commit_id:"other-head", dismissed:false},
  latestReview,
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
  if (scenario === "no-reviews") {
    body = [];
  } else if (scenario === "bad-review-id" && page === 1) {
    body = [{id:{bad:1}}];
  } else if (page === 1) body = reviews.slice(0, 2);
  else if (page === 2) body = reviews.slice(2);
  else body = [];
} else if (pathname.endsWith("/pulls/7/commits")) {
  if (scenario === "repeat") body = [{sha:"commit-1"}];
  else if (scenario === "page-ceiling") body = [{sha:"commit-" + page}];
  else if (scenario === "bad-commit-sha" && page === 1) body = [{sha:{bad:1}}];
  else if (page === 1) body = [{sha:"commit-1"}];
  else if (page === 2) body = [{sha:"commit-2"}];
  else body = [];
} else if (pathname.endsWith("/pulls/7/files")) {
  if (scenario === "bad-filename" && page === 1) body = [{filename:{bad:1}}];
  else if (page === 1) body = [{filename:"src/a.js"}];
  else if (page === 2) body = [{filename:"src/b.js"}];
  else body = [];
} else if (pathname.endsWith("/issues/7/comments")) {
  body = Array.from({length:55}, (_, id) =>
    ({id:id + 1, body:"issue-" + (id + 1)}));
} else if (pathname.endsWith("/branch_protections")) {
  body = Array.from({length:55}, (_, id) =>
    ({id:id + 1, branch_name:"branch-" + (id + 1)}));
} else if (pathname.endsWith("/commits/new-head/status")) {
  if (scenario === "bad-status-id" && page === 1) {
    body = {statuses:[{id:{bad:1}, context:"ci/test", status:"success"}]};
  } else if (page === 1) {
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
  if (reviewId === 14) {
    body = [
      {id:201, pull_request_review_id:14, body:"root",
       resolver:{login:"maintainer"}},
      {id:202, pull_request_review_id:14, body:"reply", resolver:null},
    ];
  } else if (reviewId === 15) {
    body = [
      {id:203, pull_request_review_id:15, body:"request changes finding",
       resolver:null},
    ];
  } else if (reviewId === 16) {
    body = [
      {id:204, pull_request_review_id:16, body:"dismissed review finding",
       resolver:null},
    ];
  } else {
    body = [];
  }
}
process.stdout.write(JSON.stringify(body) + "\n");
`,
);
chmodSync(fakeTea, 0o755);

const fakeTimeout = path.join(fakeBin, "timeout");
writeFileSync(
  fakeTimeout,
  String.raw`#!/usr/bin/env node
import { appendFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const timeoutArgs = process.argv.slice(2);
appendFileSync(process.env.FAKE_TIMEOUT_LOG, timeoutArgs.join(" ") + "\n");
const hasKillGrace =
  timeoutArgs[0] === "-k" &&
  timeoutArgs[1] === "5s" &&
  timeoutArgs[2] === "30s";
if (process.env.FAKE_TEA_SCENARIO === "term-ignoring") {
  if (!hasKillGrace) {
    console.error("fake timeout requires a five-second kill grace");
    process.exit(98);
  }
  console.error("fake timeout killed a TERM-ignoring child after the grace period");
  process.exit(124);
}
const [duration, command, ...args] = hasKillGrace
  ? timeoutArgs.slice(2)
  : timeoutArgs;
if (process.env.FAKE_TEA_SCENARIO === "timeout-fails") {
  console.error("fake timeout expired");
  process.exit(124);
}
const result = spawnSync(command, args, {stdio:"inherit", timeout:5000});
process.exit(result.status ?? 1);
`,
);
chmodSync(fakeTimeout, 0o755);

const fakeJq = path.join(fakeBin, "jq");
writeFileSync(
  fakeJq,
  `#!/usr/bin/env bash
if [[ \${FAKE_JQ_FAIL_REVIEW_IDS:-} == 1 && $* == *'.[].id'* ]]; then
  echo "fake jq review identifier extraction failed" >&2
  exit 97
fi
exec "$REAL_JQ" "$@"
`,
);
chmodSync(fakeJq, 0o755);

const fakeStat = path.join(fakeBin, "stat");
writeFileSync(
  fakeStat,
  `#!/usr/bin/env bash
printf '%s\\n' "$*" >>"$FAKE_STAT_LOG"
if [[ \${FAKE_STAT_BSD_ONLY:-} == 1 ]]; then
  if [[ $1 == -c ]]; then
    echo "fake BSD stat rejects GNU -c" >&2
    exit 94
  fi
  if [[ $1 == -f && \${2:-} == %Lp ]]; then
    shift 2
    exec "$REAL_STAT" -c '%a' -- "$@"
  fi
  echo "fake BSD stat received unexpected arguments: $*" >&2
  exit 95
fi
exec "$REAL_STAT" "$@"
`,
);
chmodSync(fakeStat, 0o755);

for (const [tool, status] of [
  ["sort", 91],
  ["uniq", 92],
  ["grep", 93],
]) {
  const fakeTool = path.join(fakeBin, tool);
  writeFileSync(
    fakeTool,
    `#!/usr/bin/env bash
if [[ \${FAKE_TOOL_FAILURE:-} == ${tool} ]]; then
  echo "fake ${tool} failure" >&2
  exit ${status}
fi
exec "$REAL_${tool.toUpperCase()}" "$@"
`,
  );
  chmodSync(fakeTool, 0o755);
}

function runCollector(
  scenario,
  packet = path.join(sandbox, scenario),
  createPacket = true,
) {
  const log = path.join(sandbox, `${scenario}.log`);
  const statLog = path.join(sandbox, `${scenario}.stat.log`);
  const timeoutLog = path.join(sandbox, `${scenario}.timeout.log`);
  if (createPacket) mkdirSync(packet, { mode: 0o700 });
  const startedAt = Date.now();
  const result = spawnSync("bash", [collector, "7", packet], {
    encoding: "utf8",
    timeout: 30000,
    env: {
      ...process.env,
      PATH: `${fakeBin}:${process.env.PATH}`,
      REAL_JQ: realExecutables.jq,
      REAL_SORT: realExecutables.sort,
      REAL_UNIQ: realExecutables.uniq,
      REAL_GREP: realExecutables.grep,
      REAL_STAT: realExecutables.stat,
      FAKE_JQ_FAIL_REVIEW_IDS: scenario === "jq-review-ids" ? "1" : "",
      FAKE_TOOL_FAILURE: scenario.endsWith("-fails")
        ? scenario.slice(0, -"-fails".length)
        : "",
      FAKE_TEA_LOG: log,
      FAKE_STAT_LOG: statLog,
      FAKE_STAT_BSD_ONLY: scenario === "bsd-stat" ? "1" : "",
      FAKE_TIMEOUT_LOG: timeoutLog,
      FAKE_TEA_SCENARIO: scenario,
    },
  });
  const calls = existsSync(log)
    ? readFileSync(log, "utf8").trim().split("\n").filter(Boolean)
    : [];
  const statCalls = existsSync(statLog)
    ? readFileSync(statLog, "utf8").trim().split("\n").filter(Boolean)
    : [];
  const timeoutCalls = existsSync(timeoutLog)
    ? readFileSync(timeoutLog, "utf8").trim().split("\n").filter(Boolean)
    : [];
  return {
    packet,
    calls,
    result,
    statCalls,
    timeoutCalls,
    elapsedMs: Date.now() - startedAt,
  };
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
  complete.calls.filter((call) => call.includes("/issues/7/comments"))
    .length === 1,
);
check(
  "55 branch protections require exactly one request",
  complete.calls.filter((call) => call.includes("/branch_protections"))
    .length === 1,
);
const reviewCommentCalls = complete.calls.filter((call) =>
  /\/reviews\/\d+\/comments/.test(call),
);
check(
  "each review comments endpoint is requested once",
  reviewCommentCalls.length === 5,
);
check(
  "nonpaged endpoints receive no page parameter",
  [
    ...complete.calls.filter(
      (call) =>
        call.includes("/issues/7/comments") ||
        call.includes("/branch_protections"),
    ),
    ...reviewCommentCalls,
  ].every((call) => !call.includes("page=")),
);
for (const resource of ["reviews", "commits", "files"]) {
  check(
    `${resource} collection reads through the empty terminal page`,
    complete.calls.filter(
      (call) =>
        call.includes(`/pulls/7/${resource}`) &&
        !/\/reviews\/\d+\/comments/.test(call),
    ).length === 3,
  );
  check(
    `all ${resource} pages are merged`,
    loadJson(path.join(complete.packet, `${resource}.json`)).length ===
      (resource === "reviews" ? 5 : 2),
  );
}
check(
  "status collection reads through the empty terminal page",
  complete.calls.filter((call) => call.includes("/commits/new-head/status"))
    .length === 3,
);
const statuses = loadJson(path.join(complete.packet, "statuses.json"));
check("all status pages are merged", statuses.length === 2);
check(
  "required status found only on a later page is retained",
  statuses.some((status) => status.context === "required/late"),
);
const previous = loadJson(path.join(complete.packet, "previous-review.json"));
check(
  "API order selects the later submitted verdict across timezone offsets",
  previous.id === 14,
);
const previousContext = loadJson(
  path.join(complete.packet, "previous-review-context.json"),
);
check(
  "Forgejo thread resolution remains unknown",
  previousContext.thread_resolution === "unknown",
);
check(
  "every prior finding must be rechecked",
  previousContext.recheck_all_findings === true,
);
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
check(
  "every Forgejo request uses the bounded timeout wrapper",
  complete.timeoutCalls.length === complete.calls.length &&
    complete.timeoutCalls.every((call) =>
      call.startsWith("-k 5s 30s tea api "),
    ),
);

// arrange
// The API-ordered latest submitted verdict requests changes.

// act
const requestChanges = runCollector("request-changes");

// assert
check(
  "REQUEST_CHANGES collection exits zero",
  requestChanges.result.status === 0,
);
const requestChangesPrevious = loadJson(
  path.join(requestChanges.packet, "previous-review.json"),
);
const requestChangesComments = loadJson(
  path.join(requestChanges.packet, "previous-review-comments.json"),
);
check(
  "REQUEST_CHANGES is selected as the prior verdict",
  requestChangesPrevious.id === 15 &&
    requestChangesPrevious.state === "REQUEST_CHANGES",
);
check(
  "REQUEST_CHANGES selects only its associated comments",
  requestChangesComments.length === 1 &&
    requestChangesComments[0].pull_request_review_id === 15,
);

// arrange
// The API-ordered latest submitted verdict was dismissed by Forgejo.

// act
const dismissedVerdict = runCollector("dismissed-verdict");

// assert
check(
  "dismissed verdict collection exits zero",
  dismissedVerdict.result.status === 0,
);
const dismissedPrevious = loadJson(
  path.join(dismissedVerdict.packet, "previous-review.json"),
);
const dismissedComments = loadJson(
  path.join(dismissedVerdict.packet, "previous-review-comments.json"),
);
check(
  "dismissed submitted verdict remains selected",
  dismissedPrevious.id === 16 && dismissedPrevious.state === "APPROVED",
);
check(
  "dismissed verdict preserves Forgejo's dismissed flag",
  dismissedPrevious.dismissed === true,
);
check(
  "dismissed verdict selects only its associated comments",
  dismissedComments.length === 1 &&
    dismissedComments[0].pull_request_review_id === 16,
);

// arrange
// The fake Forgejo server returns no prior reviews.

// act
const noReviews = runCollector("no-reviews");

// assert
check("an empty review list exits zero", noReviews.result.status === 0);
const noReviewsPreviousPath = path.join(
  noReviews.packet,
  "previous-review.json",
);
const noReviewsContextPath = path.join(
  noReviews.packet,
  "previous-review-context.json",
);
const noReviewsPrevious = existsSync(noReviewsPreviousPath)
  ? loadJson(noReviewsPreviousPath)
  : undefined;
const noReviewsContext = existsSync(noReviewsContextPath)
  ? loadJson(noReviewsContextPath)
  : undefined;
check(
  "an empty review list writes a null previous review",
  noReviewsPrevious === null,
);
check(
  "an empty review list creates initial-review context",
  noReviewsContext?.mode === "initial",
);
check(
  "an empty review list does not request review comments",
  !noReviews.calls.some((call) => /\/reviews\/\d+\/comments/.test(call)),
);
check(
  "an empty review list marks thread state not applicable",
  noReviewsContext?.thread_resolution === "not_applicable",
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
  repeated.calls.filter((call) => call.includes("/pulls/7/commits")).length ===
    2,
);

for (const [scenario, diagnostic] of [
  ["sort-fails", "failed to sort stable keys for reviews"],
  ["uniq-fails", "failed to identify duplicate stable keys for reviews"],
  ["grep-fails", "failed to compare stable keys for reviews"],
]) {
  // arrange
  // One pagination-check executable fails while valid Forgejo pages are read.

  // act
  const toolFailure = runCollector(scenario);

  // assert
  check(`${scenario} exits nonzero`, toolFailure.result.status !== 0);
  check(
    `${scenario} reports its pagination-check failure`,
    toolFailure.result.stderr.includes(diagnostic),
  );
}

for (const scenario of [
  "bad-review-id",
  "bad-commit-sha",
  "bad-filename",
  "bad-status-id",
]) {
  // arrange
  // The fake Forgejo response supplies an object where a typed stable key is required.

  // act
  const malformed = runCollector(scenario);

  // assert
  check(
    `${scenario} rejects a malformed stable key`,
    malformed.result.status !== 0 &&
      malformed.result.stderr.includes("stable key"),
  );
}

// arrange
// The fake jq fails only when extracting review IDs into the loop input file.

// act
const jqReviewIds = runCollector("jq-review-ids");

// assert
check(
  "review-ID extraction failure exits nonzero",
  jqReviewIds.result.status !== 0,
);
check(
  "review-ID extraction failure is reported",
  jqReviewIds.result.stderr.includes("failed to extract review identifiers"),
);

// arrange
// The fake timeout fails before it invokes tea.

// act
const timeoutFailure = runCollector("timeout-fails");

// assert
check("timeout failure exits nonzero", timeoutFailure.result.status !== 0);
check(
  "timeout failure preserves the timeout diagnostic",
  timeoutFailure.result.stderr.includes("fake timeout expired"),
);

// arrange
// The fake timeout represents a child that ignores timeout's initial SIGTERM.

// act
const termIgnoring = runCollector("term-ignoring");

// assert
check(
  "TERM-ignoring child receives the five-second kill-grace contract",
  termIgnoring.timeoutCalls.every((call) =>
    call.startsWith("-k 5s 30s tea api "),
  ),
);
check(
  "TERM-ignoring child timeout failure propagates",
  termIgnoring.result.status !== 0,
);
check(
  "TERM-ignoring child reports forced termination",
  termIgnoring.result.stderr.includes(
    "fake timeout killed a TERM-ignoring child after the grace period",
  ),
);
check(
  "TERM-ignoring child scenario remains bounded",
  termIgnoring.elapsedMs < 5000,
);

// arrange
// Every commits page is unique and non-empty, so only the hard page ceiling can stop it.

// act
const pageCeiling = runCollector("page-ceiling");

// assert
check("page ceiling exits nonzero", pageCeiling.result.status !== 0);
check(
  "page ceiling names the bounded resource",
  pageCeiling.result.stderr.includes(
    "pagination exceeded 100 pages for commits",
  ),
);
check(
  "page ceiling makes exactly 100 commit requests",
  pageCeiling.calls.filter((call) => call.includes("/pulls/7/commits"))
    .length === 100,
);

// arrange
const nonEmptyPacket = path.join(sandbox, "non-empty-packet");
const nonEmptySentinel = path.join(nonEmptyPacket, "sentinel.txt");
mkdirSync(nonEmptyPacket, { mode: 0o700 });
writeFileSync(nonEmptySentinel, "preserve me");

// act
const nonEmpty = runCollector("non-empty", nonEmptyPacket, false);

// assert
check(
  "non-empty private packet directory exits nonzero before API requests",
  nonEmpty.result.status !== 0 && nonEmpty.calls.length === 0,
);
check(
  "non-empty private packet directory reports the empty-directory requirement",
  nonEmpty.result.stderr.includes("packet directory must be empty"),
);
check(
  "non-empty private packet directory preserves its sentinel",
  readFileSync(nonEmptySentinel, "utf8") === "preserve me",
);

// arrange
const publicPacket = path.join(sandbox, "public-packet");
mkdirSync(publicPacket, { mode: 0o700 });
chmodSync(publicPacket, 0o755);

// act
const publicDirectory = runCollector("public-directory", publicPacket, false);

// assert
check(
  "empty 0755 packet directory exits nonzero before API requests",
  publicDirectory.result.status !== 0 && publicDirectory.calls.length === 0,
);
check(
  "empty 0755 packet directory reports the private-directory requirement",
  publicDirectory.result.stderr.includes("packet directory must be private"),
);

// arrange
// This fake stat rejects GNU syntax and translates the BSD permission query.

// act
const bsdStat = runCollector("bsd-stat");

// assert
check("BSD stat fallback exits zero", bsdStat.result.status === 0);
check(
  "BSD stat fallback follows a rejected GNU permission query",
  bsdStat.statCalls.length === 2 &&
    bsdStat.statCalls[0].startsWith("-c %a -- ") &&
    bsdStat.statCalls[1].startsWith("-f %Lp "),
);

// arrange
const symlinkTarget = path.join(sandbox, "symlink-target");
const symlinkPacket = path.join(sandbox, "symlink-packet");
mkdirSync(symlinkTarget, { mode: 0o700 });
symlinkSync(symlinkTarget, symlinkPacket);

// act
const symlinked = runCollector("symlink", symlinkPacket, false);

// assert
check(
  "symbolic-link packet directory exits nonzero",
  symlinked.result.status !== 0,
);
check(
  "symbolic-link packet directory is not overwritten",
  !existsSync(path.join(symlinkTarget, "reviewer.json")),
);

// arrange
// A trailing slash must not hide that the packet directory is a symbolic link.
const trailingSlashTarget = path.join(sandbox, "trailing-slash-target");
const trailingSlashPacket = path.join(sandbox, "trailing-slash-packet");
mkdirSync(trailingSlashTarget, { mode: 0o700 });
symlinkSync(trailingSlashTarget, trailingSlashPacket);

// act
const trailingSlashSymlink = runCollector(
  "trailing-slash-symlink",
  `${trailingSlashPacket}/`,
  false,
);

// assert
check(
  "trailing-slash symbolic-link packet directory fails before API requests",
  trailingSlashSymlink.result.status !== 0 &&
    trailingSlashSymlink.calls.length === 0,
);
check(
  "trailing-slash symbolic-link packet directory is not overwritten",
  !existsSync(path.join(trailingSlashTarget, "reviewer.json")),
);

for (const [scenario, suffix] of [
  ["trailing-dot-symlink", "/."],
  ["trailing-dot-slash-symlink", "/./"],
]) {
  // arrange
  // A trailing dot component must not hide that the packet directory is a symlink.
  const target = path.join(sandbox, `${scenario}-target`);
  const packet = path.join(sandbox, `${scenario}-packet`);
  mkdirSync(target, { mode: 0o700 });
  symlinkSync(target, packet);

  // act
  const result = runCollector(scenario, `${packet}${suffix}`, false);

  // assert
  check(
    `${suffix} symbolic-link packet directory fails before API requests`,
    result.result.status !== 0 && result.calls.length === 0,
  );
  check(
    `${suffix} symbolic-link packet directory does not mutate its target`,
    !existsSync(path.join(target, "forgejo-pages")),
  );
}

// arrange
// Mode 0300 permits known-name writes but prevents find from listing existing entries.
const unreadablePacket = path.join(sandbox, "unreadable-packet");
const unreadableSentinel = path.join(unreadablePacket, "reviewer.json");
mkdirSync(unreadablePacket, { mode: 0o700 });
writeFileSync(unreadableSentinel, "preserve me");
chmodSync(unreadablePacket, 0o300);

// act
const unreadableDirectory = runCollector(
  "unreadable-directory",
  unreadablePacket,
  false,
);
chmodSync(unreadablePacket, 0o700);

// assert
check(
  "unreadable non-empty packet directory fails before API requests",
  unreadableDirectory.result.status !== 0 &&
    unreadableDirectory.calls.length === 0,
);
check(
  "unreadable packet directory reports the inspection failure",
  unreadableDirectory.result.stderr.includes(
    "cannot inspect packet directory contents",
  ),
);
check(
  "unreadable packet directory preserves its sentinel",
  readFileSync(unreadableSentinel, "utf8") === "preserve me",
);

// arrange
// The API-ordered latest submitted review has no commit identity.

// act
const emptySelectedCommit = runCollector("empty-selected-commit");

// assert
check(
  "selected prior review without a commit identity exits nonzero",
  emptySelectedCommit.result.status !== 0,
);
check(
  "missing selected commit identity is reported",
  emptySelectedCommit.result.stderr.includes(
    "selected prior review has no usable commit identity",
  ),
);

console.log(`\n${checks - failures}/${checks} passed`);
if (failures) process.exit(1);
