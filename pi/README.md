# ai-stack pi adapter

Minimal port of [ai-stack](../README.md) onto the
[@earendil-works/pi-coding-agent](https://pi.dev) terminal harness.

## Install

Two lines in `~/.pi/agent/settings.json` (merge with whatever's already
there):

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

Plus one symlink so pi picks up the global doctrine:

```sh
ln -sf ~/Development/Projects/fiatcode/ai-stack/agents/GLOBAL.md ~/.pi/agent/AGENTS.md
```

After editing `settings.json`, restart pi (or `/reload`) for the changes to
take effect. The startup header should list all eight skills
(`/skill:journal-update` etc. should autocomplete).

## What this is (and isn't)

This is **not** a `pi install`-able package. ai-stack stays a directory
repo, the same one Claude Code and OpenCode already symlink into. The
`pi/` directory holds the thin adapter surface pi needs:

- `extensions/ai-memory.ts` — the pi port of `hooks/load-ai-memory.sh`.
  Reads `~/Documents/fiat-codex/pages/AI Memory.md` on every turn and
  appends it to the system prompt. Silent no-op when the hub is missing
  or empty (same failure-mode contract as the shell hook). The
  `recall-memory` skill is the on-demand depth layer in both harnesses.

The Claude Code `hooks/` directory and `claude/marketplace/` tree stay
Claude-Code-only. Pi doesn't import or symlink any of that.

## Maintenance

- **Edit a skill?** It's in `skills/<name>/SKILL.md` — same canonical
  source Claude Code and OpenCode read. No pi-specific edits needed
  unless the prose mentions a Claude-Code-only tool name (those were
  removed when this adapter landed; keep them out).
- **Edit `agents/GLOBAL.md`?** Symlinked, no work needed.
- **Edit the hub path?** `pi/extensions/ai-memory.ts`, the `HUB`
  constant at the top. No other surface cares about that path.

## Why not a pi package?

A pi package (`pi install`-able, with a `package.json` `pi` manifest)
would be cleaner for distribution, but ai-stack is a personal stack and
the other two harnesses use it as a directory repo too. The directory
adapter keeps all three harnesses on the same artifact; packaging would
fork them.
