# Workspace Choice Skill Design

**Date:** 2026-08-24
**Status:** Approved
**Skill:** `flow-workspace`

## Problem

The `flow-*` workflow set hard-codes one workspace shape: a branch in the
current checkout. `git checkout -b` appears in `flow-executing-plans`
Setup step 1 and again inside the `flow-handover` starter prompt, and
`flow-finishing` step 6 ends with `git branch -d`.

That single shape costs the set a capability it already wants.
`flow-handover` closes with the rule "Both sessions share one checkout. Do
not edit files in it while the labor session works." The constraint exists
only because there is one working tree. A git worktree removes it: the
labor session builds in its own directory while the user keeps working in
the main checkout.

The user wants to choose the shape per feature rather than accept the
hard-coded one.

## Goals

- Let the user choose a branch or a worktree whenever implementation work
  is about to start.
- Ask every time, with a stated recommendation for the situation, and wait
  for the answer.
- Own the choice in one place, so the recipe cannot drift between the
  skills that start work and the skill that ends it.
- Carry the worktree failure modes the set would otherwise repeat: a
  subagent shell that does not inherit the worktree directory, and a
  teardown that depends on remembering a choice made before compaction.
- Always remove the worktree once the work is integrated, and remove the
  `<repo>-worktrees` parent directory when it becomes empty.

## Non-goals

- A standing default that skips the question. The user asked to be asked.
- Choosing the workspace for a pull request review. `flow-reviewing-prs`
  already creates and destroys its own disposable worktree, on its own
  terms, and is not touched here.
- Multiple simultaneous worktrees for one feature.
- Any change to `flow-brainstorming`, `flow-writing-plans`, `flow-tdd`,
  `flow-debugging`, `flow-verification`, or the pull request skills.

## Location and registration

Create `shared/skills/flow-workspace/SKILL.md`. Pi discovers it through the
existing `shared/skills/` setting in `pi/settings.example.json`; no
extension registration, manifest entry, or marketplace symlink is needed.
Being harness-neutral, it must carry no sibling `HARNESS-BOUND` file —
`tests/tier-boundary.test.mjs` requires shared units to have none.

Add one row to the skill table in `flow-using-skills`, between
`flow-writing-plans` and `flow-executing-plans`.

## Architecture

`flow-workspace` owns the whole life cycle of the workspace: the question,
the creation commands, the rules for working inside a worktree, and the
teardown. Three existing skills delegate to it at their three touch points.

    flow-executing-plans  Setup step 1      -> flow-workspace (ask + create)
    flow-handover         Phase 1 step 1    -> flow-workspace (ask + create)
    flow-finishing        step 6 cleanup    -> flow-workspace (teardown)

The skill has four sections.

### Ask

The skill states which shape it recommends and why, in one line, then
prints the two numbered options and waits. It never picks silently.

Recommendation rules:

- The labor runs in a second session (`flow-handover`): worktree.
- The user wants to keep using this checkout while the work runs:
  worktree.
- Otherwise: branch.

### Create

Branch mode:

    git checkout -b <branch>

Worktree mode:

    root=$(git rev-parse --show-toplevel)
    dir="$root/../$(basename "$root")-worktrees/<branch>"
    git worktree add "$dir" -b <branch>
    cd "$dir" && pwd

The worktree lives in a sibling directory outside the repository. Nothing
needs to be excluded from git, and no test runner or file watcher walks
into a nested checkout. The absolute path printed by `pwd` is recorded and
restated as a fact, so it survives context compaction. Branch names used
in worktree mode contain no slash, keeping the worktree one directory
deep under `<repo>-worktrees`.

### Working in a worktree

Every subagent dispatch prompt opens with `cd <abs path> && pwd`. A
subagent shell does not inherit the dispatcher's directory and will
otherwise commit in the main checkout.

### Teardown

The mode is read from git, never from memory, because teardown may run
after compaction:

    git rev-parse --git-dir         # differs from --git-common-dir
    git rev-parse --git-common-dir  # inside a worktree

Branch mode removes the branch with `git branch -d <branch>`.

Worktree mode runs from the main checkout, reachable with
`cd "$(git rev-parse --git-common-dir)/.."`:

    git worktree remove <abs path>
    git branch -d <branch>
    rmdir "$(dirname <abs path>)"

`git worktree remove` deletes the directory and refuses a dirty tree. The
skill forbids `--force` without first asking the user what the uncommitted
work is. `rmdir` removes the `<repo>-worktrees` parent only when it is
empty and fails harmlessly when other worktrees remain, so it needs no
guard of its own.

Teardown runs when the work is integrated: after a local merge, or after
the pull request merges. Not after a mere push — an open pull request may
still need the workspace for review fixes.

## Changes to existing skills

### flow-using-skills

Add the routing row:

    | flow-workspace | Implementation is about to start and no branch or worktree exists |

### flow-executing-plans

Setup step 1 becomes a delegation to `flow-workspace`, which supplies the
branch or worktree and the absolute working path. The existing prohibition
on working on main or master stays.

Dispatch rules gain one bullet: in worktree mode every dispatch prompt
opens with `cd <abs path> && pwd`, because a subagent shell does not
inherit the dispatcher's directory.

### flow-handover

Phase 1 step 1 reads `flow-workspace` and recommends the worktree, because
it frees this checkout while the labor session runs. The base commit is
still recorded with `git rev-parse HEAD`.

Phase 1 step 4 states four facts instead of three: workspace path, branch
name, base commit, report path.

The starter prompt loses its branch creation instruction. Today it says
"Run `git checkout -b <branch>` first". Since the orchestrator has already
created the workspace, the prompt instead directs the labor session to the
workspace path, tells it to `cd` there and run `pwd` before anything else,
and states that the branch is already checked out — one instruction where
there were two, with identical text in both modes.

Phase 1 step 2 changes its exclude path. It currently appends
`docs/reports/` to `.git/info/exclude`, which fails inside a worktree:
there `.git` is a file, not a directory, and the append aborts with "Not
a directory". The portable form is:

    echo 'docs/reports/' >> "$(git rev-parse --git-common-dir)/info/exclude"

`--git-common-dir` returns `.git` in a normal checkout and the main
repository's `.git` from inside a worktree, so one command serves both
modes. The exclude file is shared by every worktree of the repository,
which is the wanted behaviour: the report is temporary in all of them.

Phase 2 step 1 gains the `cd` to the workspace path before confirming the
branch and the clean tree.

The closing rule becomes conditional. Branch mode keeps "both sessions
share one checkout, do not edit files in it while the labor session
works". Worktree mode has no such limit: the labor session has its own
directory.

### flow-finishing

The merge in step 6 runs in the main checkout. In worktree mode that means
`cd "$(git rev-parse --git-common-dir)/.."` first, because the base branch
cannot be checked out inside the worktree that holds the feature branch.

`git branch -d <branch>` is replaced by a delegation to the `flow-workspace`
teardown, which covers both modes.

The pull request option keeps the workspace alive and says so: teardown
runs when the pull request merges. The "keep the branch as-is" option
reports the workspace path along with the branch name.

## Testing

`tests/flow-skills.test.mjs` is the structural guard for the set. It gains:

- A `flow-workspace` entry in `EXPECTED` with the phrases that prove each
  section is present: the ask, the worktree creation command, the subagent
  `cd` rule, the git-based mode detection, and the `rmdir` parent cleanup.
- `flow-workspace` added to the required phrases of `flow-using-skills`,
  `flow-executing-plans`, `flow-handover`, and `flow-finishing`, so the
  delegation wiring cannot silently break.
- The existing `flow-handover` required phrase `.git/info/exclude`
  replaced by `--git-common-dir`. The literal old path no longer appears
  once the exclude command becomes worktree-safe, so leaving the old
  assertion in place would fail the suite for the wrong reason.

The new skill is checked by the existing generic assertions too:
frontmatter name matching its directory, a description starting with "Use
when", no forbidden harness-specific vocabulary, and the 120-line ceiling.

Asserted phrases stay short enough to survive a manual re-wrap of the
prose, since a golden string spanning a line break fails silently.

No other suite needs changes: `tier-boundary.test.mjs` requires shared
skills to carry no marker, and `skills-content-guard.test.mjs` requires
harness-neutral content, both of which the new skill satisfies by
construction.
