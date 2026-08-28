---
name: flow-using-skills
description: Use when starting any conversation or task - how to find and follow the flow skill set before any response or action
---

# Using the flow skill set

Check for a relevant skill BEFORE any response or action - including
clarifying questions. If a skill might apply, read it and follow it.

## How to use a skill

1. Open the skill the way your harness loads skills natively - invoke
   it by name when the harness runs skills for you; otherwise read
   `<skills-dir>/<skill-name>/SKILL.md`. Reading the file directly is
   the fallback, not the default. Loading a skill is a harness action,
   not a file operation - Bash never substitutes for native
   invocation. Use that exact directory - unrelated skills live
   elsewhere.
2. Announce: "Using <skill-name> to <purpose>".
3. Follow every step in order. Do not skip steps.

## The skill set

| Skill                     | Read it when                                                              |
| ------------------------- | ------------------------------------------------------------------------- |
| flow-brainstorming        | The user wants to build or change something and no approved design exists |
| flow-writing-plans        | An approved design (spec) exists and no plan exists                       |
| flow-workspace            | Implementation is about to start and no branch or worktree exists yet     |
| flow-executing-plans      | An approved plan exists and you must implement it                         |
| flow-handover             | The labor work runs in a separate session, or that session reported back  |
| flow-tdd                  | You (or a subagent) are about to write implementation code                |
| flow-debugging            | A bug, test failure, or unexpected behavior appears                       |
| flow-verification         | You are about to claim work is done, fixed, or passing                    |
| flow-reviewing-prs        | The user wants to review or re-review an existing pull request            |
| flow-auditing-codebases   | The user wants a whole-codebase audit or health check                     |
| flow-receiving-pr-reviews | Feedback arrived on the user's own pull request and must be answered      |
| flow-finishing            | All tasks are complete and the branch must be integrated                  |

## Rules

- Process order: design, then plan, then execute. Never skip ahead to code.
- Exception - trivial change: a mechanical edit with no design decision
  (typo, rename, config value, dependency bump, one-file fix under ~10
  lines). Make the edit directly in this session. Before claiming done,
  read flow-verification and prove the edit with fresh evidence - the
  edit tool's success line is not proof. If you are unsure whether it is
  trivial, it is not - use the full flow.
- Questions are tasks too. Check for a skill before answering.
- Direct instructions from the user override skills.
- A skill step skipped or degraded by a higher-priority instruction is
  restated in every round's report, with what covered it instead.
  Disclosing once is not disclosure.
- Skills bind subagents too: name the skill file path in every dispatch prompt.
