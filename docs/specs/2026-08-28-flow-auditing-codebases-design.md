# Codebase Audit Skill Design

**Date:** 2026-08-28
**Status:** Approved
**Skill:** `flow-auditing-codebases`

## Problem

The `flow-*` set judges changes: `flow-reviewing-prs` reviews a pull
request diff against a forge, `flow-debugging` hunts one bug,
`flow-verification` proves fresh edits. Nothing judges a codebase at
rest. A request like "audit this repo" or "health check this codebase"
has no skill: an agent improvises an unstructured sweep, or misfires
`flow-reviewing-prs`, whose every anchor is diff-shaped — a
merge-base range, an exact forge head, a posting verdict. None of
those exist in a whole-codebase assessment.

`flow-reviewing-prs` nevertheless carries the right machinery for
judging code: blind parallel specialists, a controller that verifies
every agent claim before believing it, and a strict finding format.
The audit skill reuses that machinery and swaps the anchors.

## Goals

- One skill that audits a whole codebase, or a named area of one, and
  writes a markdown report file.
- Reuse the proven review shape: read-only discipline, packet-anchored
  parallel lenses, verify-then-synthesize controller.
- Report lands in `docs/reports/`, matching the flow docs convention
  (directories named by content kind, never by skill set).
- Findings route somewhere real: a follow-ups table in the report, with
  an offer to persist them to the weft graph backlog.

## Non-goals

- No per-area fan-out. On a huge repo the user scopes the audit by
  naming areas; the skill proposes that valve instead of building a
  discovery stage.
- No scan-then-verify pipeline. Rejected: weakest specialist context,
  most new machinery.
- No committed-report option. Reports are git-excluded, matching the
  `docs/reports/` doctrine.
- No standalone simplicity lens. Its concerns fold into general and
  dead code to keep the specialist count reasonable.
- No eval harness. Validation is field trials, per the skill-building
  doctrine.
- The audit never edits code. Fixes run through the normal flow
  afterwards.

## Location and registration

- `shared/skills/flow-auditing-codebases/SKILL.md` plus
  `references/audit-lenses.md`. No scripts: no forge, no worktree.
- One row in the `flow-using-skills` table.
- No marketplace changes: flow skills are directory-discovered, and
  `pi/extensions/flow-skills.ts` reads the directory generically.
- No edits to `flow-reviewing-prs`: its scope guard ("an existing pull
  request is required") already excludes audits.

## Architecture

### Scope guard

- An audit judges a codebase at rest: no diff, no forge, no single bug.
  Pull request review goes to `flow-reviewing-prs`; one bug or test
  failure goes to `flow-debugging`; the user's own pending changes stay
  in the implementation workflow, the same boundary the pull request
  skill draws.
- Target defaults to the current repository. A named path or named
  areas shrink the scope. Ambiguous target: ask, never guess.
- Docs layouts vary in the wild (`docs/superpowers/`, leftover
  `docs/flow/`, or nothing at all). Treat whatever exists as evidence;
  never assume the current convention.

### Read-only rules

- One permitted write: the report file. No code edits, no ref, index,
  or HEAD changes, no dependency installs or upgrades — lockfiles must
  not move. Read-only network checks (CVE lookups, `npm audit`-style
  queries) are fine: they mutate nothing.
- Secrets found in the tree are cited as `file:line` with values
  redacted. The report must never become a leak.
- Generated and vendored trees (`node_modules`, `dist`, `vendor`) are
  skipped as code and read only as dependency evidence.

### 1. Build the audit packet

The packet replaces the merge-base diff as the anchor every lens
shares:

1. Record provenance: repository path, `git rev-parse HEAD` (not a git
   repository: say so and continue), date, scope.
2. Read project instructions, README, architecture docs, CI config.
3. Map the tree: directory layout, entry points, manifests and
   lockfiles, build/run/test commands.
4. Inventory tests: locations, rough counts, CI invocation.
5. List dependencies from manifests.
6. Cheap scans: TODO/FIXME density, config and secrets surfaces
   (paths only, never values).
7. Note docs-versus-tree contradictions as packet facts. In an audit
   these are findings, not stops: there is no governing requirements
   document to arbitrate, unlike pull request review, which stops and
   asks.

The tree is too large to traverse meaningfully: propose scoping to
named areas first. Do not start half-blind.

### 2. Select and dispatch lenses

`references/audit-lenses.md` defines nine lenses; applicability rules
gate the conditional four. General always runs. The first five re-aim
pull request review lenses onto the packet anchor; the last four exist
only for audits.

| Lens | Runs when |
| --- | --- |
| General | always |
| Tests | always (no suite is itself a finding) |
| Silent failures | error-handling code present |
| Types and contracts | type/schema surface present; DDD only where established |
| Docs and comments | always |
| Security posture | always |
| Dependencies and rot | a manifest exists |
| Architecture drift | layered or multi-module structure evident |
| Dead code and cruft | always |

Audit-only lens intent:

- Security posture: secrets in tree, dependency CVE surface,
  authentication/authorization handling, input validation at
  boundaries, config hygiene.
- Dependencies and rot: outdated, deprecated, or known-vulnerable
  versions; read-only checks only.
- Architecture drift: layering violations, dependency cycles, boundary
  erosion at module level.
- Dead code and cruft: unused exports and files, orphaned config,
  commented-out blocks.

Dispatch mirrors pull request review: all applicable specialists in
parallel, blind to one another, each receiving the absolute target
path, head hash, packet, shared contract, and only its lens. Model
choice is explicit per the session's model guidance; higher risk gets
a stronger model. One retry per failed specialist; a second failure
marks the audit partial.

Two re-aims inside the lens contract:

- Everything in an audit is pre-existing. Severity reflects current
  risk, never age; pull request review's "distinguish changed defects
  from pre-existing code" becomes "distinguish systemic patterns from
  isolated instances".
- Report a pattern once: one finding, all locations listed, one
  representative example. Never one finding per occurrence.

### 3. Verify and synthesize

Unchanged from pull request review: agent reports are claims, not
evidence. The controller reads the cited and surrounding code, checks
project rules, runs targeted tests or diagnostics where they add proof,
removes unsupported claims, merges duplicates, and investigates
conflicts instead of voting.

### 4. Health assessment

Mechanical, from verified findings only:

- Any verified `Critical`: **At risk**.
- Else any verified `Important`: **Needs attention**.
- Else: **Healthy**.

A partial audit (failed or skipped lens, scoping gap) labels the report
incomplete, names the gap, and still rates from what verified. There is
no approve/request-changes: nothing is being merged.

### 5. Report

Path: `docs/reports/YYYY-MM-DD-audit-<slug>.md` inside the audited
repository, `<slug>` = repository name, or `repo-scope` when scoped.
Reports are git-excluded per doctrine. If `docs/reports/` is not
excluded, ask the user before touching any exclude file — the report
stays the audit's only write.

Sections: header (repository, head hash, date, scope, lens
provenance); executive summary with the rating; packet snapshot;
per-lens verified findings; strengths (audits state assets, not just
defects); verification notes (specialist claims that did not verify);
follow-ups table (every `Important` and `Minor` maps to fix via flow,
backlog entry, or watch); dispatch log (lenses run, skipped with
reason, failed).

Write the file, then present the executive summary and path. No
approval gate: nothing leaves the machine.

Afterwards, offer both, never auto-run: persist follow-ups to the weft
graph backlog, and invoke `journal-update` with the finding counts —
its own approval gate covers wording.

## Changes to existing skills

### flow-using-skills

One row:
`| flow-auditing-codebases | The user wants a whole-codebase audit or health check |`

## Test constraints (binding)

- `tests/flow-skills.test.mjs`: the `EXPECTED` map gains a
  `flow-auditing-codebases` entry; `flow-using-skills`'s list gains the
  new name. `SKILL.md` stays at or under 120 lines, frontmatter `name`
  matches the directory, description starts with "Use when", and the
  strings `TodoWrite`, `Claude Code`, `Skill tool`, `superpowers:` never
  appear.
- `tests/skills-content-guard.test.mjs`: `SKILL.md` and every file
  under `references/` must avoid `Claude Code`, `logseq/config.edn`,
  backtick-quoted `Edit` and `Write`, `Edit tool`, `Write tool`,
  `Skill tool`, `weft:`.
- Build order: extend both tests first and watch them fail (red), write
  the skill (green), then run the full `tests/run.sh`.

## Testing

Per the skill-building rule: light vibe-check plus field trials, no
eval harness.

1. Field trial one: audit a small fiatcode repository end to end; fix
   wording and trigger gaps found.
2. Field trial two: a clean run marks the skill stable.
3. Defer description tuning until a real mis-trigger exists.