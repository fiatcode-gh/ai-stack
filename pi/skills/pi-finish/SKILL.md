---
name: pi-finish
description: Auto-invoke when implementation is complete and the final whole-branch review is clean, to integrate the branch — verify tests, detect the environment, present merge/PR/keep/discard options, execute the choice, and clean up any worktrees. Trigger on "finish/wrap up/merge this branch" after build. Never runs before pi-build's final review gate is clean.
---

# pi-finish — verify, integrate, clean up

## Your segment

You are the last pipeline segment: `pi-build` has produced merged-quality commits and a clean final whole-branch review; you turn that into the user's chosen integration outcome. No subagent dispatch happens here — this segment is you, git, and (for PRs) `gh` or the `forgejo` skill.

**Order:** verify gate → detect environment → present options → execute the choice → clean up worktrees.

## Verify gate

Two checks, both must pass before you present any option. Stop and report if either fails — do not offer a menu on a branch that hasn't earned one.

**1. Final whole-branch review, clean.** This is `pi-build`'s mandatory completion gate (its own "Never" list bans handing off before it). Cross-reference it, don't re-run it — `pi-finish` has no `reviewer` dispatch of its own:

- Look for the plan-scoped ledger (`.sdd/<plan-stem>-progress.md`) for the branch. The primary signal is a distinct ledger line, separate from the per-task `Task N: complete (...)` lines, that `pi-build` records only when the final review passes: `Final whole-branch review: clean (commits <merge-base7>..<head7>)`. On a build that actually finished, this line is normally present — treat it as satisfying the gate.
- If the ledger is missing, doesn't carry that line, or is otherwise ambiguous about the final review, don't assume it happened. Ask directly: "Has `pi-build`'s final whole-branch review run and come back clean?" A "yes, tests pass" answer does not satisfy this — per-task and batch self-verification are not a substitute (that's `pi-build`'s own rule).
- If the answer is no or unclear, stop here and hand back to `pi-build`. Do not proceed to environment detection.

**2. Tests, fresh.** Re-run the project's full test suite now, in this message — evidence before the claim, not recollection of `pi-build`'s last run.

```
Tests failing (<N> failures). Must fix before completing:
[show failures]
Cannot proceed with merge/PR until tests pass.
```

Stop on failure. Both checks clean → continue.

## Detect environment

```bash
GIT_DIR=$(cd "$(git rev-parse --git-dir)" 2>/dev/null && pwd -P)
GIT_COMMON=$(cd "$(git rev-parse --git-common-dir)" 2>/dev/null && pwd -P)
git merge-base HEAD main 2>/dev/null || git merge-base HEAD master 2>/dev/null
git remote get-url origin 2>/dev/null
```

- `GIT_DIR == GIT_COMMON` → normal repo, no worktree to clean up.
- `GIT_DIR != GIT_COMMON`, named branch → worktree in play; cleanup applies on merge/discard (below).
- `GIT_DIR != GIT_COMMON`, detached HEAD → externally managed workspace; reduced menu, no cleanup.
- Remote host decides the PR path: `github.com` → `gh`; `git.fiatcode.dev` → the `forgejo` skill. No remote → PR option is N/A.
- Current branch already the base branch → merge option is N/A.

State any N/A inline with the reason; don't silently drop a menu item.

## Options

**Normal/named-worktree branch:**

```
Implementation complete, final review clean. What would you like to do?

1. Merge back to <base-branch> locally
2. Push and open a Pull Request
3. Keep the branch as-is
4. Discard this work

Which option?
```

**Detached HEAD** — drop option 1 (no merge target), renumber the rest. Keep it terse; don't editorialize the choices.

**Execute:**

1. **Merge.** From the main repo root (`cd` out of any worktree first): `git checkout <base-branch> && git pull && git merge <feature-branch>`, re-run tests on the merged result, then clean up worktree (below), then `git branch -d <feature-branch>`. Verify the merge before removing anything.
2. **Push + PR.** `git push -u origin <feature-branch>`, then open the PR: `gh pr create` for a `github.com` remote, or invoke the `forgejo` skill for `git.fiatcode.dev`. Do **not** clean up the worktree — the user needs it alive to act on review feedback (`pi-receiving-review` handles that loop).
3. **Keep.** Report the branch name and worktree path. No cleanup.
4. **Discard.** Require a typed `discard` confirmation after listing exactly what gets deleted (branch, commits, worktree). On confirmation, clean up worktree (below), then `git branch -D <feature-branch>`.

## Clean up worktrees

Only for options 1 and 4 — push+PR and keep always preserve the worktree.

```bash
WORKTREE_PATH=$(git rev-parse --show-toplevel)
```

- `GIT_DIR == GIT_COMMON` (normal repo) → nothing to clean up.
- Path under `.worktrees/` or `worktrees/` → we own it: `cd` to the main repo root, `git worktree remove "$WORKTREE_PATH"`, then `git worktree prune`.
- Any other path → the harness or `pi-subagents` owns this workspace; leave it alone. Removing a worktree you didn't create causes phantom state.

Never run `git worktree remove` from inside the worktree being removed — it fails silently. Always `cd` to the main root first.

## Never

- Present integration options before both verify-gate checks (final whole-branch review clean, tests fresh) pass.
- Treat "tests are green" as proof the final whole-branch review ran — they're independent checks.
- Merge without re-verifying tests on the merged result.
- Clean up the worktree for push+PR or keep — the user (or a review loop) still needs it.
- Delete a branch before removing its worktree, or remove a worktree from inside itself.
- Clean up a worktree not under `.worktrees/`/`worktrees/` — that's harness-owned.
- Discard without an explicit typed `discard` confirmation.
- Force-push without the user explicitly asking for it.

## Provenance

Methodology adapted from `github.com/obra/superpowers`; this is ai-stack's pi-subagents-native reimplementation.
