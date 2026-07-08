---
name: pi-debug
description: Auto-invoke when a bug, test failure, or unexpected behavior appears — reproduce, find the root cause before any fix (investigate inline, or a read-only Explore dispatch for a deep trace), fix test-first, then verify. Not a feature build (no spec/plan). Trigger on "debug X", "why is Y failing", crashes, flaky tests. Reads references/systematic-debugging.md for the investigation method.
---

# pi-debug — reproduce, root-cause, fix, verify

> **Load first:** [`references/role-wiring.md`](references/role-wiring.md) — the `Agent`-tool dispatch idiom and the `worker` agent this skill's fix step uses. Investigation is inline (optionally a read-only `Explore` dispatch); only the fix dispatches. The `worker`'s model lives in its agent definition, not on the dispatch.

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

2. **Root-cause (read-only, inline).** Trace the failure yourself — where the bad value/state originates, the call/data path — and reason about *why* (architecture-level judgment, "is this even the right layer to fix"). This is thinking; keep it in your own context and the dialogue with the user. For a large or unfamiliar codebase where tracing would flood your context, dispatch tintinweb's read-only **`Explore`** agent for the trace and consume its findings:

   ```
   Agent({ subagent_type: "Explore",
     description: "Trace <failure>",
     prompt: "Trace <failure>; reproduce steps: <...>. Find where the bad value/state originates and the "
           + "path that produces it. Do not propose a fix — report the root cause with evidence." })
   ```

   Don't reach for it by default — inline tracing is the norm for a familiar area.

3. **Fix (`worker`, test-first).** Once you can state the root cause with evidence, dispatch `worker` (foreground) to fix it. The `worker` agent already carries the TDD discipline ([`references/tdd.md`](references/tdd.md)); your prompt supplies the root cause and the constraint:

   ```
   Agent({ subagent_type: "worker",
     description: "Fix <bug>",
     prompt: "Root cause: <finding, with evidence>. Write a failing test that reproduces it "
           + "(watch it fail first), then the minimal fix. No unrelated changes. Report status when done." })
   ```

4. **Verify.** Before calling it done, the fix must clear [`references/verification.md`](references/verification.md): run the full verification command fresh, read the output, confirm the original repro no longer fails and nothing else broke. If the worker's report already shows this evidence, re-running it yourself is optional; if it doesn't, don't take the claim on faith — run it.

If the fix doesn't hold on the first attempt, don't dispatch another guess — return to step 2 with what the failed attempt taught you. Three failed fixes on the same issue means the problem is architectural, not a fix you haven't found yet; stop and raise that with the user before trying a fourth.

Usually one dispatch (the fix `worker`), occasionally a read-only `Explore` for the trace. No batch/worktree fanout, no pipeline machinery — this is a short loop.

## Never

- Propose or apply a fix before step 2 produces a stated root cause with evidence.
- Skip the failing test in step 3 because the fix "is obviously right."
- Claim the bug is fixed without running the verification command in this loop (references/verification.md).
- Batch multiple fix attempts into one dispatch, or stack a second fix on an unverified first one.
- Dispatch the investigation by default — trace inline; reach for `Explore` only when a familiar-area trace won't fit your context.

## Provenance

Methodology adapted from `github.com/obra/superpowers`; the native pi-subagents wiring lives in `references/role-wiring.md`. Discipline content in `references/systematic-debugging.md`.
