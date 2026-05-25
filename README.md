# ai-stack

Personal AI tooling stack — parallel to `server-stack` for self-hosted services. Houses customization for AI coding agents (Claude Code, OpenCode, etc.) that previously lived scattered across `~/.claude/`, `~/.config/`, and other ad-hoc locations.

## Layout

```
ai-stack/
├── skills/                  canonical SKILL.md sources (harness-agnostic)
│   ├── journal-update/
│   ├── find-todo/
│   ├── retrofit/
│   ├── frontend-design/
│   └── blog-post/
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
- `frontend-design`
- `blog-post`

Symlinks live outside this repo, at `~/.config/opencode/skills/`:

```sh
ln -s ~/Development/Projects/fiatcode/ai-stack/skills/journal-update   ~/.config/opencode/skills/logseq-journal-update
ln -s ~/Development/Projects/fiatcode/ai-stack/skills/find-todo        ~/.config/opencode/skills/logseq-find-todo
ln -s ~/Development/Projects/fiatcode/ai-stack/skills/retrofit         ~/.config/opencode/skills/logseq-retrofit
ln -s ~/Development/Projects/fiatcode/ai-stack/skills/frontend-design  ~/.config/opencode/skills/frontend-design
ln -s ~/Development/Projects/fiatcode/ai-stack/skills/blog-post        ~/.config/opencode/skills/blog-post
```

OpenCode registers skills by directory name; the SKILL.md frontmatter `name:` field stays harness-neutral (`journal-update`, etc.) so it doesn't conflict with Claude Code's `logseq:journal-update` resolution. Verified working on OpenCode 1.15.5.

## Identity

Marketplace and plugin authored as `fiatcode <103254895+fiatcode-gh@users.noreply.github.com>` — personal persona, distinct from the work identity used in work repos.
