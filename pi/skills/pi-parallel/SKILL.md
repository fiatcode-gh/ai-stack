---
name: pi-parallel
description: "AUTO-INVOKE when the user wants concurrent fan-out across independent jobs — when investigating N independent components, implementing N independent files/modules, running N independent checks in parallel, or when the user says `do these in parallel`, `fan out`, `investigate concurrently`, `run these at the same time`. Each task runs in a fresh subagent with `context: 'fresh'`. Tool scope is per-file: pin each task to its own path (`go test ./pkg/X/...`, not `go test ./...`; `ruff format path/to/file.py`, not `ruff format .`). Worker DONE must verify deliverable file exists (`test -f`) before claiming done. Skip for SDD per-task dispatch (sequential — use `pi-sdd`), single dispatches (no value in parallel), or jobs with shared state that would conflict."
---

# pi-parallel — Parallel Dispatch in pi

> **Harness:** pi-only. This skill is thin because `pi-subagents` v0.31.0+ ships parallel fan-out as a first-class runtime feature (`tasks: [...]`, static and dynamic). The skill's job is to encode the *when and what to isolate*, not the orchestration mechanics.
>
> **Load first:** [`references/sdd-role-mapping.md`](references/sdd-role-mapping.md) — the slot→role mapping for *which role* each parallel task should dispatch. This skill encodes *how* to parallel-dispatch them.

## What this is

Fan-out pattern for independent jobs. The runtime runs each task concurrently up to a configured concurrency limit; you write one tool call, the runtime handles invocation. Worktree isolation is available when parallel tasks write to the same checkout.

**Core principle:** dispatch one subagent per independent problem domain. Let the runtime run them concurrently.

## When to use

```
digraph when_to_use {
    "Multiple independent jobs?" [shape=diamond];
    "Are they actually independent?" [shape=diamond];
    "Would they share state if dispatched together?" [shape=diamond];
    "pi-parallel" [shape=box];
    "Sequential via pi-sdd or single dispatch" [shape=box];
    "Worktree-isolated pi-parallel" [shape=box];

    "Multiple independent jobs?" -> "Are they actually independent?" [label="yes"];
    "Multiple independent jobs?" -> "Sequential via pi-sdd or single dispatch" [label="no - one job"];
    "Are they actually independent?" -> "Would they share state if dispatched together?" [label="yes"];
    "Are they actually independent?" -> "Sequential via pi-sdd or single dispatch" [label="no - related jobs"];
    "Would they share state if dispatched together?" -> "Worktree-isolated pi-parallel" [label="yes - isolate"];
    "Would they share state if dispatched together?" -> "pi-parallel" [label="no - read-only or different files"];
}
```

**Use when:**
- 3+ test failures with different root causes across different files / subsystems.
- Multiple subsystems broken independently.
- Each problem is understandable without context from the others.
- No shared state between investigations (or state is read-only).
- Fan-out across a known list of structured targets (dynamic fanout via `expand`).

**Don't use when:**
- The failures are related — fixing one might fix others. Investigate sequentially or in one focused dispatch.
- Full system state is needed to understand any single job.
- Agents would interfere — concurrent edits to the same files, same DB rows, same external resource without proper isolation.
- It's just two jobs — sequential or one focused dispatch is usually faster than the parallel overhead.

## The dispatch shape

```ts
subagent({
  tasks: [
    { agent: "scout",     task: "<scoped investigation 1>", context: "fresh", async: true, model: "minimax/MiniMax-M2.7" },
    { agent: "scout",     task: "<scoped investigation 2>", context: "fresh", async: true, model: "minimax/MiniMax-M2.7" },
    { agent: "reviewer",  task: "<scoped review 1>",        context: "fresh", async: true, model: "minimax/MiniMax-M3" },
    { agent: "reviewer",  task: "<scoped review 2>",        context: "fresh", async: true, model: "minimax/MiniMax-M3" },
  ],
  concurrency: 4,    // optional, defaults to 4. Lower if rate-limited, higher for I/O-bound.
})
```

The `tasks:` parameter is an array of per-task dispatches. Each task item accepts the same fields as a single-mode dispatch (`agent`, `task`, `model`, `output`, `outputMode`, `context`, etc.). Top-level fields apply to all unless a task overrides them.

This collapses what upstream `dispatching-parallel-agents` describes as "issue all three subagent dispatches in the same response" into one tool call. The runtime applies `concurrency`, executes tasks in parallel up to the limit, and returns aggregated results.

## Per-task dispatch shape (must follow)

Each task in the array follows the dispatch rules in [`references/sdd-role-mapping.md`](references/sdd-role-mapping.md) — explicit `model:`, `context: "fresh"` for reviewers, file handoff via `output`/`outputMode` for large outputs, etc. The gotchas there apply here in full.

Three things specifically:

1. **Always pass `model:` per task.** Omitting inherits the parent session model — silently most expensive. The role-mapping table is the floor.
2. **Pass `context: "fresh"` on every task that needs parent isolation.** Default inheritance often pollutes parallel investigations with state from neighboring tasks.
3. **Pass `output: "<file>"` for large artifacts.** A reviewer finding 30 critical issues returns large output; file handoff keeps the parallel-results aggregation readable.

## Worktree isolation (parallel writers)

Multiple writer subagents against the same worktree collide on shared files. Either sequence them, or isolate them with `worktree: true`:

```ts
subagent({
  tasks: [
    { agent: "worker", task: "Implement feature A in isolation", context: "fresh", async: true, model: "minimax/MiniMax-M2.7" },
    { agent: "worker", task: "Implement feature B in isolation", context: "fresh", async: true, model: "minimax/MiniMax-M2.7" },
  ],
  worktree: true,    // each task gets its own git worktree branched from HEAD
})
```

Requirements (per pi-subagents' docs):

- Inside a git repo.
- Working tree must be clean (commit or stash).
- `node_modules/` (if present) is symlinked into each worktree.
- Task-level `cwd` overrides must be omitted or match the shared cwd.

After parallel isolation completes, per-agent diff stats are appended to the result and full patch files land in artifacts. The worktrees and temp branches are cleaned up automatically.

**Precondition — each parallel unit must be independently *buildable*, not just logically independent.** A worktree branches from HEAD, so a worker sees only HEAD + its own edits — never the *other* workers' in-flight files. If the units share a compilation unit (files in the **same Go package**, a shared `types`/init module, a shared test helper), a worker can't compile or run its tests until the siblings' files exist → it stalls or blocks. "Three independent metrics" is not enough when they live in one package. **For same-package fan-out:** commit a compilable scaffold *first* — shared types + test helpers + a zero-value stub for each unit — so every worktree branches from a *green* package; then fan out workers that each replace one stub, and merge sequentially. If the pieces are small, just sequence them inline. (Fanning out bare same-package files to isolated worktrees is the Test F failure mode: a worker blocked, unable to build without its siblings, and the parent had to reconcile by hand.)

**When to use worktree isolation:**
- Parallel feature implementations touching different parts of the codebase.
- Parallel investigation in a repo where each investigator might create files.
- Adversarial review where one reviewer wants to stash/branch while reviewing.

**When NOT to use worktree isolation:**
- Read-only tasks (scout, researcher, reviewer) — they don't write, isolation is wasted ceremony.
- A single writer — just sequence it.

## Dynamic fanout (known-shape lists)

When the fan-out target list is known up-front (a list of files, a list of files-with-reasons, etc.), use `expand` from `pi-subagents` for the structured-output-driven dynamic fanout:

```ts
subagent({
  chain: [
    {
      agent: "scout",
      task: `Return review targets as structured_output: { items: [{ path, reason }] }`,
      as: "targets",
      outputSchema: {
        type: "object",
        required: ["items"],
        properties: {
          items: {
            type: "array",
            items: {
              type: "object",
              required: ["path", "reason"],
              properties: {
                path:   { type: "string" },
                reason: { type: "string" },
              },
            },
          },
        },
      },
    },
    {
      expand: {
        from: { output: "targets", path: "/items" },
        item: "target",
        key: "/path",
        maxItems: 12,           // required - hard cap
      },
      parallel: {
        agent: "reviewer",
        label: "Review {target.path}",
        task:  `Review {target.path}. Reason: {target.reason}.`,
        context: "fresh",
        async: true,
        model: "minimax/MiniMax-M3",
      },
      collect: { as: "reviews" },
      concurrency: 4,
    },
  ],
  context: "fresh",
})
```

Dynamic fanout is most useful when the *set of targets* is dynamic (depends on a prior step's findings). For static known lists, just build the `tasks:` array directly — explicit is clearer.

Hard rule on dynamic fanout:

- `expand.maxItems` is required.
- The source must be structured output (prose is never parsed).
- Nested fanout is not supported.

## Per-task prompts (what makes a parallel subagent succeed)

Good parallel subagent prompts are:

1. **Focused** — one clear problem domain. Don't fan out "fix everything" — agents get lost.
2. **Self-contained** — all context the agent needs to understand its slice, including exact paths and the symptom being addressed.
3. **Specific about output** — what the agent should return when it's done. "Fix it" is not enough; "Return: root cause, files changed, test results" is.

```ts
// Good (parallel task):
{
  agent: "scout",
  task: "Investigate why tool-approval-race-conditions.test.ts has 1 failure. Error: 'execution count = 0'. Find: root cause (real bug vs timing test), files involved, proposed fix. Return: summary of root cause + changes you would make. Do NOT modify files.",
  context: "fresh",
  async: true,
  model: "minimax/MiniMax-M2.7",
}

// Bad:
{
  agent: "scout",
  task: "Fix the test failures",
  context: "fresh",
}
```

The "Good" version: scope (one test file), symptom (the actual error), goal (root cause), return shape (summary + proposed fix), constraint (read-only). Five fields the agent needs to do its job without guessing.

## Common mistakes

| Mistake | Fix |
|---|---|
| **Too broad** — "Fix all the failing tests" | Fan out per-test-file or per-subsystem. The agent that gets "fix everything" gets lost. |
| **No context** — "Fix the race condition" | Paste the failure symptom and the file. The agent doesn't know where to look. |
| **No constraint** — agent refactors everything | "Do NOT change production code." or "Fix tests only." |
| **Vague output** — "Fix it" | "Return: root cause summary, files changed, test results." |
| **Forgetting isolation** — multiple writers, same worktree | Set `worktree: true` explicitly — it is NOT the default (`worktree` defaults to `false`). |
| **Sharing state accidentally** — same DB row, same file, same external resource | Either isolate via `worktree: true`, or sequence the conflicting tasks. |
| **Inheriting parent context** — parallel task pollutes neighbor with own findings | Pass `context: "fresh"` explicitly. Don't trust defaults. |
| **Reporting DONE without writing the report file** — agent's inline return says "done" but `.sdd/parallel-X-report.md` was never created | Before claiming DONE, verify the deliverable file exists at the path the brief specified (`test -f <path>`). Inline "done" messages are not completion evidence; the file is. |
| **Package-wide tool execution** — worker runs `ruff format .` / `pytest` / `git add -A` and modifies other workers' files or staging area | Pin tools to per-file scope in the brief (`ruff format path/to/your/file.py`; `pytest tests/test_your_script.py`). Never run package-wide commands in a parallel worker. Cross-contamination between independent workers is real and silent. |
| **Same-package fan-out to isolated worktrees** — units share a compilation unit (one Go package, shared types/helpers); a worktree can't build without the siblings' files → a worker blocks | Split at the build boundary, not just the logical one. Commit a compilable scaffold (types + helpers + zero-value stubs) first so every worktree branches green, then fan out; or sequence small pieces inline. See the worktree-isolation precondition above. |
| **Batch worker escalates mid-run** — a parallel worker calls `contact_supervisor`/intercom, which **detaches the whole batch** and cuts off its siblings (worktrees cleaned up, work lost) | Batch briefs must be self-contained so no worker needs a mid-run decision. A blocked batch worker **returns a status** (`BLOCKED`/`DONE_WITH_CONCERNS`), it does not escalate live. Live escalation is for sequential/foreground dispatches only. If tasks are likely to need decisions, sequence them. |

## Verification

After parallel dispatch returns:

1. **Review each summary.** Understand what each agent changed or found.
2. **Check for conflicts.** Did any two agents edit the same code? Did their conclusions contradict? Are there integration gaps between findings?
3. **Run full test suite** (if any task ran code changes) — verifies the parallel fixes don't fight each other.
4. **Spot check** — parallel agents can make systematic errors; spot-check at least one finding or change before promoting it.

For worktree-isolated parallel runs, integration into the main branch is the controller's job. Review the aggregated diff stat per task (provided in the result), then merge sequentially with appropriate review.

## Red flags / never do

**Never:**
- Dispatch parallel writers to the same worktree without `worktree: true` — guaranteed file conflicts.
- Fan out a single fix across multiple agents for the same problem — over-decomposed, you'll lose the integration picture.
- Use `expand` with prose output — only structured output feeds the dynamic fanout.
- Skip conflict review. Parallel agents can produce findings that contradict each other (one agent's "fix" is another agent's regression). The orchestrator adjudicates; the runtime doesn't.
- Dispatch in parallel when the user expects synchronous results — parallel runs are async because this skill sets `async: true` explicitly on every task (the pi-subagents default is `async: false`). If the user is waiting, run sequential.

**If parallel dispatch fails partway:**
- The runtime pauses the remaining tasks. Inspect what completed, decide on the failures (re-dispatch with adjusted context, or take it back to the user).
- Don't auto-retry the same dispatch — the failure mode is likely structural, not transient.

## Integration with the pi-* family

- **Sibling of `pi-sdd`** — different concern. SDD is sequential per-task, with reviewer gates. pi-parallel is concurrent no-gates. Don't conflate.
- **Sister pattern to pi-review** — pi-review can issue a parallel set of reviewers (one per file area, one per concern). That's pi-parallel with the `reviewer` role.
- **Input to:** often the aggregated output of pi-parallel becomes input to a synthesis dispatch (a `worker` or `reviewer` subagent) that consolidates the parallel findings.
- **Output of:** often the result of a previous `scout` or `planner` dispatch (dynamic fanout is the most common path).

## Diagnostic commands

- `/subagents-models [name]` — verify the role→model mapping resolved correctly after any `agentOverrides` edits.
- `/subagents-doctor` — read-only diagnostic for the parallel runtime: discovery, async paths, worktree support.

If parallel runs hang or partially complete, run `/subagents-doctor` first; the issue is usually setup (worktree not clean, missing the `pi-` skill in the registered list, etc.).

## Provenance

Methodology adapted from `github.com/obra/superpowers`; this skill is ai-stack's pi-subagents-native reimplementation.
