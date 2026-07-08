---
name: recall-memory
description: "Read back the user's stored AI memories from their weft graph (path controlled by the shell variable `${WEFT_GRAPH}` — typically `~/Documents/fiat-codex`) — searches the hub page pages/AI Memory.md (and any graduated AI Memory/<slug> pages) for durable facts the agent recorded earlier: preferences, working-style feedback, project constraints, external references. Trigger when you need to know whether something about the user or a project was remembered before acting (\"what do I know about how they like X?\", \"any stored preferences for this project?\"), or when a session-start memory line looks relevant and you need its detail. Read-only — never writes (that is memory-update). Distinct from find-todo, which surfaces open TODOs from the human journal, not agent memory."
---

# weft — Recall Memory

> **Sibling skills.** `memory-update` writes this store (use it to record a new
> fact). `find-todo` surfaces open `TODO`/`LATER` from the human journal — a
> different region and a different intent. This skill is read-only.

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

The session-start hook (Claude Code) and the `instructions` config (OpenCode)
already inject the **full hub** into context each session — so you normally
have every hub bullet without this skill. Invoke it only when you need *more*
than that baseline gives you:

- A relevant bullet points to a graduated `[[AI Memory/<slug>]]` page and you
  need that page's detail.
- The baseline wasn't loaded this session (a tool without the hook/instructions,
  or the hook didn't fire) and you need the hub itself.
- The user explicitly asks you to check the live hub.

Do **not** invoke it — and don't offer to "pull the full detail" — just to
re-read bullets already in your context. If the bullets relevant to the topic
carry no `[[AI Memory/<slug>]]` pointer, the baseline is already complete for
that topic; answer from it directly. The hook reloads fresh every session, so
the baseline is never stale mid-session.

## Process

### Step 1 — Read the hub

`cat "${WEFT_GRAPH}/pages/AI Memory.md"`. If it doesn't exist, there are no
memories yet — say so and stop.

### Step 2 — Filter by relevance

Match on topic (bullet text + wiki-links) and on `scope::`:

```bash
# scope-filter examples (plaintext — no graph engine needed)
grep -A4 'scope:: global'             "${WEFT_GRAPH}/pages/AI Memory.md"
grep -A4 'scope:: \[\[Fruit Tracker'  "${WEFT_GRAPH}/pages/AI Memory.md"
grep -rin '<topic>'                   "${WEFT_GRAPH}/pages/AI Memory.md"
```

A memory applies if it's `global` or its `scope::` matches the project being
worked on. Ignore `{{query}}` blocks — they're human-browsing sugar, not data.

### Step 3 — Follow promoted pages

If a relevant bullet points to `[[AI Memory/<slug>]]`, read
`pages/AI Memory/<slug>.md` (weft stores the namespace file as
`AI Memory___<slug>.md` — the `___` encoding adapted from Logseq) for the detail.

### Step 4 — Report

Summarize the relevant memories plainly, grouped by `type::` if there are several.
Cite each so the user can find it. Don't dump the whole hub — report only what
bears on the task.

## What to never do

- Don't write, edit, or reformat the hub — read-only. Hand off to `memory-update`.
- Don't rely on `{{query}}` rendering — read the raw properties.
- Don't report irrelevant memories just because they exist.
