---
name: flow-tdd
description: Use when about to write any implementation code, before writing it - red, green, refactor with mandatory verification
---

# Test-driven development

NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST.

Wrote code before the test? Delete it and start over. Do not keep it
as reference.

## The cycle

0. SAFETY NET - touching files with existing tests? Run them first,
   record the baseline. Baseline red: stop and report as pre-existing
   failure. Do not quietly fix unrelated failures.
1. RED - write one minimal test for one behavior. Clear name. Test
   real code, not mocks, unless unavoidable.
2. Run the test. Watch it fail. Confirm it fails because the feature
   is missing, not because of a typo. A test that passes immediately
   tests nothing - fix the test.
3. GREEN - write the smallest code that makes it pass. No extra
   features, no options nobody asked for.
4. Run the test. Watch it pass. Run the whole suite - everything else
   stays green. Output clean, no warnings.
5. Reached green by hardcoding or guessing? Add one test with
   different data that forces the real logic.
6. REFACTOR - remove duplication, improve names. Tests stay green.
7. Repeat for the next behavior.

## Rules

- Test failed? Fix the code, not the test.
- Bug fix = first write a failing test that reproduces the bug.
- "Too simple to test" is false. Simple code breaks too.
- "I will add tests after" is false. Tests written after pass
  immediately and prove nothing.
- One behavior per test. An "and" in the test name means split it.
- Hard to test = design problem. Simplify the interface.

## Test craft

- Treat test code as clean code: structure test bodies as `// arrange`,
  `// act`, `// assert`; keep the file readable even without the
  comments; decouple repeated setup into shared helper functions or
  types rather than copy-pasting.
- A required-phrase test over hard-wrapped prose asserts the wrap, not
  the phrase - a golden string that spans a line break fails silently,
  and reading never catches it. Keep asserted phrases short enough to
  survive a manual re-flow, or match against whitespace-collapsed text.

## Done checklist

- Every new function has a test you watched fail first.
- The full suite passes with clean output.
- Self-review the diff as a reviewer would, against the standard of
  record: the three review lenses in
  `flow-reviewing-prs/references/review-lenses.md`.
  - Correctness - trace every failure path; no swallowed errors,
    overly broad catches, or unjustified fallbacks.
  - Tests and contracts - every new behavior maps to a test that
    would fail on regression; behavior assertions, not
    implementation coupling.
  - Craft - comments say why only; precise names; no duplication,
    deep nesting, or mixed responsibilities.
