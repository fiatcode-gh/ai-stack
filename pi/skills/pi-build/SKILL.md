---
name: pi-build
description: Auto-invoke to execute an approved plan — per-task worker→reviewer→fix loop with a plan-scoped ledger, parallel task groups run as one scaffold-first worktree batch, and a mandatory final whole-branch review before finishing. Trigger when a plan file exists and the user says to build/implement/execute it. Reads references/role-wiring.md for agent/dispatch wiring.
---

# pi-build — execute an approved plan

> **Load first:** [`references/role-wiring.md`](references/role-wiring.md) — the single source for the two subagents (`worker`, `reviewer`), the `Agent`-tool dispatch idiom, parallelism, and the build gotchas. This skill names the agent and dispatch shape for each slot and defers the wiring to that file. Model routing lives in the agent definitions (`.pi/agents/worker.md`, `reviewer.md`) — never pass `model:` on a dispatch except the deliberate per-task escalation below.

## Your segment

You are the build segment of the pipeline: the plan is approved, you turn it into merged-quality commits. You run each task as a fresh `worker`→`reviewer`→fix mini-cycle, dispatch any plan-tagged independent group as one worktree batch, and end with a **mandatory** final whole-branch `reviewer`. When every task is green and the final review is clean, hand to `pi-finish` — never before.

You drive the per-task loop (it is not a fanout — tasks have dependencies and each is a review-gated cycle) and hold the ledger. Between tool calls, narrate at most one short line — the ledger and tool results carry the record. Do not pause to check in between tasks: execute the whole plan. The only stops are an unresolvable `BLOCKED`, genuine ambiguity, or all tasks complete.

The discipline the subagents follow (TDD, verification, the four-status worker report, the two-verdict review rubric) lives in their agent definitions — `worker.md` and `reviewer.md`. Your dispatch supplies only the per-task specifics: the brief path, cross-task context the brief can't know, the report path, and (for the reviewer) the diff package + Global Constraints. Do not re-paste the discipline.

## Routing

Read the plan and **count the `### Task N` headers** — routing is derived from that count, never from a plan's prose self-description.

- Any tagged parallel group, or a large task count → run the full per-task loop (with the batch path for the group).
- A genuinely tiny plan (a few sequential tasks) may run inline in this session — but the final whole-branch review still fires (see below). It is never waived by a lighter execution shape.

**Assert pi-* conventions over a repo's legacy artifacts** (role-wiring gotcha 14): a plan copied off a foreign harness may self-label "small, sequential" while holding 7 tasks with a parallel group, or name foreign sub-skills. The count and the group tags win, not the label. Follow the repo's directory layout; do not trust a copied plan's self-description for routing.

Do not start on `main`/`master` without explicit user consent — branch first.

## Announce the execution shape (once, up front)

Before dispatching Task 1, state the plan's shape in one message: the task count, which tasks are sequential, which form the parallel group (name the scaffold task it waits on), and that **a final whole-branch review is the fixed last step**. E.g. *"7 tasks — 1–2 sequential, then 3–5 as one worktree batch after Task 2's scaffold lands, then 6–7 sequential, then a final whole-branch review before finishing."*

This is orientation, exempt from the terse-narration rule. It matters most with a parallel group: without it, a watcher sees a sequential Task 1 and reasonably concludes it won't parallelize, and aborts before the batch fires. Committing to the final review up front also keeps it from being dropped when execution runs lighter than the full loop.

## Per-task loop

Each task: fresh `worker` → `reviewer` → fix (**same `worker`**) → re-review until clean → mark the ledger. Dispatches are **foreground** (blocking, no `run_in_background`) — your only next step is to consume the child's result, so you block-wait either way.

**File convention** (role-wiring gotcha 12): extract each task's full text from the plan to `.sdd/<plan-stem>-task-<N>-brief.md`; the worker reads the *brief*, not the plan. The worker writes its report to `.sdd/<plan-stem>-task-<N>-report.md` (it does this itself — `worker.md` tells it to); you name that path in the dispatch and read it back. `<plan-stem>` is the plan filename without its extension.

**1. Implementer (`worker`).** Dispatch with the brief path, one line of scene-setting, any interfaces/decisions from earlier tasks the brief can't know, and the report path. The discipline (TDD, self-review, four-status report) is in `worker.md`.

```
Agent({ subagent_type: "worker",
  description: "Task N: <short name>",
  prompt: "Implement Task N. Brief: .sdd/<stem>-task-<N>-brief.md. "
        + "Context: <interfaces/decisions from earlier tasks>. "
        + "Write your report to .sdd/<stem>-task-<N>-report.md, then return your status." })
```

The worker returns **exactly one of four statuses** (defined in `worker.md`):

- **`DONE`** — proceed to review.
- **`DONE_WITH_CONCERNS`** — read the concerns. Correctness/scope → resolve before review; observations → note and let the reviewer adjudicate.
- **`NEEDS_CONTEXT`** — supply the missing context, update the brief file, re-dispatch the same worker.
- **`BLOCKED`** — assess: context gap → add context and re-dispatch; needs more reasoning → **re-dispatch with `Agent({ …, model: "minimax/MiniMax-M3" })`** to escalate this one task off the worker's default M2.7; too large → split into smaller tasks; plan is wrong → escalate to the human with the report and a recommended direction. Never force the same model to retry unchanged.

**2. Reviewer (`reviewer`).** Build the diff package (`git log`/`--stat`/`diff -U10` from the commit before the worker ran to HEAD — never `HEAD~1`, it truncates multi-commit tasks) to `.sdd/review-<base7>..<head7>.diff`. Dispatch the reviewer in **task mode**, handing it three file paths (brief, report, diff package) plus the verbatim Global Constraints — never paste their content. The two-verdict rubric is in `reviewer.md`.

```
Agent({ subagent_type: "reviewer",
  description: "Review Task N",
  prompt: "Task review. Brief: .sdd/<stem>-task-<N>-brief.md. Report: .sdd/<stem>-task-<N>-report.md. "
        + "Diff package: .sdd/review-<base7>..<head7>.diff. Global Constraints: <verbatim>. "
        + "Return the two verdicts." })
```

Never pre-judge findings in the dispatch (role-wiring gotcha 6): no "treat as Minor," "don't flag X," or "the plan chose Y." Resolve each ⚠️ item yourself before completing the task — you hold the cross-task context the reviewer lacks; a confirmed gap is a failed spec review. A finding that conflicts with the plan's text is the human's call: present finding + plan text, ask which governs.

**3. Fix slot = the same `worker`.** The subagent that wrote the code fixes it; setting this slot to anything else (including `reviewer`) is a bug (role-wiring gotcha 2). Re-dispatch the worker with the brief, its prior report, and the reviewer findings; apply only the changes that resolve the findings, no new scope. Then re-review. Repeat until both verdicts are clean.

**4. Mark the ledger** (see below), then move to the next task.

## Parallel task groups (scaffold-first worktree batch)

When the plan tags a group of tasks as one independent group (no task consumes another's output), run it concurrently, not one at a time. This is the home for parallelizable *plan* tasks — not a separate skill.

**Buildability precondition** (role-wiring gotcha 4): a worktree branches from HEAD and can't see siblings' in-flight files, so same-compilation-unit work (files in one package, a shared `types`/init, a shared test helper) won't compile in isolation and the worker stalls. So for a same-package group, commit a compilable **scaffold task** (types + helpers + a zero-value stub per group task) **first** so every worktree branches from a green package; separate-package groups can skip it. Working tree clean before you launch.

**Launch the group** as parallel background workers, each in its own worktree — concurrency comes from `run_in_background: true`, isolation from `isolation: "worktree"`. Per tintinweb's Agent tool, **issue the whole group in a single message with one `Agent` call per task** (foreground calls run one at a time; background calls run concurrently):

```
Agent({ subagent_type: "worker", description: "Task 3: <name>", run_in_background: true, isolation: "worktree",
  prompt: "Implement Task 3. Brief: .sdd/<stem>-task-3-brief.md. Context: <…>. Write your report to .sdd/<stem>-task-3-report.md." })
Agent({ subagent_type: "worker", description: "Task 4: <name>", run_in_background: true, isolation: "worktree",
  prompt: "Implement Task 4. Brief: .sdd/<stem>-task-4-brief.md. Context: <…>. Write your report to .sdd/<stem>-task-4-report.md." })
```

**Join and reintegrate.** For each launched worker, `get_subagent_result({ agent_id, wait: true })` to collect its status and its **worktree branch** (tintinweb auto-commits each worktree's changes to a branch and returns the branch + path). Then merge each returned branch into your working branch (`git merge --no-ff <branch>`); scaffold-first + independent files keeps these conflict-free. Confirm the merged tree builds.

**Batch workers return a status; they never escalate mid-run** (role-wiring gotcha 5) — there is no supervisor to call, and a batched brief must carry everything the worker needs to finish. A blocked batch worker returns `BLOCKED`/`DONE_WITH_CONCERNS`; you handle it after the join. If a group's tasks are likely to need a mid-run decision, don't batch them — sequence them.

**Confirm the group ran complete** (role-wiring gotcha 15, tintinweb form): you issued one `Agent` call per group task — after the join, count the results collected against the number you launched, and confirm each worker's report file landed and its branch merged. If a worker is missing (a spawn you meant to issue but didn't, or one that died), re-dispatch it before continuing. Then review each task (`reviewer`, task mode — launch them the same parallel-background way or sequentially), fix-wave any findings (same `worker`), mark each group task in the ledger, then resume the sequential loop.

## Final whole-branch review (mandatory gate)

**This is a completion gate, not an optional last step, and it fires regardless of execution shape** — full per-task loop, inline, or batch (role-wiring gotcha 7). A build is not complete until one `reviewer` (whole-branch mode) has reviewed the cumulative branch (`MERGE_BASE..HEAD`, where `MERGE_BASE = git merge-base main HEAD`) and come back clean. Per-task and batch self-verification are not a substitute — this is the one review that sees the *cumulative* branch.

Build the whole-branch diff package the same way, dispatch the `reviewer` in **whole-branch mode** (the "brief" is the *plan*, verdict is **Ready to merge? Yes / With fixes / No**). All accepted findings become **one** fix dispatch (same `worker` — never one fixer per finding; per-finding waves each rebuild context and re-run suites), then one re-review. Only when it is clean do you hand to `pi-finish`.

## Ledger

Conversation memory does not survive compaction; controllers that lost their place have re-dispatched entire completed sequences. Track progress in a plan-scoped ledger file: `<repo>/.sdd/<plan-stem>-progress.md`. Scope it to the plan so sequential runs on different plans in the same repo don't collide. Start it with a `Plan: <plan-path>` header.

At skill start, read the ledger for the plan you're executing; tasks marked complete are **DONE** — do not re-dispatch. Resume at the first task not marked complete. When a task's review comes back clean, append one line in the same message as your other bookkeeping:

```
Task N: complete (commits <base7>..<head7>, review clean)
```

Keep your task tracker (the todo list) in **lockstep** with the ledger: flip each task open → in-progress → complete at its boundary, in the same message as the ledger line — don't batch status updates and don't run more than one task ahead of the ledger (Report H run 2: todo status drifted behind).

When the mandatory final whole-branch review comes back clean, append a second, distinct ledger line — separate from the per-task lines, written only once:

```
Final whole-branch review: clean (commits <merge-base7>..<head7>)
```

This is the signal `pi-finish` reads to confirm the branch earned integration. After any compaction or resume, trust the ledger and `git log` over your own recollection — the commits it names exist in git even when your context doesn't remember creating them.

## Verify before completion

Per the standing doctrine ([`references/verification.md`](references/verification.md)): evidence before success claims — fresh verification evidence, run in the message that claims it. Before calling a build done:

- Every plan task is marked `Task N: complete (...)` in `.sdd/<plan-stem>-progress.md`.
- The final whole-branch review ran and came back clean (or its accepted findings are one fix wave that's now clean). Non-negotiable — no "the per-task reviews covered it," no exception for a hybrid/inline run.
- `git log` shows the commits the ledger claims.

## Hand off to pi-finish (terminal step)

The build is not finished when the final review is clean — it is finished when `pi-finish` has run. Once the final whole-branch review is clean and the `Final whole-branch review: clean` ledger line is written, your **terminal action is to load `pi-finish` and invoke it** (it verifies, then presents the merge / PR / keep / discard menu). Firing it is the build's last step.

Do **not** end the build with a completion summary that parks a review-clean branch and waits for the user ("branch is ready when you are"). That drops the pipeline's final segment (Report H run 2, finding H-3): the work is done but the user never gets the integration menu. A summary is not a substitute for loading `pi-finish`.

## Never

- Hand off to `pi-finish` (or commit/merge/PR the branch) before the final whole-branch review has run and come back clean. This gate is mandatory and fires even for an inline or batch run — a lighter execution shape never waives it.
- End the build by parking/summarizing a review-clean branch and waiting — loading `pi-finish` and presenting the integration menu IS the terminal step; a "ready when you are" summary is not a substitute.
- Run more than one task ahead of the ledger/todo tracker — flip status at each task boundary, in lockstep with the ledger line.
- Launch parallel workers **without** `isolation: "worktree"` — background writers on one working tree collide on shared files. Isolate, or sequence.
- Fan out a same-package group without a preceding scaffold task — the worktrees can't see each other's in-flight files and stall.
- Start on `main`/`master` without explicit user consent.
- Skip task review, or accept a report missing either verdict (spec compliance AND code quality both required); proceed past unfixed Critical/Important findings.
- Make a subagent read the whole plan instead of its brief; pre-judge or pre-rate a reviewer's findings in the dispatch; dispatch a fix as anything other than the same `worker`.
- Re-dispatch a task the ledger already marks complete — check the ledger and `git log` after any compaction or resume.

## Provenance

Methodology adapted from `github.com/obra/superpowers`; the native tintinweb `@tintinweb/pi-subagents` wiring lives in `references/role-wiring.md`.
