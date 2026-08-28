# Skill token efficiency: consolidated lenses, slim packet, tiered verification

- Date: 2026-08-28
- Status: approved design, pending implementation plan
- Scope: `shared/skills/flow-reviewing-prs/`, `shared/skills/flow-auditing-codebases/`
- Out of scope: `shared/skills/flow-receiving-pr-reviews/` (untouched this pass)

## Problem

A single run of flow-reviewing-prs or flow-auditing-codebases consumes too many
tokens and too many API calls. Root causes, in order of impact:

1. The packet, including the full merge-base-to-head diff, is copied into every
   specialist prompt. Five applicable lenses means the diff is read five times
   in prompts before any specialist reads a file.
2. Blind parallel specialists each re-read the same changed files from disk.
3. The controller verifies every finding with a full evidence pass, including
   `Minor` findings that never block a merge and never set the rating. That is
   a third read of the same code.
4. The final report embeds the packet snapshot verbatim.
5. A re-review re-examines the full pull request range instead of the delta.

Audits scale worse than reviews: whole-tree scope, up to ten lenses, five to
seven dispatched in practice. Both token spend per call and the number of
parallel calls hurt: the user is hitting rate limits as well as cost.

## Decision

Three changes, applied to both skills, keeping full lens coverage:

1. **Consolidate lenses** — fewer, broader specialists; each merged lens reads
   one coherent kind of evidence. Call count drops from up to 6 (review) and
   5-7 (audit) to 1-3 (review) and exactly 4 (audit).
2. **Slim the packet** — metadata only, capped; diff and file content are
   fetched by specialists on demand, scoped per lens.
3. **Tiered verification** — full evidence passes for `Critical` and
   `Important`; batch spot-checks for `Minor`.

Small trims to `Minor`-finding certainty are accepted. Nothing that can block
a merge or set a rating loses rigor.

## Design

### 1. Review lenses: 6 to 3

| New lens | Merges | Runs |
|---|---|---|
| Correctness (COR) | General + Silent failures | Always |
| Tests and contracts (TTC) | Tests + Types and DDD | Union of the old triggers: new executable code, changed behavior, fixes, migrations, validation, test changes, type or schema surfaces |
| Craft (CRF) | Comments + Simplicity | Union of the old triggers: changed docs or comments, non-trivial logic, duplication, mixed responsibilities |

### 2. Audit lenses: 10 to 4, all dispatched

| New lens | Merges |
|---|---|
| Code health (CDH) | General + Silent failures + Simplicity + Dead code |
| Tests and contracts (TTC) | Tests + Types and contracts |
| Docs and structure (DST) | Docs and comments + Architecture drift |
| Security and dependencies (SEC) | Security posture + Dependencies and rot |

The old per-constituent applicability gates become one-line internal guards
inside each lens, for example: "no manifests present: the dependencies part
states that in one line and moves on" and "apply Domain-Driven Design checks
only where DDD is established". The controller no longer evaluates lens
applicability; the audit call count is deterministic at 4.

### 3. Packet: metadata only

The packet is capped at roughly 200 lines. Contents for a PR review:

- worktree path, base and head hashes
- PR text summary with the governing requirement passages quoted
- commit list, checks summary, existing review threads summary
- changed-file list with per-file insertions and deletions
  (`git diff --stat` level, not the diff itself)
- risk map: changed files whose changes touch authentication, authorization,
  secrets, payments, destructive operations, migrations, concurrency, or
  external contracts
- test locations

Contents for an audit: repository path, head hash, working-tree state in
path form (modified and untracked files listed by path), scope, tree map,
entry points, manifests and lockfiles, test inventory, config and secrets
surfaces (paths only, never values), docs inventory. The working-tree state
is still recorded verbatim, never truncated, in the report header as today;
only the specialist packet carries the path form.

The diff and file contents are no longer in the packet. Each specialist gets
its lens, the packet, the shared contract, and a per-lens scoping recipe:

- COR: changed-file list first, then the full diff on risk files and logic
  directories; traces callers as needed.
- TTC: diff on test files plus behavior-carrying files; reads changed
  type or schema surfaces only.
- CRF: the full diff, read once (previously read up to five times).
- Audit specialists: run their own scoped scans on demand (TODO density,
  secret patterns, layering checks) instead of receiving pre-read content.

Oversize rule: if the metadata alone would exceed the cap, the packet lists
paths and quotes only the governing requirement passages; specialists fetch
the rest themselves. A specialist that cannot determine its diff scope stops
and reports instead of guessing the base.

### 4. Tiered verification

- `Critical` and `Important`: unchanged. Full evidence pass — read the cited
  and surrounding code, check project rules, run targeted tests or
  diagnostics when they add proof.
- `Minor`: batch spot-check. Verify the ones cheap to check (a single
  `file:line` read); sample the rest. Unverified `Minor` findings are labeled
  "not independently verified" in the report. One that fails verification is
  removed or demoted to an observation, never silently kept.

### 5. Report changes

The packet snapshot section becomes a summary: head, working-tree state,
scope counts, lens list. The dispatch log stays as one line per specialist.
All other report sections, severity definitions, and rating rules are
unchanged.

### 6. Re-review delta rule

Verify every prior finding one by one, as today. New code review then covers
the delta from the reviewed commit to the new head, with full attention on
delta-touched files and their direct callers, instead of the full pull
request range. Force-push handling and the ambiguous-commit rule are
unchanged.

### 7. Model mapping

One line per skill: higher-risk lenses (COR; SEC) get the stronger model from
the injected ladder; lower-risk lenses (CRF; DST) may use a cheaper model.
No fixed provider or model is named.

## Error handling

- Specialist retry policy unchanged: one retry, second failure marks the
  review incomplete and comment-only (or the audit partial).
- Oversize packet falls back to path listing (see section 3).
- An unverifiable claim is removed, as today.

## Files changed

- `shared/skills/flow-reviewing-prs/SKILL.md` — dispatch section (3 lenses,
  scoping recipes, packet definition), verification tiers, re-review delta
  rule, report summary rule.
- `shared/skills/flow-reviewing-prs/references/review-lenses.md` — lens
  consolidation, per-lens scoping recipes, updated shared contract ("start
  from the packet and your lens's scoped diff").
- `shared/skills/flow-auditing-codebases/SKILL.md` — packet definition,
  4-lens dispatch, tiered verification, report summary rule.
- `shared/skills/flow-auditing-codebases/references/audit-lenses.md` — lens
  consolidation with internal guards, updated shared contract.
- `tests/flow-reviewing-prs.test.mjs`, `tests/flow-skills.test.mjs` —
  implementation addition (found in the final whole-branch review): the
  repository's contract tests asserted the retired lens contract; they are
  aligned to the consolidated lenses and to wc-style line counting. The
  audit lens prefix pointer wording was also corrected to point at the lens
  heading.

Provenance notes in both lens files are preserved.

## Validation

Validation is structural, contract-test, and field-trial based (the repo
ships dependency-free contract tests under `tests/` that assert skill
content; they were aligned to the consolidated lens contract):

1. Contract tests: `sh tests/run.sh` passes after the change; the test
   assertions verify the new lens headings, the COR dispatch line, the
   Code health lens location of the clean-code guidance, and the 120-line
   cap on the audit SKILL.md.
2. Consistency pass: grep both skill directories for the retired lens names
   (General, Tests, Silent failures, Comments, Types and DDD, Simplicity,
   Docs and comments, Security posture, Dependencies and rot, Architecture
   drift, Dead code as lens headings); SKILL.md and references must agree;
   no dangling references.
3. Field trial: run the next real pull request review and the next audit on
   the new text. Compare token usage and call counts against past runs, and
   confirm the same classes of findings still appear.
4. Two clean field uses mark the change stable.

## Success criteria

- Review runs dispatch 1-3 specialists; audit runs dispatch exactly 4.
- Packets stay within the ~200-line cap; no specialist prompt contains the
  full diff.
- The next review and audit use fewer tokens and fewer specialist calls
  than the last comparable run of the same skill on a similar-size target,
  with the same classes of findings.