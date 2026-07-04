---
name: pi-sdd
description: "AUTO-INVOKE when the user has a complex plan (7+ bite-sized tasks) and wants per-task subagent orchestration — when handing off from `pi-plans` (a complex plan just got written), when the user asks to `execute this plan`, `drive this plan with subagents`, `use pi-sdd`, `subagent-driven development`, or when the user has a multi-task plan and says `next step`. Dispatches a fresh `worker` subagent per task with per-task brief at `.sdd/<plan-stem>-task-<N>-brief.md`, plus per-task `reviewer` for spec-compliance + code-quality verdicts. Maintains a plan-scoped `.sdd/<plan-stem>-progress.md` ledger across the chain. Final whole-branch review at the end. Skip when the plan is small (3–6 tasks — use `pi-executing-plans` for inline), when independent non-plan jobs need concurrent fan-out (use `pi-parallel`; parallelizable *plan* tasks stay here), or for plan-authoring (use `pi-plans`)."
---

# pi-sdd — Subagent-Driven Development in pi

> **Harness:** this skill is pi-only. It exists because `pi-subagents` v0.31.0+ ships eight first-class roles (`worker`, `reviewer`, `scout`, `oracle`, `researcher`, `planner`, `context-builder`, `delegate`) — and the upstream generic `Subagent (general-purpose)` template cannot name them by role. Use this on pi; do not assume Claude Code or OpenCode will pick up the same wiring (they don't have `pi-subagents`).
>
> **Load first:** [`references/sdd-role-mapping.md`](references/sdd-role-mapping.md) — the single source for slot→role, model policy, and dispatch-shape gotchas. Everything in this skill defers to that file rather than duplicating it. If you change the mapping or the gotchas, edit the reference document, not this one.

## What this is

Implements the well-known subagent-driven-development process contract — one fresh implementer per task, per-task review (spec compliance + code quality), fix wave, final whole-branch review — with the four controller-side slots wired to specific pi-subagents roles instead of the upstream generic `Subagent (general-purpose)` template. The benefit: the controller dispatches `agent: "reviewer"` for reviews (dispatched with the two-verdict template at references/task-reviewer-prompt.md), `agent: "worker"` for implementation (dispatched with the TDD + self-review template at references/implementer-prompt.md), and so on. Reviews are no longer "worker doing a review." See Provenance at the end for the methodology lineage.

**Why subagents:** you delegate tasks to specialized agents with isolated context. By precisely crafting their dispatch prompt and context, you keep each child focused. They should never inherit your session's full history — you construct exactly what they need. This also preserves the parent's context for coordination work.

**Core principle:** fresh subagent per task + per-task review (spec + quality) + broad final review = high quality, fast iteration in the same session.

**Continuous execution:** do not pause to check in with the human between tasks. Execute all tasks from the plan without stopping. The only reasons to stop are `BLOCKED` you cannot resolve, ambiguity that genuinely prevents progress, or all tasks complete. "Should I continue?" prompts and progress summaries waste the human's time — they asked you to execute the plan, so execute it.

**Narration:** between tool calls, narrate at most one short line — the ledger and the tool results carry the record.

**Announce the execution shape once, up front.** Before dispatching the first task, state the plan's shape in one message: the task count, which tasks run sequentially, and which form a parallel group (naming the scaffold task they wait on). E.g. *"7 tasks — 1–2 sequential, then 3–5 as one concurrent worktree batch after Task 2's scaffold lands, then 6–7 sequential."* This is orientation, not a check-in, and is exempt from the terse-narration rule (per-task chatter still isn't). It matters most for plans with a parallel group: without it, a watching human sees a sequential Task 1 + ledger-only tracking, reasonably concludes "it isn't going to parallelize," and aborts *before* the batch fires (observed in Test F). Say the batch is coming, and when a scaffold task lands, note that the batch is next. Close the announcement by naming the fixed final step: *"…then a final whole-branch review before finishing."* That review is a mandatory gate (see Final whole-branch review) — committing to it up front keeps it from being dropped when execution runs lighter than the full per-task loop. For a watched run you may also mirror the ledger's task status into the `todo` tool for a live view — the `.sdd/<plan-stem>-progress.md` ledger stays the source of truth.

## When to use

```
digraph when_to_use {
    "Have implementation plan?" [shape=diamond];
    "Tasks mostly independent?" [shape=diamond];
    "Stay in this session?" [shape=diamond];
    "pi-sdd" [shape=box];
    "pi-plans (no plan yet)" [shape=box];
    "Manual execution or brainstorm first" [shape=box];
    "pi-executing-plans (inline / parallel session)" [shape=box];

    "Have implementation plan?" -> "Tasks mostly independent?" [label="yes"];
    "Have implementation plan?" -> "pi-plans (no plan yet)" [label="no"];
    "Tasks mostly independent?" -> "Stay in this session?" [label="yes"];
    "Tasks mostly independent?" -> "Manual execution or brainstorm first" [label="no - tightly coupled"];
    "Stay in this session?" -> "pi-sdd" [label="yes"];
    "Stay in this session?" -> "pi-executing-plans (inline / parallel session)" [label="no - parallel session"];
}
```

**vs. inline / parallel-session execution (`pi-executing-plans`):**
- pi-sdd stays in the same pi session (no handoff).
- One fresh subagent per task (no context pollution).
- Per-task review (spec + quality) between tasks; broad review at the end.
- Faster iteration (no human-in-loop between tasks).

**Trigger carefully:** if the user says "I want to *plan* this feature," trigger `pi-plans` instead — pi-sdd consumes plans, doesn't author them. If the user says "review this diff" with no plan context, trigger `pi-review`. If the user describes a feature with no plan in hand, ask whether to brainstorm → plan first, or whether to ship without a plan.

## The Process

```
digraph process {
    rankdir=TB;

    subgraph cluster_per_task {
        label="Per Task";
        "Dispatch implementer subagent (worker)" [shape=box];
        "Implementer reports one of DONE / DONE_WITH_CONCERNS / NEEDS_CONTEXT / BLOCKED?" [shape=diamond];
        "Handle status (see Implementer Status Handling)" [shape=box];
        "Write diff package, dispatch task reviewer (reviewer)" [shape=box];
        "Reviewer reports spec ✅ and quality approved?" [shape=diamond];
        "Dispatch fix subagent (worker — same role per SDD invariant)" [shape=box];
        "Mark task complete in ledger" [shape=box];
    }

    "Pre-flight: scan plan once for conflicts (oracle/scout/researcher)" [shape=box];
    "Read plan, note context and global constraints, create todos" [shape=box];
    "More tasks remain?" [shape=diamond];
    "Dispatch final whole-branch reviewer (reviewer)" [shape=box];
    "Dispatch ONE fix subagent for accepted final-review findings (worker)" [shape=box];
    "pi-finishing-branch (git-flow)" [shape=box style=filled fillcolor=lightgreen];

    "Pre-flight: scan plan once for conflicts (oracle/scout/researcher)" -> "Read plan, note context and global constraints, create todos";
    "Read plan, note context and global constraints, create todos" -> "Dispatch implementer subagent (worker)";
    "Dispatch implementer subagent (worker)" -> "Implementer reports one of DONE / DONE_WITH_CONCERNS / NEEDS_CONTEXT / BLOCKED?";
    "Implementer reports one of DONE / DONE_WITH_CONCERNS / NEEDS_CONTEXT / BLOCKED?" -> "Handle status (see Implementer Status Handling)";
    "Handle status (see Implementer Status Handling)" -> "Dispatch implementer subagent (worker)";
    "Handle status (see Implementer Status Handling)" -> "Write diff package, dispatch task reviewer (reviewer)";
    "Write diff package, dispatch task reviewer (reviewer)" -> "Reviewer reports spec ✅ and quality approved?";
    "Reviewer reports spec ✅ and quality approved?" -> "Dispatch fix subagent (worker — same role per SDD invariant)" [label="no"];
    "Dispatch fix subagent (worker — same role per SDD invariant)" -> "Write diff package, dispatch task reviewer (reviewer)" [label="re-review"];
    "Reviewer reports spec ✅ and quality approved?" -> "Mark task complete in ledger" [label="yes"];
    "Mark task complete in ledger" -> "More tasks remain?";
    "More tasks remain?" -> "Dispatch implementer subagent (worker)" [label="yes"];
    "More tasks remain?" -> "Dispatch final whole-branch reviewer (reviewer)" [label="no"];
    "Dispatch final whole-branch reviewer (reviewer)" -> "Dispatch ONE fix subagent for accepted final-review findings (worker)";
    "Dispatch ONE fix subagent for accepted final-review findings (worker)" -> "pi-finishing-branch (git-flow)";
}
```

## Pre-Flight Plan Review

Before dispatching Task 1, scan the plan once for conflicts:

- Tasks that contradict each other or the plan's Global Constraints.
- Anything the plan explicitly mandates that the review rubric treats as a defect (a test that asserts nothing, verbatim duplication of a logic block, an ignored error path).

Present everything you find to the human as **one batched question** — each finding beside the plan text that mandates it, asking which governs — before execution begins, not one interrupt per discovery mid-plan. If the scan is clean, proceed without comment.

**Dispatch pattern for the pre-flight:**

```ts
// Pre-flight questions are independent. Default: run them foreground
// (async: false) — you consume each result before moving on, so async buys no
// latency, only widget churn. Only if the user wants speed over depth, fan them
// out in ONE parallel batch (subagent({ tasks: [...] }) with async: true) —
// that's a case where concurrency is genuinely real (see role-mapping gotcha 6).
subagent({ agent: "scout",      task: "Map <area-of-question>: ...", context: "fresh", async: false })
subagent({ agent: "oracle",     task: "Sanity-check this plan for internal contradictions: ...", context: "fresh", async: false })
subagent({ agent: "researcher", task: "Verify <external claim>: ...", context: "fresh", async: false })
```

The review loop remains the net for conflicts that only emerge from implementation.

## Model selection

**Default to the table in [`references/sdd-role-mapping.md`](references/sdd-role-mapping.md).** Key points:

- **`reviewer`** always defaults to `minimax/MiniMax-M3`. Review is judgment-heavy and short-output; downgrading to `M2.7` only on small mechanical diffs.
- **`worker`** defaults vary with task complexity — see the per-task ladder in the reference doc. Single-file mechanical transcription → `M2.7`; architectural judgment → `M3`; multiple files + integration concerns → start `M2.7` and escalate if turns balloon.
- **`oracle`** and **`scout`** default to the table values; do not override without evidence.

**Always pass `model:` explicitly.** Omitted model inherits the parent's session model, silently defeating cost discipline. This is the single most common bug in pi-subagents dispatching.

## Per-task loop (deep dive)

### 1. Extract the task brief to a file

Before dispatching the implementer, extract the task's full text from the plan to a uniquely named file. The implementer reads the brief, not the plan. The brief is the single source of requirements for this task.

```ts
// The brief stays in the parent session as a file path the implementer reads.
// Don't paste the brief text into the dispatch prompt.
const briefPath = await writeBriefFromPlan(planFile, taskNumber)
```

Brief filename convention: `.sdd/<plan-stem>-task-<N>-brief.md` (same gitignored scratch dir as the ledger). This is what the implementer reads first.

### 2. Dispatch the implementer (`worker`)

```ts
subagent({
  agent: "worker",
  task: `Read your task brief first: ${briefPath}\n\n# Where this fits\n[1–2 sentences of scene-setting from the parent]\n\n# Global constraints\n[verbatim binding requirements from the plan's Global Constraints section]\n\n# Interfaces and decisions from earlier tasks\n[whatever the brief cannot know — contracts established by Tasks 1..N-1]\n\n# Your report file\nWrite your full report to ${reportPath}.\nReturn ONLY: status (DONE | DONE_WITH_CONCERNS | NEEDS_CONTEXT | BLOCKED), commits created (short SHA + subject), one-line test summary, concerns if any, and the report file path.\nIf BLOCKED or NEEDS_CONTEXT, put the specifics in your final message — the controller acts on it directly.`,
  context: "fresh",          // fresh per task; same role gets re-dispatched, never inherited
  async: false,               // sequential: the parent's only next step is to review this task — you block-wait regardless, so sync (no async-widget churn). See role-mapping gotcha 6.
  model: perTaskModel,        // from the role-mapping table — never omitted
  output: reportPath,         // file handoff; the report is large, controller doesn't need it in context
  outputMode: "file-only",
})
```

The packaged `worker` role prompt is a generic minimal-change implementer — it does NOT carry TDD, commit cadence, or a self-review checklist. Compose the dispatch `task` from [`references/implementer-prompt.md`](references/implementer-prompt.md), filling its placeholders with the brief path, scene-setting, global constraints, and report path. That template is the contract; do not redefine it ad hoc in the dispatch.

### 3. Handle the implementer status

See the next section. The four statuses each have a distinct response path; do not collapse them.

### 4. Build the diff package and dispatch the reviewer (`reviewer`)

The reviewer needs three files in its context, not the working copy of the changed code:

1. The task brief (so it knows what was requested).
2. The implementer's report (so it knows what was claimed).
3. The diff package (commit list + stat + diff with surrounding context).

Compose the task from [`references/task-reviewer-prompt.md`](references/task-reviewer-prompt.md) — it carries Do-Not-Trust-the-Report, the severity calibration, and the ⚠️ contract.

```ts
// Build the diff package from BEFORE the implementer ran to HEAD now.
// BASE = the commit recorded right before the implementer was dispatched.
// Never use HEAD~1 — silently truncates multi-commit tasks.
const diffPackage = await buildDiffPackage(BASE, HEAD)
```

```bash
# buildDiffPackage is shorthand for:
{ git log --oneline BASE..HEAD; git diff --stat BASE..HEAD; git diff -U10 BASE..HEAD; } > .sdd/review-<base7>..<head7>.diff
```

```ts
// Reviewer dispatches with file paths, not pasted content
subagent({
  agent: "reviewer",
  task: `Read these three files for your task-scoped review:

1. Task brief (what was requested): ${briefPath}
2. Implementer's report (what they claim): ${reportPath}
3. Diff package (the actual change): ${diffPackage.path}

Global constraints from the plan/spec that bind this task:
${globalConstraints}

Your review is read-only on this checkout. Do not mutate the working tree, the index, HEAD, or branch state.

Return two verdicts — Spec Compliance ✅/❌ and Code Quality (Approved/Needs Fixes) — plus ⚠️ "Cannot verify from diff" items for anything the diff alone can't prove. Cite file:line for every finding. Do not use your edit/write tools; fixes go to a worker.`,
  context: "fresh",           // ALWAYS explicit on reviewer dispatches
  async: false,               // sequential: you gate the task on this verdict before proceeding
  model: "minimax/MiniMax-M3", // reviewers always default to the strong model
})
```

### 5. On reviewer findings, dispatch the fix subagent (`worker`, same role)

Per the SDD invariant, the fix subagent is the same role (`worker`) as the implementer — not `reviewer`. The dispatch is structurally identical to the implementer dispatch, with the reviewer findings appended as the "scoped change" the fix must address:

```ts
subagent({
  agent: "worker",  // FIX = worker, always. Per SDD invariant.
  task: `Read your task brief: ${briefPath}\nRead your previous report: ${reportPath}\nRead the reviewer's findings: ${reviewerReportPath}\n\nApply ONLY the changes that resolve the reviewer's findings. Do not introduce new scope. Re-run the tests that cover your changes and append results to your report file.`,
  context: "fresh",
  async: false,        // sequential: re-review follows immediately
  model: perFixModel,  // escalation per the model ladder in references/sdd-role-mapping.md
})
```

Then re-dispatch the reviewer. Repeat until clean.

### 6. Mark complete in the ledger

When the task reviewer comes back clean, append one line to the progress ledger in the **same message** as your other bookkeeping:

```
Task N: complete (commits <base7>..<head7>, review clean)
```

The ledger is your recovery map after compaction. See Durable Progress below.

## Handle implementer status

The implementer returns **exactly one of four statuses**. Handle each:

**`DONE`** — implementer completed the work without flagged doubts. Generate the review package, dispatch the reviewer (step 4 above), wait for verdict, iterate as needed.

**`DONE_WITH_CONCERNS`** — implementer completed the work but flagged doubts. Read the concerns before proceeding. If the concerns are about correctness or scope, address them before review. If they're observations (e.g., "this file is getting large"), note them and proceed to review — the reviewer can adjudicate.

**`NEEDS_CONTEXT`** — implementer needs information that wasn't in the brief. Provide the missing context and re-dispatch the implementer (same model). Update the brief file with the new information so a re-review references the truth.

**`BLOCKED`** — implementer cannot complete the task. Assess:

1. If it's a context problem, provide more context and re-dispatch with the same model.
2. If the task requires more reasoning, escalate `model:` to the next tier (e.g., `M2.7` → `M3`) and re-dispatch.
3. If the task is too large, break it into smaller pieces (each becomes its own plan task).
4. If the plan itself is wrong, escalate to the human with the implementer's report and a recommended direction.

**Never** ignore an escalation or force the same model to retry without changes. If the implementer said it's stuck, something needs to change.

## Handle reviewer ⚠️ items

The reviewer may report items it cannot verify from the diff alone — requirements that live in unchanged code or span tasks. These do not block the rest of the review, but **you must resolve each one yourself** before marking the task complete. You hold the plan and cross-task context the reviewer lacks. If you confirm an item is a real gap, treat it as a failed spec review — dispatch a fix and re-review.

## Constructing reviewer prompts

Per-task reviews are task-scoped gates; the broad review happens once at the end. When you fill a reviewer dispatch:

- Do not add open-ended directives like "check all uses" or "run race tests if useful" without a concrete task-specific reason.
- Do not ask a reviewer to re-run tests the implementer already ran on the same code — the implementer's report carries the test evidence.
- Do not pre-judge findings for the reviewer. Never instruct a reviewer to ignore a specific issue, pre-rate a severity ("treat as Minor at most"), or argue the plan's choices. If you believe a finding would be a false positive, let the reviewer raise it and adjudicate it in the review loop. If the prompt you are writing contains "do not flag," "don't treat X as a defect," or "the plan chose" — stop. You are pre-judging, usually to spare yourself a review loop.
- The `global-constraints` block is the reviewer's attention lens. Copy the binding requirements verbatim from the plan's Global Constraints section or the spec: exact values, exact formats, and stated relationships between components ("same layout as X", "matches Y"). The reviewer's system prompt already carries process rules (YAGNI, test hygiene, review method) — the constraints block is for what THIS project's spec demands.
- Hand the reviewer its inputs as three file paths: brief, report, diff package. Do not paste any of them into the prompt.
- Re-reviews after a fix dispatch carry the same prompt shape with the updated report file.

A finding labeled plan-mandated — or any finding that conflicts with the plan's text requirements — is the human's decision, like any plan contradiction: present the finding and the plan text, ask which governs.

## File handoffs

Everything you paste into a dispatch prompt — and everything a subagent prints back — stays resident in your context for the rest of the session and is re-read on every later turn. Hand artifacts over as files:

- **Task brief:** the task brief file (`.sdd/<plan-stem>-task-<N>-brief.md`) is the implementer's single source of requirements. Your dispatch contains: (1) one line on where this task fits in the project; (2) the brief path, introduced as "read this first"; (3) interfaces and decisions from earlier tasks the brief cannot know; (4) your resolution of any ambiguity you noticed in the brief; (5) the report file path and report contract. Exact values (numbers, magic strings, signatures, test cases) appear only in the brief.
- **Report file:** the implementer writes its full report to `.sdd/<plan-stem>-task-<N>-report.md` (named after the brief, by convention). Returns only status, commits, one-line test summary, and concerns.
- **Reviewer inputs:** the task reviewer gets the brief path, the report path, the diff package path, plus the global constraints that bind the task.
- **Diff package:** a single file containing the commit list, stat, and full diff with surrounding context. Generated from BASE→HEAD where BASE is the commit before the implementer was dispatched. Never `HEAD~1` — silently truncates multi-commit tasks.
- **Fix dispatches** append their fix report (with test results) to the same report file and return a short summary; re-reviews read the updated file.

Use `output: "<file>"` + `outputMode: "file-only"` in the dispatch so the artifact goes to a file, not the controller's context. Only surface it inline if you actually need to read it.

## Durable progress

Conversation memory does not survive compaction. In real sessions, controllers that lost their place have re-dispatched entire completed task sequences — the single most expensive failure observed. Track progress in a ledger file, not only in todos.

The ledger file is `<repo>/.sdd/<plan-stem>-progress.md`, where `<plan-stem>` is the plan filename without its extension — the **same stem used for task briefs and reports** (e.g. plan `docs/plans/2026-07-03-mdfmt.md` → ledger `.sdd/2026-07-03-mdfmt-progress.md`). Scoping the ledger to the plan keeps sequential SDD runs on *different* plans in the same repo from colliding: a bare `.sdd/progress.md` is re-read at the next run's start, and its stale `Task N: complete` lines would make the controller skip a different plan's tasks (or resume past its end). Start the ledger with a header naming the plan it tracks (`Plan: <plan-path>`) so it self-identifies even if opened standalone.

At pi-sdd skill start, check the ledger **for the plan you're executing**:

```bash
STEM=$(basename <plan-path> .md)   # e.g. 2026-07-03-mdfmt
cat "$(git rev-parse --show-toplevel)/.sdd/${STEM}-progress.md"
```

Tasks listed as complete are **DONE** — do not re-dispatch them. Resume at the first task not marked complete.

When a task's review comes back clean, append one line in the same message as your other bookkeeping:

```
Task N: complete (commits <base7>..<head7>, review clean)
```

The ledger is your recovery map: the commits it names exist in git even when your context no longer remembers creating them. After compaction, **trust the ledger and `git log` over your own recollection.**

`git clean -fdx` will destroy the ledger (it's a gitignored scratch); if that happens, recover the task list from `git log`.

## Per-finding discipline in the fix wave

If the final whole-branch review returns multiple findings, dispatch **ONE** fix subagent with the complete findings list — not one fixer per finding. Per-finding fixers each rebuild context and re-run suites; in real sessions, the per-finding fix wave has cost more than all per-task work combined.

## Final whole-branch review

**This is a mandatory completion gate, not an optional last step — and it fires regardless of how the tasks were executed.** Whether you ran the full per-task loop, executed some sequential tasks inline, or dispatched a parallel batch, an SDD run is not complete until one whole-branch `reviewer` has reviewed `MERGE_BASE..HEAD` and come back clean (or its accepted findings are fixed and re-reviewed clean). A "lighter" hybrid execution does not waive it — the final review is the one review that sees the *cumulative* branch, and per-task/batch self-verification is not a substitute. Skipping it and going straight to commit / `pi-finishing-branch` is a completion failure (observed in Test F run 6: a hybrid inline+batch run shipped without the final review). Then hand off to `pi-finishing-branch` — do not merge/PR before the gate is clean.

The final whole-branch reviewer (also `reviewer`, model `minimax/MiniMax-M3`, `context: "fresh"`) gets the same shape of dispatch as a task reviewer, plus:

- The diff package is `MERGE_BASE..HEAD` instead of per-task BASE..HEAD. `MERGE_BASE` is the commit the branch started from (e.g., `git merge-base main HEAD`).
- The brief is the *plan*, not a single task — the review is whole-branch, not task-scoped.
- The reviewer's verdict format is the code-reviewer template's Assessment: **Ready to merge?** Yes / With fixes / No (see `pi-review`'s `references/code-reviewer.md`).

After the final review, **all accepted findings become one fix dispatch** (worker, per the fix-wave discipline), then a final re-review, then `pi-finishing-branch`.

## Parallel task groups

SDD is sequential by default — each task's review gates the next. But when the plan **tags a group of tasks as an independent parallel group**, run that group as ONE concurrent batch instead of one-at-a-time. This is the sanctioned home for "parallelizable plan tasks" — *not* a separate `pi-parallel`-skill invocation.

**Preconditions (all required):**
- The plan tags the tasks as one parallel group — no task in the group consumes another's output.
- The group is **independently buildable**: either the tasks touch separate packages/modules, or a **scaffold task earlier in the plan** committed a compilable skeleton (shared types + test helpers + a zero-value stub per group task) so each worker branches from a green package. Same-package groups without a scaffold WILL block a worker — see `pi-parallel`'s worktree precondition and gotcha 8.
- Working tree clean before dispatch.

**Dispatch the group as one worktree-isolated batch** (foreground — the batch runs concurrently and the parent waits: real concurrency without async-widget churn, per role-mapping gotcha 6):

```ts
subagent({
  tasks: group.map(t => ({
    agent: "worker",
    task: /* implementer-prompt.md, filled from t's brief */,
    context: "fresh",
    model: perTaskModel,
    output: t.reportPath, outputMode: "file-only",
  })),
  worktree: true,   // each task branches from HEAD (incl. the scaffold) → compiles standalone
})
```

**After the batch:**
1. The runtime merges each worktree's diff and reports per-task diff stats. Verify each deliverable landed (`test -f`, `go build ./...`).
2. **Review each task in the group** — a `reviewer` per task (read-only; run as their own concurrent batch or sequentially), same two-verdict contract as the sequential loop.
3. Fix-wave any findings (worker, per invariant); mark each group task complete in the ledger.
4. **Resume the sequential loop** for the remaining dependent tasks.

**Batch workers must be self-contained — they cannot escalate mid-batch.** A worker that calls `contact_supervisor` (or intercom) from inside a parallel batch **detaches the whole batch**, and its siblings get cut off — their worktrees are cleaned up and their work is lost (observed in Test F: one worker escalated over a test-data question and Tasks 4–5 were cut off, forcing a sequential re-dispatch). So a batched task's brief must carry everything the worker needs to finish without a decision; if it genuinely hits one, it **returns a status** (`BLOCKED` / `DONE_WITH_CONCERNS`) rather than escalating live. Live escalation is for **sequential/foreground** dispatches only, where detaching one child strands no siblings. If a group's tasks are likely to need mid-run decisions, don't batch them — sequence them so escalation stays safe.

**When NOT to batch:** unscaffolded same-compilation-unit groups, tasks with hidden ordering dependencies, or tasks likely to need a mid-run decision — sequence them. A wrongly-batched group blocks a worker (can't build), collides on shared files, or loses siblings when one escalates; that's slower than just sequencing. When unsure, sequence.

## Integration with the rest of the pi-* family

- **Input from:** `pi-plans` produces the plan this skill consumes. Run pi-plans first, then pi-sdd with the same plan file. Hand-off is the file path; no state is shared across the two skills.
- **Sibling:** the `pi-parallel` *skill* is for independent jobs **outside** a plan context. Within SDD, tasks run sequentially **by default**; a plan-tagged, independently-buildable task group may be dispatched as one worktree-isolated batch (see **Parallel task groups** above) — that borrows pi-parallel's *mechanism* (worktree batch + buildability precondition), not the skill. Never invoke the pi-parallel skill to execute a plan.
- **Sibling:** `pi-review` is the standalone review skill. Use it when the user asks for a review without a plan context. Use the final-review dispatch in this skill (`reviewer` with `MERGE_BASE..HEAD`) when the user asks for review at the end of an SDD run.
- **Doctrine:** `pi-tdd`, `pi-systematic-debugging`, and `pi-verification-before-completion` apply (doctrine skills; not role-wired because their discipline is harness-agnostic). The implementer dispatch assumes TDD; the reviewer dispatch assumes verification-before-completion.

## Red flags / never do

**Never:**
- Start implementation on `main` / `master` without explicit user consent.
- Skip task review, or accept a report missing either verdict (spec compliance AND code quality are both required).
- Proceed with unfixed Critical or Important findings.
- Dispatch multiple implementation subagents in parallel against the same worktree, or fan out a same-package group without a scaffold — they collide on shared files or block (can't compile without siblings). Parallel batches use `worktree: true` and only for a plan-tagged, independently-buildable (scaffolded) group — see **Parallel task groups**.
- Make a subagent read the whole plan file. Hand it its task brief instead.
- Skip scene-setting context. The subagent needs to know where its task fits in the project.
- Ignore subagent questions. Answer before letting them proceed.
- Accept "close enough" on spec compliance. Reviewer found spec issues = not done.
- Skip review loops. Reviewer found issues → worker fixes → reviewer re-reviews. Until clean, the task is not done.
- Let implementer self-review replace actual review. Both are required.
- Tell a reviewer what not to flag, or pre-rate a finding's severity in the dispatch prompt.
- Dispatch a task reviewer without the three input files (brief, report, diff package).
- Move to the next task while the review has open Critical or Important issues.
- **Hand off to `pi-finishing-branch` (or commit/merge the branch) without the final whole-branch review having run and come back clean.** This gate is mandatory and fires even when you executed tasks inline or as a parallel batch instead of the per-task loop — a lighter execution shape never waives the final review. (Test F run 6 shipped a hybrid run without it.)
- Re-dispatch a task the progress ledger already marks complete — check the ledger (and `git log`) after any compaction or session resume.
- Omit `model:` on any dispatch. Inherits the parent's session model; silently the most expensive.
- Dispatch `reviewer` without `context: "fresh"`. The reviewer needs zero parent history to give clean adversarial verdicts.
- Dispatch a "fix subagent" as anything other than `worker`. Per the SDD invariant.

**If a subagent asks questions:** answer clearly and completely. Provide additional context. Don't rush them into implementation.

**If the reviewer finds issues:** worker fixes them, reviewer reviews again. Repeat until approved.

**If a subagent fails the task:** dispatch a fix subagent with specific instructions. Don't try to fix manually — pollutes parent context.

## Verify before completion

Before claiming an SDD run is done:

- All tasks in the plan are marked `Task N: complete (commits <base7>..<head7>, review clean)` in `.sdd/<plan-stem>-progress.md`.
- **The final whole-branch review ran and came back clean** (or its accepted findings are dispatched as a single fix wave that's now clean). This is non-negotiable — no "the per-task reviews already covered it," no "the tests are green so skip it," no exception for a hybrid/inline execution. If this gate didn't run, the run is not done.
- `/subagents-models` shows the role mapping resolves as expected (especially after any `agentOverrides` edits).
- `git log` shows the commits the ledger claims exist.

Per the project's standing doctrine (`pi-verification-before-completion`): evidence before success claims. The ledger is the evidence; `git log` is the corroborating witness.

## Provenance

Methodology adapted from `github.com/obra/superpowers`; this skill is ai-stack's pi-subagents-native reimplementation.
