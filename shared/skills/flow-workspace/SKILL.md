---
name: flow-workspace
description: Use when implementation work is about to start and no branch or worktree exists yet - choose branch or worktree, take the user's worktree path, drop the branch when the work is integrated
---

# Choosing the workspace

Implementation work starts in a workspace: a branch in this checkout, or
a worktree the user has already created. Never pick silently: ask the
user which one.

The directory is the user's. The branch and its contents are yours.

## Ask

Recommend a worktree when either holds:

- The labor runs in a second session (flow-handover).
- The user wants to keep using this checkout while the work runs.

Otherwise recommend a branch.

State the recommendation and its one-line reason, print both options,
then wait for the answer:

    1. Worktree - you create it, then give me the path
    2. Branch in this checkout

## Branch mode

Never do the work on main or master without explicit user consent.

    git checkout -b <branch>

## Worktree mode

Ask the user for the worktree path and wait for it. Never propose a
path, never derive one from the repository name.

Verify it by reading, never from memory:

    wt=$(cd -- "<path>" && pwd)
    git -C "${wt:?}" rev-parse --path-format=absolute --git-dir
    git -C "${wt:?}" rev-parse --path-format=absolute --git-common-dir
    git -C "${wt:?}" status --porcelain
    git -C "${wt:?}" rev-parse --abbrev-ref HEAD
    git -C "${wt:?}" rev-parse HEAD

- `${wt:?}` aborts every probe: empty `wt` -> `git -C ""` exits 0 here.
- Both probes take `--path-format=absolute`, so they are comparable: a
  plain `--git-dir` prints `.git` in a main checkout but an absolute
  path in a worktree, and comparing the two forms misfires.
- Equal answers mean a main checkout, not a worktree. Stop and say so.
- The common dir must equal the `--path-format=absolute
  --git-common-dir` probe run locally: every worktree of one repository
  shares it. A different answer is another repository. Stop and say so.
- Empty `status --porcelain` is clean. `--abbrev-ref HEAD` is the
  branch, or `HEAD` when detached. `rev-parse HEAD` is the base.

Then put it on the branch, with no second ask:

    git -C "${wt:?}" show-ref --verify --quiet refs/heads/<branch>
    git -C "${wt:?}" switch <branch>      # exists
    git -C "${wt:?}" switch -c <branch>   # does not

Already on `<branch>`: do nothing.

Stop, report and wait on any of these. Never work around one:

- A dirty tree. `git switch` may carry it onto the new branch or
  refuse it - stop and ask either way. Never stash it, never discard it.
- A branch already checked out in a sibling worktree. Git refuses with
  `fatal: '<branch>' is already used by worktree at '<path>'`. Quote it
  and name the sibling. `--ignore-other-worktrees` puts two trees on one
  branch and is never the answer.
- main or master, without explicit user consent.

Record the absolute path, the branch name and the base commit. Restate
all three as facts - they must survive compaction.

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

       git rev-parse --path-format=absolute --git-dir
       git rev-parse --path-format=absolute --git-common-dir

   With absolute on both, they differ only inside a worktree.

2. Branch mode:

       git branch -d <branch>

3. Worktree mode deletes nothing. Report the worktree path and the
   branch name as free to remove, and offer `git branch -d <branch>`
   for after the user has removed the directory - git refuses to delete
   a branch still checked out in a worktree, so the branch cannot go
   first. The offer does not block: teardown is done once it is stated.

## Rules

- The user chooses the workspace. Recommending is not deciding.
- The worktree belongs to the user: never create it, never remove it.
- One workspace per feature.
- A branch that outlives its work is clutter. Teardown is not optional.
