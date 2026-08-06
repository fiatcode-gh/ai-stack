# ai-stack

Personal AI tooling stack — parallel to `server-stack` for self-hosted services. Houses customization for AI coding agents (Claude Code, Pi, etc.) that previously lived scattered across `~/.claude/`, `~/.config/`, and other ad-hoc locations.

## Layout

```
ai-stack/
├── shared/                  canonical sources (harness-agnostic single source of truth)
│   ├── agents/
│   │   └── GLOBAL.md        doctrine, symlinked to Claude and Pi native instruction files
│   ├── skills/              canonical SKILL.md sources (incl. the flow-* workflow set)
│   │   ├── journal-update/
│   │   ├── find-todo/
│   │   ├── retrofit/
│   │   ├── memory-update/
│   │   ├── recall-memory/
│   │   ├── memory-gc/
│   │   ├── forgejo/
│   │   ├── frontend-design/
│   │   ├── blog-post/
│   │   └── flow-*/          the shared workflow set (using-skills, brainstorming, ...)
│   └── hooks/               shared loader plus the Claude session-start adapter (Reasonix wires the loader in via a SessionStart hook too)
├── reasonix/                Reasonix-only adapter: REASONIX.md bootstrap + settings.example.json SessionStart hook (managed copies in ~/.reasonix/)
├── pi/                      pi adapter: extensions, agent defs, settings.example.json, docs (see pi/README.md)
├── claude/marketplace/      Claude Code local marketplace
│   ├── plugins/weft/
│   │   └── skills/          symlinks back into ../../../../../shared/skills/
│   ├── plugins/frontend-design/
│   │   └── skills/          symlinks back into ../../../../../shared/skills/
│   ├── plugins/blog-post/
│   │   └── skills/          symlinks back into ../../../../../shared/skills/
│   └── plugins/forgejo/
│       └── skills/          symlinks back into ../../../../../shared/skills/
├── scripts/                 the ai-stack install/verify CLI (pi symlinks + reasonix managed copies)
├── tests/                   test suite — run with `bash tests/run.sh`
└── docs/                    specs and plans (docs/superpowers/{specs,plans}/)
```

`shared/skills/` is the single source of truth — including the `flow-*`
workflow set (slim superpowers-derived skills for cheap models, used by Pi
and Reasonix; Claude Code keeps its full superpowers plugin instead). Claude
Code's marketplace paths inside this repo
(`claude/marketplace/plugins/<plugin>/skills/<name>`) symlink back to them,
while Pi reads the whole directory in place through the settings.json `skills`
array and Reasonix through `[skills].paths`. Edits happen in
`shared/skills/`; every harness picks up the change.

Each `SKILL.md` is written harness-neutral — its top-of-file invocation hint
refers to the harness's native skill mechanism, and sibling-skill references
use bare names (`journal-update`, not `weft:journal-update`).

### Global doctrine — `shared/agents/GLOBAL.md`

`shared/agents/GLOBAL.md` is the single source for always-apply operating doctrine (workflow, TDD, commit convention, principles, communication style, Context7 usage, the Flutter/Dart CI ritual, Python via `uv`, and Forgejo forge routing). Each harness reads its own native instruction file, so both paths symlink back to this one.

Run `scripts/ai-stack install` to create the Pi symlinks (and the Reasonix managed
copies); `scripts/ai-stack verify` checks them. The Claude symlink stays manual:
`ln -sf ~/Development/Projects/fiatcode/ai-stack/shared/agents/GLOBAL.md ~/.claude/CLAUDE.md`

This is the doctrine layer — hand-authored, stable, loaded natively (not via a hook), highest instruction authority. It's distinct from the **AI Memory** layer (`$WEFT_GRAPH/pages/AI Memory.md` — typically `~/Documents/fiat-codex` — written by `memory-update`), which holds agent-learned preferences and project state. Rule of thumb: a rule you always follow on any machine → `GLOBAL.md`; a fact the agent learned about you or a project → AI Memory. When a learned fact hardens into permanent doctrine, promote it here and drop the memory bullet.

## Tenants

### Claude Code — `weft` plugin

Six skills targeting the weft graph (path controlled by `$WEFT_GRAPH` — typically `~/Documents/fiat-codex`):

- `weft:journal-update` — append today's bullet, manage wiki-linked pages
- `weft:find-todo` — surface open `TODO`/`LATER` bullets (read-only)
- `weft:retrofit` — propose-first refactor of existing notes (promote, retrofit refs, cleanup, distill)
- `weft:memory-update` — write a durable AI memory to the hub page `pages/AI Memory.md` (explicit + proactive-offer)
- `weft:recall-memory` — read stored AI memories back, filtered by topic/scope (read-only)
- `weft:memory-gc` — prune and consolidate the AI memory hub — the periodic, propose-first garbage-collection pass (per-bullet consent, never deletes silently) that keeps session-start injection lean

Install:

```sh
/plugin marketplace add ~/Development/Projects/fiatcode/ai-stack/claude/marketplace
/plugin install weft@fiatcode
```

After any `SKILL.md` edit, run `/reload-plugins`.

The plugin also ships a `SessionStart` hook (`claude/marketplace/plugins/weft/hooks/hooks.json`, which invokes `${CLAUDE_PLUGIN_ROOT}/hooks/claude-session-start.sh` — a symlink into `shared/hooks/`) that injects the AI Memory hub page (`$WEFT_GRAPH/pages/AI Memory.md`) into every session as the cheap always-loaded baseline; `weft:recall-memory` is the on-demand depth layer. SessionStart requires the hook to emit `additionalContext` JSON, so the adapter wraps the harness-neutral `shared/hooks/load-ai-memory.sh` output. The agent's recall path is pure file I/O — `{{query}}` blocks (a Logseq-era affordance) are never on it.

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

### Claude Code — `forgejo` plugin

Single-skill plugin — the `gh`-equivalent daily driver for the self-hosted
Forgejo at `git.fiatcode.dev`, wrapping the `tea` CLI: the everyday PR loop
(open, read with CI + reviews, checkout, review/approve/reject, merge), issues,
review comments, releases, and "what needs my attention". GitHub repos stay on
`gh` — the skill guards on the repo's remote.

- `forgejo:forgejo`

Install:

```sh
/plugin install forgejo@fiatcode
```

### Shared skills — Pi and Reasonix

No install step. The `skills` array in `pi/settings.example.json` and the
`[skills].paths` entry in `~/.reasonix/config.toml` both register
`shared/skills/` in place through native discovery, so a new directory under
`shared/skills/` — including the `flow-*` workflow set — is live on the next
session with nothing to re-link. The `flow-skills.ts` extension only injects
its bootstrap (the always-on "check for a skill first" rule) at pi session
start and after compaction; Reasonix gets the same rule from
`reasonix/REASONIX.md`, deployed as a managed copy to
`~/.reasonix/REASONIX.md`.

The whole deployment (symlinks, managed copies, config merge) is installed by
`scripts/ai-stack install` and checked by `scripts/ai-stack verify`.

> This replaced a farm of `~/.agents/skills/<name>` symlinks (2026-08-01).
> That path is the [Agent Skills standard](https://agentskills.io/specification)
> location, and it earned its keep while Codex and OpenCode read it too; once
> both were dropped it served Pi alone, needed a manual re-link per new skill,
> and left two unrelated skill trees on disk for an agent to confuse. Moving
> shared discovery into plain settings (2026-08-03) reversed the consolidation
> trade: a broken `flow-skills.ts` now costs only the bootstrap, not the skills.

Claude Code stays on the local marketplace below; it does not read
`shared/skills/` directly.

### Pi

Minimal adapter — a thin port of the `weft` hook layer onto the
[@earendil-works/pi-coding-agent](https://pi.dev) terminal harness, plus
the same single-source-of-truth wiring both harnesses use.

Install: run `scripts/ai-stack install --pi` — it creates the two symlinks
(`~/.pi/agent/AGENTS.md` → `shared/agents/GLOBAL.md`, `~/.pi/agent/agents` →
`pi/agents/`), merges `pi/settings.example.json` into `~/.pi/agent/settings.json`
(non-destructive union), and seeds `~/.pi/web-search.json` from
`pi/web-search.example.json` when it is absent — an existing one that differs is
left alone, never clobbered, since pi's `/curator` may have rewritten it. See
[`pi/README.md`](./pi/README.md) for the full instructions.

What it does:

- **Skills** — `shared/skills/` is registered wholesale through the
  settings.json `skills` array (pi's native discovery), covering both the
  harness-agnostic skills and the `flow-*` workflow set; the
  `pi/extensions/flow-skills.ts` extension contributes only the
  `flow-using-skills` bootstrap injection. Pi implements the
  [Agent Skills standard](https://agentskills.io/specification), so the same
  SKILL.md files work across both harnesses with no per-harness edits. Two
  SKILL.md files lost their Claude-Code-specific tool names in favor of
  harness-agnostic phrasing when this adapter landed — keep them out going
  forward.
- **Doctrine** — `shared/agents/GLOBAL.md` is symlinked to
  `~/.pi/agent/AGENTS.md` (pi reads it natively).
- **Memory hub** — `pi/extensions/ai-memory.ts` is the pi port of
  `shared/hooks/load-ai-memory.sh`. It subscribes to `before_agent_start` and
  appends the AI Memory hub page (`$WEFT_GRAPH/pages/AI Memory.md` —
  typically `~/Documents/fiat-codex`) to the system prompt on every turn.
  Silent no-op when the hub is missing or empty — same failure-mode contract
  as the shell hook. `recall-memory` is the on-demand depth layer, same as on
  the other harnesses.
- **Not** a `pi install`-able package. ai-stack stays a directory repo so both
  harnesses share one artifact.

### Reasonix

Bootstrap for the [Reasonix](https://github.com/esengine/DeepSeek-Reasonix)
harness: `reasonix/REASONIX.md` is the always-on "check the `flow-*` skill set
before any response; process order design → plan → execute" rule. It is
Reasonix-only (Claude Code and Pi never read it), so it lives in `reasonix/`,
not `shared/`.

Deploy it as a **managed copy**, not a symlink — Reasonix rejects instruction
docs whose symlink resolves outside its home boundary (`~/.reasonix`), a
symlink-escape guard verified with `reasonix doctor capabilities`
(`instruction.document_symlink_escape`). The GLOBAL.md-style symlink works for
Claude and Pi; it does not for Reasonix.

`shared/agents/GLOBAL.md` is
also deployed as a managed copy to `~/.reasonix/AGENTS.md` (Reasonix reads it
natively every session); the script keeps it in sync too.

Skills need no symlink: `shared/skills/` is registered through
`[skills].paths` in `~/.reasonix/config.toml` and appears in the pinned skill
index on the next launch.

**Memory hub** — `reasonix/settings.example.json` is the Reasonix port of
`pi/extensions/ai-memory.ts` (pi) and `shared/hooks/load-ai-memory.sh` (Claude
Code). Reasonix is a Go binary with no extension API, so instead of an
extension it runs the **shared loader as a `SessionStart` hook**: on session
start the hook's plain stdout — the `# Stored AI memory` header plus the
`## Global` section and the one `## [[Project]]` section matching the current
repo — is injected into the next user turn as
`<hook-context event="SessionStart">`, with the same silent no-op when
`$WEFT_GRAPH` is unset/missing/empty. Hooks live in **settings.json, not
`config.toml`** — per the shipped `reasonix.example.toml` ("They are NOT
configured here"); the desktop Settings → Hooks editor reads/writes the same
file. Deploy the example as a managed copy to `~/.reasonix/settings.json`
(global, always loaded; a project copy would go in
`<workspace>/.reasonix/settings.json`). Hooks load at boot, so the copy only
takes effect on the next Reasonix launch — `/new` starts a new conversation but
does not re-read hooks.

Both `reasonix/REASONIX.md` and `reasonix/settings.example.json` are installed
as managed copies by `scripts/ai-stack install` (re-copying after an edit is
just re-running install).

Both example files contain the literal checkout path
`~/Development/Projects/fiatcode/ai-stack`; install renders that literal to
the repo's actual location before copying, so the deployed file is
deliberately not byte-identical to the repo example (this is what lets the
checkout live anywhere and still move without breaking the deployment). When
install is about to replace a deployed file whose content differs from the
current rendering — a customization, or an upstream example change — it backs
up the existing file to `<dest>.bak` first, so nothing is silently lost; if a
different `.bak` from an earlier customization is already there, the new one
is timestamped (`<dest>.bak.<timestamp>`) instead of overwriting it. A
`.bak` (or `.bak.<timestamp>`) file appearing in `~/.reasonix` after an
install is this safety net, not a bug — check it before deleting it.

## Identity

Marketplace and plugin authored as `fiatcode <103254895+fiatcode-gh@users.noreply.github.com>` — personal persona, distinct from the work identity used in work repos.
