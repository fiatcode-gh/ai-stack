---
name: memory-update
description: Write a durable AI memory into the user's weft graph (path controlled by the shell variable `${WEFT_GRAPH}` — typically `~/Documents/fiat-codex`) — a fact the agent should recall in future sessions and other AI tools (a preference, a working-style correction, a project constraint, an external reference). Writes to the single hub page pages/AI Memory.md as a one-line bullet under its scope section (`## Global` or `## [[Project]]`). Trigger explicitly when the user says "remember this", "add to memory", "note my preference", "don't forget that"; and proactively OFFER to write when the user states a standing preference, corrects how you work, or a durable project constraint emerges mid-session — show the diff and wait for approval, never write silently. Do not trigger for one-off facts, this-session-only context, or anything already on the hub (update in place instead). This is agent-facing memory, distinct from the human worklog that journal-update writes.
---

# weft — Memory Update

> **Sibling skills.** `recall-memory` reads this store back (use it when you need
> to find what's already remembered). `memory-gc` shrinks it — hand off when the
> ask is hub hygiene (pruning, demoting, merging) rather than one new fact.
> `journal-update` writes the human-facing worklog/knowledge base — a different
> region of the same graph. If the user is logging *what they did*, that's
> `journal-update`, not this.

The user keeps agent-facing memory in one weft page,
`${WEFT_GRAPH}/pages/AI Memory.md`. This is the cross-tool, cross-session
store: anything written here is meant to be recalled by any AI harness later.
Your job when this skill triggers is to capture one durable fact as a one-line
bullet under the right section, in the user's voice, after showing a diff.

The schema (section-based scope, the one-line bullet shape, the optional
`(via [[source]])` link, the plaintext-first rule, promotion) is in
`references/memory-schema.md`. Read it before your first write. The graph is in
git — never commit, never sync (`references/conventions.md`).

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

## Triggers

- **Explicit** — "remember this", "add to memory", "note my preference for X".
- **Proactive offer** — when something clears the substance bar mid-session
  (a standing preference, a correction to how you work, a durable project
  constraint), offer to write it. Always show the diff and wait for approval.
  Never write silently.

## Substance bar (from `references/memory-schema.md`)

A memory must be **durable**, **general**, and **new**. If a candidate fails any
of the three, don't write it. When proactive, state the candidate in one line and
ask before composing the bullet — don't interrupt flow with a full diff for
something that might not clear the bar.

## Process

### Step 1 — Read the current hub

`cat "${WEFT_GRAPH}/pages/AI Memory.md"` (if it doesn't exist yet, you're
creating it — open with a one-line page intro, then the first bullet). Read every
existing bullet so you can dedupe.

### Step 2 — Dedupe / update-in-place

If an existing bullet already covers the fact, **update it** rather than adding a
duplicate — tighten the wording, or move it to a broader section (e.g. from a
project section into `## Global`) if it now applies more widely. Adding a
near-duplicate is the main failure mode; prefer editing.

### Step 3 — Compose the bullet

Match the schema. **Pick the section = scope:** `## Global` for a fact that
applies everywhere, else the `## [[Project]]` section. Check
`ls "${WEFT_GRAPH}/pages/"` so the project name matches an existing page (don't
fork it); if the project has no section yet, you'll add a bare `## [[Project]]`
heading in Step 5. Getting the section right matters — injection is scope-sliced,
so a misfiled memory won't load where it's needed.

Write the bullet text in the user's register — terse, lowercase, engineer-direct
(`references/voice.md`). One line, no `::` properties. Optionally end with
`(via [[source]])` where it was learned — but omit it when the source is just the
section's own project (redundant); keep it on Global bullets. No AI-stock phrases
(blocklist in `references/conventions.md`). Dates aren't recorded — git history
carries them.

### Step 4 — Show diff and confirm

Show the user the exact bullet you're adding or the before/after of the bullet
you're updating. Ask: "Add this to memory?" Wait for the green light before the
write is final. If they push back on wording or scope, fix it.

### Step 5 — Write

Append the new bullet under its section (or edit in place). If the target
`## [[Project]]` section doesn't exist yet, add the bare `## [[Project]]` heading,
then the bullet under it. Never commit, never sync
(`references/conventions.md`).

## What to never do

- Don't write a memory that fails the durable/general/new bar.
- Don't write silently on a proactive trigger — always diff and confirm.
- Don't duplicate an existing memory — update in place.
- Don't use AI-stock phrases (`references/conventions.md`).
- Don't commit or sync the graph.
- Don't put recall-critical info inside a `{{query}}` block — the recall path is
  plaintext (`references/memory-schema.md`).
