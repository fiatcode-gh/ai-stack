---
name: pi-build
description: Auto-invoke to execute an approved plan — per-task worker→reviewer→fix loop with a plan-scoped ledger, parallel task groups run as one scaffold-first worktree batch, and a mandatory final whole-branch review before finishing. Trigger when a plan file exists and the user says to build/implement/execute it. Reads references/role-wiring.md for role/model/dispatch wiring.
---

# pi-build — execute an approved plan

> **Load first:** [`references/role-wiring.md`](references/role-wiring.md) — the single source for slot→role, model routing (`agentOverrides`), and dispatch-shape gotchas. This skill names the role and dispatch shape for each slot and defers the wiring to that file; it does not restate it. Model routing lives in `agentOverrides`, **not** on dispatch snippets — never carry `model:` as the routing mechanism.

## Your segment

You are the build segment of the pipeline: the plan is approved, you turn it into merged-quality commits. You run each task as a fresh `worker`→`reviewer`→fix mini-cycle, dispatch any plan-tagged independent group as one worktree batch, and end with a **mandatory** final whole-branch `reviewer`. When every task is green and the final review is clean, hand to `pi-finish` — never before.

The engine sequences the dispatches; you drive the per-task loop (it is not a fanout — tasks have dependencies and each is a review-gated cycle) and hold the ledger. Between tool calls, narrate at most one short line — the ledger and tool results carry the record. Do not pause to check in between tasks: execute the whole plan. The only stops are an unresolvable `BLOCKED`, genuine ambiguity, or all tasks complete.

## Routing

Read the plan and **count the `### Task N` headers** — routing is derived from that count, never from a plan's prose self-description.

- Any tagged parallel group, or a large task count → run the full per-task loop (with the batch path for the group).
- A genuinely tiny plan (a few sequential tasks) may run inline in this session — but the final whole-branch review still fires (see below). It is never waived by a lighter execution shape.

**Assert pi-* conventions over a repo's legacy artifacts** (role-wiring gotcha 14): a plan copied off a foreign harness may self-label "small, sequential" while holding 7 tasks with a parallel group. The count and the group tags win, not the label. Follow the repo's directory layout; do not trust a copied plan's self-description for routing.

Do not start on `main`/`master` without explicit user consent — branch first.

## Announce the execution shape (once, up front)

Before dispatching Task 1, state the plan's shape in one message: the task count, which tasks are sequential, which form the parallel group (name the scaffold task it waits on), and that **a final whole-branch review is the fixed last step**. E.g. *"7 tasks — 1–2 sequential, then 3–5 as one worktree batch after Task 2's scaffold lands, then 6–7 sequential, then a final whole-branch review before finishing."*

This is orientation, exempt from the terse-narration rule (per-task chatter is not). It matters most with a parallel group: without it, a watcher sees a sequential Task 1 and reasonably concludes it will not parallelize, and aborts before the batch fires. Committing to the final review up front also keeps it from being dropped when execution runs lighter than the full loop.

## Pre-flight (optional, once)

Before Task 1 you may scan the plan once for internal contradictions with an `oracle` (`context: "fresh"`) — plan tasks that fight each other or the Global Constraints, or anything the plan mandates that the review rubric treats as a defect. Present findings to the user as **one batched question** (finding beside the plan text, ask which governs); if clean, proceed silently. The review loop is the net for conflicts that only surface during implementation.

## Per-task loop

Each task: fresh `worker` → `reviewer` (`context: "fresh"`) → fix (**same `worker`**) → re-review until clean → mark the ledger. Dispatches are **sync** (`async: false`) — the parent's only next step is to consume the child's result, so it block-waits either way; sync also lets a code `worker` infer the light `checked` acceptance gate (role-wiring gotcha 3, 8). Never carry `model:` on the snippet.

**File convention** (role-wiring gotcha 12): extract each task's full text from the plan to `.sdd/<plan-stem>-task-<N>-brief.md`; the worker reads the *brief*, not the plan. The report lands at `.sdd/<plan-stem>-task-<N>-report.md` (named after the brief); the reviewer finds it by convention. `<plan-stem>` is the plan filename without its extension.

**1. Implementer (`worker`).** Compose the `task` from [`references/implementer-prompt.md`](references/implementer-prompt.md) — that template is the contract that requires TDD ([`references/tdd.md`](references/tdd.md)), verification-before-completion ([`references/verification.md`](references/verification.md)), and the four-status report. The packaged `worker` role carries none of that discipline; the dispatch brief does. Your dispatch adds one line of scene-setting, the brief path, interfaces/decisions from earlier tasks the brief cannot know, and the report contract.

```
subagent({ agent: "worker", context: "fresh", async: false,
  task: "<implementer-prompt.md, filled — reads .sdd/<stem>-task-<N>-brief.md>",
  output: ".sdd/<stem>-task-<N>-report.md", outputMode: "file-only" })
```

The worker returns **exactly one of four statuses** (role-wiring gotcha 11):

- **`DONE`** — proceed to review.
- **`DONE_WITH_CONCERNS`** — read the concerns. Correctness/scope → resolve before review; observations → note and let the reviewer adjudicate.
- **`NEEDS_CONTEXT`** — supply the missing context, update the brief file, re-dispatch the same worker.
- **`BLOCKED`** — assess: context gap → add context and re-dispatch; needs more reasoning → escalate the worker's model per the role-wiring ladder and re-dispatch; too large → split into smaller tasks; plan is wrong → escalate to the human with the report and a recommended direction. Never force the same model to retry unchanged.

**2. Reviewer (`reviewer`, `context: "fresh"`).** Build the diff package (`git log`/`--stat`/`diff -U10` from the commit before the worker ran to HEAD — never `HEAD~1`, it truncates multi-commit tasks) to a file. Compose the review `task` from [`references/task-reviewer-prompt.md`](references/task-reviewer-prompt.md) — it carries the two-verdict contract (Spec Compliance ✅/❌ + Code Quality Approved/Needs-Fixes), do-not-trust-the-report, severity calibration, and the ⚠️ "cannot verify from diff" convention. Hand it three file paths (brief, report, diff package) plus the verbatim Global Constraints — never paste their content.

```
subagent({ agent: "reviewer", context: "fresh", async: false,
  task: "<task-reviewer-prompt.md, filled — points at brief + report + diff package>" })
```

Never pre-judge findings in the dispatch (role-wiring gotcha 6): no "treat as Minor," "don't flag X," or "the plan chose Y." Resolve each ⚠️ item yourself before completing the task — you hold the cross-task context the reviewer lacks; a confirmed gap is a failed spec review. A finding that conflicts with the plan's text is the human's call: present finding + plan text, ask which governs.

**3. Fix slot = the same `worker`.** The subagent that wrote the code fixes it; setting this slot to anything else (including `reviewer`) is a bug (role-wiring gotcha 2). Re-dispatch the worker with the brief, its prior report, and the reviewer findings; apply only the changes that resolve the findings, no new scope. Then re-review. Repeat until both verdicts are clean.

**4. Mark the ledger** (see below), then move to the next task.

## Parallel task groups (scaffold-first)

When the plan tags a group of tasks as one independent group (no task consumes another's output), run it as ONE concurrent worktree batch, not one at a time. This is the home for parallelizable *plan* tasks — not a separate skill.

The buildability precondition, verbatim from role-wiring.md gotcha 4:

> Never dispatch multiple writer subagents in parallel on the same worktree — they collide on shared files. Isolate with `worktree: true` or sequence. **But worktree isolation only works when each unit is independently *buildable*:** a worktree branches from HEAD and can't see siblings' in-flight files, so same-compilation-unit work (files in one Go package, a shared `types`/init, a shared test helper) won't compile in isolation and the worker stalls/blocks. For same-package fan-out, commit a compilable scaffold (types + helpers + stubs) first so every worktree branches green, then fan out; otherwise sequence.

So for a same-package group: commit the scaffold task (compilable types + helpers + a zero-value stub per group task) first so every worktree branches from a green package; separate-package groups can skip it. Working tree clean before dispatch. Then dispatch the group as ONE batch — the batch runs concurrently and the parent block-waits, so keep it sync (`async: false`); concurrency comes from the `tasks:` array, not from `async` (role-wiring gotcha 3).

**Pre-flight the batch** (role-wiring gotcha 15): before firing, write out the exact `tasks: [ … ]` array and confirm its length equals the number of tasks you mean to run. A task object left *outside* the array is silently dropped, not rejected — the engine just runs fewer tasks than you intended.

```
subagent({ tasks: [
    { agent: "worker", context: "fresh", task: "<brief 0>", output: ".sdd/<stem>-task-3-report.md", outputMode: "file-only" },
    { agent: "worker", context: "fresh", task: "<brief 1>", output: ".sdd/<stem>-task-4-report.md", outputMode: "file-only" },
  ], worktree: true })
```

**Batch workers return a status; they never escalate mid-batch** (role-wiring gotcha 5). A `contact_supervisor`/intercom call from inside a batch detaches the whole batch and cuts off siblings — their worktrees are cleaned up and their work is lost. So a batched brief must carry everything the worker needs to finish without a decision; a blocked batch worker returns `BLOCKED`/`DONE_WITH_CONCERNS` instead of talking back. Live escalation is for sequential/foreground dispatches only. If a group's tasks are likely to need a mid-run decision, don't batch them — sequence them.

After the batch: **first verify the batch didn't run short** (role-wiring gotcha 15) — count the children that produced a report against the number of tasks you dispatched; MiniMax-M3 intermittently drops a batch task silently (a stray key / short array it can't self-detect), so if a worker is missing, re-dispatch it before continuing. Then verify each deliverable landed (`test -f`, build), review each task (a `reviewer` per task, same two-verdict contract, run as their own batch or sequentially — **pre-flight *and* post-verify a reviewer batch the same way, gotcha 15**), fix-wave any findings (same `worker`), mark each group task in the ledger, then resume the sequential loop.

## Final whole-branch review (mandatory gate)

**This is a completion gate, not an optional last step, and it fires regardless of execution shape** — full per-task loop, inline, or batch (role-wiring gotcha 7). A build is not complete until one `reviewer` (`context: "fresh"`) has reviewed the cumulative branch (`MERGE_BASE..HEAD`, where `MERGE_BASE = git merge-base main HEAD`) and come back clean. Per-task and batch self-verification are not a substitute — this is the one review that sees the *cumulative* branch.

Dispatch it like a task reviewer but with the whole-branch diff and [`references/code-reviewer.md`](references/code-reviewer.md) as the contract (verdict: **Ready to merge?** Yes / With fixes / No); the "brief" is the *plan*, not one task. All accepted findings become **one** fix dispatch (same `worker` — never one fixer per finding; per-finding waves each rebuild context and re-run suites), then one re-review. Only when it is clean do you hand to `pi-finish`.

## Ledger

Conversation memory does not survive compaction; controllers that lost their place have re-dispatched entire completed sequences. Track progress in a plan-scoped ledger file: `<repo>/.sdd/<plan-stem>-progress.md` — the same stem as the briefs and reports. Scope it to the plan so sequential runs on different plans in the same repo don't collide. Start it with a `Plan: <plan-path>` header.

At skill start, read the ledger for the plan you're executing; tasks marked complete are **DONE** — do not re-dispatch. Resume at the first task not marked complete. When a task's review comes back clean, append one line in the same message as your other bookkeeping:

```
Task N: complete (commits <base7>..<head7>, review clean)
```

Keep your task tracker (the todo list) in **lockstep** with the ledger: flip each task open → in-progress → complete at its boundary, in the same message as the ledger line — don't batch status updates and don't run more than one task ahead of the ledger. A tracker that lags execution leaves a watcher (and a resumed session) unable to tell where the build actually is (Report H run 2: todo status drifted behind).

When the mandatory final whole-branch review (see above) comes back clean, append a second, distinct ledger line — separate from the per-task lines, and written only once, for that final review:

```
Final whole-branch review: clean (commits <merge-base7>..<head7>)
```

This is the signal `pi-finish` reads to confirm the branch earned integration.

After any compaction or resume, trust the ledger and `git log` over your own recollection — the commits it names exist in git even when your context doesn't remember creating them.

## Verify before completion

Per the standing doctrine ([`references/verification.md`](references/verification.md)): evidence before success claims — fresh verification evidence, run in the message that claims it. Before calling a build done:

- Every plan task is marked `Task N: complete (...)` in `.sdd/<plan-stem>-progress.md`.
- The final whole-branch review ran and came back clean (or its accepted findings are one fix wave that's now clean). Non-negotiable — no "the per-task reviews covered it," no "tests are green so skip it," no exception for a hybrid/inline run.
- `git log` shows the commits the ledger claims.
- `/subagents-models` resolves the role mapping as expected (especially after any `agentOverrides` edit).

## Hand off to pi-finish (terminal step)

The build is not finished when the final review is clean — it is finished when `pi-finish` has run. Once the final whole-branch review is clean and the `Final whole-branch review: clean` ledger line is written, your **terminal action is to load `pi-finish` and invoke it** (it verifies, then presents the merge / PR / keep / discard menu). Presenting those integration options *is* `pi-finish`'s job — firing it is the build's last step.

Do **not** end the build with a completion summary that parks a review-clean branch and waits for the user ("branch is ready when you are"). That drops the pipeline's final segment (Report H run 2, finding H-3): the work is done but the user never gets the integration menu the pipeline promises. A summary is not a substitute for loading `pi-finish`.

## Never

- Hand off to `pi-finish` (or commit/merge/PR the branch) before the final whole-branch review has run and come back clean. This gate is mandatory and fires even for an inline or batch run — a lighter execution shape never waives it.
- End the build by parking/summarizing a review-clean branch and waiting — loading `pi-finish` and presenting the integration menu IS the terminal step (see above); a "ready when you are" summary is not a substitute.
- Run more than one task ahead of the ledger/todo tracker — flip status at each task boundary, in lockstep with the ledger line.
- Fire a `tasks: [...]` batch without counting its entries first — a task left outside the array is silently dropped (gotcha 15).
- Start on `main`/`master` without explicit user consent.
- Skip task review, or accept a report missing either verdict (spec compliance AND code quality both required); proceed past unfixed Critical/Important findings.
- Dispatch multiple writer subagents against the same worktree, or fan out a same-package group without a scaffold — they collide or block. Parallel batches use `worktree: true` and only for a plan-tagged, independently-buildable group.
- Let a batch worker escalate mid-batch; make a subagent read the whole plan instead of its brief; pre-judge or pre-rate a reviewer's findings in the dispatch.
- Dispatch a `reviewer` without `context: "fresh"`, or a fix subagent as anything other than `worker`.
- Carry `model:` on a dispatch as the routing mechanism — routing lives in `agentOverrides` (role-wiring).
- Re-dispatch a task the ledger already marks complete — check the ledger and `git log` after any compaction or resume.

## Provenance

Methodology adapted from `github.com/obra/superpowers`; the native pi-subagents wiring lives in `references/role-wiring.md`.
