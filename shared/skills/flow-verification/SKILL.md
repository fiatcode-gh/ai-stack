---
name: flow-verification
description: Use when about to claim work is complete, fixed, or passing, before committing or reporting - evidence before claims
---

# Verification before completion

NO CLAIM WITHOUT FRESH EVIDENCE FROM THIS MESSAGE.

## The gate

Before saying done, fixed, passing, or working:

1. Name the command that proves the claim.
2. Run the full command now. Not a partial run, not an old run.
3. Read the whole output. Check the exit code. Count failures.
4. Output confirms the claim: state the claim with the evidence.
   Output does not: state the actual status with the evidence.

## What proves what

- "Tests pass" = the full test command, 0 failures, run in this message.
- "Build works" = the build command, exit 0.
- "Bug fixed" = the original symptom re-tested and gone.
- "Subagent finished it" = you ran `git diff` and saw the changes.
  A subagent's own success report proves nothing. The same goes for a
  subagent's claim about a registry, version, or API shape - hearsay.
  Re-check the literal response yourself before any destructive edit.

## Banned without evidence

"Should work", "probably passes", "looks correct", "Done!",
and every synonym. Rephrasing a claim does not exempt it.
