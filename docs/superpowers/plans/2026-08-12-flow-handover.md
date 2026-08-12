# flow-handover Implementation Plan

> **For agentic workers:** implement this plan task by task with the repository's
> own execution skill, `shared/skills/flow-executing-plans/SKILL.md`. Steps use
> checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a `flow-handover` skill that hands the labor work to a second
session and later verifies what came back, and wire it into the three flow
skills that must offer or list it.

**Architecture:** Content-only change. One new `SKILL.md`, three edited
`SKILL.md` files, one README count, and matching assertions in the existing
structural test suite. `tests/flow-skills.test.mjs` is the test harness: it
asserts required phrases per skill, so "write the failing test" means adding
phrases to its `EXPECTED` map before the prose exists.

**Tech Stack:** Markdown; `tests/flow-skills.test.mjs` (Node built-ins only);
`sh tests/run.sh` as the whole-repository runner.

**Spec:** `docs/superpowers/specs/2026-08-12-flow-handover-design.md`

## Global Constraints

- Every `flow-*` SKILL.md is capped at 80 lines by `tests/flow-skills.test.mjs`
  (`LINE_CAPS` exempts only `flow-executing-plans` at 85). Do not raise a cap.
- The suite forbids these exact substrings in every `flow-*` SKILL.md:
  `TodoWrite`, `Claude Code`, `Skill tool`, `superpowers:`. Stay
  harness-agnostic: write "session", "your harness", "`<skills-dir>`".
- `tests/skills-content-guard.test.mjs` additionally bans `Claude Code` and
  `logseq/config.edn` across all of `shared/skills/`.
- Frontmatter `name:` must equal the directory name, and `description:` must
  start with `Use when`.
- The `flow-using-skills` skill-set table has rows exactly 100 characters wide.
  Verify with `awk '{print length}'` after editing.
- `tests/flow-skills.test.mjs` is tab-indented. Match it.
- Commits in this repository are signed with `~/.ssh/id_ed25519`, which the
  command sandbox blocks. Run `git commit` with the sandbox disabled, or the
  commit fails with `No private key found`.
- Conventional Commits for every commit message.

---

### Task 1: The `flow-handover` skill

**Files:**

- Create: `shared/skills/flow-handover/SKILL.md`
- Modify: `tests/flow-skills.test.mjs` (add one entry to the `EXPECTED` map)
- Modify: `pi/README.md:11` (skill count)

**Interfaces:**

- Consumes: nothing from earlier tasks.
- Produces: the skill name `flow-handover` and its file path
  `shared/skills/flow-handover/SKILL.md`. Task 2 references both.

- [x] **Step 1: Write the failing test**

In `tests/flow-skills.test.mjs`, inside the `EXPECTED` object, insert this entry
immediately after the `"flow-executing-plans"` entry and before the
`"flow-finishing"` entry (tab-indented):

```js
	"flow-handover": [
		"EVIDENCE FIRST, REPORT SECOND",
		".git/info/exclude",
		"Never write it to a file",
		"docs/flow/reports/",
		"Maximum 2 fix rounds",
	],
```

- [x] **Step 2: Run test to verify it fails**

Run: `node tests/flow-skills.test.mjs`
Expected: FAIL — `FAIL - flow-handover: SKILL.md exists`, and the run exits
nonzero.

- [x] **Step 3: Write minimal implementation**

Create `shared/skills/flow-handover/SKILL.md` with exactly this content. The
indented block inside "Starter prompt" is a literal code block — keep the
four-space indentation, it is what makes the prompt copyable:

```markdown
---
name: flow-handover
description: Use when an approved spec or plan exists and the labor work should run in a separate session - emit a starter prompt now, verify the result later
---

# Handing over the labor work

Two phases, one skill. Phase 1 hands the labor to a second session.
Phase 2 verifies what came back. The same session does both.

Default: small and medium plans stay here under flow-executing-plans.
Hand over when the plan is large, when the labor should run on a
cheaper model, or when this session must stay clean for review.

## Phase 1 - hand over

1. Pick the branch name. Record the base commit: `git rev-parse HEAD`.
2. Append `docs/flow/reports/` to `.git/info/exclude` if missing. Local
   and uncommitted; the report is temporary, so never use `.gitignore`.
3. Print the starter prompt below as chat text. Never write it to a file.
4. End by stating three facts, so this session can resume after
   compaction: branch name, base commit, report path.
5. Stop. Wait for the user to say the labor session is done.

Report path: `docs/flow/reports/YYYY-MM-DD-<topic>-report.md`, same
topic name as the spec and the plan.

### Starter prompt - fill every angle bracket, print the rest verbatim

    Work in <repo path>. Run `git checkout -b <branch>` first.
    Spec: <spec path>. Plan: <plan path, or "none - write it first">.

    Read <skills-dir>/flow-using-skills/SKILL.md and follow it. No plan
    yet? Read flow-writing-plans, write the plan, get the user's
    approval. Then read flow-executing-plans and flow-tdd, and
    implement the plan task by task.

    Do NOT merge, push, open a pull request, run flow-finishing, or
    delete the report. Integration belongs to the session that sent you.

    Plan wrong, or blocked? Stop and ask the user. Never improvise a
    different design.

    Last act: write <report path>. Half a page. Cover only what git
    cannot show: (1) deviations from spec or plan and why, (2) anything
    blocked or left undone, (3) decisions the plan did not cover,
    (4) known weak spots. No test output, no commit hashes, no file
    lists - the verifying session takes those from the repository.

## Phase 2 - verify

EVIDENCE FIRST, REPORT SECOND. A report read first frames everything
after it. The report is a set of claims, never proof.

1. Run the full test suite now. Read flow-verification and obey it.
2. Run `git diff <base>..<branch>` and read the whole diff.
3. Check the diff against the spec and the plan, task by task:
   everything required, nothing extra.
4. Only now read the report. Use it to find claims the evidence does
   not support, and to collect what it admits was left undone.

Clean? Delete the report file, then read flow-finishing and follow it.
Leave the `.git/info/exclude` line: one local line, prevents accidents.

Not clean? Print a fix prompt as chat text - same shape as the starter
prompt, plus every finding verbatim with `file:line`.
Maximum 2 fix rounds, then stop and ask the user whether to fix here
or cut scope.

## Rules

- A failed verification keeps the report on disk.
- Never trust the report over the repository.
- Both sessions share one checkout. Do not edit files in it while the
  labor session works.
```

- [x] **Step 4: Run test to verify it passes**

Run: `node tests/flow-skills.test.mjs`
Expected: PASS — every `flow-handover` check reports `ok`, including
`flow-handover: <= 80 lines` (the file is 75 lines).

- [x] **Step 5: Correct the skill count in the pi README**

In `pi/README.md:11`, replace:

```
canonical set in [`shared/skills/`](../shared/skills/) (eight slim skills)
```

with:

```
canonical set in [`shared/skills/`](../shared/skills/) (nine slim skills)
```

- [x] **Step 6: Run the whole suite**

Run: `sh tests/run.sh`
Expected: every suite prints `PASS`, exit status 0. `skills-content-guard` must
pass too — it scans the new file for banned substrings.

- [x] **Step 7: Commit**

```bash
git add shared/skills/flow-handover/SKILL.md tests/flow-skills.test.mjs pi/README.md
git commit -m "feat(skills): add flow-handover for handing labor work to a second session"
```

(Run the commit with the command sandbox disabled — see Global Constraints.)

---

### Task 2: Wire the choice point into the three calling skills

**Files:**

- Modify: `shared/skills/flow-using-skills/SKILL.md` (skill-set table, after the
  `flow-executing-plans` row)
- Modify: `shared/skills/flow-brainstorming/SKILL.md` (step 9)
- Modify: `shared/skills/flow-writing-plans/SKILL.md` (last rule)
- Modify: `tests/flow-skills.test.mjs` (three existing `EXPECTED` entries)

**Interfaces:**

- Consumes: the skill name `flow-handover` from Task 1.
- Produces: nothing later tasks rely on. This is the final task.

- [x] **Step 1: Write the failing test**

In `tests/flow-skills.test.mjs`, add `"flow-handover"` as a required phrase to
three existing `EXPECTED` entries.

In `"flow-using-skills"`, insert it after `"flow-executing-plans",`:

```js
		"flow-handover",
```

In `"flow-brainstorming"`, change the array to:

```js
	"flow-brainstorming": [
		"HARD GATE",
		"ONE at a time",
		"docs/flow/specs/",
		"flow-handover",
	],
```

In `"flow-writing-plans"`, change the array to:

```js
	"flow-writing-plans": [
		"No placeholders",
		"docs/flow/plans/",
		"- [ ]",
		"flow-handover",
	],
```

- [x] **Step 2: Run test to verify it fails**

Run: `node tests/flow-skills.test.mjs`
Expected: FAIL — three failures, one per skill, each reading
`FAIL - <skill>: contains "flow-handover"`.

- [x] **Step 3: Write minimal implementation — the table row**

In `shared/skills/flow-using-skills/SKILL.md`, insert this line immediately
after the `| flow-executing-plans | ... |` row. It is exactly 100 characters,
matching the other rows:

```
| flow-handover        | The labor work should run in a separate session, not in this one          |
```

- [x] **Step 4: Write minimal implementation — the brainstorming choice point**

In `shared/skills/flow-brainstorming/SKILL.md`, replace this line:

```
9. Then read flow-writing-plans and follow it.
```

with:

```
9. Then offer two ways forward and wait for the answer: (1) plan and
   build here - read flow-writing-plans; (2) hand the labor to another
   session, which writes the plan itself - read flow-handover. Default
   to (1) unless the work is large or should run on a cheaper model.
```

- [x] **Step 5: Write minimal implementation — the plan choice point**

In `shared/skills/flow-writing-plans/SKILL.md`, replace these two lines:

```
- Stop after saving the plan. Ask the user to approve it, then read
  flow-executing-plans and follow it.
```

with:

```
- Stop after saving the plan. Ask the user to approve it. Then offer two
  ways forward and wait for the answer: (1) execute here - read
  flow-executing-plans; (2) hand the labor to another session - read
  flow-handover. Default to (1) unless the plan is large or should run
  on a cheaper model.
```

- [x] **Step 6: Run test to verify it passes**

Run: `node tests/flow-skills.test.mjs`
Expected: PASS, exit 0. All three skills stay under their 80-line cap
(`flow-using-skills` 43, `flow-brainstorming` 37, `flow-writing-plans` 48).

- [x] **Step 7: Verify the table alignment survived**

Run: `awk 'NR>=21 && NR<=30 {print length}' shared/skills/flow-using-skills/SKILL.md`
Expected: ten lines, every one printing `100`.

- [x] **Step 8: Run the whole suite**

Run: `sh tests/run.sh`
Expected: every suite prints `PASS`, exit status 0.

- [x] **Step 9: Commit**

```bash
git add shared/skills/flow-using-skills/SKILL.md shared/skills/flow-brainstorming/SKILL.md shared/skills/flow-writing-plans/SKILL.md tests/flow-skills.test.mjs
git commit -m "feat(skills): offer the handover choice after the spec and after the plan"
```

(Run the commit with the command sandbox disabled — see Global Constraints.)

---

## Spec coverage

| Spec decision                                  | Task |
| ---------------------------------------------- | ---- |
| One skill, two phases                          | 1    |
| Same checkout, no worktree (stated in Rules)    | 1    |
| First session picks branch, records base commit | 1    |
| Two handover points                            | 2    |
| Starter prompt is chat text, never a file       | 1    |
| Evidence before report                          | 1    |
| Report scoped to what git cannot show           | 1    |
| `.git/info/exclude`, not `.gitignore`           | 1    |
| Report deleted only after a pass                | 1    |
| Stated default so the choice is not noise       | 1, 2 |
| Deviation means stop, not improvise             | 1    |
| Maximum two fix rounds                          | 1    |
| `flow-using-skills` ninth table row             | 2    |
| Test assertions                                 | 1, 2 |
| `pi/README.md` count                            | 1    |

Nothing else in the repository enumerates the flow set: skills are discovered
from the tree, and `pi/extensions/flow-skills.ts` injects only the
`flow-using-skills` bootstrap.

---

## Review round (whole-branch review after Task 2)

Both tasks shipped green, then one reviewer over `7236fbd..HEAD` found six
defects worth fixing. Task 1's embedded skill text above is the pre-review
version; `shared/skills/flow-handover/SKILL.md` is the authority. What changed:

- **Double branch creation (critical).** The starter prompt told the labor
  session to run `git checkout -b`, and `flow-executing-plans/SKILL.md:22-23`
  then tells it to create a branch as its own Setup step 1. A literal-minded
  session lands its commits on a second branch, leaving the verifier's
  `git diff <base>..<branch>` empty while the test suite runs green on the other
  branch. The prompt now states this is the only branch, and that a later skill
  asking for one means this one.
- **Phase 2 tested an unverified tree.** Steps 2 and 3 compare committed refs,
  so uncommitted work was invisible to the compliance check but present in the
  test run. Step 1 now confirms the branch and a clean tree first.
- **Fence did not forbid handing on again.** The labor session reads
  `flow-using-skills`, whose table advertises `flow-handover` for exactly the
  situation the labor session is in. Added to the fence.
- **Fix prompt shape.** "Same shape as the starter prompt" re-emitted branch
  creation and the write-the-plan step, both wrong on round two. Now "minus the
  branch creation and the plan step".
- **Phase 2 had no routing surface.** The description and table row named only
  the hand-over trigger, never "that session reported back" — the exact case a
  compacted first session faces. Both now name both triggers.
- **Assertions were trivially satisfiable.** The only new check on the two
  choice points was the bare substring `flow-handover`, so both callers could be
  reverted to their one-line originals with the word left anywhere and the suite
  would stay green. Added `offer two ways forward` and `Default to (1)` for the
  callers, and `git rev-parse HEAD`, `clean tree`, `Do NOT merge`,
  `Never improvise` for the skill.

One finding was downgraded rather than fixed: the reviewer read `<skills-dir>`
in the prompt as undefined, but the emitting session fills every angle bracket
and knows its own skills directory, so the placeholder never reaches the labor
session unresolved. The `###` heading became `##` for consistency with the rest
of the set.

`flow-handover/SKILL.md` is now 78 lines against the 80-line cap.
