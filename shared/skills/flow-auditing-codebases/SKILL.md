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
- Docs layouts vary in the wild (leftover directories from other tools,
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
(slug = repository name, or `<repo>-<scope>` when scoped). If
docs/reports/ is not git-excluded, ask the user before touching any
exclude file — the report stays the audit's only write.

Sections: header (repository, head hash, working-tree state verbatim,
date, scope, lens provenance); executive summary with the rating; packet
summary (head, working-tree state in path form, scope counts, lens list —
never the packet verbatim); per-lens verified findings, with unverified
`Minor` findings carrying the "not independently verified" label;
strengths; verification notes (claims that did not verify); follow-ups
table (every Important and Minor maps to fix via flow, backlog entry, or
watch); dispatch log (one line per specialist).

Write the file, then present the executive summary and path. No approval
gate: nothing leaves the machine. Where available, offer both, never
auto-run: persist follow-ups to the weft graph backlog, and invoke
journal-update with the finding counts — its own approval gate covers wording.
