---
name: pi-finishing
description: Use when implementation is complete and reviewed and the branch must be integrated - verify, present options, execute, clean up
---

# Finishing a branch

## Steps

1. Run the full test suite now. Failures: stop, report them, fix
   before anything else. The menu comes only after a green suite.
2. Confirm the base branch (usually main). Unsure? Ask: "This branch
   split from <guess> - correct?".
3. Present exactly these options and wait for the answer:

   1. Merge back to <base> locally
   2. Push and create a Pull Request
   3. Keep the branch as-is

4. Execute the choice:
   - Merge: `git checkout <base> && git pull && git merge <branch>`,
     then run the full test suite on the merged result. Green:
     `git branch -d <branch>`. Red: stop and investigate - nothing
     was pushed, the merge is local and recoverable.
   - PR: `git push -u origin <branch>`, open the PR with the forge
     CLI (`tea` for git.fiatcode.dev, `gh` for GitHub), report the URL.
   - Keep: report the branch name and stop.

## Rules

- Integration is the user's decision. Never merge without the menu.
- Delete work only if the user literally types `discard` after you
  list exactly what will be deleted.
- A red merged result stops everything.
