# Add a pi agent harness adapter to ai-stack

**Date:** 2026-06-28
**Status:** approved (design)
**Repo:** `ai-stack` (`git.fiatcode.dev/fiatcode/ai-stack` → Forgejo)
**Branch:** `feat/pi-adapter` (orthogonal to the merged `rebrand/weft-skills`)

## Why

`ai-stack` already serves Claude Code and OpenCode as a single-source-of-truth
repo via symlink adapters. **pi** (the @earendil-works/pi-coding-agent terminal
harness) is now also in use on this machine — without an adapter, the SKILL
families (weft, frontend-design, blog-post, forgejo) are invisible to pi and the
global doctrine (`agents/GLOBAL.md`) has to be re-asserted manually each session.

Pi implements the [Agent Skills standard](https://agentskills.io/specification)
and natively reads `~/.pi/agent/AGENTS.md`, so the skills and the doctrine
already map 1:1 onto pi's discovery rules. The gap is the **hook layer** —
pi has no shell-hook concept; hook-equivalents live as TypeScript extensions
(`~/.pi/agent/extensions/*.ts`) that subscribe to lifecycle events.

The only current hook is the AI-memory injection: Claude Code's SessionStart
runs `hooks/load-ai-memory.sh` and emits `additionalContext` from
`~/Documents/fiat-codex/pages/AI Memory.md`. pi needs an equivalent.

## Decisions (settled)

- **Adapter scope: minimal** — a new `pi/` directory parallel to `claude/marketplace/`,
  no rest of the repo moves. `skills/` and `agents/GLOBAL.md` remain canonical
  sources; `hooks/` and `claude/marketplace/` stay Claude-Code-only (they're not
  on the pi critical path).
- **Distribution shape: directory repo, not a pi package** — `pi install` is
  not used. The user adds two lines to `~/.pi/agent/settings.json` pointing at
  the `skills/` and `pi/extensions/` paths in the ai-stack repo on disk. A
  `pi/settings.example.json` ships in the repo so the diff is visible.
- **Memory hub delivery: re-read on every `before_agent_start`** — the extension
  appends the hub to `event.systemPrompt` each turn. Matches the spirit of
  Claude Code's `additionalContext` (memory visible to the model every turn).
  The hub is small (≤5KB), the file read is cheap (~1ms), and mid-session
  hub edits take effect on the next turn without `/reload`.
- **Skill prose: harness-agnostic** — drop the Claude-Code-specific tool names
  (`mcp__plugin_context7_context7__query-docs`, `WebFetch`) from the two SKILL.md
  files that mention them. Replace with "your harness's web/library-doc tooling"
  phrasing so the skills read the same on Claude Code, OpenCode, and pi. This
  is the prose-edit half of the adapter — small, careful, per-file (no blanket
  sed, same discipline as the `rebrand/weft-skills` change).

## Scope — what changes

### New `pi/` directory

```
ai-stack/
├── pi/                                  ← NEW
│   ├── README.md                        ← pi install + maintenance notes
│   ├── settings.example.json            ← what to merge into ~/.pi/agent/settings.json
│   └── extensions/
│       └── ai-memory.ts                 ← port of hooks/load-ai-memory.sh
```

Plus one symlink (not in the repo — set up by the user at install time):

```sh
ln -sf ~/Development/Projects/fiatcode/ai-stack/agents/GLOBAL.md ~/.pi/agent/AGENTS.md
```

### Extension behavior (`pi/extensions/ai-memory.ts`)

Subscribe to `before_agent_start`. On each turn:

1. If `~/Documents/fiat-codex/pages/AI Memory.md` doesn't exist → return (no-op).
2. If it exists but the trimmed contents are empty → return (no-op).
3. Otherwise, return `{ systemPrompt: event.systemPrompt + "\n\n## Stored AI memory (weft AI memory hub — recall-memory skill for depth)\n\n<contents>\n" }`.

Failure mode mirrors `hooks/load-ai-memory.sh` exactly: "a missing tool must
not break the session, only forgo the baseline". `recall-memory` still works
on demand regardless of whether the hub was injected (same as today).

Reference shape: parallel to `examples/extensions/claude-rules.ts` in pi's
docs (file-I/O only, returns `systemPrompt` from `before_agent_start`).

### Settings wiring (`pi/settings.example.json`)

```json
{
  "skills": [
    "~/Development/Projects/fiatcode/ai-stack/skills"
  ],
  "extensions": [
    "~/Development/Projects/fiatcode/ai-stack/pi/extensions/ai-memory.ts"
  ]
}
```

Single `skills:` array entry (not per-skill symlinks) — pi discovers all
`SKILL.md` subdirs recursively under the parent. One line of config vs
eight symlinks.

### SKILL.md prose edits (2 files, 3 hunks total)

Drop Claude-Code-specific tool names from the two files that mention them.
Replace with harness-agnostic phrasing. Per-file careful edits — no blanket
sed (the same discipline as `rebrand/weft-skills`).

**`skills/journal-update/SKILL.md`**, line 58 (Step 1 — Reconnaissance,
"external fact" paragraph):

```diff
- **When uncertain about an external fact** — a tool's current behavior, an
- upstream version, an API's syntax, a service's auth modes — don't speculate.
- Query Context7 (`mcp__plugin_context7_context7__query-docs`) for library/SDK
- docs, or use WebFetch for upstream README/release notes. Stale model knowledge
- on fast-moving tools is a real risk and the graph's value is accuracy — a
- wrong "gotcha" written into a page is harder to spot later than no gotcha at all.
+ **When uncertain about an external fact** — a tool's current behavior, an
+ upstream version, an API's syntax, a service's auth modes — don't speculate.
+ Use whatever web/library-doc tooling your harness ships for upstream docs and
+ release notes. Stale model knowledge on fast-moving tools is a real risk and
+ the graph's value is accuracy — a wrong "gotcha" written into a page is harder
+ to spot later than no gotcha at all.
```

**`skills/journal-update/SKILL.md`**, line 96 (Step 4 — Page archetypes,
"Distill before authoring"):

```diff
- ...lean on Context7 / WebFetch for accuracy.
+ ...lean on your harness's web/library-doc tooling for accuracy.
```

**`skills/retrofit/SKILL.md`**, line 62 (Step — "Distill before authoring"):

```diff
- ...lean on Context7 / WebFetch when the page is about an external tool...
+ ...lean on your harness's web/library-doc tooling when the page is about an external tool...
```

### README updates

Add a `## Pi` section to the top-level `README.md`, parallel to the existing
`## OpenCode` section. Content:

- The two-line install (settings.json snippet + AGENTS.md symlink)
- Note that `pi/extensions/ai-memory.ts` is the pi port of
  `hooks/load-ai-memory.sh`, and that `recall-memory` is the on-demand depth
  layer in both harnesses (no separate `weft-recall-memory` needed on pi)
- Note that this is a directory-repo adapter, not a `pi install`-able package
  (deliberate — see "Decisions")
- Cross-reference the existing skill list

## What stays (do not touch)

- `skills/` — canonical source for all three harnesses; this adapter doesn't
  touch the skill directories or their `references/` (the prose hunks above
  are the only edits, both harness-agnostic).
- `agents/GLOBAL.md` — pi reads it as `~/.pi/agent/AGENTS.md` directly; no
  rewrite needed.
- `hooks/` and `claude/marketplace/` — Claude-Code-only, off the pi path.
  The pi adapter does **not** import or symlink the Claude Code plugin
  shape; it's a separate, leaner surface.
- All symlinked reference files under `skills/<name>/references/` — they
  resolve fine on pi (recursive discovery follows symlinks).
- Skill frontmatter (`name`, `description`) — already conform to the Agent
  Skills standard pi implements. No edits.
- `NEXT-SESSION.md` — orthogonal to this branch; will be replaced by a new
  handoff doc once `feat/pi-adapter` ships.

## Ripple / follow-on (flagged, NOT in this change)

- **pi-side subagent dispatch for the weft skills** — `journal-update`,
  `memory-update`, `recall-memory`, `find-todo`, `retrofit` all read the
  whole graph and produce a diff. The pi `pi-subagents` package is
  installed and could dispatch these as subagents to keep the main
  session's context clean. Real win but a separate change — the SKILL.md
  bodies need to teach the subagent how to behave, which is a
  non-trivial rewrite. Defer.
- **`teammate`-style prompt templates** — ai-stack has no prompt templates
  today (those live in `claude/marketplace/plugins/` only as commands).
  pi has a `prompts/` convention. Could be a future adapter surface; not
  needed for the basic memory injection.
- **Re-registration** — Claude Code's marketplace/plugin shape is unchanged
  here, so the existing `weft@fiatcode` install keeps working without a
  Claude Code re-install. No `claude/` changes ship with this PR.

## Execution & verification

- New branch `feat/pi-adapter` (off `main`), commit via the `forgejo` skill
  (`tea pr create` / `tea pr merge ... -s squash`), per `GLOBAL.md`.
- Spec doc committed first (`docs:` commit), then the implementation
  commit(s). Conventional Commits per `GLOBAL.md`.
- Verify before PR:
  - `git grep -nE 'mcp__plugin_context7_context7__query-docs|WebFetch' skills/` returns nothing.
  - `node --check pi/extensions/ai-memory.ts` parses (or `tsc --noEmit` against a minimal type stub for `@earendil-works/pi-coding-agent`).
  - On a real pi session, confirm the startup header lists the eight skills
    (`/skill:journal-update`, etc. should autocomplete).
  - With `pages/AI Memory.md` present, confirm the system prompt gets the
    "Stored AI memory" section appended (inspect with `/system` or via
    `system-prompt-header` extension on a scratch session).
  - With `pages/AI Memory.md` absent, confirm the session starts normally
    with no error/notification.
  - `git grep -nE 'Logseq|logseq' skills/ pi/ claude/ hooks/ README.md` →
    only the kept "adapted from Logseq" attributions (none added by this
    branch).
- No tests / no TDD — prose + one TypeScript extension (pure file I/O,
  no business logic). Matches the precedent set by `rebrand/weft-skills`
  (also prose + config).
