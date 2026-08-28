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
│   └── hooks/               the harness-neutral AI-memory loader
├── claude/skills/           Claude-only overlay: a HARNESS-BOUND file, one real
│                            reference for session-launch conveniences, the rest
│                            composed from shared/skills/ by relative symlink
├── claude/hooks/            Claude-only SessionStart adapter (wraps the shared loader)
├── pi/                      pi adapter: extensions, agent defs, settings.example.json, docs (see pi/README.md)
├── claude/marketplace/      Claude Code local marketplace
│   ├── plugins/weft/
│   │   └── skills/          symlinks back into ../../../../../shared/skills/
│   ├── plugins/frontend-design/
│   │   └── skills/          symlinks back into ../../../../../shared/skills/
│   ├── plugins/blog-post/
│   │   └── skills/          symlinks back into ../../../../../shared/skills/
│   ├── plugins/forgejo/
│   │   └── skills/          symlinks back into ../../../../../shared/skills/
│   └── plugins/flow/
│       ├── skills/          symlinks back into ../../../../../shared/skills/
│       └── hooks/           SessionStart hook (flow bootstrap injection)
├── scripts/                 the ai-stack install/verify CLI (pi symlinks + settings merge)
├── tests/                   test suite — `bash tests/run.sh [shared|claude|pi|cross|all]`
└── docs/                    specs, plans and handover reports (docs/{specs,plans,reports}/)
```

`shared/skills/` is the single source of truth — including the `flow-*`
workflow set, which is the workflow layer on BOTH harnesses: pi reads the
whole directory in place through the settings.json `skills` array, and
Claude Code consumes it through the `flow` plugin
(`claude/marketplace/plugins/flow/skills/<name>` symlinks back into it).
Each harness injects the `flow-using-skills` bootstrap its own way — pi
through the `flow-skills.ts` extension, Claude Code through the flow
plugin's SessionStart hook — kept byte-identical by
`tests/flow-bootstrap-parity.test.mjs`. Edits happen in `shared/skills/`;
every harness picks up the change.

Each `SKILL.md` is written harness-neutral — its top-of-file invocation hint
refers to the harness's native skill mechanism, and sibling-skill references
use bare names (`journal-update`, not `weft:journal-update`).

### Global doctrine — `shared/agents/GLOBAL.md`

`shared/agents/GLOBAL.md` is the single source for always-apply operating doctrine (workflow, TDD, commit convention, principles, communication style, Context7 usage, the Flutter/Dart CI ritual, Python via `uv`, and Forgejo forge routing). Each harness reads its own native instruction file, so both paths symlink back to this one.

Run `scripts/ai-stack install` to deploy both tenants — the Pi symlinks and
settings.json merge, plus the `~/.claude/CLAUDE.md` doctrine symlink;
`scripts/ai-stack verify` checks both. Use `--pi` or `--claude` to do one.
Registering the marketplace and installing plugins stay manual by necessity:
they are slash commands inside Claude Code, and `install --claude` prints them.

This is the doctrine layer — hand-authored, stable, loaded natively (not via a hook), highest instruction authority. It's distinct from the **AI Memory** layer (`$WEFT_GRAPH/pages/AI Memory.md` — typically `~/Documents/fiat-codex` — written by `memory-update`), which holds agent-learned preferences and project state. Rule of thumb, three ways: a rule you always follow on any machine → `GLOBAL.md`; a fact the agent learned about you or a project → AI Memory; a fact true only inside one harness (a tool quirk, a plugin only that tool has, a setting in its own config) → that harness's `## Harness: [[Name]]` section of AI Memory, which is injected only when that tool is the one running. When a learned fact hardens into permanent doctrine, promote it here and drop the memory bullet.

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

The plugin also ships a `SessionStart` hook (`claude/marketplace/plugins/weft/hooks/hooks.json`, which invokes `${CLAUDE_PLUGIN_ROOT}/hooks/claude-session-start.sh` — a symlink into `claude/hooks/`) that injects the AI Memory hub page (`$WEFT_GRAPH/pages/AI Memory.md`) into every session as the cheap always-loaded baseline; `weft:recall-memory` is the on-demand depth layer. SessionStart requires the hook to emit `additionalContext` JSON, so the adapter wraps the harness-neutral `shared/hooks/load-ai-memory.sh` output, invoking it as `load-ai-memory.sh claude`. The loader is harness-neutral precisely *because* the harness name is an argument rather than something it derives: it slices the hub on two flat axes — the current project, and the harness it was told it is serving. The agent's recall path is pure file I/O — `{{query}}` blocks (a Logseq-era affordance) are never on it.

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

### Claude Code — `flow` plugin

The `flow-*` workflow set — the same files pi runs, symlinked from
`shared/skills/`: the check-for-a-skill-first rule, brainstorming,
planning, workspace, plan execution, TDD, debugging, verification,
handover, finishing, codebase audit, and pull-request review both ways
(receiving and reviewing). A `SessionStart` hook injects the
`flow-using-skills` bootstrap at session start and after compaction —
Claude Code's peer of pi's `flow-skills.ts` extension, held
byte-identical by `tests/flow-bootstrap-parity.test.mjs`.

Install:

```sh
/plugin install flow@fiatcode
```

This plugin replaces the official `superpowers` and `pr-review-toolkit`
plugins as the workflow layer on Claude Code; both are uninstalled.

### `ledger-driven-development` — shared skill, Claude plugin

Single-skill plugin for running a multi-story epic as an architect session that
specs, hands off, and verifies, backed by a durable decision ledger that survives
context compaction.

- `ledger-driven-development:ledger-driven-development`

Install on Claude Code:

```sh
/plugin install ledger-driven-development@fiatcode
```

The skill's canonical content lives in `shared/skills/` and is harness-neutral
(experiment — `docs/specs/2026-08-28-ledger-harness-agnostic-handoff-design.md`):
architect and build sessions converse through a per-unit file mailbox, so any
pair of harnesses works, in either role. Pi picks the skill up in place through
the `skills` array in its settings — nothing to install there. The Claude tier
at `claude/skills/` keeps one real file, the `harness-upgrades.md` reference
naming Claude-only conveniences (named background sessions, cross-session
messaging, the background mailbox watch), and composes the full skill directory
from symlinks. Guarded by `tests/ledger-skill.test.mjs`.

### The tier rule, and how it is enforced

Put a thing in `shared/` unless a harness forces otherwise. Both directions are
tested:

- `tests/skills-content-guard.test.mjs` — content in `shared/skills/` stays
  harness-neutral, because Pi reads that tree in place.
- `tests/tier-boundary.test.mjs` — every unit in `claude/` or `pi/` that could
  plausibly have been shared states *why* it is not, and nothing in `shared/`
  claims to be harness-bound.

The justification is a `harness-bound: <reason>` comment in code files, or a
sibling `HARNESS-BOUND` file for a skill directory (`SKILL.md` is prompt text —
metadata does not belong in it, and an unknown frontmatter key risks the harness
rejecting the file). Reasons must be at least 30 characters, so the marker
cannot decay into a rubber stamp. Manifests, example settings, READMEs and
symlinks are out of scope: a manifest for one harness cannot be shared, so
justifying it would be noise.

Each suite declares its tier in a header comment (`# tier: pi`,
`// tier: cross`), so `bash tests/run.sh pi` runs the Pi suites plus the cross
suites — the ones either side can break — and skips the rest. Nothing is
hand-listed in the runner: a suite with no tier line runs in every target and
is named in the summary.

### Shared skills

No install step on either harness. The `skills` array in
`pi/settings.example.json` registers `shared/skills/` in place through pi's
native discovery, and Claude Code reads the same directories through the
`flow` plugin's symlinks, so a new directory under `shared/skills/` is live
on the next session with nothing to re-link — provided it is a `flow-*`
directory, which `tests/flow-skills.test.mjs` requires to be linked into the
plugin. Each harness injects the flow bootstrap itself: the
`flow-skills.ts` extension at pi session start and after compaction, the
flow plugin's SessionStart hook on Claude Code.

The whole deployment (symlinks, settings merge) is installed by
`scripts/ai-stack install` and checked by `scripts/ai-stack verify`. Verify
also stats every registered `skills` path: a directory named in settings but
missing on disk loads zero skills, and a text-only check would call that green.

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
  typically `~/Documents/fiat-codex`) to the system prompt on every turn,
  sliced to the current project and to its own harness — it names itself via
  the exported `HARNESS` constant, the peer of the shell loader's argument.
  Silent no-op when the hub is missing or empty — same failure-mode contract
  as the shell hook. `recall-memory` is the on-demand depth layer, same as on
  the other harnesses.
- **Not** a `pi install`-able package. ai-stack stays a directory repo so both
  harnesses share one artifact.

## Identity

Marketplace and plugin authored as `fiatcode <103254895+fiatcode-gh@users.noreply.github.com>` — personal persona, distinct from the work identity used in work repos.
