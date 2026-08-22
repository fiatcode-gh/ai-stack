# Strengthening the per-harness tier boundary

Date: 2026-08-22
Status: approved (design)

## Why

ai-stack has three tiers — `shared/` (harness-neutral), `claude/`
(Claude Code only), `pi/` (pi only). The README states the rule: put a
thing in `shared/` unless a harness forces otherwise. In practice the
boundary is weaker than the README implies, and weak asymmetrically.

Five concrete gaps, found by reading what actually enforces the rule:

1. **`verify` is half blind.** `verify()` in `scripts/ai-stack` calls
   only `verify_pi`. The script header says so out loud: "Pi is the only
   tenant... Claude Code is not installed from here." Nothing checks the
   `~/.claude/CLAUDE.md` symlink, the nine
   `claude/marketplace/plugins/*/skills/*` symlinks into
   `shared/skills/`, or whether `marketplace.json` and the `plugins/`
   tree agree. A dangling weft plugin symlink is silently green today.
   That is the same failure mode `check_pi_skills_paths` was written to
   catch on the pi side, never applied to the Claude side.

2. **The adapter layer is asymmetric.** The pi memory adapter lives in
   `pi/extensions/ai-memory.ts`. The Claude memory adapter lives in
   `shared/hooks/claude-session-start.sh` — a Claude-named file, holding
   only Claude SessionStart contract code, inside the harness-neutral
   tier.

3. **Tier guards run in one direction only.**
   `tests/skills-content-guard.test.mjs` proves `shared/skills/` is
   harness-neutral. `tests/ledger-skill.test.mjs` proves the Claude
   skill tier is wired, and says explicitly that it never checks
   neutrality. Nothing proves a file under `claude/` or `pi/` actually
   *needs* to be there. The rule "shared unless forced" is doctrine with
   no test behind it, so either tenant can silently accumulate content
   that belonged in `shared/`.

4. **`tests/` has no tier dimension.** `tests/run.sh` globs all 21
   suites. Which tier a suite covers is knowable only by opening it, and
   a pi-only change runs everything.

5. **`docs/` is split by toolset, not by content kind.**
   `docs/superpowers/{specs,plans}` (70 files) and `docs/flow/{specs,plans}`
   (5 files) hold the same kind of artifact. The directory name records
   which skill set wrote the file. That is the same leak as gap 2, one
   level up: an artifact branded with the tool that produced it.

## Non-goals

- No repo split. The previous discussion settled that: `shared/` is the
  repo's whole value, and splitting forces it into duplication, a
  submodule, or an asymmetric dependency. Two cross-harness tests
  (`memory-injector-parity`, `skills-content-guard`) could not exist
  across two repos.
- No rename of `shared/hooks/` to `shared/lib/`. After gap 2 is fixed it
  holds one file, but it is still a hook loader, and the rename ripples
  through pi comments and a dozen historical docs for no gain.
- No change to `shared/agents/GLOBAL.md:51`, which names both harnesses
  inline (`AskUserQuestion` in Claude Code, `rpiv-ask-user-question` in
  pi). It is a leak on paper, but it is the honest phrasing, and
  doctrine that cannot name a tool would be worse.
- `verify_claude` does not inspect `~/.claude` plugin-install state. See
  the decision below.

## Item 5 — Fold `docs/` into `docs/{specs,plans,reports}`

Sequenced first, because items 1 to 4 produce a spec and a plan into
`docs/` themselves. Renaming first means those land in the final
location and never move. This spec is written to the new path directly.

Target:

```
docs/specs/     design records   (was docs/superpowers/specs, docs/flow/specs)
docs/plans/     implementation plans (was .../plans)
docs/reports/   handover reports, git-excluded (was docs/flow/reports)
```

The two source trees have **no filename collisions**, so the merge is a
plain `git mv` per file with no renaming.

### Decision: rewrite in-docs cross-references

63 path occurrences across 31 files inside `docs/` point at
`docs/superpowers/...` or `docs/flow/...`. Rewrite them. A reader or an
agent follows those references to find a sibling document, and a path
that no longer resolves is worse than one that is slightly
anachronistic. This is a rename, not a claim about history. Apply
mechanically, then read the whole diff for any passage where the new
path makes the surrounding prose false.

### Decision: the convention is owned by `shared/agents/GLOBAL.md`

This is the part that is not a `git mv`. Two skill sets write these
files and each hardcodes its own path:

- upstream superpowers defaults to `docs/superpowers/specs/`, overridable
  only by a stated user preference
- `shared/skills/flow-brainstorming`, `flow-writing-plans` and
  `flow-handover` hardcode `docs/flow/{specs,plans,reports}/`

This repo has no `CLAUDE.md` or `AGENTS.md` of its own, so there is no
repo-local place for the preference. And the convention is not
repo-specific — it should hold in every project. So it goes in
`GLOBAL.md` as one doctrine line: design records in `docs/specs/`, plans
in `docs/plans/`, handover reports in `docs/reports/` (git-excluded).
That overrides the superpowers default everywhere, and the three
`flow-*` skills are edited to cite the same paths rather than inventing
their own.

`GLOBAL.md` is the right tier because the convention is harness-neutral:
it constrains both toolsets identically.

### Files touched (item 5)

Live references outside `docs/`, all must change:

| Path | What |
| --- | --- |
| `.gitignore:10` | comment naming `docs/superpowers/{specs,plans}/` |
| `README.md:38` | layout tree comment |
| `pi/agents/Explore.md:15` | design-doc citation |
| `pi/extensions/qwen-token-plan-catalog.ts:19` | design-doc citation |
| `pi/README.md:27,334` | design-doc citations |
| `tests/flow-skills.test.mjs:41,48,74` | required-phrase assertions |
| `shared/skills/flow-brainstorming/SKILL.md:24` | output path |
| `shared/skills/flow-writing-plans/SKILL.md:9` | output path |
| `shared/skills/flow-handover/SKILL.md:18,26` | output path + `.git/info/exclude` line |
| `shared/agents/GLOBAL.md` | new doctrine line |

The three assertions in `tests/flow-skills.test.mjs` are short path
fragments, so they survive a re-flow of the skill prose. Keep them
short when updating.

An existing local `.git/info/exclude` line reads `docs/flow/reports/`.
It becomes stale, not broken. The plan adds the new line rather than
assuming the old one covers it.

## Item 2 — Move the Claude adapter out of `shared/`

```
claude/hooks/claude-session-start.sh    real file (git mv from shared/hooks/)
claude/hooks/load-ai-memory.sh          symlink -> ../../shared/hooks/load-ai-memory.sh
```

The sibling symlink is load-bearing, not decoration. The adapter locates
its loader as `$DIR/load-ai-memory.sh`, where `$DIR` is its own
directory. Inside the plugin that resolves because both are symlinked
side by side; the canonical tree needs the same pair so it stays
directly runnable, which is exactly what
`tests/load-ai-memory.test.sh:226` does.

One plugin symlink retargets:

| Link | Was | Becomes |
| --- | --- | --- |
| `claude/marketplace/plugins/weft/hooks/claude-session-start.sh` | `../../../../../shared/hooks/claude-session-start.sh` | `../../../../hooks/claude-session-start.sh` |
| `claude/marketplace/plugins/weft/hooks/load-ai-memory.sh` | into `shared/` | unchanged |

**Runtime behaviour is identical.** `${CLAUDE_PLUGIN_ROOT}/hooks/` still
holds both names, so `$DIR` resolution and `hooks.json` are untouched.

Also touched: `tests/load-ai-memory.test.sh:226` (canonical path), and
the two stale cross-tier comments at `shared/hooks/load-ai-memory.sh:22`
and `:114`, which name the Claude adapter by its old location.

Result: `shared/hooks/` holds exactly one genuinely neutral file, whose
harness is an argument rather than something it derives.

## Item 1 — Symmetric install and verify

`scripts/ai-stack` gains a Claude tenant alongside the pi one.

New paths: `CLAUDE_DIR="$HOME/.claude"`,
`MARKETPLACE="$ROOT/claude/marketplace"`.

`verify_claude()` — three hard checks:

1. `check_symlink` on `$CLAUDE_DIR/CLAUDE.md` against `$GLOBAL_MD`,
   reusing the existing helper.
2. Every symlink under `claude/marketplace/plugins/*/skills/` and
   `.../hooks/` resolves to an existing path. This is the dangling-link
   hole; a broken skill symlink loads zero skills and reads as green
   today.
3. `marketplace.json` and the `plugins/` tree agree in **both**
   directions: each `plugins[].source` exists as a directory containing
   `.claude-plugin/plugin.json`, and each directory present under
   `plugins/` appears in the manifest. Needs `node`, guarded the same way
   `check_pi_settings` guards it.

`install_claude()`:

- creates the `~/.claude/CLAUDE.md` symlink through the existing `link()`
  helper — this is the step the README currently calls manual
- prints the two `/plugin` commands as instructions, since only Claude
  Code itself can run them

### Decision: verify does not inspect Claude plugin-install state

`verify_claude` checks repo-side wiring plus the one symlink we own. It
does **not** read `~/.claude` to confirm the marketplace is registered or
the plugins installed. That state lives in Claude Code's own config
format, which is not ours to depend on: a format change there would turn
our verify red for no real fault. Repo wiring plus the symlink is honest
coverage. If machine-side coverage is wanted later it should be a
`warncheck`, never a `fail`.

### Command line

```
usage: ai-stack {install|verify} [--pi|--claude|--all] [--dry-run]
```

`--all` runs both tenants and is the default, so bare
`scripts/ai-stack install` does the pi work it does today **and** creates
the `~/.claude/CLAUDE.md` symlink. That is a deliberate behaviour change:
the point of the item is that a bare `verify` covers the whole
deployment rather than half of it. `--pi` keeps its current meaning, so
existing pinned invocations behave exactly as before.

The script header comment claiming "Pi is the only tenant, so there is no
tenant selection" is corrected, and `usage()` is rewritten.

## Item 3 — Tier guard, `tests/tier-boundary.test.mjs`

A new suite asserting that every harness-bound unit says **why** it is
harness-bound.

### Scope

Covered — units that could plausibly have lived in `shared/`:

- `claude/skills/*/`
- real files (not symlinks) in `claude/hooks/`
- `pi/extensions/*.ts`
- `pi/agents/*.md`

Not covered — structurally harness-bound by definition, where a
justification would be noise: `marketplace.json`, `plugin.json`,
`hooks.json`, symlinks, `*.example.json`, `README.md`, `docs/`. A
manifest for harness X cannot be shared.

### Marker form

Deliberately different by medium:

- **code files** (`.ts`, `.sh`) — a `harness-bound: <reason>` comment
  line in the header block, matching the explanatory-header style both
  already use
- **skill directories** — a sibling `HARNESS-BOUND` file holding the
  reason

`SKILL.md` content is prompt text fed to a model. Metadata does not
belong in it, and an unknown frontmatter key risks the harness rejecting
the file. The sibling file keeps the prompt clean. The guard reads both
forms.

### Assertions

1. Every in-scope unit has a marker.
2. The reason is at least 30 characters, so the marker cannot decay into
   a rubber stamp.
3. **Inverse direction:** no file under `shared/` carries a
   `harness-bound:` marker. One that does means something sits in the
   wrong tier.

Dependency-free, matching the house style of the sibling `.mjs` suites.

## Item 4 — Per-tier test targets

```
tests/run.sh [shared|claude|pi|cross|all]     default: all
```

`run.sh` discovers suites by glob on purpose — its header says "nothing
is hand-listed". A hand-written tier list in the runner would regress
that. Instead each suite declares its own tier in a header line the
runner greps, the same shape item 3 uses:

```
# tier: pi        (in .sh suites)
// tier: cross    (in .mjs suites)
```

A target runs **its own tier plus `cross`**, because cross suites are
exactly the ones either side can break.

A suite with no tier line runs in **every** target — fail-safe, so a new
suite is never silently skipped — and `run.sh all` prints a note naming
untiered suites.

### Tier assignment for the current 21 suites

| Tier | Suites |
| --- | --- |
| `shared` | `flow-receiving-pr-reviews`, `flow-reviewing-prs`, `flow-skills`, `forgejo-context-collector`, `skills-content-guard`, `slice-size` |
| `pi` | `ai-memory`, `explore-upstream-drift`, `flow-skills-extension`, `model-ladder`, `qwen-token-plan-catalog`, `statusline`, `statusline-extension`, `thinking-collapse`, `thinking-collapse-render` |
| `claude` | `ledger-skill` |
| `cross` | `install`, `load-ai-memory`, `memory-injector-parity`, `shared-skills-config`, `tier-boundary` (new) |

`load-ai-memory` is `cross` because it drives the shared loader and the
Claude adapter together. `shared-skills-config` is `cross` because it
checks pi settings pointing at `shared/`.

## Order and testing

1. Item 5 — docs consolidation (mechanical, unblocks clean paths)
2. Item 2 — move the Claude adapter
3. Item 1 — symmetric install and verify
4. Item 3 — tier guard
5. Item 4 — per-tier test targets

TDD applies throughout. Items 3 and 4 are themselves tests, so they are
written red against the current tree and go green as the tree is
corrected — item 3's red run is the inventory of every unit still
missing a justification.

`bash tests/run.sh` must be green at the end of every item, not only at
the end of the sequence.

## Risks

- **Item 5 touches 40-plus files.** The mechanical part is safe; the risk
  is a passage where the rewritten path makes surrounding prose false.
  Mitigation: read the full diff, do not trust the `sed`.
- **Item 2 changes a symlink the running harness reads.** Mitigation: the
  plugin directory keeps both filenames, so the change is invisible at
  runtime; verified by running the canonical adapter directly, which the
  shell suite already does.
- **Item 3 may reveal that a `claude/` or `pi/` unit has no honest
  justification.** That is the guard working, not a defect. Such a unit
  should move to `shared/`, which is a separate change and out of scope
  here — the plan records it instead of forcing a bad reason.
