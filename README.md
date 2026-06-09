# ai-stack

Personal AI tooling stack — parallel to `server-stack` for self-hosted services. Houses customization for AI coding agents (Claude Code, OpenCode, etc.) that previously lived scattered across `~/.claude/`, `~/.config/`, and other ad-hoc locations.

## Layout

```
ai-stack/
├── agents/                  canonical global doctrine (harness-agnostic)
│   └── GLOBAL.md            symlinked to ~/.claude/CLAUDE.md + ~/.config/opencode/AGENTS.md
├── skills/                  canonical SKILL.md sources (harness-agnostic)
│   ├── journal-update/
│   ├── find-todo/
│   ├── retrofit/
│   ├── memory-update/
│   ├── recall-memory/
│   ├── frontend-design/
│   └── blog-post/
├── hooks/                   harness-neutral hook scripts
└── claude/marketplace/      Claude Code local marketplace
    ├── plugins/logseq/
    │   └── skills/          symlinks back into ../../../../../skills/
    ├── plugins/frontend-design/
    │   └── skills/          symlinks back into ../../../../../skills/
    └── plugins/blog-post/
        └── skills/          symlinks back into ../../../../../skills/
```

`skills/` is the single source of truth. Each harness's expected skill-discovery path symlinks back into `skills/` — `claude/marketplace/plugins/<plugin>/skills/<name>` inside this repo for Claude Code, `~/.config/opencode/skills/<name>` outside this repo for OpenCode. Edits happen in `skills/`; both harnesses pick up the change.

Each `SKILL.md` is written harness-neutral — the top-of-file invocation hint names both Claude Code's `Skill` tool and OpenCode's `skill` tool, sibling-skill references use bare names (`journal-update`, not `logseq:journal-update`).

### Global doctrine — `agents/GLOBAL.md`

`agents/GLOBAL.md` is the single source for always-apply operating doctrine (workflow, TDD, commit convention, principles, Context7 usage, the Flutter/Dart CI ritual). Each harness reads its own native instruction file, so both are symlinks back to this one:

```sh
ln -sf ~/Development/Projects/fiatcode/ai-stack/agents/GLOBAL.md ~/.claude/CLAUDE.md
ln -sf ~/Development/Projects/fiatcode/ai-stack/agents/GLOBAL.md ~/.config/opencode/AGENTS.md
```

This is the doctrine layer — hand-authored, stable, loaded natively (not via a hook), highest instruction authority. It's distinct from the **AI Memory** layer (`~/Documents/fiat-codex/pages/AI Memory.md`, written by `memory-update`), which holds agent-learned preferences and project state. Rule of thumb: a rule you always follow on any machine → `GLOBAL.md`; a fact the agent learned about you or a project → AI Memory. When a learned fact hardens into permanent doctrine, promote it here and drop the memory bullet.

## Tenants

### Claude Code — `logseq` plugin

Five skills targeting the Logseq graph at `~/Documents/fiat-codex`:

- `logseq:journal-update` — append today's bullet, manage wiki-linked pages
- `logseq:find-todo` — surface open `TODO`/`LATER` bullets (read-only)
- `logseq:retrofit` — propose-first refactor of existing notes (promote, retrofit refs, cleanup, distill)
- `logseq:memory-update` — write a durable AI memory to the hub page `pages/AI Memory.md` (explicit + proactive-offer)
- `logseq:recall-memory` — read stored AI memories back, filtered by topic/scope (read-only)

Install:

```sh
/plugin marketplace add ~/Development/Projects/fiatcode/ai-stack/claude/marketplace
/plugin install logseq@fiatcode
```

After any `SKILL.md` edit, run `/reload-plugins`.

The plugin also ships a `SessionStart` hook (`hooks/hooks.json` → `hooks/claude-session-start.sh`) that injects the AI Memory hub page (`~/Documents/fiat-codex/pages/AI Memory.md`) into every session as the cheap always-loaded baseline; `logseq:recall-memory` is the on-demand depth layer. SessionStart requires the hook to emit `additionalContext` JSON, so the adapter wraps the harness-neutral `hooks/load-ai-memory.sh` output. The agent's recall path is pure file I/O — Logseq `{{query}}` blocks are never on it.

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

### OpenCode

Skills registered at the user-config layer. Logseq family uses a `logseq-` directory prefix (OpenCode lacks Claude Code's `plugin:skill` namespacing); standalone skills like `frontend-design` keep their bare name:

- `logseq-journal-update`
- `logseq-find-todo`
- `logseq-retrofit`
- `logseq-memory-update`
- `logseq-recall-memory`
- `frontend-design`
- `blog-post`

Symlinks live outside this repo, at `~/.config/opencode/skills/`:

```sh
ln -s ~/Development/Projects/fiatcode/ai-stack/skills/journal-update   ~/.config/opencode/skills/logseq-journal-update
ln -s ~/Development/Projects/fiatcode/ai-stack/skills/find-todo        ~/.config/opencode/skills/logseq-find-todo
ln -s ~/Development/Projects/fiatcode/ai-stack/skills/retrofit         ~/.config/opencode/skills/logseq-retrofit
ln -s ~/Development/Projects/fiatcode/ai-stack/skills/memory-update  ~/.config/opencode/skills/logseq-memory-update
ln -s ~/Development/Projects/fiatcode/ai-stack/skills/recall-memory  ~/.config/opencode/skills/logseq-recall-memory
ln -s ~/Development/Projects/fiatcode/ai-stack/skills/frontend-design  ~/.config/opencode/skills/frontend-design
ln -s ~/Development/Projects/fiatcode/ai-stack/skills/blog-post        ~/.config/opencode/skills/blog-post
```

OpenCode registers skills by directory name; the SKILL.md frontmatter `name:` field stays harness-neutral (`journal-update`, etc.) so it doesn't conflict with Claude Code's `logseq:journal-update` resolution. Verified working on OpenCode 1.15.5.

For memory recall, OpenCode uses its `instructions` config field instead of a hook: an entry in `~/.config/opencode/opencode.json` points at `~/Documents/fiat-codex/pages/AI Memory.md`, so OpenCode loads the hub as ambient context each session (the file is read directly — `load-ai-memory.sh` is not needed here). The `logseq-recall-memory` skill provides on-demand depth, same as on Claude Code. The hub file is created by the memory migration; until then the `instructions` entry is simply skipped.

## Identity

Marketplace and plugin authored as `fiatcode <103254895+fiatcode-gh@users.noreply.github.com>` — personal persona, distinct from the work identity used in work repos.
