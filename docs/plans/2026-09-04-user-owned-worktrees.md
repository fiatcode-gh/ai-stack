# User-Owned Worktrees Implementation Plan

> Execute with flow-executing-plans, task by task.

**Goal:** No flow skill creates or removes a worktree directory; every
worktree entry point asks the user for the path and verifies it.
**Spec:** `docs/specs/2026-09-04-user-owned-worktrees-design.md`

## Global constraints

- Every `flow-*` SKILL.md stays at or under 120 lines
  (`DEFAULT_LINE_CAP` in `tests/flow-skills.test.mjs`, and an independent
  120-line check in `tests/flow-reviewing-prs.test.mjs`).
  `flow-reviewing-prs/SKILL.md` is at 119 today: its edits must not add a
  net line.
- `tests/flow-skills.test.mjs` matches phrases with raw
  `text.includes()`, so every asserted phrase must be short and must sit
  on one line of the skill file. `tests/flow-ldd.test.mjs` and
  `tests/flow-reviewing-prs.test.mjs` collapse whitespace first, so
  phrases there may span a wrap.
- The `git worktree add` / `git worktree remove` ban is scoped to
  `shared/skills/flow-*`. `blog-post/SKILL.md` line 72 cites
  `git worktree add ../pr-42` as an example of concrete prose and must
  keep it.
- Branch mode is untouched: `git checkout -b` at the start and
  `git branch -d` at teardown stay exactly as they are.
- No `--author` on any commit.
- Run the full suite with `sh tests/run.sh` before each commit.

## Task 1: flow-workspace becomes intake, not creation

**Files:** `shared/skills/flow-workspace/SKILL.md`,
`tests/flow-skills.test.mjs`

- [x] Write the failing test. In `tests/flow-skills.test.mjs`, replace the
      `"flow-workspace"` entry of `EXPECTED` with:

          "flow-workspace": [
              "Never pick silently",
              "wait for it",
              "--git-dir",
              "--git-common-dir",
              "status --porcelain",
              "switch -c",
              "cd <abs path> && pwd",
              "free to remove",
              "never create it",
              "main or master",
          ],

      This drops `"git worktree add"`, `"git worktree remove"` and
      `"rmdir"` and adds six phrases the current text does not contain.

- [x] Run it, confirm it fails: `node tests/flow-skills.test.mjs` must
      report FAIL lines for `wait for it`, `--git-dir`,
      `status --porcelain`, `switch -c`, `free to remove` and
      `never create it`.

- [x] Write the minimal implementation. Replace
      `shared/skills/flow-workspace/SKILL.md` with:

          ---
          name: flow-workspace
          description: Use when implementation work is about to start and no branch or worktree exists yet - choose branch or worktree, take the user's worktree path, drop the branch when the work is integrated
          ---

          # Choosing the workspace

          Implementation work starts in a workspace: a branch in this
          checkout, or a worktree the user has already created. Never pick
          silently: ask the user which one.

          The worktree directory is the user's. The branch and the contents
          are yours.

          ## Ask

          Recommend a worktree when either holds:

          - The labor runs in a second session (flow-handover).
          - The user wants to keep using this checkout while the work runs.

          Otherwise recommend a branch.

          State the recommendation and its one-line reason, print both
          options, then wait for the answer:

              1. Worktree - you create it, then give me the path
              2. Branch in this checkout

          ## Branch mode

          Never do the work on main or master without explicit user consent.

              git checkout -b <branch>

          ## Worktree mode

          Ask the user for the worktree path and wait for it. Never propose
          a path, never derive one from the repository name.

          Verify it by reading, never from memory:

              wt=$(cd -- "<path>" && pwd)
              abs="rev-parse --path-format=absolute"
              git -C "$wt" $abs --git-dir
              git -C "$wt" $abs --git-common-dir
              git -C "$wt" status --porcelain
              git -C "$wt" rev-parse --abbrev-ref HEAD
              git -C "$wt" rev-parse HEAD

          - Both probes take `--path-format=absolute`, so they are
            comparable: a plain `--git-dir` prints `.git` in a main checkout
            and an absolute path in a worktree, and comparing the two forms
            misfires.
          - Equal answers mean the user named a main checkout, not a
            worktree. Stop and say so.
          - The common dir must equal what `git $abs --git-common-dir`
            prints where you already are: every worktree of one repository
            shares it. A different answer is another repository. Stop and
            say so.
          - Empty `status --porcelain` is clean. `--abbrev-ref HEAD` is the
            branch, or `HEAD` when detached. `rev-parse HEAD` is the base.

          Then put it on the branch, with no second ask:

              git -C "$wt" show-ref --verify --quiet refs/heads/<branch>
              git -C "$wt" switch <branch>      # exists
              git -C "$wt" switch -c <branch>   # does not

          Already on `<branch>`: do nothing.

          Stop, report and wait on any of these. Never work around one:

          - A dirty tree. A switch needs a clean one, and the uncommitted
            work is the user's to explain. Never stash it, never discard it.
          - A branch already checked out in a sibling worktree. Git refuses
            with `fatal: '<branch>' is already used by worktree at
            '<path>'`. Quote it and name the sibling.
            `--ignore-other-worktrees` puts two trees on one branch and is
            never the answer.
          - main or master, without explicit user consent.

          Record the absolute path, the branch name and the base commit.
          Restate all three as facts - they must survive compaction.

          ## Working in a worktree

          - Open every subagent dispatch prompt with `cd <abs path> && pwd`.
            A subagent shell does not inherit your directory and will
            otherwise commit in the main checkout.
          - Reach repository-local git files through
            `$(git rev-parse --git-common-dir)`, never through a literal
            `.git/` path. Inside a worktree `.git` is a file, so appending
            to `.git/info/exclude` fails with "Not a directory".

          ## Teardown

          Run teardown when the work is integrated: after a local merge, or
          after the pull request merges. Never after a mere push - an open
          pull request still needs its workspace for review fixes.

          1. Ask git which mode this is, never memory. Teardown often runs
             after compaction:

                 git rev-parse --git-dir
                 git rev-parse --git-common-dir

             The two answers differ only inside a worktree.

          2. Branch mode:

                 git branch -d <branch>

          3. Worktree mode deletes nothing. Report the worktree path and
             the branch name as free to remove, and offer
             `git branch -d <branch>` for after the user has removed the
             directory - git refuses to delete a branch still checked out
             in a worktree, so the branch cannot go first. The offer does
             not block: teardown is done once it is stated.

          ## Rules

          - The user chooses the workspace. Recommending is not deciding.
          - The worktree directory is the user's: never create it, never
            remove it.
          - One workspace per feature.
          - A branch that outlives its work is clutter. Teardown is not
            optional.

- [x] Run the tests, confirm they pass: `node tests/flow-skills.test.mjs`
      green, `wc -l shared/skills/flow-workspace/SKILL.md` at or under 120,
      then `sh tests/run.sh` all green.

- [x] Commit:
      `git commit -m "feat(flow): flow-workspace takes the user's worktree instead of creating one"`

## Task 2: consumer skills stop promising creation

**Files:** `shared/skills/flow-executing-plans/SKILL.md`,
`shared/skills/flow-handover/SKILL.md`,
`shared/skills/flow-ldd/SKILL.md`,
`shared/skills/flow-ldd/references/build-prompt.md`,
`tests/flow-skills.test.mjs`, `tests/flow-ldd.test.mjs`

- [x] Write the failing test. In `tests/flow-skills.test.mjs`, append
      `"takes the worktree path the user gives"` to the
      `"flow-executing-plans"` phrase list. In `tests/flow-ldd.test.mjs`,
      add after the existing build-prompt checks:

          check(
              "build prompt states the worktree already exists and is the user's",
              buildPrompt.includes("already created - do NOT create it") &&
                  buildPrompt.includes("never remove it"),
          );

- [x] Run it, confirm it fails: `node tests/flow-skills.test.mjs` and
      `node tests/flow-ldd.test.mjs` each report one new FAIL.

- [x] Write the minimal implementation.

      `flow-executing-plans/SKILL.md` Setup step 1 becomes:

          1. Read flow-workspace and follow it. It asks branch or worktree,
             takes the worktree path the user gives or creates the branch
             here, and gives you the absolute working path.

      `flow-handover/SKILL.md` step 1 first sentence becomes:

          1. Read flow-workspace and follow it. Recommend the worktree here
             - it frees this checkout while the labor session runs, and the
             user creates it. Name the branch after the spec topic -
             recovery below depends on that. Record the base commit:
             `git rev-parse HEAD`.

      `flow-ldd/SKILL.md` phase 5 table row becomes:

          | Worktree preparation (phase 5) | `flow-workspace` | Take the worktree path from the user, then put it on the story branch off the named base commit. |

      `flow-ldd/references/build-prompt.md` item 1 becomes:

          1. **The worktree path.** It is **already created - do NOT create
             it**, and **never remove it**: the directory is the user's.
             Ask the user for the path before writing the prompt.

- [x] Run the tests, confirm they pass: `node tests/flow-skills.test.mjs`,
      `node tests/flow-ldd.test.mjs`, then `sh tests/run.sh` all green, and
      confirm `flow-ldd/SKILL.md` is still at or under 120 lines.

- [x] Commit:
      `git commit -m "docs(flow): consumer skills take the worktree path instead of creating it"`

## Task 3: flow-reviewing-prs keeps its gate, loses the creation

**Files:** `shared/skills/flow-reviewing-prs/SKILL.md`,
`shared/skills/flow-reviewing-prs/references/forge-operations.md`,
`tests/flow-reviewing-prs.test.mjs`, `tests/flow-skills.test.mjs`

- [x] Write the failing test. Two parts.

      In `tests/flow-reviewing-prs.test.mjs`, replace the
      `"git worktree add --detach"` phrase with `"switch --detach"` and add
      `"review worktree is dirty"` to the same list.

      In `tests/flow-skills.test.mjs`, append the ownership guard after the
      `EXPECTED` loop:

          // Worktree directories belong to the user (2026-09-04 spec). No
          // flow skill may create or remove one - not in a SKILL.md, not in
          // a reference. The phrase lists above pin what the text says; this
          // pins what it must never say again, across every flow file at
          // once, so the next edit to a recipe cannot quietly restore
          // session-side creation. Scoped to flow-* on purpose: blog-post
          // cites `git worktree add ../pr-42` as an example of concrete
          // prose, which is not a recipe.
          const OWNERSHIP_BANNED = ["git worktree add", "git worktree remove"];
          for (const skill of readdirSync(skillsDir).sort()) {
              if (!skill.startsWith("flow-")) continue;
              const dir = path.join(skillsDir, skill);
              const candidates = [path.join(dir, "SKILL.md")];
              const refs = path.join(dir, "references");
              if (existsSync(refs))
                  for (const f of readdirSync(refs).sort())
                      if (f.endsWith(".md")) candidates.push(path.join(refs, f));
              for (const file of candidates) {
                  if (!existsSync(file)) continue;
                  const text = readFileSync(file, "utf8");
                  for (const bad of OWNERSHIP_BANNED)
                      check(
                          `${path.relative(skillsDir, file)}: no "${bad}"`,
                          !text.includes(bad),
                      );
              }
          }

- [x] Run it, confirm it fails: `node tests/flow-reviewing-prs.test.mjs`
      reports FAIL for `switch --detach` and `review worktree is dirty`;
      `node tests/flow-skills.test.mjs` reports FAIL for
      `flow-reviewing-prs/references/forge-operations.md: no "git worktree
      add"` and the matching `remove` line. Task 1 already cleared
      flow-workspace, so those two are the only ownership FAILs.

- [x] Write the minimal implementation.

      In `references/forge-operations.md`, delete the two lines

          review_root=$(mktemp -d "${TMPDIR:-/tmp}/flow-pr-review.XXXXXX")
          review_dir="$review_root/worktree"

      and open that block with a comment naming the source of `review_dir`:

          # $review_dir is the worktree the user created for this pull
          # request. Never created here, never removed here.

      Replace the `git worktree add --detach` line with a dirty check and a
      detach, keeping both equality proofs:

          test -z "$(git -C "$review_dir" status --porcelain)" ||
            { echo "review worktree is dirty; stop and ask the user" >&2; exit 1; }
          git -C "$review_dir" switch --detach "$review_ref"
          git -C "$review_dir" reset --hard "$head_oid"
          test "$(git -C "$review_dir" rev-parse HEAD)" = "$head_oid"

      In the cleanup block, drop `git worktree remove --force "$review_dir"`
      and `rmdir "$review_root"`, keeping:

          git update-ref -d "$review_ref"
          rm -rf -- "${packet_dir:?packet directory not set}"

      and follow it with one line of prose: the review worktree is the
      user's - report its path as free to remove and delete nothing.
      `packet_dir` has its own `mktemp` at the top of the file, so it is
      unaffected.

      In the sentence after the code block, replace "cleanup still removes
      only the worktree, custom ref, and packet directory" with "cleanup
      still removes only the custom ref and the packet directory".

      In `SKILL.md`, the hard gate becomes

          - Keep the active checkout untouched. Work in a review worktree the user names, verified as flow-workspace verifies one.

      step 1.2 becomes

          2. Fetch with pruning, fetch the pull head ref, ask the user for the
             review worktree, detach and hard-reset it to the reported head, and
             prove equality.

      and in "Re-review after fixes" replace "then remove the worktree and
      ref" with "then delete the ref and report the worktree as free to
      remove". Keep the net line count of SKILL.md at or below 119.

- [x] Run the tests, confirm they pass:
      `node tests/flow-reviewing-prs.test.mjs` and
      `node tests/flow-skills.test.mjs` green,
      `wc -l shared/skills/flow-reviewing-prs/SKILL.md` at 119 or fewer,
      then `sh tests/run.sh` all green.

- [x] Commit:
      `git commit -m "feat(flow): pr review works in a user-named worktree and never creates one"`

## Task 1 record

Delivered in `ec3f7b7`, then two fix rounds: `705810c` (review findings) and
`10637d4` (minor findings). Corrections found during the task, every one
verified by running the command rather than by reading:

- `wt=$(cd -- "<path>" && pwd)` does not prove the path exists. On a bad
  path `wt` is empty and `git -C ""` exits 0 against the current
  directory, so the recipe would call a directory the user never named a
  valid worktree. Every probe now carries `${wt:?}` — one guard on the
  first probe is not enough, because shell state does not survive between
  separate tool calls.
- The local half of the common-dir comparison needs
  `--path-format=absolute` spelled out. Without it a plain local `.git`
  against the worktree's absolute path reports "another repository" about
  the right repository.
- "A switch needs a clean one" was false. `git switch` carries
  non-conflicting uncommitted work across and exits 0, and refuses only
  when the target branch would overwrite it. The text now states both
  outcomes, and the session's duty is the same either way.
- The task's literal SKILL.md text ran to 124 lines against a 120 cap.
  Four sentences were shortened; nothing was left unwrapped, and the file
  holds 72 columns.
- The plan prescribed a `"--git-dir"` phrase for `EXPECTED`. `705810c`
  shipped `"--path-format=absolute"` and `"show-ref --verify --quiet"`
  instead, because the recipe had gained the absolute flag and a plain
  `--git-dir` would have matched the flagged line without pinning the flag.
  Neither replacement pinned the `${wt:?}` guard, which is what the
  whole-branch review later caught.

The paragraph here used to record the guards as unpinnable, on the reasoning
that "a substring test cannot express that". That was wrong, and the
whole-branch review disproved it: phrase entries express it exactly, because
a whole recipe line carries the guard and the flag together. Residue does
remain, listed at the end of this file.

- `tests/flow-skills.test.mjs` now pins `git -C "${wt:?}" rev-parse
  --path-format=absolute --git-dir`, `git -C "${wt:?}" show-ref --verify
  --quiet` and `git -C "${wt:?}" switch -c` — whole lines, so the read
  probes and every state-changing command are covered — plus
  `git -C "${wt:?}" switch <branch>`, added last of all, and the teardown's
  own `git rev-parse --path-format=absolute --git-dir`. The `<branch>`
  suffix is what keeps that phrase off the `switch -c` line: mutants that
  unguard either line alone each fail, verified.
- `tests/flow-reviewing-prs.test.mjs` pins `git -C "${review_dir:?}"`.
- Both were mutation-proved: stripping every `${wt:?}` from
  `flow-workspace/SKILL.md` fails `tests/flow-skills.test.mjs`, and
  stripping every `${review_dir:?}` from `forge-operations.md` fails
  `tests/flow-reviewing-prs.test.mjs`. Before the change both mutants were
  green.

## Task 2 record

Delivered in `7115dec`, approved on first review with no Critical or
Important findings. The reviewer swept the whole repository for anything the
original `worktree` grep missed — `shared/skills/` beyond `flow-*`, `pi/`,
`claude/`, `scripts/`, the root docs — and for ownership language that avoids
the word. Nothing in scope was missed. `claude/` holds only symlinks into
`shared/`; `pi/`'s mentions are descriptive or retired; the `mkdir` sanctioned
in `flow-mailbox` is for a channel directory, not a worktree.

Two deliberate improvements on the plan's text, both kept:

- The plan's test snippet for the build prompt used an ASCII hyphen where the
  file has an em dash, so it would have failed against the file. The
  implementer used the em dash. A mutant that swaps the dash flips the
  assertion, so the em dash is what is pinned.
- The plan prescribed one new build-prompt check; a second was added, pinning
  that the "create it" alternative is gone. Needed: the plan's own check
  passed against the old text on its first conjunct, so the item-1 rewrite
  would otherwise have been unpinned.

Carried into Task 3 rather than fixed here, both since closed:

- `flow-handover/SKILL.md:94` said the labor session "has its own
  directory", which reads as ownership though it means separate from the
  main checkout. Reworded in `b9a966e` to "works in a directory separate
  from this checkout".
- The ownership guard as drafted walked `SKILL.md` and `references/*.md`
  only, so `shared/skills/*/scripts/` was outside the net. `b9a966e` added
  `scripts/` and took coverage from 28 files to 29; `68a6f59` replaced the
  hardcoded list with a recursive walk, closing the remaining
  new-subdirectory and top-level-file half.

Accepted residue:

- The create-it-alternative check matches one exact old string. A re-worded
  alternative ("tell the worker to create the worktree itself") would not trip
  it. It nets the specific regression, not the concept.

## Task 3 record

Delivered in `b9a966e`, then one fix round, `bde47fc`, after the review
came back NOT APPROVED with two Important findings. Both were destructive,
and both were the cost of removing the creation: the old recipe was safe
only because it reset a directory it had just made itself.

Verified by the orchestrator directly, not from the implementer's report:

- Red was real and correctly scoped — the ownership guard failed on
  `forge-operations.md` alone, proving Tasks 1 and 2 had already cleared
  every other flow file.
- The guard now reports `ok` for 28 flow files, including both shipped
  scripts (`flow-mailbox/scripts/mailbox`,
  `flow-reviewing-prs/scripts/collect-forgejo-context.sh`), which the
  drafted walk would have missed.
- `grep -rn "git worktree add\|git worktree remove" shared/skills/` returns
  only the sanctioned `blog-post/SKILL.md:72` example.
- `flow-reviewing-prs/SKILL.md` still 119 lines; both equality proofs and the
  dirty hard-stop are in the recipe; cleanup deletes only the ref and the
  packet directory.
- `sh tests/run.sh` exit 0.

One correction the implementer made to the dispatch, and it was right: the
"remove the worktree and ref" phrase lives in section "5. Publish safely",
not under "Re-review after fixes" as the dispatch claimed. It edited where
the phrase actually is.

Both of those have since happened; the rounds are recorded below.

## Task 3 review round

The review refused `b9a966e` and proved why by running it.

- The shipped text never told a session to verify the directory — my
  dispatch prompt had dropped the plan's `verified as flow-workspace
  verifies one` clause, leaving it only as a descriptive comment. Handed a
  repository's own main checkout, both equality proofs passed while the
  checkout was detached and a committed file destroyed, violating the
  skill's own hard gate on the line above.
- `$review_dir` carried no `${review_dir:?}` guard — the same `git -C ""`
  hole Task 1 closed for `wt`, and with the recipe run line-by-line across
  tool calls an unset variable is the normal failure mode.

`bde47fc` adds the executable probe (differing `--git-dir` and
`--git-common-dir` means a worktree, equal means a main checkout, and the
common dir must match this repository), guards every git use of
`$review_dir`, and says "verify" in both the hard gate and step 1.2 at
net-zero lines. Verified against real fixtures: a linked worktree passes, a
main checkout refuses with its tree intact, another repository's worktree
refuses, and an unset variable aborts at the first command.

Two corrections to the instructions I issued, both found by the people doing
the work rather than by me:

- The probe shape I specified was wrong. `${review_dir:?}` inside `$( )`
  exits only the subshell, so the block would have run on with empty answers
  and then fired the *main-checkout* refusal for what was really an unset
  variable. The guard has to be its own command: `: "${review_dir:?...}"`.
  Confirmed independently.
- I claimed one line of headroom in `flow-reviewing-prs/SKILL.md`. There was
  none: `tests/flow-reviewing-prs.test.mjs` counted without stripping the
  trailing newline, so a 119-line file already measured 120 there while
  `tests/flow-skills.test.mjs` measured 119. The two caps now count the same
  way.

Also closed: the ownership guard followed `lstatSync` and therefore skipped
symlinked references; it now follows symlinks, and coverage went from 28 files
to 29.

## Whole-branch review round

Two reviewers ran blind over `fc5f3a3..HEAD` on the same prompt, neither
seeing the other. Both returned NOT APPROVED, and they found different
things — the case for paying for two. `68a6f59` is the single merged fix
answering all ten findings.

Three guard holes, every one the same shape: the branch removed the
creation, and the creation had been doing the checking by accident.

- `flow-workspace`'s three branch-alignment commands used bare `$wt` while
  its read probes were guarded. With `wt` unset, `git -C "$wt" switch -c`
  moved the **main checkout** onto the story branch — verified directly.
- `forge-operations.md` did not chain `switch --detach` and `reset --hard`.
  Run line-by-line, a failed switch left the worktree on its branch and the
  reset moved that branch, while both equality proofs still passed. Chained
  with `&&`, which also makes the switch line a syntax error on its own, so
  the pair cannot be split again.
- `flow-workspace`'s teardown compared the plain `--git-dir` and
  `--git-common-dir` forms. From a subdirectory of a main checkout those
  differ (`/abs/.git` against `../.git`), so branch mode read as worktree
  mode and `git branch -d` never ran. The two reviewers disagreed here —
  one checked from the repository root and called it fine — and running it
  from a subdirectory settled it.

Three holes in the review probe: a nonexistent path refused with the wrong
reason and a relative one passed though `references/review-lenses.md` needs
an absolute one; the probe's own intermediates were unguarded, so a
line-by-line run refused a valid worktree as a main checkout; and the recipe
could not refuse the worktree the session itself sits in, though the hard
gate one line above says to keep the active checkout untouched.

The rest: no test pinned any `:?` guard, so the refused regression would
have shipped silently; the ownership walk was hardcoded to `references` and
`scripts`; two wording drifts in `flow-reviewing-prs/SKILL.md`; and the spec
still documented the review recipe that had been refused as destructive,
which an editor re-deriving from the design record would have restored.

Two changes made beyond the findings, both kept: whole-line `${wt:?}`
phrases replaced the `"show-ref --verify --quiet"` and `"switch -c"`
fragments, so the destructive fix cannot be reverted silently; and six
scoped `biome-ignore-start/end` ranges cover the shell `${…}` in the new
phrase strings, with `biome check` verified back at its `a4b0858` baseline
of 15 errors, 1 warning, 3 infos.

The ownership guard's hardcoded `["references", "scripts"]` walk became a
recursive one. Coverage is unchanged at 29 files, so this is future-proofing
rather than a coverage gain — proved with a fixture carrying
`flow-tdd/NOTES.md`, `flow-tdd/helpers/h.sh` and `flow-tdd/deep/nested/x.md`,
all three of which escaped the old walk and are caught now.

## Residual round

The re-review of `68a6f59` closed eight of ten findings outright and left
two Important plus four cheap Minors, which the user chose to fix rather
than carry. `4176f58`:

- Pinned `git -C "${wt:?}" switch <branch>`. It was the one genuinely
  state-changing line still unpinned, and a mutant unguarding only that line
  kept the whole suite green while moving a main checkout off `main`.
- Scoped the spec's Goals to what shipped. The rewrite had promised that
  verification proves the path "is not the directory the session itself runs
  in" — true of the review skill only. For `flow-workspace`, working in that
  directory is the entire point, so the spec contradicted itself.
- Pinned `rev-parse --path-format=absolute --git-dir` in the review suite,
  corrected a justification comment whose stated reason had stopped being
  true once the path-resolution line landed, stopped calling
  `show-ref --verify --quiet` a state-changing command, and settled a
  `main`-stop sentence that read as contradicting the intake's deliberate
  switch off `main`.

## Accepted residue

- Per-line guard mutants escape both suites: unguarding only
  `switch --detach`, only `reset --hard`, or only individual probe
  intermediates keeps the suites green. The all-at-once mutants fail, and
  the `&&` chain plus the still-pinned first comparison abort before
  anything destructive, so this is a net-completeness gap rather than a live
  risk.
- The ownership guard follows symlinks with no cycle guard. No directory
  symlink exists under `shared/skills/flow-*` today; a future one that
  looped would overflow the stack instead of failing a check.
- The guard bans `git worktree add` and `git worktree remove` but not an
  `rmdir` of a worktree parent, which the spec's ownership line also
  forbids. Nothing under `shared/skills/flow-*` runs `rmdir` today, and a
  blanket ban on the word would be broader than the rule.
