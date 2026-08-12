# Hand the labor work to a second session: `flow-handover`

**Date:** 2026-08-12
**Status:** approved (design)
**Repo:** `ai-stack` (`git.fiatcode.dev/fiatcode/ai-stack` → Forgejo)
**Branch:** `feat/flow-handover`

## Why

The `flow-*` set has one execution path: the session that wrote the spec also
orchestrates the implementation through `flow-executing-plans`. That session is
therefore the worst possible reviewer of the result. By the time it reviews, it
is anchored on its own design choices, and its context is full of the
implementation it just supervised. Subagents do not solve this — their reports
land back in the orchestrator's context.

Handing the labor to a separate session fixes three things at once. The
reviewing session never sees the implementation reasoning, so it cannot be
anchored on it. The labor gets a whole fresh context window and can run on a
cheaper model tier for hours. And the practice already happens by hand, badly:
an existing memory rule exists only because hand-written handover prompts kept
dropping the planning step. Codifying the handover removes that failure mode.

The cost is feedback latency. The subagent path reviews after every task, so a
wrong turn at task 2 is caught at task 2. A handover reviews once at the end, so
a wrong turn at task 2 surfaces after task 8. The design accepts this and
narrows it with a stop rule rather than rebuilding per-task review across
sessions.

## Decisions (settled)

- **One skill, `flow-handover`, with two phases in one file.** The same session
  performs both halves: it emits the prompt, then verifies later. A separate
  verify skill would need its own trigger description and could be loaded by a
  session that never handed anything over. Verifying from a fresh third session
  is explicitly out of scope — it is the only case one skill cannot serve, and
  it is not wanted.

- **Same checkout, no worktree.** Both sessions work in the same repository
  directory. The first session sits idle while the labor session works, so there
  is nothing to isolate. A worktree stays possible as a later change and is not
  part of this design.

- **The first session picks the branch name and records the base commit; the
  labor session creates the branch.** The verifier then already knows the exact
  branch and the exact diff range, without asking or guessing, while the labor
  session still does the mechanical `git checkout -b`. Because
  `flow-executing-plans` opens with its own "create a branch" step, the starter
  prompt states that this is the only branch and that a later skill asking for
  one means this one. Without that, a literal-minded labor session commits to a
  second branch and the verifier's diff range comes back empty while the test
  suite runs green — two pieces of evidence that contradict each other, with no
  error anywhere.

- **Two handover points: after the spec, and after the plan.** Handing over
  after the spec means the labor session writes the plan itself, then
  implements. Handing over after the plan means it only implements.

- **The starter prompt is chat text, never a file.** The user copies it into a
  fresh session. It is regenerable from the spec and plan if lost, so persisting
  it would only create a stale artifact.

- **Evidence before report, as a stated rule.** The verifier runs the full test
  suite, runs `git diff <base>..<branch>`, and checks the diff against the spec
  and plan task by task — and only then reads the report, only to find claims
  the evidence does not support. A long, confident report read first frames
  everything after it. This is the same hearsay failure already recorded for
  subagent reports, but larger, because a report reads like a finished document.

- **The report is scoped to what git cannot tell you.** Deviations from spec or
  plan and why; anything blocked or left undone; decisions the plan did not
  cover; known weak spots. Roughly half a page. Test output, commit hashes, and
  file lists are deliberately excluded: they are recoverable from the
  repository, and including them builds a document that merely looks like proof.

- **`.git/info/exclude`, not `.gitignore`.** The report is temporary and local.
  A committed ignore line would outlive the file it protects. The first session
  appends `docs/flow/reports/` to `.git/info/exclude` if missing — idempotent,
  local, uncommitted.

- **The report is deleted by the verifier, only after verification passes.** A
  failed verification keeps the report on disk. The `.git/info/exclude` line
  stays after cleanup: one local line, and it prevents future accidents.

- **A stated default, so the choice is not noise.** Small and medium plans stay
  in the current session with subagents. Hand over when the plan is large, when
  the labor should run on a cheaper model, or when this session must stay clean
  for review. The user can always override.

- **Deviation means stop, not improvise.** The starter prompt forbids silent
  deviation: if the plan is wrong or the labor session is blocked, it stops and
  asks the user. This converts most of the accepted feedback-latency risk into a
  stop.

- **Maximum two fix rounds after a failed verification**, each emitted as a fix
  prompt in chat with findings quoted verbatim and located by `file:line`. Then
  stop and ask the user whether to fix in this session or cut scope.
  `flow-executing-plans` allows three subagent rounds; session rounds are
  human-mediated and more expensive, so two.

## Design

### The choice point

`flow-brainstorming` step 9 and the final rule of `flow-writing-plans` both stop
and offer two ways forward instead of proceeding directly into
`flow-executing-plans`:

1. Execute here, with subagents (default).
2. Hand over to a labor session — read `flow-handover`.

Each caller carries one line of the default rule. The full rule lives in
`flow-handover`.

### Phase 1 — emit the prompt

Before writing anything, the first session:

1. Picks the branch name.
2. Records the base commit: `git rev-parse HEAD`.
3. Appends `docs/flow/reports/` to `.git/info/exclude` if not already present.

Then it prints the starter prompt as chat text. The prompt contains:

- the repository path;
- `git checkout -b <branch>` with the exact chosen name, and the statement that
  this is the only branch;
- the spec path, and the plan path — or the instruction to write the plan first;
- the execution workflow to read, in order: `flow-using-skills`, then
  `flow-writing-plans` if no plan exists, then `flow-executing-plans` and
  `flow-tdd`;
- the scope fence: do not merge, do not push, do not open a pull request, do not
  run `flow-finishing`, do not hand the work on again, do not delete the report.
  Handing on again needs naming explicitly, because the labor session's first
  instruction is to read `flow-using-skills`, whose table now advertises
  `flow-handover` for exactly the situation the labor session is in;
- the deviation rule: if the plan is wrong or you are blocked, stop and ask the
  user; do not improvise;
- the report requirement, with the exact report path and the four required
  contents.

Phase 1 ends by stating three facts in the chat: branch name, base commit, report
path. Chat text is what compaction discards, so the skill also carries the
recovery route: the topic name gives the branch and the report path, and
`git merge-base` gives the base commit, which the topic name cannot.

### The report

Path: `docs/flow/reports/YYYY-MM-DD-<topic>-report.md`, where `<topic>` is the
same topic name used by the spec file and, when it exists, the plan file.
Untracked. Written as the labor session's last act.

### Phase 2 — verify

Triggered when the user says the labor session is done. Evidence rules are the
ones already in `flow-verification`. In this order:

1. Confirm the session is on `<branch>` with a clean tree, then run the full test
   suite now. Steps 2 and 3 compare committed refs only, so without the clean
   tree check, work the labor session left uncommitted is invisible to the
   compliance check while fully present in the test run.
2. Run `git diff <base>..<branch>`.
3. Check the diff against the spec and the plan, task by task.
4. Only now read the report, and only to find claims the evidence does not
   support. No report at all means the labor session stopped early — ask the
   user rather than treating the absence as a pass.

Clean result: delete the report file, then read `flow-finishing` and follow it.

Unclean result: emit a fix prompt as chat text — the starter prompt's shape minus
the branch creation and the plan step, since neither applies on a second round —
with findings verbatim and located by `file:line`. Maximum two rounds, then stop
and ask the user.

Both phases need a routing surface. The skill's frontmatter description and its
row in the `flow-using-skills` table name both triggers: the labor work should
run elsewhere, and that session has reported back. Naming only the first would
leave a compacted session hearing "it is done" to route itself to
`flow-verification` or `flow-finishing`, skipping the evidence order, the report
handling, and the two-round cap.

## Files touched

- `shared/skills/flow-handover/SKILL.md` — new.
- `shared/skills/flow-using-skills/SKILL.md` — eighth table row. The table has
  one row per skill it can send you to, and it never lists itself, so nine
  skills means eight rows.
- `shared/skills/flow-brainstorming/SKILL.md` — two-option stop at step 9.
- `shared/skills/flow-writing-plans/SKILL.md` — two-option stop in the rules.
- `tests/flow-skills.test.mjs` — a `flow-handover` entry in `EXPECTED`, plus new
  required phrases for the three edited skills.
- `pi/README.md` — "eight slim skills" becomes nine.

Nothing else enumerates the set: skills are discovered from the tree, and
`pi/extensions/flow-skills.ts` injects only the `flow-using-skills` bootstrap.

## Constraints

- The test suite caps each skill at 80 lines. `flow-handover` must hold two
  phases plus a prompt template within that cap. If it does not fit, the
  template compresses into a labelled list of required elements; the cap is not
  raised.
- The suite forbids the strings `TodoWrite`, `Claude Code`, `Skill tool`, and
  `superpowers:` in any flow skill. The new skill stays harness-agnostic:
  "session", "your harness", not a product name.
- Frontmatter `name` must match the directory, and `description` must start with
  `Use when`.

## Out of scope

- Verifying from a fresh third session.
- Git worktree isolation for the labor session.
- Mid-way checkpoints across sessions — that rebuilds per-task subagent review
  badly.
- Any automated signal that the labor session finished. The user tells the first
  session.
