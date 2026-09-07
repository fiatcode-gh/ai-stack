---
name: flow-using-skills
description: Use when starting any conversation or task - how to find and follow the flow skill set before any response or action
---

# Using the flow skill set

Check for a relevant skill BEFORE any response or action - including
clarifying questions. If a skill might apply, read it and follow it.

## How to use a skill

1. Invoke the skill by name through your harness's native skill
   mechanism. Loading a skill is a harness action, not a file
   operation - reading `<skills-dir>/<skill-name>/SKILL.md` with a
   file tool never substitutes for native invocation.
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
| flow-mailbox              | Two sessions must converse durably through files, or a skill names the mailbox |
| flow-tdd                  | You (or a subagent) are about to write implementation code                |
| flow-debugging            | A bug, test failure, or unexpected behavior appears                       |
| flow-verification         | You are about to claim work is done, fixed, or passing                    |
| flow-reviewing-prs        | The user wants to review or re-review an existing pull request            |
| flow-auditing-codebases   | The user wants a whole-codebase audit or health check                     |
| flow-receiving-pr-reviews | Feedback arrived on the user's own pull request and must be answered      |
| flow-finishing            | All tasks are complete and the branch must be integrated                  |
| flow-ldd                  | A multi-story or cross-repo epic starts or resumes, or a build session reports back |

## Rules

- Process order: design, then plan, then execute. Never skip ahead to code.
- A directory named after the skill set that wrote a file is a tool
  label, not a content kind. Specs, plans, and reports are filed by
  document kind, at the path the governing skill names.
- Ceremony ladder, calibrate it everywhere:
  - Trivial change: a mechanical edit with no design decision (typo,
    rename, config value, dependency bump, one-file fix under ~10
    lines). Make the edit directly in this session. Before claiming
    done, read flow-verification and prove the edit with fresh
    evidence - the edit tool's success line is not proof.
  - Small work: under ~30 lines, no real logic. Implement here,
    test-first under flow-tdd, no plan document.
  - Everything else takes the full flow: flow-brainstorming, then
    flow-writing-plans, then flow-executing-plans.
  Only the trivial tier skips the whole flow. If you are unsure which
  tier work falls in, it is not trivial - use the full flow.
- Questions are tasks too. Check for a skill before answering.
- Direct instructions from the user override skills.
- A skill step that mandates subagent dispatch is user-requested by
  that mandate. Dispatch read-only reviewers, lenses, and researchers
  without a separate ask; work that writes still needs the user.
  Approving a plan - or directly ordering it executed - authorizes the
  write dispatches that executing it requires; every other write
  dispatch still needs the user.
- Every dispatch says where it routed and why. In the same turn as the
  dispatch, print one line per subagent: `<code or role> -> <model>`,
  then the load that earned it in one clause - scope, judgment or
  mechanics, risk. Name the load, never the tier rule behind it.
- A skill step skipped or degraded by a higher-priority instruction is
  restated in every round's report, with what covered it instead.
  Disclosing once is not disclosure.
- Skills bind subagents too: name the skills to invoke in every dispatch prompt.
