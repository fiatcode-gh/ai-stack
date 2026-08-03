# Borrowed ideas from gentle-pi — Design

**Goal:** fold four ideas from Gentle-Programming/gentle-pi into the existing
pi-* skill set without adding skills or significant token weight.

**Date:** 2026-08-03
**Status:** approved by user in conversation

## Context

gentle-pi is a full pi harness (persona, SDD/OpenSpec lifecycle, code-enforced
review receipts, npm package with signed-binary provisioning). Comparison
concluded our 8-skill prompt-contract set is the better fit for a solo
maintainer, but four of their ideas transfer cheaply. Everything else was
rejected with reasons (persona/branding, supply-chain surface, machinery for
gates the user already closes by hand).

## Global constraints

- No new skills. The set stays at 8.
- Total addition budget: ~25 lines across 3 files.
- All gates stay advisory where the user is the decision point; no machine
  hard-gates.
- Existing wording of untouched rules stays byte-identical. (Bent once,
  with user approval: the line-cap resolution below required no untouched
  rule changes; the final whole-branch review line in pi-executing-plans
  was compressed while preserving its full meaning.)
- Line budget: skills stay under 80 lines. Approved exception:
  pi-executing-plans gets a named cap of 85 in tests/pi-skills.test.mjs,
  because the dispatch protocol, direct mode, and dual-review rules do
  not compress further without losing meaning.

## Change 1 — Commit units + size guardrail

**pi-executing-plans**, appended to the direct-mode paragraph:

> Commit per delivered behavior unit: one purpose per commit, tests
> together with the code they verify, never split by file type.

**pi-finishing**, new step 2 after the green-suite step (later steps
renumber); menu gets a conditional fourth option:

> Measure the change: `git diff <base>...<branch> --stat`. More than
> 400 changed lines: say so. Add a fourth menu option: split into
> smaller branches first.

Execute-the-choice section gains:

> Split: agree the split point with the user, branch the first slice,
> run pi-finishing again on the slice.

The guardrail is advisory: it offers the split option, the user decides.

## Change 2 — pi-tdd: safety net + conditional triangulation

New step 0 before RED:

> SAFETY NET - touching files with existing tests? Run them first,
> record the baseline. Baseline red: stop and report as pre-existing
> failure. Do not quietly fix unrelated failures.

New step between the GREEN-run and REFACTOR:

> Reached green by hardcoding or guessing? Add one test with different
> data that forces the real logic.

Triangulation is conditional on having faked the implementation, not a
mandatory phase per behavior.

## Change 3 — Dual-blind review, suggested on high risk

**pi-executing-plans**, "After the last task" gains a new first step:

> The branch touches high-risk areas - auth, payments, migrations,
> deletions, security? Suggest dual review: TWO reviewers on the top
> rung, dispatched in parallel (reviews are read-only, so parallel is
> safe), same prompt, each blind to the other's findings. Merge and
> deduplicate their reports before the fix round. Declined or not
> high-risk: ONE reviewer.

The fix-round step gains: "Fix rounds always use ONE reviewer - never
loop dual reviews."

The direct-mode paragraph gains: the same high-risk suggestion applies
to its whole-branch review.

## Change 4 — Spec-drift sync

**Implemented in pi-finishing, not pi-executing-plans** (deviation,
reason: the 80-line budget; pi-finishing also runs in direct mode, so
the sync covers both execution modes automatically). New step before
the menu:

> Spec file exists? Compare the final diff against it; update the
> spec to what was actually built, commit it (`docs:`). A deliberate
> divergence gets one sentence of reason.

Conditional: applies only when a spec exists.

## Out of scope

- Everything else gentle-pi offers (persona, registry, receipts machinery,
  chains, preflight, binary runtime) — rejected, see context.
- A pi extension blocking destructive shell commands — noted as a separate
  future project, not part of this change.
