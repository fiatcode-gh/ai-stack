---
name: pi-debug
description: Auto-invoke when a bug, test failure, or unexpected behavior appears — reproduce, find the root cause before any fix (read-only scout/oracle for deep investigation), fix test-first, then verify. Not a feature build (no spec/plan). Trigger on "debug X", "why is Y failing", crashes, flaky tests. Reads references/systematic-debugging.md for the investigation method.
---

# pi-debug — reproduce, root-cause, fix, verify

> **Load first:** [`references/role-wiring.md`](references/role-wiring.md) — the single source for slot→role, model routing (`agentOverrides`), and dispatch-shape gotchas. This skill names the role and dispatch shape for each step and defers the wiring to that file; it does not restate it. Model routing lives in `agentOverrides`, **not** on dispatch snippets — never carry `model:` as the routing mechanism.

## Not a pipeline segment

A bug arrives mid-stream — no spec, no plan. This skill fires on its own, runs a short loop, and returns. It does not write a spec or a plan, and it does not hand off to `pi-plan` or `pi-build`. If root-causing the bug reveals it's actually a feature-shaped change (new capability, not a fix), stop and route to `pi-brainstorm` instead.

## Discipline

The value here is the discipline, not the dispatches: **no fix before root cause.** Full method in [`references/systematic-debugging.md`](references/systematic-debugging.md) — read it before investigating, not after you already have a theory.

The Iron Law:

```
NO FIXES WITHOUT ROOT CAUSE INVESTIGATION FIRST
```

A fix that isn't traced to a root cause is a guess. Guesses that happen to work still ship without understanding, and the next symptom in the same spot costs another round trip. If you catch yourself reaching for a change before you can state "X is the root cause because Y" with evidence, stop and go back to investigation.

## Flow

1. **Reproduce.** Confirm you can trigger it reliably before dispatching anything — an unreproduced bug means gather more data, not guess. Do this directly (run the failing test / repro steps) if the context is already loaded; dispatch `scout` only if you need to find where or how to reproduce it first.

2. **Root-cause (read-only).** Dispatch whichever fits the unknown — sync, `context: "fresh"` (role-wiring gotcha 3):
   - `scout` — trace the failure through the code: where does the bad value/state originate, what's the call/data path.
   - `oracle` — reason about *why*: architecture-level judgment, contradictions, "is this even the right layer to fix."

   ```
   subagent({ agent: "scout", context: "fresh", async: false,
     task: "Trace <failure>: reproduce steps are <...>. Find where the bad value/state "
         + "originates and the path that produces it. Do not propose a fix — report the root cause with evidence." })
   ```

   Don't dispatch both by default — pick the one the unknown calls for. Escalate from `scout` to `oracle` (or dispatch both) only if tracing surfaces a genuine "why does this design do X" question scout can't resolve read-only.

3. **Fix (worker, test-first).** Once you can state the root cause with evidence, dispatch `worker` sync to fix it. The brief must require [`references/tdd.md`](references/tdd.md): write the failing test that reproduces the root cause first, watch it fail, then the minimal fix.

   ```
   subagent({ agent: "worker", context: "fresh", async: false,
     task: "Root cause: <finding, with evidence>. Write a failing test that reproduces it "
         + "(references/tdd.md — watch it fail first), then the minimal fix. No unrelated changes." })
   ```

4. **Verify.** Before calling it done, the fix must clear [`references/verification.md`](references/verification.md): run the full verification command fresh, read the output, confirm the original repro no longer fails and nothing else broke. If the worker's report already shows this evidence, re-running it yourself is optional; if it doesn't, don't take the claim on faith — run it.

If the fix doesn't hold on the first attempt, don't dispatch another guess — return to step 2 with what the failed attempt taught you. Three failed fixes on the same issue means the problem is architectural, not a fix you haven't found yet; stop and raise that with the user before trying a fourth.

Two or three dispatches total (investigation, fix, occasionally a second investigation round). No chains, no batch/worktree fanout, no acceptance overrides — this is a short sync loop, not pipeline machinery.

## Never

- Propose or apply a fix before step 2 produces a stated root cause with evidence.
- Skip the failing test in step 3 because the fix "is obviously right."
- Claim the bug is fixed without running the verification command in this loop (references/verification.md).
- Batch multiple fix attempts into one dispatch, or stack a second fix on an unverified first one.
- Carry `model:` on a dispatch as the routing mechanism — routing lives in `agentOverrides`.

## Provenance

Methodology adapted from `github.com/obra/superpowers`; the native pi-subagents wiring lives in `references/role-wiring.md`. Discipline content in `references/systematic-debugging.md`.
