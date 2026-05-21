# ai-stack

Personal AI tooling stack — parallel to `server-stack` for self-hosted services. Houses customization for AI coding agents (Claude Code, OpenCode, etc.) that previously lived scattered across `~/.claude/`, `~/.config/`, and other ad-hoc locations.

## Layout

```
ai-stack/
├── skills/                  canonical SKILL.md sources (harness-agnostic)
│   ├── journal-update/
│   ├── find-todo/
│   └── retrofit/
└── claude/marketplace/      Claude Code local marketplace
    └── plugins/logseq/
        └── skills/          symlinks back into ../../../../../skills/
```

`skills/` is the single source of truth. Each harness's expected layout — `claude/marketplace/plugins/logseq/skills/` today, `opencode/skill/` later — symlinks back into `skills/`. Edits happen in `skills/`; the harness layouts pick up the change.

Each `SKILL.md` is written harness-neutral — the top-of-file invocation hint names both Claude Code's `Skill` tool and OpenCode's `skill` tool, sibling-skill references use bare names (`journal-update`, not `logseq:journal-update`).

## Tenants

### Claude Code — `logseq` plugin

Three skills targeting the Logseq graph at `~/Documents/fiat-codex`:

- `logseq:journal-update` — append today's bullet, manage wiki-linked pages
- `logseq:find-todo` — surface open `TODO`/`LATER` bullets (read-only)
- `logseq:retrofit` — propose-first refactor of existing notes (promote, retrofit refs, cleanup, distill)

Install:

```sh
/plugin marketplace add ~/Development/Projects/fiatcode/ai-stack/claude/marketplace
/plugin install logseq@fiatcode
```

After any `SKILL.md` edit, run `/reload-plugins`.

### OpenCode (future)

The canonical `skills/` directory is compatible with [opencode-skills](https://github.com/malhashemi/opencode-skills) and OpenCode's native skill system. When OpenCode lands in the stack, add `opencode/skill/<name>` symlinks pointing into `skills/`.

## Identity

Marketplace and plugin authored as `fiatcode <103254895+fiatcode-gh@users.noreply.github.com>` — personal persona, distinct from the work identity used in work repos.
