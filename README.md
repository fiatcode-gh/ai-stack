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

`skills/` is the single source of truth. Each harness's expected skill-discovery path symlinks back into `skills/` — `claude/marketplace/plugins/logseq/skills/<name>` inside this repo for Claude Code, `~/.config/opencode/skills/logseq-<name>` outside this repo for OpenCode. Edits happen in `skills/`; both harnesses pick up the change.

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

### OpenCode

Same three skills, registered at the user-config layer with a `logseq-` directory prefix for family-grouping (OpenCode lacks Claude Code's `plugin:skill` namespacing):

- `logseq-journal-update`
- `logseq-find-todo`
- `logseq-retrofit`

Symlinks live outside this repo, at `~/.config/opencode/skills/`:

```sh
ln -s ~/Development/Projects/fiatcode/ai-stack/skills/journal-update  ~/.config/opencode/skills/logseq-journal-update
ln -s ~/Development/Projects/fiatcode/ai-stack/skills/find-todo       ~/.config/opencode/skills/logseq-find-todo
ln -s ~/Development/Projects/fiatcode/ai-stack/skills/retrofit        ~/.config/opencode/skills/logseq-retrofit
```

OpenCode registers skills by directory name; the SKILL.md frontmatter `name:` field stays harness-neutral (`journal-update`, etc.) so it doesn't conflict with Claude Code's `logseq:journal-update` resolution. Verified working on OpenCode 1.15.5.

## Identity

Marketplace and plugin authored as `fiatcode <103254895+fiatcode-gh@users.noreply.github.com>` — personal persona, distinct from the work identity used in work repos.
