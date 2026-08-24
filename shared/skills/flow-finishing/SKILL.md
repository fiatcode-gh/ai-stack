---
name: flow-finishing
description: Use when implementation is complete and reviewed and the branch must be integrated - verify, present options, execute, clean up
---

# Finishing a branch

## Steps

1. Run the full test suite now. Failures: stop, report them, fix
   before anything else. The menu comes only after a green suite.
2. Spec file exists? Compare the final diff against it; update the
   spec to what was actually built, commit it (`docs:`). A deliberate
   divergence gets one sentence of reason.
3. Measure the change: `git diff <base>...<branch> --stat`. More
   than 400 changed lines: say so. Add a fourth menu option: split
   into smaller branches first.
4. Confirm the base branch (usually main). Unsure? Ask: "This branch
   split from <guess> - correct?".
5. Present exactly these options and wait for the answer:

   1. Merge back to <base> locally
   2. Push and create a Pull Request
   3. Keep the branch as-is
   4. Split into smaller branches first (only offered when the diff
      exceeds 400 changed lines)

6. Execute the choice:
   - Merge: run it in the main checkout. From a worktree, first
     `cd "$(git rev-parse --git-common-dir)/.."`. Then
     `git checkout <base> && git pull && git merge <branch>`, and run
     the full test suite on the merged result. Green: read the
     flow-workspace teardown section and follow it. Red: stop and
     investigate - nothing was pushed, the merge is local and
     recoverable.
   - PR: `git push -u origin <branch>`, open the PR with the forge
     CLI (`tea` for git.fiatcode.dev, `gh` for GitHub), report the URL.
     The workspace stays until the PR merges; then run the
     flow-workspace teardown section.
   - Keep: report the branch name and the workspace path, then stop.
   - Split: agree the split point with the user, branch the first
     slice, then run flow-finishing again on the slice.

## Rules

- Integration is the user's decision. Never merge without the menu.
- Delete work only if the user literally types `discard` after you
  list exactly what will be deleted.
- A red merged result stops everything.
