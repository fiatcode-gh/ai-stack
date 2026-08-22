# Shared Directory Re-arrangement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Re-organize ai-stack's tracked layout around an explicit `shared/` directory of canonical sources, prune the uninstalled Codex CLI, and tidy stray docs/dirs — without breaking the symlink wiring that three harnesses depend on.

**Architecture:** This is a behavior-preserving refactor, not a feature. The repo's model is "canonical sources + per-harness adapters": `agents/`, `skills/`, `hooks/` are the single-source-of-truth; `claude/` and `pi/` symlink back into them. We move the three canonical dirs under a new `shared/`, re-point the symlinks and prose that reference them, delete the dead Codex-CLI adapter, and consolidate loose docs. The existing test suite (`tests/run.sh`) is the regression guard — there are no new features to TDD, so the discipline is "keep the suite green and the symlinks resolving at every commit."

**Tech Stack:** POSIX sh, git (use `git mv`/`git rm` to preserve history), Node.js test runners (`*.test.mjs`), Markdown docs.

## Global Constraints

These apply to EVERY task. Read them before each one.

1. **TWO DIFFERENT "CODEX" — do not confuse them.**
   - **Codex CLI harness** (uninstalled) → PRUNE: `hooks/codex-session-start.sh`, `tests/codex-session-start.test.sh`, the README `### Codex CLI` section, and prose naming Codex as a *harness that reads doctrine/skills* ("and Codex", "shared with Codex", "Codex and Pi").
   - **`openai-codex` Pi PROVIDER** (a model backend) → KEEP ALL OF IT: `pi/extensions/statusline.ts`, `pi/extensions/model-ladder.ts`, `pi/settings.example.json` (`defaultProvider: openai-codex`), `tests/statusline.test.mjs`, `tests/model-ladder.test.mjs`, and **`tests/fixtures/codex/`** (those 3 fixtures are consumed by `statusline.test.mjs` for provider-quota parsing — deleting them breaks the suite). Provider/quota/model mentions of "codex" in `pi/README.md` (e.g. "Terra on Codex", "Codex Plus", "codex login missing", "chatgpt.com/backend-api/codex/usage") all STAY.
   - **`fiat-codex`** → KEEP: that is the weft **graph path** (`~/Documents/fiat-codex`), not the CLI. Never trim it.
   - Rule of thumb when unsure: if "codex" is about *quota, models, auth, or a usage endpoint*, it is the provider — keep it. If it is about *a harness reading doctrine or discovering skills*, it is the CLI — prune it.
2. **Do NOT move `claude/` or `pi/`** — only their symlink *targets* and prose *paths* change.
3. **Do NOT rewrite historical specs/plans** under `docs/superpowers/` — they are point-in-time records and keep their original paths.
4. **Do NOT change skill behavior or doctrine content**, except the exact Codex-clause trims specified.
5. **Use `git mv` / `git rm`** for all moves/deletes so history is preserved.
6. **Two different `skills` paths:** the repo path `…/ai-stack/skills/` becomes `…/ai-stack/shared/skills/`; the external discovery path `~/.agents/skills/` is UNCHANGED. Likewise `~/.claude/`, `~/.pi/`, `~/.codex/` home paths are external — only the repo side of a symlink target changes in Tasks 1–4.
7. **Green gate:** after each of Tasks 1–4, `sh tests/run.sh` must pass and no Claude marketplace symlink may dangle. Task 5 is USER-EXECUTED (rewires the home directory) — subagents must STOP and hand off before it.
8. **Commits:** Conventional Commits (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`). One commit per task unless noted.

---

## File Structure

| Path | Responsibility | Action |
|---|---|---|
| `shared/agents/GLOBAL.md` | canonical doctrine | moved from `agents/` |
| `shared/skills/*` (9 skills) | canonical SKILL.md sources | moved from `skills/` |
| `shared/hooks/{load-ai-memory.sh,claude-session-start.sh}` | shared loader + Claude adapter | moved from `hooks/` (codex adapter deleted first) |
| `hooks/codex-session-start.sh` | Codex-CLI adapter | **deleted** |
| `tests/codex-session-start.test.sh` | its test | **deleted** |
| `pi/docs/{FIELD-TEST-REPORT-I.md,LADDER-CHECK.md,LADDER-CHECK-PROMPT.txt}` | pi process docs | moved from `pi/` |
| `docs/superpowers/plans/2026-07-02-pi-port-fixes.md` | orphan plan | moved from `docs/plans/` |
| `claude/marketplace/plugins/*/skills/*`, `…/weft/hooks/*` | marketplace symlinks | re-pointed into `shared/` |
| `README.md`, `pi/README.md` | living docs | prose paths + codex trims |
| `tests/{run.sh,load-ai-memory.test.sh,shared-skills-config.test.sh}` | suite | path updates / codex removal |
| `pi/extensions/model-ladder.ts` | comment only | path + codex fix in a comment |

---

## Task 1: Prune Codex CLI support

**Files:**

- Delete: `hooks/codex-session-start.sh`, `tests/codex-session-start.test.sh`
- Modify: `tests/run.sh`, `README.md`, `pi/README.md`, `skills/recall-memory/SKILL.md`, `skills/memory-update/references/memory-schema.md`

**Interfaces:**

- Consumes: nothing (first task).
- Produces: a repo with no Codex-CLI code; `tests/run.sh` no longer runs a codex suite. Task 2 relies on `hooks/` now containing only `load-ai-memory.sh` + `claude-session-start.sh`.

- [ ] **Step 1: Baseline — confirm the suite is green before touching anything**

Run: `sh tests/run.sh`
Expected: all suites PASS (including `codex-session-start` for now).

- [ ] **Step 2: Delete the Codex-CLI adapter and its test**

```bash
git rm hooks/codex-session-start.sh tests/codex-session-start.test.sh
```

- [ ] **Step 3: Drop the codex suite from the test runner**

In `tests/run.sh`, remove the codex invocation and its trailing blank-line print. Replace:

```sh
sh "$HERE/codex-session-start.test.sh"
printf '\n'
sh "$HERE/shared-skills-config.test.sh"
```

with:

```sh
sh "$HERE/shared-skills-config.test.sh"
```

- [ ] **Step 4: Remove the README `### Codex CLI` section and the codex doctrine link**

In `README.md`:

- Delete the entire `### Codex CLI` section — everything from the line `### Codex CLI` up to (but not including) the next heading `### Pi`.
- In the `### Global doctrine` code block, delete the single line:

```sh
ln -sf ~/Development/Projects/fiatcode/ai-stack/agents/GLOBAL.md ~/.codex/AGENTS.md
```

(leaving the `~/.claude/CLAUDE.md` and `~/.pi/agent/AGENTS.md` lines).

- [ ] **Step 5: Trim Codex-CLI prose from README.md**

Apply these exact replacements:

| old | new |
|---|---|
| `(Claude Code, Pi, Codex, etc.)` | `(Claude Code, Pi, etc.)` |
| `symlinked to Claude, Codex, and Pi native instruction files` | `symlinked to Claude and Pi native instruction files` |
| `shared loader plus Claude and Codex session-start adapters` | `shared loader plus the Claude session-start adapter` |
| `while Codex and Pi discover one` | `while Pi discovers one` |
| `### Shared skills — Codex and Pi` | `### Shared skills — Pi` |
| `Both harnesses natively discover user skills from` | `Pi natively discovers user skills from` |
| `` Edits happen in `skills/`; all three harnesses pick up the change. `` | `` Edits happen in `skills/`; both harnesses pick up the change. `` |
| `` - **Skills** — discovered natively from `~/.agents/skills/`, shared with Codex. `` | `` - **Skills** — discovered natively from `~/.agents/skills/`. `` |

Note: the `skills/` repo-path in "Edits happen in `skills/`" is updated later in Task 2 — here only "all three harnesses" → "both harnesses".

- [ ] **Step 6: Trim the Codex clause from the two skill docs**

In `skills/recall-memory/SKILL.md`, replace:

```
The session-start adapters (Claude Code and Codex) and the Pi
```

with:

```
The session-start adapter (Claude Code) and the Pi
```

In `skills/memory-update/references/memory-schema.md`, replace the identical line:

```
The session-start adapters (Claude Code and Codex) and the Pi
```

with:

```
The session-start adapter (Claude Code) and the Pi
```

- [ ] **Step 7: Trim the Codex-CLI prose from pi/README.md (one line)**

In `pi/README.md`, replace:

```
- **Skills** — discovered natively from `~/.agents/skills/`, shared with Codex.
```

with:

```
- **Skills** — discovered natively from `~/.agents/skills/`.
```

Do NOT touch any other "codex" mention in `pi/README.md` — the rest are the `openai-codex` provider (Global Constraint 1).

- [ ] **Step 8: Verify no stray Codex-CLI references remain**

Run:

```bash
git grep -in codex -- README.md skills/ | grep -iv 'fiat-codex'
```

Expected: **no output** (README and skills now have only `fiat-codex` graph-path mentions, which the grep excludes).

Then sanity-check the provider mentions are intact:

```bash
git grep -c 'openai-codex' -- pi/ tests/
```

Expected: matches in `pi/extensions/*`, `pi/settings.example.json`, `tests/statusline.test.mjs`, `tests/model-ladder.test.mjs` (unchanged).

- [ ] **Step 9: Run the suite**

Run: `sh tests/run.sh`
Expected: all suites PASS; there is no longer a `codex-session-start` suite.

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "chore: drop Codex CLI support

Remove the codex-session-start adapter and its test, the README Codex CLI
section, and Codex-as-harness prose. The unrelated openai-codex Pi provider
(statusline gauge, model ladder, fixtures) is untouched."
```

---

## Task 2: Introduce `shared/` — move agents, skills, hooks

**Files:**

- Move: `agents` → `shared/agents`, `skills` → `shared/skills`, `hooks` → `shared/hooks`
- Re-point: 11 Claude marketplace symlinks (9 skills + 2 weft hooks)
- Modify: `tests/load-ai-memory.test.sh`, `tests/shared-skills-config.test.sh`, `README.md`, `pi/README.md`, `pi/extensions/model-ladder.ts`

**Interfaces:**

- Consumes: Task 1's prune (so `hooks/` holds only the two surviving scripts).
- Produces: the canonical trio under `shared/`; all marketplace symlinks and tests point at `shared/`. Tasks 3–4 are independent of this task's internals.

This task is atomic: the moves, symlink re-points, test edits, and doc edits land in ONE commit so the repo is never left with dangling links or a red suite mid-way.

- [ ] **Step 1: Baseline — confirm green**

Run: `sh tests/run.sh`
Expected: PASS.

- [ ] **Step 2: Move the three canonical dirs under a new `shared/`**

```bash
mkdir -p shared
git mv agents shared/agents
git mv skills shared/skills
git mv hooks shared/hooks
```

The cross-skill reference symlinks *inside* `shared/skills/` (e.g. `find-todo/references/conventions.md -> ../../journal-update/…`) move with the subtree and stay valid — no action needed. The hook scripts locate each other via `dirname "$0"`, so they keep working — no action needed.

- [ ] **Step 3: Re-point the 11 Claude marketplace symlinks**

Each link's target gains a `shared/` segment; the `../` depth is unchanged (repo root is still five levels up from each link). Run from the repo root:

```bash
cd claude/marketplace/plugins
for s in find-todo journal-update memory-update recall-memory retrofit memory-gc; do
  ln -sfn "../../../../../shared/skills/$s" "weft/skills/$s"
done
ln -sfn "../../../../../shared/skills/frontend-design" "frontend-design/skills/frontend-design"
ln -sfn "../../../../../shared/skills/blog-post"       "blog-post/skills/blog-post"
ln -sfn "../../../../../shared/skills/forgejo"         "forgejo/skills/forgejo"
ln -sfn "../../../../../shared/hooks/claude-session-start.sh" "weft/hooks/claude-session-start.sh"
ln -sfn "../../../../../shared/hooks/load-ai-memory.sh"       "weft/hooks/load-ai-memory.sh"
cd -
```

- [ ] **Step 4: Verify every marketplace symlink resolves**

Run:

```bash
find claude -type l ! -exec test -e {} \; -print
```

Expected: **no output** (no broken links). If anything prints, its target is wrong — fix before continuing.

- [ ] **Step 5: Update the hook-path test**

In `tests/load-ai-memory.test.sh`, replace:

```sh
HOOK="$HERE/../hooks/load-ai-memory.sh"
```

with:

```sh
HOOK="$HERE/../shared/hooks/load-ai-memory.sh"
```

- [ ] **Step 6: Update the README-grep test**

In `tests/shared-skills-config.test.sh`, replace:

```sh
  grep -Fqx 'for skill in ~/Development/Projects/fiatcode/ai-stack/skills/*; do' "$file" &&
```

with:

```sh
  grep -Fqx 'for skill in ~/Development/Projects/fiatcode/ai-stack/shared/skills/*; do' "$file" &&
```

This test asserts that exact line exists in BOTH `README.md` and `pi/README.md`, so Steps 7–8 must update both install loops to match.

- [ ] **Step 7: Update README.md paths and the layout diagram**

Replace the fenced layout diagram under `## Layout` with:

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

Then apply these path replacements throughout `README.md` (general rule: every repo-relative `agents/`, `skills/`, `hooks/` becomes `shared/agents/`, `shared/skills/`, `shared/hooks/` — but NEVER `~/.agents/skills/`, which is the external discovery path and stays):

| old | new |
|---|---|
| `` ### Global doctrine — `agents/GLOBAL.md` `` | `` ### Global doctrine — `shared/agents/GLOBAL.md` `` |
| `ln -sf ~/Development/Projects/fiatcode/ai-stack/agents/GLOBAL.md ~/.claude/CLAUDE.md` | `ln -sf ~/Development/Projects/fiatcode/ai-stack/shared/agents/GLOBAL.md ~/.claude/CLAUDE.md` |
| `ln -sf ~/Development/Projects/fiatcode/ai-stack/agents/GLOBAL.md ~/.pi/agent/AGENTS.md` | `ln -sf ~/Development/Projects/fiatcode/ai-stack/shared/agents/GLOBAL.md ~/.pi/agent/AGENTS.md` |
| `` `skills/` is the single source of truth. `` | `` `shared/skills/` is the single source of truth. `` |
| `` Edits happen in `skills/`; both harnesses pick up the change. `` | `` Edits happen in `shared/skills/`; both harnesses pick up the change. `` |
| `for skill in ~/Development/Projects/fiatcode/ai-stack/skills/*; do` | `for skill in ~/Development/Projects/fiatcode/ai-stack/shared/skills/*; do` |

Also update the hook references on the SessionStart paragraph (the line mentioning `hooks/claude-session-start.sh` and `hooks/load-ai-memory.sh`) to `shared/hooks/claude-session-start.sh` and `shared/hooks/load-ai-memory.sh`.

- [ ] **Step 8: Update pi/README.md paths**

In `pi/README.md`:

| old | new |
|---|---|
| `for skill in ~/Development/Projects/fiatcode/ai-stack/skills/*; do` | `for skill in ~/Development/Projects/fiatcode/ai-stack/shared/skills/*; do` |
| `ln -sf ~/Development/Projects/fiatcode/ai-stack/agents/GLOBAL.md ~/.pi/agent/AGENTS.md` | `ln -sf ~/Development/Projects/fiatcode/ai-stack/shared/agents/GLOBAL.md ~/.pi/agent/AGENTS.md` |
| `` the shared `agents/GLOBAL.md`, which Claude Code and Codex also read on `` | `` the shared `shared/agents/GLOBAL.md`, which Claude Code also reads on `` |

(The third row also drops the Codex-CLI reader mention; the following line "different models." may read "a different model." for grammar.) Leave the `ln -sfn …/pi/agents ~/.pi/agent/agents` line unchanged — `pi/agents` does not move.

- [ ] **Step 9: Fix the model-ladder.ts comment**

In `pi/extensions/model-ladder.ts`, the comment reads:

```
 * shared agents/GLOBAL.md doctrine, which Claude Code and Codex also read on
 * different models.
```

Replace those two lines with:

```
 * shared/agents/GLOBAL.md doctrine, which Claude Code also reads on
 * a different model.
```

(This is a comment only — no code change.)

- [ ] **Step 10: Run the suite and re-verify symlinks**

Run: `sh tests/run.sh`
Expected: PASS (the `load-ai-memory` and `shared-skills-config` suites now exercise the `shared/` paths).

Run: `find claude -type l ! -exec test -e {} \; -print`
Expected: no output.

- [ ] **Step 11: Commit**

```bash
git add -A
git commit -m "refactor: move canonical sources under shared/

git mv agents, skills, hooks into shared/ to make the canonical/adapter
split explicit and retire the top-level agents/ vs pi/agents/ name collision.
Re-point the 11 Claude marketplace symlinks and update the tests and docs
that reference the old paths. No behavior change."
```

---

## Task 3: Consolidate pi/ process docs into pi/docs/

**Files:**

- Move: `pi/FIELD-TEST-REPORT-I.md`, `pi/LADDER-CHECK.md`, `pi/LADDER-CHECK-PROMPT.txt` → `pi/docs/`
- Modify: `pi/README.md`, `pi/docs/LADDER-CHECK.md`

**Interfaces:**

- Consumes: nothing from Task 2 (independent).
- Produces: `pi/` top level holds only source + `README.md` + `settings.example.json`; process docs live in `pi/docs/`.

- [ ] **Step 1: Move the three docs**

```bash
mkdir -p pi/docs
git mv pi/FIELD-TEST-REPORT-I.md   pi/docs/FIELD-TEST-REPORT-I.md
git mv pi/LADDER-CHECK.md          pi/docs/LADDER-CHECK.md
git mv pi/LADDER-CHECK-PROMPT.txt  pi/docs/LADDER-CHECK-PROMPT.txt
```

- [ ] **Step 2: Update the two pi/README.md references**

In `pi/README.md`, replace both occurrences of the bare filename with the `docs/`-relative path:

| old | new |
|---|---|
| `` > field test — `FIELD-TEST-REPORT-I.md`, run 4 — showed upstream superpowers on `` | `` > field test — `docs/FIELD-TEST-REPORT-I.md`, run 4 — showed upstream superpowers on `` |
| `` - **`FIELD-TEST-REPORT-I.md`** — the head-to-head that retired the native set `` | `` - **`docs/FIELD-TEST-REPORT-I.md`** — the head-to-head that retired the native set `` |

- [ ] **Step 3: Fix the cat path inside the moved LADDER-CHECK.md**

In `pi/docs/LADDER-CHECK.md`, the verify command reads:

```
pi -p --provider qwen-token-plan --model qwen3.7-max --no-session --no-tools "$(cat pi/LADDER-CHECK-PROMPT.txt)"
```

Replace `cat pi/LADDER-CHECK-PROMPT.txt` with `cat pi/docs/LADDER-CHECK-PROMPT.txt`.

- [ ] **Step 4: Verify no living doc still points at the old paths**

Run:

```bash
git grep -n 'pi/FIELD-TEST-REPORT-I\|pi/LADDER-CHECK' -- ':!docs/superpowers'
```

Expected: no matches for the OLD paths. (Historical plan docs under `docs/superpowers/` are excluded and intentionally left as-is — Global Constraint 3.)

- [ ] **Step 5: Run the suite (docs move should not affect tests)**

Run: `sh tests/run.sh`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "refactor(pi): collect process docs under pi/docs/

Move FIELD-TEST-REPORT-I.md and the LADDER-CHECK pair out of the pi/ source
root into pi/docs/, and update the references in pi/README.md and the
LADDER-CHECK verify command."
```

---

## Task 4: Clean up stray directories

**Files:**

- Move: `docs/plans/2026-07-02-pi-port-fixes.md` → `docs/superpowers/plans/`
- Delete (disk only): `.sdd/`

**Interfaces:**

- Consumes: nothing.
- Produces: a single plans convention (`docs/superpowers/{specs,plans}/`) and no dead `.sdd/` scratch dir.

- [ ] **Step 1: Fold the orphan plan into the live convention**

```bash
git mv docs/plans/2026-07-02-pi-port-fixes.md docs/superpowers/plans/2026-07-02-pi-port-fixes.md
rmdir docs/plans
```

- [ ] **Step 2: Verify the fold**

Run:

```bash
test ! -d docs/plans && test -f docs/superpowers/plans/2026-07-02-pi-port-fixes.md && echo OK
```

Expected: `OK`.

- [ ] **Step 3: Sweep the dead `.sdd/` scratch dir (disk only)**

`.sdd/` is gitignored (a relic of the retired native pi-sdd set), so this has no git impact:

```bash
rm -rf .sdd
```

- [ ] **Step 4: Verify `.sdd/` is gone and git sees only the plan move**

Run:

```bash
test ! -d .sdd && echo "sdd gone"
git status --short
```

Expected: `sdd gone`, and `git status` shows only the renamed plan file (staged), nothing about `.sdd`.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "chore: fold docs/plans orphan into docs/superpowers/plans

One plans convention. Also sweep the gitignored .sdd/ scratch dir left over
from the retired native pi-sdd set (disk only, no git impact)."
```

---

## Task 5: External rewiring + verification (USER-EXECUTED)

> **Subagents: STOP here.** This task rewires symlinks in the user's home directory (`~/.claude`, `~/.pi`, `~/.agents`) and smoke-tests live harnesses. Do not execute it autonomously — hand these commands to the user and let them run + confirm. No commit is produced.

**Why:** Tasks 1–4 changed the repo side of every symlink. The home-directory links still point at the old `agents/`, `skills/` paths and will dangle until re-run. Missing one fails *silently* (a harness just loses its doctrine or skills), so the verification steps matter.

- [ ] **Step 1: Re-wire the doctrine (2 symlinks — Codex dropped)**

```bash
ln -sf ~/Development/Projects/fiatcode/ai-stack/shared/agents/GLOBAL.md ~/.claude/CLAUDE.md
ln -sf ~/Development/Projects/fiatcode/ai-stack/shared/agents/GLOBAL.md ~/.pi/agent/AGENTS.md
```

- [ ] **Step 2: Re-wire the shared skills (9 symlinks — Pi still discovers here)**

```bash
mkdir -p ~/.agents/skills
for skill in ~/Development/Projects/fiatcode/ai-stack/shared/skills/*; do
  ln -sfn "$skill" "$HOME/.agents/skills/$(basename "$skill")"
done
```

- [ ] **Step 3: (Optional) Remove stale Codex external state**

The Codex CLI is uninstalled, so its home state is dead:

```bash
rm -f ~/.codex/AGENTS.md
# and, if ~/.codex/hooks.json exists, drop the ai-stack SessionStart fragment
```

- [ ] **Step 4: Verify all external links resolve**

```bash
find ~/.agents/skills -type l ! -exec test -e {} \; -print   # expect: no output
test -e ~/.claude/CLAUDE.md && test -e ~/.pi/agent/AGENTS.md && echo "doctrine OK"
```

Expected: no broken skill links; `doctrine OK`.

- [ ] **Step 5: Smoke-test each remaining harness**

Open Claude Code and Pi separately; in each, ask: "Summarize the active global instructions and list the available ai-stack skills." Both should reflect the doctrine (including the new `## Communication` rule) and list all 9 skills. If either shows nothing, its symlink is dangling — re-check Steps 1–2.

---

## Final check

- [ ] `git log --oneline` shows four commits (Tasks 1–4); `git log --follow shared/skills/recall-memory/SKILL.md` traces history through the moves.
- [ ] `sh tests/run.sh` green; `find claude -type l ! -exec test -e {} \; -print` empty.
- [ ] Top level is now `shared/ claude/ pi/ tests/ docs/` (+ `README.md`, `.gitignore`).
