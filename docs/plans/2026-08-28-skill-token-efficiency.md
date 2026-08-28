# Skill token efficiency Implementation Plan

> Execute with flow-executing-plans, task by task.

**Goal:** Cut the token and call cost of flow-reviewing-prs and flow-auditing-codebases by consolidating lenses (6 to 3, 10 to 4), slimming the packet to metadata-only, and tiering verification — with no loss of lens coverage.
**Spec:** `docs/specs/2026-08-28-skill-token-efficiency-design.md`

## Global constraints

- Conventional commits; one commit per task.
- Only these four files change: `shared/skills/flow-reviewing-prs/SKILL.md`, `shared/skills/flow-reviewing-prs/references/review-lenses.md`, `shared/skills/flow-auditing-codebases/SKILL.md`, `shared/skills/flow-auditing-codebases/references/audit-lenses.md`. `shared/skills/flow-receiving-pr-reviews/` is untouched.
- Packet cap: roughly 200 lines, metadata only; never inline the diff or file contents.
- Finding ID prefixes: review COR, TTC, CRF; audit CDH, TTC, DST, SEC.
- Severity definitions and the finding template are carried over verbatim; only the ID line changes.
- The Provenance section at the end of both lens files is preserved.
- Do not trim lens content to shrink files: the savings come from packet slimming and lens consolidation, not from thinner lenses. Lens file size may stay flat or grow slightly; that is expected.
- Every check command below uses `rg` (ripgrep). A count of `0` from `rg -c` means no matches (rg exits 1; that is the expected "fail" signal where noted).

---

### Task 1: Rewrite review-lenses.md to 3 consolidated lenses

**Files:** `shared/skills/flow-reviewing-prs/references/review-lenses.md` (full rewrite)

- [ ] Write the failing check:

```bash
rg -c '^## (Correctness \(COR\)|Tests and contracts \(TTC\)|Craft \(CRF\))' shared/skills/flow-reviewing-prs/references/review-lenses.md
```

Expected before the edit: no output, exit 1 (the new headings do not exist yet).

- [ ] Run it, confirm it fails (exit 1).

- [ ] Replace the entire file with:

````markdown
# Pull request review lenses

Read the Shared contract and only the assigned lens. These lenses review code;
they never edit the contributor's branch.

## Shared contract

- Review is read-only. Confirm `pwd` equals the supplied review worktree before
  reading code. Do not change files, refs, the index, or `HEAD`.
- State the supplied head object identifier in the report. Stop on a mismatch.
- The packet is metadata only. Fetch your own diff with the scoping recipe in
  your lens, then read only the surrounding definitions, callers, tests,
  contracts, and project rules needed to prove a finding. If you cannot
  determine your diff scope, stop and report instead of guessing the base.
- Existing review comments are context, not truth. Do not repeat a resolved or
  duplicate finding.
- Report strengths and `Cannot verify` items. Do not present a concern as a
  defect without concrete evidence.

Return each finding in this form:

```text
ID: <PREFIX>-N
Severity: Critical | Important | Minor
Confidence: 0-100
Location: file:line
Title: concise defect statement
Evidence: violated rule or reproducible failure path
Impact: user, correctness, security, or maintenance consequence
Remedy: specific direction, not a full patch
Verification: code traced and command run, or static evidence only
```

`<PREFIX>` is the lens prefix from the Applicability section: COR, TTC, or CRF.

`Critical` means security compromise, data loss, outage, destructive behavior,
or broken primary functionality. `Important` means a verified defect,
requirement miss, regression, missing behavioral test, silent failure, contract
break, or architecture violation with concrete risk. `Minor` is useful
non-blocking cleanup or clarity work.

## Applicability

- Correctness (COR) always runs.
- Tests and contracts (TTC) runs for new executable code, changed behavior,
  fixes, migrations, validation, test changes, or changed type and schema
  surfaces.
- Craft (CRF) runs for changed documentation or comments, non-trivial logic,
  abstractions, cross-module refactors, nesting, duplication, or mixed
  responsibilities.

## Correctness (COR) — always

Scope recipe: run `git diff --stat <base>...<head>` for the shape of the
change, then read the full diff of the packet's risk-map files and logic
directories before tracing outward.

Check requirements and project rules first. Then correctness, regressions,
edge cases, compatibility, architecture, security, performance, concurrency,
and unintended side effects. Trace every changed failure path: swallowed
errors, overly broad catches, unjustified fallbacks, hidden retries,
misleading defaults, missing cleanup, weak diagnostics, and unactionable user
errors. Follow the repository's error contract; do not demand logging where
propagation is correct. Distinguish changed defects from pre-existing code.

## Tests and contracts (TTC) — conditional

Scope recipe: diff the test files plus the behavior-carrying files; read
changed type or schema surfaces only.

Map every new executable code or changed behavior to a new or existing
behavioral test that would fail on regression. Name the exact existing test
when it supplies coverage. No proven coverage is `Important`.

Check boundaries, negative cases, errors, async behavior, integrations, and
contracts. Prefer behavior assertions over implementation coupling. Do not
infer test-first chronology from combined commits; report a Test-Driven
Development (TDD) process violation only when history proves it.

Check invalid states, encapsulation, construction and mutation boundaries,
serialization, and compatibility. Apply Domain-Driven Design (DDD) checks
only when repository documentation or established structure proves DDD is in
use. Then check dependency direction, aggregate boundaries, domain purity,
repository placement, and ubiquitous language. Never impose DDD on another
architecture.

## Craft (CRF) — conditional

Scope recipe: read the full diff once; trace structure only where a finding
needs proof.

Verify comments against the implementation. Code explains what through naming
and structure; comments explain why, invariants, constraints, or non-obvious
context. Flag stale or misleading text, redundant narration, temporary
claims, and unnecessary inline comments.

Check cohesion, precise names, duplication, deep nesting, mixed
responsibilities, needless abstractions, and functions or classes containing
separable concerns. Use no rigid line-count threshold. Normally grade polish
as `Minor`; use `Important` only for a concrete correctness or maintenance
risk.

## Provenance

The lens split is inspired by Anthropic's `pr-review-toolkit` at upstream
commit `8a8e81d098cbd0fae4ee5b9c853542945fe87016`. This wording is original
and does not copy the upstream prompts.
````

- [ ] Run the checks, confirm they pass:

```bash
rg -c '^## (Correctness \(COR\)|Tests and contracts \(TTC\)|Craft \(CRF\))' shared/skills/flow-reviewing-prs/references/review-lenses.md   # 3
rg -n '^## (General|Silent failures|Comments|Types|Simplicity)' shared/skills/flow-reviewing-prs/references/review-lenses.md                 # no output, exit 1
rg -c 'Provenance' shared/skills/flow-reviewing-prs/references/review-lenses.md                                                           # 1
```

- [ ] Commit:

```bash
git add shared/skills/flow-reviewing-prs/references/review-lenses.md
git commit -m "refactor(flow): consolidate review lenses to COR/TTC/CRF with per-lens diff scoping"
```

---

### Task 2: Rewrite flow-reviewing-prs SKILL.md (packet, dispatch, verification, re-review, report)

**Files:** `shared/skills/flow-reviewing-prs/SKILL.md` (full rewrite)

- [ ] Write the failing check:

```bash
rg -c 'roughly 200 lines' shared/skills/flow-reviewing-prs/SKILL.md
```

Expected before the edit: no output, exit 1.

- [ ] Run it, confirm it fails (exit 1).

- [ ] Replace the entire file with:

````markdown
---
name: flow-reviewing-prs
description: Use when asked to review or re-review code in an existing pull request on GitHub or Forgejo; not when asked to fetch review feedback on the user's own pull request
---

# Reviewing pull requests

Review as a reviewer. Never modify the contributor's branch.

## Scope guard

- An existing pull request is required. Local pre-pull-request review stays in
  the implementation workflow.
- "Fetch/receive/check the review on our pull request" means forge-status
  retrieval, not this code-review workflow. Read flow-receiving-pr-reviews.
- Detect GitHub or Forgejo from the remote. Unsupported or ambiguous: stop.

## Hard gates

- Read [`references/forge-operations.md`](references/forge-operations.md).
- Keep the active checkout untouched. Use a disposable review worktree.
- Read no code until worktree `HEAD` equals the forge-reported exact head.
- Specialists are read-only. The controller owns every final judgment.
- Posting needs explicit approval of the exact action, summary, and inline set.

## 1. Build the review packet

1. Verify forge authentication and resolve pull request metadata.
2. Fetch with pruning, fetch the pull head ref, create the worktree, hard-reset
   it to the reported head, and prove equality.
3. In that worktree, read project instructions, architecture docs, pull request
   text, linked requirements, commits, checks, and existing review threads.
4. Conflict between requirements? Stop and ask which text governs.
5. Build a metadata-only packet, capped at roughly 200 lines: worktree path,
   base and head hashes, pull request text summary with the governing
   requirement passages quoted, commit list, checks summary, existing review
   threads summary, changed-file list with per-file insertions and deletions
   (`git diff --stat` level, never the diff itself), a risk map naming changed
   files that touch authentication, authorization, secrets, payments,
   destructive operations, migrations, concurrency, or external contracts, and
   test locations. Oversize: list paths instead of quoting and keep only the
   governing requirement passages; specialists fetch the rest themselves.

## Re-review after fixes

Read the current account's latest submitted verdict, reviewed commit, summary,
inline comments, and findings not proven resolved. Forgejo thread resolution is
unknown: recheck every prior finding. Compare that tree to the new head to
verify each fix, even after a force-push. Then review the delta from the
reviewed commit to the new head, with full attention on delta-touched files
and their direct callers; do not re-read the full pull request range.
Ambiguous prior commit: ask, never guess.

## 2. Select and dispatch lenses

Read [`references/review-lenses.md`](references/review-lenses.md). The
Correctness lens (COR) always runs; add Tests and contracts (TTC) and Craft
(CRF) only when their applicability rules match. Every lens carries its own
diff scoping recipe; specialists fetch their own diff from the metadata-only
packet.

For each lens, assess risk and judgment load. Choose an explicit model from
the injected model ladder; COR and higher-risk loads get the stronger model,
CRF may use a cheaper one. Use no fixed provider or model. Dispatch all
applicable specialists in parallel, blind to one another. Give each the
absolute worktree, exact head, packet, Shared contract, and only its lens.

One failed specialist gets one retry; reasoning failure gets a stronger model.
A second failure makes the review incomplete and comment-only.

## 3. Verify and synthesize

Agent reports are claims, not evidence.

- Every `Critical` and `Important`: read the cited and surrounding code, check
  project rules, and run targeted tests or diagnostics when they add proof.
- `Minor` findings: batch spot-check. Verify the ones cheap to check (a single
  `file:line` read) and sample the rest. Label unverified ones "not
  independently verified". Remove or demote to observation any that fail
  verification.

Remove unsupported claims; merge duplicates; investigate conflicts instead of
voting.

## 4. Draft the verdict

- Any verified `Critical` or `Important`: **request changes**.
- No blockers and all configured required checks green: **approve**.
- Incomplete evidence, pending checks, unresolved conflict, or failed lens:
  **comment**.
- A failing required check is `Important`; unavailable required-check evidence
  is comment-only.
- Put every `Minor` item under **Future follow-ups** so the author can fold it
  into this pull request or track it separately.

Always draft one summary with head identifier, scope, verification, strengths,
blockers, clarification needs, follow-ups, and formal action. The packet
appears in the report only as a summary; never paste it verbatim. Add inline
comments only when behavior crosses modules, risk touches authentication,
authorization, secrets, payments, destructive operations, migrations,
concurrency, or external contracts, or the review has at least three
independent `Critical` or `Important` findings. Each must target a changed
line.

Show the exact draft and wait. Declined: post nothing and clean up.

## 5. Publish safely

Immediately query the remote head again. If the head moved, the draft is stale:
post nothing and restart against the new head. Validate every inline anchor,
then use the detected forge's batched review endpoint.

Partial write: report exactly what posted and never retry blindly. Success:
report the review URL, invoke `journal-update` with head/action/blocker/follow-up
counts — its own approval gate covers the journal wording and never blocks the
finished review or the next pull request — then remove the worktree and ref. On
any pre-publication stop, clean up too; report the retained path or ref if
cleanup fails.
````

Note: the former controller-side lines "New executable code or changed behavior without a named new or existing behavioral test is `Important`" and "Apply DDD only where already established" are deliberately dropped here — that content now lives once, in the TTC and CRF lenses.

- [ ] Run the checks, confirm they pass:

```bash
rg -c 'roughly 200 lines|not independently verified|delta from the reviewed commit|never paste it verbatim' shared/skills/flow-reviewing-prs/SKILL.md   # 4
rg -n 'silent failures|Types and DDD|full merge-base-to-head diff' shared/skills/flow-reviewing-prs/SKILL.md                                              # no output, exit 1
rg -cE '\b(COR|TTC|CRF)\b' shared/skills/flow-reviewing-prs/SKILL.md                                                                                      # at least 3
```

- [ ] Commit:

```bash
git add shared/skills/flow-reviewing-prs/SKILL.md
git commit -m "refactor(flow): metadata-only review packet, tiered verification, delta re-reviews"
```

---

### Task 3: Rewrite audit-lenses.md to 4 consolidated lenses with internal guards

**Files:** `shared/skills/flow-auditing-codebases/references/audit-lenses.md` (full rewrite)

- [ ] Write the failing check:

```bash
rg -c '^## (Code health \(CDH\)|Tests and contracts \(TTC\)|Docs and structure \(DST\)|Security and dependencies \(SEC\))' shared/skills/flow-auditing-codebases/references/audit-lenses.md
```

Expected before the edit: no output, exit 1.

- [ ] Run it, confirm it fails (exit 1).

- [ ] Replace the entire file with:

````markdown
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
- The packet is metadata. Run your own scoped scans with the recipe in
  your lens, then trace the definitions, callers, tests, contracts, and
  project rules needed to prove a finding. Skip generated and vendored
  trees as code.
- Everything is pre-existing. Severity reflects current risk, never
  age. Distinguish systemic patterns from isolated instances.
- Report a pattern once: one finding, all locations, one representative
  example. Never one finding per occurrence.
- Report strengths and Cannot verify items. Do not present a concern as
  a defect without concrete evidence.

Return each finding in this form:

```text
ID: <PREFIX>-N
Severity: Critical | Important | Minor
Confidence: 0-100
Location: file:line
Title: concise defect statement
Evidence: violated rule or reproducible failure path
Impact: current risk to correctness, security, or maintenance
Remedy: specific direction, not a full patch
Verification: code traced and command run, or static evidence only
```

`<PREFIX>` is the lens prefix from the Applicability line of your lens:
CDH, TTC, DST, or SEC.

`Critical` means security compromise, data loss, outage, destructive
behavior, or broken primary functionality. `Important` means a verified
defect, missing behavioral tests on a critical path, silent failure,
contract break, or architecture violation with concrete risk. `Minor`
is useful cleanup or clarity work.

## Applicability

All four lenses always run. Where a lens's subject is absent, state that
in one line and move on; never skip the lens. Domain-Driven Design (DDD)
checks apply only where DDD is established.

## Code health (CDH) — always

Scope recipe: from the packet's tree map, sample the largest logic areas
and entry points; search for error-handling patterns (`catch`, `except`,
`fallback`, `retry`, `default`) before tracing failure paths.

Check project rules conformance first. Then correctness patterns,
edge-case handling, performance, concurrency, and side effects at module
boundaries. Trace failure paths: swallowed errors, overly broad catches,
unjustified fallbacks, hidden retries, misleading defaults, missing
cleanup, weak diagnostics, and unactionable user errors; follow the
repository's error contract and do not demand logging where propagation
is correct. Systemic repetition raises severity.

Check cohesion, precise names, duplication, deep nesting, mixed
responsibilities, needless abstractions, and functions or classes
containing separable concerns. Use no rigid line-count threshold.
Normally grade polish as `Minor`; use `Important` only for a concrete
correctness or maintenance risk. Report where a pattern concentrates and
how far it spreads.

Check unused exports and files, orphaned config, commented-out blocks,
and unreferenced scripts. Prove dead with search, not suspicion;
runtime registration and dynamic dispatch are not dead. Normally
`Minor`; `Important` only for concrete maintenance risk.

## Tests and contracts (TTC) — always

Scope recipe: map the packet's critical paths against its test
inventory; open the type and schema surfaces the tree map names.

Map critical paths to behavioral tests that would fail on regression.
No suite at all is `Important`. Check boundaries, negative cases,
errors, async behavior, and contracts; prefer behavior assertions over
implementation coupling. A critical path with no CI enforcement is
`Important`.

If a type or schema surface exists: check invalid states,
encapsulation, construction and mutation boundaries, serialization, and
compatibility. Absent surface: state that in one line.

## Docs and structure (DST) — always

Scope recipe: from the packet's docs inventory, verify README and
architecture docs against the implementation; walk the tree map for
module boundaries.

Code explains what through naming and structure; comments explain why,
invariants, constraints, or non-obvious context. Verify README,
architecture docs, and inline comments against the implementation. Flag
drift, stale text, redundant narration, unnecessary inline comments,
and missing why-context. A docs-versus-tree contradiction recorded in
the packet is a finding here.

If the tree map shows layered or multi-module structure with real
boundaries: check layering violations, dependency cycles, boundary
erosion, and mixed responsibilities at module level, judged against the
structure the repository actually establishes, never an imported ideal.
Two flat sibling modules in a small tool have no boundaries to violate:
say so in one line.

## Security and dependencies (SEC) — always

Scope recipe: scan the packet's config and secrets surfaces (paths
only); search the tree for secret patterns; read the manifests and
lockfiles from the packet's inventory.

Check secrets in the tree (cite file:line, redact values),
authentication and authorization handling, input validation at
boundaries, and config hygiene. Distinguish exploitable paths from
theoretical ones.

If a manifest exists: list outdated, deprecated, or known-vulnerable
dependencies from manifests and lockfiles. Read-only checks only:
network CVE lookups and npm audit-style queries are fine; installs and
upgrades are not. Note abandoned or single-maintainer dependencies as
risk. Absent manifest: state that in one line.

## Provenance

Re-aimed from the consolidated pull request review lenses in
`shared/skills/flow-reviewing-prs/references/review-lenses.md`, whose
split is inspired by Anthropic's `pr-review-toolkit`. This wording is
original and does not copy either upstream.
````

- [ ] Run the checks, confirm they pass:

```bash
rg -c '^## (Code health \(CDH\)|Tests and contracts \(TTC\)|Docs and structure \(DST\)|Security and dependencies \(SEC\))' shared/skills/flow-auditing-codebases/references/audit-lenses.md   # 4
rg -n '^## (General|Silent failures|Types and contracts —|Simplicity|Docs and comments|Security posture|Dependencies and rot|Architecture drift|Dead code)' shared/skills/flow-auditing-codebases/references/audit-lenses.md   # no output, exit 1
rg -c 'Provenance' shared/skills/flow-auditing-codebases/references/audit-lenses.md                                                                                                            # 1
```

- [ ] Commit:

```bash
git add shared/skills/flow-auditing-codebases/references/audit-lenses.md
git commit -m "refactor(flow): consolidate audit lenses to CDH/TTC/DST/SEC with internal guards"
```

---

### Task 4: Rewrite flow-auditing-codebases SKILL.md (packet, dispatch, verification, report)

**Files:** `shared/skills/flow-auditing-codebases/SKILL.md` (full rewrite)

- [ ] Write the failing check:

```bash
rg -c 'roughly 200 lines' shared/skills/flow-auditing-codebases/SKILL.md
```

Expected before the edit: no output, exit 1.

- [ ] Run it, confirm it fails (exit 1).

- [ ] Replace the entire file with:

````markdown
---
name: flow-auditing-codebases
description: Use when asked to audit, health-check, or assess a whole codebase or a named area of one; not for pull request reviews or single bugs
---

# Auditing a codebase

Audit a codebase at rest: no diff, no forge, no verdict to post. The
deliverable is a markdown report. This skill reuses flow-reviewing-prs's
machinery (packet, parallel lenses, verified synthesis) and swaps the diff
anchors for whole-tree ones.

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
   repository: say so and continue), date, scope. Run full `git status` and
   record the working-tree state verbatim — never truncate it; the audit
   target is the tree as it sits, dirty or clean, and untracked source files
   are first-class audit subjects. The verbatim state goes in the report
   header; the specialist packet carries it in path form.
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
8. The packet is metadata only, capped at roughly 200 lines: repository
   path, head hash, working-tree state in path form, scope, tree map,
   entry points, manifests and lockfiles, test inventory, config and
   secrets surfaces (paths only, never values), docs inventory. Never
   inline file contents; each lens names its own on-demand scans.
   Oversize: list paths instead of quoting; specialists fetch the rest
   themselves.

## 2. Select and dispatch lenses

Read references/audit-lenses.md. All four lenses — Code health (CDH),
Tests and contracts (TTC), Docs and structure (DST), and Security and
dependencies (SEC) — always run; their internal guards handle absent
subjects in one line. Each lens carries its own scan recipe; specialists
run their own scoped scans from the metadata-only packet. Dispatch all
four in parallel, blind to one another. Give each the absolute target
path, head hash, packet, shared contract, and only its lens.

Choose an explicit model per the session's model guidance; SEC and
higher-risk loads get a stronger model, DST may use a cheaper one.

One failed specialist gets one retry. A second failure marks the audit
partial. Everything is pre-existing: severity reflects current risk,
never age. Report a pattern once — one finding, all locations, one
representative example.

## 3. Verify and synthesize

Agent reports are claims, not evidence.

- Every `Critical` and `Important`: read the cited and surrounding code,
  check project rules, and run targeted tests or diagnostics when they
  add proof.
- `Minor` findings: batch spot-check. Verify the ones cheap to check (a
  single `file:line` read) and sample the rest. Label unverified ones
  "not independently verified". Remove or demote to observation any that
  fail verification.

Remove unsupported claims; merge duplicates; investigate conflicts
instead of voting.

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

Sections: header (repository, head hash, working-tree state verbatim,
date, scope, lens provenance); executive summary with the rating; packet
summary (head, working-tree state in path form, scope counts, lens list —
never the packet verbatim); per-lens verified findings, with unverified
`Minor` findings carrying the "not independently verified" label;
strengths; verification notes (claims that did not verify); follow-ups
table (every Important and Minor maps to fix via flow, backlog entry, or
watch); dispatch log (one line per specialist).

Write the file, then present the executive summary and path. No approval
gate: nothing leaves the machine. Afterwards offer both, never auto-run:
persist follow-ups to the weft graph backlog, and invoke journal-update
with the finding counts — its own approval gate covers wording.
````

- [ ] Run the checks, confirm they pass:

```bash
rg -c 'roughly 200 lines|not independently verified|never the packet verbatim|in path form' shared/skills/flow-auditing-codebases/SKILL.md   # 4
rg -n 'packet snapshot|silent failures|Types and contracts' shared/skills/flow-auditing-codebases/SKILL.md                                    # no output, exit 1
rg -cE '\b(CDH|TTC|DST|SEC)\b' shared/skills/flow-auditing-codebases/SKILL.md                                                                 # at least 4
```

- [ ] Commit:

```bash
git add shared/skills/flow-auditing-codebases/SKILL.md
git commit -m "refactor(flow): metadata-only audit packet, fixed 4-lens dispatch, tiered verification"
```

---

### Task 5: Cross-file consistency sweep

**Files:** none directly; fixes land in the four files above if the sweep finds gaps.

- [ ] Cross-file agreement — lens names in each SKILL.md must equal the reference headings:

```bash
rg -oE '\(COR\)|\(TTC\)|\(CRF\)' shared/skills/flow-reviewing-prs/SKILL.md shared/skills/flow-reviewing-prs/references/review-lenses.md
rg -oE '\(CDH\)|\(TTC\)|\(DST\)|\(SEC\)' shared/skills/flow-auditing-codebases/SKILL.md shared/skills/flow-auditing-codebases/references/audit-lenses.md
```

Both prefixes must appear in both files of their pair. Fix any mismatch.

- [ ] Retired lens headings are gone everywhere:

```bash
rg -n '^## (General|Silent failures|Comments|Types and DDD|Simplicity and clean code|Docs and comments|Security posture|Dependencies and rot|Architecture drift|Dead code)' shared/skills/flow-reviewing-prs/ shared/skills/flow-auditing-codebases/
```

Expected: no output, exit 1.

- [ ] Scope guard — flow-receiving-pr-reviews untouched:

```bash
git diff HEAD~4 --stat -- shared/skills/flow-receiving-pr-reviews/
```

Expected: no output, exit 0 (git diff with no changes exits 0 and prints nothing).

- [ ] Spec coverage — read `docs/specs/2026-08-28-skill-token-efficiency-design.md` section by section against the four edited files. Every design element needs a matching line in a file: lens tables (spec design 1-2), packet contents and cap (3), verification tiers (4), report summary (5), re-review delta (6), model mapping (7). Fix gaps in the affected file, amend nothing — commit fixes as their own commit:

```bash
git add -A shared/skills/
git commit -m "fix(flow): close spec gaps found in the consistency sweep"
```

(Skip this commit if the sweep found nothing to fix.)

- [ ] Final check — no TODO/TBD leaked into the edited files:

```bash
rg -n 'TBD|TODO' shared/skills/flow-reviewing-prs/ shared/skills/flow-auditing-codebases/
```

Expected: no output, exit 1. (Pre-existing TODOs inside audited code are unrelated; this path list covers only the two skill directories.)

---

## Validation after the plan (not a task — happens on real runs)

Field trial, per the spec's validation section: run the next real pull
request review and the next real audit on the new text. Compare token usage
and specialist call counts against the last comparable run of the same
skill, and confirm the same classes of findings still appear. Two clean
field uses mark the change stable.