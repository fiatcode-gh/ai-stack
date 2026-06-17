# Rebrand the `logseq` plugin → `weft`, drop the `#tag` hazard rule

**Date:** 2026-06-17
**Status:** approved (design)
**Repo:** `ai-stack` (`git.fiatcode.dev/fiatcode/ai-stack` → Forgejo)

## Why

The personal knowledge graph at `~/Documents/fiat-codex` is no longer a "Logseq
graph" — it's a **weft graph** (its own format: flat markdown under `pages/` +
`journals/`, date-named journals, `___` filename namespaces, `[[wiki-links]]`,
`TODO`-style task bullets, adapted from Logseq). The graph-management plugin is
still branded `logseq`; this realigns it with the tool/format family.

**Logseq desktop is fully retired** (confirmed) — the only consumers of the graph
are now weft, nvim, and these skills. That removes the sole justification for the
`#tag` backtick rule (Logseq desktop was the only thing that tag-parsed `#21`
into a junk page; weft treats `#` as plain text, nvim doesn't tag-parse).

## Decisions (settled)

- **Plugin name → `weft`** (skill namespace `logseq:*` → `weft:*`). The skills
  manage the weft graph; branding them weft ties the family together. Skill names
  themselves are unchanged (`journal-update`, `memory-update`, `recall-memory`,
  `find-todo`, `retrofit`).
- **Prose leans "weft graph"** explicitly (not the neutral "the graph"), with weft
  named up top in each skill.
- **Keep an honest Logseq lineage footnote** where the format genuinely derives
  (the `___` namespace encoding, the `YYYY_MM_DD` journal naming) — "adapted from
  Logseq", same compat-footnote principle as weft's own README. Not a blanket
  erasure.
- **Drop only the `#tag`/`#NN` rule.** Keep the sibling `[[link]]`-example rule —
  weft renders a bare `[[X]]` as a live link *and* indexes it as a backlink, so
  literal link-syntax examples still need backticks (rationale updated Logseq → weft).

## Scope — what changes

### Structure / manifests (namespace rename)

1. Rename dir `claude/marketplace/plugins/logseq/` → `claude/marketplace/plugins/weft/`.
   The skill + hook entries inside are *relative* symlinks (`../../../../../skills/…`,
   `../../../../../hooks/…`) whose depth is unchanged by the rename, so they stay valid.
2. `plugins/weft/.claude-plugin/plugin.json` — `name: "logseq"` → `"weft"`; rewrite
   the description ("weft graph at ~/Documents/fiat-codex: …").
3. `claude/marketplace/.claude-plugin/marketplace.json` — the `logseq` plugin entry:
   `name` → `weft`, description, and `source: "./plugins/logseq"` → `"./plugins/weft"`.

### Prose rebrand (careful per-file — NOT a blanket sed)

Canonical files only (others are symlinks):

4. `skills/journal-update/SKILL.md` (15 mentions), `skills/find-todo/SKILL.md` (8),
   `skills/retrofit/SKILL.md` (7), `skills/memory-update/SKILL.md` (7),
   `skills/recall-memory/SKILL.md` (4).
5. Shared canonical refs: `skills/journal-update/references/conventions.md` (8),
   `…/voice.md` (4), `…/page-archetypes.md` (4),
   `skills/memory-update/references/memory-schema.md` (4).

Rule: "Logseq graph" → "weft graph"; "Logseq journal register" → "weft journal
register"; preserve "adapted from Logseq" lineage notes; delete (don't rename) the
`#tag`-rule lines (see below). A blind `s/Logseq/weft/g` is wrong because some
"Logseq" lines are *deleted* and some are *kept as attribution*.

### Hook + top-level README

6. `hooks/load-ai-memory.sh` — "Logseq AI Memory hub" / "from Logseq hub" → weft
   wording ("AI memory hub"). Check `hooks/claude-session-start.sh` for branding too.
7. top-level `README.md` — plugin description + hub references rebranded.

### Drop the `#tag` rule

8. `skills/journal-update/references/conventions.md` — in the "Logseq syntax
   hazards" section: remove the `#NN`/`#token` backtick sub-rule and its
   `rg '(^|[^\`])#\w'` self-check command; rename the section ("weft syntax
   hazards" or just "Syntax hazards"); **keep** the `[[link]]`-example sub-rule with
   a weft rationale.
9. Remove the bare-hash self-check step + the "don't leave a bare `#NN`" never-do
   bullets in `skills/journal-update/SKILL.md`, `skills/memory-update/SKILL.md`,
   `skills/retrofit/SKILL.md`.

## What stays (do not touch)

- Graph path `~/Documents/fiat-codex` (the graph location is unchanged).
- The `[[link]]`-example backtick rule (rebranded rationale).
- All journal/format conventions, voice spec, archetypes — rebranded, not removed.
- One-line Logseq lineage attribution where the format derives.
- **Historical record:** `docs/superpowers/plans+specs/2026-06-08-logseq-ai-memory*`
  (and other dated docs) keep the old name — dated artifacts, same principle as
  weft's own rebrand.

## Ripple / follow-on (flagged, NOT in this change)

- **Re-register the plugin** in Claude Code (marketplace rescan / `/reload-plugins`)
  so `weft:*` resolves — a user action, next session. Until then this session's
  `logseq:*` names keep working (already loaded).
- **Graph content** still says "logseq skills" in `pages/weft.md` + `pages/AI Memory.md`
  — a separate graph-retrofit surface; optional, can run after via the `retrofit`
  skill (now `weft:retrofit`).

## Execution & verification

- Careful per-file edits (prose is voice-sensitive — the user's own skill register).
- Commit to `ai-stack` on branch `rebrand/weft-skills`, PR via the `forgejo` skill.
- Verify: re-grep for stray "Logseq" (expect only the kept lineage attributions +
  the untouched historical `docs/`); confirm the plugin/skill/hook symlinks still
  resolve after the dir rename; confirm `load-ai-memory.sh` still emits its header.
- This is prose + config, no code/logic — no tests, no TDD; right-sized to direct
  careful edits rather than the subagent+review dance.
