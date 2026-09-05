# User-Owned Worktrees Design

**Date:** 2026-09-04
**Status:** Approved
**Skills:** `flow-workspace`, `flow-reviewing-prs`, `flow-executing-plans`,
`flow-handover`, `flow-ldd`

## Problem

Two skills in the flow set create worktrees on their own initiative.
`flow-workspace` runs `git worktree add "$dir" -b <branch>` into a path it
computes itself (`<repo>-worktrees/<branch>`), and removes it at teardown.
`flow-reviewing-prs` creates a detached worktree per pull request under
`mktemp -d` and removes it after publication.

The user wants worktree directories to be theirs alone. A session should be
told where the worktree is, never decide where it goes, and never create or
delete one — in a feature session, a bug-fix session, or a pull request
review alike.

Two consequences follow, and both are the real work here. Creation was also
where a session learned the facts it must carry through compaction: the
absolute path, the branch, the base commit, and that the directory is a
worktree rather than the main checkout. Those facts now have to be read out
of a path the user names, and verified — because a handed-over path can be
wrong in ways a self-created one cannot: nonexistent, relative, not a
worktree, a worktree of a different repository, or dirty. A review worktree
adds one more, because a review resets it hard: the very directory the session
is running in.

Two things are deliberately not refusals. Sitting on `main` needs none: the
intake switches the worktree onto the story branch. And a clean worktree that
holds someone else's work is indistinguishable from a fresh one, so only its
dirty form is caught.

## Goals

- No skill in the flow set creates or removes a worktree directory.
- Every worktree entry point asks the user for the path and waits.
- Replace creation with verification: prove the path exists and is a worktree
  of this repository; read the branch, the cleanliness, and the base commit
  from git rather than from memory.
- In `flow-reviewing-prs` only, also prove the path is not the directory the
  session itself runs in. `flow-workspace` must not make that check: working
  in the directory the user handed over is exactly what worktree mode is for.
- Put the worktree on the right branch automatically, without a second ask.
- Keep `flow-reviewing-prs`'s exact-head gate exactly as strong as it is now.
- Make the ownership line hard to undo by accident.

## Non-goals

- Branch mode. A branch is not a worktree, so `git checkout -b` in the
  current checkout and `git branch -d` at teardown are unchanged, and the
  branch-versus-worktree question and its recommendation stay as they are.
- Suggesting a `git worktree add` command for the user to paste. The session
  asks where the worktree is and waits; it does not compute paths.
- A reusable long-lived review worktree. The user makes a fresh one per pull
  request.
- Any change to how specs, plans, or reports are stored or committed.

## The ownership line

The **directory** is the user's. No flow skill runs `git worktree add`,
`git worktree remove`, or an `rmdir` of a worktree parent, ever again.

The **branch and the contents** are the session's. `git switch`,
`git switch -c`, `git reset --hard`, and every commit stay session-owned, and
now run inside a directory the user handed over.

This split is what keeps the review skill's guarantees intact: the session
still owns the state of the review worktree, so it can still prove that what
it reads is the forge-reported head.

## `flow-workspace`: intake replaces creation

### Ask

The branch-versus-worktree ask, its recommendation, and its two-line option
list stay. Worktree mode gains one step before anything else: ask the user
for the worktree path and wait for it. Never propose a path, never derive one
from the repository name.

### Verify, by reading

Given the user's `<path>`, run these and keep the output as the recorded
facts:

    wt=$(cd -- "<path>" && pwd)
    git -C "${wt:?}" rev-parse --path-format=absolute --git-dir
    git -C "${wt:?}" rev-parse --path-format=absolute --git-common-dir
    git -C "${wt:?}" status --porcelain
    git -C "${wt:?}" rev-parse --abbrev-ref HEAD
    git -C "${wt:?}" rev-parse HEAD

- `cd` yields the absolute path, but it does not prove the directory
  exists: on a bad path the substitution leaves `wt` empty, and
  `git -C ""` does not fail — it probes the current directory and exits
  0, so the probes differ and the recipe concludes "valid worktree" about
  a directory the user never named. Verified. Every probe therefore
  carries `${wt:?}`, not only the first: shell state does not survive
  between separate tool calls, so a per-line guard is the only form that
  holds however the block is run.
- Both directory probes take `--path-format=absolute` so that they are
  comparable at all: a plain `--git-dir` prints `.git` in a main checkout
  but an absolute path in a worktree, so comparing one form against the
  other reports "not a worktree" for a worktree and the reverse.
- The two differ only inside a worktree. Equal answers mean the user named
  a main checkout: stop and say so.
- The absolute `--git-common-dir` must equal the answer that
  `git rev-parse --path-format=absolute --git-common-dir` gives where the
  session already is — the local run needs the same flag, or a plain local
  `.git` compared against the worktree's absolute path reports "another
  repository" about the right one. Worktrees of one repository share that
  directory, so this holds whether the session sits in the main checkout or
  in another worktree. A different answer means a worktree of another
  repository: stop and say so.
- Empty `status --porcelain` means clean.
- `--abbrev-ref HEAD` gives the current branch, or `HEAD` when detached.
- `rev-parse HEAD` is the base commit.

Restate the absolute path, the branch name, and the base commit as facts.
All three must survive compaction.

### Put it on the branch

Three cases, decided from `--abbrev-ref HEAD` and
`git -C "${wt:?}" show-ref --verify --quiet refs/heads/<branch>`:

- Already on `<branch>`: do nothing.
- The branch exists: `git -C "${wt:?}" switch <branch>`.
- The branch does not exist: `git -C "${wt:?}" switch -c <branch>`.

Switch automatically in both cases; this needs no ask.

Two of these three change state; `show-ref --verify --quiet` reads. On those
two the guard matters more than it does on any read probe. With `wt` unset,
`git -C "" switch -c <branch>` exits 0 in the main checkout and moves that
checkout onto the story branch — verified — which destroys the only reason
worktree mode exists.

### Stops

Each of these reports what was found and waits for the user. None of them is
worked around:

- **Dirty tree.** `git switch` may carry the uncommitted work onto the
  new branch or refuse it, depending on whether the target branch
  touches the same file — both verified. The session stops and asks
  either way; the work is the user's to explain. Never stash it, never
  discard it.
- **Branch checked out in a sibling worktree.** Git refuses with
  `fatal: '<branch>' is already used by worktree at '<path>'`. Quote it and
  name the sibling. `--ignore-other-worktrees` would put two trees on one
  branch and is never the answer.
- **`main` or `master`** as the target — when `<branch>` is `main` or
  `master` — without the user's explicit consent, as today. Not what the
  worktree was found sitting on: the intake switches it off `main` by design.

### Teardown

Teardown still runs when the work is integrated, never after a mere push, and
still asks git which mode it is in rather than trusting memory:

    git rev-parse --path-format=absolute --git-dir
    git rev-parse --path-format=absolute --git-common-dir

Both halves need `--path-format=absolute`, for the same reason the intake
probes do. Without it a main checkout's *subdirectory* answers
`/abs/path/repo/.git` and `../.git` — different, so branch mode reads as
worktree mode, `git branch -d` never runs, and the session reports a
nonexistent worktree as free to remove. Verified. With the flag on both, the
same subdirectory correctly reads as a main checkout.

Branch mode is unchanged: `git branch -d <branch>`.

Worktree mode removes nothing. It reports the worktree path and the branch
name as free to remove, and offers to run `git branch -d <branch>` once the
user has removed the directory — git refuses to delete a branch that is still
checked out in a worktree, so the branch deletion cannot come first. The offer
does not block: teardown is finished once it is stated.

## `flow-reviewing-prs`: the gate survives, the creation goes

The user creates a fresh detached worktree per pull request. The skill asks
for it and waits, then verifies it before touching it, and records its
absolute path. The branch-alignment step does not apply here: a review
worktree stays detached.

`references/forge-operations.md` keeps the whole ref-fetch recipe — the
canonical `refs/pull/$number/head` first, the validated clone-URL fallback,
`test "$(git rev-parse "$review_ref")" = "$head_oid"`. Only the worktree
lines change. Verification runs first, ahead of `git fetch --prune origin`,
because there is nothing to fetch for a directory that is about to be
refused:

    : "${review_dir:?review worktree path not set}"
    review_dir=$(cd -- "${review_dir:?}" && pwd) ||
      { echo "review worktree path is unset or missing" >&2; exit 1; }
    wt_git=$(git -C "${review_dir:?}" \
      rev-parse --path-format=absolute --git-dir)
    wt_common=$(git -C "${review_dir:?}" \
      rev-parse --path-format=absolute --git-common-dir)
    repo_git=$(git rev-parse --path-format=absolute --git-dir)
    repo_common=$(git rev-parse --path-format=absolute --git-common-dir)
    test "${wt_git:?}" != "${wt_common:?}" ||
      { echo "$review_dir is a main checkout, not a worktree" >&2; exit 1; }
    test "${wt_common:?}" = "${repo_common:?}" ||
      { echo "$review_dir belongs to another repository" >&2; exit 1; }
    test "${wt_git:?}" != "${repo_git:?}" ||
      { echo "$review_dir is the worktree this session runs in" >&2; exit 1; }

That is flow-workspace's intake shape minus the branch alignment, and every
part of it is load-bearing:

- The standalone unset guard is deliberate redundancy, kept because the step
  it protects is destructive. The `cd -- ... && pwd` line below already
  refuses unset, empty and nonexistent on its own, with the right message —
  verified by deleting the guard and re-running all three. The guard earns
  its place by naming the variable before any command runs.
- `cd -- ... && pwd` refuses a nonexistent path with its own reason, and
  makes a relative one absolute so it matches the `pwd` check
  `references/review-lenses.md` gives every specialist.
- The intermediates carry `${...:?}` as well. Run genuinely line-by-line
  they do not survive between calls, and `test "" != ""` then refuses a
  perfectly valid worktree as a main checkout.
- `wt_git` against the session's own `--git-dir` refuses the directory the
  session is sitting in — the hard gate one line above says to keep the
  active checkout untouched. flow-workspace states its sibling-worktree stop
  outright; here the old `git worktree add` used to refuse this by accident,
  and removing the creation removed the accident.

Then the reset, guarded and chained:

    test -z "$(git -C "${review_dir:?}" status --porcelain)" ||
      { echo "review worktree is dirty; stop and ask the user" >&2; exit 1; }
    git -C "${review_dir:?}" switch --detach "$review_ref" &&
      git -C "${review_dir:?}" reset --hard "$head_oid"
    test "$(git -C "${review_dir:?}" rev-parse HEAD)" = "$head_oid"

The dirty check is a hard stop rather than a warning: `reset --hard` into the
user's uncommitted work destroys it, and the directory is the user's.

`switch --detach` onto the review ref replaces `worktree add --detach`, but
detaching is not by itself what keeps the reset off a branch. The `&&` is.
Run line-by-line, which is the execution model the per-line guards themselves
assume, a *failed* switch leaves the worktree on its branch and the reset
then moves that branch, while both equality proofs still pass afterwards.
Verified. Chained, the reset cannot run after a failed switch, the head check
fails instead, and no code is read.

Cleanup deletes only the session's own artifacts and reports the rest:

    git update-ref -d "$review_ref"
    rm -rf -- "${packet_dir:?packet directory not set}"

Then state that `$review_dir` is free to remove, and report anything cleanup
fails to remove. Nothing under `$review_dir` is deleted, and the skill keeps
no `review_root` of its own. The hard gate reads "Keep the active checkout
untouched; verify the worktree the user names", and step 1.2 states the
recipe's real order: ask and verify first, then fetch.

## Consumers: wording, not behavior

- `flow-executing-plans` setup step 1 says flow-workspace "creates the one
  chosen", which stops being true: it takes the worktree path from the user
  or creates the branch in this checkout.
- `flow-handover` step 1 keeps recommending a worktree, now one the user
  supplies. The recovery hint `git worktree list` stays correct.
- `flow-ldd` phase 5 row reads "Branch off the named base commit into a fresh
  worktree directory" and becomes take the user's worktree path, then put it
  on the story branch off the named base commit.
- `flow-ldd`'s `references/build-prompt.md` item 1 asks the architect to write
  either "already created — do NOT create it" or "create it". The second case
  no longer exists: always already created, never create, never remove.
- `flow-finishing` step 6 already merges from the main checkout by way of
  `--git-common-dir` and only references flow-workspace's teardown. Unchanged.

## Testing

The suites are required-phrase checks over the skill text, so they move with
it. Asserted phrases stay short enough to survive a re-flow.

- `tests/flow-skills.test.mjs`: the `flow-workspace` list carries no
  `git worktree add`, `git worktree remove` or `rmdir`. It pins whole recipe
  lines rather than fragments — `git -C "${wt:?}" rev-parse
  --path-format=absolute --git-dir`, `git -C "${wt:?}" show-ref --verify
  --quiet`, `git -C "${wt:?}" switch <branch>`, `git -C "${wt:?}" switch -c`,
  and the teardown's own `git rev-parse --path-format=absolute --git-dir` —
  because a whole line pins the guard and the flag together. The two switch
  lines are pinned separately, and the `<branch>` suffix is what tells them
  apart: unguarding either one alone fails the suite — verified both ways.
  A bare `--path-format=absolute` is also satisfied by the prose under the
  block, so a mutant that stripped `${wt:?}` off the commands passed it.
  Plus the ask, `--git-common-dir`, `status --porcelain`,
  `cd <abs path> && pwd`, the free-to-remove teardown, `never create it`,
  and `main or master`.
- `tests/flow-reviewing-prs.test.mjs`: `switch --detach` in place of
  `git worktree add --detach`, plus `review worktree is dirty`,
  `git -C "${review_dir:?}"`, `cd -- "${review_dir:?}" && pwd`,
  `"${wt_git:?}"`, `switch --detach "$review_ref" &&`, the own-worktree
  refusal message, and `rev-parse --path-format=absolute --git-dir` — one
  phrase per guarantee above. That last one is a fragment because the
  backslash continuation splits the line, and this suite collapses
  whitespace before matching; stripping the flag file-wide fails it. Not
  `reset --hard` on its own: that line predates the change, so asserting it
  proves nothing.
- New guard, the actual regression net: no file under `shared/skills/flow-*`
  may contain `git worktree add` or `git worktree remove`. It walks every
  file under each skill directory recursively and follows symlinks, so a new
  subdirectory, a shipped script, or a top-level `flow-x/NOTES.md` cannot
  escape it. Without it the next edit to a recipe can quietly restore
  session-side creation, and no required-phrase list would notice.

## Supersedes

This replaces two decisions in
`docs/specs/2026-08-24-flow-workspace-design.md`: the create-and-teardown
recipe in its architecture section, and its non-goal "Choosing the workspace
for a pull request review — `flow-reviewing-prs` already creates and destroys
its own disposable worktree, on its own terms, and is not touched here." The
review skill is in scope now. Every other decision in that spec stands.
