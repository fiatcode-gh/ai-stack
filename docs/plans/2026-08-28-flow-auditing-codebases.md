# Codebase Audit Skill Implementation Plan

> Execute with flow-executing-plans, task by task.

**Goal:** Add the `flow-auditing-codebases` skill: a read-only, lens-dispatched whole-codebase audit that writes a markdown report to `docs/reports/`.
**Spec:** `docs/specs/2026-08-28-flow-auditing-codebases-design.md`

## Global constraints

- Conventional Commits (`feat:`, `test:`, `docs:`, `fix:`).
- Red before green: every structural test change lands before the code it demands, confirmed failing first.
- `SKILL.md` stays at or under 120 lines; frontmatter `name:` matches the directory; description starts with "Use when".
- Forbidden in `SKILL.md`: `TodoWrite`, `Claude Code`, `Skill tool`, `superpowers:`.
- Forbidden in `SKILL.md` and every file under `references/`: `Claude Code`, `logseq/config.edn`, backtick-quoted `Edit` and `Write`, `Edit tool`, `Write tool`, `Skill tool`, `weft:`.
- Every finding reports a pattern once (all locations, one representative example); severity reflects current risk, never age.
- Report path is `docs/reports/YYYY-MM-DD-audit-<slug>.md`; the report is the audit's one permitted write.
- Harness-neutral prose: reference sibling skills by bare name, never through a harness-scoped prefix.

### Task 1: Audit lens reference

**Files:** `shared/skills/flow-auditing-codebases/references/audit-lenses.md` (create)

- [x] Create the directory and write `references/audit-lenses.md` with exactly this content:

````markdown
# Codebase audit lenses

Read the shared contract and only the assigned lens. These lenses audit
code; they never edit the audited tree.

## Shared contract

- The audit is read-only. The only write anywhere in the audit is the
  controller's report file. Do not change files, refs, the index, or
  HEAD. Do not install or upgrade dependencies.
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
- Architecture drift runs when layered or multi-module structure is
  evident from the packet.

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
````

- [x] Run `node tests/skills-content-guard.test.mjs` and confirm the new file passes (no forbidden strings).
- [x] Commit: `git add shared/skills/flow-auditing-codebases && git commit -m "feat(flow): audit lens contract for flow-auditing-codebases"`

### Task 2: Skill body and structural tests (red, then green)

**Files:** `shared/skills/flow-auditing-codebases/SKILL.md` (create), `shared/skills/flow-using-skills/SKILL.md` (modify), `tests/flow-skills.test.mjs` (modify)

- [x] Write the failing test. In `tests/flow-skills.test.mjs`, inside the `EXPECTED` map's `"flow-using-skills"` array, add `"flow-auditing-codebases"` after the `"flow-reviewing-prs"` entry. Then add this new top-level entry after the `"flow-reviewing-prs"` entry of the `EXPECTED` map:

```js
 "flow-auditing-codebases": [
  "codebase at rest",
  "flow-reviewing-prs",
  "flow-debugging",
  "one permitted write",
  "git rev-parse HEAD",
  "docs/reports/",
  "Agent reports are claims",
  "simplicity and clean code",
  "At risk",
  "Needs attention",
  "journal-update",
 ],
```

- [x] Run `node tests/flow-skills.test.mjs`; confirm it fails on `flow-auditing-codebases: SKILL.md exists` and on `flow-using-skills: contains "flow-auditing-codebases"`. (Confirmed: 186/188, exit 1.)
- [x] Add the table row to `shared/skills/flow-using-skills/SKILL.md`, directly after the `flow-reviewing-prs` row, padding the name column to match (26 characters):

```
| flow-auditing-codebases   | The user wants a whole-codebase audit or health check                     |
```

- [x] Write `shared/skills/flow-auditing-codebases/SKILL.md` with exactly this content:

```markdown
---
name: flow-auditing-codebases
description: Use when asked to audit, health-check, or assess a whole codebase or a named area of one; not for pull request reviews or single bugs
---

# Auditing a codebase

Audit a codebase at rest: no diff, no forge, no verdict to post. The
deliverable is a markdown report. This skill reuses flow-reviewing-prs's
machinery (packet, blind parallel lenses, verified synthesis) and swaps
the diff anchors for whole-tree ones.

## Scope guard

- An audit judges a codebase at rest. Pull request review goes to
  flow-reviewing-prs; one bug or test failure goes to flow-debugging;
  the user's own pending changes stay in the implementation workflow.
- Target defaults to the current repository. A named path or named areas
  shrink the scope. Ambiguous target: ask, never guess.
- Docs layouts vary in the wild (docs/superpowers/, leftover docs/flow/,
  or nothing). Treat what exists as evidence; assume nothing.

## Read-only rules

- The audit's one permitted write is the report file. No code edits, no
  ref, index, or HEAD changes, no dependency installs or upgrades.
  Read-only network checks (CVE lookups, npm audit-style queries) are
  fine: they mutate nothing.
- Secrets are cited as file:line with values redacted. The report must
  never become a leak.
- Generated and vendored trees are skipped as code, read only as
  dependency evidence.

## 1. Build the audit packet

1. Record provenance: repository path, `git rev-parse HEAD` (not a git
   repository: say so and continue), date, scope.
2. Read project instructions, README, architecture docs, CI config.
3. Map the tree: layout, entry points, manifests and lockfiles,
   build/run/test commands.
4. Inventory tests: locations, counts, CI invocation. List dependencies
   from manifests.
5. Cheap scans: TODO/FIXME density, config and secrets surfaces (paths
   only, never values).
6. Docs-versus-tree contradictions are findings, not stops: there is no
   governing requirements document to arbitrate.
7. Too large to traverse meaningfully: propose scoping to named areas
   first. Do not start half-blind.

## 2. Select and dispatch lenses

Read references/audit-lenses.md. General always runs; the applicability
rules there gate silent failures, types and contracts,
simplicity and clean code, dependencies and rot, and architecture drift.
Dispatch all applicable specialists in parallel, blind to one another.
Give each the absolute target path, head hash, packet, shared contract,
and only its lens. Choose an explicit model per the session's model
guidance; higher risk gets a stronger model.

One failed specialist gets one retry. A second failure marks the audit
partial. Everything is pre-existing: severity reflects current risk,
never age. Report a pattern once — one finding, all locations, one
representative example.

## 3. Verify and synthesize

Agent reports are claims, not evidence. Read the cited and surrounding
code, check project rules, run targeted tests or diagnostics when they
add proof. Remove unsupported claims; merge duplicates; investigate
conflicts instead of voting.

## 4. Rate the audit

From verified findings only: any verified Critical is At risk; else any
verified Important is Needs attention; else Healthy. A partial audit
labels the report incomplete, names the gap, and still rates from what
verified.

## 5. Write the report

Path: docs/reports/YYYY-MM-DD-audit-<slug>.md in the audited repository
(slug = repository name, or repo-scope when scoped). If docs/reports/ is
not git-excluded, ask the user before touching any exclude file — the
report stays the audit's only write.

Sections: header (repository, head hash, date, scope, lens provenance);
executive summary with the rating; packet snapshot; per-lens verified
findings; strengths; verification notes (claims that did not verify);
follow-ups table (every Important and Minor maps to fix via flow,
backlog entry, or watch); dispatch log.

Write the file, then present the executive summary and path. No approval
gate: nothing leaves the machine. Afterwards offer both, never auto-run:
persist follow-ups to the weft graph backlog, and invoke journal-update
with the finding counts — its own approval gate covers wording.
```

- [x] Run `node tests/flow-skills.test.mjs` and `node tests/skills-content-guard.test.mjs`; both pass. Confirm `SKILL.md` is at or under 120 lines (`wc -l`).
- [x] Commit: `git add shared/skills tests/flow-skills.test.mjs && git commit -m "feat(flow): add flow-auditing-codebases skill"`

> **Deviation, reviewed APPROVED:** the fence above originally hard-wrapped
> "simplicity and clean code" across a line break, so its own EXPECTED phrase
> could never match. The implementer rewrapped that one paragraph in SKILL.md
> (word stream identical); the fence now shows the shipped wrap.
> Lesson: never let a required-phrase test's golden string span a wrapped line.

### Task 3: Full suite

**Files:** none expected; fix fallout if any test outside the two touched files notices the new skill.

- [x] Run `bash tests/run.sh`.
- [x] Fix any fallout the new skill causes elsewhere; rerun until green. (None: 25/25 suites PASS, zero fallout.)
- [x] Commit only if files changed: `git commit -am "fix(flow): flow-auditing-codebases suite fallout"` (skipped — tree was clean of fallout; only progress bookkeeping followed).

### Task 4: Field trial one

**Files:** skill text fixes if the trial exposes gaps; the trial's report lives in the audited repo and is never committed here.

- [x] Pick the smallest suitable fiatcode repository (default: `~/Development/Projects/fiatcode/minimax-api-util`; the user may name another).
- [x] Follow `shared/skills/flow-auditing-codebases/SKILL.md` step by step against that repository, exactly as written. Note every step that is ambiguous, missing, or wrong.
- [x] Fix confirmed gaps in the skill text; rerun `node tests/flow-skills.test.mjs` and `node tests/skills-content-guard.test.mjs` after each change.

  Five corrections applied in commit `1bf8a22`, reviewer-APPROVED: full-status provenance (untracked files are first-class subjects), specialist final message must be the full report, working-tree state in the report header, execution-without-mutation sanctioned in the shared contract, architecture-drift gate requires real boundaries.
  > **Recorded Minor (from review, never loops):** the shared contract's first bullet says the only write "anywhere in the audit" is the report file, which now reads in tension with the sanctioned temp-file/ephemeral-env writes outside the target. Suggested fix: scope bullet 1 to "inside the audited tree" and "the target's dependencies". Same tension pre-exists in SKILL.md Read-only rules.
- [x] Commit only if the skill text changed: `git commit -am "fix(flow): flow-auditing-codebases field-trial corrections"`

### Task 5: Field trial two (stability run)

**Files:** same policy as Task 4.

- [x] If Task 4 changed the skill text, repeat the trial on a different small fiatcode repository and confirm a clean run. If Task 4 needed no changes, Task 4's clean run already marks the skill stable; record that and stop.

  Trial two: `kuwot-api` (Node/TypeScript, 224 LOC, clean tree, no docs dir). Clean run — zero specialist retries (trial one had one), all five corrections performed as designed, no new skill gaps surfaced; one controller packet inference corrected by a lens (not a skill gap). Report: `kuwot-api/docs/reports/2026-08-28-audit-kuwot-api.md`, rating Needs attention (0 Critical, 10 Important), no claim dropped in verification.
- [x] Report stability to the user. The spec's Testing section is then satisfied.

  **Stable** per the spec's two-trial rule (2026-08-28).
