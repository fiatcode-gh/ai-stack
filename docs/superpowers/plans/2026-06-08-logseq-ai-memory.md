# Logseq AI Memory Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a harness-neutral AI-memory store to the Logseq graph — a `memory-update` write skill, a `recall-memory` read skill, a session-start recall hook, then migrate existing Claude Code native memory and disable it.

**Architecture:** A single hub page `~/Documents/fiat-codex/pages/AI Memory.md` holds one bullet per memory with plaintext block properties (`type:: / scope:: / source:: / created::`). Writes go through a new `memory-update` skill (explicit + proactive-offer); recall is a per-harness session-start hook that `cat`s the hub file plus an on-demand `recall-memory` skill that greps deeper. Both skills are harness-neutral SKILL.md files in `skills/`, symlinked into the Claude Code `logseq` plugin and OpenCode — identical to the existing three skills. The agent's recall path is pure file I/O; Logseq `{{query}}` blocks are never on it.

**Tech Stack:** Markdown SKILL.md files, symlinks, a POSIX shell hook script, Claude Code plugin `hooks/hooks.json` + `~/.claude/settings.json`, OpenCode config. No code, no build step.

**Spec:** `docs/superpowers/specs/2026-06-08-logseq-ai-memory-design.md`

**Note on "tests":** Skills are prose, not unit-testable code. The verification analogue here is structural (symlinks resolve, frontmatter parses, plugin reloads) and behavioral (invoke the skill, observe it does the right thing). Each task's verify steps reflect that.

---

## File Structure

**Canonical (real files), created in this repo:**
- `skills/memory-update/SKILL.md` — write skill
- `skills/memory-update/references/memory-schema.md` — canonical hub schema doc (shared)
- `skills/recall-memory/SKILL.md` — read skill
- `hooks/load-ai-memory.sh` — POSIX script that emits the hub page for session-start injection

**Symlinks (mirror the existing pattern):**
- `skills/memory-update/references/conventions.md` → `../../journal-update/references/conventions.md`
- `skills/memory-update/references/voice.md` → `../../journal-update/references/voice.md`
- `skills/recall-memory/references/memory-schema.md` → `../../memory-update/references/memory-schema.md`
- `skills/recall-memory/references/conventions.md` → `../../journal-update/references/conventions.md`
- `claude/marketplace/plugins/logseq/skills/memory-update` → `../../../../../skills/memory-update`
- `claude/marketplace/plugins/logseq/skills/recall-memory` → `../../../../../skills/recall-memory`
- `~/.config/opencode/skills/logseq-memory-update` → `…/skills/memory-update`
- `~/.config/opencode/skills/logseq-recall-memory` → `…/skills/recall-memory`

**Modified:**
- `claude/marketplace/plugins/logseq/hooks/hooks.json` — new file, SessionStart hook
- `README.md` — document the two skills, the hook, and OpenCode symlinks
- `~/.claude/settings.json` — `autoMemoryEnabled: false` (final task)

**Written outside the repo (in the graph, during migration):**
- `~/Documents/fiat-codex/pages/AI Memory.md` — the hub page (created by the migration task)

---

## Task 1: Memory schema reference

The canonical doc both skills point at, so the hub structure is defined once.

**Files:**
- Create: `skills/memory-update/references/memory-schema.md`

- [ ] **Step 1: Write the reference doc**

Create `skills/memory-update/references/memory-schema.md` with exactly this content:

````markdown
# AI Memory — hub schema

Shared by `memory-update` (writes) and `recall-memory` (reads). The store is a
single Logseq page, `~/Documents/fiat-codex/pages/AI Memory.md`. This is
**agent-facing memory** — what an AI tool should recall to serve the user
better — kept separate from the human-facing journal/knowledge pages that
`journal-update` writes.

## Bullet shape

Each memory is one top-level bullet with plaintext block properties:

```
- prefers fvm-prefixed flutter/dart commands when .fvmrc present
  type:: feedback
  scope:: global
  source:: [[Fruit Tracker]]
  created:: [[2026-06-08]]
```

- The bullet text **is** the memory — one line, the user's terse register
  (see `references/voice.md`).
- `type::` — one of:
  - `preference` — who the user is / how they like things (tools, defaults).
  - `feedback` — how the agent should work (corrections, confirmed approaches).
  - `project` — ongoing work, goals, constraints not derivable from the repo.
  - `reference` — pointer to an external resource (URL, dashboard, ticket).
- `scope::` — `global`, or a `[[Project]]` wiki-link. Controls recall filtering:
  a `global` memory applies everywhere; a project-scoped one is only loaded when
  working on that project.
- `source::` — provenance: a `[[Project]]` wiki-link, a session note, or
  `migration` for facts imported from Claude Code native memory. Distinct from
  `scope::` — a `global` preference can still record where it was learned.
- `created::` — `[[yyyy_MM_dd]]` date page, pinned to WIB (see conventions).

## Plaintext-first — the recall path never needs Logseq

Block properties are literal text in the `.md` file. Any tool, `grep`, or `cat`
reads them directly — no Logseq engine required. `{{query …}}` blocks render
**only** inside Logseq and must **never** be part of the agent's recall path.
The hub may carry one or two as a human-browsing affordance; the agent ignores
them.

## Promotion — earn your page

A memory stays a bullet on the hub. It graduates to its own
`[[AI Memory/<slug>]]` namespaced page only when it grows past one line with
durable sub-detail worth its own node — same earned-promotion rule the journal
follows. On promotion, the hub bullet becomes a one-line pointer:
`- see [[AI Memory/<slug>]]` keeping its properties.

## Substance bar — what is a memory

A memory must be **durable** (true beyond this session), **general** (applies to
future work, not a one-off), and **new** (not already on the hub — update in
place instead of duplicating). "use port 8081 here" is not a memory;
"defaults services to the 8080–8090 range" is.
````

- [ ] **Step 2: Verify it parses as readable markdown**

Run: `head -5 skills/memory-update/references/memory-schema.md && wc -l skills/memory-update/references/memory-schema.md`
Expected: prints the `# AI Memory — hub schema` heading and a non-zero line count (~55).

- [ ] **Step 3: Commit**

```bash
git add skills/memory-update/references/memory-schema.md
git commit -m "feat: add AI Memory hub schema reference"
```

---

## Task 2: `memory-update` write skill

**Files:**
- Create: `skills/memory-update/SKILL.md`
- Create (symlinks): `skills/memory-update/references/conventions.md`, `skills/memory-update/references/voice.md`

- [ ] **Step 1: Create the reference symlinks**

```bash
ln -s ../../journal-update/references/conventions.md skills/memory-update/references/conventions.md
ln -s ../../journal-update/references/voice.md       skills/memory-update/references/voice.md
```

- [ ] **Step 2: Verify the symlinks resolve**

Run: `cat skills/memory-update/references/conventions.md | head -1 && cat skills/memory-update/references/voice.md | head -1`
Expected: prints the first line of each target file (no "No such file" error).

- [ ] **Step 3: Write the SKILL.md**

Create `skills/memory-update/SKILL.md` with exactly this content:

````markdown
---
name: memory-update
description: Write a durable AI memory into the user's Logseq graph at ~/Documents/fiat-codex — a fact the agent should recall in future sessions and other AI tools (a preference, a working-style correction, a project constraint, an external reference). Writes to the single hub page pages/AI Memory.md as a property-tagged bullet. Trigger explicitly when the user says "remember this", "add to memory", "note my preference", "don't forget that"; and proactively OFFER to write when the user states a standing preference, corrects how you work, or a durable project constraint emerges mid-session — show the diff and wait for approval, never write silently. Do not trigger for one-off facts, this-session-only context, or anything already on the hub (update in place instead). This is agent-facing memory, distinct from the human worklog that journal-update writes.
---

# Logseq — Memory Update

> **Sibling skills.** `recall-memory` reads this store back (use it when you need
> to find what's already remembered). `journal-update` writes the human-facing
> worklog/knowledge base — a different region of the same graph. If the user is
> logging *what they did*, that's `journal-update`, not this.

The user keeps agent-facing memory in one Logseq page,
`~/Documents/fiat-codex/pages/AI Memory.md`. This is the cross-tool, cross-session
store: anything written here is meant to be recalled by any AI harness later.
Your job when this skill triggers is to capture one durable fact as a
property-tagged bullet, in the user's voice, after showing a diff.

The schema (bullet shape, the four `type::` values, `scope::`/`source::`/`created::`,
the plaintext-first rule, promotion) is in `references/memory-schema.md`. Read it
before your first write. The graph is in git — never commit, never sync
(`references/conventions.md`).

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

`cat ~/Documents/fiat-codex/pages/AI Memory.md` (if it doesn't exist yet, you're
creating it — open with a one-line page intro, then the first bullet). Read every
existing bullet so you can dedupe.

### Step 2 — Dedupe / update-in-place

If an existing bullet already covers the fact, **update it** rather than adding a
duplicate — tighten the wording, widen `scope::` if it now applies more broadly,
refresh `created::` only if the fact materially changed. Adding a near-duplicate
is the main failure mode; prefer editing.

### Step 3 — Compose the bullet

Match the schema. Pick `type::` from the four values. Set `scope::` to `global` or
the relevant `[[Project]]` page (check `ls ~/Documents/fiat-codex/pages/` so the
project name matches an existing page — don't fork it). Set `source::` to where it
was learned. Set `created::` to today, pinned to WIB:

```bash
TZ='Asia/Jakarta' date '+%Y_%m_%d'   # for created:: [[yyyy_MM_dd]]
```

Write the bullet text in the user's register — terse, lowercase, engineer-direct
(`references/voice.md`). One line. No AI-stock phrases (blocklist in
`references/conventions.md`).

### Step 4 — Show diff and confirm

Show the user the exact bullet you're adding or the before/after of the bullet
you're updating. Ask: "Add this to memory?" Wait for the green light before the
write is final. If they push back on wording or scope, fix it.

### Step 5 — Write

Append the new bullet (or edit in place). Never commit, never sync
(`references/conventions.md`).

## What to never do

- Don't write a memory that fails the durable/general/new bar.
- Don't write silently on a proactive trigger — always diff and confirm.
- Don't duplicate an existing memory — update in place.
- Don't use AI-stock phrases (`references/conventions.md`).
- Don't commit or sync the graph.
- Don't put recall-critical info inside a `{{query}}` block — the recall path is
  plaintext (`references/memory-schema.md`).
````

- [ ] **Step 4: Verify frontmatter is valid and name matches the directory**

Run: `head -3 skills/memory-update/SKILL.md`
Expected: line 1 is `---`, line 2 starts `name: memory-update`, line 3 starts `description:`.

- [ ] **Step 5: Commit**

```bash
git add skills/memory-update/SKILL.md skills/memory-update/references/conventions.md skills/memory-update/references/voice.md
git commit -m "feat: add memory-update skill"
```

---

## Task 3: `recall-memory` read skill

**Files:**
- Create: `skills/recall-memory/SKILL.md`
- Create (symlinks): `skills/recall-memory/references/memory-schema.md`, `skills/recall-memory/references/conventions.md`

- [ ] **Step 1: Create the reference symlinks**

```bash
mkdir -p skills/recall-memory/references
ln -s ../../memory-update/references/memory-schema.md skills/recall-memory/references/memory-schema.md
ln -s ../../journal-update/references/conventions.md  skills/recall-memory/references/conventions.md
```

- [ ] **Step 2: Verify the symlinks resolve**

Run: `cat skills/recall-memory/references/memory-schema.md | head -1 && cat skills/recall-memory/references/conventions.md | head -1`
Expected: prints `# AI Memory — hub schema` and the conventions first line.

- [ ] **Step 3: Write the SKILL.md**

Create `skills/recall-memory/SKILL.md` with exactly this content:

````markdown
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
````

- [ ] **Step 4: Verify frontmatter**

Run: `head -3 skills/recall-memory/SKILL.md`
Expected: line 1 `---`, line 2 `name: recall-memory`, line 3 `description:`.

- [ ] **Step 5: Commit**

```bash
git add skills/recall-memory/SKILL.md skills/recall-memory/references/memory-schema.md skills/recall-memory/references/conventions.md
git commit -m "feat: add recall-memory skill"
```

---

## Task 4: Session-start recall hook (script)

A POSIX script that prints the hub page for injection. Shared by both harnesses.

**Files:**
- Create: `hooks/load-ai-memory.sh`

- [ ] **Step 1: Write the script**

Create `hooks/load-ai-memory.sh` with exactly this content:

```sh
#!/usr/bin/env sh
# Emits the Logseq AI Memory hub for session-start context injection.
# Pure file read — no Logseq engine, no network. Degrades silently if absent.
HUB="$HOME/Documents/fiat-codex/pages/AI Memory.md"
[ -f "$HUB" ] || exit 0
printf '# Stored AI memory (from Logseq hub — recall-memory skill for depth)\n\n'
cat "$HUB"
```

- [ ] **Step 2: Make it executable**

```bash
chmod +x hooks/load-ai-memory.sh
```

- [ ] **Step 3: Verify it runs and degrades gracefully**

Run: `./hooks/load-ai-memory.sh; echo "exit=$?"`
Expected: if the hub page doesn't exist yet, prints nothing and `exit=0`. If it exists, prints the header line + hub contents, `exit=0`.

- [ ] **Step 4: Commit**

```bash
git add hooks/load-ai-memory.sh
git commit -m "feat: add session-start AI memory loader script"
```

---

## Task 5: Claude Code plugin wiring (skills + hook)

**Files:**
- Create (symlinks): `claude/marketplace/plugins/logseq/skills/memory-update`, `claude/marketplace/plugins/logseq/skills/recall-memory`
- Create: `claude/marketplace/plugins/logseq/hooks/hooks.json`

- [ ] **Step 1: Symlink the two skills into the plugin**

```bash
ln -s ../../../../../skills/memory-update claude/marketplace/plugins/logseq/skills/memory-update
ln -s ../../../../../skills/recall-memory claude/marketplace/plugins/logseq/skills/recall-memory
```

- [ ] **Step 2: Verify the plugin skill symlinks resolve to a SKILL.md**

Run: `cat claude/marketplace/plugins/logseq/skills/memory-update/SKILL.md | head -2 && cat claude/marketplace/plugins/logseq/skills/recall-memory/SKILL.md | head -2`
Expected: prints `---` and the `name:` line for each.

- [ ] **Step 3: Confirm the exact SessionStart hook format**

Before writing `hooks.json`, confirm the current Claude Code plugin hook schema and how a SessionStart hook injects stdout as context (the `additionalContext` mechanism and whether plugin hooks use `${CLAUDE_PLUGIN_ROOT}`). Dispatch the `claude-code-guide` agent:

> "For the current Claude Code version: (1) the exact JSON schema for a plugin `hooks/hooks.json` SessionStart hook; (2) whether a SessionStart command hook's stdout is injected into context automatically or must be wrapped in `{\"hookSpecificOutput\":{\"hookEventName\":\"SessionStart\",\"additionalContext\":\"…\"}}`; (3) the path variable for plugin-relative scripts (e.g. `${CLAUDE_PLUGIN_ROOT}`). Give the exact hooks.json content."

Use the agent's answer to fill Step 4 if it differs from the template below.

- [ ] **Step 4: Write `hooks.json`**

Create `claude/marketplace/plugins/logseq/hooks/hooks.json`. Template (adjust to the agent's answer from Step 3 if needed):

```json
{
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "${CLAUDE_PLUGIN_ROOT}/../../../../hooks/load-ai-memory.sh"
          }
        ]
      }
    ]
  }
}
```

Note: `${CLAUDE_PLUGIN_ROOT}` resolves to the plugin dir; the script lives at repo-root `hooks/`. Verify the relative depth with `readlink -f` in Step 5 and correct the `../` count if the resolved path is wrong. If stdout is not auto-injected (Step 3 answer), wrap the script's output accordingly or change the script to emit the `additionalContext` JSON.

- [ ] **Step 5: Verify the hook path resolves to the script**

Run: `ls -L claude/marketplace/plugins/logseq/hooks/hooks.json && PLUGIN=claude/marketplace/plugins/logseq; node -e "process.exit(0)" 2>/dev/null; readlink -f "$PLUGIN/../../../../hooks/load-ai-memory.sh" 2>/dev/null || echo "CHECK PATH DEPTH"`
Expected: `hooks.json` exists; the resolved script path ends in `/ai-stack/hooks/load-ai-memory.sh`. If it prints `CHECK PATH DEPTH` or a wrong path, fix the `../` count in `hooks.json`.

- [ ] **Step 6: Reload and behaviorally verify**

Run `/reload-plugins` in a Claude Code session, then start a fresh session and confirm: (a) `/plugin` lists `logseq:memory-update` and `logseq:recall-memory`; (b) if the hub page exists, its contents appear in session context at start. If the hub doesn't exist yet, this is re-verified after Task 8 (migration).

- [ ] **Step 7: Commit**

```bash
git add claude/marketplace/plugins/logseq/skills/memory-update claude/marketplace/plugins/logseq/skills/recall-memory claude/marketplace/plugins/logseq/hooks/hooks.json
git commit -m "feat: wire memory skills and session-start hook into logseq plugin"
```

---

## Task 6: OpenCode wiring

**Files:**
- Create (symlinks, outside repo): `~/.config/opencode/skills/logseq-memory-update`, `~/.config/opencode/skills/logseq-recall-memory`

- [ ] **Step 1: Symlink the two skills into OpenCode's skill dir**

```bash
ln -s ~/Development/Projects/fiatcode/ai-stack/skills/memory-update ~/.config/opencode/skills/logseq-memory-update
ln -s ~/Development/Projects/fiatcode/ai-stack/skills/recall-memory ~/.config/opencode/skills/logseq-recall-memory
```

- [ ] **Step 2: Verify the symlinks resolve**

Run: `cat ~/.config/opencode/skills/logseq-memory-update/SKILL.md | head -2 && cat ~/.config/opencode/skills/logseq-recall-memory/SKILL.md | head -2`
Expected: `---` and the `name:` line for each.

- [ ] **Step 3: Determine OpenCode's session-start mechanism**

OpenCode has no plugin `hooks.json`. Determine the current OpenCode mechanism for injecting context at session start (a plugin/event hook, an `instructions`/`AGENTS.md` include, or a config command). Check OpenCode docs (the repo's README documents OpenCode at v1.15.5 — verify against current). If OpenCode supports a session-start command hook, point it at `hooks/load-ai-memory.sh` (the same script). If it does not, the fallback is: `recall-memory` is invoked on demand in OpenCode (no auto-baseline there), and document that limitation in the README. Record the chosen approach for Step 4 of Task 7 (README).

- [ ] **Step 4: Wire it (if supported) or note the fallback**

If a mechanism exists, configure it to run `hooks/load-ai-memory.sh` and verify a fresh OpenCode session shows the hub contents. If not, no file change here — the limitation is documented in the README task.

- [ ] **Step 5: Commit (only if a config file in this repo changed)**

The OpenCode symlinks live outside the repo, so there may be nothing to commit here. If Step 4 added a repo-tracked config, commit it:

```bash
git add -A && git commit -m "feat: wire memory skills into OpenCode"
```

---

## Task 7: README documentation

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Add the two skills to the layout tree**

In `README.md`, under the `skills/` tree (currently listing `journal-update`, `find-todo`, `retrofit`, `frontend-design`, `blog-post`), add `memory-update/` and `recall-memory/`. Add a `hooks/` entry to the top-level tree for `load-ai-memory.sh`.

- [ ] **Step 2: Extend the `logseq` plugin section**

Under "Claude Code — `logseq` plugin", the list currently names three skills. Add:

```markdown
- `logseq:memory-update` — write a durable AI memory to the hub page (explicit + proactive-offer)
- `logseq:recall-memory` — read stored AI memories back (read-only)
```

And add a short paragraph after the install block:

```markdown
The plugin ships a `SessionStart` hook (`hooks/load-ai-memory.sh`) that injects the AI Memory hub page (`~/Documents/fiat-codex/pages/AI Memory.md`) into each session — the cheap always-loaded baseline. `recall-memory` is the on-demand depth layer. Agent recall is pure file I/O; Logseq `{{query}}` blocks are not on the recall path.
```

- [ ] **Step 3: Add the OpenCode symlink lines**

In the OpenCode section's symlink block and skill list, add:

```sh
ln -s ~/Development/Projects/fiatcode/ai-stack/skills/memory-update  ~/.config/opencode/skills/logseq-memory-update
ln -s ~/Development/Projects/fiatcode/ai-stack/skills/recall-memory  ~/.config/opencode/skills/logseq-recall-memory
```

Document the OpenCode session-start outcome from Task 6 Step 3 (auto-baseline wired, or on-demand-only fallback).

- [ ] **Step 4: Verify and commit**

Run: `grep -c 'memory-update\|recall-memory' README.md`
Expected: count ≥ 4 (tree + plugin list + opencode list + symlink).

```bash
git add README.md
git commit -m "docs: document AI memory skills and session-start hook"
```

---

## Task 8: Migrate native memory into the hub (end of session)

Reads existing Claude Code native memory and writes the hub page. Run this with the user present — it ends in a confirm-before-write.

**Files:**
- Create (in graph, outside repo): `~/Documents/fiat-codex/pages/AI Memory.md`
- Read-only: `~/.claude/projects/*/memory/*.md`

- [ ] **Step 1: Inventory and read every native memory fact**

Run: `find ~/.claude/projects -path '*/memory/*.md' ! -name 'MEMORY.md' -print -exec echo '---' \; -exec cat {} \;`
Expected: prints each per-fact file (≈26) with its frontmatter (`type:`, etc.) and body. `MEMORY.md` index files are skipped — migrate the facts, not the index.

- [ ] **Step 2: Map each fact to a hub bullet**

For each fact, build a bullet per `references/memory-schema.md`:
- Keep its `type:` → `type::`.
- `scope::` → the matching `[[Project]]` page from the project-dir slug, using this map (verify each name against `ls ~/Documents/fiat-codex/pages/`), or `global` for tool-agnostic preferences:
  - `…-fiatcode-server-stack` → `[[Server Stack]]`
  - `…-FruitTracker`, `…-FruitTracker-fruit-tracker-flutter`, `…-FruitTracker-rest-api` → `[[Fruit Tracker]]`
  - `…-fiatcode-klik-app` → `[[Klik App]]`
  - `…-fiatcode-peekseq` → `[[peekseq]]`
  - `…-fiatcode-logseq-tui` → `[[Logseq]]` (or a new page if the TUI warrants one — ask)
  - `…--claude`, `…-Downloads`, `…--temp-ZapBeam` → judge per fact: likely `global` or drop if junk; ask if unclear.
- `source:: migration`
- `created::` → today: `TZ='Asia/Jakarta' date '+%Y_%m_%d'`

- [ ] **Step 3: Dedupe across projects**

Collapse the same fact learned in multiple repos into one bullet — `global` scope if it's tool-agnostic. Note collapses for the user.

- [ ] **Step 4: Compose the full hub page**

Build `~/Documents/fiat-codex/pages/AI Memory.md`: a one-line page intro, then the deduped bullets (optionally grouped/ordered by `type::`). Use the user's voice (`references/voice.md`); strip AI-stock phrases.

- [ ] **Step 5: Show the full proposed page and confirm**

Show the complete proposed hub content. Ask: "Write this as the AI Memory hub?" Wait for approval. Apply edits they request.

- [ ] **Step 6: Write the hub page**

Write `~/Documents/fiat-codex/pages/AI Memory.md`. Do NOT commit or sync the graph (`references/conventions.md`) — the user owns that. Leave all native `memory/` dirs in place untouched.

- [ ] **Step 7: Re-verify the session-start hook now has content**

Run: `./hooks/load-ai-memory.sh | head -20`
Expected: prints the header + the new hub bullets. Confirms the recall baseline now works end to end.

---

## Task 9: Disable Claude Code native memory (final)

Do this only **after** Task 8 is confirmed written, so the migration could read the native files.

**Files:**
- Modify: `~/.claude/settings.json`

- [ ] **Step 1: Read current settings**

Run: `cat ~/.claude/settings.json`
Expected: a JSON object (currently has `$schema`, `env`, `permissions`, `hooks`, `statusLine`). Note there is no `autoMemoryEnabled` key yet.

- [ ] **Step 2: Add the disable key**

Add a top-level `"autoMemoryEnabled": false` to `~/.claude/settings.json` (preserve all existing keys; this is the user-level global scope). Use the `update-config` skill if available, otherwise edit the JSON directly keeping it valid.

- [ ] **Step 3: Verify the key is set and JSON is valid**

Run: `python3 -c "import json,os; d=json.load(open(os.path.expanduser('~/.claude/settings.json'))); print('autoMemoryEnabled =', d.get('autoMemoryEnabled'))"`
Expected: `autoMemoryEnabled = False`.

- [ ] **Step 4: Confirm in a fresh session**

Start a new Claude Code session and confirm native memory no longer auto-injects (no `~/.claude/projects/.../memory/MEMORY.md` content in context) while the Logseq hub still loads via the SessionStart hook, and `CLAUDE.md` files still load. No commit — `~/.claude/settings.json` is outside this repo.

---

## Self-Review notes

- **Spec coverage:** store schema + `source::` (Task 1) · `memory-update` write skill, explicit + proactive-offer, substance bar (Task 2) · `recall-memory` separate read skill (Task 3) · always-loaded baseline hook (Tasks 4–5) · cross-tool distribution Claude Code + OpenCode (Tasks 5–6) · README (Task 7) · 26-fact migration with dedupe + confirm + native dirs left in place (Task 8) · disable native memory last (Task 9). All spec sections map to a task.
- **Plaintext-first rule** is stated in the schema (Task 1) and enforced in both skills (Tasks 2–3) and the hook (Task 4).
- **Open sub-points from the spec** are resolved at execution time inside the tasks they belong to: hook wiring (Task 5 Step 3 via claude-code-guide; Task 6 Step 3 for OpenCode), dedup heuristic (Task 2 Step 2 + Task 8 Step 3).
- **Naming consistency:** hub path `~/Documents/fiat-codex/pages/AI Memory.md`, script `hooks/load-ai-memory.sh`, properties `type:: / scope:: / source:: / created::`, skills `memory-update` / `recall-memory` — used identically across all tasks.
