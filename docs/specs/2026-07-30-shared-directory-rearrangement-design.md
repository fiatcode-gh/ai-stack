# Shared Directory Re-arrangement — Design

**Date:** 2026-07-30
**Status:** Approved (design); pending implementation plan
**Driver:** "Fix the leaks" — tidy the tracked layout without disturbing the working architecture.

## 1. Context & motivation

`ai-stack` houses customization for three AI coding harnesses (Claude Code, Pi,
and — until now — Codex CLI). Its architecture is **canonical sources +
per-harness adapters**: `agents/`, `skills/`, and `hooks/` are the
harness-agnostic single-source-of-truth, while `claude/` and `pi/` are
per-harness packaging that symlinks back into the canonical dirs. One
`SKILL.md` serves every harness; one `GLOBAL.md` is the doctrine for all.

That spine is sound and is **pinned in place** by external symlinks and
absolute paths on the user's machines (`~/.claude/CLAUDE.md`,
`~/.agents/skills/*`, `~/.pi/agent/settings.json`, the registered Claude
marketplace). Any re-arrangement must respect those.

The layout's weaknesses are small leaks, not structural rot:

1. The canonical/adapter principle is implicit — a newcomer must read the
   README to learn which top-level dirs are canonical vs. adapters.
2. `pi/` mixes source (`extensions/`, `themes/`, `agents/`) with loose
   process docs (`FIELD-TEST-REPORT-I.md`, `LADDER-CHECK.md`,
   `LADDER-CHECK-PROMPT.txt`).
3. Two homes for plans: an orphan `docs/plans/` alongside the live
   `docs/superpowers/{specs,plans}/`.
4. Top-level `agents/` (doctrine) collides in name with `pi/agents/`
   (Pi subagent definitions).
5. **Codex CLI has been uninstalled for good** — its repo-side support is now
   dead weight (a leak), consistent with the earlier `chore: drop OpenCode
   support` prune.

## 2. Goals / Non-goals

**Goals**

- Make the canonical/adapter split explicit via a `shared/` directory.
- Resolve the `agents/` name collision (subsumed by the `shared/` move).
- Consolidate `pi/` process docs into `pi/docs/`.
- Collapse to a single plans convention.
- Prune all Codex-CLI-specific code, tests, and docs (not the `openai-codex`
  provider fixtures — those stay, §4.2).
- Sweep the dead `.sdd/` scratch dir from disk.

**Non-goals**

- Moving the `claude/` or `pi/` adapter directories (they stay put).
- Rewriting historical specs/plans (point-in-time records keep their old paths).
- Changing any skill's behavior or the doctrine's content.
- Touching anything related to Pi's `openai-codex` **provider** — a Pi model
  backend, wholly unrelated to the Codex CLI harness. All of it stays: the
  `pi/settings.example.json` `defaultProvider`, the `statusline.ts` quota gauge
  and `model-ladder.ts` ladder, their tests (`statusline.test.mjs`,
  `model-ladder.test.mjs`), and `tests/fixtures/codex/` (provider-quota fixtures
  consumed by `statusline.test.mjs`).

## 3. Target layout

```
ai-stack/
├── shared/                      ← canonical, harness-agnostic single-source-of-truth
│   ├── agents/GLOBAL.md         (doctrine)
│   ├── skills/…                 (9 skills)
│   └── hooks/                   (2 files after Codex prune)
│       ├── load-ai-memory.sh    (shared loader)
│       └── claude-session-start.sh  (Claude adapter)
├── claude/marketplace/…         (symlinks re-pointed into shared/)
├── pi/
│   ├── agents/  extensions/  themes/   (unchanged)
│   ├── docs/                    ← NEW: collected pi process docs
│   │   ├── FIELD-TEST-REPORT-I.md
│   │   ├── LADDER-CHECK.md
│   │   └── LADDER-CHECK-PROMPT.txt
│   ├── README.md
│   └── settings.example.json
├── tests/
└── docs/
    └── superpowers/{specs,plans}/   (single plans convention)
```

Top level becomes `shared`, `claude`, `pi`, `tests`, `docs` — the `agents`
collision disappears because no bare `agents/` sits at top level anymore.

## 4. Change inventory

### 4.1 The `shared/` move

- `git mv agents shared/agents`
- `git mv skills shared/skills`
- `git mv hooks shared/hooks` (after the Codex prune in §4.2)
- Cross-skill reference symlinks *inside* `skills/` (e.g.
  `find-todo/references/conventions.md -> ../../journal-update/…`) are
  **unaffected** — the whole subtree moves together, so relative links hold.
- Hook internals are **unaffected**: `claude-session-start.sh` locates
  `load-ai-memory.sh` via `dirname "$0"`, not a hardcoded path.

### 4.2 Codex prune (do BEFORE the hooks move)

Delete:

- `hooks/codex-session-start.sh` (the Codex-CLI session-start adapter)
- `tests/codex-session-start.test.sh` (its test)

Edit:

- `tests/run.sh` — drop the `codex-session-start.test.sh` invocation (2 lines).
- `README.md` — remove the entire `### Codex CLI` section (the `~/.codex`
  doctrine install, the `~/.codex/hooks.json` fragment, and its verify steps);
  trim the remaining Codex-CLI prose: intro line ("Claude Code, Pi, Codex,
  etc." → "Claude Code, Pi, etc."), layout comment ("Claude and Codex
  session-start adapters" → "Claude session-start adapter"), doctrine line
  ("Claude, Codex, and Pi" → "Claude and Pi"), shared-skills line ("Codex and
  Pi discover" → "Pi discovers"), the `### Shared skills — Codex and Pi`
  heading → `### Shared skills — Pi`, and the Pi-section line "discovered
  natively from `~/.agents/skills/`, shared with Codex" → drop "shared with
  Codex".
- `skills/recall-memory/SKILL.md` and
  `skills/memory-update/references/memory-schema.md` — each has one sentence,
  "The session-start adapters (Claude Code and Codex) and the Pi…"; drop the
  Codex clause (→ "The session-start adapter (Claude Code) and the Pi…").

**Critical distinction — two different "codex":**

- **Codex CLI harness** (what was uninstalled) → pruned above.
- **`openai-codex` Pi provider** (a model backend; the statusline quota gauge
  and the model ladder) → **stays entirely**. Do NOT delete
  `tests/fixtures/codex/` — those three fixtures (`cf-challenge.html`,
  `usage-plus-{fresh-window,midwindow}.json`) are consumed by
  `statusline.test.mjs` for provider-quota parsing, not the CLI. Likewise
  `statusline.ts`, `model-ladder.ts`, `settings.example.json`, and their tests
  are untouched.

**Also stays:** every `fiat-codex` reference — that is the weft **graph path**
(`~/Documents/fiat-codex`), not the CLI. It appears throughout the skills and
README and must not be trimmed.

### 4.3 `pi/` docs consolidation

- `git mv pi/FIELD-TEST-REPORT-I.md pi/docs/FIELD-TEST-REPORT-I.md`
- `git mv pi/LADDER-CHECK.md pi/docs/LADDER-CHECK.md`
- `git mv pi/LADDER-CHECK-PROMPT.txt pi/docs/LADDER-CHECK-PROMPT.txt`

Reference touch-ups:

- `pi/README.md` (×2) — `FIELD-TEST-REPORT-I.md` → `docs/FIELD-TEST-REPORT-I.md`.
- `pi/docs/LADDER-CHECK.md` — its `cat pi/LADDER-CHECK-PROMPT.txt` command path
  → `cat pi/docs/LADDER-CHECK-PROMPT.txt`.

Historical plan/spec docs under `docs/superpowers/` that mention the old
`pi/LADDER-CHECK.md` path are deliberately left as-is (point-in-time records;
see §8).

### 4.4 `docs/plans/` fold

- `git mv docs/plans/2026-07-02-pi-port-fixes.md docs/superpowers/plans/`
- Remove the now-empty `docs/plans/`.

### 4.5 `.sdd/` sweep

- `rm -rf .sdd/` from disk. It is gitignored (a relic of the retired native
  pi-sdd set); no git impact.

### 4.6 Claude marketplace symlink re-points (11)

Insert `shared/` into each target (depth unchanged — repo root is still 5 `../`
up from the link location):

Skills (9):

- `claude/marketplace/plugins/weft/skills/{find-todo,journal-update,memory-update,recall-memory,retrofit,memory-gc}`
- `claude/marketplace/plugins/frontend-design/skills/frontend-design`
- `claude/marketplace/plugins/blog-post/skills/blog-post`
- `claude/marketplace/plugins/forgejo/skills/forgejo`

each `../../../../../skills/<name>` → `../../../../../shared/skills/<name>`.

Hooks (2):

- `claude/marketplace/plugins/weft/hooks/{claude-session-start.sh,load-ai-memory.sh}`
  each `../../../../../hooks/<f>` → `../../../../../shared/hooks/<f>`.

### 4.7 Test edits (move-related)

- `tests/load-ai-memory.test.sh:13` — `HOOK="$HERE/../hooks/load-ai-memory.sh"`
  → `../shared/hooks/load-ai-memory.sh`.
- `tests/shared-skills-config.test.sh:22` — the grep target
  `for skill in ~/Development/Projects/fiatcode/ai-stack/skills/*; do` →
  `…/ai-stack/shared/skills/*; do`. This asserts against **both** `README.md`
  and `pi/README.md`, so both READMEs' install loops must change in lockstep.
- The harness-private-skills guard regex keeps its `codex` alternative as a
  defensive check (optional to trim; default: leave).
- `tests/explore-upstream-drift.test.mjs`, `tests/model-ladder.test.mjs`,
  `tests/helpers/agent-md.mjs` reference `pi/agents/…` — **unaffected** (pi/
  doesn't move).

### 4.8 README + docs prose (move-related)

- `README.md` — insert `shared/` into: the layout diagram, the three doctrine
  `ln -sf` commands (now two, post-prune), the shared-skills install loop, and
  the "single source of truth" prose.
- `pi/README.md` — insert `shared/` into its shared-skills install loop.
- `pi/extensions/model-ladder.ts:74` comment references `pi/agents/Explore.md`
  — **unaffected**.

## 5. External rewiring (user-run, one-time, per machine)

After the repo changes land, re-run on each machine:

```sh
# Doctrine (2 symlinks — Codex dropped)
ln -sf ~/Development/Projects/fiatcode/ai-stack/shared/agents/GLOBAL.md ~/.claude/CLAUDE.md
ln -sf ~/Development/Projects/fiatcode/ai-stack/shared/agents/GLOBAL.md ~/.pi/agent/AGENTS.md

# Shared skills (9 symlinks — Pi still discovers here)
mkdir -p ~/.agents/skills
for skill in ~/Development/Projects/fiatcode/ai-stack/shared/skills/*; do
  ln -sfn "$skill" "$HOME/.agents/skills/$(basename "$skill")"
done
```

**Unaffected external paths** (their repo dirs don't move):

- `~/.pi/agent/settings.json` → `pi/extensions/*.ts`
- `~/.pi/agent/agents` → `pi/agents`
- Claude marketplace registration → `claude/marketplace`

**Removed external paths** (Codex prune): `~/.codex/AGENTS.md`,
`~/.codex/hooks.json`.

## 6. Verification plan

1. `sh tests/run.sh` — all suites green (post-prune: no codex-session-start
   suite; `statusline.test.mjs` still green confirms `tests/fixtures/codex/`
   was correctly kept).
2. Every Claude marketplace symlink resolves:
   `find claude -type l -exec test -e {} \; -o -print` prints nothing broken.
3. Every `~/.agents/skills/*` and the two doctrine symlinks resolve after
   rewiring.
4. Smoke-test each remaining harness: ask Claude and Pi to summarize the active
   global doctrine and list available skills — confirms doctrine + skills load.
5. `git status` clean except intended changes; `git log --follow` confirms
   history preserved through the moves.

## 7. Risks & mitigations

| Risk | Mitigation |
|---|---|
| Missing an external rewire → a harness *silently* loses doctrine/skills | Verification §6.3–6.4 explicitly checks resolution + harness smoke-test |
| README and `shared-skills-config.test.sh` drift apart | Change both READMEs' loops and the test grep in one commit; test enforces lockstep |
| Breaking a Claude marketplace symlink depth | Depth is unchanged (root still 5 up); only insert `shared/`; verify via §6.2 |
| Accidentally deleting Pi's `openai-codex` provider config | Explicitly scoped out (§2, §4.2) — it is a provider name, not the CLI |
| Deleting `tests/fixtures/codex/` (looks like CLI leftovers) | They are `openai-codex` **provider**-quota fixtures used by `statusline.test.mjs` — verified; keep (§4.2) |
| Trimming a `fiat-codex` graph-path reference by mistake | Greps exclude `fiat-codex`; only bare Codex-CLI mentions are trimmed (§4.2) |
| Pruning Codex is premature | Fully git-recoverable; user confirmed "gone for good" |

## 8. Out of scope / deliberately untouched

- Historical specs/plans under `docs/superpowers/` (keep their original paths).
- `pi/extensions/*`, `pi/themes/*`, `pi/agents/*` (don't move).
- `claude/marketplace/` directory location (only its symlink targets change).
- Skill behavior and doctrine content.
- `.superpowers/` and `.worktrees/` (live ignored scratch; leave alone).
