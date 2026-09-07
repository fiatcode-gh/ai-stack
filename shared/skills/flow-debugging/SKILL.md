---
name: flow-debugging
description: Use when hitting any bug, test failure, or unexpected behavior, before proposing any fix - root cause first
---

# Systematic debugging

NO FIX WITHOUT ROOT CAUSE FIRST. A fix for a symptom is a failure.

## Phase 1 - investigate

1. Read the full error message and stack trace. Slowly.
2. Reproduce it reliably. Cannot reproduce? Gather data; do not guess.
3. Check what changed: `git diff`, `git log`, new dependencies, config.
   "This used to work"? Regression bisect first: git log plus
   dependency bumps, before proposing a forward fix.
4. Multi-component systems: log the data at each boundary, run once,
   and find WHICH layer breaks before touching anything.
5. Trace the bad value backward to where it originates. Fix at the
   source, not where it crashed.

## Phase 2 - compare

Find similar working code in the same codebase. List every difference
between working and broken. Never assume "that cannot matter".

## Phase 3 - hypothesize

State one hypothesis: "X is the root cause because Y". Test it with
the smallest possible change. One variable at a time. Wrong? Form a
new hypothesis. Do not stack fixes.

## Phase 4 - fix

1. Write a failing test that reproduces the bug (read flow-tdd).
2. One fix, at the root cause. No "while I am here" changes.
3. Verify: the test passes and nothing else broke (read flow-verification).

## Stop rules

- Caught yourself thinking "just try X and see"? Return to Phase 1.
- 3 failed fix attempts = the architecture is in question. Stop and
  discuss with the user. Do not attempt fix number 4.
