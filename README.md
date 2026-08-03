# ai-stack

Personal AI tooling stack — parallel to `server-stack` for self-hosted services. Houses customization for AI coding agents (Claude Code, Pi, etc.) that previously lived scattered across `~/.claude/`, `~/.config/`, and other ad-hoc locations.

## Layout

```
ai-stack/
├── shared/                  canonical sources (harness-agnostic single source of truth)
│   ├── agents/
│   │   └── GLOBAL.md        doctrine, symlinked to Claude and Pi native instruction files
│   ├── skills/              canonical SKILL.md sources
│   │   ├── journal-update/
│   │   ├── find-todo/
│   │   ├── retrofit/
│   │   ├── memory-update/
│   │   ├── recall-memory/
│   │   ├── frontend-design/
│   │   └── blog-post/
│   └── hooks/               shared loader plus the Claude session-start adapter
└── claude/marketplace/      Claude Code local marketplace
    ├── plugins/weft/
    │   └── skills/          symlinks back into ../../../../../shared/skills/
    ├── plugins/frontend-design/
    │   └── skills/          symlinks back into ../../../../../shared/skills/
    └── plugins/blog-post/
        └── skills/          symlinks back into ../../../../../shared/skills/
```

`shared/skills/` is the single source of truth. Claude Code's marketplace paths inside
this repo (`claude/marketplace/plugins/<plugin>/skills/<name>`) symlink back to
them, while Pi reads the directory in place — `pi/extensions/pi-skills.ts`
registers it alongside the `pi-*` workflow set. Edits happen in
`shared/skills/`; both harnesses pick up the change.

Each `SKILL.md` is written harness-neutral — its top-of-file invocation hint
refers to the harness's native skill mechanism, and sibling-skill references
use bare names (`journal-update`, not `weft:journal-update`).

### Global doctrine — `shared/agents/GLOBAL.md`

`shared/agents/GLOBAL.md` is the single source for always-apply operating doctrine (workflow, TDD, commit convention, principles, Context7 usage, the Flutter/Dart CI ritual). Each harness reads its own native instruction file, so both paths symlink back to this one:

```sh
ln -sf ~/Development/Projects/fiatcode/ai-stack/shared/agents/GLOBAL.md ~/.claude/CLAUDE.md
ln -sf ~/Development/Projects/fiatcode/ai-stack/shared/agents/GLOBAL.md ~/.pi/agent/AGENTS.md
```

This is the doctrine layer — hand-authored, stable, loaded natively (not via a hook), highest instruction authority. It's distinct from the **AI Memory** layer (`~/Documents/fiat-codex/pages/AI Memory.md`, written by `memory-update`), which holds agent-learned preferences and project state. Rule of thumb: a rule you always follow on any machine → `GLOBAL.md`; a fact the agent learned about you or a project → AI Memory. When a learned fact hardens into permanent doctrine, promote it here and drop the memory bullet.

## Tenants

### Claude Code — `weft` plugin

Five skills targeting the weft graph at `~/Documents/fiat-codex`:

- `weft:journal-update` — append today's bullet, manage wiki-linked pages
- `weft:find-todo` — surface open `TODO`/`LATER` bullets (read-only)
- `weft:retrofit` — propose-first refactor of existing notes (promote, retrofit refs, cleanup, distill)
- `weft:memory-update` — write a durable AI memory to the hub page `pages/AI Memory.md` (explicit + proactive-offer)
- `weft:recall-memory` — read stored AI memories back, filtered by topic/scope (read-only)

Install:

```sh
/plugin marketplace add ~/Development/Projects/fiatcode/ai-stack/claude/marketplace
/plugin install weft@fiatcode
```

After any `SKILL.md` edit, run `/reload-plugins`.

The plugin also ships a `SessionStart` hook (`shared/hooks/hooks.json` → `shared/hooks/claude-session-start.sh`) that injects the AI Memory hub page (`~/Documents/fiat-codex/pages/AI Memory.md`) into every session as the cheap always-loaded baseline; `weft:recall-memory` is the on-demand depth layer. SessionStart requires the hook to emit `additionalContext` JSON, so the adapter wraps the harness-neutral `shared/hooks/load-ai-memory.sh` output. The agent's recall path is pure file I/O — `{{query}}` blocks (a Logseq-era affordance) are never on it.

### Claude Code — `frontend-design` plugin

Single-skill plugin for distinctive, production-grade UI work — bold aesthetic direction, refined typography/motion/composition, no generic AI-slop output.

- `frontend-design:frontend-design`

Install:

```sh
/plugin install frontend-design@fiatcode
```

### Claude Code — `blog-post` plugin

Single-skill plugin for drafting Astro posts on `fiatcode.dev` — calibrates to the user's voice, opening patterns, em-dash rhythm, and closing-line style. Works both at the end of a build/research session and as an intentional start.

- `blog-post:blog-post`

Install:

```sh
/plugin install blog-post@fiatcode
```

### Shared skills — Pi

No install step. The `skills` array in `pi/settings.example.json` registers
`shared/skills/` in place through pi's native discovery, so a new directory
under `shared/skills/` is live on the next session with nothing to re-link.
The `pi-*` workflow set stays with the `pi-skills.ts` extension, which also
injects its bootstrap.

> This replaced a farm of `~/.agents/skills/<name>` symlinks (2026-08-01).
> That path is the [Agent Skills standard](https://agentskills.io/specification)
> location, and it earned its keep while Codex and OpenCode read it too; once
> both were dropped it served Pi alone, needed a manual re-link per new skill,
> and left two unrelated skill trees on disk for an agent to confuse. Moving
> shared discovery into plain settings (2026-08-03) reversed the consolidation
> trade: a broken `pi-skills.ts` now costs the `pi-*` set and the bootstrap,
> not every skill.

Claude Code stays on the local marketplace below; it does not read
`shared/skills/` directly.

### Pi

Minimal adapter — a thin port of the `weft` hook layer onto the
[@earendil-works/pi-coding-agent](https://pi.dev) terminal harness, plus
the same single-source-of-truth wiring both harnesses use.

Install: the extension/package settings in `~/.pi/agent/settings.json` (merge
with whatever's there), plus one AGENTS.md symlink. See [`pi/README.md`](./pi/README.md)
for the full instructions.

What it does:

- **Skills** — the two trees ai-stack owns register by different owners:
  `pi/extensions/pi-skills.ts` registers `pi/skills/` (the `pi-*` workflow
  set, with its bootstrap injection), and the settings.json `skills` array
  registers `shared/skills/` through pi's native discovery. Pi implements the
  [Agent Skills standard](https://agentskills.io/specification), so the same
  SKILL.md files work across both harnesses with no per-harness edits. Two
  SKILL.md files lost their Claude-Code-specific tool names in favor of
  harness-agnostic phrasing when this adapter landed — keep them out going
  forward.
- **Doctrine** — `shared/agents/GLOBAL.md` is symlinked to
  `~/.pi/agent/AGENTS.md` (pi reads it natively).
- **Memory hub** — `pi/extensions/ai-memory.ts` is the pi port of
  `shared/hooks/load-ai-memory.sh`. It subscribes to `before_agent_start` and
  appends `~/Documents/fiat-codex/pages/AI Memory.md` to the system
  prompt on every turn. Silent no-op when the hub is missing or empty —
  same failure-mode contract as the shell hook. `recall-memory` is the
  on-demand depth layer, same as on the other harnesses.
- **Not** a `pi install`-able package. ai-stack stays a directory repo so both
  harnesses share one artifact.

## Identity

Marketplace and plugin authored as `fiatcode <103254895+fiatcode-gh@users.noreply.github.com>` — personal persona, distinct from the work identity used in work repos.
