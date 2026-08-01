---
name: pi-using-skills
description: Use when starting any conversation or task - how to find and follow the pi skill set before any response or action
---

# Using pi skills

Check for a relevant skill BEFORE any response or action - including
clarifying questions. If a skill might apply, read it and follow it.

## How to use a skill

1. Open the skill with `read`: `<skills-dir>/<skill-name>/SKILL.md`.
   Use that exact directory - unrelated skills live elsewhere.
2. Announce: "Using <skill-name> to <purpose>".
3. Follow every step in order. Do not skip steps.

## The skill set

| Skill              | Read it when                                                              |
| ------------------ | ------------------------------------------------------------------------- |
| pi-brainstorming   | The user wants to build or change something and no approved design exists |
| pi-writing-plans   | An approved design (spec) exists and no plan exists                       |
| pi-executing-plans | An approved plan exists and you must implement it                         |
| pi-tdd             | You (or a subagent) are about to write implementation code                |
| pi-debugging       | A bug, test failure, or unexpected behavior appears                       |
| pi-verification    | You are about to claim work is done, fixed, or passing                    |
| pi-finishing       | All tasks are complete and the branch must be integrated                  |

## Rules

- Process order: design, then plan, then execute. Never skip ahead to code.
- Exception - trivial change: a mechanical edit with no design decision
  (typo, rename, config value, dependency bump, one-file fix under ~10
  lines). Make the edit directly in this session. Before claiming done,
  read pi-verification and prove the edit with fresh evidence - the
  edit tool's success line is not proof. If you are unsure whether it is
  trivial, it is not - use the full flow.
- Questions are tasks too. Check for a skill before answering.
- Direct instructions from the user override skills.
- Skills bind subagents too: name the skill file path in every dispatch prompt.
