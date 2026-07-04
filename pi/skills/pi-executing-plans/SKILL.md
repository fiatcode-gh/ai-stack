---
name: pi-executing-plans
description: "AUTO-INVOKE when the user has a plan file ready and wants it executed inline — when handing off from `pi-plans` (a small plan just got written), when the user asks to `execute this plan`, `just do the plan`, `run the plan`, `build this`. Best for simple plans (3–6 bite-sized tasks) where per-task subagent ceremony is overkill. Controller follows the plan step by step in this session — no per-task `worker` subagent, no `.sdd/<plan-stem>-progress.md` ledger, no per-task reviewer. TDD each task: failing test first, watch it fail, minimal code, watch it pass, commit with conventional message. Skip when the plan has 7+ tasks (use `pi-sdd` for per-task subagent dispatch), when the plan's tasks are parallelizable (use `pi-sdd` — pi-parallel is for independent non-plan jobs), or when per-task review is needed (use `pi-sdd`)."
---

# pi-executing-plans

> **Harness:** pi-only. The pi-subagents-native reimplementation of upstream `executing-plans`. Distinct from `pi-sdd`: pi-executing-plans has zero role-wiring needs (the controller IS the implementer), so the port is mostly discipline + handoff shape rather than role mapping.

## What this is

Execute a written plan inline as a single agent. The controller reads the plan, follows the steps, runs verifications, marks tasks complete, and asks the user at review checkpoints. No per-task subagent dispatches, no ledger file, no fix wave, no final whole-branch review.

Best for plans that are short enough that the ceremony of subagent-per-task + per-task reviewer + fix wave + final review would dominate the actual work. For complex plans, `pi-sdd` is the right pick instead.

## vs `pi-sdd`: when each fits

| | `pi-executing-plans` | `pi-sdd` |
|---|---|---|
| Plan complexity | Simple (3–6 tasks) | Complex (7+ tasks) |
| Execution model | Single agent inline | One fresh implementer subagent per task |
| Per-task review | User reviews at checkpoints | `reviewer` subagent reviews each task |
| Progress tracking | Todos (pi's built-in) | `.sdd/<plan-stem>-progress.md` ledger |
| Fix wave | None — controller fixes inline | Worker dispatched for accepted findings |
| Final review | None — user reviews at end | Final whole-branch `reviewer` dispatch |
| Best for | Bug fixes, single-feature plans, refactors | Multi-feature builds, parallelizable sub-tasks |

Both follow TDD discipline. Both track via the project's standing doctrine (`pi-tdd`, `pi-systematic-debugging`, `pi-verification-before-completion`). Both hand off to `pi-finishing-branch` on completion.

## When to use `pi-executing-plans`

Trigger when:

- **Plan has 3–6 tasks.** Below this size, prose conversation is sufficient. Above, `pi-sdd` is the right pick.
- **Tasks are sequential with no parallelization.** Inline execution means each task blocks the next.
- **User says so explicitly.** "Just execute this inline," "no subagents needed," "do the plan as one agent."
- **No role-differentiated reviews needed.** Tasks are small enough that "reviewer per task" is overkill — user review at task boundaries is sufficient.
- **Plan is from `pi-plans` or hand-written.** pi-executing-plans doesn't care who produced the plan; it just executes whatever is at the path.

## When NOT to use `pi-executing-plans`

Defer to `pi-sdd` when:

- Plan has 7+ tasks or parallelizable sub-tasks
- Plan explicitly requires per-task subagent dispatch (the plan body says "dispatch worker for Task N")
- User wants per-task review independent of their own attention
- Plan requires fix-wave discipline for accepted findings

Defer to prose conversation when:

- Plan has 1–2 tasks — just do it
- User wants to talk through the plan before executing

## The execution shape

### Step 1: Load and review the plan

1. Read the plan file (typically `<repo>/docs/plans/YYYY-MM-DD-<feature>.md`).
2. **Size check — count the `### Task N` headers before anything else.** If the plan has **7+ tasks or any tagged parallel group**, this is a `pi-sdd` plan: stop and hand back to `pi-sdd`, regardless of what the plan's prose calls itself. A plan copied off a legacy template may self-describe as "small" or "sequential" while holding 7 tasks — the count and the parallel-group tags win, not the label. Only proceed inline for a genuine 3–6-task, un-grouped plan.
3. Review critically — identify any questions or concerns about the plan.
4. If concerns: raise them with the user before starting. Don't guess through plan gaps.
5. If no concerns: create todos for the plan items and proceed.

The "review critically" step is non-negotiable. A plan with gaps, contradictions, or missing dependencies will produce broken work if executed without surfacing issues. Reading the plan and nodding along is the most common failure mode.

### Step 2: Execute tasks

For each task:

1. **Mark as in_progress.** Use pi's built-in todo tool.
2. **Follow each step exactly.** The plan has bite-sized steps; do them in order. Don't skip steps to "save time."
3. **Run verifications as specified.** TDD: write the failing test first, watch it fail, write the code, watch it pass. Verification-before-completion: run the verification command, confirm the output, cite it before claiming the task is done.
4. **Mark as completed** only when the task's own verifications pass.

If the plan has a `## Stop conditions` or `## When to stop and ask` section, respect it. Plans that anticipate blockers are giving you permission to stop.

### Step 3: Complete development — hand off

After all tasks complete and verified:

1. **Run final verification** (test suite, linter, build).
2. **Announce:** "Handing off to `pi-finishing-branch` for completion decisions."
3. **Invoke `pi-finishing-branch`** — that skill walks through merge / PR / cleanup / abandon options.

Do NOT do the finishing decisions inline. `pi-finishing-branch` exists to keep that decision structured and consistent across executions. Skipping it loses the discipline.

## `pi-tdd` + `pi-verification-before-completion` integration

The doctrine skills (`pi-tdd`, `pi-systematic-debugging`, `pi-verification-before-completion`) apply here unchanged:

- **TDD:** every task that involves code writes a failing test first. No "I'll add tests later."
- **Systematic debugging:** if a test fails or verification doesn't pass, root-cause before fixing. Don't paper over symptoms.
- **Verification-before-completion:** before marking a task complete, run the verification command and confirm the output. Evidence before assertions.

These are local pi-* doctrine skills; discipline content matches the upstream versions (faithful lifts).

## Never

- **Start executing a plan on `main`/`master` without explicit user consent.** Create a feature branch first — `pi-finishing-branch` handles integration at the end.

## When to stop and ask

Stop executing immediately when:

- **Hit a blocker.** Missing dependency, test fails, instruction unclear, external service unreachable.
- **Plan has critical gaps preventing starting.** A task references something that doesn't exist or contradicts an earlier task.
- **Don't understand an instruction.** Ask before guessing.
- **Verification fails repeatedly.** After the second attempt, stop and surface the failure pattern.

Ask for clarification rather than guessing. The cost of asking is one round-trip; the cost of guessing wrong is redoing the task + an extra round-trip.

## When to revisit earlier steps

Return to Step 1 (Load and Review) when:

- User updates the plan based on your feedback
- Fundamental approach needs rethinking (a task surfaced a contradiction in the plan's premises)
- Plan says "this depends on X" and X turns out not to be true

Don't force through blockers — stop, surface, ask.

## Common pitfalls

- **Skipping the plan review.** Most common failure. Read the plan, find the gaps, surface them. Reading and nodding is the same as not reading.
- **"Following steps exactly" turned into "skipping verifications."** If the plan says "run X to verify," run X. Verifications are how you know the step worked.
- **Skipping the finishing-branch hand-off.** The completion decisions (merge / PR / cleanup) are NOT yours to make inline. Hand off to `pi-finishing-branch`.
- **Reaching for subagents mid-execution.** This skill is inline by design. If you find yourself wanting to dispatch a worker for a single task, the plan probably should have been a `pi-sdd` plan instead.
- **Not using the todo tool.** Pi's built-in todo tool is the progress tracker here (not `.sdd/<plan-stem>-progress.md`). Use it. Otherwise the user can't see where you are.
- **Treating pi-executing-plans as fallback.** It's not a fallback for "I can't run subagents." It's the right pick for simple plans. If you wanted pi-sdd, use pi-sdd.

## Diagnostic commands

If execution stalls or produces wrong work:

- **Re-read the plan.** Mid-execution confusion usually traces to a plan gap that wasn't surfaced in Step 1.
- **Check the todo list.** If tasks are marked complete but verifications failed, you skipped verification-before-completion. Reset and re-verify.
- **Re-run verifications from scratch.** Don't trust cached "the test passed earlier" claims. Run it now.
- **Check `git log`.** If commits don't match the plan's expected commit sequence, work has drifted.

## Integration

- **Input:** plan file (typically from `pi-plans` at `<repo>/docs/plans/YYYY-MM-DD-<feature>.md`)
- **Output:** committed work, todos marked complete, hand-off to `pi-finishing-branch`
- **Hand-off (downstream):** `pi-finishing-branch` for completion decisions (merge / PR / cleanup / abandon)
- **Adjacent:** `pi-plans` (input source), `pi-sdd` (alternative for complex plans), `pi-finishing-branch` (downstream)
- **Doctrine citations:** `pi-tdd`, `pi-systematic-debugging`, `pi-verification-before-completion`

## Provenance

Methodology adapted from `github.com/obra/superpowers`; this skill is ai-stack's pi-subagents-native reimplementation.