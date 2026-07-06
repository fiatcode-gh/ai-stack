---
name: pi-plan
description: Auto-invoke when a feature is ready to plan — from an approved spec OR directly from a concrete approved request (no formal spec required) — turning it into a task-by-task implementation plan at docs/plans/YYYY-MM-DD-<feature>.md, tagging independent parallel groups and their scaffold task. Stops for user approval before building. Trigger on "plan this", an approved spec, an approved concrete feature, or "break X into tasks". Reads references/role-wiring.md for role/model wiring.
---

# pi-plan — spec to tagged plan

> **Load first:** [`references/role-wiring.md`](references/role-wiring.md) — the single source for slot→role, model routing (`agentOverrides`), and dispatch-shape gotchas. This skill names the role and dispatch shape for each slot and defers the wiring to that file; it does not restate it. Model routing lives in `agentOverrides`, **not** on dispatch snippets — never carry `model:` as the routing mechanism.

## Your segment

You are the second pipeline segment: spec → task-by-task plan. The user arrives with an approved spec at `docs/specs/<feature>.md` — or a concrete, approved feature request with no formal spec (a well-specified ask doesn't need `pi-brainstorm` first, but it does still need a plan). Either way you decompose it into a plan at `docs/plans/YYYY-MM-DD-<feature>.md` and stop for approval. `pi-build` reads that plan next — executing it is its job, not yours.

Skip this segment (go straight to `pi-build`) only when a plan file already exists for the work. A spec alone is not a plan; decompose it here first.

## Authoring

The `planner` writes the plan, sync, single dispatch — the parent's only next step is to consume the result (role-wiring gotcha 3):

```
subagent({ agent: "planner", context: "fresh", async: false,
  task: "Read the spec at docs/specs/<feature>.md and author a task-by-task plan at "
      + "docs/plans/YYYY-MM-DD-<feature>.md: Global Constraints, then ### Task N sections "
      + "with Files/Interfaces/steps. Tag any independent same-package task group as "
      + "[parallel-group: <name>] with a preceding scaffold task (see below). "
      + "Write the header, then append each task incrementally — never emit the whole "
      + "plan in one write (see below).",
  acceptance: { level: "attested", reason: "doc synthesis, not a code task" } })
```

A doc-authoring `planner` infers the heavier `checked` gate by default but carries no code evidence (tests, commands) to satisfy it — pin `attested` (role-wiring gotcha 8).

**Write incrementally — never one shot.** A complete plan (every task with exact steps, code, and interfaces) is a large document; emitting it in a single `write` risks hitting the single-response output limit mid-generation, and nothing gets saved. Author the header (Global Constraints + task-list overview) with `write`, then `edit` to append each `### Task N` section, one task per turn. This applies whether the controller authors inline or the `planner` does — the agent loop chunks a dispatched `planner`'s writes across turns for the same reason.

After the plan is written, sync it: re-read the saved file and confirm every `### Task N` header, `Files`, and `Interfaces` block landed — a truncated append is a silent plan failure, not a dispatch error.

## Parallel-group tagging + scaffold task

Some task sets are genuinely independent — no task consumes another's output. Tag exactly one group at a time so `pi-build` knows what's safe to batch (design §7):

```markdown
## Parallel groups
- Group `metrics`: Tasks 3–5 — independent (same package `internal/stats`); buildable after the scaffold in Task 2. Executor may dispatch as one worktree-isolated batch.
```

Annotate each grouped task header: `### Task 3: page metrics — [parallel-group: metrics]`. Ungrouped tasks stay sequential; when independence or buildability is unclear, leave the tasks ungrouped.

**If the group shares a compilation unit** (same package, shared types/init, shared test helper), emit a **scaffold task immediately before the group**: a compilable skeleton — shared types, helpers, and a zero-value stub per group task — so each worktree-isolated worker branches from a package that already builds. Without it, a worker can't see siblings' in-flight files and stalls (role-wiring gotcha 4). Separate-package groups need no scaffold.

## Routing note + stop for approval

Do not self-label the plan's size or execution mode ("small, sequential," etc.) — `pi-build` re-derives routing by counting the plan's own `### Task N` headers plus any `[parallel-group: ...]` tags, never from a self-description (role-wiring gotcha 14). State the task count in the handoff, but the count in the file is what governs.

The approval gate is a **separate, final step** — distinct from any clarifying questions. Resolve those first; their answers are not approval. Approval is a distinct user "yes" to the approval question below — never inferred from answers to other questions, and never declared by you.

Persist the plan file — always, even for a plan the controller judges "obviously small." After it's saved and any clarifications are resolved:

1. Present the task list summary in chat: task count, any tagged parallel group and its scaffold task.
2. Ask explicitly, as its own step: **"Plan written to `docs/plans/YYYY-MM-DD-<feature>.md`. Approve to hand off to `pi-build`, or tell me what to change?"**
3. Wait for explicit approval — silence, a topic change, or an answer to some *other* question is not approval. On requested changes, re-dispatch `planner` with the delta and re-present; don't patch the plan inline yourself.

Only after that explicit approval: hand to `pi-build`.

## Never

- Emit the whole plan in a single `write` — author incrementally (header, then one `edit` per task) or let a dispatched `planner`'s agent loop chunk it.
- Self-label the plan's size/mode in prose — `pi-build` counts `### Task N` headers and parallel-group tags; a copied "small, sequential" label from elsewhere is a legacy-artifact habit, not a fact about this plan (role-wiring gotcha 14).
- Emit upstream-style namespaced skill names anywhere in the plan (required-sub-skill lines, task notes) — this is a pi-* pipeline; name `pi-build` and `pi-finish`, never a legacy harness's sub-skill names, even if a neighboring legacy plan in the repo uses them (role-wiring gotcha 14).
- Fan out a same-package parallel group without a preceding scaffold task.
- Hand off to `pi-build` before the user explicitly approves the plan.
- Treat answers to clarifying questions as plan approval, or declare the plan "approved" yourself — approval is a distinct, explicit user "yes" to the approval question.
- Carry `model:` on a dispatch as the routing mechanism — routing lives in `agentOverrides`.

## Provenance

Methodology adapted from `github.com/obra/superpowers`; the native pi-subagents wiring lives in `references/role-wiring.md`.
