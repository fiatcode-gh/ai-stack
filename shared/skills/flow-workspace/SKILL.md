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
