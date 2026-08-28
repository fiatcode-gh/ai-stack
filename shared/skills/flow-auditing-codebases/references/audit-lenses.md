# Codebase audit lenses

Read the shared contract and only the assigned lens. These lenses audit
code; they never edit the audited tree.

## Shared contract

- The audit is read-only. The only write anywhere in the audit is the
  controller's report file. Do not change files, refs, the index, or
  HEAD. Do not install or upgrade dependencies.
- Proving behavior by execution is allowed when it changes nothing in
  the target: mocked input and network, temp files outside the target,
  ephemeral tool environments (for example `uv run --with pytest`), and
  bytecode/cache writes suppressed. Never install into the target.
- State the supplied repository path and head hash in the report. Stop
  on a mismatch.
- Start from the audit packet. Trace the definitions, callers, tests,
  contracts, and project rules needed to prove a finding. Skip
  generated and vendored trees as code.
- Everything is pre-existing. Severity reflects current risk, never
  age. Distinguish systemic patterns from isolated instances.
- Report a pattern once: one finding, all locations, one representative
  example. Never one finding per occurrence.
- Report strengths and Cannot verify items. Do not present a concern as
  a defect without concrete evidence.

Return each finding in this form:

```text
ID: LENS-N
Severity: Critical | Important | Minor
Confidence: 0-100
Location: file:line
Title: concise defect statement
Evidence: violated rule or reproducible failure path
Impact: current risk to correctness, security, or maintenance
Remedy: specific direction, not a full patch
Verification: code traced and command run, or static evidence only
```

`Critical` means security compromise, data loss, outage, destructive
behavior, or broken primary functionality. `Important` means a verified
defect, missing behavioral tests on a critical path, silent failure,
contract break, or architecture violation with concrete risk. `Minor`
is useful cleanup or clarity work.

## Applicability

- General, Tests, Docs and comments, Security posture, and Dead code
  always run.
- Silent failures runs when error-handling code is present.
- Types and contracts runs when a type or schema surface is present.
- Simplicity and clean code runs when non-trivial logic, duplication,
  or nesting is present.
- Dependencies and rot runs when a manifest exists.
- Architecture drift runs when the packet shows layered or multi-module
  structure with real boundaries to judge. Two flat sibling modules in a
  small tool have no boundaries to violate: gate closed.

## General — always

Check project rules conformance first. Then correctness patterns, error
handling posture, edge-case handling, performance, concurrency, and
side effects at module boundaries. Systemic repetition raises severity.

## Tests — always

Map critical paths to behavioral tests that would fail on regression.
No suite at all is `Important`. Check boundaries, negative cases,
errors, async behavior, and contracts; prefer behavior assertions over
implementation coupling. A critical path with no CI enforcement is
`Important`.

## Silent failures — error-handling code present

Trace failure paths. Check swallowed errors, overly broad catches,
unjustified fallbacks, hidden retries, misleading defaults, missing
cleanup, weak diagnostics, and unactionable user errors. Follow the
repository's error contract; do not demand logging where propagation is
correct.

## Types and contracts — type or schema surface present

Check invalid states, encapsulation, construction and mutation
boundaries, serialization, and compatibility. Apply Domain-Driven
Design (DDD) checks only when repository documentation or established
structure proves DDD is in use. Never impose DDD on another
architecture.

## Simplicity and clean code — non-trivial logic present

Check cohesion, precise names, duplication, deep nesting, mixed
responsibilities, needless abstractions, and functions or classes
containing separable concerns. Use no rigid line-count threshold.
Normally grade polish as `Minor`; use `Important` only for a concrete
correctness or maintenance risk. Report where a pattern concentrates
and how far it spreads.

## Docs and comments — always

Code explains what through naming and structure; comments explain why,
invariants, constraints, or non-obvious context. Verify README,
architecture docs, and inline comments against the implementation. Flag
drift, stale text, redundant narration, unnecessary inline comments,
and missing why-context. A docs-versus-tree contradiction recorded in
the packet is a finding here.

## Security posture — always

Check secrets in the tree (cite file:line, redact values), dependency
CVE surface, authentication and authorization handling, input
validation at boundaries, and config hygiene. Distinguish exploitable
paths from theoretical ones.

## Dependencies and rot — manifest present

List outdated, deprecated, or known-vulnerable dependencies from
manifests and lockfiles. Read-only checks only: network CVE lookups and
npm audit-style queries are fine; installs and upgrades are not. Note
abandoned or single-maintainer dependencies as risk.

## Architecture drift — layered or multi-module evident

Check layering violations, dependency cycles, boundary erosion, and
mixed responsibilities at module level. Judge against the structure the
repository actually establishes, never an imported ideal.

## Dead code and cruft — always

Check unused exports and files, orphaned config, commented-out blocks,
and unreferenced scripts. Prove dead with search, not suspicion;
runtime registration and dynamic dispatch are not dead. Normally
`Minor`; `Important` only for concrete maintenance risk.

## Provenance

Re-aimed from the pull request review lenses in
`shared/skills/flow-reviewing-prs/references/review-lenses.md`, whose
split is inspired by Anthropic's `pr-review-toolkit`. This wording is
original and does not copy either upstream.
