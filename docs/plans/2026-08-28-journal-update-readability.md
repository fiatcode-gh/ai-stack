# journal-update Readability Redesign Implementation Plan

> Execute with flow-executing-plans, task by task.

**Goal:** Rewrite the four `journal-update` skill files to the approved plain-voice, hard-cap, slim design, guarded by a new content test.
**Spec:** `docs/specs/2026-08-28-journal-update-readability-design.md`

## Global constraints

- Repo root: `/var/home/user/Development/Projects/fiatcode/ai-stack`. All paths below are relative to it.
- Skill directory: `shared/skills/journal-update/`. Its `references/*.md` are symlinked into `retrofit`, `find-todo`, `memory-update`, `memory-gc`, `recall-memory` — rewrite the real files in place, never touch the symlinks.
- Hard ceiling: every one of the four files stays at or under 850 words (`wc -w`), frontmatter included.
- `tests/skills-content-guard.test.mjs` bans these strings in all skill content — never write them: `Claude Code`, `logseq/config.edn`, `` `Edit` ``, `` `Write` ``, `Edit tool`, `Write tool`, `Skill tool`, `weft:` (the name followed by a colon).
- conventions.md must keep the exact phrase `tab/4-space nesting` — the content guard pins the retrofit side of that cross-reference.
- The `SKILL.md` frontmatter `description:` is copied verbatim from the current file — description tuning is deferred until real mis-triggers appear.
- New test file declares `// tier: shared` so `tests/run.sh` picks it up in every target.
- Test phrases are matched against whitespace-collapsed text (`s.replace(/\s+/g, " ")`) and kept short, so a manual re-flow of the prose cannot silently break them.
- Run a single suite with `node tests/journal-update-slim.test.mjs`; run everything with `tests/run.sh shared`.

### Anchor table (one home per rule)

Each anchor phrase must appear in its home file and in none of the other three. The test enforces this; the file contents below are written to satisfy it.

| Anchor | Home |
|---|---|
| `No exceptions` | voice.md |
| `never part of the finding` | voice.md |
| `Generalize` | voice.md |
| `2 spaces per` | conventions.md |
| `tab/4-space nesting` | conventions.md |
| `Title Case` | page-archetypes.md |
| `Asia/Jakarta` | SKILL.md |

### Task 1: Rewrite voice.md, guarded by the new test

**Files:**
- `tests/journal-update-slim.test.mjs` (create)
- `shared/skills/journal-update/references/voice.md` (replace content)

- [x] Write the failing test — create `tests/journal-update-slim.test.mjs` with exactly:

```js
// Guard: journal-update stays slim and plain — word ceilings, no archive
// mandate, no severity emoji, and one home per rule across its four files.
// Files are added to FILES as their rewrites land; the anchor table is the
// spec's "every rule appears exactly once" criterion made mechanical.
// Dependency-free. Run: node tests/journal-update-slim.test.mjs
// tier: shared
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(here, "../shared/skills/journal-update");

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

// Collapse whitespace before phrase-matching so hard-wrapped prose cannot
// silently break a match — asserting the phrase, not the wrap.
const collapse = (s) => s.replace(/\s+/g, " ");

const FILES = {
	"references/voice.md": readFileSync(
		path.join(dir, "references/voice.md"),
		"utf8",
	),
};

const CEILING = 850;
for (const [name, text] of Object.entries(FILES)) {
	const words = text.split(/\s+/).filter(Boolean).length;
	check(`${name}: ${words} words <= ${CEILING}`, words <= CEILING);
	check(
		`${name}: no archive mandate`,
		!collapse(text).includes("without re-reading the diff"),
	);
	check(`${name}: no severity emoji`, !/[🔴🟡🚩]|⚠️/u.test(text));
}

// One home per rule: each anchor lives in exactly its home file.
const ANCHORS = [
	["No exceptions", "references/voice.md"],
	["never part of the finding", "references/voice.md"],
	["Generalize", "references/voice.md"],
];
for (const [phrase, home] of ANCHORS)
	for (const [name, text] of Object.entries(FILES))
		check(
			`anchor "${phrase}" ${name === home ? "present in" : "absent from"} ${name}`,
			collapse(text).includes(phrase) === (name === home),
		);

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
```

- [x] Run it, confirm it fails: `node tests/journal-update-slim.test.mjs` — the word-ceiling check fails (current voice.md is 2,636 words).
- [x] Replace the entire content of `shared/skills/journal-update/references/voice.md` with:

```markdown
# The user's writing voice — weft graph register

Shared across the weft skill set — the real file lives under journal-update's `references/` and is symlinked into the siblings. It applies to journal entries and pages alike. Recent graph entries are ground truth — recalibrate against them every time.

## Purpose

The journal answers, at a glance, what happened and why it mattered. The archive is git, the PR, and the commit message — link to them, never duplicate them. Not journal content: verification evidence, measurements, per-finding lists, dead-ends, reversals, process notes.

## Plain voice

- Short sentences: subject, verb, object. Boring on purpose — if a sentence sounds quotable, rewrite it until it does not.
- Banned: aphorisms, inversions, dropped subjects, idioms, literary vocabulary ("moot", "vacuous", "earns its keep").
- Exact technical names stay exact. Jargon that names a real thing (`setState`, LFS) is fine; jargon that decorates is not.
- lowercase casual register, first person implied. One em-dash (`—`) per bullet for trailing context.
- No severity emoji. Order carries importance.

## Bullet anatomy

```
- DONE <what was done> in [[Project]] <optional PR/issue link>
```

Examples, verbatim from the graph:

```
- DONE deploy [[OpenClaw]] in [[Server Stack]] at `ai.fiatcode.dev` — personal AI assistant with persistent memory + skills
- DONE [show status + leadership role symbols](https://app.clickup.com/t/868jdf270) in [[Fruit Tracker]] tree view
```

- The headline is one breath, about 30 words: what shipped, where, one link. Everything else goes below.
- Verb rule: when the link text is itself an action, add no verb; when it is a noun, add one (`shipped`, `fix`, `deploy`). Keep the verb when unsure.
- Work that did not win leads with `attempt` / `investigate` / `try` — the verb carries the truth. Don't dress an attempt up as a win.

## Sub-bullets — the hard cap

- At most **3 sub-bullets per DONE**. No exceptions — not for multi-round reviews, not for epic closes. Pick by priority: the most important finding or fix, then why it mattered, then a lesson or TODO that clears the bar. A link carries whatever didn't make the cut.
- Each sub-bullet is 1–2 plain sentences, at most 2 rendered lines.
- Lead with a role when natural — `fix —`, `why:`, `symptom:`, `lesson:` — so the reader can decide in three words whether to read on. Don't force a tag.
- Follow-up `TODO`s are separate top-level bullets and do not count against the cap. `TODO` for new work, `DONE` for completed, `LATER` only when the user flags it.

## Human point of view — work facts only

The journal narrates what the user did, found, and decided. AI agents, lenses, verifier passes, severity labels, and their codenames are how a session produced a finding — never part of the finding.

- Cut process observations entirely, even true ones ("my solo approve did not survive a second pass"). If removing the tooling leaves nothing, the sentence was process, not work.
- Keep the fact, lose the machinery: "three lenses converged on X" becomes "X"; "overrode two lenses' severity" becomes "filed as follow-up, not blocker — display-only path".
- "The user said / flagged / caught" is the same leak in another voice — write first person, or drop the actor ("came up in review").
- Exception: an entry whose subject is the tooling itself (skill work on the graph or the review set) may name its parts — there they are the work.

## The lesson bar

A `lesson:` must pass all three tests:

1. **Surprise** — a competent engineer would not say "yeah, obviously".
2. **Generalize** — it survives beyond this one bug or config. If fixing the root cause makes it evaporate, it was a bug report.
3. **Recognize** — it is phrased so an analogous case months later triggers it.

Phrase a lesson as a plain instruction ("build the reviewer's fix before trusting it"), never as an aphorism. One rule per lesson — split a "first X, second Y" into two candidates and apply the bar to each.

## Formatting

- `[[Page Name]]` wiki-link — match an existing page exactly. `[text](url)` for external links. Backticks for paths, commands, identifiers. `→` as a separator on pages.
- Group the day under `## [[Project]]` headings; project-less one-offs stay flat at the top. Placement rules live in journal-update's SKILL.md; the heading house style in `conventions.md`.
```

- [x] Run the tests, confirm they pass: `node tests/journal-update-slim.test.mjs` — all green. Also run `node tests/skills-content-guard.test.mjs` — still green.
- [x] Commit:

```bash
git add tests/journal-update-slim.test.mjs shared/skills/journal-update/references/voice.md
git commit -m "refactor(weft): rewrite voice.md — plain voice, 3-sub-bullet cap, human point of view"
```

### Task 2: Rewrite conventions.md

**Files:**
- `tests/journal-update-slim.test.mjs` (extend)
- `shared/skills/journal-update/references/conventions.md` (replace content)

- [x] Write the failing test — in `tests/journal-update-slim.test.mjs`, add to `FILES`:

```js
	"references/conventions.md": readFileSync(
		path.join(dir, "references/conventions.md"),
		"utf8",
	),
```

and add to `ANCHORS`:

```js
	["2 spaces per", "references/conventions.md"],
	["tab/4-space nesting", "references/conventions.md"],
```

- [x] Run it, confirm it fails: `node tests/journal-update-slim.test.mjs` — the current conventions.md is 1,028 words, over the 850 ceiling.
- [x] Replace the entire content of `shared/skills/journal-update/references/conventions.md` with:

```markdown
# weft skill set — shared conventions

Operational rules shared across the weft skill set — the real file lives under journal-update's `references/` and is symlinked into the siblings.

## Git and sync — never commit, never sync

The graph at `${WEFT_GRAPH}` is in git. Do not run `git commit`. Do not sync. Both are manual steps the user owns — even reverts are theirs.

## Block indentation — 2 spaces per nesting level

Never a tab, never 4 spaces. A level-1 child is 2 spaces in, level-2 is 4. A rare block property (`alias::`) sits 2 more spaces in from its parent bullet's text. Code inside fenced blocks keeps its own indentation verbatim — only the structural prefix that positions the fence follows the rule. retrofit's Cleanup treats stray tab/4-space nesting as a scan target.

```
- top-level bullet
  - child (2 spaces)
    - grandchild (4 spaces)
```

## Headings — `##` sections, bullets underneath

The graph is document-shaped, not a pure outline. This is the single home for the house style:

- A section is a bare `## Title` with its content as bullets underneath — never a bulleted heading (`- ## X`).
- `##` is the top level inside a file (the filename is the title, so `#` stays unused); sub-sections are `###`. Lead prose sits above the first heading as bare text, no `- ` bullet.
- Journals group by project: `## [[Project]]` headings, where the heading is the wiki-link. A heading that names an existing page is a wiki-link; a plain section name (`## Overview`, `## See also`) stays plain text.
- Under `## [[Project]]`, drop the now-redundant project link from bullets; secondary and cross-project links stay inline.
- Sectioning is positional — everything after a heading belongs to it until the next heading. Project-less one-offs go above the first heading (the day's inbox); never leave a bullet stranded after a project group.

## Scan exclusions

When scanning for drift, plain-text mentions, or markers, skip: `:LOGBOOK:` … `:END:` blocks, fenced code blocks and inline code, URLs, and the current page's own self-mentions.

## AI-stock phrases — never in the user's prose or in proposals

`comprehensive`, `robust`, `seamlessly`, `leveraged`, `streamlined`, `cutting-edge`.

## Backtick literal `[[links]]`

A bare `[[X]]` renders as a live link and indexes a backlink. When naming the syntax itself rather than linking the page, wrap it in backticks; reserve the bare form for an intended live link.

## Substance bar — page promotion

A new `[[Pattern]]` page needs 2+ sightings, or 1 sighting plus an obviously recurring shape. One sighting in one context is a lesson nested under its DONE bullet, not a page.
```

- [x] Run the tests, confirm they pass: `node tests/journal-update-slim.test.mjs` and `node tests/skills-content-guard.test.mjs` — all green.
- [x] Commit:

```bash
git add tests/journal-update-slim.test.mjs shared/skills/journal-update/references/conventions.md
git commit -m "refactor(weft): slim conventions.md — rules keep one home, history dropped"
```

### Task 3: Rewrite page-archetypes.md

**Files:**
- `tests/journal-update-slim.test.mjs` (extend)
- `shared/skills/journal-update/references/page-archetypes.md` (replace content)

- [x] Write the failing test — add to `FILES`:

```js
	"references/page-archetypes.md": readFileSync(
		path.join(dir, "references/page-archetypes.md"),
		"utf8",
	),
```

and add to `ANCHORS`:

```js
	["Title Case", "references/page-archetypes.md"],
```

- [x] Run it, confirm it fails: the current file is 1,475 words, over the 850 ceiling.
- [x] Replace the entire content of `shared/skills/journal-update/references/page-archetypes.md` with:

```markdown
# Page archetypes

Read before creating or extending a page. The graph itself is the template — open the exemplar page and mimic its shape. House style (bare `##` headings, lead prose above the first heading): `conventions.md`. Register: `voice.md`.

## File naming

- A page lives at `pages/<Page Name>.md` — spaces preserved, filename exactly matching the wiki-link target.
- Casing: Title Case by default (`Server Stack`, `Logseq Sync Using Git`). Lowercase, kebab, or PascalCase only when the thing has its own canonical name (`fiatcode`, `OpenClaw`, `py-faceblur`).
- Path-unsafe characters: check how an existing page handled it before inventing an encoding.

## Picking table

| Archetype | When | Lead line | Mimic |
|---|---|---|---|
| Project / Service | deployed, configured, hardened | `[[Service]] in [[Server Stack]] — <role>. Upstream: [repo](url)` or `[[Tool]] — <role>. Upstream: [repo](url)` | `OpenClaw.md`, `Server Stack.md` |
| How-to | a procedure to replay later | `[[How-to]] <verb> <topic>` | `Logseq Sync Using Git.md` |
| Evaluation | a tool tried and a verdict reached | identity line, then `Evaluated for [[X]] in <Month Year>, <accepted/declined> in favor of [[Y]]` | `Hermes Agent.md` |
| Glossary / stub | a link target whose substance lives elsewhere | `<one line>. See [[Canonical Page]].` — no headings | `Fedora Kinoite.md` |
| Capture / inbox | loose ideas, links, look-at-later | extend `Inbox.md` — don't create a page | `Inbox.md` |
| Person | a recurring teammate or reviewer | `<Role> on [[Project]] — <identity relative to the user's work>` | `Jimmy.md` |

## Tag prefix

Every new page opens its lead with a tag wiki-link so the index pages auto-populate via backlinks: `[[Tool]]`, `[[Service]]`, `[[Concept]]`, `[[Pattern]]` (lead: `[[Pattern]] — *when it bites:* <trigger>`), `[[How-to]]`.

Exceptions: top-level projects (`[[Fruit Tracker]]`, `[[Server Stack]]`) take no tag — they are roots. Sub-modules lead with `Module of [[Parent]] — <role>`. People and stubs stay untagged.

## Rules

- Identity is relative to the user's work — never invent facts to fill a section.
- "Gotchas worth remembering" entries are hard-won, one sentence each, with the underlying reason.
- Person pages: a "Review catches worth remembering" section is held to voice.md's lesson bar, with a `[[date]]` backlink per catch; drop the section rather than pad it.
- If nothing fits, don't force an archetype — write the journal bullet and decide next time the topic recurs.
```

- [x] Run the tests, confirm they pass: `node tests/journal-update-slim.test.mjs` and `node tests/skills-content-guard.test.mjs`.
- [x] Commit:

```bash
git add tests/journal-update-slim.test.mjs shared/skills/journal-update/references/page-archetypes.md
git commit -m "refactor(weft): page-archetypes.md becomes a pointer table — the graph is the template"
```

### Task 4: Rewrite SKILL.md

**Files:**
- `tests/journal-update-slim.test.mjs` (extend)
- `shared/skills/journal-update/SKILL.md` (replace content)

- [x] Write the failing test — add to `FILES`:

```js
	"SKILL.md": readFileSync(path.join(dir, "SKILL.md"), "utf8"),
```

and add to `ANCHORS`:

```js
	["Asia/Jakarta", "SKILL.md"],
```

- [x] Run it, confirm it fails: the current SKILL.md is 3,078 words (ceiling), and it still contains `without re-reading the diff` (archive-mandate check).
- [x] Replace the entire content of `shared/skills/journal-update/SKILL.md` with the following. The `description:` value in the frontmatter is the current file's, copied verbatim and unchanged:

```markdown
---
name: journal-update
description: Log just-finished agent work into the user's weft graph (path controlled by the shell variable `${WEFT_GRAPH}` — typically `~/Documents/fiat-codex`) — appends a journal bullet for today, creates or extends any wiki-linked pages it touches, and matches the user's terse engineer-direct style. Trigger this whenever the user signals a task is wrapping up ("log this", "update weft", "write it up", "add to journal", "fiat-codex this", "I'm done"), and also proactively at the end of substantive coding work (a feature shipped, a bug rooted-caused, a service deployed, a learning worth remembering) — even if the user doesn't explicitly ask. Do not trigger for trivial one-line fixes, exploratory chatter, or work the user has not approved as finished.
---

# weft — Journal Update

> Siblings: `find-todo` surfaces open TODOs from the graph; `retrofit` cleans up old entries and promotes recurring nouns to pages. If the ask is "what's left to do" or "clean up / promote", hand off instead of logging.

The user's weft graph at `${WEFT_GRAPH}` is flat markdown: `journals/yyyy_MM_dd.md` plus `pages/Page Name.md` (filenames keep spaces; weft derives display titles). The daily journal is glance-level — it answers what happened and why it mattered. The archive is git, the PR, and the commit message; the journal links to them and never duplicates them.

The job: distill the session, append bullets in the user's voice, create or extend pages when earned, then show a diff and confirm. The graph is in git — never commit or sync (`references/conventions.md`).

## Step 0 — graph path

```bash
[ -n "${WEFT_GRAPH:-}" ] && [ -d "${WEFT_GRAPH}" ] && echo "ok: ${WEFT_GRAPH}" || echo "MISSING"
```

On MISSING, stop and ask the user to configure it (typically `export WEFT_GRAPH="$HOME/Documents/fiat-codex"` in their shell rc). Never fall back to a hardcoded path. Always write `${WEFT_GRAPH}` with braces inside commands.

## Step 1 — recon

Read `references/voice.md` before writing the first bullet. Then read, in parallel:

- Appending a DONE (light): today's journal, one recent non-empty day, and `ls "${WEFT_GRAPH}/pages/"` so wiki-links match existing page names.
- Creating or extending a page (full): also two more recent non-empty days and the two pages closest to the topic.

Compute today pinned to WIB, and re-run on every invocation — a session can cross midnight, and a cached date writes into yesterday's file silently:

```bash
TZ='Asia/Jakarta' date '+%Y_%m_%d'      # journal filename
TZ='Asia/Jakarta' date '+%a, %d.%m.%Y'  # display title, e.g. Sun, 17.05.2026
```

Create today's file if it does not exist. When unsure about an external fact (a tool's behavior, a version, an API), check upstream docs instead of guessing.

## Step 2 — distill

- One headline bullet per accomplishment — a PR opened, a bug root-caused, a service deployed. Anatomy and verb rules: `references/voice.md`.
- At most 3 sub-bullets per DONE. The cap, the priority order, and the human-point-of-view rule are in `references/voice.md`.
- Follow-up TODOs become separate bullets — only ones that actually surfaced.
- If nothing is journal-worthy, say so and stop.

## Step 3 — wiki-links

For every `[[Page Name]]`: an exact match in `pages/` → use it. A near-miss (casing, plural, abbreviation) → use the existing page, don't fork the graph. No match → link without creating (weft indexes it as an unlinked reference), or create the page when the thing is substantive — a project, a deployed service, a procedure worth replaying. Ask before creating when in doubt. Naming and casing: `references/page-archetypes.md`.

## Step 4 — pages

Pick the archetype and mimic its exemplar page (`references/page-archetypes.md`). Before authoring from scratch, grep pages and journals for existing mentions of the topic and distill them; author fresh only when nothing exists.

## Step 5 — write and show

**5a.** Re-run the date commands from Step 1. Name the file you are about to write in the proposal.

**5b. Insertion point** — does the entry own a project?

- Yes → under that project's `## [[Project]]` heading, always, from the day's first bullet; create the heading if it is missing. Drop the now-redundant primary link from the bullet (the heading carries it); secondary links stay inline. The primary link is the first root-level project page in the headline. A follow-up about a project owns that project.
- No (a standalone TODO, a one-off note) → flat at the top of the page, above the first heading. Never mint a heading for a one-off, and never append to the literal end of the file when a matching heading exists.

Meta entries that belong to a page (`[[weft]]`, `[[AI Stack]]`) are project entries, conventionally trailing the day's other sections. There is no `## Misc`.

**5c.** Apply the edit, then show: the new bullets in full with their line range and section, and each touched page with a one-line summary. Ask "anything to tweak?" and wait for the green light.

Replace an empty-day stub (`- nothing notable`) instead of leaving it above real entries. Flag promotion candidates — a noun recurring without a page — and after creating a page, grep for plain-text mentions of its title as retrofit candidates.

## Never

- More than 3 sub-bullets under one DONE.
- Fabricated links — omit, or leave a `TODO link` placeholder.
- AI or session machinery in entries — the human-point-of-view rule in `references/voice.md`.
- Reformatting or deleting existing substantive bullets unless asked.
```

- [x] Run the tests, confirm they pass: `node tests/journal-update-slim.test.mjs` (all four files now guarded) and `node tests/skills-content-guard.test.mjs`.
- [x] Commit:

```bash
git add tests/journal-update-slim.test.mjs shared/skills/journal-update/SKILL.md
git commit -m "refactor(weft): slim journal-update SKILL.md — journal is glance-level, archive is git"
```

### Task 5: Sibling contradiction sweep and full suite

**Files:** possibly `shared/skills/retrofit/SKILL.md`, `shared/skills/find-todo/SKILL.md`, `shared/skills/memory-update/SKILL.md`, `shared/skills/memory-gc/SKILL.md`, `shared/skills/recall-memory/SKILL.md` — only if a contradiction is found.

- [x] Check every pointer from the sibling skills into the rewritten references still resolves:

```bash
grep -n "voice.md\|conventions.md\|page-archetypes.md" shared/skills/{retrofit,find-todo,memory-update,memory-gc,recall-memory}/SKILL.md
```

For each hit that names a section (for example, "Headings" in `conventions.md`, "The lesson bar" in `voice.md`), open the rewritten reference and confirm a section of that name still exists. The rewrites above keep these section names on purpose: `The lesson bar`, `Headings`, `Block indentation`, `Scan exclusions`, `Substance bar`.

- [x] Grep the siblings for restatements that now contradict the new rules:

```bash
grep -rn "reconstruct\|severity\|🔴\|🟡\|sub-bullet role\|em-dash discipline" shared/skills/{retrofit,find-todo,memory-update,memory-gc,recall-memory}/SKILL.md
```

Fix only contradictions (a sibling asserting the old depth mandate, the old role taxonomy as a requirement, or severity emoji as house style). Leave everything else untouched — this task is not a rewrite of the siblings.

- [x] Run the full suite, confirm it passes:

```bash
tests/run.sh shared
```

- [x] Commit only if sibling files changed; otherwise this task ends with the green suite as its evidence:

```bash
git add shared/skills/retrofit/SKILL.md   # plus any other sibling actually edited
git commit -m "fix(weft): align sibling skill pointers with the slimmed references"
```

## Spec coverage check

- Spec decision 1 (journal, not archive) → Task 1 (voice.md Purpose) and Task 4 (SKILL.md intro + Step 2); the mandate-phrase absence is tested.
- Spec decision 2 (hard cap) → Task 1 (voice.md "Sub-bullets — the hard cap") and Task 4 (Step 2, Never list).
- Spec decision 3 (plain voice, emoji drop, graph-wide) → Task 1; emoji absence is tested in all four files.
- Spec decision 4 (human point of view) → Task 1 ("Human point of view — work facts only"); anchor tested.
- Spec decision 5 (lesson bar + plain instruction) → Task 1 ("The lesson bar"); anchor tested.
- Spec decision 6 (slim all four, one home per rule, 850 ceiling, sibling sweep) → Tasks 1–4 ceilings and anchors tested; Task 5 sweeps siblings.
- Spec decision 7 (out of scope) → no task touches the graph or rewrites old journals. Correct by omission.
- Success criteria 2–5 are enforced by `tests/journal-update-slim.test.mjs`; criterion 1 is judged in field use.

## Recorded Minor findings (Task 4 review)

The plan's embedded SKILL.md block measured 887 words — over its own 850 ceiling — so verbatim transcription was impossible; wording was trimmed to fit. Three semantic trims were fixed in a review round. The remaining Minor rewording (articles dropped, "conventionally" dropped before "trailing", singular→plural in the stub rule, "in full" dropped in 5c) is accepted: substance intact, ceiling binding. For the final whole-branch review to re-triage.

## Recorded Minor findings (Task 4 fix re-review)

Three word drops in the fix commit's offsetting trims, all judged low risk by the re-reviewer: "typically" dropped from the Step 0 export example, "day's" dropped twice ("from the first bullet", "trailing other sections"). The re-reviewer's Important finding on "two more recent non-empty days" was overruled: that is the plan's approved wording (plan line 378); the reviewer diffed against the pre-redesign file.
