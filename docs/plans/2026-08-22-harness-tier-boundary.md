# Per-Harness Tier Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make ai-stack's three-tier layout (`shared/` neutral, `claude/`
Claude-only, `pi/` pi-only) machine-enforced and symmetric, instead of a
README convention that only one side is checked against.

**Architecture:** Six tasks, each ending green on `bash tests/run.sh`. First
consolidate `docs/` so later artifacts land in their final home. Then move the
one Claude-specific file out of `shared/`. Then teach `scripts/ai-stack` about
the Claude tenant so `verify` covers the whole deployment. Then add two new
guards: one asserting every harness-bound unit states why, one letting the
test runner filter by tier.

**Tech Stack:** POSIX sh (`scripts/ai-stack`, `tests/*.test.sh`), Node ESM with
no test framework and no dependencies (`tests/*.test.mjs`), Markdown skills,
git symlinks.

**Spec:** `docs/specs/2026-08-22-harness-tier-boundary-design.md`

## Global Constraints

- **No new dependencies.** Test suites are dependency-free: `node:fs`,
  `node:path`, `node:url`, `node:child_process`, `node:os` only. Shell suites
  are POSIX sh.
- **Tests use the house `check()` / `pass()` / `fail()` helpers**, copied per
  suite. There is no shared test framework and none is being added.
- **`bash tests/run.sh` must be green at the end of every task**, not only at
  the end of the plan.
- **Never use the section-sign character (U+00A7) in prose.** Write "section
  8" in words.
- **Commit convention:** Conventional Commits — `feat:`, `fix:`, `refactor:`,
  `test:`, `docs:`, `chore:`.
- **Harness-bound reason strings must be at least 30 characters.** This is
  asserted by the guard built in Task 5.
- **`shared/skills/**` content must stay harness-neutral.**
  `tests/skills-content-guard.test.mjs` forbids the strings `Claude Code`,
  `Skill tool`, `` `Edit` ``, `` `Write` ``, `<Name> tool`, and `weft:` there.
  Task 1 edits three files under `shared/skills/` — keep them neutral.
- **Do not rename `shared/hooks/`.** Out of scope per the spec.
- **Do not touch `shared/agents/GLOBAL.md:51`.** Out of scope per the spec.

---

### Task 1: Consolidate `docs/` into `docs/{specs,plans,reports}`

Sequenced first so every later artifact lands in its final home. The only
behavioural assertion in play is `tests/flow-skills.test.mjs`, which checks
that three `flow-*` skills name their output directory — so that test moves
first and goes red.

**Files:**
- Move: `docs/superpowers/specs/*` (30 files) → `docs/specs/`
- Move: `docs/superpowers/plans/*` (40 files) → `docs/plans/`
- Move: `docs/flow/specs/*` (2 files) → `docs/specs/`
- Move: `docs/flow/plans/*` (3 files) → `docs/plans/`
- Modify: `shared/agents/GLOBAL.md` (add doctrine line)
- Modify: `shared/skills/flow-brainstorming/SKILL.md:24`
- Modify: `shared/skills/flow-writing-plans/SKILL.md:9`
- Modify: `shared/skills/flow-handover/SKILL.md:18,26`
- Modify: `.gitignore:10`
- Modify: `README.md:38`
- Modify: `pi/agents/Explore.md:15`
- Modify: `pi/extensions/qwen-token-plan-catalog.ts:19`
- Modify: `pi/README.md:27,334`
- Modify: 31 files under `docs/` (63 path occurrences, mechanical)
- Test: `tests/flow-skills.test.mjs:41,48,74`

**Interfaces:**
- Consumes: nothing.
- Produces: the paths `docs/specs/`, `docs/plans/`, `docs/reports/` as the
  only spec/plan/report locations. Later tasks write nothing into `docs/`, so
  no other task depends on this — it is first for tidiness, not for wiring.

- [ ] **Step 1: Update the three assertions in the test to the new paths**

In `tests/flow-skills.test.mjs`, change three string literals. They sit inside
the required-phrase table, at lines 41, 48 and 74:

```javascript
	"flow-brainstorming": [
		"HARD GATE",
		"ONE at a time",
		"docs/specs/",
		"flow-handover",
		"offer two ways forward",
		"Default to (1)",
	],
	"flow-writing-plans": [
		"No placeholders",
		"docs/plans/",
		"- [ ]",
		"flow-handover",
		"offer two ways forward",
		"Default to (1)",
	],
```

and in the `flow-handover` list:

```javascript
		"docs/reports/",
```

These three are short path fragments on purpose: a required-phrase assertion
that spans a line break in the skill's hard-wrapped prose fails silently. Keep
them short.

- [ ] **Step 2: Run the test to verify it fails**

Run: `node tests/flow-skills.test.mjs`

Expected: FAIL — three red checks, because `flow-brainstorming/SKILL.md` still
says `docs/flow/specs/`, `flow-writing-plans/SKILL.md` still says
`docs/flow/plans/`, and `flow-handover/SKILL.md` still says
`docs/flow/reports/`. Exit status 1.

- [ ] **Step 3: Update the three skills to the new paths**

`shared/skills/flow-brainstorming/SKILL.md` line 24 — from:

```
6. On approval, write the spec to
   `docs/flow/specs/YYYY-MM-DD-<topic>-design.md` and commit it.
```

to:

```
6. On approval, write the spec to
   `docs/specs/YYYY-MM-DD-<topic>-design.md` and commit it.
```

`shared/skills/flow-writing-plans/SKILL.md` line 9 — from:

```
it. Save it to `docs/flow/plans/YYYY-MM-DD-<name>.md` and commit.
```

to:

```
it. Save it to `docs/plans/YYYY-MM-DD-<name>.md` and commit.
```

`shared/skills/flow-handover/SKILL.md` lines 18 and 26 — from:

```
2. Append `docs/flow/reports/` to `.git/info/exclude` if missing. Local
```

```
Report path: `docs/flow/reports/YYYY-MM-DD-<topic>-report.md`, same
```

to:

```
2. Append `docs/reports/` to `.git/info/exclude` if missing. Local
```

```
Report path: `docs/reports/YYYY-MM-DD-<topic>-report.md`, same
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node tests/flow-skills.test.mjs`

Expected: PASS, all checks green, exit 0.

- [ ] **Step 5: Verify the shared-skills neutrality guard is still green**

Run: `node tests/skills-content-guard.test.mjs`

Expected: PASS. The three edits above only shortened a path; they introduced no
harness vocabulary. Run it explicitly because Task 1 is the only task that
edits `shared/skills/`.

- [ ] **Step 6: Move the files with `git mv`**

There are **no filename collisions** between the two source trees, so every
move is a straight rename.

```bash
mkdir -p docs/specs docs/plans
git mv docs/superpowers/specs/* docs/specs/
git mv docs/superpowers/plans/* docs/plans/
git mv docs/flow/specs/* docs/specs/
git mv docs/flow/plans/* docs/plans/
rmdir docs/superpowers/specs docs/superpowers/plans docs/superpowers \
      docs/flow/specs docs/flow/plans docs/flow
```

Note `docs/specs/` and `docs/plans/` already exist and already contain this
plan and its spec — `mkdir -p` is a no-op there, and the globs will not clash
with them.

Verify the old trees are gone and nothing was left behind:

```bash
ls docs
```

Expected: exactly `plans` and `specs`. If `rmdir` refused, a file was missed —
find it with `find docs/superpowers docs/flow -type f` and move it.

- [ ] **Step 7: Rewrite the 63 in-docs cross-references**

Mechanical, both trees at once:

```bash
grep -rlE 'docs/(superpowers|flow)/' docs/ \
  | xargs sed -i -e 's|docs/superpowers/|docs/|g' -e 's|docs/flow/|docs/|g'
```

Confirm none survive:

```bash
grep -rn 'docs/superpowers\|docs/flow' docs/ || echo "clean"
```

Expected: `clean`.

- [ ] **Step 8: Read the whole docs diff for prose the rename made false**

Run: `git diff -- docs/ | less`

This step is not optional and cannot be automated. The `sed` is safe; the risk
is a sentence whose surrounding prose becomes wrong once the path changes —
for example a historical plan that described *creating* `docs/superpowers/` as
its own deliverable, or a sentence contrasting the two directories. Where that
happens, edit the prose by hand so it reads truthfully; a rewritten path inside
an accurate sentence needs no further change.

- [ ] **Step 9: Rewrite the live references outside `docs/`**

Five files, six edits. Apply each by hand — a blanket `sed` over the repo would
also hit `docs/` again and the skills already fixed in Step 3.

`.gitignore` line 10 — from:

```
# Durable design records live in docs/superpowers/{specs,plans}/ instead.
```

to:

```
# Durable design records live in docs/{specs,plans}/ instead.
```

`README.md` line 38 — from:

```
└── docs/                    specs and plans (docs/superpowers/{specs,plans}/)
```

to:

```
└── docs/                    specs, plans and handover reports (docs/{specs,plans,reports}/)
```

`pi/agents/Explore.md` line 15 — from:

```
# See docs/superpowers/specs/2026-07-28-provider-aware-model-ladder-design.md
```

to:

```
# See docs/specs/2026-07-28-provider-aware-model-ladder-design.md
```

`pi/extensions/qwen-token-plan-catalog.ts` line 19 — from:

```
 * docs/superpowers/specs/2026-08-03-qwen-token-plan-catalog-design.md.
```

to:

```
 * docs/specs/2026-08-03-qwen-token-plan-catalog-design.md.
```

`pi/README.md` line 27 — from:

```
> Design: `../docs/superpowers/specs/2026-07-31-pi-slim-skills-design.md`.
```

to:

```
> Design: `../docs/specs/2026-07-31-pi-slim-skills-design.md`.
```

`pi/README.md` line 334 — from:

```
`../docs/superpowers/{specs,plans}/`, which is where new work is recorded.
```

to:

```
`../docs/{specs,plans}/`, which is where new work is recorded.
```

- [ ] **Step 10: Add the doctrine line to `shared/agents/GLOBAL.md`**

This is the piece that makes the convention stick. Upstream superpowers
defaults to `docs/superpowers/specs/` and only yields to a stated user
preference; this is that preference, and it is stated once for every project
rather than per repo.

Add to the `## Workflow` section of `shared/agents/GLOBAL.md`, immediately
after the numbered 1-4 list and before the paragraph beginning "Handoff and
session prompts must embed":

```markdown
Design records go in `docs/specs/`, implementation plans in `docs/plans/`, and
handover reports in `docs/reports/` (git-excluded, never committed). This
overrides any default a skill carries — a plan directory named after the skill
set that wrote it is a tool label, not a content kind.
```

Keep it harness-neutral: it names no harness and no plugin, so it belongs in
the doctrine tier rather than either tenant.

- [ ] **Step 11: Add the new report path to the local git exclude**

`docs/reports/` holds temporary handover reports and is never committed, which
is why `flow-handover` uses `.git/info/exclude` rather than `.gitignore`. Your
local exclude already carries a `docs/flow/reports/` line from an earlier
session; it is now stale but harmless, so add the new line rather than assume
the old one covers it.

```bash
grep -qxF 'docs/reports/' .git/info/exclude || echo 'docs/reports/' >> .git/info/exclude
```

This file is not tracked by git, so it produces no diff and nothing to commit.

- [ ] **Step 12: Run the full suite**

Run: `bash tests/run.sh`

Expected: every suite PASS, exit 0. `flow-skills` is the suite this task
changed; the rest must be unaffected.

- [ ] **Step 13: Commit**

```bash
git add -A
git commit -m "refactor: fold docs/{superpowers,flow} into docs/{specs,plans}"
```

---

### Task 2: Move the Claude session-start adapter out of `shared/`

`shared/hooks/claude-session-start.sh` holds nothing but Claude Code's
SessionStart contract, so it belongs in the Claude tier. The pi peer
(`pi/extensions/ai-memory.ts`) already lives in its own tenant.

**Files:**
- Create: `claude/hooks/claude-session-start.sh` (moved)
- Create: `claude/hooks/load-ai-memory.sh` (symlink)
- Delete: `shared/hooks/claude-session-start.sh`
- Modify: `claude/marketplace/plugins/weft/hooks/claude-session-start.sh` (symlink retarget)
- Modify: `shared/hooks/load-ai-memory.sh:22,114` (stale comments)
- Modify: `README.md:85`
- Test: `tests/load-ai-memory.test.sh:226`

**Interfaces:**
- Consumes: nothing from Task 1.
- Produces: `claude/hooks/` as a directory, which Task 5's guard scans for
  real (non-symlink) files, and Task 3's `verify_claude` does **not** touch.
  The adapter's runtime contract is unchanged: it is invoked with no
  arguments, reads `$WEFT_GRAPH`, and prints either nothing or one JSON object
  of shape `{hookSpecificOutput:{hookEventName:"SessionStart",additionalContext:<string>}}`.

- [ ] **Step 1: Point the test at the new canonical path**

`tests/load-ai-memory.test.sh` line 226 — from:

```sh
	out=$(WEFT_GRAPH="$HERE/fixtures/graph-unmatched" WEFT_PROJECT="nonesuch" sh "$HERE/../shared/hooks/claude-session-start.sh")
```

to:

```sh
	out=$(WEFT_GRAPH="$HERE/fixtures/graph-unmatched" WEFT_PROJECT="nonesuch" sh "$HERE/../claude/hooks/claude-session-start.sh")
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `sh tests/load-ai-memory.test.sh`

Expected: FAIL. `claude/hooks/` does not exist yet, so `sh` cannot open the
script. Note the failure mode: the adapter's `jq` guard means a *missing*
script and a *silent* script both produce empty output, and this check asserts
empty output — so read the output carefully. If the suite reports
`ok - unmatched-only hub: claude-session-start emits no JSON` you are seeing a
vacuous pass, not a real one. Confirm the path is genuinely broken first:

```bash
sh claude/hooks/claude-session-start.sh; echo "exit=$?"
```

Expected before the move: a "No such file or directory" error and a nonzero
exit.

- [ ] **Step 3: Move the adapter and add its sibling loader symlink**

```bash
mkdir -p claude/hooks
git mv shared/hooks/claude-session-start.sh claude/hooks/claude-session-start.sh
ln -s ../../shared/hooks/load-ai-memory.sh claude/hooks/load-ai-memory.sh
git add claude/hooks/load-ai-memory.sh
```

The sibling symlink is load-bearing, not decoration. The adapter locates its
loader as `$DIR/load-ai-memory.sh` where `$DIR` is its own directory:

```sh
DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
CONTENT=$("$DIR/load-ai-memory.sh" claude)
```

Inside the installed plugin that resolves because both names are symlinked
side by side. The canonical tree needs the same pair so it stays directly
runnable, which is exactly what the test in Step 1 does.

Confirm the symlink resolves:

```bash
readlink -f claude/hooks/load-ai-memory.sh
```

Expected: the absolute path ending in `/ai-stack/shared/hooks/load-ai-memory.sh`.

- [ ] **Step 4: Retarget the plugin symlink**

```bash
ln -sfn ../../../../hooks/claude-session-start.sh \
        claude/marketplace/plugins/weft/hooks/claude-session-start.sh
git add claude/marketplace/plugins/weft/hooks/claude-session-start.sh
```

Four levels up from `claude/marketplace/plugins/weft/hooks/` reaches `claude/`,
then `hooks/claude-session-start.sh`. The old target was
`../../../../../shared/hooks/claude-session-start.sh` — five levels, up to the
repo root, then into `shared/`.

Leave `claude/marketplace/plugins/weft/hooks/load-ai-memory.sh` **unchanged**.
It still points into `shared/`, which is correct: the loader is the neutral
half and did not move.

Confirm both plugin symlinks resolve:

```bash
readlink -f claude/marketplace/plugins/weft/hooks/claude-session-start.sh
readlink -f claude/marketplace/plugins/weft/hooks/load-ai-memory.sh
```

Expected: the first ends in `/ai-stack/claude/hooks/claude-session-start.sh`,
the second in `/ai-stack/shared/hooks/load-ai-memory.sh`. Neither may print
empty.

- [ ] **Step 5: Run the test to verify it passes**

Run: `sh tests/load-ai-memory.test.sh`

Expected: PASS, exit 0.

Then prove the check is not vacuous — run the canonical adapter against a hub
that *does* match, and confirm it emits JSON:

```bash
WEFT_GRAPH="$PWD/tests/fixtures/graph" WEFT_PROJECT=weft \
  sh claude/hooks/claude-session-start.sh | head -c 200
```

Expected: a JSON object beginning
`{"hookSpecificOutput":{"hookEventName":"SessionStart"`. Empty output here
means the sibling symlink from Step 3 is wrong. (Requires `jq` on PATH; the
adapter exits 0 silently without it.)

- [ ] **Step 6: Verify the installed plugin path still works**

This is the path Claude Code actually runs, via
`${CLAUDE_PLUGIN_ROOT}/hooks/claude-session-start.sh`. Both names exist in that
directory as symlinks, so `$DIR` resolution is unchanged — prove it rather than
assume:

```bash
WEFT_GRAPH="$PWD/tests/fixtures/graph" WEFT_PROJECT=weft \
  sh claude/marketplace/plugins/weft/hooks/claude-session-start.sh | head -c 200
```

Expected: the same JSON object as Step 5. `hooks.json` needs no change.

- [ ] **Step 7: Fix the two stale comments in the neutral loader**

`shared/hooks/load-ai-memory.sh` names the adapter by its old location twice.
Line 22 — from:

```sh
# is exactly the pre-harness behaviour. shared/hooks/claude-session-start.sh
```

to:

```sh
# is exactly the pre-harness behaviour. claude/hooks/claude-session-start.sh
```

Line 114 — from:

```sh
# real content. A header-only block would defeat claude-session-start.sh's
```

Leave line 114 as it is: it names the adapter by bare filename with no path, so
the move does not make it false. Change only line 22.

- [ ] **Step 8: Update the README**

`README.md` line 85 contains the phrase "a symlink into `shared/hooks/`",
describing the SessionStart hook. Change that phrase to "a symlink into
`claude/hooks/`", and change the following sentence's
"`shared/hooks/load-ai-memory.sh`" — which is still correct — only if the
surrounding sentence reads wrong after the first edit. The distinction matters:
the adapter moved, the loader did not.

Also update the layout tree earlier in the README. The `shared/hooks/` line
currently reads:

```
│   └── hooks/               shared loader plus the Claude session-start adapter
```

Change it to:

```
│   └── hooks/               the harness-neutral AI-memory loader
```

and add a `claude/hooks/` line next to the existing `claude/skills/` entry:

```
├── claude/hooks/            Claude-only SessionStart adapter (wraps the shared loader)
```

- [ ] **Step 9: Run the full suite**

Run: `bash tests/run.sh`

Expected: every suite PASS, exit 0. Watch `memory-injector-parity` in
particular — it drives the shell loader and the pi extension against the same
fixture, and the loader itself did not move, so it must stay green.

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "refactor: move the Claude session-start adapter into claude/hooks"
```

---

### Task 3: Tenant selection and `verify_claude`

`verify()` currently calls only `verify_pi`, so half the deployment is
unchecked. This task adds the Claude half and the flag that selects tenants.
`install_claude` is deliberately a separate task — a reviewer can accept these
read-only checks while rejecting the install behaviour change.

**Files:**
- Modify: `scripts/ai-stack` (header comment, `usage()`, new path vars, new
  check functions, `verify()`, argument parsing)
- Test: `tests/install.test.sh`

**Interfaces:**
- Consumes: `claude/hooks/` from Task 2 (not checked directly, but the
  marketplace symlink retargeted there must resolve for check 2 to pass).
- Produces:
  - `verify_claude()` — no arguments, adds to the global `CHECKS`/`FAILS`
    counters via the existing `ok`/`fail`/`warncheck` helpers.
  - `check_marketplace_symlinks()` — no arguments, one `ok`/`fail` per symlink
    found under `claude/marketplace/plugins/*/{skills,hooks}/`.
  - `check_marketplace_manifest()` — no arguments, one `ok`/`fail` for manifest
    agreement; fails gracefully with a named reason when `node` is absent.
  - Shell variable `TENANT`, one of `pi`, `claude`, `all`, default `all`.
  - Shell variables `CLAUDE_DIR="$HOME/.claude"` and
    `MARKETPLACE="$ROOT/claude/marketplace"`.

- [ ] **Step 0: Retarget three existing assertions that will otherwise break**

**Do this first — it is a regression, not a cleanup.** `tests/install.test.sh`
has three bare `run verify` assertions that expect exit 0:

```
line 66:  expect_rc 0 "verify green after install" run verify
line 91:  expect_rc 0 "verify green after merge" run verify
line 96:  expect_rc 0 "verify tolerates differing web-search.json (warning only)" run verify
```

`run()` is `HOME="$TMP" "$SCRIPT" "$@"` — a scratch `$HOME` against the real
checkout. Once `verify` defaults to `--all`, these also run `verify_claude`,
which checks `$TMP/.claude/CLAUDE.md`. Nothing created it (only `install`, which
is still pi-only until Task 4), so all three flip to exit 1.

Add `--pi` to each of the three:

```sh
expect_rc 0 "verify green after install" run verify --pi
expect_rc 0 "verify green after merge" run verify --pi
expect_rc 0 "verify tolerates differing web-search.json (warning only)" run verify --pi
```

This preserves their original intent exactly — all three assert pi settings and
symlink behaviour, not whole-deployment state. Task 4 adds the bare `run verify`
end-to-end assertion once `install` covers both tenants.

Two nearby assertions are safe and must **not** change:
`expect_rc 1 "verify on empty HOME fails" run verify` at line 60 still exits 1
(now for two reasons instead of one), and every fixture-repo verify already
passes `--pi` explicitly (lines 169, 198, 203, 247, 250, 375, 590), so no
fixture starts demanding a `claude/` tree it does not have.

- [ ] **Step 1: Write the failing tests**

`tests/install.test.sh` has its own idiom — read the top of the file before
adding anything. `pass` and `fail` are **counters, not functions**. Assertions
go through three helpers:

```sh
expect_rc <want-rc> "<name>" <command...>   # asserts exit status
assert "<name>" <command...>                # asserts the command succeeds
run <args...>                               # HOME="$TMP" "$SCRIPT" "$@"
```

and `make_fixture_repo <dir> [skills|pi]` builds a throwaway checkout with a
copy of the script, so `ROOT` derives from the fixture rather than the real
repo. **Never mutate the real checkout from a test.** The Claude checks need a
fixture bundle, so add one.

First, extend `make_fixture_repo` with a `claude` bundle. Add this case
alongside the existing `skills)` and `pi)` cases:

```sh
      claude)
        mkdir -p "$fxdir/claude/marketplace/.claude-plugin" \
                 "$fxdir/claude/marketplace/plugins/demo/.claude-plugin" \
                 "$fxdir/claude/marketplace/plugins/demo/skills" \
                 "$fxdir/shared/skills/demo-skill"
        printf '%s\n' \
          '{"name":"fixture","plugins":[{"name":"demo","source":"./plugins/demo"}]}' \
          > "$fxdir/claude/marketplace/.claude-plugin/marketplace.json"
        printf '%s\n' '{"name":"demo"}' \
          > "$fxdir/claude/marketplace/plugins/demo/.claude-plugin/plugin.json"
        printf 'demo\n' > "$fxdir/shared/skills/demo-skill/SKILL.md"
        # Five levels up from plugins/demo/skills/ reaches the fixture root —
        # the same depth the real weft plugin's skill symlinks use.
        ln -s ../../../../../shared/skills/demo-skill \
              "$fxdir/claude/marketplace/plugins/demo/skills/demo-skill"
        ;;
```

Then append the assertions at the end of the suite, before the final
`if [ "$fail" -eq 0 ]` summary block:

```sh
# --- Claude tenant: argument surface --------------------------------------
# --claude and --all must parse. Asserted through OUTPUT rather than exit
# status: on a scratch $HOME the CLAUDE.md check legitimately fails, so rc 1
# is the correct answer here and proves nothing about parsing. A named check
# in the output proves the tenant actually ran.
run verify --claude > "$TMP/claude-verify.out" 2>&1 || true
assert "verify --claude runs the marketplace symlink check" \
  grep -q 'marketplace symlink resolves' "$TMP/claude-verify.out"
assert "verify --claude runs the manifest check" \
  grep -q 'marketplace.json agrees' "$TMP/claude-verify.out"
run verify --all > "$TMP/all-verify.out" 2>&1 || true
assert "verify --all runs the pi checks too" \
  grep -q 'pi AGENTS.md' "$TMP/all-verify.out"
assert "verify --all runs the claude checks too" \
  grep -q 'marketplace symlink resolves' "$TMP/all-verify.out"
expect_rc 2 "verify rejects an unknown tenant" run verify --nosuchtenant

# --- Claude tenant: dangling plugin symlink ------------------------------
# A dangling plugin skill symlink loads zero skills while marketplace.json and
# the directory listing both still look right. This is the Claude-side twin of
# the pi missing-skills-path gate, so it gets the same fixture treatment.
CLFR="$TMP/repo-claude"; CLFR_HOME="$TMP/home-claude"
make_fixture_repo "$CLFR" claude
# Satisfy the CLAUDE.md check by hand. Without this the fixture exits 1 for a
# reason unrelated to the marketplace, and EVERY expect_rc 1 below would pass
# vacuously — green whether or not the gate under test works. install --claude
# would do this, but it does not exist until Task 4, and a symlink needs no
# installer.
mkdir -p "$CLFR_HOME/.claude"
ln -s "$CLFR/shared/agents/GLOBAL.md" "$CLFR_HOME/.claude/CLAUDE.md"
clverify() { env HOME="$CLFR_HOME" "$CLFR/scripts/ai-stack" verify --claude; }

# Baseline FIRST: a healthy fixture must be fully green, or nothing below
# distinguishes "the gate fired" from "the fixture was broken all along".
expect_rc 0 "claude fixture: a healthy marketplace verifies clean" clverify

ln -sfn ../../../../../shared/skills/gone \
        "$CLFR/claude/marketplace/plugins/demo/skills/demo-skill"
expect_rc 1 "claude fixture: dangling plugin symlink is rejected" clverify
clverify > "$TMP/claude-dangling.out" 2>&1 || true
assert "claude fixture: the failure names the broken link" \
  grep -q 'demo/skills/demo-skill' "$TMP/claude-dangling.out"
ln -sfn ../../../../../shared/skills/demo-skill \
        "$CLFR/claude/marketplace/plugins/demo/skills/demo-skill"
expect_rc 0 "claude fixture: green again once the symlink is restored" clverify

# --- Claude tenant: manifest drift, both directions ----------------------
mkdir -p "$CLFR/claude/marketplace/plugins/unlisted"
expect_rc 1 "claude fixture: a plugin directory absent from the manifest is rejected" \
  clverify
clverify > "$TMP/claude-unlisted.out" 2>&1 || true
assert "claude fixture: the failure names the unlisted directory" \
  grep -q 'unlisted' "$TMP/claude-unlisted.out"
rmdir "$CLFR/claude/marketplace/plugins/unlisted"
expect_rc 0 "claude fixture: green again once the stray directory is gone" clverify

mv "$CLFR/claude/marketplace/plugins/demo/.claude-plugin" "$TMP/demo-manifest"
expect_rc 1 "claude fixture: a listed plugin with no plugin.json is rejected" \
  clverify
mv "$TMP/demo-manifest" "$CLFR/claude/marketplace/plugins/demo/.claude-plugin"
expect_rc 0 "claude fixture: green again once plugin.json is back" clverify
```

Three things make this suite non-vacuous, and all three are deliberate:

1. **The `CLAUDE.md` symlink is created by hand** before any assertion. Skip it
   and the fixture exits 1 for an unrelated reason, so every `expect_rc 1`
   below goes green without testing anything.
2. **Every red assertion is bracketed by green ones** — baseline green, break
   it, red, restore, green again. A gate that is stuck red is as broken as one
   stuck green, and only the restore assertions catch that.
3. **`|| true` on each output-capturing call.** The suite runs under `set -eu`,
   and these calls exit 1 on purpose; without it the suite aborts mid-file
   instead of asserting.

The `.claude-plugin` directory is moved aside and moved back rather than deleted
and recreated, so the restore is exact.

- [ ] **Step 2: Run the test to verify it fails**

Run: `sh tests/install.test.sh`

Expected: FAIL. `--claude`, `--all` and `--nosuchtenant` all currently hit
`badusage` and exit 2, so the output greps find nothing and the
`expect_rc 1` fixture checks see exit 2 instead of 1.

Confirm the flag is genuinely unknown before continuing, so you are not reading
a differently-caused failure:

```bash
sh scripts/ai-stack verify --claude; echo "exit=$?"
```

Expected: `error: unknown argument: --claude` then `exit=2`.

- [ ] **Step 3: Add the Claude path variables**

In `scripts/ai-stack`, after the existing `PI_WEB_EX` assignment, add:

```sh
CLAUDE_DIR="$HOME/.claude"
MARKETPLACE="$ROOT/claude/marketplace"
```

- [ ] **Step 4: Add `check_marketplace_symlinks`**

Add after `check_pi_skills_paths`. Pure shell, no `node` needed:

```sh
check_marketplace_symlinks() {
  # Every plugin skill and hook in the local marketplace is a symlink back into
  # shared/ or claude/. A DANGLING one loads zero skills while marketplace.json
  # and the directory listing both still look right — the Claude-side twin of
  # what check_pi_skills_paths catches for pi. Enumerated with find so a new
  # plugin is covered with no edit here.
  found=0
  for l in $(find "$MARKETPLACE/plugins" -mindepth 3 -maxdepth 3 \
                  \( -path '*/skills/*' -o -path '*/hooks/*' \) -type l | sort); do
    found=$((found + 1))
    rel=${l#"$MARKETPLACE/plugins/"}
    if [ -e "$l" ]; then ok "marketplace symlink resolves: $rel"
    else fail "marketplace symlink resolves: $rel (points at $(readlink "$l"))"; fi
  done
  if [ "$found" -eq 0 ]; then
    fail "marketplace has plugin symlinks to check (found none — wrong path?)"
  fi
}
```

`[ -e "$l" ]` follows the link, so it is false exactly when the target is
missing. The `found -eq 0` arm exists because a silently empty loop would
report zero failures and read as green — the same vacuous-pass trap
`check_pi_skills_paths` was written to avoid.

- [ ] **Step 5: Add `check_marketplace_manifest`**

Add after `check_marketplace_symlinks`. Needs `node` for JSON, guarded the same
way `check_pi_settings` guards it:

```sh
check_marketplace_manifest() {
  # marketplace.json and the plugins/ tree must agree in BOTH directions: a
  # listed plugin whose source is missing cannot install, and a plugin
  # directory absent from the manifest is invisible to /plugin install. Either
  # way the failure is silent at the shell level, which is why this is a check
  # and not a comment.
  if ! command -v node >/dev/null 2>&1; then
    fail "node not found (needed to check marketplace.json)"
    return 0
  fi
  problems=$(node - "$MARKETPLACE" <<'JS'
const fs = require('fs'), path = require('path');
const root = process.argv[2];
const mkt = JSON.parse(
  fs.readFileSync(path.join(root, '.claude-plugin/marketplace.json'), 'utf8'));
const listed = new Map();
for (const p of mkt.plugins ?? []) {
  const src = path.resolve(root, p.source);
  listed.set(path.basename(src), src);
  let hasManifest = false;
  try {
    hasManifest = fs.statSync(path.join(src, '.claude-plugin/plugin.json')).isFile();
  } catch { hasManifest = false; }
  if (!hasManifest)
    console.log(`listed plugin "${p.name}" has no .claude-plugin/plugin.json at ${p.source}`);
}
for (const d of fs.readdirSync(path.join(root, 'plugins'), { withFileTypes: true })) {
  if (d.isDirectory() && !listed.has(d.name))
    console.log(`plugin directory "${d.name}" is not listed in marketplace.json`);
}
JS
) || { fail "marketplace.json unreadable or invalid JSON"; return 0; }
  if [ -z "$problems" ]; then
    ok "marketplace.json agrees with the plugins/ tree"
  else
    printf '%s\n' "$problems" | while IFS= read -r line; do
      [ -n "$line" ] && printf '        %s\n' "$line"
    done
    fail "marketplace.json agrees with the plugins/ tree"
  fi
}
```

The detail lines print before the `fail` summary line so the reason is visible
without re-running. `fail` increments the counters, the detail lines do not.

- [ ] **Step 6: Add `verify_claude`**

Add immediately before `verify_pi`:

```sh
verify_claude() {
  check_symlink "claude CLAUDE.md -> shared/agents/GLOBAL.md" \
                "$CLAUDE_DIR/CLAUDE.md" "$GLOBAL_MD"
  check_marketplace_symlinks
  check_marketplace_manifest
}
```

Three checks and no more. It deliberately does **not** read `~/.claude` to
confirm the marketplace is registered or the plugins installed: that state
lives in Claude Code's own config format, which is not ours to depend on, and a
format change there would turn our verify red for no real fault. If machine-side
coverage is wanted later it belongs in a `warncheck`, never a `fail`.

- [ ] **Step 7: Make `verify` tenant-aware**

Replace the existing `verify()`:

```sh
verify() {
  CHECKS=0; FAILS=0
  case "$TENANT" in
    pi)     verify_pi ;;
    claude) verify_claude ;;
    all)    verify_pi; verify_claude ;;
  esac
  printf '%s checks, %s failed\n' "$CHECKS" "$FAILS"
  [ "$FAILS" -eq 0 ]
}
```

- [ ] **Step 8: Rewrite argument parsing and `usage`**

Replace the `--pi` comment block and the parsing loop at the bottom of the
file:

```sh
# Tenant selection. `--pi` keeps its historical meaning so invocations written
# when pi was the only tenant behave exactly as before; `--all` is the default
# now that both tenants are installable and verifiable.
MODE=""; DRY=0; TENANT=all
for arg in "$@"; do
  case "$arg" in
    install) MODE=install ;;
    verify)  MODE=verify ;;
    --pi)     TENANT=pi ;;
    --claude) TENANT=claude ;;
    --all)    TENANT=all ;;
    --dry-run) DRY=1 ;;
    *) badusage "unknown argument: $arg" ;;
  esac
done
```

Leave the two `badusage` guards below it unchanged, and leave the `case "$MODE"`
dispatch alone for now — Task 4 rewrites it when `install_claude` exists. For
this task `install` must keep calling `install_pi` only, so a `--claude`
install is a no-op rather than a half-built path.

Then replace `usage()`:

```sh
usage() {
  cat <<'EOF'
usage: ai-stack {install|verify} [--pi|--claude|--all] [--dry-run]

  install    symlink/merge the repo into the selected harness config dirs
  verify     check the deployment matches the repo; exit 1 on any failure
  --pi       the pi harness (~/.pi)
  --claude   the Claude Code harness (~/.claude) and the local marketplace
  --all      both tenants (default)
  --dry-run  install only: print what would be done without writing
EOF
}
```

And correct the header comment at the top of the file. The paragraph beginning
"Pi is the only tenant, so there is no tenant selection" is now false. Replace
it with:

```sh
# Two tenants: the pi harness (~/.pi) and Claude Code (~/.claude plus the local
# marketplace under claude/marketplace). `--pi`, `--claude` and `--all` select
# between them; `--all` is the default. `--pi` predates the second tenant and
# keeps its original meaning.
```

- [ ] **Step 9: Run the test to verify it passes**

Run: `sh tests/install.test.sh`

Expected: PASS, exit 0, with the four new checks green.

Then run the new checks by hand and read the output:

```bash
sh scripts/ai-stack verify --claude; echo "exit=$?"
```

Expected: one line per marketplace symlink (there are 10 skills plus 2 hooks, 12 in all),
the manifest check, and the `CLAUDE.md` symlink check. `exit=0` if your
`~/.claude/CLAUDE.md` symlink is in place; `exit=1` naming that one check if it
is not — which is the gap this task exists to expose, and Task 4 fixes.

- [ ] **Step 10: Run the full suite**

Run: `bash tests/run.sh`

Expected: every suite PASS, exit 0.

- [ ] **Step 11: Commit**

```bash
git add -A
git commit -m "feat: verify the Claude tenant, not just pi"
```

---

### Task 4: `install_claude`

**Files:**
- Modify: `scripts/ai-stack` (new `install_claude`, dispatch)
- Modify: `README.md` (the manual-symlink instruction)
- Test: `tests/install.test.sh`

**Interfaces:**
- Consumes: `TENANT`, `CLAUDE_DIR`, `GLOBAL_MD`, `link()`, `info()` from Task 3
  and the existing script.
- Produces: `install_claude(dry)` — one positional argument, `1` for dry-run,
  `0` otherwise. Matches `install_pi`'s signature exactly.

- [ ] **Step 1: Write the failing test**

Append to `tests/install.test.sh`, before the final summary block, using the
same `expect_rc` / `assert` / `run` helpers. `run` already confines writes to
the scratch `$TMP` HOME, so a real install is safe to assert against — no
`--dry-run` gymnastics needed except where dry-run itself is the subject.

```sh
# --- install --claude ------------------------------------------------------
# Dry-run must name what it would do and write nothing. The existing dry-run
# assertion covers $TMP/.pi only; --all now covers the Claude side too.
run install --claude --dry-run > "$TMP/claude-dry.out" 2>&1
assert "install --claude --dry-run names the CLAUDE.md symlink" \
  grep -q "$TMP/.claude/CLAUDE.md" "$TMP/claude-dry.out"
assert "install --claude --dry-run writes nothing" \
  sh -c "test ! -e \"$TMP/.claude\""
# The /plugin steps only Claude Code can perform must be PRINTED, not skipped.
# A tenant that half-installs and reports success is the failure this whole
# change exists to remove.
assert "install --claude prints the /plugin instructions" \
  grep -q '/plugin marketplace add' "$TMP/claude-dry.out"

# A real install creates exactly one thing, and it is a symlink to GLOBAL.md.
expect_rc 0 "install --claude exits 0" run install --claude
assert "CLAUDE.md is a symlink to GLOBAL.md" \
  sh -c "test -L \"$TMP/.claude/CLAUDE.md\" && \
         [ \"\$(readlink -f \"$TMP/.claude/CLAUDE.md\")\" = \"$ROOT/shared/agents/GLOBAL.md\" ]"
# link() heals a dangling symlink rather than failing, same as the pi path.
ln -sfn /nonexistent/GLOBAL.md "$TMP/.claude/CLAUDE.md"
expect_rc 0 "install heals a dangling CLAUDE.md symlink" run install --claude
assert "healed CLAUDE.md points at the repo GLOBAL.md" \
  sh -c "[ \"\$(readlink -f \"$TMP/.claude/CLAUDE.md\")\" = \"$ROOT/shared/agents/GLOBAL.md\" ]"
# ...and refuses to clobber a real file, rather than destroying it silently.
rm -f "$TMP/.claude/CLAUDE.md"
printf 'hand written\n' > "$TMP/.claude/CLAUDE.md"
expect_rc 1 "install refuses to clobber a real CLAUDE.md file" run install --claude
assert "the hand-written CLAUDE.md is untouched" \
  grep -q 'hand written' "$TMP/.claude/CLAUDE.md"
rm -f "$TMP/.claude/CLAUDE.md"

# --- bare install/verify now cover BOTH tenants --------------------------
# This is the end-to-end assertion Task 3 could not make: with install covering
# both tenants, a bare verify must be green for both. It is the whole point of
# the change — a bare verify that covers half the deployment was the defect.
expect_rc 0 "bare install exits 0" run install
expect_rc 0 "bare verify is green for both tenants after a bare install" run verify
run verify > "$TMP/both-verify.out" 2>&1
assert "bare verify reports pi checks" grep -q 'pi AGENTS.md' "$TMP/both-verify.out"
assert "bare verify reports claude checks" \
  grep -q 'claude CLAUDE.md' "$TMP/both-verify.out"
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `sh tests/install.test.sh`

Expected: FAIL. `install --claude` currently dispatches to `install_pi`
regardless of tenant, so the dry-run output names `~/.pi` paths,
`$TMP/.claude/CLAUDE.md` is never created, and the `/plugin` string never
appears. The final bare-`verify` assertion is red for the same reason.

Confirm the dispatch is the cause, not a typo in the test:

```bash
sh scripts/ai-stack install --claude --dry-run
```

Expected: output naming `$HOME/.pi/...` — the pi tenant — with no mention of
`.claude`.

- [ ] **Step 3: Write `install_claude`**

Add immediately after `install_pi`:

```sh
install_claude() {
  dry=$1
  # Only ONE thing here is ours to create: the CLAUDE.md doctrine symlink.
  # Registering the marketplace and installing plugins are slash commands that
  # run inside Claude Code, so a shell script cannot perform them — it prints
  # them instead. Printing beats silence: a half-installed tenant that reports
  # success is the failure mode this whole change exists to remove.
  if [ "$dry" = 1 ]; then
    info "mkdir -p $CLAUDE_DIR"
    info "ln -sfn $GLOBAL_MD $CLAUDE_DIR/CLAUDE.md"
  else
    mkdir -p "$CLAUDE_DIR"
    link "$GLOBAL_MD" "$CLAUDE_DIR/CLAUDE.md"
    info "linked $CLAUDE_DIR/CLAUDE.md -> shared/agents/GLOBAL.md"
  fi
  info ""
  info "run these two inside Claude Code (a shell cannot):"
  info "  /plugin marketplace add $MARKETPLACE"
  info "  /plugin install weft@fiatcode"
  info "then /reload-plugins after any SKILL.md edit."
}
```

`link()` refuses to clobber a real file and heals a dangling symlink — the same
semantics `install_pi` relies on, so a hand-written `~/.claude/CLAUDE.md` is
never destroyed silently.

- [ ] **Step 4: Wire the dispatch**

Replace the `case "$MODE"` block at the bottom of the file:

```sh
case "$MODE" in
  install)
    case "$TENANT" in
      pi)     install_pi "$DRY" ;;
      claude) install_claude "$DRY" ;;
      all)    install_pi "$DRY"; install_claude "$DRY" ;;
    esac
    ;;
  verify)  verify ;;
esac
```

Note the behaviour change this locks in: bare `scripts/ai-stack install` now
runs both tenants, so it creates `~/.claude/CLAUDE.md` in addition to the pi
work it already did. That is deliberate — the point of the change is that a
bare `install` and a bare `verify` both cover the whole deployment. `--pi`
still restricts to pi exactly as before.

- [ ] **Step 5: Run the test to verify it passes**

Run: `sh tests/install.test.sh`

Expected: PASS, exit 0.

- [ ] **Step 6: Inspect all three dry-run outputs by hand**

```bash
sh scripts/ai-stack install --claude --dry-run
sh scripts/ai-stack install --pi --dry-run
sh scripts/ai-stack install --dry-run
```

Expected: the first names only `~/.claude` plus the two slash commands; the
second only `~/.pi` paths, byte-identical to what it printed before this task;
the third is the second followed by the first. Confirm nothing was written:

```bash
git status --short
```

Expected: only your intended source edits. A dry-run that creates files is a
defect in `install_claude`, not in the test.

- [ ] **Step 7: Update the README**

The install section states the Claude symlink is manual:

```
Run `scripts/ai-stack install` to create the Pi symlinks and merge its
settings.json; `scripts/ai-stack verify` checks them. The Claude symlink stays manual:
`ln -sf ~/Development/Projects/fiatcode/ai-stack/shared/agents/GLOBAL.md ~/.claude/CLAUDE.md`
```

Replace with:

```
Run `scripts/ai-stack install` to deploy both tenants — the pi symlinks and
settings.json merge, plus the `~/.claude/CLAUDE.md` doctrine symlink;
`scripts/ai-stack verify` checks both. Use `--pi` or `--claude` to do one.
Registering the marketplace and installing plugins stay manual by necessity:
they are slash commands inside Claude Code, and `install --claude` prints them.
```

- [ ] **Step 8: Run the full suite**

Run: `bash tests/run.sh`

Expected: every suite PASS, exit 0.

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "feat: install the Claude tenant from scripts/ai-stack"
```

---

### Task 5: Tier guard — `tests/tier-boundary.test.mjs`

The rule "put it in `shared/` unless a harness forces otherwise" has no test
behind it. This adds one: every harness-bound unit must state why.

**Files:**
- Create: `tests/tier-boundary.test.mjs`
- Create: `claude/skills/ledger-driven-development/HARNESS-BOUND`
- Modify: `claude/hooks/claude-session-start.sh` (marker comment)
- Modify: `pi/extensions/ai-memory.ts` (marker comment)
- Modify: `pi/extensions/flow-skills.ts` (marker comment)
- Modify: `pi/extensions/model-ladder.ts` (marker comment)
- Modify: `pi/extensions/qwen-token-plan-catalog.ts` (marker comment)
- Modify: `pi/extensions/statusline.ts` (marker comment)
- Modify: `pi/extensions/thinking-collapse.ts` (marker comment)
- Modify: `pi/agents/Explore.md` (marker comment)
- Modify: `README.md` (document the marker)

**Interfaces:**
- Consumes: `claude/hooks/claude-session-start.sh` from Task 2.
- Produces: the marker contract other tasks and future work must satisfy —
  the literal string `harness-bound:` followed by a reason of at least 30
  characters, in a comment for code files, or as the whole contents of a
  sibling `HARNESS-BOUND` file for skill directories.

**Note on `pi/agents/*.md`:** the spec's marker rule says "comment for code
files, sibling file for skill directories". Agent definitions are neither, but
`pi/agents/Explore.md` already carries `#` comments inside its YAML
frontmatter, so the comment form fits and no new file is needed. That is the
form used here. It is a refinement within the spec's stated reasoning — put the
marker wherever a comment is already natural — not a departure from it.

- [ ] **Step 1: Write the failing test**

Create `tests/tier-boundary.test.mjs`:

```javascript
// Guard: every harness-bound unit states WHY it is harness-bound.
//
// ai-stack's rule is "put it in shared/ unless a harness forces otherwise".
// skills-content-guard.test.mjs proves the shared/skills side of that rule
// (content there stays neutral); nothing proved the other side, so either
// tenant could silently accumulate content that belonged in shared/. This
// suite closes that direction: an in-scope unit under claude/ or pi/ must
// carry a justification, and shared/ must carry none.
//
// Scope is units that could PLAUSIBLY have lived in shared/. Manifests,
// example settings, READMEs and symlinks are excluded: a manifest for harness
// X cannot be shared, so a justification there would be noise, not signal.
//
// Marker forms, by medium:
//   code (.ts, .sh, and the YAML frontmatter of pi/agents/*.md)
//       a comment line containing  harness-bound: <reason>
//   skill directories
//       a sibling HARNESS-BOUND file whose contents are the reason
// SKILL.md is prompt text fed to a model; metadata does not belong in it, and
// an unknown frontmatter key risks the harness rejecting the file.
//
// Dependency-free. Run: node tests/tier-boundary.test.mjs
import { existsSync, lstatSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

const MARKER = "harness-bound:";
const MIN_REASON = 30;

let n = 0;
let fails = 0;
function check(name, cond, detail) {
	n++;
	if (cond) console.log(`ok   - ${name}`);
	else {
		fails++;
		console.log(`FAIL - ${name}`);
		if (detail) console.log(`       ${detail}`);
	}
}

// Directory entries, sorted, tolerating an absent directory.
function entries(rel) {
	const dir = path.join(root, rel);
	if (!existsSync(dir)) return [];
	return readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
		a.name.localeCompare(b.name),
	);
}

// In-scope code files: real files only. A symlink is a deployment artifact
// pointing at content justified at its real path, so justifying it twice
// would just invite the two copies to disagree.
function codeUnits() {
	const out = [];
	for (const e of entries("claude/hooks"))
		if (e.isFile() && e.name.endsWith(".sh"))
			out.push(`claude/hooks/${e.name}`);
	for (const e of entries("pi/extensions"))
		if (e.isFile() && e.name.endsWith(".ts"))
			out.push(`pi/extensions/${e.name}`);
	for (const e of entries("pi/agents"))
		if (e.isFile() && e.name.endsWith(".md"))
			out.push(`pi/agents/${e.name}`);
	return out;
}

// Skill directories in the Claude-only tier.
function skillUnits() {
	return entries("claude/skills")
		.filter((e) => e.isDirectory())
		.map((e) => `claude/skills/${e.name}`);
}

// The reason is everything after the marker on that line, trimmed. A comment
// prefix before the marker is irrelevant, so no per-language comment syntax is
// parsed — the marker itself is the anchor.
function reasonFrom(text) {
	for (const line of text.split("\n")) {
		const at = line.indexOf(MARKER);
		if (at !== -1) return line.slice(at + MARKER.length).trim();
	}
	return null;
}

const units = codeUnits();
check("found in-scope code units under claude/ and pi/", units.length > 0);

for (const rel of units) {
	const reason = reasonFrom(readFileSync(path.join(root, rel), "utf8"));
	check(`${rel} carries a harness-bound marker`, reason !== null);
	if (reason !== null)
		check(
			`${rel} gives a substantive reason`,
			reason.length >= MIN_REASON,
			`reason was ${reason.length} chars, need ${MIN_REASON}: "${reason}"`,
		);
}

const skills = skillUnits();
check("found in-scope skill units under claude/skills", skills.length > 0);

for (const rel of skills) {
	const file = path.join(root, rel, "HARNESS-BOUND");
	const has = existsSync(file);
	check(`${rel} has a HARNESS-BOUND file`, has);
	if (has) {
		const reason = readFileSync(file, "utf8").trim();
		check(
			`${rel} gives a substantive reason`,
			reason.length >= MIN_REASON,
			`reason was ${reason.length} chars, need ${MIN_REASON}`,
		);
	}
}

// Inverse direction. A marker under shared/ means something sits in the wrong
// tier — the guard's whole point is that the boundary is checked BOTH ways,
// not just that the tenants are documented.
function walk(rel, out = []) {
	for (const e of entries(rel)) {
		const child = `${rel}/${e.name}`;
		if (lstatSync(path.join(root, child)).isSymbolicLink()) continue;
		if (e.isDirectory()) walk(child, out);
		else if (e.isFile()) out.push(child);
	}
	return out;
}

const leaked = walk("shared").filter((rel) => {
	// Reading the marker out of this suite's own prose would be a false
	// positive; nothing under shared/ should mention it at all.
	try {
		return readFileSync(path.join(root, rel), "utf8").includes(MARKER);
	} catch {
		return false;
	}
});
check(
	"no harness-bound marker under shared/",
	leaked.length === 0,
	leaked.length ? `found in: ${leaked.join(", ")}` : undefined,
);

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node tests/tier-boundary.test.mjs`

Expected: FAIL. The red lines are the inventory of every unit still missing a
justification — one `FAIL - <path> carries a harness-bound marker` for each of
the 7 pi extensions minus none, the 1 pi agent, the 1 Claude hook, plus
`FAIL - claude/skills/ledger-driven-development has a HARNESS-BOUND file`.
Expect 9 code-unit failures and 1 skill failure; the two `found in-scope ...`
checks and the `no harness-bound marker under shared/` check should already be
green.

Write down the exact list it prints. If it names a unit you did not expect, do
**not** invent a reason to silence it — see Step 6.

- [ ] **Step 3: Add the marker to the Claude hook**

In `claude/hooks/claude-session-start.sh`, add as the last line of the existing
header comment block, immediately before `command -v jq`:

```sh
# harness-bound: Claude Code's SessionStart contract requires stdout to be a
# hookSpecificOutput.additionalContext JSON envelope; no other harness consumes
# that shape. The slicing logic itself is neutral and stays in shared/hooks/.
```

The marker must be on the same line as its reason for the parser to pick it up
— the continuation lines are prose for a human and are not read by the guard,
so the first line alone must clear 30 characters. It does.

- [ ] **Step 4: Add the markers to the seven pi units**

Each goes at the end of the file's existing header comment block, matching that
file's comment style (`*` inside `/** */`, or `//`).

`pi/extensions/ai-memory.ts` (inside the `/** */` block):

```
 * harness-bound: subscribes to pi's before_agent_start event and mutates the
 * system prompt through pi's extension object. The peer implementation for
 * other harnesses is shared/hooks/load-ai-memory.sh.
```

`pi/extensions/flow-skills.ts` (`//` style):

```
// harness-bound: registers on pi's session-start and post-compaction extension
// events. Claude Code loads the equivalent always-on rule from the superpowers
// plugin instead of the flow-* set.
```

`pi/extensions/model-ladder.ts`:

```
 * harness-bound: enumerates the model catalog exposed by pi's provider
 * registry, an inventory that only exists inside this harness's process.
```

`pi/extensions/qwen-token-plan-catalog.ts`:

```
 * harness-bound: calls pi.registerProvider to replace pi's bundled
 * qwen-token-plan model list. No other harness exposes that hook.
```

`pi/extensions/statusline.ts`:

```
 * harness-bound: paints pi's footer through its statusline extension point and
 * theme slots, so the bar shares one palette with the rest of the harness.
```

`pi/extensions/thinking-collapse.ts` (`//` style):

```
// harness-bound: rewrites thinking-block rendering through pi's message-render
// extension point, replacing pi's single binary hideThinkingBlock switch.
```

`pi/agents/Explore.md` — inside the YAML frontmatter, as a `#` comment. The
file already uses `#` comments there, so add after the existing `# See docs/...`
line and before `description:`:

```
# harness-bound: overrides the agent definition pi-subagents resolves from
# ~/.pi/agent/agents; the deliberately-omitted model: key is a pi-subagents
# resolution detail.
```

Do **not** add it as a YAML key. A comment cannot be mistaken for schema.

- [ ] **Step 5: Add the skill-tier justification file**

```bash
cat > claude/skills/ledger-driven-development/HARNESS-BOUND <<'EOF'
Names git worktrees, subagents, peer sessions and the plan-then-execute skill
pair. tests/skills-content-guard.test.mjs forbids exactly that vocabulary in
shared/skills/ because pi reads that whole tree in place, so this workflow
cannot live there.
EOF
git add claude/skills/ledger-driven-development/HARNESS-BOUND
```

- [ ] **Step 6: Run the test to verify it passes**

Run: `node tests/tier-boundary.test.mjs`

Expected: PASS, exit 0.

**If a unit resists an honest reason, stop and report it rather than writing a
weak one.** A unit under `claude/` or `pi/` with no real harness constraint
belongs in `shared/`, and moving it is a separate change that is explicitly out
of scope for this plan. The spec says so. A 30-character reason that is really
"because it is here" defeats the entire guard, and the guard cannot detect it —
only you can.

- [ ] **Step 7: Confirm the inverse check is not vacuous**

The `no harness-bound marker under shared/` check passes trivially if the
walker is looking in the wrong place. Prove it can go red:

```bash
echo '# harness-bound: deliberate temporary probe to prove the check works' \
  >> shared/hooks/load-ai-memory.sh
node tests/tier-boundary.test.mjs; echo "exit=$?"
```

Expected: `FAIL - no harness-bound marker under shared/` naming
`shared/hooks/load-ai-memory.sh`, and `exit=1`. Then remove the probe:

```bash
git checkout -- shared/hooks/load-ai-memory.sh
node tests/tier-boundary.test.mjs; echo "exit=$?"
```

Expected: back to green, `exit=0`. Confirm with `git status --short` that the
probe is gone before committing.

- [ ] **Step 8: Document the marker in the README**

Add to the README, at the end of the section describing the Claude-only tier
(the `ledger-driven-development` plugin section, which already explains why
that tier exists):

```markdown
### The tier rule, and how it is enforced

Put a thing in `shared/` unless a harness forces otherwise. Both directions are
tested:

- `tests/skills-content-guard.test.mjs` — content in `shared/skills/` stays
  harness-neutral, because pi reads that tree in place.
- `tests/tier-boundary.test.mjs` — every unit in `claude/` or `pi/` that could
  plausibly have been shared states *why* it is not, and nothing in `shared/`
  claims to be harness-bound.

The justification is a `harness-bound: <reason>` comment in code files, or a
sibling `HARNESS-BOUND` file for a skill directory (`SKILL.md` is prompt text —
metadata does not belong in it). Reasons must be at least 30 characters, so the
marker cannot decay into a rubber stamp. Manifests, example settings, READMEs
and symlinks are out of scope: a manifest for one harness cannot be shared, so
justifying it would be noise.
```

- [ ] **Step 9: Run the full suite**

Run: `bash tests/run.sh`

Expected: every suite PASS including the new `tier-boundary`, exit 0.

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "test: guard that every harness-bound unit states why"
```

---

### Task 6: Per-tier test targets

`tests/run.sh` globs all 20 suites, so a pi-only change runs everything and a
suite's tier is knowable only by opening it.

**Files:**
- Modify: `tests/run.sh`
- Modify: all 21 `tests/*.test.{sh,mjs}` files (one header line each)
- Modify: `README.md` (the `tests/` layout line)

**Interfaces:**
- Consumes: `tests/tier-boundary.test.mjs` from Task 5.
- Produces: `tests/run.sh [shared|claude|pi|cross|all]`, default `all`. Tier is
  declared per suite as a line matching `tier: <name>` inside a comment.

- [ ] **Step 1: Add the tier line to every suite**

One line per file, inside the existing header comment block. Use `# tier: X`
in `.sh` suites and `// tier: X` in `.mjs` suites.

`shared` — six suites:

```
tests/flow-receiving-pr-reviews.test.mjs
tests/flow-reviewing-prs.test.mjs
tests/flow-skills.test.mjs
tests/forgejo-context-collector.test.mjs
tests/skills-content-guard.test.mjs
tests/slice-size.test.sh
```

`pi` — nine suites:

```
tests/ai-memory.test.mjs
tests/explore-upstream-drift.test.mjs
tests/flow-skills-extension.test.mjs
tests/model-ladder.test.mjs
tests/qwen-token-plan-catalog.test.mjs
tests/statusline.test.mjs
tests/statusline-extension.test.mjs
tests/thinking-collapse.test.mjs
tests/thinking-collapse-render.test.mjs
```

`claude` — one suite:

```
tests/ledger-skill.test.mjs
```

`cross` — five suites. Each one drives both sides of a contract, so either side
can break it:

```
tests/install.test.sh                  pi symlinks AND the Claude tenant (Tasks 3-4)
tests/load-ai-memory.test.sh           the shared loader AND the Claude adapter
tests/shared-skills-config.test.sh     pi settings pointing at shared/
tests/memory-injector-parity.test.mjs  the shell loader AND the pi extension
tests/tier-boundary.test.mjs           claude/, pi/ AND shared/
```

Three of the five are `.sh` and take `# tier: cross`; the two `.mjs` take
`// tier: cross`. The extension determines the comment syntax, so confirm each
filename with `ls tests/` rather than trusting this list's formatting.

- [ ] **Step 2: Write the failing test for the runner**

There is no test-of-the-test-runner today, and adding a whole suite for it is
more machinery than the change earns. Assert the behaviour by hand instead, in
Step 4, against output you can read. Skip to Step 3.

- [ ] **Step 3: Teach `run.sh` to filter**

Replace the body of `tests/run.sh` below the `HERE=` line:

```sh
# Tier filter. Suites declare their own tier in a header comment line matching
# `tier: <name>`; nothing is hand-listed here, so a new suite needs no edit to
# this file. A target runs its OWN tier plus `cross`, because cross suites are
# exactly the ones either side can break. A suite with NO tier line runs in
# every target — fail-safe: a new suite is never silently skipped, and `all`
# names it so the omission is visible rather than quiet.
TARGET=${1:-all}
case "$TARGET" in
	shared|claude|pi|cross|all) ;;
	*) printf 'usage: run.sh [shared|claude|pi|cross|all]\n' >&2; exit 2 ;;
esac

failures=0
summary=""
untiered=""
skipped=0

# $1 = suite path. Prints the declared tier, or empty if none.
tier_of() {
	sed -n '1,25p' "$1" \
		| sed -n 's/.*tier:[[:space:]]*\([a-z]*\).*/\1/p' \
		| head -n 1
}

# $1 = suite path, $2 = interpreter (sh or node). The suite runs inside the
# `if`, so a failing suite does not trip `set -e` — it is counted instead.
run_suite() {
	name=$(basename -- "$1")
	t=$(tier_of "$1")
	if [ -z "$t" ]; then
		untiered="${untiered}  ${name}\n"
	elif [ "$TARGET" != all ] && [ "$t" != "$TARGET" ] && [ "$t" != cross ]; then
		skipped=$((skipped + 1))
		return 0
	fi
	if "$2" "$1"; then
		summary="${summary}PASS ${name}\n"
	else
		failures=$((failures + 1))
		summary="${summary}FAIL ${name}\n"
	fi
	printf '\n'
}

for f in "$HERE"/*.test.sh; do
	[ -e "$f" ] || continue
	run_suite "$f" sh
done
for f in "$HERE"/*.test.mjs; do
	[ -e "$f" ] || continue
	run_suite "$f" node
done

printf '%b' "$summary"
[ "$skipped" -gt 0 ] && printf 'skipped %s suite(s) outside tier "%s"\n' "$skipped" "$TARGET"
if [ -n "$untiered" ]; then
	printf 'no tier declared (ran anyway):\n'
	printf '%b' "$untiered"
fi
[ "$failures" -eq 0 ]
```

Two details that matter. `tier_of` scans only the first 25 lines, so the word
"tier" appearing later in a suite's body cannot be misread as a declaration.
The untiered branch appends to `untiered` and then falls through to run the
suite — it does not `return`, because an undeclared suite must still run.

- [ ] **Step 4: Verify the filter by hand**

```bash
bash tests/run.sh pi
```

Expected: the 9 pi suites plus the 5 cross suites run — 14 PASS lines — and a
line reading `skipped 7 suite(s) outside tier "pi"` (6 shared + 1 claude). No
`no tier declared` section.

```bash
bash tests/run.sh claude
```

Expected: 1 claude suite plus 5 cross suites = 6 PASS lines, `skipped 15`.

```bash
bash tests/run.sh cross
```

Expected: the 5 cross suites only, `skipped 16`.

```bash
bash tests/run.sh nosuchtier; echo "exit=$?"
```

Expected: the usage line on stderr and `exit=2`.

Then prove the fail-safe works. Remove one tier line temporarily:

```bash
sed -i '/^\/\/ tier: pi$/d' tests/model-ladder.test.mjs
bash tests/run.sh claude 2>&1 | tail -5
```

Expected: `model-ladder` appears under `no tier declared (ran anyway):` **and**
its PASS line is present even though `claude` was the target. Restore it:

```bash
git checkout -- tests/model-ladder.test.mjs
```

- [ ] **Step 5: Run the default target**

Run: `bash tests/run.sh`

Expected: all 21 suites PASS, exit 0, no `skipped` line, no `no tier declared`
section. This is the invocation CI and habit both use, so it must behave
exactly as it did before this task apart from the absent extra lines.

- [ ] **Step 6: Update the README**

The layout tree line currently reads:

```
├── tests/                   test suite — run with `bash tests/run.sh`
```

Change to:

```
├── tests/                   test suite — `bash tests/run.sh [shared|claude|pi|cross|all]`
```

And add below the tier-rule section added in Task 5:

```markdown
Each suite declares its tier in a header comment (`# tier: pi`,
`// tier: cross`), so `bash tests/run.sh pi` runs the pi suites plus the cross
suites — the ones either side can break — and skips the rest. Nothing is
hand-listed in the runner: a suite with no tier line runs in every target and
is named in the summary.
```

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "test: let tests/run.sh filter suites by harness tier"
```

---

## Done criteria

- `bash tests/run.sh` green, 21 suites.
- `bash tests/run.sh pi` runs 14, skips 7.
- `scripts/ai-stack verify` checks both tenants and reports one total.
- `ls docs` shows only `plans` and `specs`.
- `ls shared/hooks` shows only `load-ai-memory.sh`.
- `grep -rn 'docs/superpowers\|docs/flow' . --exclude-dir=.git` returns nothing.
- Every unit under `claude/` and `pi/` in the guard's scope states why it is
  harness-bound, and no unit under `shared/` claims to be.
