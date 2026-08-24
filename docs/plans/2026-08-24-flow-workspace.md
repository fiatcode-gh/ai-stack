# Workspace Choice Skill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Let the user choose a branch or a git worktree each time
implementation work starts, with one skill owning the choice, the
creation, and the cleanup.

**Architecture:** Five tasks. Task 1 creates the new `flow-workspace`
skill and registers it in the routing table. Tasks 2 to 4 point the three
skills that touch a workspace at it: `flow-executing-plans` (create),
`flow-handover` (create, plus a worktree-safe exclude path), and
`flow-finishing` (teardown). Task 5 is the whole-suite gate. Every task is
a Markdown edit guarded by a structural test, so the test edit comes
first and must fail before the skill edit lands.

**Tech Stack:** Markdown skills under `shared/skills/`, Node ESM tests
with no framework and no dependencies (`tests/flow-skills.test.mjs`),
`bash tests/run.sh` as the suite runner.

**Spec:** `docs/specs/2026-08-24-flow-workspace-design.md`

## Global Constraints

- **`shared/skills/**` content must stay harness-neutral.**
  `tests/skills-content-guard.test.mjs` forbids the strings `Claude Code`,
  `logseq/config.edn`, `` `Edit` ``, `` `Write` ``, `Edit tool`,
  `Write tool`, `Skill tool`, and `weft:` there.
  `tests/flow-skills.test.mjs` additionally forbids `TodoWrite`,
  `Claude Code`, `Skill tool`, and `superpowers:` in every flow skill.
- **Every flow `SKILL.md` stays at 120 lines or fewer.** Asserted by
  `DEFAULT_LINE_CAP` in `tests/flow-skills.test.mjs`.
- **A new skill under `shared/` must NOT get a `HARNESS-BOUND` file.**
  `tests/tier-boundary.test.mjs` requires shared units to carry no
  justification marker.
- **Every asserted phrase must sit on a single line in the skill file.**
  A golden string that spans a line break fails silently. After any
  re-wrap of prose, re-run the suite.
- **`bash tests/run.sh` must be green at the end of every task**, not
  only at the end of the plan.
- **Prose style:** short plain sentences, no idioms, exact technical
  names. Never use the section-sign character (U+00A7); write
  "section 8" in words.
- **Commit convention:** Conventional Commits — `feat:`, `fix:`,
  `refactor:`, `test:`, `docs:`, `chore:`.
- **No new dependencies, no new test framework.** Tests use the house
  `check()` helper already present in the file.
- **Do not touch `flow-reviewing-prs`.** Its disposable review worktree
  lives under `mktemp -d` and is out of scope per the spec.

---

### Task 1: Create the flow-workspace skill

**Files:**
- Create: `shared/skills/flow-workspace/SKILL.md`
- Modify: `shared/skills/flow-using-skills/SKILL.md` (skill table)
- Test: `tests/flow-skills.test.mjs` (`EXPECTED` map)

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: the skill name `flow-workspace`, and four section headings
  that later tasks reference by name in prose: `## Ask`, `## Create`,
  `## Working in a worktree`, `## Teardown`. Tasks 2 to 4 send readers to
  "flow-workspace" and to "flow-workspace teardown"; those exact words
  must exist here.

- [x] **Step 1: Write the failing test**

In `tests/flow-skills.test.mjs`, add a `flow-workspace` entry to the
`EXPECTED` object. Place it after the `flow-writing-plans` entry, so the
map order matches the routing table order:

```javascript
	"flow-workspace": [
		"Never pick silently",
		"git worktree add",
		"cd <abs path> && pwd",
		"--git-common-dir",
		"git worktree remove",
		"rmdir",
		"main or master",
	],
```

In the same file, add `"flow-workspace"` to the `flow-using-skills`
array, immediately after `"flow-writing-plans"`:

```javascript
	"flow-using-skills": [
		"BEFORE any response or action",
		"trivial, it is not - use the full flow",
		"prove the edit with fresh evidence",
		"flow-brainstorming",
		"flow-writing-plans",
		"flow-workspace",
		"flow-executing-plans",
		"flow-handover",
		"flow-tdd",
		"flow-debugging",
		"flow-verification",
		"flow-reviewing-prs",
		"flow-receiving-pr-reviews",
		"flow-finishing",
	],
```

- [x] **Step 2: Run test to verify it fails**

Run: `node tests/flow-skills.test.mjs`
Expected: FAIL — `flow-workspace: SKILL.md exists` fails, and
`flow-using-skills: contains "flow-workspace"` fails.

- [x] **Step 3: Write minimal implementation**

Create `shared/skills/flow-workspace/SKILL.md` with exactly this content:

```markdown
---
name: flow-workspace
description: Use when implementation work is about to start and no branch or worktree exists yet - choose branch or worktree, create it, remove it when the work is integrated
---

# Choosing the workspace

Implementation work starts in a workspace: a branch in this checkout, or
a worktree in its own directory. Never pick silently: ask the user which
one.

## Ask

Recommend a worktree when either holds:

- The labor runs in a second session (flow-handover).
- The user wants to keep using this checkout while the work runs.

Otherwise recommend a branch.

State the recommendation and its one-line reason, print both options,
then wait for the answer:

    1. Worktree at <path>
    2. Branch in this checkout

## Create

Never do the work on main or master without explicit user consent.

Branch mode:

    git checkout -b <branch>

Worktree mode:

    root=$(git rev-parse --show-toplevel)
    dir="$root/../$(basename "$root")-worktrees/<branch>"
    git worktree add "$dir" -b <branch>
    cd "$dir" && pwd

The worktree sits beside the repository, never inside it: nothing to
exclude from git, and no test runner walks into a nested checkout. Give
the branch a name with no slash, so the worktree stays one directory
deep.

Record the absolute path that `pwd` printed. Restate it as a fact next
to the branch name - both must survive context compaction.

## Working in a worktree

- Open every subagent dispatch prompt with `cd <abs path> && pwd`. A
  subagent shell does not inherit your directory and will otherwise
  commit in the main checkout.
- Reach repository-local git files through
  `$(git rev-parse --git-common-dir)`, never through a literal `.git/`
  path. Inside a worktree `.git` is a file, so appending to
  `.git/info/exclude` fails with "Not a directory".

## Teardown

Run teardown when the work is integrated: after a local merge, or after
the pull request merges. Never after a mere push - an open pull request
still needs its workspace for review fixes.

1. Ask git which mode this is, never memory. Teardown often runs after
   compaction:

       git rev-parse --git-dir
       git rev-parse --git-common-dir

   The two answers differ only inside a worktree.

2. Branch mode:

       git branch -d <branch>

3. Worktree mode, from the main checkout - reach it with
   `cd "$(git rev-parse --git-common-dir)/.."`:

       git worktree remove <abs path>
       git branch -d <branch>
       rmdir "$(dirname <abs path>)"

   `git worktree remove` deletes the directory and refuses a dirty
   tree. Never pass `--force` before asking the user what the
   uncommitted work is. `rmdir` drops the `<repo>-worktrees` parent
   only when it is empty and fails harmlessly while another worktree
   remains, so it needs no guard of its own.

## Rules

- The user chooses the workspace. Recommending is not deciding.
- One workspace per feature.
- A branch that outlives its work is clutter. Teardown is not optional.
```

Then add one row to the skill table in
`shared/skills/flow-using-skills/SKILL.md`, between the
`flow-writing-plans` and `flow-executing-plans` rows. The table is
hand-aligned; the row below already matches the existing column widths,
so paste it verbatim without re-padding:

```
| flow-workspace            | Implementation is about to start and no branch or worktree exists yet     |
```

- [x] **Step 3b: Confirm no HARNESS-BOUND file was created**

Run: `ls shared/skills/flow-workspace/`
Expected: `SKILL.md` only. A `HARNESS-BOUND` sibling would fail
`tests/tier-boundary.test.mjs`.

- [x] **Step 4: Run tests to verify they pass**

Run: `node tests/flow-skills.test.mjs && node tests/tier-boundary.test.mjs && node tests/skills-content-guard.test.mjs`
Expected: PASS on all three. The `flow-workspace: <= 120 lines`
assertion also passes; the file above is about 100 lines.

- [x] **Step 5: Commit**

```bash
git add shared/skills/flow-workspace/SKILL.md \
        shared/skills/flow-using-skills/SKILL.md \
        tests/flow-skills.test.mjs
git commit -m "feat: add the flow-workspace skill"
```

---

### Task 2: Point flow-executing-plans at the workspace skill

**Files:**
- Modify: `shared/skills/flow-executing-plans/SKILL.md` (Setup step 1;
  Dispatch rules list)
- Test: `tests/flow-skills.test.mjs` (`flow-executing-plans` array)

**Interfaces:**
- Consumes: the skill name `flow-workspace` from Task 1.
- Produces: nothing later tasks depend on.

- [x] **Step 1: Write the failing test**

In `tests/flow-skills.test.mjs`, add `"flow-workspace"` to the
`flow-executing-plans` array, after `"never write code yourself"`:

```javascript
	"flow-executing-plans": [
		"never write code yourself",
		"flow-workspace",
		"One dispatch at a time",
		"cheapest capable model",
		"fix round",
		"no test framework",
		"not all review",
		"dual review",
	],
```

- [x] **Step 2: Run test to verify it fails**

Run: `node tests/flow-skills.test.mjs`
Expected: FAIL — `flow-executing-plans: contains "flow-workspace"`.

- [x] **Step 3: Write minimal implementation**

In `shared/skills/flow-executing-plans/SKILL.md`, replace Setup step 1:

```
1. Never work on main/master without explicit user consent. Create a
   branch: `git checkout -b <feature-name>`.
```

with:

```
1. Read flow-workspace and follow it. It asks branch or worktree,
   creates the one chosen, and gives you the absolute working path.
```

Then add one bullet to the end of the `## Dispatch rules` list, after
the "Reviewer findings are claims" bullet:

```
- Worktree mode: open every dispatch prompt with `cd <abs path> && pwd`.
  A subagent shell does not inherit your directory.
```

- [x] **Step 4: Run test to verify it passes**

Run: `node tests/flow-skills.test.mjs`
Expected: PASS. Confirm `flow-executing-plans: <= 120 lines` still
passes — the file goes from 84 to about 85 lines.

- [x] **Step 5: Commit**

```bash
git add shared/skills/flow-executing-plans/SKILL.md tests/flow-skills.test.mjs
git commit -m "feat: choose the workspace before executing a plan"
```

---

### Task 3: Point flow-handover at the workspace skill

**Files:**
- Modify: `shared/skills/flow-handover/SKILL.md` (Phase 1 steps 1, 2 and
  4; the starter prompt; Phase 2 step 1 and its closing line; Rules)
- Test: `tests/flow-skills.test.mjs` (`flow-handover` array)

**Interfaces:**
- Consumes: the skill name `flow-workspace` from Task 1.
- Produces: nothing later tasks depend on.

- [x] **Step 1: Write the failing test**

In `tests/flow-skills.test.mjs`, edit the `flow-handover` array: add
`"flow-workspace"`, and replace `".git/info/exclude"` with
`"--git-common-dir"`. The old literal path disappears from the skill in
step 3, so leaving that assertion would fail for the wrong reason:

```javascript
	"flow-handover": [
		"EVIDENCE FIRST, REPORT SECOND",
		"flow-workspace",
		"--git-common-dir",
		"Never write it to a file",
		"docs/reports/",
		"Maximum 2 fix rounds",
		"git rev-parse HEAD",
		"clean tree",
		"Do NOT merge",
		"Never improvise",
	],
```

- [x] **Step 2: Run test to verify it fails**

Run: `node tests/flow-skills.test.mjs`
Expected: FAIL — `flow-handover: contains "flow-workspace"` and
`flow-handover: contains "--git-common-dir"`.

- [x] **Step 3: Write minimal implementation**

Make five edits in `shared/skills/flow-handover/SKILL.md`.

Edit 1 — replace Phase 1 steps 1, 2 and 4. The current text is:

```
1. Pick the branch name. Record the base commit: `git rev-parse HEAD`.
2. Append `docs/reports/` to `.git/info/exclude` if missing. Local
   and uncommitted; the report is temporary, so never use `.gitignore`.
3. Print the starter prompt below as chat text. Never write it to a file.
4. End by stating three facts: branch name, base commit, report path.
   Lost them later? The topic name gives the branch and the report path;
   `git merge-base <base branch> <branch>` gives the base commit.
```

Replace it with:

```
1. Read flow-workspace and follow it. Recommend the worktree here: it
   frees this checkout while the labor session runs. Record the base
   commit: `git rev-parse HEAD`.
2. Append `docs/reports/` to the repository exclude file if missing:

       echo 'docs/reports/' >> "$(git rev-parse --git-common-dir)/info/exclude"

   Local and uncommitted; the report is temporary, so never use
   `.gitignore`. Use that path, not a literal `.git/` one - inside a
   worktree the literal path fails.
3. Print the starter prompt below as chat text. Never write it to a file.
4. End by stating four facts: workspace path, branch name, base commit,
   report path. Lost them later? The topic name gives the branch and the
   report path; `git worktree list` gives the workspace path;
   `git merge-base <base branch> <branch>` gives the base commit.
```

Edit 2 — replace the first two lines of the starter prompt block:

```
    Work in <repo path>. Run `git checkout -b <branch>` first - that is
    the only branch, and a later skill saying to create one means this one.
```

with:

```
    Work in <workspace path>. `cd` there and run `pwd` before anything
    else. Branch <branch> is already checked out there - that is the
    only branch, and a later skill saying to create one means this one.
```

Edit 3 — replace Phase 2 step 1:

```
1. Confirm you are on `<branch>` with a clean tree. Then run the full
   test suite. Read flow-verification and obey it.
```

with this wrapping, which keeps the asserted phrase "clean tree" on one
line:

```
1. `cd <workspace path>`. Confirm you are on `<branch>` with a
   clean tree. Then run the full test suite. Read flow-verification
   and obey it.
```

Edit 4 — replace the closing line of Phase 2:

```
Leave the `.git/info/exclude` line: one local line, prevents accidents.
```

with:

```
Leave the exclude line in place: one local line, prevents accidents.
```

Edit 5 — replace the last bullet under `## Rules`:

```
- Both sessions share one checkout. Do not edit files in it while the
  labor session works.
```

with:

```
- Branch mode: both sessions share one checkout. Do not edit files in
  it while the labor session works. Worktree mode has no such limit -
  the labor session has its own directory.
```

- [x] **Step 4: Run test to verify it passes**

Run: `node tests/flow-skills.test.mjs`
Expected: PASS. Confirm `flow-handover: <= 120 lines` still passes — the
file goes from 78 to about 85 lines.

- [x] **Step 5: Commit**

```bash
git add shared/skills/flow-handover/SKILL.md tests/flow-skills.test.mjs
git commit -m "feat: hand over work in a branch or a worktree"
```

---

### Task 4: Point flow-finishing at the workspace teardown

**Files:**
- Modify: `shared/skills/flow-finishing/SKILL.md` (step 6 bullets)
- Test: `tests/flow-skills.test.mjs` (`flow-finishing` array)

**Interfaces:**
- Consumes: the `## Teardown` section name from Task 1.
- Produces: nothing later tasks depend on.

- [x] **Step 1: Write the failing test**

In `tests/flow-skills.test.mjs`, add `"flow-workspace teardown"` to the
`flow-finishing` array. The two-word phrase proves the pointer names the
section, not just the skill:

```javascript
	"flow-finishing": [
		"Merge back to",
		"discard",
		"full test suite",
		"400 changed lines",
		"flow-workspace teardown",
	],
```

- [x] **Step 2: Run test to verify it fails**

Run: `node tests/flow-skills.test.mjs`
Expected: FAIL — `flow-finishing: contains "flow-workspace teardown"`.

- [x] **Step 3: Write minimal implementation**

In `shared/skills/flow-finishing/SKILL.md`, replace three bullets under
step 6.

Replace the Merge bullet:

```
   - Merge: `git checkout <base> && git pull && git merge <branch>`,
     then run the full test suite on the merged result. Green:
     `git branch -d <branch>`. Red: stop and investigate - nothing
     was pushed, the merge is local and recoverable.
```

with:

```
   - Merge: run it in the main checkout - from a worktree, `cd
     "$(git rev-parse --git-common-dir)/.."` first. Then
     `git checkout <base> && git pull && git merge <branch>`, and run
     the full test suite on the merged result. Green: read the
     flow-workspace teardown section and follow it. Red: stop and
     investigate - nothing was pushed, the merge is local and
     recoverable.
```

Replace the PR bullet:

```
   - PR: `git push -u origin <branch>`, open the PR with the forge
     CLI (`tea` for git.fiatcode.dev, `gh` for GitHub), report the URL.
```

with:

```
   - PR: `git push -u origin <branch>`, open the PR with the forge
     CLI (`tea` for git.fiatcode.dev, `gh` for GitHub), report the URL.
     The workspace stays until the PR merges; then run the
     flow-workspace teardown section.
```

Replace the Keep bullet:

```
   - Keep: report the branch name and stop.
```

with:

```
   - Keep: report the branch name and the workspace path, then stop.
```

- [x] **Step 4: Run test to verify it passes**

Run: `node tests/flow-skills.test.mjs`
Expected: PASS. Confirm `flow-finishing: <= 120 lines` still passes — the
file goes from 44 to about 50 lines.

- [x] **Step 5: Commit**

```bash
git add shared/skills/flow-finishing/SKILL.md tests/flow-skills.test.mjs
git commit -m "feat: tear down the workspace when finishing a branch"
```

---

### Task 5: Gate the whole suite and the routing prose

**Files:**
- Modify: none expected. Fix whatever the suite reports.
- Test: every suite, via `bash tests/run.sh`

**Interfaces:**
- Consumes: all four earlier tasks.
- Produces: a green suite.

- [x] **Step 1: Run the full suite**

Run: `bash tests/run.sh`
Expected: PASS on every suite. The baseline before this plan was 166
assertions in `tests/flow-skills.test.mjs`; expect about 185 after the
new skill and its phrases.

- [x] **Step 2: Re-read the four edited skills end to end**

Read each of `flow-workspace`, `flow-executing-plans`, `flow-handover`,
and `flow-finishing` in full. Check three things a structural test
cannot: the prose still reads as one voice, no step contradicts another,
and no asserted phrase got split across a line break by a re-wrap.

- [x] **Step 3: Verify the worktree recipe against real git**

The skill's commands must work, not merely read well. In a throwaway
directory:

```bash
tmp=$(mktemp -d) && cd "$tmp" && git init -q main && cd main
git commit -q --allow-empty -m init
root=$(git rev-parse --show-toplevel)
dir="$root/../$(basename "$root")-worktrees/feat-x"
git worktree add "$dir" -b feat-x
cd "$dir" && pwd
echo 'docs/reports/' >> "$(git rev-parse --git-common-dir)/info/exclude"
mkdir -p docs/reports && touch docs/reports/x.md
git status --porcelain
cd "$(git rev-parse --git-common-dir)/.."
git worktree remove "$dir"
git branch -d feat-x
rmdir "$(dirname "$dir")"
cd / && rm -rf "$tmp"
```

Expected: `git status --porcelain` prints nothing (the exclude took
effect), and every command exits 0. A non-zero exit means the skill
ships a broken recipe — fix the skill, not the check.

- [x] **Step 4: Commit any fixes**

```bash
git add -A
git commit -m "fix: correct the workspace skill wording"
```

Nothing to fix means no commit. Do not create an empty commit.
