# Pull request review lenses

Read the Shared contract and only the assigned lens. These lenses review code;
they never edit the contributor's branch.

## Shared contract

- Review is read-only. Confirm `pwd` equals the supplied review worktree before
  reading code. Do not change files, refs, the index, or `HEAD`.
- State the supplied head object identifier in the report. Stop on a mismatch.
- Start at the pull request diff. Trace only the surrounding definitions,
  callers, tests, contracts, and project rules needed to prove a finding.
- Existing review comments are context, not truth. Do not repeat a resolved or
  duplicate finding.
- Report strengths and `Cannot verify` items. Do not present a concern as a
  defect without concrete evidence.

Return each finding in this form:

```text
ID: LENS-N
Severity: Critical | Important | Minor
Confidence: 0-100
Location: file:line
Title: concise defect statement
Evidence: violated rule or reproducible failure path
Impact: user, correctness, security, or maintenance consequence
Remedy: specific direction, not a full patch
Verification: code traced and command run, or static evidence only
```

`Critical` means security compromise, data loss, outage, destructive behavior,
or broken primary functionality. `Important` means a verified defect,
requirement miss, regression, missing behavioral test, silent failure, contract
break, or architecture violation with concrete risk. `Minor` is useful
non-blocking cleanup or clarity work.

## Applicability

- General always runs.
- Tests runs for new executable code, changed behavior, fixes, migrations,
  validation, or test changes.
- Silent failures runs for errors, catches, fallbacks, retries, default-on-error
  behavior, async failures, optional access, or logging changes.
- Comments runs for changed documentation or behavior that may stale nearby
  comments.
- Types and DDD runs for types, schemas, models, validation, state,
  serialization, APIs, or established DDD boundaries.
- Simplicity runs for non-trivial logic, abstractions, cross-module refactors,
  nesting, duplication, or mixed responsibilities.

## General — always

Check requirements and project rules first. Then check correctness, regressions,
edge cases, compatibility, architecture, security, performance, concurrency,
and unintended side effects. Distinguish changed defects from pre-existing code.

## Tests

Map every new executable code or changed behavior to a new or existing
behavioral test that would fail on regression. Name the exact existing test when
it supplies coverage. No proven coverage is `Important`.

Check boundaries, negative cases, errors, async behavior, integrations, and
contracts. Prefer behavior assertions over implementation coupling. Do not
infer test-first chronology from combined commits; report a Test-Driven
Development (TDD) process violation only when history proves it.

## Silent failures

Trace every changed failure path. Check swallowed errors, overly broad catches,
unjustified fallbacks, hidden retries, misleading defaults, missing cleanup,
weak diagnostics, and unactionable user errors. Follow the repository's error
contract; do not demand logging where propagation is correct.

## Comments

Verify comments against the implementation. Code explains what through naming
and structure; comments explain why, invariants, constraints, or non-obvious
context. Flag stale or misleading text, redundant narration, temporary claims,
and unnecessary inline comments.

## Types and DDD

Check invalid states, encapsulation, construction and mutation boundaries,
serialization, and compatibility. Apply Domain-Driven Design (DDD) checks only
when repository documentation or established structure proves DDD is in use.
Then check dependency direction, aggregate boundaries, domain purity,
repository placement, and ubiquitous language. Never impose DDD on another
architecture.

## Simplicity and clean code

Check cohesion, precise names, duplication, deep nesting, mixed
responsibilities, needless abstractions, and functions or classes containing
separable concerns. Use no rigid line-count threshold. Normally grade polish as
`Minor`; use `Important` only for a concrete correctness or maintenance risk.

## Provenance

The lens split is inspired by Anthropic's `pr-review-toolkit` at upstream commit
`8a8e81d098cbd0fae4ee5b9c853542945fe87016`. This wording is original and does
not copy the upstream prompts.
