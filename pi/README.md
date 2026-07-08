# ai-stack pi adapter

Minimal port of [ai-stack](../README.md) onto the
[@earendil-works/pi-coding-agent](https://pi.dev) terminal harness.

## Install

Lines to merge into `~/.pi/agent/settings.json` (preserve any other keys
already there):

```json
{
  "skills": [
    "~/Development/Projects/fiatcode/ai-stack/skills",
    "~/Development/Projects/fiatcode/ai-stack/pi/skills"
  ],
  "extensions": [
    "~/Development/Projects/fiatcode/ai-stack/pi/extensions/ai-memory.ts",
    "~/Development/Projects/fiatcode/ai-stack/pi/extensions/pi-bootstrap.ts"
  ]
}
```

The first `skills` path is the harness-agnostic layer (read by Claude
Code and OpenCode via their own adapters). The second is the pi-native
workflow-skill layer (`pi-sdd`, `pi-plans`, `pi-parallel`, `pi-review`,
and the rest of the 11-skill pi-* family) that names `pi-subagents`
roles by type and wouldn't translate to the other harnesses.

Plus symlinks so pi picks up the global doctrine and the subagent definitions:

```sh
ln -sf ~/Development/Projects/fiatcode/ai-stack/agents/GLOBAL.md ~/.pi/agent/AGENTS.md
ln -sfn ~/Development/Projects/fiatcode/ai-stack/pi/agents ~/.pi/agent/agents
```

And install the subagent engine:

```sh
pi install @tintinweb/pi-subagents
```

After editing `settings.json`, restart pi (or `/reload`) for the changes
to take effect. The startup header should list every skill — the
harness-agnostic ones (`/skill:journal-update`, etc.) and the pi-native
workflow ones (`/skill:pi-sdd`, etc.).

### Subagents (tintinweb)

The build pipeline dispatches subagents via
[`@tintinweb/pi-subagents`](https://github.com/tintinweb/pi-subagents) — the
same engine the daily driver uses (the migration off Bailon's `pi-subagents`
is recorded in `TINTINWEB-MIGRATION-BRIEF.md`). Two custom agents live in
`pi/agents/` and are discovered from the `~/.pi/agent/agents` symlink above:

- **`worker`** (`MiniMax-M2.7`) — implements one plan task with TDD discipline
  and a four-status report.
- **`reviewer`** (`MiniMax-M3`, read-only) — two-verdict adversarial review.

Model routing lives in each agent's `.md` frontmatter, not in `settings.json`
(there is no `agentOverrides` block anymore). `pi-build` is the only skill
that dispatches by default — spec/plan authoring is inline — while
`pi-review`/`pi-debug` dispatch situationally. For a small/local controller
model, enable tintinweb's **compact tool-description mode** via
`/agents → Settings` to cut tool-spec tokens.

## What this is (and isn't)

This is **not** a `pi install`-able package. ai-stack stays a directory
repo, the same one Claude Code and OpenCode already symlink into. The
`pi/` directory holds the pi-specific adapter surface:

- `extensions/ai-memory.ts` — the pi port of `hooks/load-ai-memory.sh`.
  Reads `~/Documents/fiat-codex/pages/AI Memory.md` on every turn and
  appends it to the system prompt. Silent no-op when the hub is missing
  or empty (same failure-mode contract as the shell hook). The
  `recall-memory` skill is the on-demand depth layer in both harnesses.
- `extensions/pi-bootstrap.ts` + `extensions/_bootstrap.md` — mirrors
  upstream superpowers' `.pi/extensions/superpowers.ts` mechanism:
  auto-injects a bootstrap message on `session_start` and
  `session_compact`, wrapped in `<EXTREMELY_IMPORTANT>` markers, so the
  model always consults the pi-* skills before responding. The bootstrap
  content lives in `_bootstrap.md` (editable); the extension code
  doesn't need to change when the content changes. Without this, natural-
  language skill triggering is best-effort per pi's docs ("models don't
  always read the SKILL.md body") — the bootstrap primes the model to
  consult skills rather than improvising with bash.
- `skills/<name>/SKILL.md` — pi-native workflow skills — the full 11-skill pi-* family (see `skills/`); PORT-PLAN.md has the coverage map.
  These can name `pi-subagents` roles by type and reference pi-specific
  tooling, unlike the harness-agnostic skills at `../skills/` which
  must describe behavior in tool-neutral terms. Registered in
  `settings.json` via the `skills` array, alongside the harness-agnostic
  path. The family uses a `pi-` prefix to keep the namespace obvious in
  `/skill:` autocomplete and `ls` listings.

The Claude Code `hooks/` directory and `claude/marketplace/` tree stay
Claude-Code-only. Pi doesn't import or symlink any of that.

## Maintenance

- **Edit a harness-agnostic skill?** It's in `skills/<name>/SKILL.md` —
  same canonical source Claude Code and OpenCode read. Three-way
  consumers, no pi-specific edits. The existing pi-discovery path
  (`skills:` array in settings.json) auto-registers changes after
  `/reload`.
- **Edit a pi-native workflow skill?** It's in
  `pi/skills/<name>/SKILL.md` and references `pi-subagents` by role
  name and tool signature. Keep it pi-only: do not move it to `skills/`,
  it won't make sense on Claude Code or OpenCode. The second entry in
  `settings.json`'s `skills` array registers it after `/reload`.
- **Add a new pi-* skill?** Keep the `pi-` prefix so the family
  clusters visually. Read [`pi/skills/pi-sdd/references/sdd-role-mapping.md`](skills/pi-sdd/references/sdd-role-mapping.md)
  before authoring — it's the single source for slot→role mapping and
  dispatch-shape gotchas every pi-* skill must respect.
- **Edit `agents/GLOBAL.md`?** Symlinked, no work needed.
- **Edit the hub path?** `pi/extensions/ai-memory.ts`, the `HUB`
  constant at the top. No other surface cares about that path.

## Why not a pi package?

A pi package (`pi install`-able, with a `package.json` `pi` manifest)
would be cleaner for distribution, but ai-stack is a personal stack and
the other two harnesses use it as a directory repo too. The directory
adapter keeps all three harnesses on the same artifact; packaging would
fork them.
