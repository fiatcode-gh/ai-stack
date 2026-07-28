# ai-stack

Personal AI tooling stack — parallel to `server-stack` for self-hosted services. Houses customization for AI coding agents (Claude Code, OpenCode, etc.) that previously lived scattered across `~/.claude/`, `~/.config/`, and other ad-hoc locations.

## Layout

```
ai-stack/
├── agents/                  canonical global doctrine (harness-agnostic)
│   └── GLOBAL.md            symlinked to Claude, Codex, OpenCode, and Pi native instruction files
├── skills/                  canonical SKILL.md sources (harness-agnostic)
│   ├── journal-update/
│   ├── find-todo/
│   ├── retrofit/
│   ├── memory-update/
│   ├── recall-memory/
│   ├── frontend-design/
│   └── blog-post/
├── lib/                     shared harness-neutral logic
│   └── ai-memory.ts         AI-memory scope slicing for Pi and OpenCode (shell loader serves Claude and Codex)
├── hooks/                   shared loader plus Claude and Codex session-start adapters
├── opencode/plugin/         OpenCode plugins (symlinked to ~/.config/opencode/plugin/)
└── claude/marketplace/      Claude Code local marketplace
    ├── plugins/weft/
    │   └── skills/          symlinks back into ../../../../../skills/
    ├── plugins/frontend-design/
    │   └── skills/          symlinks back into ../../../../../skills/
    └── plugins/blog-post/
        └── skills/          symlinks back into ../../../../../skills/
```

`skills/` is the single source of truth. Claude Code's marketplace paths inside
this repo (`claude/marketplace/plugins/<plugin>/skills/<name>`) symlink back to
them, while Codex, OpenCode, and Pi discover one `~/.agents/skills/<name>` link
per canonical skill. Edits happen in `skills/`; all four harnesses pick up the
change.

Each `SKILL.md` is written harness-neutral — the top-of-file invocation hint names both Claude Code's `Skill` tool and OpenCode's `skill` tool, sibling-skill references use bare names (`journal-update`, not `weft:journal-update`).

### Global doctrine — `agents/GLOBAL.md`

`agents/GLOBAL.md` is the single source for always-apply operating doctrine (workflow, TDD, commit convention, principles, Context7 usage, the Flutter/Dart CI ritual). Each harness reads its own native instruction file, so all four paths symlink back to this one:

```sh
ln -sf ~/Development/Projects/fiatcode/ai-stack/agents/GLOBAL.md ~/.claude/CLAUDE.md
ln -sf ~/Development/Projects/fiatcode/ai-stack/agents/GLOBAL.md ~/.codex/AGENTS.md
ln -sf ~/Development/Projects/fiatcode/ai-stack/agents/GLOBAL.md ~/.config/opencode/AGENTS.md
ln -sf ~/Development/Projects/fiatcode/ai-stack/agents/GLOBAL.md ~/.pi/agent/AGENTS.md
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

The plugin also ships a `SessionStart` hook (`hooks/hooks.json` → `hooks/claude-session-start.sh`) that injects the AI Memory hub page (`~/Documents/fiat-codex/pages/AI Memory.md`) into every session as the cheap always-loaded baseline; `weft:recall-memory` is the on-demand depth layer. SessionStart requires the hook to emit `additionalContext` JSON, so the adapter wraps the harness-neutral `hooks/load-ai-memory.sh` output. The agent's recall path is pure file I/O — `{{query}}` blocks (a Logseq-era affordance) are never on it.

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

### Shared skills — Codex, OpenCode, and Pi

All three harnesses natively discover user skills from `~/.agents/skills/`.
Link each canonical skill there so unrelated cross-agent skills can coexist:

```sh
mkdir -p ~/.agents/skills
for skill in ~/Development/Projects/fiatcode/ai-stack/skills/*; do
  ln -sfn "$skill" "$HOME/.agents/skills/$(basename "$skill")"
done
```

Claude Code remains on the local marketplace below; it does not currently
document `~/.agents/skills/` as a discovery source.

### OpenCode

OpenCode discovers the shared skills using their canonical bare names:

- `journal-update`
- `find-todo`
- `retrofit`
- `memory-update`
- `recall-memory`
- `memory-gc`
- `frontend-design`
- `blog-post`
- `forgejo`

Earlier installations used `~/.config/opencode/skills/weft-*` aliases. Remove
those obsolete links after installing the shared links; OpenCode now exposes
the canonical bare names listed above. The AI-memory plugin remains
OpenCode-specific.

```sh
rm ~/.config/opencode/skills/weft-journal-update
rm ~/.config/opencode/skills/weft-find-todo
rm ~/.config/opencode/skills/weft-retrofit
rm ~/.config/opencode/skills/weft-memory-update
rm ~/.config/opencode/skills/weft-recall-memory
```

OpenCode exposes the canonical directory names; the SKILL.md frontmatter
`name:` fields stay harness-neutral. Verified working on OpenCode 1.15.5.

For memory recall, OpenCode runs a plugin — `opencode/plugin/ai-memory.ts`, symlinked into its plugin directory:

```sh
mkdir -p ~/.config/opencode/plugin
ln -sfn ~/Development/Projects/fiatcode/ai-stack/opencode/plugin/ai-memory.ts ~/.config/opencode/plugin/ai-memory.ts
```

It hooks `experimental.chat.system.transform` — the only hook that reaches the system prompt, since OpenCode has no session-start hook — and appends the project-scoped slice, giving parity with the shared shell loader (Claude Code and Codex) and the Pi extension. Pi and OpenCode share the slicing contract in `lib/ai-memory.ts`; the plugin resolves the project key from `PluginInput.directory`. Being `experimental.`, the hook may churn upstream; `chat.message` is the stable fallback. The `recall-memory` skill still provides on-demand depth for other projects.

This replaces the earlier `instructions` config entry, which included the hub file statically and so loaded the **full** hub unscoped — remove it from `~/.config/opencode/opencode.json` when installing the plugin, or the hub loads twice. As with the other adapters, a missing `$WEFT_GRAPH` or absent hub is a silent no-op. Verified on OpenCode 1.18.5.

### Pi

Minimal adapter — a thin port of the `weft` hook layer onto the
[@earendil-works/pi-coding-agent](https://pi.dev) terminal harness, plus
the same single-source-of-truth wiring all four harnesses use.

Install: the extension/package settings in `~/.pi/agent/settings.json` (merge
with whatever's there), shared skill links, plus one AGENTS.md symlink. See [`pi/README.md`](./pi/README.md)
for the full instructions.

What it does:

- **Skills** — discovered natively from `~/.agents/skills/`, shared with Codex
and OpenCode. Pi implements the [Agent Skills standard](https://agentskills.io/specification),
so the same SKILL.md files work across all four harnesses with no per-harness
edits. Two SKILL.md files lost their Claude-Code-specific tool names in favor
of harness-agnostic phrasing when this adapter landed — keep them out going
forward.
- **Doctrine** — `agents/GLOBAL.md` is symlinked to
`~/.pi/agent/AGENTS.md` (pi reads it natively).
- **Memory hub** — `pi/extensions/ai-memory.ts` is the pi port of
`hooks/load-ai-memory.sh`. It subscribes to `before_agent_start` and
appends `~/Documents/fiat-codex/pages/AI Memory.md` to the system
prompt on every turn. Silent no-op when the hub is missing or empty —
same failure-mode contract as the shell hook. `recall-memory` is the
on-demand depth layer, same as on the other harnesses.
- **Not** a `pi install`-able package. ai-stack stays a directory repo so all
four harnesses share one artifact.

## Identity

Marketplace and plugin authored as `fiatcode <103254895+fiatcode-gh@users.noreply.github.com>` — personal persona, distinct from the work identity used in work repos.
