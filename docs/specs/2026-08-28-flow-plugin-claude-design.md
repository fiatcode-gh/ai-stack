# Flow Plugin for Claude Code Design

**Date:** 2026-08-28
**Status:** Approved

## Problem

The `flow-*` workflow set is the repo's only workflow layer, but it
reaches only pi. Claude Code gets its workflow layer from two official
plugins instead: superpowers (the brainstorm, plan, execute machinery
plus a session-start bootstrap) and pr-review-toolkit (pull request
review skills). The user is uninstalling both and standardizing on the
flow set, so that both harnesses run the same skills from one place.

Today that switch would leave Claude Code with no workflow layer at
all. `shared/skills/` is read in place by pi only; Claude Code loads
skills exclusively through plugins, and no fiatcode plugin exposes the
flow set. The repo also states the old split in several places
(README, the `flow-skills.ts` harness-bound comment), which would
become false documentation.

The flow set already covers what pr-review-toolkit provides:
`flow-reviewing-prs` and `flow-receiving-pr-reviews` were built for
exactly that (specs of 2026-08-21 and 2026-08-22). What Claude Code
lacks is the delivery path and the always-on bootstrap.

## Goals

- All 13 `flow-*` skills available in Claude Code through the fiatcode
  local marketplace, symlinked from `shared/skills/` — no copies.
- The `flow-using-skills` bootstrap injected at Claude Code session
  start and again after compaction, with content identical to what pi
  injects.
- Drift between the two bootstrap implementations machine-caught,
  following the `memory-injector-parity` precedent.
- A future `flow-*` skill cannot silently miss Claude Code: exposure
  to the plugin is a tested completeness contract.
- Repo documentation states the new truth: the flow set is the
  workflow layer on both harnesses.

## Non-goals

- No automation of the plugin removals. `/plugin uninstall` runs
  inside Claude Code; the user runs it, as with installs today.
- No changes to any `SKILL.md` content. The set is harness-neutral by
  construction and `tests/skills-content-guard.test.mjs` keeps it so.
- No deletion of `.superpowers/` scratch, no history rewrites. That
  directory is gitignored local residue; removing it is an optional
  local cleanup after the uninstall.
- No changes to other installed official plugins (context7,
  code-review, skill-creator, and the rest). Only superpowers and
  pr-review-toolkit are being removed, by the user.
- No behavior change on pi.

## Components

### 1. The `flow` plugin

`claude/marketplace/plugins/flow/`, same pattern as the weft plugin:

- `.claude-plugin/plugin.json` — name `flow`, fiatcode author, one
  paragraph describing the workflow set.
- `skills/` — 13 symlinks, one per `shared/skills/flow-*` directory,
  target `../../../../../shared/skills/<name>` (same depth as the
  weft plugin's links).
- `hooks/hooks.json` — one SessionStart hook with **no matcher**, so
  it fires on every source: startup, resume, clear, compact, fork.
  That is a superset of pi's session-start plus post-compaction
  injection. Command: `"${CLAUDE_PLUGIN_ROOT}/hooks/flow-session-start.sh"`.
- `hooks/flow-session-start.sh` — a symlink into `claude/hooks/`, the
  weft pattern: real file in the tenant tier, manifest and links in
  the plugin.

Plus one entry in `claude/marketplace/.claude-plugin/marketplace.json`
(category `developer-tools`), and `install_claude` in `scripts/ai-stack`
printing `/plugin install flow@fiatcode` alongside the weft command.

### 2. `claude/hooks/flow-session-start.sh`

The Claude Code peer of `pi/extensions/flow-skills.ts`, modeled on the
existing `claude/hooks/claude-session-start.sh` adapter:

- Skills directory defaults to the repo's `shared/skills`, derived from
  the script's own real path (symlink-resolved, since the plugin
  invokes it through a symlink). Overridable by `FLOW_SKILLS_DIR` —
  the test seam, mirroring `getBootstrapContent(skillPath)`.
- Reads `flow-using-skills/SKILL.md`, strips frontmatter, replaces
  every `<skills-dir>` placeholder with the absolute skills directory.
- Wraps the rendered text into
  `{"hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":...}}`
  with jq — the same envelope the weft memory hook emits.
- Any failure — jq missing, skill file missing or unreadable, empty
  content — exits 0 with no output. The injection is forgone; the
  session is never broken. Same failure-mode contract as the memory
  adapter.

The file carries a `harness-bound:` comment (the SessionStart
additionalContext JSON contract), as the tier tests require.

### 3. The bootstrap parity contract

`flow-skills.ts` (pi) and `flow-session-start.sh` (Claude Code) are two
independent implementations of one contract: given the same
`flow-using-skills/SKILL.md` and the same skills directory, render the
same bytes — frontmatter stripped, `<skills-dir>` substituted, the same
`EXTREMELY_IMPORTANT` wrapper text with the same "Skills directory:"
footer. The Claude hook then only adds the JSON envelope.

`tests/flow-bootstrap-parity.test.mjs` (tier: cross) drives both sides
against the real `flow-using-skills/SKILL.md` and compares the rendered
text byte-for-byte, never trimmed — the exact discipline that found two
real divergences between the memory-injector peers the week it landed.
A fixture file cannot serve here: the extension's test seam is the
skill path, but it always substitutes the real skills directory, so a
fixture rendered by the two peers would legitimately differ. The hook's
failure contract (missing skill file, no jq) is exercised separately
through `FLOW_SKILLS_DIR`, which stands in for the path seam.

### 4. Wiring tests

`tests/flow-skills.test.mjs` gains the marketplace contract:

- `marketplace.json` lists `flow` with source `./plugins/flow`, and a
  `plugin.json` exists at that source.
- Every directory under `shared/skills/` named `flow-*` is exposed at
  `claude/marketplace/plugins/flow/skills/<name>` and resolves back
  into `shared/skills/<name>`. This is the completeness rule: a new
  flow skill fails the suite until it is linked, so it can never
  silently miss Claude Code.
- The plugin exposes nothing else.
- `hooks.json` references the hook script; `claude/hooks/
  flow-session-start.sh` exists, is executable, and the plugin symlink
  resolves. As built, these hook-wiring checks live in
  `tests/flow-bootstrap-parity.test.mjs` (section 5) rather than here —
  same gate, kept next to the hook they pin; this file's additions stay
  the skills-and-manifest contract.

`scripts/ai-stack verify --claude` keeps its existing checks and gains
the new plugin's symlinks automatically (the loop globs
`plugins/*/skills/*` and `plugins/*/hooks/*`).

## Documentation

- `README.md` — replace the "slim superpowers-derived skills for cheap
  models, used by Pi; Claude Code keeps its full superpowers plugin
  instead" framing; add the flow plugin to the layout diagram and the
  tenants section with its install command; adjust the shared-skills
  section so both harnesses' delivery paths are stated.
- `pi/extensions/flow-skills.ts` — header and `harness-bound:` comment
  updated: Claude Code now loads the same bootstrap from the flow
  plugin's SessionStart hook, kept in step by the parity test.
- `pi/README.md` — wherever it repeats the old split, state the new
  one.
- Historical specs and plans are records; they are not rewritten.

## Testing

- Red first: the parity suite and the wiring contract, then the plugin
  and hook that make them green. `bash tests/run.sh all` must pass, and
  `scripts/ai-stack verify --all` must stay green.
- Field trial, not an eval harness, per the skill-building doctrine:
  after the user installs the plugin and removes the two official
  ones, a real Claude Code session should announce `flow-using-skills`
  from the injected bootstrap; stability is judged over two or three
  clean sessions.

## User-side steps (outside the repo)

Inside Claude Code, once the plugin lands:

```
/plugin install flow@fiatcode
/plugin uninstall superpowers@claude-plugins-official
/plugin uninstall pr-review-toolkit@claude-plugins-official
/reload-plugins
```

Optionally afterwards: `rm -rf .superpowers/` in this repo (local
scratch, gitignored, orphaned by the uninstall).

## Success criteria

- A Claude Code session with the flow plugin installed and the two
  official plugins removed lists all 13 flow skills and receives the
  bootstrap at startup and after compaction.
- The bootstrap text rendered by the Claude hook is byte-identical to
  the pi extension's for the same input.
- `tests/run.sh all` and `scripts/ai-stack verify --all` are green.
- No repo document still claims Claude Code keeps the superpowers
  plugin as its workflow layer.
