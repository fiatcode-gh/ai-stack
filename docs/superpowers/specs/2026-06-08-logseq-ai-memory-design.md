# Logseq as cross-tool AI session memory — design

**Date:** 2026-06-08
**Status:** approved (brainstorming) → ready for implementation plan

## Goal

A harness-neutral store for *agent* memories — preferences, working-style
feedback, project constraints, decisions — that any AI coding tool can read and
write. Solves cross-session **and** cross-tool recall, which Claude Code's
native per-project memory (`~/.claude/projects/.../memory/`, Claude-Code-only)
cannot.

**Driver:** the user may work in harnesses other than Claude Code (OpenCode,
others). Logseq is the one store every tool already reaches via the existing
harness-neutral skill pattern. That rules out native memory as the primary
store and makes external services (supermemory/mem0) a heavier bet (running
infra) than is warranted.

## Scope boundary

This is **agent-facing memory** (what the agent should recall to serve the user
better), distinct from the existing **human-facing knowledge base** that
`journal-update` writes (worklog bullets → distilled Tool/Service/Pattern
pages). The two regions stay separate.

## Store — single hub page (Approach A)

One page: `~/Documents/fiat-codex/pages/AI Memory.md`. Each memory is a
top-level bullet carrying Logseq block properties:

```
- prefers fvm-prefixed flutter/dart commands when .fvmrc present
  type:: feedback
  scope:: global
  source:: [[Fruit Tracker]]
  created:: [[2026-06-08]]
```

- `type::` ∈ `preference | feedback | project | reference` — mirrors native
  memory's taxonomy.
- `scope::` = `global` or a `[[Project]]` wiki-link, so recall can filter by
  what the user is working on.
- `source::` = where the memory was learned — a `[[Project]]` wiki-link, a
  session, or `migration` for facts imported from native memory. Provenance for
  later auditing; distinct from `scope::` (a global preference can have a
  project source).
- The bullet text **is** the memory — one line, in the user's terse register.
- Substantial memories nest detail sub-bullets.
- A memory graduates to its own `[[AI Memory/<slug>]]` namespaced page **only
  when earned** (same earned-promotion rule the journal already follows). The
  hub bullet then becomes a one-line pointer to that page.
- Wiki-links into the rest of the graph (`[[Flutter]]`, `[[Fruit Tracker]]`)
  are encouraged — this interlinking is the payoff over native memory's flat
  files.

### Plaintext-first, Logseq-engine-optional

The agent's recall path is **pure file I/O**: it reads the raw `.md` and matches
plaintext properties + bullet text. Block properties (`type::`, `scope::`) are
literal text in the file, visible to any tool, `grep`, or `cat` — no Logseq
required.

`{{query …}}` blocks render **only** inside Logseq's software. They are optional
human-browsing sugar and **must never** be part of the agent's recall path. The
hub page may include one or two as a browsing affordance, or none.

## Write path — new skill `memory-update`

Sibling to `journal-update`. Harness-neutral `SKILL.md`.

**Two triggers:**
- **Explicit** — "remember that…", "add to memory", "note my preference for X".
- **Proactive offers** — when the agent learns something durable mid-session, it
  *offers* to write a memory. Approved via the diff; never lands silently.

**High bar for proactive capture** (reuses the lesson-test discipline in
`references/voice.md`): a memory must be

1. **Durable** — true beyond this session.
2. **General** — applies to future work, not a one-off. ("use port 8081 here"
   is not a memory; "I default services to the 8080–8090 range" is.)
3. **New** — dedupe against existing memories; **update in place**, do not add a
   duplicate.

**Flow:** locate the memory region → match an existing bullet to update, or
compose a new one in the user's voice → show a focused diff → wait for the green
light. Never commits, never syncs (shared convention in
`references/conventions.md`).

## Recall path — two halves, both pure file I/O

1. **Always-loaded baseline.** A per-harness session-start hook `cat`s
   `pages/AI Memory.md` into context. Cheap (one small file). Claude Code: a
   `SessionStart` hook. OpenCode: its equivalent. This is the only per-harness
   wiring in the design.
2. **On-demand depth.** A new read-only skill `recall-memory` (sibling to
   `find-todo`) greps the memory region by topic/scope when a baseline line
   looks relevant or the agent needs more — reading nested sub-bullets and any
   graduated `[[AI Memory/<slug>]]` pages.

## Distribution

Both new skills are harness-neutral `SKILL.md` files in `skills/`, symlinked
into the `logseq` Claude Code plugin and `~/.config/opencode/skills/` —
identical to the existing three. Shared `references/` (conventions, voice) are
reused. Update `README.md` to list the two new skills and their OpenCode
symlink lines.

## One-time migration of existing native memory

At the end of the session that ships this, import existing Claude Code native
memory into the new hub. Current inventory (2026-06-08): **10 projects** with a
`memory/` dir, **26 per-fact files** plus their `MEMORY.md` indexes, under
`~/.claude/projects/<slug>/memory/`.

Process:
1. Read each project's `memory/*.md` (per-fact files carry `type:` frontmatter;
   `MEMORY.md` is just the index — migrate the facts, not the index).
2. Map each fact to a hub bullet: keep its `type::`; set `scope::` to the
   matching `[[Project]]` page (`server-stack` → `[[Server Stack]]`,
   `FruitTracker*` → `[[Fruit Tracker]]`, `klik-app` → `[[Klik App]]`,
   `peekseq` → `[[peekseq]]`, …) or `global` for tool-agnostic preferences;
   set `source:: migration`; `created::` = today.
3. Dedupe across projects — the same preference learned in three repos collapses
   to one `global` bullet.
4. Show the full proposed hub diff, confirm, then write. Leave the native
   `memory/` dirs in place (don't delete) so nothing is lost if recall needs
   tuning.
5. **After** migration confirms, disable Claude Code native memory globally so
   the two stores can't diverge — set `"autoMemoryEnabled": false` in
   `~/.claude/settings.json` (stops Claude reading/writing the `memory/` dir;
   leaves user-authored `CLAUDE.md` loading untouched). Claude-Code-only; other
   harnesses are unaffected. Verified mechanism as of Claude Code v2.1.59+;
   env-var equivalent is `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`.

## Out of scope (YAGNI)

- No MCP server, no semantic search, no external service (supermemory/mem0).
- No reliance on Logseq `{{query}}` rendering for recall.
- No deletion of native memory dirs after migration (leave as fallback).

## Decisions

- **`recall-memory` stays a separate skill** from `find-todo` — different intent
  (agent-memory vs. open TODOs), different target region. Not merged.

## Open sub-points to resolve during planning

- **Exact hook wiring per harness** — Claude Code `SessionStart` hook command
  and config location; OpenCode equivalent. Confirm the hook reads the file
  cheaply and degrades gracefully when the file/graph is absent.
- **Dedup/update heuristic for `memory-update`** — how to match an incoming
  fact to an existing bullet for update-in-place vs. new-bullet.
