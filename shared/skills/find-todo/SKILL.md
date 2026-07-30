---
name: find-todo
description: Surface outstanding TODOs and LATERs from the user's weft graph (path controlled by the shell variable `${WEFT_GRAPH}` — typically `~/Documents/fiat-codex`) — either filtered by a topic the user names ("what's open for Fruit Tracker?", "any TODOs on OpenClaw?", "show me my pending weft tasks about X") or auto-pulled at the end of a session to remind the user of follow-ups touching whatever they just worked on. Trigger this whenever the user asks what's left to do, what's outstanding, what they were going to follow up on, or what pending items exist in their notes — phrasings include "what's open", "follow-ups", "pending", "still to do", "what was I going to revisit", and "show me TODOs". Also trigger proactively at the end of substantive work on a project to surface any stale TODOs touching it. Do not trigger when the user is asking about external task systems (ClickUp, Linear, GitHub issues) — those have their own integrations.
---

# weft — Find TODO

> **Sibling skills** in the same weft skill set: `journal-update` logs new work into today's journal. `retrofit` cleans up and promotes content across the graph. If the user wants to *add* a TODO or *log work*, that's `journal-update`. If they want to *promote / clean up* notes, that's `retrofit`.

The user's weft graph at `${WEFT_GRAPH}` carries open work as `TODO` and `LATER` bullets, scattered across daily journals and a few pages. The graph has no built-in cross-project query UI for them — that's what this skill provides.

Your job, when this skill triggers, is to:

1. Decide the search scope — explicit topic vs session context.
2. Find every open `TODO` / `LATER` bullet matching that scope.
3. Group, age, and present them in the user's terse style so they can decide what to pick up next.
4. Optionally, on the user's say-so, flip one to `DONE` or pull it into today's journal as the active task.

## Graph path — required env var

The weft graph root lives in the shell variable `${WEFT_GRAPH}`. **Before any other step**, confirm it is set and points at an existing directory:

```bash
[ -n "${WEFT_GRAPH:-}" ] && [ -d "${WEFT_GRAPH}" ] && echo "ok: ${WEFT_GRAPH}" || echo "MISSING"
```

If that prints `MISSING` (or `${WEFT_GRAPH}` is unset/empty), **stop and ask the user to configure it.** Recommend they pick the graph root (commonly `~/Documents/fiat-codex`) and persist it in their shell rc, then start a fresh session:

```bash
echo 'export WEFT_GRAPH="$HOME/Documents/fiat-codex"' >> ~/.bashrc   # or ~/.zshrc
```

Do **not** fall back to a hardcoded default — that is the failure mode this env var exists to prevent. Use `${WEFT_GRAPH}` (braces, never bare `$WEFT_GRAPH`) inside any `rg` / `cat` / `ls` / `grep` command in this skill so it expands correctly when concatenated with subpaths.

## Graph layout & TODO conventions

```
${WEFT_GRAPH}/
├── journals/yyyy_MM_dd.md   ← dated entries; TODOs here are sticky-by-date
└── pages/Page Name.md        ← topic pages; TODOs here are floating
```

- `TODO ...` — open work the user intends to do.
- `LATER ...` — open work, lower urgency / less committed.
- `DONE ...` — completed; *not* a target for this skill, but useful as a "this got handled" signal when grading staleness.
- `DOING` is not in active use (see `logseq/config.edn` → `:preferred-workflow :todo`). If you encounter one, treat it as `TODO`.

Markers appear at the start of a bullet's text, after the `- ` dash: `- TODO foo`. They are case-sensitive. Sub-bullets under a TODO carry context (the why, the approach, related links) and should be surfaced *with* their parent so the user can act on it.

## Process

### Step 1 — Pin down the search scope

Two modes:

- **Topic mode.** The user named a thing: a project (`[[Fruit Tracker]]`), a service (`[[OpenClaw]]`), a tool, a concept. Search for any TODO/LATER that mentions that thing — by exact wiki-link, by bare token, or by close variant. *"any TODOs on the auth stuff"* is a topic too — interpret loosely; if Authelia is the closest match, include it but flag the broadening.
- **Session mode.** The user didn't name anything specific — *"what's left?"*, *"any open follow-ups?"*, or you triggered proactively at the end of session work. Look at what the *current conversation* touched: which `[[Project]]` did the user work on, which paths got edited, which services got mentioned. Use those as implicit topics.

    **Whole-graph fallback — not optional.** If the conversation yields no concrete `[[Project]]`-shaped anchor (a fresh session, a meta-discussion, planning chat), **do not return zero**. Run the search across the whole graph for the last 30 days and return that. *"What's left?"* always deserves an answer; the zero-results case should only happen when the graph genuinely has no open work in that window, not when you couldn't infer a topic. Label the output clearly as *"whole-graph, last 30 days"* so the user knows the scope you fell back to.

When in doubt, ask the user to confirm scope before pulling results — a wrong scope produces a noisy list that hides the real answer. A one-line *"searching for TODOs touching [[Fruit Tracker]] — also include the linker app and dashboard?"* is cheap.

### Step 2 — Search the graph

Run the search in parallel — the graph is small enough that two `rg` passes cost nothing.

```bash
# Open TODOs (open = TODO or LATER, not DONE)
rg --line-number -e '^\s*-\s+(TODO|LATER)\b' "${WEFT_GRAPH}/journals/" "${WEFT_GRAPH}/pages/"
```

Then filter the matches by topic. For wiki-link topics, prefer exact match on `[[Topic]]` — that's the deliberate, indexed reference. Also accept bare-token mentions in the same bullet text (the user often writes a topic without bracketing when it's the obvious subject), but treat those as weaker evidence — flag them in the output so the user can spot false positives.

**Sub-bullets matter.** A TODO with nested children is one item; capture the parent line *and* its immediate children (one level deep is enough for triage). Use indentation in the source file to detect nesting — the graph mixes tabs (older desktop-era entries) and 2-space nesting (newer skill-written ones). The nested children carry the *why* and the *next step*; surfacing only the headline drops the most useful context.

**Filter out closed work — conservatively.** Drop a TODO only on *unambiguous* evidence it's done: an explicit back-reference (*"DONE follow-up from `[[2026_04_22]]`"*) or a near-verbatim restatement of the TODO marked `DONE`. Plain token-overlap between a `DONE` and a `TODO` is the one brittle heuristic here — it is *not* enough to drop on. When overlap is suggestive but not conclusive, **surface the TODO and flag it** (`possibly done — overlaps with "DONE …"`) so the user adjudicates. Hiding a still-open item is the worse failure.

Note: a deterministic dedup (real marker state rather than text matching) has no query engine to lean on — weft is a filesystem navigator, not a database — which is why the rule above stays conservative.

**Date the journal TODOs.** Parse the filename (`yyyy_MM_dd.md`) to compute age in days. Page TODOs are floating — they don't carry an inception date, so show them as `page` without an age.

### Step 3 — Group and present

Default output shape, kept terse so the user can scan in one breath:

```
Open TODOs touching [[Fruit Tracker]] (6 found, 1 stale):

journals
  - 7d  2026_05_14  add device count to admin dashboard ([PR 488](url) follow-up)
                     ↳ per-org count is easy; per-region needs a join
  - 29d 2026_04_22  audit `EquipmentDetailScreen` for the same SaveContext leak
  - 87d 2026_02_24  ⚠ migrate calon/non-calon UI to the new color tokens

pages
  - [[Fruit Tracker]]   migrate to Riverpod 3 once we drop the old controller mixins
  - [[Fruit Tracker Dashboard]]  LATER add per-region rollups
```

Conventions:

- **Sort by age within each group**, freshest first. The user usually wants the recent ones; the stale ones are surfaced *for triage*, not action.
- **Mark stale items** (`⚠`) at the user-configurable threshold; default to **60 days** for `TODO`, **180 days** for `LATER`. Staleness isn't a recommendation to delete — it's a flag to consider whether the work still matters.
- **Show sub-bullet context with `↳`** when it adds non-obvious information (the *why*, the next step, a constraint). Skip it if the parent already says everything.
- **Group by source kind** (journals first, pages second). Within journals, the leading column is `<age> <filename-date>`; within pages, `[[Page Name]]`. The user's eye runs down the left column to find a target.
- **Preserve original markdown** in the bullet body — wiki-links stay wiki-links, code stays in backticks, external links keep their text+URL form. Don't rewrite for prose; the graph's voice is part of the value.

If the scope yielded **nothing**, say so plainly: *"no open TODOs touching `[[X]]`"*. Don't pad with adjacent-but-unmatched items.

If the scope yielded **many** (>15), summarize at the top by sub-topic — *"5 touching the dashboard, 4 touching the linker app, 6 other"* — and either show all grouped or ask whether to narrow.

### Step 4 — Optional follow-on actions

After presenting, offer the actions the user is most likely to want:

- **"Mark X done."** Find the bullet, flip `TODO`/`LATER` to `DONE`, and (if the user did the work in this session) hand off to the `journal-update` skill to log it properly. Don't add a "done on [date]" stamp — the marker change is the record, and the journal date already locates it.
- **"Pull X into today."** Append the TODO as a fresh bullet under today's journal so it shows up as active work. Leave the original in place — the user's graph treats the journal as an append-only log; rewriting old entries is for the `retrofit` skill, not this skill.
- **"Promote X to a page-level TODO."** Move from journal to a relevant page (e.g. `[[Fruit Tracker]]`'s page) when the work is *unscheduled but worth not forgetting*. Confirm the destination page first.

Only do these on explicit user request; don't proactively rewrite the graph from a query result.

## What to never do

- Don't **invent TODOs** the graph doesn't have. If the user asks for follow-ups on a topic with no open items, say so. Suggesting "you might also want to do X" turns this skill into an idea generator, which it isn't.
- Don't **lose original phrasing** in the output. The user's bullets carry their voice and their wiki-links; reflect them, don't paraphrase.
- Don't **silently filter LATER**. They're a different urgency, not a different status — show them, just mark the category.
- Don't **commit or sync**. Same rule as the journal skill — see `references/conventions.md`.
- Don't **trigger on external task queries**. *"what's on my ClickUp queue?"* is not this skill. *"what's in my notes about that ClickUp task?"* might be — read the cue carefully.

## When in doubt

Show the raw matches before doing anything else. The user knows their graph better than the heuristics do; a flat list of matches with source + age is always a usable baseline they can refine from.
