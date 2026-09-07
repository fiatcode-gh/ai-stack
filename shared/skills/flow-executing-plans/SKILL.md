---
name: flow-executing-plans
description: Use when an approved implementation plan exists - execute it task by task in orchestrator or direct mode, judged by complexity
---

# Executing plans

Choose the mode before the first task and say which you chose; the user's
explicit choice overrides the judgment.

- **Orchestrator mode** - the default for a complex plan: many tasks,
  sizable tasks, or tasks sharing interfaces. You never write code
  yourself; subagents implement and review; you dispatch, judge, and
  track progress.
- **Direct mode** - the default for a small plan (a few small tasks), or
  when the user prefers inline execution: implement each task yourself
  under flow-tdd.

flow-tdd governs every line of production code in both modes. Direct
mode still runs the whole-branch review before flow-finishing - the
After the last task section applies unchanged, so a high-risk branch
may take dual review, otherwise ONE reviewer. Direct mode drops
per-task review, not all review. Build and lint gates are not a
review - they say nothing about spec compliance or design. Commit per
delivered behavior unit: one purpose per commit, tests with the code
they verify, never by file type.

## Setup

1. Read flow-workspace and follow it. It asks branch or worktree,
   takes the worktree path the user gives or creates the branch
   here, and gives you the absolute working path.
2. Read the plan file once. Note its global constraints.
3. Record the branch base: `git rev-parse HEAD` (call it MERGE_BASE).

## Per task, in plan order (orchestrator mode)

1. Record BASE: `git rev-parse HEAD`.
2. Dispatch ONE implementer subagent on your cheapest capable model.
   The prompt contains, in this order: the full task text pasted
   from the plan; the plan's global constraints; interfaces from
   earlier tasks it needs; then these instructions:
   "Invoke flow-tdd natively first and follow it. Work only
   on this task. Commit when green. Report: status (DONE or BLOCKED),
   commit hashes, test command and its output."
   Exception: if the repo has no test framework, replace the flow-tdd
   line with the plan's verification command (build, lint, render).
   Never drop verification entirely.
3. BLOCKED? Give the missing context and re-dispatch. Still blocked:
   stop and ask the user.
4. Verify the report yourself: `git diff BASE..HEAD --stat` shows real
   changes and the reported test output shows passing tests.
5. Dispatch ONE reviewer subagent on a stronger model. The prompt:
   "Review commits BASE..HEAD (run `git diff BASE..HEAD`) against this
   task spec: <task text + global constraints>. Check BOTH: (1) spec
   compliance - everything required, nothing extra; (2) code quality
   against the three review lenses in
   flow-reviewing-prs/references/review-lenses.md: Correctness,
   Tests and contracts, Craft.
   Report APPROVED, or findings as Critical/Important/Minor with
   file:line."
6. Critical or Important findings start a fix round: re-dispatch the
   implementer with the findings verbatim, then re-review the fix.
   Maximum 3 fix rounds; round 3 uses your strongest implementer.
   Still failing: stop and report to the user. Minor findings: record
   them at the end of the plan file; they never loop.
7. Edit the plan file and check the task's boxes. The plan file is the
   progress record - it survives context compaction. After compaction,
   trust the checked boxes and `git log` over memory.

## Dispatch rules

- One dispatch at a time, always sequential. Never parallel or
  batched; the read-only dual review is the single exception.
- Always pass `model` explicitly. Map intent to concrete models:
  cheapest capable = implementation, stronger = review, strongest =
  top-risk work. Use your harness's model ladder when one is injected;
  otherwise resolve the tiers from your own configured models.
- Never paste session history into a dispatch.
- Reviewer findings are claims, not facts. A finding that contradicts
  the plan goes to the user: ask which governs.
- Worktree mode: open every dispatch prompt with `cd <abs path> && pwd`.
  A subagent shell does not inherit your directory.

## After the last task

1. High-risk branch (auth, payments, migrations, deletions, security)?
   Suggest dual review: TWO of your strongest reviewers in parallel,
   same prompt, blind to each other; merge and deduplicate. Declined or
   not high-risk: ONE reviewer. Fix rounds: ONE reviewer, never loop.
2. Dispatch the final whole-branch review on your strongest model.
   The prompt: "Review commits MERGE_BASE..HEAD (run
   `git diff MERGE_BASE..HEAD`) against the whole plan: <every task's
   text + global constraints>. Check BOTH: (1) spec compliance; (2)
   code quality against the three review lenses in
   flow-reviewing-prs/references/review-lenses.md: Correctness,
   Tests and contracts, Craft. Report APPROVED, or findings as
   Critical/Important/Minor with file:line." Append the recorded
   Minor findings for triage.
3. One fix dispatch for all findings, one re-review. Residual findings
   go to the user.
4. Read flow-finishing and follow it.
