---
name: recall-memory
description: "Read back the user's stored AI memories from their weft graph (path controlled by the shell variable `${WEFT_GRAPH}` — typically `~/Documents/fiat-codex`) — searches the hub page pages/AI Memory.md (and any graduated AI Memory/<slug> pages) for durable facts the agent recorded earlier: preferences, working-style feedback, project constraints, external references. Trigger when you need to know whether something about the user or a project was remembered before acting (\"what do I know about how they like X?\", \"any stored preferences for this project?\"), or when a session-start memory line looks relevant and you need its detail. Read-only — never writes (that is memory-update). Distinct from find-todo, which surfaces open TODOs from the human journal, not agent memory."
---

# weft — Recall Memory

> **Sibling skills.** `memory-update` writes this store (use it to record a new
> fact). `memory-gc` prunes and consolidates it. `find-todo` surfaces open
> `TODO`/`LATER` from the human journal — a different region and a different
> intent. This skill is read-only.

Agent-facing memory lives in one hub page,
`${WEFT_GRAPH}/pages/AI Memory.md`, with substantial entries graduated
to `pages/AI Memory/<slug>.md`. The schema is in `references/memory-schema.md`.
Your job is to find the memories relevant to the current task and report them —
you never write here.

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

## When to use

Every harness's session-start memory injection (the Claude hook adapter, the
Pi extension) delivers a **scope-sliced** baseline each session — the
`## Global` section, plus the one `## [[Project]]` section matching the current
working directory, plus the one `## Harness: [[Name]]` section matching the
harness you are running in.

**That baseline is deliberately small.** It carries only what the user would
regret not knowing *before they thought to ask* — landmines. The bulk of what is
known lives elsewhere and is **not** injected, which makes this skill the normal
retrieval path rather than a fallback. Invoke it for:

- **A project's working constraints** — how to work in this project, its tool
  shims, its conventions and gotchas. These live on the project's own page at
  `${WEFT_GRAPH}/pages/<Project>.md`, usually under
  `## Gotchas worth remembering`, and are never injected. Doctrine tells you to
  read that page before substantive work in a project; this is how.
- **Another project's memory** — you're asking about project B while working in
  project A's directory, so B's hub section was never injected.
- **Another harness's memory** — the user is asking what a different AI tool
  knows, or you are editing that tool's configuration and want the facts
  recorded against it. Its section was never injected here.
- A relevant bullet points to a graduated `[[AI Memory/<slug>]]` page and you
  need that page's detail. Hub pointers name their trigger, so the pointer tells
  you when to follow it.
- The baseline wasn't loaded this session (a tool without the hook/extension, the
  hook didn't fire, or the cwd matched no section) and you need the hub itself.
- The user explicitly asks you to check the live hub.

Do **not** invoke it — and don't offer to "pull the full detail" — just to
re-read bullets already in your context. If the relevant bullets carry no
pointer and no project page is in play, the baseline is already complete for that
topic; answer from it directly. The hook reloads fresh every session, so the
baseline is never stale mid-session.

## Process

### Step 1 — Read the hub

`cat "${WEFT_GRAPH}/pages/AI Memory.md"`. If it doesn't exist, there are no
memories yet — say so and stop.

### Step 2 — Filter by relevance

Scope is the `##` section a bullet lives under, so filter by section, not by a
property. Match on topic (bullet text + wiki-links) and on section:

```bash
HUB="${WEFT_GRAPH}/pages/AI Memory.md"

# pull one section (its header through the line before the next "## ").
# The (- )? tolerates the legacy Logseq bulleted-heading form ("- ## …")
# alongside the live bare form ("## …"), same as the injector's regex.
awk '/^(- )?## \[\[Fruit Tracker/{on=1;print;next} /^(- )?## /{on=0} on' "$HUB"
# Global matches only "Global" itself — bare, or followed by whitespace then
# the "—" descriptor — the same exact-match rule the injector applies. It
# does not match "Globalization", "Global-notes", or "Global stuff".
awk '/^(- )?## Global[[:space:]]*(—|$)/{on=1;print;next} /^(- )?## /{on=0} on' "$HUB"

# a harness section is pulled by the same recipe — the header is an ordinary
# "## " heading, so nothing new is needed here.
awk '/^(- )?## Harness: \[\[Claude/{on=1;print;next} /^(- )?## /{on=0} on' "$HUB"

# or just search the text
grep -in '<topic>' "$HUB"

# a PROJECT PAGE needs no recipe at all — it is a whole-file read, and the
# working constraints are usually under "## Gotchas worth remembering".
cat "${WEFT_GRAPH}/pages/<Project>.md"
```

A memory applies if it's under `## Global`, under the `## [[Project]]` section
for the project being worked on, or under the `## Harness: [[Name]]` section for
the harness in question. Ignore `{{query}}` blocks — they're human-browsing
sugar, not data.

### Step 3 — Follow promoted pages

If a relevant bullet points to `[[AI Memory/<slug>]]`, read
`pages/AI Memory/<slug>.md` (weft stores the namespace file as
`AI Memory___<slug>.md` — the `___` encoding adapted from Logseq) for the detail.

### Step 4 — Report

Summarize the relevant memories plainly, grouped by section (scope) if there are
several. Cite each so the user can find it. Don't dump the whole hub — report only
what bears on the task.

## What to never do

- Don't write, edit, or reformat the hub — read-only. Hand off to `memory-update`.
- Don't rely on `{{query}}` rendering — read the raw bullets.
- Don't report irrelevant memories just because they exist.
