# Skills audit fixes — design

Fixes for the findings of the 2026-09-02 full skills sweep. The sweep read
every skill under `shared/skills/` plus `shared/agents/GLOBAL.md` and found
conflicts between skills and the doctrine, skill-internal logic problems, and
clutter. This spec locks the resolutions and lists every edit by file.

All line numbers cite the working tree as of 2026-09-03.

## Locked decisions

1. **Forgejo review routing — mechanics versus judgment.** The `forgejo`
   skill owns forge mechanics on git.fiatcode.dev: status, open, checkout,
   merge, notifications, and approve/reject only when the user has already
   decided the verdict. `flow-reviewing-prs` owns forming a verdict on
   someone's pull request; `flow-receiving-pr-reviews` owns triaging feedback
   on the user's own pull request. All three skills cross-reference each
   other; the doctrine names the split.
2. **One calibration ladder, stated once in doctrine.** Trivial mechanical
   edit (about 10 lines, no design decision) → direct edit plus verification.
   Small work (under about 30 lines, no real logic) → test-first, no plan
   document. At or above 30 lines, or any real logic → full flow (spec, plan,
   implementer plus reviewer). The sentence "Never drop planning for 'small'
   tasks" is deleted. The doctrine is the single home for the ladder. One
   exception: flow-using-skills keeps its self-contained trivial gate (about
   10 lines, matching the ladder's first rung) because the plugin must work
   without the private doctrine file.
3. **Plan approval grants write dispatch.** A user-approved plan, or the
   user's direct instruction to execute, authorizes the write dispatches its
   execution defines. Any other write dispatch still needs the user. The
   flow-ldd architect spawn boundary is unchanged.
4. **Weft setup block: compress and share.** The five duplicated WEFT_GRAPH
   blocks compress to journal-update's short form; the persist-it advice moves
   to the shared `conventions.md`, worded shell-neutrally.
5. **LDD spec location: doctrine carve-out.** A flow-ldd epic keeps its story
   specs in the epic's ledger directory. `docs/specs/` stays the rule for
   everything else.
6. **Out of scope.** The plans-contain-code versus TDD tension stays as
   designed. The three skills that trigger proactively at session end
   (journal-update, find-todo, blog-post) keep their triggers; no precedence
   rule is added.

## Changes by file

### Doctrine — `shared/agents/GLOBAL.md`

The file is symlinked as `~/.claude/CLAUDE.md` and `pi`'s `AGENTS.md`, so the
edit lands everywhere at once; no sync step.

- **Line 12 (design records paragraph).** Append one sentence: an epic run
  under flow-ldd keeps its story specs in the epic's ledger directory
  (`docs/<domain>/`); the `docs/specs/` rule covers everything else.
- **Lines 14 and 18 (planning and ceremony).** Replace both paragraphs with
  one calibration ladder paragraph carrying the three rungs from locked
  decision 2. It keeps line 18's surviving content (both reviews — spec, then
  quality — per delegated task) attached to the full-flow rung. The sentence
  "Handoff and session prompts must embed this full execution workflow" stays,
  reworded to say the prompt embeds the ladder, not that planning never
  drops. The sentence "Never drop planning for 'small' tasks" is deleted.
- **Line 104 (Forgejo section).** Append the routing clause: the `forgejo`
  skill covers forge mechanics; forming a review verdict goes to
  `flow-reviewing-prs`, and triaging feedback on the user's own pull request
  goes to `flow-receiving-pr-reviews`.

### Flow skills

- **`flow-using-skills/SKILL.md`**
  - Table (lines 22-36): add a `flow-mailbox` row — "Two sessions must
    converse durably through files, or another skill names the mailbox".
  - Trivial exception (lines 41-46): add one clause naming this as the
    skip-the-whole-flow gate, distinct from any plan-document threshold a
    calling workflow applies above it. The ~10-line definition stays.
  - Dispatch rule (lines 49-51): after "work that writes still needs the
    user", add: a user-approved plan, or the user's direct instruction to
    execute it, is that authorization for the write dispatches its execution
    defines.
- **`flow-brainstorming/SKILL.md`**
  - Step 2 (lines 16-17): reword to — open with an opinionated read in prose
    (your reading of the intent, the forks, a recommendation), then converge
    with structured multiple-choice questions, one per message.
  - Steps 6-9 (lines 23-32): reorder so the user reviews the spec file before
    it is committed. New order: write the spec file, self-check it, ask the
    user to review it, commit on approval, then offer the two ways forward.
- **`flow-executing-plans/SKILL.md`**
  - Direct mode (lines 11-17): replace "(the dual-review step below applies)"
    with wording that names the real rule — the "After the last task" section
    applies unchanged, so a high-risk branch may take two parallel reviewers,
    otherwise one.
  - After the last task (lines 76-84): replace "same prompt over
    MERGE_BASE..HEAD" with the prompt's actual content — review commits
    MERGE_BASE..HEAD against the full plan (every task's requirements plus the
    global constraints), same two checks (spec compliance, code quality), same
    report format, plus the recorded Minor findings for triage.
- **`flow-finishing/SKILL.md`**
  - Steps 3-4 (lines 13-19): swap them — confirm the base branch first, then
    measure the diff against it.
  - Step 5 (line 20): drop "exactly"; state that option 4 appears only when
    the diff exceeds 400 changed lines (the note inside the option list
    already says this; the lead sentence must not contradict it).
- **`flow-handover/SKILL.md`**
  - Phase 1, step 4 (lines 30-31): before the recovery recipe, state the
    naming convention it relies on: the branch is named after the spec topic.
    Add the same convention note where flow-workspace is invoked in step 1, so
    the branch gets that name at creation time.
  - Starter prompt (lines 46-49): re-flow the "No plan yet?" hard-wrap
    artifact into clean lines. No content change.
- **`flow-receiving-pr-reviews/SKILL.md`**
  - Step 5 (lines 85-87): restate the GitHub resolve set in one taxonomy —
    resolve threads whose finding was fixed, accepted as disproved, already
    addressed, or obsolete; never resolve a clarification or deferred thread.
- **`flow-reviewing-prs/SKILL.md`**
  - Step 5 (lines 115-116): guard the journal-update invocation with "when
    the skill is available"; when it is not, skip without failing the review.
- **`flow-auditing-codebases/SKILL.md`**
  - Scope guard (line 21): drop the `docs/superpowers/` example; keep the
    point that docs layouts vary ("leftover docs directories from other
    tools, or nothing").
  - Report step: as built, the exclude-policy rationale landed in
    flow-handover as a contrast note instead — the audit file sits exactly at
    its 120-line test cap, and its existing "the report stays the audit's
    only write" sentence already carries the reason locally.
  - Closing step (lines 118-120): same "when the skill is available" guard on
    journal-update as flow-reviewing-prs.
- **`flow-ldd/references/build-prompt.md`**
  - "Commands, never shell blocks" paragraph (lines 178-183): name both
    sides — allowed: the shipped tool's own command lines, copied verbatim
    with the resolved absolute path; banned: any copy-ready compound shell
    (a `timeout ... sh -c` wrapper, a heredoc, a redirection) that reinvents
    a mechanic the tool owns.

### Weft skills

- **The five WEFT_GRAPH blocks** — `find-todo/SKILL.md` (lines 21-33),
  `memory-update/SKILL.md` (lines 27-40), `memory-gc/SKILL.md` (lines 27-41),
  `recall-memory/SKILL.md` (lines 19-33), `retrofit/SKILL.md` (lines 19-33):
  replace each with journal-update's short form (`journal-update/SKILL.md`
  lines 14-20): the one-line check command, stop-and-ask on MISSING with a
  pointer to `references/conventions.md` for how to persist the variable,
  never fall back to a hardcoded path, always write `${WEFT_GRAPH}` with
  braces. journal-update itself gains only the conventions.md pointer.
- **`journal-update/references/conventions.md`** (shared by symlink): add a
  "Graph path" section — `WEFT_GRAPH` names the graph root (commonly
  `~/Documents/fiat-codex`); to persist it, use the user's login shell's own
  syntax: fish → `set -Ux WEFT_GRAPH ~/Documents/fiat-codex`; POSIX shells →
  `export WEFT_GRAPH="$HOME/Documents/fiat-codex"` in the shell's rc file.
  Check the login shell before handing over the command; never assume bash.
- **`find-todo/SKILL.md`**
  - Search regex (line 69): `(TODO|LATER)` becomes `(TODO|LATER|DOING)`.
  - DOING note (line 46): reword to match — the search includes `DOING`;
    report any hit as a `TODO`.
- **`retrofit/SKILL.md`**
  - Step 5 audit command (line 253): `grep -l` becomes `grep -rl`.
- **`memory-gc/SKILL.md`**
  - Injected-size command (line 100): replace the hardcoded checkout path
    with a path relative to the skill's own directory:
    `sh "<this skill's directory>/../../hooks/load-ai-memory.sh" claude | wc -c`.
    Both layouts place the hook there: `shared/skills/memory-gc` →
    `shared/hooks/`, and the installed weft plugin's `skills/memory-gc` →
    the plugin's `hooks/`.

### Standalone skills

- **`blog-post/SKILL.md`** (frontmatter description, line 3): resolve the
  trigger contradiction — the proactive trigger means offering a draft, and
  the offer is the trigger's whole effect; drafting waits for the user's
  yes, and publishing (commit, push, announce) is always the user's call.
  Delete "work the user hasn't approved as publishable" from the
  do-not-trigger list; keep "one-line fixes" and "weft journal entries".
- **`forgejo/SKILL.md`**: add a scope line to the guard section — this skill
  is the mechanics layer; forming a review verdict on a pull request is
  `flow-reviewing-prs`, and triaging review feedback on the user's own pull
  request is `flow-receiving-pr-reviews`; `tea pr approve` / `reject` run
  here only when the user already decided the verdict. Mirror the same
  boundary in the frontmatter description (drop "check the review on my PR"
  from the trigger phrasings; add the already-decided qualifier to the
  review/approve/reject row). As built, "fetch a review or CI status" also
  became "fetch CI status" in the trigger list — one step beyond the letter
  of this spec, because "fetch a review" is the synonym trigger the flow
  pair now owns.

Neither `flow-reviewing-prs` nor `flow-receiving-pr-reviews` currently names
the `forgejo` skill; each gains one scope-guard line pointing at it for
mechanics-only asks on git.fiatcode.dev.

## Second sweep (as built)

A fresh-eyes re-audit after the fixes above found a second, smaller round,
shipped on `skills-audit-fixes-2`: the author-operations reference realigned
with its SKILL (resolve set; the Forgejo no-resolution claim corrected to
per-comment resolution via `tea pr resolve`; `reviewer_login` derived from
the review records instead of appearing unset); the receiving skill's
re-anchor marks declared terminal beside the four dispositions; memory-gc's
touch-set and never-list now both carry the placement-move exception; the
find-todo, recall-memory, flow-mailbox, flow-handover, flow-using-skills,
flow-auditing-codebases, and ledger-skeleton wording defects fixed; and the
doctrine ladder clarified ("one reviewer may carry both"). Out of scope, by
decision: frontend-design's duplicated font ban (upstream text) and
blog-post's hardcoded site paths (deliberate).

## Preconditions

The working tree already carries uncommitted changes to
`flow-ldd/references/build-prompt.md`, the flow-mailbox files, and three test
files. This work also edits `build-prompt.md`. Commit the in-flight work
first, on its own; the fixes in this spec never share a commit with it.

## Testing and acceptance

- Prose edits; per the skill-building doctrine there is no new eval harness.
  No new tests unless an existing test pins an edited line — none does today
  (verified: the content guards ban harness names and `superpowers:` with a
  colon, none of which these edits introduce).
- After implementation, run the full suite (`tests/run.sh`); everything that
  passed before must pass after.
- Acceptance greps, all expected empty after the edits:
  - `grep -rn "Never drop planning" shared/`
  - `grep -rn "docs/superpowers" shared/`
  - `grep -rn "bashrc" shared/skills/` (the persist advice is shell-neutral
    and lives in conventions.md only)
  - `grep -rn "check the review on my PR" shared/skills/forgejo/`
- Read-through acceptance: an agent holding both GLOBAL.md and any one edited
  skill can follow both texts without contradiction on the five audited
  conflict points (routing, thresholds, write dispatch, question style, spec
  location).
- Commits use Conventional Commits, grouped by area (doctrine, flow, weft,
  standalone); the exact task split is the plan's job.
