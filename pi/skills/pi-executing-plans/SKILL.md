---
name: pi-executing-plans
description: Use when an approved implementation plan exists - orchestrate implementer and reviewer subagents task by task
---

# Executing plans

You are the orchestrator. You never write code yourself. Subagents
implement and review; you dispatch, judge, and track progress.

If the user asks for direct execution instead (no subagents, ceremony
scaled to a small task), follow their choice: implement each task
yourself under pi-tdd, then still dispatch ONE reviewer over the whole
branch before pi-finishing (the dual-review step below applies).
Direct mode drops per-task review, not all review. Build and lint
gates are not a review - they say nothing about spec compliance or
design. Commit per delivered behavior unit: one purpose per commit,
tests with the code they verify, never by file type.

## Setup

1. Never work on main/master without explicit user consent. Create a
   branch: `git checkout -b <feature-name>`.
2. Read the plan file once. Note its global constraints.
3. Record the branch base: `git rev-parse HEAD` (call it MERGE_BASE).

## Per task, in plan order

1. Record BASE: `git rev-parse HEAD`.
2. Dispatch ONE implementer with the `Agent` tool on the cheap ladder
   rung. The prompt contains, in this order: the full task text pasted
   from the plan; the plan's global constraints; interfaces from
   earlier tasks it needs; then these instructions:
   "Read <skills-dir>/pi-tdd/SKILL.md first and follow it. Work only
   on this task. Commit when green. Report: status (DONE or BLOCKED),
   commit hashes, test command and its output."
   Exception: if the repo has no test framework, replace the pi-tdd
   line with the plan's verification command (build, lint, render).
   Never drop verification entirely.
3. BLOCKED? Give the missing context and re-dispatch. Still blocked:
   stop and ask the user.
4. Verify the report yourself: `git diff BASE..HEAD --stat` shows real
   changes and the reported test output shows passing tests.
5. Dispatch ONE reviewer on the middle ladder rung. The prompt:
   "Review commits BASE..HEAD (run `git diff BASE..HEAD`) against this
   task spec: <task text + global constraints>. Check BOTH: (1) spec
   compliance - everything required, nothing extra; (2) code quality -
   correctness, tests that assert real behavior, no dead code.
   Report APPROVED, or findings as Critical/Important/Minor with
   file:line."
6. Critical or Important findings start a fix round: re-dispatch the
   implementer with the findings verbatim, then re-review the fix.
   Maximum 3 fix rounds; round 3 uses the top-rung implementer. Still
   failing: stop and report to the user. Minor findings: record them
   at the end of the plan file; they never loop.
7. Edit the plan file and check the task's boxes. The plan file is the
   progress record - it survives context compaction. After compaction,
   trust the checked boxes and `git log` over memory.

## Dispatch rules

- One dispatch at a time, always sequential. Never parallel or
  batched; the read-only dual review is the single exception.
- Always pass `model` explicitly. The rung names map to concrete
  models in the model ladder in your context.
- Replace `<skills-dir>` with the skills directory from your bootstrap.
- Never paste session history into a dispatch.
- Reviewer findings are claims, not facts. A finding that contradicts
  the plan goes to the user: ask which governs.

## After the last task

1. High-risk branch (auth, payments, migrations, deletions, security)?
   Suggest dual review: TWO top-rung reviewers in parallel, same
   prompt, blind to each other; merge and deduplicate. Declined or
   not high-risk: ONE reviewer. Fix rounds: ONE reviewer, never loop.
2. Dispatch the final whole-branch review on the top rung: same prompt
   over MERGE_BASE..HEAD, plus the recorded Minor findings for triage.
3. One fix dispatch for all findings, one re-review. Residual findings
   go to the user.
4. Read pi-finishing and follow it.
