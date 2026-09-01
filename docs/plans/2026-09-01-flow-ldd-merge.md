# Flow LDD Merge Implementation Plan

> Execute with flow-executing-plans, task by task.

**Goal:** Fold ledger-driven-development into the flow plugin as `flow-ldd`, extract the mailbox protocol into a new pure-shared `flow-mailbox` skill with no Claude tier, make native skill invocation the only loading path, and delete the attribution Provenance sections.
**Spec:** docs/specs/2026-09-01-flow-ldd-merge-design.md

## Global constraints

- Work on branch `flow-ldd-merge` in this checkout.
- `shared/skills/` content is harness-neutral: never "Claude Code", "`Edit`", "`Write`", "Edit tool", "Write tool", "Skill tool", "weft:", "logseq/config.edn" (tests/skills-content-guard.test.mjs).
- Every `flow-*` SKILL.md: <= 120 lines, frontmatter `name:` equals the directory name, description starts "Use when", never "TodoWrite" or "superpowers:" (tests/flow-skills.test.mjs).
- The flow plugin's `skills/` dir must contain exactly the `flow-*` directories of `shared/skills/`, each a relative symlink resolving into `shared/skills/` (tests/flow-skills.test.mjs — auto-discovers, so a new flow-* dir without a symlink fails).
- All symlinks relative, never absolute.
- Full suite green at every commit: `sh tests/run.sh` from the repo root.
- Historical files under `docs/specs/`, `docs/plans/`, `docs/reports/` are never edited.
- Conventional commits.

### Vocabulary map (used by Tasks 3 and 5)

Inside the generalized protocol (`mailbox-protocol.md`) and any text quoting it:

| Old | New |
|---|---|
| architect / Architect (incl. `architect.md`, `.architect-mail-delivered`, "the architect's watch") | dispatcher / Dispatcher |
| build session(s) | worker session(s) |
| build prompt | dispatch prompt |
| unit (the word) | channel; "between work units" → "between tasks" |
| `<ledger home>/handoff/<unit>/` | `<mailbox home>/<channel>/` |
| ledger home | mailbox home |
| handoff directory | channel directory |
| `BUILD-REPORT.md` | `REPORT.md` |
| `find handoff -name worker.md` | `find . -name worker.md` (watch runs from the mailbox home) |
| epic | project (or drop the sentence, per Task 3 list) |

LDD's own references keep the architect/unit/epic vocabulary (SKILL.md states the mapping once); only the **file names** change there: `architect.md` → `dispatcher.md`, `BUILD-REPORT.md` → `REPORT.md`.

---

### Task 1: Drop the Provenance sections, guard against their return

**Files:** tests/skills-content-guard.test.mjs, shared/skills/flow-reviewing-prs/references/review-lenses.md, shared/skills/flow-auditing-codebases/references/audit-lenses.md

- [x] Write the failing test: in tests/skills-content-guard.test.mjs, extend the FORBIDDEN array:

      const FORBIDDEN = [
      	"Claude Code",
      	"logseq/config.edn",
      	"`Edit`",
      	"`Write`",
      	"Edit tool",
      	"Write tool",
      	"Skill tool",
      	"weft:",
      	"## Provenance",
      ];

  Also extend the file's header comment list with one line: `// "## Provenance" is banned because attribution sections are context clutter with no reader.`
- [x] Run `node tests/skills-content-guard.test.mjs`, confirm exactly two new FAILs (review-lenses.md, audit-lenses.md).
- [x] Implementation: delete from review-lenses.md the whole block (heading, blank line, paragraph):

      ## Provenance

      The lens split is inspired by Anthropic's `pr-review-toolkit` at upstream
      commit `8a8e81d098cbd0fae4ee5b9c853542945fe87016`. This wording is original
      and does not copy the upstream prompts.

  and from audit-lenses.md:

      ## Provenance

      Re-aimed from the consolidated pull request review lenses in
      `shared/skills/flow-reviewing-prs/references/review-lenses.md`, whose
      split is inspired by Anthropic's `pr-review-toolkit`. This wording is
      original and does not copy either upstream.

  Leave no trailing blank lines at EOF.
- [x] Run `node tests/skills-content-guard.test.mjs` (pass), then `sh tests/run.sh` (all pass).
- [x] Commit: `git add -A && git commit -m "refactor(flow): drop the attribution provenance sections from the review and audit lenses"`

### Task 2: Native skill invocation is the only loading path

**Files:** tests/flow-skills.test.mjs, shared/skills/flow-using-skills/SKILL.md, shared/skills/flow-handover/SKILL.md, shared/skills/flow-executing-plans/SKILL.md

- [x] Write the failing test: in tests/flow-skills.test.mjs
  1. In `EXPECTED["flow-using-skills"]` replace the entry `"the fallback, not the default"` with `"never substitutes for native invocation"`.
  2. Append `"Invoke flow-using-skills natively"` to `EXPECTED["flow-handover"]`.
  3. Append `"Invoke flow-tdd natively"` to `EXPECTED["flow-executing-plans"]`.
  4. After the EXPECTED loop (before the audit-lenses block), add:

         // Native invocation is the only loading path - no file-read fallback.
         const usingSkills = readFileSync(
         	path.join(skillsDir, "flow-using-skills/SKILL.md"),
         	"utf8",
         );
         check(
         	"flow-using-skills: no fallback wording survives",
         	!/fallback/i.test(usingSkills),
         );
         check(
         	"flow-executing-plans: no <skills-dir> file-read gesture",
         	!readFileSync(
         		path.join(skillsDir, "flow-executing-plans/SKILL.md"),
         		"utf8",
         	).includes("<skills-dir>"),
         );
         check(
         	"flow-handover: no <skills-dir> file-read gesture",
         	!readFileSync(
         		path.join(skillsDir, "flow-handover/SKILL.md"),
         		"utf8",
         	).includes("<skills-dir>"),
         );

- [x] Run `node tests/flow-skills.test.mjs`, confirm the new checks fail.
- [x] Implementation, three files:
  1. flow-using-skills/SKILL.md — replace step 1:

     old:

         1. Open the skill the way your harness loads skills natively - invoke
            it by name when the harness runs skills for you; otherwise read
            `<skills-dir>/<skill-name>/SKILL.md`. Reading the file directly is
            the fallback, not the default. Loading a skill is a harness action,
            not a file operation - Bash never substitutes for native
            invocation. Use that exact directory - unrelated skills live
            elsewhere.

     new:

         1. Invoke the skill by name through your harness's native skill
            mechanism. Loading a skill is a harness action, not a file
            operation - reading `<skills-dir>/<skill-name>/SKILL.md` with a
            file tool never substitutes for native invocation.

     and replace the rule line:

     old: `- Skills bind subagents too: name the skill file path in every dispatch prompt.`
     new: `- Skills bind subagents too: name the skills to invoke in every dispatch prompt.`
  2. flow-handover/SKILL.md — in the starter prompt, replace:

     old:

         Read <skills-dir>/flow-using-skills/SKILL.md and follow it. No plan

     new:

         Invoke flow-using-skills natively and follow it - skip the load if
         your session already injected its bootstrap; never load it twice.
         No plan
  3. flow-executing-plans/SKILL.md — replace:

     old: `   "Read <skills-dir>/flow-tdd/SKILL.md first and follow it. Work only`
     new: `   "Invoke flow-tdd natively first and follow it. Work only`

     and delete the dispatch rule line: `- Replace \`<skills-dir>\` with the skills directory your harness names.`
- [x] Run `node tests/flow-skills.test.mjs` and `node tests/flow-bootstrap-parity.test.mjs` (pass), then `sh tests/run.sh` (all pass).
- [x] Commit: `git add -A && git commit -m "feat(flow): native skill invocation is the only loading path"`

### Task 3: Extract the mailbox into flow-mailbox

**Files:** tests/flow-mailbox.test.mjs (new), shared/skills/flow-mailbox/SKILL.md (new), shared/skills/flow-mailbox/references/mailbox-protocol.md (moved from shared/skills/ledger-driven-development/references/handoff-protocol.md), claude/marketplace/plugins/flow/skills/flow-mailbox (new symlink), claude/skills/ledger-driven-development/references/handoff-protocol.md (deleted symlink), shared/skills/ledger-driven-development/SKILL.md, shared/skills/ledger-driven-development/references/build-prompt.md, shared/skills/ledger-driven-development/references/architect-handoff.md, shared/skills/ledger-driven-development/references/ledger-skeleton.md, tests/ledger-skill.test.mjs, tests/flow-skills.test.mjs

- [x] Write the failing test — create tests/flow-mailbox.test.mjs:

      // Structural and content guard for the flow-mailbox skill: the
      // cross-session file mailbox, pure shared, no harness tier. The content
      // pins port the battle-tested handoff-protocol pins from the retired
      // ledger-skill suite, re-voweled to dispatcher/worker/channel.
      // Dependency-free. Run: node tests/flow-mailbox.test.mjs
      // tier: shared
      import { existsSync, lstatSync, readFileSync, readdirSync } from "node:fs";
      import path from "node:path";
      import { fileURLToPath } from "node:url";

      const here = path.dirname(fileURLToPath(import.meta.url));
      const root = path.resolve(here, "..");
      const skill = path.join(root, "shared/skills/flow-mailbox");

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

      // 1. Pure shared skill: real files, no symlinked composition, no tier.
      for (const f of ["SKILL.md", "references/mailbox-protocol.md"]) {
      	const p = path.join(skill, f);
      	check(`${f} is a real file`, existsSync(p) && !lstatSync(p).isSymbolicLink());
      }
      check(
      	"no Claude tier exists for flow-mailbox",
      	!existsSync(path.join(root, "claude/skills/flow-mailbox")),
      );

      // 2. No harness-upgrades file anywhere under shared/skills.
      const walk = (dir) =>
      	readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
      		const p = path.join(dir, d.name);
      		return d.isDirectory() ? walk(p) : [p];
      	});
      check(
      	"no harness-upgrades.md under shared/skills",
      	!walk(path.join(root, "shared/skills")).some((p) =>
      		p.endsWith("harness-upgrades.md"),
      	),
      );

      // 3. Protocol content pins, whitespace-collapsed so a prose re-flow
      // cannot silently break them.
      const proto = collapse(
      	readFileSync(path.join(skill, "references/mailbox-protocol.md"), "utf8"),
      );
      check(
      	"protocol names both mailbox files",
      	proto.includes("dispatcher.md") && proto.includes("worker.md"),
      );
      check("protocol keeps the report file", proto.includes("REPORT.md"));
      check(
      	"protocol states the single-writer rule",
      	proto.includes("one single-writer file per side"),
      );
      check("protocol rejects brokers outright", proto.includes("any broker daemon"));
      check("protocol has the bounded poll", proto.includes("-nt"));
      check(
      	"protocol makes the worker's harness a per-dispatch choice",
      	proto.includes("the user's choice, made at each dispatch"),
      );
      check(
      	"protocol demotes recorded launch commands to history",
      	proto.includes("a history of past choices, never policy"),
      );
      check(
      	"protocol makes the worker-watch condition the worker's to evaluate",
      	proto.includes("is the worker's to evaluate"),
      );
      check(
      	"protocol blocked-wait branches on watch liveness",
      	proto.includes("is your standing watch verifiably alive"),
      );
      check(
      	"protocol drops the permissive end-turn clause",
      	!proto.includes("may simply end its turn"),
      );
      check(
      	"protocol closes a watch by expiry, never by trusting a kill",
      	proto.includes("stop restarting and let the final instance expire") &&
      		proto.includes("the kill's confirmed result"),
      );
      check(
      	"every protocol timeout carries --foreground",
      	proto.split("timeout --foreground").length - 1 >= 3 &&
      		!/timeout \d/.test(proto.replace(/timeout --foreground \d+/g, "")),
      );
      check(
      	"protocol keeps launch commands out of structured ask options",
      	proto.includes("Options carry plain harness names only"),
      );
      check(
      	"protocol states no background mode is required on the floor",
      	proto.includes("No background mode is required"),
      );
      check(
      	"protocol carries the literal launch-gesture template",
      	proto.includes("copy it, never construct one") &&
      		proto.includes("<session command>"),
      );
      check(
      	"protocol forbids gesture furniture but sanctions the session name",
      	proto.includes("no multiplexer, no detach flag, no prompt baked into") &&
      		proto.includes("-n <channel>"),
      );
      check(
      	"protocol hands the pointer prompt over between plain fences",
      	proto.includes("between two `---` fence lines"),
      );
      check(
      	"protocol carries the standing mailbox watch for waking harnesses",
      	proto.includes("as part of every dispatch") &&
      		proto.includes(".dispatcher-mail-delivered"),
      );
      check(
      	"watch and poll scripts stamp themselves at fire time",
      	proto.includes("done; touch .dispatcher-mail-delivered") &&
      		proto.includes("done; touch .worker-mail-delivered") &&
      		proto.includes("never stamp by hand"),
      );
      check(
      	"wake handler reads every open channel",
      	proto.includes("read **every** open channel's `worker.md`"),
      );
      check(
      	"watch script guards against a missing stamp",
      	proto.includes("[ -f .dispatcher-mail-delivered ] || touch -t 197001010000"),
      );
      check(
      	"worker runs a standing watch on dispatcher.md too",
      	proto.includes("The worker's watch") &&
      		proto.includes(
      			"until [ dispatcher.md -nt .worker-mail-delivered ]; do sleep 30; done; touch .worker-mail-delivered",
      		),
      );
      check(
      	"worker wake has a disposition rule",
      	proto.includes("stop and adjust") && proto.includes("keep building"),
      );
      check(
      	"floor gives the worker a task-boundary check",
      	proto.includes("at every task boundary"),
      );
      check(
      	"wakes restart the watch before processing",
      	proto.includes("restart it first, before reading anything") &&
      		proto.includes("restart the watch first, then read"),
      );
      check(
      	"worker arms its watch before recon or work",
      	proto.includes("before reading the spec, before recon"),
      );
      check(
      	"mailbox entries are append-only",
      	proto.includes("a correction is a new entry"),
      );
      check(
      	"entries carry the disposed-through read cursor",
      	proto.includes("disposed through") && proto.includes("sequence comparison"),
      );
      check(
      	"entries are appended with a true append primitive",
      	proto.includes("never an anchored edit") &&
      		proto.includes("last header in the file"),
      );
      check(
      	"entry timestamps come from the clock",
      	proto.includes("never type it from memory"),
      );
      check(
      	"claimed watches carry a liveness duty at boundaries",
      	proto.includes("A claimed watch carries a liveness duty"),
      );
      check(
      	"failed-append repair is sanctioned and bounded",
      	proto.includes("Repairing your own failed append is not an edit"),
      );
      check(
      	"dispatch requires the watch and a status line in the handover",
      	proto.includes(
      		"Dispatch is not complete until your standing watch is running",
      	) && proto.includes("my watch: running since"),
      );
      check(
      	"poll doc names the silent harness-cap kill",
      	proto.includes("far earlier than the timeout you asked for"),
      );
      check(
      	"delivery markers are dedup only, never a freshness authority",
      	proto.includes("No boundary check, no freshness question"),
      );
      check(
      	"bootstrap seeds the dispatcher stamp so the first watch is not spurious",
      	proto.includes(
      		"[ -f .dispatcher-mail-delivered ] || touch .dispatcher-mail-delivered",
      	),
      );

      // 4. Generalization is complete: no LDD or harness vocabulary survives.
      for (const bad of ["architect", "ledger", "epic", "BUILD-REPORT", "harness-upgrades"])
      	check(`protocol carries no "${bad}"`, !proto.toLowerCase().includes(bad.toLowerCase()));
      check("protocol carries no bare 'unit'", !/\bunit\b/i.test(proto));

      console.log(`\n${n - fails}/${n} passed`);
      if (fails) process.exit(1);

- [x] Run `node tests/flow-mailbox.test.mjs`, confirm it fails (skill dir missing).
- [x] Implementation:
  1. Move the protocol:

         mkdir -p shared/skills/flow-mailbox/references
         git mv shared/skills/ledger-driven-development/references/handoff-protocol.md shared/skills/flow-mailbox/references/mailbox-protocol.md

  2. Apply the vocabulary map (top of this plan) across mailbox-protocol.md, then these targeted edits:
     - Title: `# The handoff channel — a file mailbox` → `# The file mailbox protocol`.
     - Intro: "How the architect session and a build session talk" → "How a dispatcher session and a worker session talk".
     - "The floor alone completes an epic on any pair of harnesses" → "The floor alone completes a project on any pair of harnesses".
     - Delete the sentence "A `references/harness-upgrades.md` file, when present in your copy of this skill, lists the upgrades your harness offers." and the matching sentence later referencing it; where the two-layers section named the file, keep only: "Upgrades remove a manual step; they never change the files or the rules — and each session evaluates its own harness's capabilities against its own tool list."
     - "a broker reintroduces the failure the ledger was designed against" → "a broker reintroduces the failure this protocol was designed against".
     - Mailbox layout block becomes:

           <mailbox home>/<channel>/
             dispatcher.md   # dispatcher writes: dispatch note, answers, corrections
             worker.md       # worker writes: questions, pre-declared deviations,
                             # done and blocked notices
             REPORT.md       # worker writes once, at the end

       preceded by: "One directory per channel — one worker session's mailbox — under the mailbox home the dispatching skill names, with one single-writer file per side."
     - "When a unit bundles several stories they share its mailbox, because they share the build session." → "When one worker session carries several tasks they share its channel."
     - Delete (they move to LDD in this same task): the bullet "When the unit closes, the two files are merged chronologically into the ledger's `Handoff history`." (replace with "When the channel closes, the dispatching skill says where the two files are archived."); the bullet "A correction that changes a locked decision or the shape of the spec is promoted to a ledger decision entry before the worker continues."; the paragraph "Worth recording as a ledger decision when it applies: an unattended build session acts without prompting its user, so creating one pre-approves a whole session's worth of writes in a single gesture."; the whole section "## Epics that predate this protocol".
     - Pointer prompt template: "You are the build session for `<unit>`" → "You are the worker session for `<channel>`"; "Read in full and execute: `<build prompt path>`" → "`<dispatch prompt path>`"; "Converse with the architect only through `<handoff directory>`" → "Converse with the dispatcher only through `<channel directory>`"; "read answers from `architect.md`" → "`dispatcher.md`".
     - Dispatcher watch script (both occurrences of its shape): run "from the mailbox home" and use `find . -name worker.md -newer .dispatcher-mail-delivered` in place of `find handoff -name worker.md -newer .architect-mail-delivered`.
     - "an actively working architect answers within one work unit" → "an actively working dispatcher answers within one task".
     - "(the authoring rule lives in `references/build-prompt.md`)" → "(a dispatching skill may restate it as a prompt-authoring rule)".
     - The completion section: "The worker writes `BUILD-REPORT.md`" → "`REPORT.md`"; "The architect learns of it" → "The dispatcher learns of it".
  3. Write shared/skills/flow-mailbox/SKILL.md:

         ---
         name: flow-mailbox
         description: Use when two sessions must converse durably through files - dispatching a worker session, answering its mid-flight questions, receiving its report - the cross-session channel other skills name
         ---

         # The file mailbox

         A durable two-way channel between a dispatcher session and a worker
         session. Its only transport is the filesystem, so it works on any
         pair of harnesses, in either role, survives session death and
         compaction, and records every question and answer by construction.

         Read `references/mailbox-protocol.md` in full and follow it exactly.
         Both roles follow the same protocol; there is no role-specific
         variant.

         ## The shape

             <mailbox home>/<channel>/
               dispatcher.md   # dispatcher writes: dispatch note, answers,
                               # corrections
               worker.md       # worker writes: questions, pre-declared
                               # deviations, done and blocked notices
               REPORT.md       # worker writes once, at the end

         The calling skill names the mailbox home and the channel — flow-ldd
         uses its ledger's handoff directory, one channel per unit. One
         directory per worker session, one single-writer file per side,
         append-only entries with sequence cursors.

         ## The floor and the upgrades

         The floor is the protocol alone: mailbox files, a bounded foreground
         poll for a blocked worker, the user relaying between idle sessions.
         An upgrade is a convenience a harness adds on top — a background
         watch that wakes an idle session when mail arrives. Upgrades remove
         a manual step; they never change the files or the rules, and each
         session evaluates its own harness's capabilities against its own
         tool list.

         ## What the channel does not carry

         No authorization. Pushes, pull requests, reviewer requests, merges,
         and anything sent to a stakeholder need the user's explicit
         approval, per round; nothing in the mailbox can grant them.

  4. Link it into the flow plugin and drop the dangling tier symlink:

         ln -s ../../../../../shared/skills/flow-mailbox claude/marketplace/plugins/flow/skills/flow-mailbox
         git rm claude/skills/ledger-driven-development/references/handoff-protocol.md

  5. Update the LDD shared files (still named ledger-driven-development):
     - SKILL.md — replace the "## The handoff channel" section body with:

           Architect and build sessions converse through a per-unit file
           mailbox — the flow-mailbox skill. The architect is the dispatcher,
           the unit is the channel, and the mailbox home is the ledger's
           `handoff/` directory. Both roles follow that protocol in full.
           Ledger-bound channel rules — folding a closed mailbox into
           `Handoff history`, promoting a correction to a ledger decision —
           live in `references/ledger-skeleton.md` and
           `references/build-prompt.md`.

       Phase 1 row: "check every open unit's mailbox" stays. Phase 5 row reference cell: `` `references/build-prompt.md`, `references/handoff-protocol.md` `` → `` `references/build-prompt.md`, flow-mailbox ``; its sentence "Read both references before writing the prompt." stays verbatim. Composition table: add row `| The handoff channel (phases 5-7) | flow-mailbox | — |` and delete the sentence in "The handoff channel" that previously named `references/handoff-protocol.md`.
     - build-prompt.md: "The channel text comes from `references/handoff-protocol.md` — read it in full before writing the prompt." → "The channel text comes from the flow-mailbox skill's `references/mailbox-protocol.md` — read it in full before writing the prompt."; "are in `references/handoff-protocol.md`. Follow them exactly." → "are in the flow-mailbox skill's `references/mailbox-protocol.md`. Follow them exactly."; "Copy into the prompt, verbatim from `references/handoff-protocol.md`:" → "Copy into the prompt, verbatim from the mailbox protocol:"; delete the two sentences "Your `harness-upgrades.md`, when present, describes the harness the *architect* runs on; a worker harness absent from it is a fact about your copy of this skill, not about the worker."; rename `architect.md` → `dispatcher.md` (4 sites) and `BUILD-REPORT.md` → `REPORT.md` (1 site).
     - architect-handoff.md: rename `architect.md` → `dispatcher.md` (2 sites), `BUILD-REPORT.md` → `REPORT.md` (2 sites); replace bullet 4 of "Re-establishing contact" ("If a live-messaging upgrade was in use (`references/harness-upgrades.md`, when present), also re-announce yourself on it, so the worker's next live reply reaches you rather than a dead address.") with nothing (delete the bullet); in the template, "(and on the live channel, where an upgrade is in use)" → delete the parenthetical.
     - ledger-skeleton.md: rename the mailbox file names in its two sites (`architect.md, worker.md, BUILD-REPORT.md` → `dispatcher.md, worker.md, REPORT.md`; `architect.md and worker.md` → `dispatcher.md and worker.md`), and append this section:

           ## Mailbox rules bound to the ledger

           The channel itself is the flow-mailbox skill; these are what the
           ledger adds on top:

           - When a unit closes, its two mailbox files are merged
             chronologically into the ledger's `Handoff history`.
           - A correction that changes a locked decision or the shape of the
             spec is promoted to a ledger decision entry before the worker
             continues.
           - An unattended build session acts without prompting its user, so
             creating one pre-approves a whole session's worth of writes in a
             single gesture — worth recording as a ledger decision when it
             applies.
           - Epics that predate this protocol keep their closed units as
             recorded — history is not rewritten, and old mailbox file names
             stay. Every newly dispatched unit uses the current mailbox, and
             a reply contract is never copied forward from an old build
             prompt.

  6. Trim tests/ledger-skill.test.mjs to what still exists this commit: remove `"handoff-protocol.md"` from SHARED_REFS; delete every check reading `proto` (the whole section 7 block and the scattered proto pins) and the `proto` const; flip the pin `SKILL.md points at handoff-protocol.md` to `SKILL.md names flow-mailbox` asserting `text.includes("flow-mailbox")`; delete the pin `SKILL.md mentions harness-upgrades.md (conditional pointer)`; delete every harness-upgrades check as well (`claude harness-upgrades.md is a real file`, section 8, and the `upSelfStamp` block) — the file is retired knowledge. Keep the structure checks and the build-prompt pins that do not mention harness-upgrades. The files `claude/skills/ledger-driven-development/references/harness-upgrades.md` and `HARNESS-BOUND` stay on disk this task — only their checks go; the tier disappears wholesale in Task 4.
  7. tests/flow-skills.test.mjs: add to EXPECTED:

         "flow-mailbox": [
         	"mailbox-protocol.md",
         	"dispatcher.md",
         	"REPORT.md",
         	"single-writer",
         	"user's explicit",
         ],

     and append `"flow-mailbox"` to `EXPECTED["flow-handover"]`.
  8. flow-handover/SKILL.md — append one rule bullet: `- Sessions that must converse mid-flight (questions, corrections) use the flow-mailbox skill; the floor here stays stop-and-wait through the user.`
- [x] Run `node tests/flow-mailbox.test.mjs`, `node tests/ledger-skill.test.mjs`, `node tests/flow-skills.test.mjs`, `node tests/skills-content-guard.test.mjs` (all pass), then `sh tests/run.sh` (all pass).
- [x] Commit: `git add -A && git commit -m "feat(flow): promote the handoff mailbox to a flow-mailbox skill"`

### Task 4: Rename to flow-ldd, delete the plugin and the Claude tier

**Files:** tests/flow-ldd.test.mjs (new), tests/ledger-skill.test.mjs (deleted), tests/flow-skills.test.mjs, shared/skills/flow-ldd/ (renamed dir + SKILL.md frontmatter), shared/skills/flow-using-skills/SKILL.md, claude/skills/ (deleted), claude/marketplace/plugins/ledger-driven-development/ (deleted), claude/marketplace/.claude-plugin/marketplace.json, claude/marketplace/plugins/flow/skills/flow-ldd (new symlink), claude/marketplace/plugins/flow/.claude-plugin/plugin.json

- [x] Write the failing test — create tests/flow-ldd.test.mjs:

      // Structural guard for flow-ldd: the ledger-driven-development skill
      // folded into the flow plugin as a pure shared skill. The standalone
      // plugin, its marketplace entry, and the whole claude/skills tier are
      // retired; nothing composes this skill from symlinks any more.
      // Dependency-free. Run: node tests/flow-ldd.test.mjs
      // tier: cross
      import { existsSync, lstatSync, readFileSync } from "node:fs";
      import path from "node:path";
      import { fileURLToPath } from "node:url";

      const here = path.dirname(fileURLToPath(import.meta.url));
      const root = path.resolve(here, "..");
      const shared = path.join(root, "shared/skills/flow-ldd");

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

      // 1. Canonical, pure shared source.
      const skillMd = path.join(shared, "SKILL.md");
      check("shared SKILL.md exists", existsSync(skillMd));
      const text = existsSync(skillMd) ? readFileSync(skillMd, "utf8") : "";
      const fm = /^---\n([\s\S]*?)\n---/.exec(text);
      check(
      	"frontmatter declares name: flow-ldd",
      	fm !== null && /^name:\s*flow-ldd\s*$/m.test(fm[1]),
      );
      for (const ref of [
      	"architect-handoff.md",
      	"build-prompt.md",
      	"ledger-skeleton.md",
      	"recon-and-spec.md",
      	"verification-doctrine.md",
      ])
      	check(
      		`reference is a real file: ${ref}`,
      		existsSync(path.join(shared, "references", ref)) &&
      			!lstatSync(path.join(shared, "references", ref)).isSymbolicLink(),
      	);

      // 2. The old homes are gone.
      check("claude/skills tier is deleted", !existsSync(path.join(root, "claude/skills")));
      check(
      	"standalone plugin is deleted",
      	!existsSync(
      		path.join(root, "claude/marketplace/plugins/ledger-driven-development"),
      	),
      );
      const mkt = JSON.parse(
      	readFileSync(
      		path.join(root, "claude/marketplace/.claude-plugin/marketplace.json"),
      		"utf8",
      	),
      );
      check(
      	"marketplace has no ledger-driven-development entry",
      	!(mkt.plugins ?? []).some((p) => p.name === "ledger-driven-development"),
      );

      // 3. The skill delegates the channel and keeps its LDD-bound pins.
      const body = collapse(text);
      check("SKILL.md names flow-mailbox", body.includes("flow-mailbox"));
      check(
      	"phase-5 row carries the per-dispatch harness question",
      	body.includes("asked per dispatch"),
      );
      check(
      	"phase-5 row orders both references read before writing",
      	body.includes("Read both references before writing the prompt"),
      );
      const skeleton = collapse(
      	readFileSync(path.join(shared, "references/ledger-skeleton.md"), "utf8"),
      );
      check(
      	"ledger keeps the fold-on-close rule",
      	skeleton.includes("merged chronologically into the ledger's `Handoff history`"),
      );
      check(
      	"ledger keeps the decision-promotion rule",
      	skeleton.includes("promoted to a ledger decision entry"),
      );
      check(
      	"ledger keeps the pre-protocol epic migration clause",
      	skeleton.includes("Epics that predate this protocol"),
      );
      const buildPrompt = collapse(
      	readFileSync(path.join(shared, "references/build-prompt.md"), "utf8"),
      );
      check(
      	"build prompt forbids templating the channel from an old prompt",
      	buildPrompt.includes("not the template for the channel"),
      );
      check(
      	"build prompt restates the dispatch checklist",
      	buildPrompt.includes("ask the user which harness runs this worker"),
      );
      check(
      	"build prompt orders the protocol read in full",
      	buildPrompt.includes("read it in full before writing the prompt"),
      );
      check(
      	"build prompt copies the worker watch unconditionally",
      	buildPrompt.includes("capability condition included"),
      );
      check(
      	"build prompt makes the watch condition the worker's to evaluate",
      	buildPrompt.includes(
      		"the worker evaluates that condition against its own tool list",
      	) && buildPrompt.includes("never resolves it for the worker"),
      );
      check(
      	"build prompt orders the watch block placed before the spec section",
      	buildPrompt.includes("Place the watch block before the spec section"),
      );
      check(
      	"build prompt copy-list carries the timestamp and append rules",
      	buildPrompt.includes("clock-sourced timestamp rule") &&
      		buildPrompt.includes("true-append rule"),
      );
      check(
      	"build prompt copy-list carries the blocked-wait branch",
      	buildPrompt.includes("end the turn under a verified-alive watch"),
      );
      check(
      	"build prompt copy-list carries the liveness duty and the closing rule",
      	buildPrompt.includes("boundary liveness duty") &&
      		buildPrompt.includes("closing rule"),
      );
      check(
      	"no harness lore survives in the skill",
      	!body.includes("harness-upgrades") &&
      		!buildPrompt.includes("harness-upgrades") &&
      		!body.includes("claude -n") &&
      		!buildPrompt.includes("--bg"),
      );

      console.log(`\n${n - fails}/${n} passed`);
      if (fails) process.exit(1);

  And update tests/flow-skills.test.mjs: append `"flow-ldd"` to `EXPECTED["flow-using-skills"]`, and add:

      "flow-ldd": [
      	"never writes production code",
      	"flow-mailbox",
      	"flow-brainstorming",
      	"flow-workspace",
      	"flow-writing-plans",
      	"flow-verification",
      	"flow-handover",
      	"references/ledger-skeleton.md",
      ],

  Delete tests/ledger-skill.test.mjs (`git rm tests/ledger-skill.test.mjs`).
- [x] Run `node tests/flow-ldd.test.mjs` and `node tests/flow-skills.test.mjs`, confirm both fail.
- [x] Implementation:
  1. `git mv shared/skills/ledger-driven-development shared/skills/flow-ldd`
  2. SKILL.md frontmatter:

         ---
         name: flow-ldd
         description: Use when starting or resuming a multi-story or cross-repo epic - an architect session that decides, specs, hands off, and verifies over a durable ledger that survives context compaction. Trigger when a story needs a spec or a handoff prompt for a separate build session, when a build session's diff comes back for verification, or when the user mentions a ledger, an epic, an architect session, or a build handoff. Not for single-task work that fits one session - use flow-writing-plans instead.
         ---

  3. If SKILL.md exceeds 120 lines, condense "The spawn boundary" and "The ledger is not a backlog" prose (keep every rule; cut explanation lines) until under the cap. Keep the pinned phrases: "asked per dispatch", "Read both references before writing the prompt", "never writes production code".
  4. architect-handoff.md: "Invoke the `ledger-driven-development` skill and follow its phase loop." → "Invoke the `flow-ldd` skill and follow its phase loop."
  5. Delete the tier and the plugin:

         git rm -r claude/skills claude/marketplace/plugins/ledger-driven-development

     and remove the `ledger-driven-development` object from the `plugins` array in claude/marketplace/.claude-plugin/marketplace.json.
  6. `ln -s ../../../../../shared/skills/flow-ldd claude/marketplace/plugins/flow/skills/flow-ldd`
  7. flow-using-skills/SKILL.md — add the table row (after flow-finishing):

         | flow-ldd                  | A multi-story or cross-repo epic starts or resumes, or a build session reports back |

  8. Update the flow plugin description in BOTH claude/marketplace/plugins/flow/.claude-plugin/plugin.json and the flow entry of marketplace.json (keep the two strings identical): append to the existing sentence ", plus ledger-driven epics (flow-ldd) and the cross-session file mailbox (flow-mailbox)" before the final ", shared with pi from shared/skills/." clause.
- [x] Run `node tests/flow-ldd.test.mjs`, `node tests/flow-skills.test.mjs`, `node tests/flow-mailbox.test.mjs`, then `sh tests/run.sh` (all pass).
- [x] Commit: `git add -A && git commit -m "feat(flow)!: merge ledger-driven-development into flow as flow-ldd

  BREAKING CHANGE: the standalone ledger-driven-development plugin is gone;
  run /plugin uninstall ledger-driven-development@fiatcode - the flow plugin
  ships flow-ldd and flow-mailbox instead."`

### Task 5: Rehome the docs

**Files:** README.md, pi/README.md

- [x] Failing check (docs have no test): `grep -rn 'ledger-driven-development\|handoff-protocol\|harness-upgrades' README.md pi/README.md` currently returns hits; the task is done when it returns none.
- [x] README.md:
  1. Flow plugin section list: "handover, finishing, codebase audit, and pull-request review both ways (receiving and reviewing)." → "handover, finishing, codebase audit, pull-request review both ways (receiving and reviewing), ledger-driven epics (flow-ldd), and the cross-session file mailbox (flow-mailbox)."
  2. Replace the whole `### \`ledger-driven-development\` — shared skill, Claude plugin` section (through "Guarded by `tests/ledger-skill.test.mjs`.") with:

         ### `flow-ldd` and `flow-mailbox` — epics and the cross-session mailbox

         `flow-ldd` runs a multi-story epic as an architect session that specs,
         hands off, and verifies, backed by a durable decision ledger that
         survives context compaction. Its architect and build sessions converse
         through `flow-mailbox` — a per-channel file mailbox whose only
         transport is the filesystem, so any pair of harnesses works, in either
         role, with no harness-specific tier (design:
         `docs/specs/2026-09-01-flow-ldd-merge-design.md`). Both ship in the
         flow plugin above; pi picks them up in place through the `skills`
         array in its settings. Guarded by `tests/flow-ldd.test.mjs` and
         `tests/flow-mailbox.test.mjs`.

- [x] pi/README.md — retitle "## Ledger-driven development on pi" to "## flow-ldd on pi" and rewrite the first paragraph and script:

      The `flow-ldd` skill is discovered from `shared/skills/` like every
      other shared skill — nothing to install here. Its architect/worker
      handoff runs on the per-channel file mailbox of the `flow-mailbox`
      skill (`references/mailbox-protocol.md`), which needs no background
      tasks: a blocked worker waits with a bounded foreground poll, and an
      idle architect is woken by the user.

  In the `pi-background-tasks` paragraph: "So a pi architect can run the standing mailbox watch from the ledger skill's Claude upgrades reference verbatim, launched through `bg_run`:" → "So a pi architect can run the protocol's standing dispatcher watch verbatim, launched through `bg_run`:", and update the sample block to the protocol's current shape:

      # bg_run, from the mailbox home
      timeout --foreground 3600 sh -c '[ -f .dispatcher-mail-delivered ] || touch -t 197001010000 .dispatcher-mail-delivered; until [ -n "$(find . -name worker.md -newer .dispatcher-mail-delivered)" ]; do sleep 30; done; touch .dispatcher-mail-delivered'

  Keep the caveats sentence; "stop only when no unit is open" → "stop only when no channel is open".
- [x] Run the grep above (no hits), `sh tests/run.sh` (all pass — the README guards in shared-skills-config.test.sh still hold).
- [x] Commit: `git add -A && git commit -m "docs: rehome ledger-driven-development docs under flow-ldd and flow-mailbox"`

### Task 6: Verification sweep (no new code)

**Files:** none (evidence only)

- [x] `sh tests/run.sh` — every suite passes.
- [x] `grep -rn 'ledger-driven-development' --exclude-dir=.git --exclude-dir=docs .` — zero hits (docs/ holds history only).
- [x] `grep -rn 'harness-upgrades\|handoff-protocol\|BUILD-REPORT\|architect\.md' shared claude pi tests` — zero hits.
- [x] `find claude -xtype l` — zero dangling symlinks.
- [x] `wc -l shared/skills/flow-ldd/SKILL.md shared/skills/flow-mailbox/SKILL.md` — both <= 120.
- [x] No commit; report evidence, then read flow-finishing.

## After integration (user-facing, not tasks)

- User runs `/plugin uninstall ledger-driven-development@fiatcode` once.
- Offer a weft memory-update: the hub bullet "multi-story cross-repo milestone → the `ledger-driven-development` skill (ai-stack `claude/skills/`, the `fiatcode` marketplace plugin)" → "→ the `flow-ldd` skill (flow plugin, `shared/skills/`)".

## Execution record (2026-09-01)

All six tasks executed and committed on `flow-ldd-merge`. Whole-branch
review (one reviewer, direct mode): spec-compliant; one Important finding
(five mechanical-rename grammar artifacts in mailbox-protocol.md) fixed in
a follow-up commit. Minor findings recorded, not looped:

- mailbox-protocol.md line 31-32: re-wrap artifact leaves a short dangling
  line end ("— a"); cosmetic only.
- Spec section 1 said the flow-ldd description "keeps its current trigger
  text"; the shipped description is the plan's reword (forced by the
  flow-skills "Use when" constraint). Spec and plan disagree on paper; the
  plan governs.
