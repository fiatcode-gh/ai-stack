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
- Mechanics-only asks (merge, status, a decided approve): the forgejo skill.
- Detect GitHub or Forgejo from the remote. Unsupported or ambiguous: stop.

## Hard gates

- Read [`references/forge-operations.md`](references/forge-operations.md).
- Keep the active checkout untouched; verify the worktree the user names.
- Read no code until worktree `HEAD` equals the forge-reported exact head.
- Specialists are read-only. The controller owns every final judgment.
- Posting needs explicit approval of the exact action, summary, and inline set.

## 1. Build the review packet

1. Verify forge authentication and resolve pull request metadata.
2. Ask the user for the review worktree and verify it, then fetch with pruning,
   fetch the pull head ref, detach and hard-reset to the head, prove equality.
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

For each lens, assess risk and judgment load, then pass the model explicitly:
the harness's model ladder when one is injected, otherwise tiers resolved from
its own model options. COR and higher risk take the stronger model, CRF a
cheaper one; never dispatch above this session's model. Dispatch all applicable
specialists in parallel, blind to one another, each given the absolute
worktree, exact head, packet, Shared contract, and only its lens.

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
report the review URL; invoke `journal-update` (where available) with the
head/action/blocker/follow-up counts — its own gate covers the wording and never
blocks the finished review — then delete the ref and report the worktree as free
to remove. On any pre-publication stop, clean up the same way, and report what
cleanup fails to remove.
