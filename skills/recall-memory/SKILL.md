---
name: recall-memory
description: Read back the user's stored AI memories from their Logseq graph at ~/Documents/fiat-codex — searches the hub page pages/AI Memory.md (and any graduated AI Memory/<slug> pages) for durable facts the agent recorded earlier: preferences, working-style feedback, project constraints, external references. Trigger when you need to know whether something about the user or a project was remembered before acting ("what do I know about how they like X?", "any stored preferences for this project?"), or when a session-start memory line looks relevant and you need its detail. Read-only — never writes (that is memory-update). Distinct from find-todo, which surfaces open TODOs from the human journal, not agent memory.
---

# Logseq — Recall Memory

> **Sibling skills.** `memory-update` writes this store (use it to record a new
> fact). `find-todo` surfaces open `TODO`/`LATER` from the human journal — a
> different region and a different intent. This skill is read-only.

Agent-facing memory lives in one hub page,
`~/Documents/fiat-codex/pages/AI Memory.md`, with substantial entries graduated
to `pages/AI Memory/<slug>.md`. The schema is in `references/memory-schema.md`.
Your job is to find the memories relevant to the current task and report them —
you never write here.

## When to use

- Before acting on something the user may have a stored preference about.
- When a session-start memory line is terse and you need its nested detail.
- When the user asks what's remembered about a topic, project, or preference.

## Process

### Step 1 — Read the hub

`cat ~/Documents/fiat-codex/pages/AI Memory.md`. If it doesn't exist, there are no
memories yet — say so and stop.

### Step 2 — Filter by relevance

Match on topic (bullet text + wiki-links) and on `scope::`:

```bash
# scope-filter examples (plaintext — no Logseq engine needed)
grep -A4 'scope:: global'            ~/Documents/fiat-codex/pages/AI\ Memory.md
grep -A4 'scope:: \[\[Fruit Tracker' ~/Documents/fiat-codex/pages/AI\ Memory.md
grep -rin '<topic>'                  ~/Documents/fiat-codex/pages/AI\ Memory.md
```

A memory applies if it's `global` or its `scope::` matches the project being
worked on. Ignore `{{query}}` blocks — they're human-browsing sugar, not data.

### Step 3 — Follow promoted pages

If a relevant bullet points to `[[AI Memory/<slug>]]`, read
`pages/AI Memory/<slug>.md` (Logseq stores the namespace file as
`AI Memory___<slug>.md`) for the detail.

### Step 4 — Report

Summarize the relevant memories plainly, grouped by `type::` if there are several.
Cite each so the user can find it. Don't dump the whole hub — report only what
bears on the task.

## What to never do

- Don't write, edit, or reformat the hub — read-only. Hand off to `memory-update`.
- Don't rely on `{{query}}` rendering — read the raw properties.
- Don't report irrelevant memories just because they exist.
