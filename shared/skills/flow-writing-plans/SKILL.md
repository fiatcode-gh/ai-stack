---
name: flow-writing-plans
description: Use when an approved spec exists for multi-step work and no plan exists - produces a task-by-task implementation plan
---

# Writing plans

Write a plan so complete that an engineer with zero context can execute
it. Save it to `docs/plans/YYYY-MM-DD-<name>.md` and commit.

## Plan header (required)

    # <Feature> Implementation Plan

    > Execute with flow-executing-plans, task by task.

    **Goal:** <one sentence>
    **Spec:** <path to the spec>

    ## Global constraints

    <project-wide rules from the spec, one line each, exact values verbatim>

## Task format (required, per task)

    ### Task N: <name>

    **Files:** every file to create or modify, exact paths.

    - [ ] Write the failing test (include the actual test code)
    - [ ] Run it, confirm it fails
    - [ ] Write the minimal implementation (include the actual code)
    - [ ] Run the tests, confirm they pass
    - [ ] Commit (exact git command, conventional-commit message)

## Rules

- No placeholders. Never write "TBD", "handle errors appropriately",
  or "similar to Task N". Write the real content in every task.
- Code embedded in tasks follows the code standard: the review
  lenses in `flow-reviewing-prs/references/review-lenses.md` and the
  standing principles (why-only comments, behavior tests, no
  swallowed errors). The implementer copies this code as written.
- Each task is independently testable and ends in a commit.
- Keep tasks small: minutes of work, not hours.
- After writing, check the plan against the spec section by section.
  Every requirement needs a task. Fix gaps before showing the user.
- Stop after saving the plan. Ask the user to approve it. Then
  offer two ways forward and wait for the answer: (1) execute here -
  read flow-executing-plans; (2) hand the labor to another session -
  read flow-handover.
  Default to (1) unless the plan is large, should run on a cheaper
  model, or this session must stay clean for review.
