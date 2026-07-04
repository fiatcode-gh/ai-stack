---
name: pi-plans
description: "AUTO-INVOKE when the user has a spec ready and needs an implementation plan — when handing off from `pi-brainstorming` (a spec just got written to `docs/specs/`), when the user asks to `plan this`, `break this down`, `decompose this`, `draft an implementation plan`, or when the user has a spec and says `next step`. Produces a plan at `docs/plans/YYYY-MM-DD-<feature>.md` with bite-sized tasks — 3–6 tasks for `pi-executing-plans` (simple, inline execution) or 7+ tasks for `pi-sdd` (per-task subagent dispatch). Each task self-contained with TDD steps, file paths, and verification commands. Skip when no spec exists (use `pi-brainstorming` first), when the spec is already a plan (use `pi-executing-plans` to execute), or for 1-line fixes."
---

# pi-plans — Plan Authoring in pi

> **Harness:** pi-only. Like `pi-sdd`, this skill exists because `pi-subagents` lets us dispatch specialized roles for parts of the planning work itself (`scout` for recon, `oracle` for sanity checks, `planner` for synthesis, `researcher` for external facts). The planning methodology follows the upstream `writing-plans` pattern; only the dispatch options differ.
>
> **Load first:** [`references/sdd-role-mapping.md`](references/sdd-role-mapping.md) — single source for the roles and dispatch gotchas used in this skill.

## What this is

Authoring work, not execution work. You produce a plan file that `pi-sdd` consumes. The plan must be complete enough that a fresh-implementer subagent (`worker`) can execute each task with zero codebase context and questionable taste. The full methodology is condensed below (provenance: upstream writing-plans); this document is self-contained.

**Announce at start:** "I'm using `pi-plans` to author the implementation plan."

## When to use

```
digraph when_to_use {
    "Have spec / requirements?" [shape=diamond];
    "Multi-step task (not single edit)?" [shape=diamond];
    "Plan mental model already clear?" [shape=diamond];
    "pi-plans (spec → plan)" [shape=box];
    "Brainstorm or clarify first" [shape=box];
    "pi-sdd (skip planning)" [shape=box];

    "Have spec / requirements?" -> "Multi-step task (not single edit)?" [label="yes"];
    "Have spec / requirements?" -> "Brainstorm or clarify first" [label="no - vague"];
    "Multi-step task (not single edit)?" -> "Brainstorm or clarify first" [label="no - just execute"];
    "Multi-step task (not single edit)?" -> "Plan mental model already clear?" [label="yes"];
    "Plan mental model already clear?" -> "pi-sdd (skip planning)" [label="yes - trivial plan in head"];
    "Plan mental model already clear?" -> "pi-plans (spec → plan)" [label="no - decompose first"];
}
```

Even when the mental model feels clear, writing the plan forces gaps to surface. Default to authoring one — the cost of an unnecessary plan is much smaller than the cost of an under-decomposed plan executed under `pi-sdd`.

If the spec covers multiple independent subsystems, suggest breaking the work into sub-project specs during brainstorming — each plan should produce working, testable software on its own. Don't try to plan across subsystem boundaries; the boundaries belong in brainstorming first.

## The two modes: inline vs. planner-dispatched

Most plans fit inline authoring: the controller reads the spec, drafts the plan, and saves it. For larger plans (5+ tasks, multiple subsystems, or architectural novelty), dispatch the `planner` subagent instead.

**Choosing the mode — decide on OUTPUT size, not input context.** The deciding factor is how much the plan *emits*, not whether you can hold the spec in your context window. A complete plan — every task with exact per-step code, TDD steps, and interfaces blocks — is a large document. "The spec fits in context, so I'll write inline" is the wrong test: the wall you hit is single-response *output* capacity. A plan with many tasks or heavy per-step code will not fit in one `write` — the generation runs long and then terminates mid-write, saving nothing (seen in field use).

- **Small plan (≤ ~5 tasks, light per-step code):** inline authoring is fine.
- **Large plan (many tasks, or detailed code per step):** either author incrementally inline (below), or dispatch the `planner` — an agent loop chunks the write across turns, so it never hits the single-response limit.

**Inline authoring (default for small plans):** controller writes the plan directly. Fast loop, no subagent context.

```ts
// No subagent dispatch — the controller is the planner.
// Author INCREMENTALLY — never emit the whole plan in one write():
//   1. write() the header + Global Constraints + task-list overview
//   2. edit() to append each task, ONE task per turn
// A full plan in a single write() exceeds the model's single-response
// output limit and the generation terminates (nothing gets saved).
```

**Planner-dispatched (large / architectural plans):**

```ts
subagent({
  agent: "planner",
  task: `Read the spec at ${specPath} and author a complete implementation plan as ${planPath}.
Use the methodology in pi-plans/SKILL.md (bite-sized steps, TDD discipline per task, no placeholders, file handoff via ${briefsDir}).
Constraints: ${userConstraints}.
Write the plan, then return: plan path, task count, any spec gaps you found.`,
  context: "fresh",
  async: false,   // sync: single dispatch, the parent's only next step is to consume the plan (gotcha 6). Sync also downgrades the inferred gate from `reviewed` to the satisfiable `checked`, backstopping the acceptance:none below.
  model: "minimax/MiniMax-M3",  // strong model — planning is judgment-heavy
  output: planPath,
  outputMode: "file-only",
  // Doc authoring, NOT a code task. Without this, async+writer auto-infers a
  // `reviewed` code-task gate (needs tests-added/commands-run/acceptance-report)
  // that fights the synthesis framing and hangs the planner. See gotcha 12 in
  // references/sdd-role-mapping.md.
  acceptance: { level: "none", reason: "doc synthesis — planner authors a markdown plan, not code" },
})
```

After the planner returns:

```ts
// 1. Optional: sanity-check the plan against the spec and code reality
subagent({ agent: "oracle", task: `Read the plan at ${planPath} and the spec at ${specPath}. Flag any contradictions, missing requirements, or task boundaries that would cause reviewer disagreement. Output: a brief issues list, nothing else.`, context: "fresh", async: false, model: "minimax/MiniMax-M3" })  // sync: you wait for the verdict before proceeding

// 2. Controller self-review (you, not a subagent)
// See Self-review section below.

// 3. Optional plan-document reviewer if scope is large
subagent({ agent: "reviewer", task: `Review the plan at ${planPath} against the spec at ${specPath}. Verify completeness, task decomposition, buildability. Use the plan-document-reviewer verdict (Approved | Issues Found) per the upstream calibration guidance.`, context: "fresh", async: false, model: "minimax/MiniMax-M3" })  // sync: you wait for the verdict before proceeding
```

The controller self-review is *not* optional even when the planner is dispatched — the planner is a subagent, not the decision-maker. You hold the spec and the codebase context; you adjudicate what the planner produced.

## Plan location and naming

**Save plans to:** `docs/plans/YYYY-MM-DD-<feature-name>.md`

(User preferences for plan location override this default — set per-project.)

`docs/plans/` rather than `docs/superpowers/plans/` because this skill's output is ai-stack/pi-native. The legacy `docs/superpowers/plans/` content that exists in ai-stack is historical/spec material; new plans generated by `pi-plans` don't inherit that naming.

**Following a target repo's plan layout is fine; copying its contents is not (gotcha 13).** A repo built on the *upstream* superpowers before being ported may keep its plans under `docs/superpowers/plans/` — follow that *directory* as a per-project override. But do NOT inherit two things from the legacy plans sitting there: (1) their `superpowers:*` sub-skill names — emit `pi-*` names (see the header below); (2) their self-described size/mode — re-derive routing from *this* plan's task count, never from a "small, sequential" label copied off a neighbor. (Test F run 5: a 7-task plan mimicked a legacy plan's header + label and got misrouted to inline execution, skipping `pi-sdd`.)

Filename convention is `YYYY-MM-DD-<feature-name>.md`. The date lets `pi-sdd` and `journal-update` find the plan by recent activity without re-prompting. The feature name is the user-facing slug (e.g., `add-permission-system`, not `feat-001`).

## File structure

Before defining tasks, map out which files will be created or modified and what each one is responsible for. This is where decomposition decisions get locked in.

- Design units with clear boundaries and well-defined interfaces. Each file should have one clear responsibility.
- You reason best about code you can hold in context at once, and your edits are more reliable when files are focused. Prefer smaller, focused files over large ones that do too much.
- Files that change together should live together. Split by responsibility, not by technical layer.
- In existing codebases, follow established patterns. If the codebase uses large files, don't unilaterally restructure. But if a file you're modifying has grown unwieldy, including a split in the plan is reasonable.

This structure informs the task decomposition. Each task should produce self-contained changes that make sense independently.

## Task right-sizing

A task is the smallest unit that carries its own test cycle and is worth a fresh reviewer's gate. Drawing task boundaries:

- **Fold setup, configuration, scaffolding, and documentation steps into the task whose deliverable needs them.** A test-fixture file belongs in the same task as the test that uses it.
- **Split only where a reviewer could meaningfully reject one task while approving its neighbor.** If two pieces of work are inseparable in the reviewer's eyes, they're one task. If they're independently reviewable, they're separate.
- **Each task ends with an independently testable deliverable.** "Refactor X for clarity" without a test to verify the refactor preserved behavior is not a task — it's a code change without a contract.
- **Multiple commits are fine within a task; multiple tasks in one commit is a sign of under-decomposition.**

The worker's per-task commit cadence comes from the upstream SDD discipline (commit between red-green-refactor cycles). The plan author specifies the *deliverable*, not the per-commit cadence.

## Parallel task groups

Some task sets are genuinely independent — no task consumes another's output (three separate metrics, three unrelated endpoints). `pi-sdd` can execute such a group as one concurrent batch instead of sequentially — but only if the group is **independently buildable**. Mark these so the executor can batch them safely:

- **Identify independent groups** during decomposition: tasks whose Interfaces `Consumes` blocks have no edge to a sibling in the group.
- **If the group shares a compilation unit** (same Go package, shared module/types), add a **scaffold task *before* the group** that commits a compilable skeleton — shared types, test helpers, and a zero-value stub per group task — so each worker branches from a package that already builds. Without it, a worktree-isolated worker can't compile (it can't see siblings' files) and blocks. Separate-package groups need no scaffold.
- **Tag the group** so `pi-sdd` knows what's safe to batch:

```markdown
## Parallel groups
- Group `metrics`: Tasks 3–5 — independent (same package `internal/stats`); buildable after the scaffold in Task 2. Executor may dispatch as one worktree-isolated batch.
```

Also annotate each grouped task header, e.g. `### Task 3: page metrics — [parallel-group: metrics]`. Ungrouped tasks stay sequential. When unsure about independence or buildability, leave tasks ungrouped — sequential is always safe.

## Bite-sized step granularity

Each task is composed of bite-sized steps, **one action per step, 2–5 minutes each**:

- "Write the failing test" — one step.
- "Run it to make sure it fails" — one step.
- "Implement the minimal code to make the test pass" — one step.
- "Run the tests and make sure they pass" — one step.
- "Commit" — one step.

This granularity is the implementer's *operating procedure*, not a granularity *preference*. A "Implement the feature" step with no sub-actions is a plan failure — the implementer can't tell when they're done. Steps that change code show the code. Steps that run commands show the command and the expected output.

## Plan document header (required)

Every plan starts with this header. The required-sub-skill line points at `pi-sdd` (the pi equivalent of upstream `subagent-driven-development`):

```markdown
# [Feature Name] Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use pi-sdd (7+ tasks, recommended) or pi-executing-plans (3–6 tasks, inline) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** [One sentence describing what this builds]

**Architecture:** [2-3 sentences about approach]

**Tech Stack:** [Key technologies/libraries]

## Global Constraints

[The spec's project-wide requirements — version floors, dependency limits,
naming and copy rules, platform requirements — one line each, with exact
values copied verbatim from the spec. Every task's requirements implicitly
include this section.]

---
```

The Global Constraints block is the reviewer's attention lens. Per-task reviewers reference it. Spec violations must be detectable from this block + the task's brief, not from conversation history.

The required-sub-skill line always names `pi-sdd` / `pi-executing-plans` — the pi-native skills that actually exist in this harness. If a legacy plan in the same repo cites `superpowers:executing-plans` / `superpowers:subagent-driven-development`, ignore it: those upstream names are dangling here (gotcha 13). Write the header from this template, not by pattern-matching a neighbor.

## Task structure (required)

```markdown
### Task N: [Component Name]

**Files:**
- Create: `exact/path/to/file.py`
- Modify: `exact/path/to/existing.py:123-145`
- Test: `tests/exact/path/to/test.py`

**Interfaces:**
- Consumes: [what this task uses from earlier tasks — exact signatures]
- Produces: [what later tasks rely on — exact function names, parameter
  and return types. A task's implementer sees only their own task; this
  block is how they learn the names and types neighboring tasks use.]

- [ ] **Step 1: Write the failing test**

\`\`\`python
def test_specific_behavior():
    result = function(input)
    assert result == expected
\`\`\`

- [ ] **Step 2: Run test to verify it fails**

Run: `pytest tests/path/test.py::test_name -v`
Expected: FAIL with "function not defined"

- [ ] **Step 3: Write minimal implementation**

\`\`\`python
def function(input):
    return expected
\`\`\`

- [ ] **Step 4: Run test to verify it passes**

Run: `pytest tests/path/test.py::test_name -v`
Expected: PASS

- [ ] **Step 5: Commit**

\`\`\`bash
git add tests/path/test.py src/path/file.py
git commit -m "feat: add specific feature"
\`\`\`
```

The `Interfaces` block is critical for independent-task authoring. Without it, the implementer can't see what neighboring tasks established. With it, the task is genuinely independent — reviewable without context from other tasks.

## No placeholders (plan failures)

Every step must contain the actual content an implementer needs. These patterns in a plan are **plan failures** — never write them:

- "TBD", "TODO", "implement later", "fill in details"
- "Add appropriate error handling" / "add validation" / "handle edge cases"
- "Write tests for the above" (without actual test code)
- "Similar to Task N" (repeat the code — the engineer may be reading tasks out of order)
- Steps that describe what to do without showing how (code blocks required for code steps)
- References to types, functions, or methods not defined in any task
- "Decide on an approach" / "evaluate trade-offs" — that's planner's job, not the implementer's

## Remember

- Exact file paths always.
- Complete code in every step — if a step changes code, show the code.
- Exact commands with expected output.
- DRY, YAGNI, TDD, frequent commits.
- Steps that the implementer will repeat across tasks (lint, format, type-check) — make them clear and short.

## Self-review (controller, not subagent)

After writing the complete plan, look at it with fresh eyes. This is a checklist you run yourself — not a subagent dispatch.

**1. Spec coverage.** Skim each section/requirement in the spec. Can you point to a task that implements it? List any gaps.

**2. Placeholder scan.** Search your plan for the forbidden patterns above. Fix inline.

**3. Type consistency.** Do the types, method signatures, and property names you used in later tasks match what you defined in earlier tasks? `clearLayers()` in Task 3 but `clearFullLayers()` in Task 7 is a bug.

**4. Interface coverage.** Does every task's `Consumes` block match what earlier tasks' `Produces` declared? Mismatched interfaces are silent task failures.

**5. Global Constraints propagation.** Are all `Global Constraints` reflected in the relevant tasks' requirements? A "do not log PII" constraint needs to be in any task that touches logging.

If you find issues, fix them inline. No need to re-review — just fix and move on. If you find a spec requirement with no task, add the task.

For large / architectural plans, additionally dispatch an optional reviewer as in the planner-dispatched flow above. Calibration: a reviewer who finds real gaps is gold; a reviewer who nitpicks step wording is overhead. Trust your controller self-review for the wording; save the reviewer dispatch for genuine sanity-checks on architectural plans.

## Execution handoff

After saving the plan, offer the execution choice:

> **"Plan complete and saved to `docs/plans/YYYY-MM-DD-<feature>.md`. Two execution options:**
>
> **1. Subagent-Driven (`pi-sdd`, recommended)** — I dispatch a fresh subagent per task, review between each task in pi, fix wave, final whole-branch review. Stays in this session.
>
> **2. Inline Execution (`pi-executing-plans`)** — I execute the plan step-by-step in this session as a single agent, you review at task checkpoints. Right-sized for 3–6 task plans.
>
> **Which approach?"**

**If pi-sdd is chosen:** REQUIRED SUB-SKILL: use `pi-sdd`. The plan is consumed as the input plan file; the rest is the SDD process.

**If `pi-executing-plans` is chosen:** REQUIRED SUB-SKILL: use `pi-executing-plans`. The plan is consumed as the input plan file; user reviews at task boundaries.

**Default to `pi-sdd` for 7+ task plans, `pi-executing-plans` for 3–6.** Derive this from the plan's *actual* task count — count the `### Task N` headers — not from any size/mode self-description the plan text carries (a plan copied off a legacy template may call itself "small, sequential" while holding 7 tasks; the count wins, gotcha 13). Any plan with a tagged parallel group routes to `pi-sdd` regardless of count — inline execution can't batch. Cross-session execution (a parallel pi session running pi-executing-plans on the same plan file) is the exception for multi-hour plans where the user steps away.

**If the plan tags any parallel groups** (see Parallel task groups), say so in the handoff — under `pi-sdd`, each tagged group is dispatched as one concurrent worktree-isolated batch (after its scaffold task) and then the sequential loop resumes; `pi-executing-plans` runs everything sequentially regardless. This is why an independent-heavy feature is often best on `pi-sdd` even at the low end of the task count.

## Red flags / never do

**Never:**
- Skip the plan. Even "obvious" 2-step implementations benefit from a written plan that captures the global constraints and the file paths. The plan's value compounds when the implementer is `worker` with no codebase context.
- Write placeholders. "TODO", "TBD", "implement later" are plan failures. The implementer takes the plan literally.
- Reference types, functions, or methods not defined in any task. The implementer is a fresh-context subagent; they can't reach for context the plan didn't supply.
- Describe a step without showing the code/command. The implementer can't tell "what good looks like" from prose.
- Skip self-review. Placeholders and type inconsistencies survive the writing process; the self-review catches them.
- Let a `planner`-dispatched plan skip your controller-side review. The planner is a subagent, not the decision-maker; you own the plan's correctness.
- Forward accumulated prior-plan summaries into subsequent plan dispatches. A new `pi-plans` invocation gets the spec, not your session history.
- Emit the whole plan in one `write`. A large plan exceeds the model's single-response output limit and the generation terminates mid-write — nothing is saved. Author incrementally (header first, then append each task with a separate `edit`), or dispatch the `planner` so its agent loop chunks the write across turns.

**If the spec is unclear:** stop. Don't write a plan that encodes guesses as requirements. Take the open questions back to the user (interview / clarification) before resuming.

## Integration

- **Output of:** brainstorming (when the spec is settled)
- **Input to:** `pi-sdd` (the plan is consumed by the SDD loop)
- **Sibling:** `pi-parallel` is unrelated — that's about parallel execution, not plan authoring
- **Sibling:** `pi-review` is downstream of the executed plan, not the plan itself
- **Doctrine:** TDD per `pi-tdd`. Every task's first step is a failing test.

For multi-session planning continuity: if the plan is larger than one session can hold, `git`-commit the plan draft to a feature branch before resuming. `journal-update` to log the planning session's outcome, including links to the plan file and any open spec questions.

## Common brief-writing mistakes (anti-patterns)

Caught in field use: wrong fixture counts (brief says `added: 1`, fixture has `added: 2`); wrong type/wrapper expectations (a brief calls `is_empty()` against a definition that excludes `unchanged`); missing global-constraint repetition; cryptic type signatures inline when the file's contract has them.

The fix is the same in every case: **before writing test assertions in a brief, run the actual CLI / open the file / call the function once** and copy exact counts, exact API shapes, and exact global constraints from what you observed. The implementer's "fresh eyes" is a *debugging* tool — it catches brief errors via red-then-green, but a re-draft cycle is more expensive than a 30-second pre-write inspection.

## Provenance

Methodology adapted from `github.com/obra/superpowers`; this skill is ai-stack's pi-subagents-native reimplementation.
