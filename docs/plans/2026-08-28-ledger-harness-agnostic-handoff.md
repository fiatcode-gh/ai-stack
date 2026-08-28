# Harness-Agnostic Ledger Handoff Implementation Plan

> Execute with flow-executing-plans, task by task.

**Goal:** Move the `ledger-driven-development` skill to the shared tier and rewrite its architect/worker handoff on a per-story file mailbox, so any harness pair (Claude Code or pi, either role) can run an epic.
**Spec:** `docs/specs/2026-08-28-ledger-harness-agnostic-handoff-design.md`
**Status:** experiment — behavioral validation is a later field trial, out of this plan's scope.

## Global constraints

- Repo root: `/var/home/user/Development/Projects/fiatcode/ai-stack`. All paths below are repo-relative.
- Content under `shared/skills/` is read in place by pi. It must never contain the literal strings `Claude Code`, `` `Edit` ``, `` `Write` ``, `Edit tool`, `Write tool`, `Skill tool`, `weft:` (enforced by `tests/skills-content-guard.test.mjs`) and must never contain the marker string `harness-bound:` (enforced by `tests/tier-boundary.test.mjs`).
- Semantic neutrality beyond the literal list: the strings `claude -n` and `--bg` may appear only in `claude/skills/ledger-driven-development/references/harness-upgrades.md` (pinned by the test in Task 4).
- Every directory under `claude/skills/` must carry a `HARNESS-BOUND` file with a reason of 30 or more characters.
- All symlinks are relative, never absolute.
- Test runner: `node tests/<suite>.test.mjs` for one suite, `tests/run.sh` for all. Run `tests/run.sh` before every commit.
- Conventional commit messages.
- Do not touch: `docs/specs/2026-08-28-skill-token-efficiency-design.md` (unrelated uncommitted change in the working tree), `claude/marketplace/plugins/ledger-driven-development/` (plugin wiring is unchanged by design), `plugin.json` and `marketplace.json` descriptions (still accurate).

---

### Task 1: The shared handoff-protocol reference

**Files:**
- Create `shared/skills/ledger-driven-development/references/handoff-protocol.md`
- Modify `tests/ledger-skill.test.mjs`

- [x] Write the failing test. In `tests/ledger-skill.test.mjs`, insert this block immediately before the final `console.log(...)` / `if (fails) process.exit(1);` lines:

```js
// 6. The shared handoff-protocol reference (experiment: harness-agnostic
// handoff — docs/specs/2026-08-28-ledger-harness-agnostic-handoff-design.md).
// Phrases are matched against whitespace-collapsed text so a prose re-flow
// cannot silently break them.
const collapse = (s) => s.replace(/\s+/g, " ");
const protoPath = path.join(
	root,
	"shared/skills/ledger-driven-development/references/handoff-protocol.md",
);
check("shared handoff-protocol.md exists", existsSync(protoPath));
const proto = existsSync(protoPath)
	? collapse(readFileSync(protoPath, "utf8"))
	: "";
check(
	"protocol names both mailbox files",
	proto.includes("architect.md") && proto.includes("worker.md"),
);
check("protocol keeps the build report", proto.includes("BUILD-REPORT.md"));
check(
	"protocol states the single-writer rule",
	proto.includes("one single-writer file per side"),
);
check("protocol has the bounded poll", proto.includes("-nt"));
```

- [x] Run `node tests/ledger-skill.test.mjs` — confirm the five new checks fail (file missing).
- [x] Create `shared/skills/ledger-driven-development/references/handoff-protocol.md` with exactly this content:

```markdown
# The handoff channel — a file mailbox

How the architect session and a build session talk. Both sides follow this
protocol, and it is the same on every pair of harnesses, because its only
transport is the filesystem.

## Two layers: the floor and the upgrades

- **The floor** is this protocol: mailbox files, a bounded foreground poll for
  a blocked worker, the user relaying between idle sessions. The floor alone
  completes an epic on any pair of harnesses.
- **An upgrade** is an optional convenience one harness offers — live dispatch
  to a named session, a background watch that wakes an idle session when mail
  arrives. Upgrades remove a manual step; they never change the files or the
  rules. A `references/harness-upgrades.md` file, when present in your copy of
  this skill, lists the upgrades your harness offers.

The boundary test: remove an upgrade and the epic still finishes — the user
pokes a session by hand where it would have woken itself. Remove a floor piece
and the sessions can no longer exchange questions and answers at all.

Rejected outright, not deferred: any broker daemon, message queue, socket, or
other stateful intermediary. This method exists because sessions and channels
die and files survive; a broker reintroduces the failure the ledger was
designed against.

## The mailbox

One directory per story, beside the ledger, with one single-writer file per
side. Nobody shares a write target — a shared record has already produced a
real two-writer collision once.

    <ledger home>/handoff/<story>/
      architect.md    # architect writes: dispatch note, answers, corrections
      worker.md       # worker writes: questions, pre-declared deviations,
                      # done and blocked notices
      BUILD-REPORT.md # worker writes once, at the end

Entry format, appended to the bottom of the writer's own file:

    ## <seq> — <architect|worker> — <ISO timestamp>
    <body>

- "New mail" means: the other side's file has an entry newer than the last one
  I read.
- A restarted or compacted session re-reads both files and the build prompt,
  and is fully re-bound. The record is the channel, so every correction is
  written down by construction.
- When the story closes, the two files are merged chronologically into the
  ledger's `Handoff history`.
- A correction that changes a locked decision or the shape of the spec is
  promoted to a ledger decision entry before the worker continues.

## Dispatch (architect → worker)

User-brokered on every pair — the user creates the build session, and that
gesture is what authorizes it. The architect prepares everything, appends the
dispatch note as entry 1 of `architect.md`, then stops and gives the user the
pointer prompt to paste as the worker's first message:

> You are the build session for `<STORY>`. First command:
> `cd <worktree> && pwd` — confirm the output. Read in full and execute:
> `<build prompt path>`. Converse with the architect only through
> `<handoff directory>`: append entries to `worker.md`, read answers from
> `architect.md`. Your ordinary printed output reaches nobody.

Worth recording as a ledger decision when it applies: an unattended build
session acts without prompting its user, so creating one pre-approves a whole
session's worth of writes in a single gesture.

## Mid-flight questions (worker ↔ architect)

The worker appends the question to `worker.md`, then waits with a bounded
foreground poll. A blocked worker has nothing else to do, so blocking in the
foreground is correct behavior, and it needs no background-task capability.
Run from the story's handoff directory; after every read of `architect.md`,
stamp it, then wait:

    touch .worker-last-read
    timeout 570 sh -c 'until [ architect.md -nt .worker-last-read ]; do sleep 15; done'

Exit 0 means new mail: read it, stamp again, continue. Exit 124 means the
timeout fired: poll again if the wait is still worth it, or stop and tell your
user:

> I asked the architect a question in the mailbox and got no answer — please
> poke the architect session.

The loop always closes through the human, with latency. It never deadlocks.
Keep the timeout under your harness's own shell-command cap.

The architect answers by appending to `architect.md`. While a build is out,
the architect checks the mailbox **between work units and at every turn
start** — a check is an instant read, not a wait — so an actively working
architect answers within one work unit with no waiting machinery.

## Completion (worker → architect)

The worker writes `BUILD-REPORT.md`, appends a done notice to `worker.md`,
and stops. The architect learns of it from its interleaved checks, from an
idle-wake upgrade where one exists, or from the user saying so. The report is
on disk unconditionally, so a wave can finish while nobody is listening and
lose nothing.

## What the channel does not carry

No authorization. Not for pushes, pull requests, reviewer requests, merges,
or anything sent to a stakeholder. Those need the user's explicit approval,
per round, and nothing in the mailbox can grant them.
```

- [x] Run `node tests/ledger-skill.test.mjs` — all checks pass. Run `node tests/skills-content-guard.test.mjs` and `node tests/tier-boundary.test.mjs` — both pass (the new file is neutral and carries no marker string). Run `tests/run.sh` — all suites pass.
- [x] Commit:

```sh
git add shared/skills/ledger-driven-development tests/ledger-skill.test.mjs
git commit -m "feat(ledger): add harness-agnostic handoff protocol reference (file mailbox)"
```

---

### Task 2: The Claude-tier harness-upgrades reference

**Files:**
- Create `claude/skills/ledger-driven-development/references/harness-upgrades.md`
- Modify `claude/skills/ledger-driven-development/HARNESS-BOUND`
- Modify `tests/ledger-skill.test.mjs`

- [x] Write the failing test. In `tests/ledger-skill.test.mjs`, insert this block immediately after the Task 1 block (still before the summary lines). Note `canonical` already points at `claude/skills/ledger-driven-development` in the current test:

```js
// 7. The Claude-tier upgrades reference: a real file in the Claude-only tier,
// where session-launch vocabulary is permitted.
const upPath = path.join(canonical, "references/harness-upgrades.md");
check("claude harness-upgrades.md exists", existsSync(upPath));
const up = existsSync(upPath) ? collapse(readFileSync(upPath, "utf8")) : "";
check(
	"upgrades carry the named-session handshake",
	up.includes("claude -n <branch> --bg"),
);
check("upgrades carry the background watch", up.includes("run_in_background"));
check("upgrades keep the mailbox as the record", up.includes("worker.md"));
```

- [x] Run `node tests/ledger-skill.test.mjs` — confirm the four new checks fail.
- [x] Create `claude/skills/ledger-driven-development/references/harness-upgrades.md` with exactly this content (the handshake material is salvaged from the current `references/build-prompt.md` "Handing off" section, which Task 4 deletes):

```markdown
# Harness upgrades — Claude Code

Optional conveniences Claude Code adds on top of the file mailbox protocol
(`references/handoff-protocol.md`). Every rule there still applies. In
particular the mailbox files are still written — the dispatch note, every
answer — so the record stays complete even when a live channel also carries
the message. The mailbox is the record; the live message is the doorbell.

## Live dispatch: the named-session handshake

**The session's name is the branch name.** That is the whole binding
mechanism; there is no token.

1. The architect prepares the worktree, spec, build prompt and mailbox, then
   stops and tells the user the exact command to run:

       cd <worktree> && claude -n <branch> --bg

2. The user runs it and says go. **Only the user does this** — creation is
   authorization, exactly as in the floor protocol.
3. The architect lists peer sessions, finds the row whose name is the branch,
   and sends it the same pointer prompt the user would otherwise paste.

**Address it as `name [ref]`, not the bare name.** A first cross-session send
to a bare name is refused with a confirmation prompt naming the ref — read the
ref off the listing and re-send. This is a guard against hitting the wrong
session, not a bug to work around.

🔴 **`--bg` is mandatory, not a preference.** An interactive session holds an
incoming cross-session message behind an approval gate, **and that gate
expires** — the dispatch is silently dropped and both sides wait on each
other. Measured in the field: it burned a real handoff. Do not offer
interactive as an alternative for build sessions.

To watch a background session, use `claude logs <id>` — read-only. Attaching
converts it to interactive; don't.

## Live replies from the worker

A Claude Code worker may message the architect session directly (the recipient
is the sender of its dispatch) *in addition to* appending to `worker.md` —
never instead of it.

## Idle wake: the background mailbox watch

While a build is out, the architect can start a background shell watch so an
idle session wakes when mail arrives, instead of relying only on interleaved
checks or the user:

    # Bash tool with run_in_background: true, from the story's handoff dir
    touch .architect-last-read
    timeout 3600 sh -c 'until [ worker.md -nt .architect-last-read ]; do sleep 30; done'

When the command exits, the harness re-invokes the session: read the mailbox,
stamp, answer, and restart the watch if the story is still open. Exit 124 is a
quiet hour, which is normal for a long build — just restart it.
```

- [x] Overwrite `claude/skills/ledger-driven-development/HARNESS-BOUND` with exactly:

```
Carries only the Claude-session upgrades to the shared ledger skill's file
mailbox protocol: named background sessions (claude -n <branch> --bg),
cross-session messaging with [ref] addressing, and the background mailbox
watch. These mechanisms exist only on this harness; everything else about the
skill lives in shared/skills/ and is composed into this directory by symlink.
```

- [x] Run `node tests/ledger-skill.test.mjs` and `node tests/tier-boundary.test.mjs` — pass. Run `tests/run.sh` — all suites pass.
- [x] Commit:

```sh
git add claude/skills/ledger-driven-development tests/ledger-skill.test.mjs
git commit -m "feat(ledger): add claude harness-upgrades reference, rewrite HARNESS-BOUND for the overlay role"
```

---

### Task 3: Move the skill to shared/, compose the Claude tier from symlinks

**Files:**
- Move `claude/skills/ledger-driven-development/SKILL.md` → `shared/skills/ledger-driven-development/SKILL.md`
- Move `claude/skills/ledger-driven-development/references/{architect-handoff,build-prompt,ledger-skeleton,recon-and-spec,verification-doctrine}.md` → `shared/skills/ledger-driven-development/references/`
- Create symlinks in `claude/skills/ledger-driven-development/` (see below)
- Rewrite `tests/ledger-skill.test.mjs` (full replacement)

The moved content is NOT reworded in this task — it currently contains no
string the content guard bans (verified by grep on 2026-08-28), so the move is
green on its own. Rewording is Task 4.

- [x] Write the failing test: replace the entire content of `tests/ledger-skill.test.mjs` with:

```js
// Structural guard for the ledger-driven-development skill across tiers.
//
// The skill's canonical content lives in shared/skills/ (harness-neutral,
// consumed in place by Pi). The Claude tier at claude/skills/ keeps one real
// file — the harness-upgrades reference — plus HARNESS-BOUND, and composes the
// full skill directory out of relative symlinks, so the Claude plugin ships
// the shared content plus the upgrades file. Never assert harness-neutrality
// here: skills-content-guard.test.mjs owns that for the shared side.
//
// Dependency-free. Run: node tests/ledger-skill.test.mjs
// tier: cross
import {
	existsSync,
	lstatSync,
	readFileSync,
	readlinkSync,
	realpathSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const SKILL = "ledger-driven-development";
const shared = path.join(root, "shared/skills", SKILL);
const claude = path.join(root, "claude/skills", SKILL);
const pluginDir = path.join(root, "claude/marketplace/plugins", SKILL);

const SHARED_REFS = [
	"architect-handoff.md",
	"build-prompt.md",
	"handoff-protocol.md",
	"ledger-skeleton.md",
	"recon-and-spec.md",
	"verification-doctrine.md",
];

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
const collapse = (s) => s.replace(/\s+/g, " ");
const relSymlinkTo = (link, target) => {
	try {
		return (
			lstatSync(link).isSymbolicLink() &&
			!path.isAbsolute(readlinkSync(link)) &&
			realpathSync(link) === realpathSync(target)
		);
	} catch {
		return false;
	}
};

// 1. Canonical source in shared/, with frontmatter the harness can parse.
const skillMd = path.join(shared, "SKILL.md");
check("shared SKILL.md exists", existsSync(skillMd));
const text = existsSync(skillMd) ? readFileSync(skillMd, "utf8") : "";
const fm = /^---\n([\s\S]*?)\n---/.exec(text);
check("frontmatter block present", fm !== null);
check(
	"frontmatter declares the skill name",
	fm !== null && new RegExp(`^name:\\s*${SKILL}\\s*$`, "m").test(fm[1]),
);
check(
	"frontmatter carries a description",
	fm !== null && /^description:\s*\S/m.test(fm[1]),
);

// 2. Shared references: all real files. The upgrades file must never leak into
// the tree Pi reads in place.
for (const ref of SHARED_REFS) {
	const p = path.join(shared, "references", ref);
	check(
		`shared reference is a real file: ${ref}`,
		existsSync(p) && !lstatSync(p).isSymbolicLink(),
	);
}
check(
	"harness-upgrades.md is NOT under shared/",
	!existsSync(path.join(shared, "references/harness-upgrades.md")),
);

// 3. The Claude tier composes shared content plus the upgrades reference.
check(
	"claude SKILL.md is a relative symlink to shared",
	relSymlinkTo(path.join(claude, "SKILL.md"), skillMd),
);
for (const ref of SHARED_REFS)
	check(
		`claude references/${ref} is a relative symlink to shared`,
		relSymlinkTo(
			path.join(claude, "references", ref),
			path.join(shared, "references", ref),
		),
	);
const upPath = path.join(claude, "references/harness-upgrades.md");
check(
	"claude harness-upgrades.md is a real file",
	existsSync(upPath) && !lstatSync(upPath).isSymbolicLink(),
);

// 4. The marketplace consumes the composed Claude directory in place.
const link = path.join(pluginDir, "skills", SKILL);
check("marketplace skill symlink exists", existsSync(link));
check(
	"symlink resolves to claude/skills/<skill>",
	existsSync(link) && realpathSync(link) === realpathSync(claude),
);
check(
	"symlink is relative, not absolute",
	existsSync(link) && !path.isAbsolute(readlinkSync(link)),
);

// 5. Plugin manifest and marketplace registration.
const manifestPath = path.join(pluginDir, ".claude-plugin/plugin.json");
check("plugin.json exists", existsSync(manifestPath));
const plugin = existsSync(manifestPath)
	? JSON.parse(readFileSync(manifestPath, "utf8"))
	: {};
check("plugin.json name matches the plugin directory", plugin.name === SKILL);
check(
	"plugin.json carries a description",
	typeof plugin.description === "string" && plugin.description.length > 0,
);
const mkt = JSON.parse(
	readFileSync(
		path.join(root, "claude/marketplace/.claude-plugin/marketplace.json"),
		"utf8",
	),
);
const entry = (mkt.plugins ?? []).find((p) => p.name === SKILL);
check("plugin registered in marketplace.json", entry !== undefined);
check(
	"marketplace entry points at ./plugins/<skill>",
	entry?.source === `./plugins/${SKILL}`,
);

// 6. Every reference the shared SKILL.md names resolves in the COMPOSED Claude
// directory — the superset a Claude session actually reads. (Pi reads the
// shared tree, where harness-upgrades.md is deliberately absent; SKILL.md may
// only mention it conditionally, which Task 4 introduces.)
const named = [...text.matchAll(/references\/([a-z0-9-]+\.md)/g)].map(
	(m) => m[1],
);
check("SKILL.md names at least one reference file", named.length > 0);
for (const ref of [...new Set(named)])
	check(
		`named reference resolves in composed dir: references/${ref}`,
		existsSync(path.join(claude, "references", ref)),
	);

// 7. Handoff-protocol content pins (experiment:
// docs/specs/2026-08-28-ledger-harness-agnostic-handoff-design.md). Matched
// whitespace-collapsed so a prose re-flow cannot silently break them.
const proto = collapse(
	readFileSync(path.join(shared, "references/handoff-protocol.md"), "utf8"),
);
check(
	"protocol names both mailbox files",
	proto.includes("architect.md") && proto.includes("worker.md"),
);
check("protocol keeps the build report", proto.includes("BUILD-REPORT.md"));
check(
	"protocol states the single-writer rule",
	proto.includes("one single-writer file per side"),
);
check("protocol has the bounded poll", proto.includes("-nt"));

// 8. Upgrades-reference content pins.
const up = collapse(readFileSync(upPath, "utf8"));
check(
	"upgrades carry the named-session handshake",
	up.includes("claude -n <branch> --bg"),
);
check("upgrades carry the background watch", up.includes("run_in_background"));
check("upgrades keep the mailbox as the record", up.includes("worker.md"));

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
```

- [x] Run `node tests/ledger-skill.test.mjs` — confirm the shared-tier and symlink checks fail (content not moved yet).
- [x] Move the content and build the composed directory:

```sh
cd /var/home/user/Development/Projects/fiatcode/ai-stack
git mv claude/skills/ledger-driven-development/SKILL.md shared/skills/ledger-driven-development/SKILL.md
for f in architect-handoff build-prompt ledger-skeleton recon-and-spec verification-doctrine; do
  git mv "claude/skills/ledger-driven-development/references/$f.md" "shared/skills/ledger-driven-development/references/$f.md"
done
ln -s ../../../shared/skills/ledger-driven-development/SKILL.md claude/skills/ledger-driven-development/SKILL.md
for f in architect-handoff build-prompt handoff-protocol ledger-skeleton recon-and-spec verification-doctrine; do
  ln -s "../../../../shared/skills/ledger-driven-development/references/$f.md" "claude/skills/ledger-driven-development/references/$f.md"
done
git add claude/skills/ledger-driven-development
```

- [x] Verify the chain resolves through the plugin path (two symlink hops):

```sh
head -3 claude/marketplace/plugins/ledger-driven-development/skills/ledger-driven-development/SKILL.md
head -3 claude/marketplace/plugins/ledger-driven-development/skills/ledger-driven-development/references/handoff-protocol.md
```

Both must print file content, not an error.

- [x] Run `node tests/ledger-skill.test.mjs` — all pass. Run `tests/run.sh` — all suites pass (the content guard now scans the moved files; they contain no banned literal string).
- [x] Commit:

```sh
git add -A shared/skills/ledger-driven-development claude/skills/ledger-driven-development tests/ledger-skill.test.mjs
git commit -m "refactor(ledger): move skill content to shared tier, compose claude overlay by symlink"
```

---

### Task 4: Rewrite the handoff on the mailbox protocol (content surgery)

**Files:**
- Modify `shared/skills/ledger-driven-development/SKILL.md`
- Modify `shared/skills/ledger-driven-development/references/build-prompt.md`
- Modify `shared/skills/ledger-driven-development/references/architect-handoff.md`
- Modify `shared/skills/ledger-driven-development/references/ledger-skeleton.md`
- Modify `tests/ledger-skill.test.mjs`

- [x] Write the failing test. Insert this block in `tests/ledger-skill.test.mjs` immediately before the final summary lines (after block 8):

```js
// 9. Neutrality pins the content guard cannot express: session-launch
// vocabulary lives only in the upgrades reference, and the shared skill
// points at the protocol.
const buildPrompt = readFileSync(
	path.join(shared, "references/build-prompt.md"),
	"utf8",
);
for (const [name, body] of [
	["SKILL.md", text],
	["build-prompt.md", buildPrompt],
]) {
	check(
		`shared ${name} does not name the claude launch command`,
		!body.includes("claude -n"),
	);
	check(`shared ${name} does not name the --bg flag`, !body.includes("--bg"));
}
check(
	"SKILL.md points at handoff-protocol.md",
	text.includes("references/handoff-protocol.md"),
);
check(
	"SKILL.md mentions harness-upgrades.md (conditional pointer)",
	text.includes("harness-upgrades.md"),
);
```

- [x] Run `node tests/ledger-skill.test.mjs` — confirm the six new checks fail.
- [x] Edit `shared/skills/ledger-driven-development/SKILL.md`, five edits:

**Edit A — spawn-boundary paragraph.** Replace:

```
**What the line does not forbid: driving a session the user created.** When the
user runs `claude -n <branch> --bg` themselves, they granted the permission at
creation. The architect never spawned it — it addresses an already-authorized
session by name. That satisfies the rule rather than bending it, and it is the
sanctioned way for the architect to run build work. See the named-session
handshake in `references/build-prompt.md`.
```

with:

```
**What the line does not forbid: driving a session the user created.** When the
user creates the build session themselves, they granted the permission at
creation. The architect never spawned it — it converses with an
already-authorized session through the story's mailbox. That satisfies the rule
rather than bending it, and it is the sanctioned way for the architect to run
build work. See `references/handoff-protocol.md`.
```

**Edit B — phase table row 1.** Replace the "Do this" cell text of the Re-orient row:

```
Always first. Read `ARCHITECT-HANDOFF.md` if it exists — it is the entry point — then the ledger: current RESUME snapshot, status table, decision-log tail, open questions, traps. The ledger outranks both the handoff and any summary.
```

with:

```
Always first. Read `ARCHITECT-HANDOFF.md` if it exists — it is the entry point — then the ledger: current RESUME snapshot, status table, decision-log tail, open questions, traps. Then check every open story's mailbox for unanswered questions and unread reports. The ledger outranks both the handoff and any summary.
```

**Edit C — phase table row 5.** Replace the Build prompt row:

```
| 5. Build prompt | The handoff artifact: hygiene checklist, the project's traps verbatim, the mutation table, the must-not list, an evidenced verification block. | `references/build-prompt.md` |
```

with:

```
| 5. Build prompt | The handoff artifact: hygiene checklist, the project's traps verbatim, the mutation table, the must-not list, an evidenced verification block. Dispatch and all conversation run over the story mailbox. | `references/build-prompt.md`, `references/handoff-protocol.md` |
```

**Edit D — new section.** Insert after the "The spawn boundary: authorization, not risk" section (before "## Cross-cutting rules"):

```
## The handoff channel

Architect and build sessions converse through a per-story file mailbox:
single-writer files, a bounded foreground poll for a blocked worker, the user
relaying between idle sessions as the floor. The full protocol is
`references/handoff-protocol.md`; both roles follow it. A
`references/harness-upgrades.md` file, when present in your copy of this
skill, lists optional conveniences your harness adds on top (live dispatch, an
idle wake) — the protocol never depends on them.
```

**Edit E — composition table skill names.** In the Composition section, update sibling-skill names to the flow set now in `shared/skills/`, everywhere they appear (table and following prose): `brainstorming` → `flow-brainstorming`, `using-git-worktrees` → `flow-workspace`, `writing-plans` → `flow-writing-plans`, `subagent-driven-development` → `flow-executing-plans`, `test-driven-development` → `flow-tdd`, `verification-before-completion` → `flow-verification`. Also update the frontmatter description's closing clause "use writing-plans instead" to "use flow-writing-plans instead". Leave `flow-handover` as is.

- [x] Edit `shared/skills/ledger-driven-development/references/build-prompt.md`, three edits:

**Edit A — pre-declared deviations (prompt section 5, second paragraph).** Replace:

```
   **And require deviations to be pre-declared.** The worker messages the
   architect with any intended departure from the spec's shape **before it starts
   building**, rather than surfacing it in the verification block afterwards.
   Both orders catch the disagreement; only the first catches it while changing
   course is still free. Answer promptly and record the exchange in the unit's
   handoff record.
```

with:

```
   **And require deviations to be pre-declared.** The worker appends any
   intended departure from the spec's shape to the story mailbox **before it
   starts building**, rather than surfacing it in the verification block
   afterwards. Both orders catch the disagreement; only the first catches it
   while changing course is still free. Answer promptly in `architect.md` — the
   mailbox is the record.
```

**Edit B — mention of `writing-plans` in prompt section 11.** Replace both occurrences of `` `writing-plans` `` in the delegation-line section with `` `flow-writing-plans` ``.

**Edit C — replace the whole `## Handing off` section** (from the line `## Handing off` through the end of the file) with:

```
## Handing off

Build handoff is **user-brokered at the point that matters**: the user creates
the build session, so the user authorizes it. The architect then drives it
through the story mailbox. Nothing is spawned by the architect — see the spawn
boundary in the skill.

The channel mechanics — mailbox layout, entry format, the pointer prompt the
user pastes, the worker's bounded poll, the timeout branch — are in
`references/handoff-protocol.md`. Follow them exactly. What follows is what
the *prompt* must say about the channel.

🔴 **Printing is not replying.** A worker's ordinary output is invisible to
the architect — answering in its own transcript reaches nobody. Every build
prompt must say this outright, and name the mechanism: append entries to
`worker.md` in the story's handoff directory, read answers from
`architect.md`.

**And require the report file.** The worker mirrors its verification block to
`BUILD-REPORT.md` in the handoff directory. The architect may be cleared,
compacted, or simply not listening when the work finishes — the report on
disk turns that into an inconvenience rather than a lost wave.

### When to write to the mailbox

Append to `worker.md` and wait (bounded poll, then tell your user — the exact
loop is in the protocol reference) when:

- a spec claim looks wrong
- an inherited gate turns out not to be real
- the work is blocked on a decision the spec does not cover

Otherwise decide, proceed, and report at the end. Without this line a worker
either interrupts constantly or stays silent through a real problem.

### What the channel does not carry

No authorization. Not for pushes, pull requests, reviewer requests, merges,
or anything sent to a stakeholder. Those need the user's explicit approval,
per round, and the architect cannot grant them on the channel's behalf.

### Corrections get written down

The mailbox is the record — every question and answer is already on disk,
which is what makes the channel documented by construction. A correction that
changes a **locked decision** or the **shape of the spec** is still promoted
to a ledger decision entry **before the worker continues**. When the story
closes, the two mailbox files fold chronologically into the ledger's
`Handoff history`.
```

- [x] Edit `shared/skills/ledger-driven-development/references/architect-handoff.md`, three edits:

**Edit A — replace the whole `## Re-establishing contact with running build sessions` section** (heading through the paragraph ending "a peer row that will never appear.") with:

```
## Re-establishing contact with running build sessions

The mailbox makes an architect death survivable by construction: the channel
is a directory, not a session address. A build session dispatched by the
previous architect is still writing to the same `worker.md`, and its questions
are still on disk even though nobody read them.

So the new architect, immediately, before any other work:

1. **Read the ledger for open units** — the artifact index and any story
   mailbox still marked open name the branches that should have live sessions.
2. **Read each open story's mailbox**: `worker.md` for unanswered questions
   and pre-declared deviations, `BUILD-REPORT.md` for work that finished while
   nobody was listening. A wave can be finished, verified by its own gates,
   and entirely unknown to the ledger.
3. **Append an entry to each open `architect.md`** announcing the change of
   architect, and answer anything pending.
4. If a live-messaging upgrade was in use (`references/harness-upgrades.md`,
   when present), also re-announce yourself on it, so the worker's next live
   reply reaches you rather than a dead address.

Worth stating in the handoff file itself: if a unit's session has since
exited, say so, so the next architect does not spend its first minutes waiting
on a mailbox that will never gain another entry.
```

**Edit B — template steps 4 and 5.** Replace:

```
4. **Name yourself recognizably.** Build sessions address the architect by name
   and cannot address a session they cannot identify. Previous architects were
   named <name>.
5. **Announce yourself to any running build session** and tell it to reply to you
   instead of to whoever dispatched it. Open units right now: <units, or "none">.
   Then read `BUILD-REPORT.md` in each open worktree, in case a wave finished
   while no architect was listening.
```

with:

```
4. **Check every open story's mailbox** — unanswered questions in `worker.md`,
   unread `BUILD-REPORT.md`. Open units right now: <units, or "none">.
5. **Announce the change of architect** in each open `architect.md` (and on
   the live channel, where an upgrade is in use).
```

**Edit C — the recurring ritual command.** Replace:

```
    cd <repo> && claude

then: "resume <epic> — read <handoff path>".
```

with:

```
    cd <repo>

then start an agent session and say: "resume <epic> — read <handoff path>".
```

- [x] Edit `shared/skills/ledger-driven-development/references/ledger-skeleton.md`, two edits:

**Edit A.** Replace `Closed handoff records fold in here.` with `Closed story mailboxes fold in here — a chronological merge of the story's architect.md and worker.md.`

**Edit B.** Replace `5. Close any handoff record whose story is done, folding it into` with `5. Close any story mailbox whose story is done, folding it into` (the following `**Handoff history**.` line is unchanged).

- [x] Sweep check: `grep -rn "handoff record\|claude -n\|--bg\|peer session" shared/skills/ledger-driven-development/` must return no hits. If any remain, reword them in the same spirit as the edits above (mailbox vocabulary, no session-launch commands).
- [x] Run `node tests/ledger-skill.test.mjs` — all pass, including block 9. Run `tests/run.sh` — all suites pass.
- [x] Commit:

```sh
git add shared/skills/ledger-driven-development tests/ledger-skill.test.mjs
git commit -m "refactor(ledger): rewrite handoff on the file mailbox protocol, neutral wording"
```

---

### Task 5: Documentation — README and the pi install note

**Files:**
- Modify `README.md`
- Modify `pi/README.md`

- [x] In `README.md`, replace the section starting at the heading `### Claude Code — \`ledger-driven-development\` plugin` (through the paragraph ending "checks the wiring rather than harness-neutrality.") with:

```
### `ledger-driven-development` — shared skill, Claude plugin

Single-skill plugin for running a multi-story epic as an architect session that
specs, hands off, and verifies, backed by a durable decision ledger that survives
context compaction.

- `ledger-driven-development:ledger-driven-development`

Install on Claude Code:

```sh
/plugin install ledger-driven-development@fiatcode
```

The skill's canonical content lives in `shared/skills/` and is harness-neutral
(experiment — `docs/specs/2026-08-28-ledger-harness-agnostic-handoff-design.md`):
architect and build sessions converse through a per-story file mailbox, so any
pair of harnesses works, in either role. Pi picks the skill up in place through
the `skills` array in its settings — nothing to install there. The Claude tier
at `claude/skills/` keeps one real file, the `harness-upgrades.md` reference
naming Claude-only conveniences (named background sessions, cross-session
messaging, the background mailbox watch), and composes the full skill directory
from symlinks. Guarded by `tests/ledger-skill.test.mjs`.
```

- [x] Append to `pi/README.md`:

```
## Ledger-driven development on pi

The `ledger-driven-development` skill is discovered from `shared/skills/` like
every other shared skill — nothing to install here. Its architect/worker
handoff runs on a per-story file mailbox (the skill's
`references/handoff-protocol.md`), which needs no background tasks: a blocked
worker waits with a bounded foreground poll, and an idle architect is woken by
the user. Candidate upgrade, **unverified**: the `pi-background-tasks`
extension (npm) claims an automatic follow-up wake when an agent-launched
background task finishes, which would let a pi architect watch the mailbox
while idle. Verify that claim in the first field trial before relying on it.
```

- [x] Run `tests/run.sh` — all suites pass. Run `grep -rn "claude/skills/" README.md pi/README.md` and confirm the remaining mentions describe the overlay correctly (the tier-rule section later in `README.md` still describes the tier mechanism in general terms; leave it unless it asserts the ledger skill *cannot* live in `shared/` — if it does, soften that sentence to past tense: it could not live there *before the mailbox protocol*).
- [x] Commit:

```sh
git add README.md pi/README.md
git commit -m "docs(ledger): document the shared-tier move and pi availability"
```

---

## Spec coverage check

- Mailbox layout, entry format, three legs, poll, timeout branch → Task 1.
- Floor/upgrade split and the removal test → Task 1 (protocol) and Task 4 (SKILL.md Edit D).
- Broker rejected outright → Task 1 protocol text.
- Claude upgrades in a harness-bound reference → Task 2.
- Skill moved to `shared/`, Claude overlay composed, HARNESS-BOUND kept with a fresh reason → Tasks 2 and 3.
- Guard suites pass (`skills-content-guard`, `tier-boundary`) → every task's test step.
- pi upgrade as an install note, pi wake claim marked unverified → Task 5.
- Field trial (behavioral validation, pi shell-timeout cap, pi wake) → explicitly out of scope; runs after this plan lands.

## Execution record — Minor findings (never loop; triaged at final review)

- Task 1 review: `tests/ledger-skill.test.mjs` header comment still says "Claude-only skill tier" and `// tier: claude` — comment drift only; superseded by Task 3's full rewrite of the file.
- Task 1 review: the mtime poll (`-nt`) could miss a same-second reply on a 1-second-granularity filesystem for one cycle — observation, no action; modern Linux filesystems carry nanosecond mtimes.
- Task 4 review Minors (recorded, not looped): architect-handoff.md still says "the branch and the build session name" (template, "Where things are"), keeps "launch command"/"launch flag" template slots (defensible as neutral per-epic slots), SKILL.md says "background session" where the protocol says "unattended build session" (wording drift), and SKILL.md line 126 is 88 chars after the rename. shared/agents/GLOBAL.md contains "Claude Code" — pre-existing, deliberate, outside this skill.
- Task 4 review Important (fix round 1): ledger-skeleton.md layout block still declared `<unit>-handoff.md` and the paragraph beneath named build-session names and the peer listing.
- Task 4 closed after 3 fix rounds (commits 1b7f510, 29ace33, 70ef4b0). Round 2 introduced then resolved a design fork the user ratified: the mailbox is keyed per UNIT, not per story (spec carries a dated amendment note). Round 3 caught wrap-split phrases the line-based sweeps missed. Disclosure: two Minor findings (skeleton carve-out sentence, SKILL.md line wrap) were folded into round 3 with reviewer-supplied wording instead of being parked — they rode a required dispatch, no extra loop.
- Round 3 re-review Minors (recorded): SKILL.md 86-88 has a short orphan line after the re-wrap; architect-handoff.md 109 "per-story loop" could read "per-unit loop".
- Round 3 re-review, pre-existing Important-class (outside plan scope, for final-review triage): ledger-skeleton.md line ~267 "Regenerate the continuation handoff at roughly half context" contradicts architect-handoff.md's "a session cannot read its own context occupancy" doctrine and SKILL.md phase 8 "never on a context threshold the session cannot measure".
- Task 5 review Minors (recorded): README.md 175 says "one real file" while the tree line counts HARNESS-BOUND too; the tree line describes the current sole tenant rather than the tier's purpose (goes stale on a second tenant); pi/README.md's new section sits below "## History" (literal "append" compliance).
- Task 5 sanctioned deviations, both accepted on review: per-story → per-unit in both READMEs; README tree-diagram line rewritten under step 4's "describe the overlay correctly".
- Final whole-branch review: APPROVED after one consolidated fix (5bb25ce) — prompt carries the poll loop; event-triggered handoff regeneration (fixed the pre-existing half-context contradiction on this branch); flow-brainstorming rename; live-reply clause. All recorded per-task Minors triaged "leave".
- Residual Minors after the final re-review (user's call): build-prompt.md "the bounded poll restated above" reads doubly inside the reference itself; harness-upgrades.md handshake step 3 still says "the same pointer prompt" without a cross-reference to the live-reply clause one section below.
