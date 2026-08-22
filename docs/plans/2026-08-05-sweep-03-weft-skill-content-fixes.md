# Weft Skill Content Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix nine verified content defects in the weft skill set under `shared/skills/` — stale hub-format extraction commands, a self-contradicting schema example, an indentation-rule contradiction, four citations of the deleted `logseq/config.edn`, a wrong verdict count, a wrong cross-file pointer, harness-specific leakage ("Claude Code", `Edit`/`Write` tool names), and stale sharing rosters — and add a dependency-free guard test that permanently bans "Claude Code" and "logseq/config.edn" from all shared skill markdown.

**Architecture:** Pure Markdown content fixes plus one new Node test. The guard test comes first (red), the harness-leakage and config.edn fixes turn it green (classic red→green), and the remaining fixes are prose corrections each proven by an explicit grep/awk verification step instead of a test cycle. Several `references/` files are symlinked into multiple skill directories — each edit lands once at the real path and ships to every consumer automatically.

**Tech Stack:** Markdown; Node.js built-in modules only (`node:fs`, `node:path`, `node:url`) for the test, mirroring `tests/flow-skills.test.mjs`; POSIX shell (`tests/run.sh`); grep/awk/sed for verification.

## Background — repo context for an implementer with zero prior knowledge

The repo `ai-stack` ships one set of agent skills to three harnesses: Claude Code (via a plugin marketplace under `claude/`), the Pi coding agent (under `pi/`), and Reasonix (under `reasonix/`). The canonical skill sources live in `shared/skills/<skill-name>/SKILL.md` plus optional `shared/skills/<skill-name>/references/*.md`. Because the same files serve all three harnesses, SKILL.md content must be **harness-neutral**: no "Claude Code", no Claude-only tool names (`Edit`, `Write`, "Skill tool"), no `weft:`-prefixed sibling-skill references — sibling skills are referenced by bare name.

The skills operate on the user's personal knowledge graph (the "weft graph", `${WEFT_GRAPH}`, typically `~/Documents/fiat-codex`). The graph was originally maintained in the Logseq desktop app, which is now **retired**. Two format migrations matter for this plan:

1. **Memory-hub headings.** The AI memory hub (`pages/AI Memory.md`) groups one-line memory bullets under section headers. The live format uses **bare markdown headings** (`## Global — …`, `## [[Project]]`). The old Logseq form was a bulleted heading (`- ## Global — …`); it is retired legacy, tolerated by the session-start injector only for backward compatibility during migration. Fixtures for both formats exist: `tests/fixtures/graph/pages/AI Memory.md` (bare, live format) and `tests/fixtures/graph-bulleted/pages/AI Memory.md` (legacy bulleted).
2. **Indentation.** The current convention is **2 spaces per nesting level, never tabs**. Tabs are residue from the retired Logseq desktop app, which wrote tabs on save. `shared/skills/journal-update/references/conventions.md` ("Block indentation") is the authoritative statement.

**Symlink layout — every shared reference edits once, ships everywhere.** The real files live under two skills; every other consumer holds a relative symlink:

- `shared/skills/journal-update/references/conventions.md` (real) — symlinked into `find-todo`, `memory-gc`, `memory-update`, `recall-memory`, `retrofit` (6 consumers total including journal-update).
- `shared/skills/journal-update/references/voice.md` (real) — symlinked into `memory-gc`, `memory-update`, `retrofit` (4 consumers total).
- `shared/skills/memory-update/references/memory-schema.md` (real) — symlinked into `memory-gc`, `recall-memory` (3 consumers total).

Every edit in this plan targets the **real path**. Never edit through a symlink path, and never replace a symlink with a regular file.

## Global Constraints

- **Harness-neutral skill content.** No "Claude Code", no Claude-only tool names (`Edit`, `Write`, "Skill tool"), no `weft:`-prefixed sibling references — bare skill names only. The new guard test enforces the two string bans repo-wide under `shared/skills/`.
- **Memory-hub section headers are bare markdown headings** (`## Global — …`, `## [[Project]]`). The bulleted `- ## …` form is retired-Logseq legacy, accepted by the injector only during migration.
- **Indentation convention: 2 spaces per nesting level, never tabs.** `conventions.md` is authoritative; anything contradicting it is stale.
- **Logseq desktop is retired.** No file may cite `logseq/config.edn` as a current source of truth. State conventions directly instead of pointing at the deleted config file.
- **Edit real paths only.** `conventions.md`, `voice.md`, and `memory-schema.md` are symlinked into multiple skills (roster above); one edit at the real path ships to every consumer. Do not touch the symlinks.
- **Line numbers in this plan are as of commit `e157bc9` and may drift.** The verbatim quoted text is the anchor — locate by exact string match, not by line number.
- **Verbatim quotes are exact.** Every "old text" block in this plan was copied from the live files. If an old-text block does not match the file exactly, stop and re-read the file — do not guess.
- **Conventional Commits:** `docs(skills): …` for prose fixes, `fix(skills): …` for behavior-bearing fixes (the extraction commands, the guard test batch).
- **Run `bash tests/run.sh` before every commit.** It must exit 0. Because `tests/run.sh` uses `set -eu`, the guard test added in Task 1 makes the full suite red until Tasks 2–3 land — so the first commit happens only at the end of Task 3, bundling Tasks 1–3.
- Do not modify anything outside the files listed in the tasks below.

---

### Task 1: Guard test — ban harness-specific strings in all shared skill markdown (RED)

**Files:**

- Create: `tests/skills-content-guard.test.mjs`
- Modify: `tests/run.sh`

**Interfaces:**

- Consumes: the directory tree `shared/skills/*/SKILL.md` and `shared/skills/*/references/*.md`.
- Produces: a dependency-free structural test, exit 0 on pass / exit 1 on any forbidden-string hit, registered in `tests/run.sh`.

**Background.** `tests/flow-skills.test.mjs` already bans "Claude Code" (among others) — but only in the eight `flow-*` skills. The rest of `shared/skills/` (the weft skill set, `blog-post`, `forgejo`, `frontend-design`) has no such guard, which is how the defects fixed in Tasks 2–3 crept in. This task adds a guard over **all** of `shared/skills/`, banning the substrings `Claude Code` and `logseq/config.edn` in every `SKILL.md` and `references/*.md`. Because `conventions.md`, `voice.md`, and `memory-schema.md` are symlinked into several skills, the scanner resolves each candidate with `realpathSync` and skips already-seen real paths, so every real file is checked exactly once and failures report the canonical path. This is the plan's one true TDD task: the test is written first and **must fail** while defects 3/4/7 are still in the tree.

- [ ] **Step 1: Write the test.** Create `tests/skills-content-guard.test.mjs` with exactly this content (style mirrors `tests/flow-skills.test.mjs`: tab-indented, dependency-free, same `check`/summary shape):

```js
// Guard: shared skill content stays harness-neutral and free of retired-tool
// references. Scans every SKILL.md and references/*.md under shared/skills/,
// resolving symlinks so a reference shared into several skills is checked
// once, at its real path.
// Dependency-free. Run: node tests/skills-content-guard.test.mjs
import { readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const skillsDir = path.resolve(here, "../shared/skills");

// Harness names and retired-tool paths that must never appear in shared
// skill content. shared/skills serves Claude Code, Pi, and Reasonix alike;
// logseq/config.edn was deleted when the Logseq desktop app was retired.
const FORBIDDEN = ["Claude Code", "logseq/config.edn"];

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

// Collect every SKILL.md and references/*.md, deduplicated by real path.
const seen = new Set();
const files = [];
for (const skill of readdirSync(skillsDir).sort()) {
	const dir = path.join(skillsDir, skill);
	if (!statSync(dir).isDirectory()) continue;
	const candidates = [path.join(dir, "SKILL.md")];
	const refs = path.join(dir, "references");
	try {
		for (const f of readdirSync(refs).sort())
			if (f.endsWith(".md")) candidates.push(path.join(refs, f));
	} catch {
		// no references/ dir — fine
	}
	for (const c of candidates) {
		let real;
		try {
			real = realpathSync(c);
		} catch {
			continue; // missing SKILL.md — structure is other suites' concern
		}
		if (seen.has(real)) continue;
		seen.add(real);
		files.push(real);
	}
}

check("found shared skill markdown files", files.length > 0);
for (const file of files) {
	const rel = path.relative(skillsDir, file);
	const text = readFileSync(file, "utf8");
	for (const bad of FORBIDDEN)
		check(`${rel}: no "${bad}"`, !text.includes(bad));
}

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
```

- [ ] **Step 2: Run it and verify the RED state.** Run:

```bash
node tests/skills-content-guard.test.mjs
```

Expected: exit code 1 with **exactly these five FAIL lines** (in this traversal order; every other check `ok`):

```text
FAIL - find-todo/SKILL.md: no "logseq/config.edn"
FAIL - journal-update/SKILL.md: no "logseq/config.edn"
FAIL - journal-update/references/page-archetypes.md: no "logseq/config.edn"
FAIL - memory-update/references/memory-schema.md: no "Claude Code"
FAIL - recall-memory/SKILL.md: no "Claude Code"
```

Note `memory-schema.md` is reported under its real path `memory-update/references/…` even though the traversal first meets it through the `memory-gc` symlink — that is the symlink dedup working. If you see the same real file reported twice, the dedup is broken; fix before proceeding.

- [ ] **Step 3: Register in the runner.** `tests/run.sh` is a hardcoded list of suites (read it first). Append at the end of the file, after the `node "$HERE/flow-skills-extension.test.mjs"` line:

```sh

printf '\n'
node "$HERE/skills-content-guard.test.mjs"
```

A separate sweep plan may later convert `tests/run.sh`'s hardcoded list into a glob over `tests/*.test.mjs`; that does not conflict with this entry — the file name already matches the `*.test.mjs` pattern, so a glob conversion simply absorbs it when the list goes away.

- [ ] **Step 4: Confirm the full runner is now red.** `bash tests/run.sh` must exit non-zero (it stops at the new suite). **Do not commit yet** — the runner must be green at every commit; Tasks 2–3 provide the green.

---

### Task 2: Harness-neutral phrasing — remove "Claude Code" and Claude-only tool names

**Files:**

- Modify: `shared/skills/recall-memory/SKILL.md` (~line 37)
- Modify: `shared/skills/memory-update/references/memory-schema.md` (~line 54; real file — also serves `memory-gc` and `recall-memory` via symlinks)
- Modify: `shared/skills/blog-post/SKILL.md` (~line 155)

**Interfaces:** n/a — prose only.

**Background (defect 7).** Two shared files describe session-start memory injection as "The session-start adapter (Claude Code) and the Pi extension …". That names one harness while silently omitting Reasonix (which wires the same loader via a SessionStart hook, see `README.md` line 21) — and "Claude Code" is a banned harness name in shared content. Separately, `blog-post/SKILL.md` instructs revisions in terms of the Claude-only tools `Edit` and `Write`; Pi and Reasonix have no tools by those names, so the instruction must describe the *action*, not the tool.

- [ ] **Step 1: Fix recall-memory.** In `shared/skills/recall-memory/SKILL.md`, under "## When to use", replace this exact text (note the original's line breaks):

```
The session-start adapter (Claude Code) and the Pi
extension inject a
**scope-sliced** baseline each session — the `## Global` section plus the one
```

with:

```
Every harness's session-start memory injection (the Claude hook adapter, the
Pi extension, the Reasonix hook) delivers a
**scope-sliced** baseline each session — the `## Global` section plus the one
```

- [ ] **Step 2: Fix memory-schema.** In `shared/skills/memory-update/references/memory-schema.md` (the real path — do not edit via `memory-gc/references/` or `recall-memory/references/`), under "## Scope-sliced injection", replace this exact text:

```
The session-start adapter (Claude Code) and the Pi
extension don't inject the whole hub — they
slice it to the **current project**: always the intro + `## Global` section, plus
```

with:

```
Every harness's session-start memory injection (the Claude hook adapter, the
Pi extension, the Reasonix hook) doesn't inject the whole hub — it
slices it to the **current project**: always the intro + `## Global` section, plus
```

- [ ] **Step 3: Fix blog-post.** In `shared/skills/blog-post/SKILL.md`, "The iteration loop" item 4, replace this exact text:

```
4. **Wait for feedback.** Apply revisions as targeted `Edit` calls, not full rewrites — the user wants to see exactly what changed. If they ask for a structural rewrite (new opening, different thesis), that's a `Write` call and worth flagging: *"this is a substantial rewrite, want me to overwrite or save as a sibling draft?"*
```

with:

```
4. **Wait for feedback.** Apply revisions as targeted edits, not full rewrites — the user wants to see exactly what changed. If they ask for a structural rewrite (new opening, different thesis), that's a full-file rewrite and worth flagging: *"this is a substantial rewrite, want me to overwrite or save as a sibling draft?"*
```

- [ ] **Step 4: VERIFICATION.** Run each; expected output as stated:

```bash
grep -rn 'Claude Code' shared/skills/           # expect: no output
grep -n '`Edit`\|`Write`' shared/skills/blog-post/SKILL.md   # expect: no output
node tests/skills-content-guard.test.mjs        # expect: exactly 3 FAILs remain, all "logseq/config.edn"
```

---

### Task 3: Retire the `logseq/config.edn` citations — state conventions directly

**Files:**

- Modify: `shared/skills/journal-update/SKILL.md` (~line 43)
- Modify: `shared/skills/find-todo/SKILL.md` (~line 46)
- Modify: `shared/skills/journal-update/references/page-archetypes.md` (~line 12)
- Modify: `shared/skills/journal-update/references/voice.md` (~line 98; real file — also serves `memory-gc`, `memory-update`, `retrofit` via symlinks)

**Interfaces:** n/a — prose only.

**Background (defect 4).** The Logseq desktop app is retired and its `logseq/config.edn` file was deleted from the graph, but four skill files still cite it as the current source of two conventions (`:preferred-workflow :todo` — the TODO/DONE-only workflow — and `:file/name-format :triple-lowbar` — the triple-underscore filename encoding). An agent following those pointers finds nothing. The conventions themselves are still true; each fix states the convention directly and drops the file pointer. Note `voice.md` line 98 says only "in the config" (no literal `logseq/config.edn` substring), so the guard test does not catch it — it is fixed here for the same reason.

- [ ] **Step 1: journal-update graph-layout diagram.** In `shared/skills/journal-update/SKILL.md`, "## Graph layout", replace this exact fenced-block content:

```
${WEFT_GRAPH}/
├── journals/yyyy_MM_dd.md   ← daily entry, your main target
├── pages/Page Name.md        ← wiki-link targets; filenames keep spaces
└── logseq/config.edn
```

with (note `├──` becomes `└──` on the now-last line, matching the sibling diagram already in `find-todo/SKILL.md`):

```
${WEFT_GRAPH}/
├── journals/yyyy_MM_dd.md   ← daily entry, your main target
└── pages/Page Name.md        ← wiki-link targets; filenames keep spaces
```

- [ ] **Step 2: find-todo DOING rule.** In `shared/skills/find-todo/SKILL.md`, "## Graph layout & TODO conventions", replace this exact bullet:

```
- `DOING` is not in active use (see `logseq/config.edn` → `:preferred-workflow :todo`). If you encounter one, treat it as `TODO`.
```

with:

```
- `DOING` is not in active use — the graph's TODO workflow uses `TODO`/`DONE` only. If you encounter one, treat it as `TODO`.
```

- [ ] **Step 3: page-archetypes file-naming rule.** In `shared/skills/journal-update/references/page-archetypes.md`, "## File naming", replace this exact bullet:

```
- `:file/name-format :triple-lowbar` in `logseq/config.edn` — weft encodes special chars with triple underscores in the filename (the convention adapted from Logseq), but plain spaces and ASCII names stay verbatim. Match the convention by writing the filename with spaces (`Server Stack.md`, not `Server_Stack.md`).
```

with:

```
- The graph's file-naming convention is `triple-lowbar` (adapted from Logseq): weft encodes special chars with triple underscores in the filename, but plain spaces and ASCII names stay verbatim. Match the convention by writing the filename with spaces (`Server Stack.md`, not `Server_Stack.md`).
```

- [ ] **Step 4: voice.md workflow rule.** In `shared/skills/journal-update/references/voice.md` (the real path), in the "**Follow-ups**" section, replace this exact text:

```
`TODO` for new work, `DONE` for completed, `LATER` only when the user has flagged it as such. `:preferred-workflow :todo` in the config — do not introduce DOING unless the user is already mid-task in the existing entry.
```

with:

```
`TODO` for new work, `DONE` for completed, `LATER` only when the user has flagged it as such. The graph's TODO workflow uses `TODO`/`DONE` — do not introduce DOING unless the user is already mid-task in the existing entry.
```

- [ ] **Step 5: VERIFICATION.**

```bash
grep -rn 'logseq/config.edn' shared/skills/     # expect: no output
grep -rn 'preferred-workflow' shared/skills/    # expect: no output
node tests/skills-content-guard.test.mjs        # expect: exit 0, all checks ok (GREEN)
```

- [ ] **Step 6: Full suite + commit Tasks 1–3.** Run `bash tests/run.sh` — expect exit 0, all suites green including the new guard. Then commit the Task 1 test files together with the Task 2–3 content fixes:

```
fix(skills): harness-neutral shared skills + content guard test
```

---

### Task 4: recall-memory extraction commands — match the live bare-heading hub

**Files:**

- Modify: `shared/skills/recall-memory/SKILL.md` (~lines 74–76)

**Interfaces:**

- Consumes: `${WEFT_GRAPH}/pages/AI Memory.md` in either heading format.
- Produces: awk one-liners that slice one hub section in both the live bare form (`## …`) and the legacy bulleted form (`- ## …`), mirroring the injector's tolerance.

**Background (defect 1).** `recall-memory`'s Step 2 gives two awk commands for pulling one section out of the memory hub. Their patterns (`/^- ## …/`) match only the **retired** bulleted-heading format. The live hub uses bare `## …` headings (see `memory-schema.md`, "Structure — sections carry scope"), so against a current hub these commands return **nothing** — the skill's primary extraction tool is silently broken. The chosen fix makes the pattern tolerate both forms with an optional `(- )?` prefix, mirroring the injector's own backward-compatible regex. Both formats have test fixtures, so the fix is verifiable against real files.

- [ ] **Step 1: Fix the commands.** In `shared/skills/recall-memory/SKILL.md`, "### Step 2 — Filter by relevance", replace this exact fenced-block content:

```
HUB="${WEFT_GRAPH}/pages/AI Memory.md"

# pull one section (its header through the line before the next "## ")
awk '/^- ## \[\[Fruit Tracker/{on=1;print;next} /^- ## /{on=0} on' "$HUB"
awk '/^- ## Global/{on=1;print;next} /^- ## /{on=0} on'            "$HUB"

# or just search the text
grep -in '<topic>' "$HUB"
```

with:

```
HUB="${WEFT_GRAPH}/pages/AI Memory.md"

# pull one section (its header through the line before the next "## ").
# The (- )? tolerates the legacy Logseq bulleted-heading form ("- ## …")
# alongside the live bare form ("## …"), same as the injector's regex.
awk '/^(- )?## \[\[Fruit Tracker/{on=1;print;next} /^(- )?## /{on=0} on' "$HUB"
awk '/^(- )?## Global/{on=1;print;next} /^(- )?## /{on=0} on'            "$HUB"

# or just search the text
grep -in '<topic>' "$HUB"
```

- [ ] **Step 2: VERIFICATION against both fixtures.** From the repo root, run all four; each must print its section header plus the section's `_MARK` bullet:

```bash
awk '/^(- )?## Global/{on=1;print;next} /^(- )?## /{on=0} on' "tests/fixtures/graph/pages/AI Memory.md"
# expect:
#   ## Global — workflow & preferences (apply everywhere, every tool)
#   - GLOBAL_MARK always-injected global memory (via [[Site]])
#   (plus one trailing blank line — it is inside the section)

awk '/^(- )?## \[\[Fruit Tracker/{on=1;print;next} /^(- )?## /{on=0} on' "tests/fixtures/graph/pages/AI Memory.md"
# expect:
#   ## [[Fruit Tracker]]
#   - FRUIT_MARK fruit-tracker-scoped memory (via [[peekseq]])
#   (plus one trailing blank line)

awk '/^(- )?## Global/{on=1;print;next} /^(- )?## /{on=0} on' "tests/fixtures/graph-bulleted/pages/AI Memory.md"
# expect:
#   - ## Global — workflow & preferences (apply everywhere, every tool)
#   - GLOBAL_MARK always-injected global memory (via [[Site]])

awk '/^(- )?## \[\[Fruit Tracker/{on=1;print;next} /^(- )?## /{on=0} on' "tests/fixtures/graph-bulleted/pages/AI Memory.md"
# expect:
#   - ## [[Fruit Tracker]]
#   - FRUIT_MARK fruit-tracker-scoped memory (via [[peekseq]])
```

Also confirm the old broken pattern is gone:

```bash
grep -Fn "/^- ## " shared/skills/recall-memory/SKILL.md   # expect: no output
```

- [ ] **Step 3: Full suite + commit.** `bash tests/run.sh` → exit 0. Commit:

```
fix(skills): recall-memory section extraction matches live bare-heading hub
```

---

### Task 5: memory-schema example block — bare headings, not bulleted

**Files:**

- Modify: `shared/skills/memory-update/references/memory-schema.md` (~lines 33–38; real file — also serves `memory-gc` and `recall-memory` via symlinks)

**Interfaces:** n/a — prose/example only.

**Background (defect 2).** `memory-schema.md` contradicts itself. Its "Structure" section mandates bare headings: "Section headers are bare markdown headings (`## [[weft]]`) … (Legacy Logseq bulleted headings, `- ## [[weft]]`, are still accepted by the injector during migration.)". But its own "Bullet shape" example block then demonstrates the **retired bulleted form**. Since `memory-update` writes new hub content shaped by this example, the example actively teaches the legacy format. Fix: only the two heading lines change to bare `## …`; the memory-bullet lines keep their leading `- ` (memory lines are and remain bullets).

- [ ] **Step 1: Fix the example.** In `shared/skills/memory-update/references/memory-schema.md` (real path only), "## Bullet shape", replace this exact fenced-block content:

```
- ## Global — workflow & preferences (apply everywhere, every tool)
- deuteranomalous — encode state by shape/position, never hue alone (via [[Site]])
- ## [[weft]]
- design line: weft is a navigator, not an outliner — no fold/unfold, no zoom
```

with:

```
## Global — workflow & preferences (apply everywhere, every tool)
- deuteranomalous — encode state by shape/position, never hue alone (via [[Site]])

## [[weft]]
- design line: weft is a navigator, not an outliner — no fold/unfold, no zoom
```

(The blank line between the sections matches the live hub's shape — see `tests/fixtures/graph/pages/AI Memory.md`.)

- [ ] **Step 2: VERIFICATION.**

```bash
grep -n '^- ## ' shared/skills/memory-update/references/memory-schema.md
# expect: no output (the remaining "- ## [[weft]]" mention at ~line 25 is
# inline inside backticks mid-line, not at line start — it must stay: it is
# the sentence *naming* the legacy form)

# confirm the fix shipped through the symlinks:
grep -n '^- ## ' shared/skills/memory-gc/references/memory-schema.md shared/skills/recall-memory/references/memory-schema.md
# expect: no output
```

- [ ] **Step 3: Full suite + commit.** `bash tests/run.sh` → exit 0. Commit:

```
docs(skills): memory-schema bullet-shape example uses bare headings
```

---

### Task 6: voice.md indentation — 2 spaces, never tabs

**Files:**

- Modify: `shared/skills/journal-update/references/voice.md` (~lines 39–41, 56, 79–82; real file — also serves `memory-gc`, `memory-update`, `retrofit` via symlinks)

**Interfaces:** n/a — prose/example only.

**Background (defect 3).** `conventions.md` ("Block indentation — 2 spaces per nesting level") mandates: "Nest child blocks with **2 spaces per level** — never a tab, never 4 spaces", and explains that tabs are residue from the retired Logseq desktop app. But `voice.md` — shared into the same skills — still says "Indent with a tab." and its two example blocks contain literal tab characters (five lines total, each with exactly one leading tab). An agent calibrating on `voice.md` writes tab-indented bullets that `retrofit`'s own Cleanup pass then flags as drift. `conventions.md` is current; `voice.md` is stale. Fix both the rule sentence and the example bytes.

- [ ] **Step 1: Fix the rule sentence.** In `shared/skills/journal-update/references/voice.md` (real path only), replace this exact text:

```
**Sub-bullets** carry the worklog under the headline — what changed, why, how, what was hard, and how you know it works. Indent with a tab. Use the same terse style.
```

with:

```
**Sub-bullets** carry the worklog under the headline — what changed, why, how, what was hard, and how you know it works. Indent with 2 spaces per nesting level — never a tab (full rule in `conventions.md`, "Block indentation"). Use the same terse style.
```

- [ ] **Step 2: Replace the literal tabs.** Five lines carry exactly one leading tab each (the sub-bullets in the "compression trap" example, ~lines 40–41, and the "nest sub-bullets" example, ~lines 80–82). Replace each leading tab with two spaces mechanically:

```bash
sed -i 's/^\t/  /' shared/skills/journal-update/references/voice.md
```

(GNU sed; each affected line has a single leading tab, so one substitution per line is complete.)

- [ ] **Step 3: VERIFICATION.**

```bash
grep -Pn '\t' shared/skills/journal-update/references/voice.md   # expect: no output
grep -n 'Indent with' shared/skills/journal-update/references/voice.md
# expect: one line — the new 2-space rule sentence
grep -n '^  - roster' shared/skills/journal-update/references/voice.md
# expect: one hit — the first example's sub-bullet now 2-space-indented
```

- [ ] **Step 4: Full suite + commit.** `bash tests/run.sh` → exit 0. Commit:

```
docs(skills): voice.md indentation rule and examples follow 2-space convention
```

---

### Task 7: Count and pointer fixes — memory-gc "five verdicts", retrofit verb-policy location

**Files:**

- Modify: `shared/skills/memory-gc/SKILL.md` (~lines 66, 112)
- Modify: `shared/skills/retrofit/SKILL.md` (~line 141)

**Interfaces:** n/a — prose only.

**Background (defects 5 and 6).** Two small internal-consistency bugs. (a) `memory-gc/SKILL.md` has a table of **five** verdicts (DELETE, DEMOTE, MERGE, GRADUATE, UPDATE) under the heading "## The five operations", but Step 2 says a candidate "gets one of the four verdicts" — the count is wrong (UPDATE was added later) and the file mixes the terms "operations" and "verdicts". The file's dominant term is "verdict" (the table column header, "per-bullet verdicts", "proposed verdict", Step 3's grouping) — standardize on **verdicts** in both places. (b) `retrofit/SKILL.md` points readers at "The journal-update skill's verb policy section", but the verb policy lives in `references/voice.md` ("Verb policy — link-text shape drives it"), not in `journal-update/SKILL.md` — and retrofit has `voice.md` in its own `references/` (symlinked), so the local pointer is both correct and shorter.

- [ ] **Step 1: Fix the heading term.** In `shared/skills/memory-gc/SKILL.md`, replace:

```
## The five operations
```

with:

```
## The five verdicts
```

- [ ] **Step 2: Fix the count.** In the same file, "### Step 2 — Scan and sort candidates", replace this exact text (note the line break):

```
Walk every bullet once. For each, either it's clean (say nothing) or it gets
one of the four verdicts with a one-line reason. Measure the stakes while
```

with:

```
Walk every bullet once. For each, either it's clean (say nothing) or it gets
one of the five verdicts with a one-line reason. Measure the stakes while
```

- [ ] **Step 3: Fix the retrofit pointer.** In `shared/skills/retrofit/SKILL.md`, "Operation 3 — Cleanup" → "*Under-writing:*" list, replace this exact text (one bullet, mid-sentence):

```
The journal-update skill's verb policy section codifies the rule: if the link text is a noun, prepend a verb; if it's already a verb-phrase, don't double-verb.
```

with:

```
The verb policy in `references/voice.md` ("Verb policy — link-text shape drives it") codifies the rule: if the link text is a noun, prepend a verb; if it's already a verb-phrase, don't double-verb.
```

- [ ] **Step 4: VERIFICATION.**

```bash
grep -n 'four verdicts\|five operations' shared/skills/memory-gc/SKILL.md   # expect: no output
grep -c 'five verdicts' shared/skills/memory-gc/SKILL.md                    # expect: 2 (the "## The five verdicts" heading + the Step 2 sentence)
grep -n "journal-update skill's verb policy" shared/skills/retrofit/SKILL.md  # expect: no output
grep -n 'Verb policy — link-text shape drives it' shared/skills/journal-update/references/voice.md
# expect: one hit — proves the pointer target exists verbatim
```

- [ ] **Step 5: Full suite + commit.** `bash tests/run.sh` → exit 0. Commit:

```
docs(skills): fix memory-gc verdict count and retrofit verb-policy pointer
```

---

### Task 8: Refresh the shared-reference sharing rosters

**Files:**

- Modify: `shared/skills/journal-update/references/conventions.md` (~line 3; real file)
- Modify: `shared/skills/journal-update/references/voice.md` (~line 3; real file)

**Interfaces:** n/a — prose only.

**Background (defect 8).** Both shared references open with a hardcoded roster of consuming skills, written when only three skills existed. The rosters are now wrong: `conventions.md` says "common to journal-update, find-todo, and retrofit" but is symlinked into **six** skills (journal-update, find-todo, retrofit, memory-update, recall-memory, memory-gc); `voice.md` says "Shared by journal-update (writing) and retrofit (rewriting to match)" but is symlinked into **four** (journal-update, retrofit, memory-update, memory-gc). Hardcoded rosters rot every time a skill is added — the chosen fix replaces them with a maintainable phrase naming the mechanism instead of the list.

- [ ] **Step 1: Verify the actual consumers first** (evidence before edits):

```bash
find shared/skills -name conventions.md   # expect 6 paths (1 real under journal-update + 5 symlinks)
find shared/skills -name voice.md         # expect 4 paths (1 real under journal-update + 3 symlinks)
```

- [ ] **Step 2: Fix conventions.md.** In `shared/skills/journal-update/references/conventions.md` (real path only), replace this exact text:

```
Operational rules common to journal-update, find-todo, and retrofit. Loaded on demand; the SKILL.md files point here instead of restating them.
```

with:

```
Operational rules shared across the weft skill set — the real file lives under journal-update's `references/` and is symlinked into each sibling skill's `references/`. Loaded on demand; the SKILL.md files point here instead of restating them.
```

- [ ] **Step 3: Fix voice.md.** In `shared/skills/journal-update/references/voice.md` (real path only), replace this exact text:

```
Shared by journal-update (writing) and retrofit (rewriting to match). The steady-state pattern below is scaffolding; the live graph is ground truth — recalibrate against recent entries every time.
```

with:

```
Shared across the weft skill set — the real file lives under journal-update's `references/` and is symlinked into each sibling skill's `references/`. The steady-state pattern below is scaffolding; the live graph is ground truth — recalibrate against recent entries every time.
```

- [ ] **Step 4: VERIFICATION.**

```bash
grep -n 'common to journal-update, find-todo, and retrofit' shared/skills/journal-update/references/conventions.md   # expect: no output
grep -n 'Shared by journal-update (writing)' shared/skills/journal-update/references/voice.md                        # expect: no output
grep -n 'symlinked into each sibling' shared/skills/journal-update/references/conventions.md shared/skills/journal-update/references/voice.md
# expect: one hit per file
ls -la shared/skills/memory-gc/references/   # expect: conventions.md, voice.md, memory-schema.md all still symlinks (l…)
```

- [ ] **Step 5: Full suite + commit.** `bash tests/run.sh` → exit 0. Commit:

```
docs(skills): refresh shared-reference sharing rosters to the symlink mechanism
```

---

### Task 9: Final verification — guard green, suite green, no strays

**Files:** none modified.

**Interfaces:** n/a.

**Background.** Closing sweep: confirm every defect's verification still holds after all tasks (edits in one task must not have reintroduced another's defect), the guard test passes as part of the full runner, and no symlink was accidentally materialized into a regular file.

- [ ] **Step 1: Re-run every headline verification in one pass:**

```bash
grep -rn 'Claude Code' shared/skills/                                  # no output
grep -rn 'logseq/config.edn' shared/skills/                            # no output
grep -Pn '\t' shared/skills/journal-update/references/voice.md         # no output
grep -rn 'four verdicts' shared/skills/memory-gc/SKILL.md              # no output
grep -n '^- ## ' shared/skills/memory-update/references/memory-schema.md   # no output
find shared/skills -name conventions.md -o -name voice.md -o -name memory-schema.md | xargs ls -la
# expect: exactly 3 regular files (journal-update/references/conventions.md,
# journal-update/references/voice.md, memory-update/references/memory-schema.md)
# and 10 symlinks — same shape as before this plan
```

- [ ] **Step 2: Full suite.** `bash tests/run.sh` → exit 0, with `skills-content-guard.test.mjs` reporting all checks ok as the final suite.

- [ ] **Step 3: Working tree check.** `git status` — only the files listed in this plan's tasks were touched, and everything is committed. No commit is made in this task (nothing changed); if any stray modification appears, revert it before declaring the plan done.
