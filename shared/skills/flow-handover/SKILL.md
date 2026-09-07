---
name: flow-handover
description: Use when the labor work for an approved spec or plan should run in a separate session, or when that session reports back - emit a starter prompt, then verify the result
---

# Handing over the labor work

Two phases, one skill. Phase 1 hands the labor to a second session.
Phase 2 verifies what came back. The same session does both.

Default: small and medium plans stay here under flow-executing-plans.
Hand over when the plan is large, when the labor should run on a
cheaper model, or when this session must stay clean for review.

## Phase 1 - hand over

1. Read flow-workspace and follow it. Recommend the worktree here: it
   frees this checkout while the labor session runs, and the user
   creates it. Name the branch after the spec topic - recovery below
   depends on that. Record the base commit: `git rev-parse HEAD`.
2. Append `docs/reports/` to the repository exclude file if missing:

       exclude="$(git rev-parse --git-common-dir)/info/exclude"
       grep -qxF 'docs/reports/' "$exclude" 2>/dev/null ||
         echo 'docs/reports/' >> "$exclude"

   Local and uncommitted; the report is temporary, so never use
   `.gitignore`. Use that path, not a literal `.git/` one - inside a
   worktree the literal path fails. (flow-auditing-codebases asks
   before this same write - its contract allows only the report;
   this skill owns its workspace.)
3. Print the starter prompt below as chat text. Never write it to a file.
4. End by stating four facts: workspace path, branch name, base commit,
   report path. Lost them later? The topic name gives the branch and the
   report path; `git worktree list` gives the workspace path;
   `git merge-base <base branch> <branch>` gives the base commit.
5. Stop. Wait for the user to say the labor session is done.

Report path: `docs/reports/YYYY-MM-DD-<topic>-report.md`, same
topic name as the spec and the plan.

## Starter prompt - fill every angle bracket, print the rest verbatim

    Work in <workspace path>. `cd` there and run `pwd` before anything
    else. Branch <branch> is already checked out there - that is the
    only branch, and a later skill saying to create one means this one.
    Spec: <spec path>. Plan: <plan path, or "none - write it first">.

    Invoke flow-using-skills natively and follow it - skip the load if
    your session already injected its bootstrap; never load it twice.
    No plan yet? Read flow-writing-plans, write the plan, get the
    user's approval. Then read flow-executing-plans and flow-tdd, and
    implement the plan task by task.
    The code standard is the standing principles (GLOBAL.md or your
    harness equivalent) plus the review lenses in
    flow-reviewing-prs/references/review-lenses.md; flow-tdd
    enforces them. The plan's Global constraints override only where
    stated.
    Do NOT merge, push, open a pull request, run flow-finishing, hand
    this work on again, or delete the report. Integration belongs to the
    session that sent you. Plan wrong, or blocked? Stop and ask the
    user. Never improvise a different design.

    Last act: write <report path>. Half a page. Cover only what git
    cannot show: (1) deviations from spec or plan and why, (2) anything
    blocked or left undone, (3) decisions the plan did not cover,
    (4) known weak spots. No test output, no commit hashes, no file
    lists - the verifying session takes those from the repository.

## Phase 2 - verify

EVIDENCE FIRST, REPORT SECOND. A report read first frames everything
after it. The report is a set of claims, never proof.

1. `cd <workspace path>`. Confirm you are on `<branch>` with a
   clean tree. Then run the full test suite. Read flow-verification
   and obey it.
2. Run `git diff <base>..<branch>` and read the whole diff.
3. Check the diff against the spec and the plan, task by task:
   everything required, nothing extra.
4. Only now read the report. Use it to find claims the evidence does
   not support, and to collect what it admits was left undone. No
   report at all? The labor session stopped early - ask the user.

Clean? Delete the report file, then read flow-finishing and follow it.
Leave the exclude line in place: one local line, prevents accidents.

Not clean? Print a fix prompt as chat text - the starter prompt's shape
minus the plan step, plus every finding verbatim with `file:line`.
Maximum 2 fix rounds, then stop and ask the user whether to fix here
or cut scope.

## Rules

- A failed verification keeps the report on disk.
- Never trust the report over the repository.
- Branch mode: both sessions share one checkout. Do not edit files in
  it while the labor session works. Worktree mode has no such limit -
  the labor session works in a directory separate from this checkout.
- Sessions that must converse mid-flight (questions, corrections) use
  the flow-mailbox skill; the floor here stays stop-and-wait through
  the user.
