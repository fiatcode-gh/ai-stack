---
name: flow-ldd
description: Use when starting or resuming a multi-story or cross-repo epic - an architect session that decides, specs, hands off, and verifies over a durable ledger that survives context compaction. Trigger when a story needs a spec or a handoff prompt for a separate build session, when a build session's diff comes back for verification, or when the user mentions a ledger, an epic, an architect session, or a build handoff. Not for single-task work that fits one session - use flow-writing-plans instead.
---

# Ledger-driven development

Run a multi-story epic as two separated roles. An **architect session** decides,
specs, hands off, and verifies. **Build sessions** write the code, elsewhere. A
durable **ledger** carries the decisions between them, so the work survives
context compaction and session death.

The architect session writes planning artifacts only.
It never writes production code.

## The loop

Eight phases. Read the named reference before acting in that phase.

| Phase | Do this | Reference |
|---|---|---|
| 1. Re-orient | Always first. Read `ARCHITECT-HANDOFF.md` if it exists — it is the entry point — then the ledger: current RESUME snapshot, status table, decision-log tail, open questions, traps. Then check every open unit's mailbox for unanswered questions and unread reports. The ledger outranks both the handoff and any summary. | `references/architect-handoff.md`, `references/ledger-skeleton.md` |
| 2. Bootstrap | New epic only: create the gitignored ledger home, write the preamble, fill the traps block. | `references/ledger-skeleton.md` |
| 3. Recon | Measure at source; never inherit a number. Read-only agent fan-out belongs here. Close by stating what the recon did not check. | `references/recon-and-spec.md` |
| 4. Spec | Goal, precedent, contracts, the documentation arguments, the test plan with controls, hazards, definition of done. | `references/recon-and-spec.md` |
| 5. Build prompt | The handoff artifact: hygiene checklist, the project's traps verbatim, the mutation table, the must-not list, an evidenced verification block. Dispatch and all conversation run over the unit mailbox, and the worker's harness is the user's choice, asked per dispatch. Read both references before writing the prompt. | `references/build-prompt.md`, flow-mailbox |
| 6. Verify the return | Evidence before report: run the tests, read the diff, then read the report. Check claims with an instrument the worker did not use. | `references/verification-doctrine.md` |
| 7. Record and hand off | Append the decision, update status, regenerate the RESUME snapshot and mark the previous one superseded. | `references/ledger-skeleton.md` |
| 8. Hand the architect session over | Flush the ledger, then regenerate `ARCHITECT-HANDOFF.md` from it. Runs on an event — a wave closing, or the user saying so — never on a context threshold the session cannot measure. | `references/architect-handoff.md` |

## Evidence discipline

The doctrine in `references/verification-doctrine.md` applies in every phase, not
only phase 6. Its recurring failure mode is cheap structural evidence promoted to
a semantic guarantee.

## The ledger is not a backlog

Durable project state belongs in the user's weft graph — the project page,
the cross-project backlog, the durable gotchas. The ledger is a different
thing: decision history and session continuity, living beside the code its
entries cite, never a list of pending work.

**Tracked or not is a per-epic decision, taken at bootstrap** — see the two
modes in `references/ledger-skeleton.md`. Local (gitignored) suits a single
architect. Shared (committed) suits a team in parallel, and with it paths
become repo-relative, the decision log becomes one file per decision, and
ledger edits land on `main` rather than on feature branches.

## The spawn boundary: authorization, not risk

**Architect rule: spawn agents freely for read-only work; never spawn an
agent for work that writes.**

The reason: read-only work needs no permission the user must grant — its
failure mode is a wrong claim, and phase 6 catches those. Writing work needs
what only the user can authorize (sandbox exceptions, signing keys, forge
auth), so an unattended writer stalls on a prompt nobody answers or is waved
through blind — and the write-side hazards compound it: a working-directory
trap that lands a commit in the wrong repository, sibling worktrees that must
not be touched. How mechanical the change is does not move this line.

**What the line does not forbid: driving a session the user created.** The
user's creating the build session is the authorization; the architect never
spawned it — it converses with an already-authorized session through the
unit's mailbox. See the flow-mailbox skill. The cost belongs in the ledger:
authorization becomes per-session rather than per-action, because a
background session acts without prompting. Nor the build session itself:
its per-session authorization covers writer subagents dispatched under
`flow-executing-plans` (complexity decides the mode; `flow-tdd` mandatory).

## The handoff channel

Architect and build sessions converse through a per-unit file mailbox — the
flow-mailbox skill. The architect is the dispatcher, the unit is the channel,
and the mailbox home is the ledger's `handoff/` directory. Both roles follow
that protocol in full. Ledger-bound channel rules — folding a closed mailbox
into `Handoff history`, promoting a correction to a ledger decision — live in
`references/ledger-skeleton.md` and `references/build-prompt.md`.

## Cross-cutting rules

- The architect session writes planning artifacts only — specs, prompts,
  decision records, the ledger. Never production code.
- External writes need the user's explicit approval, per round: pushing, opening
  a pull request, requesting a reviewer, merging, replying to a review thread,
  and anything sent to a stakeholder.

## Composition

Delegate; do not restate. If a skill below is unavailable, the one-line fallback
is enough to proceed.

| Where | Delegate to | Fallback if absent |
|---|---|---|
| Confirming the work against what the user actually wants, before specifying (phase 3 → 4) | `flow-brainstorming` | State your reading of the intent, the forks it implies, and a recommendation — then get a decision before writing any spec. |
| Worktree preparation (phase 5) | `flow-workspace` | Take the worktree path from the user, then put it on the story branch off the named base commit. |
| The handoff channel (phases 5-7) | `flow-mailbox` | — |
| Inside the build prompt | `flow-writing-plans`, then `flow-executing-plans` and `flow-tdd` | Write the plan before any code; then red, green, refactor per unit. |
| The worker's closing self-check | `flow-verification` | Run the commands and quote the output before claiming anything passes. |
| Verifying the return (phase 6) | `references/verification-doctrine.md` | — |

**Why the first row is a standing step, not an exception.** Recon checks the
tracker's claims against the *code*. Nothing in it checks the tracker against the
*user*. An epic, a ticket and an audit are all someone else's statement of intent,
written before anyone looked — so "every claim verified" still leaves open whether
this is the work the user wants, scoped the way they would scope it. Run this
whenever a spec is about to be written from a description you inherited, which is
almost always. What comes back changes what gets specced, and it is cheaper before
the spec than after the build.

Two cautions when it runs here. Its output is a **locked ledger decision** — not a
plan, and not a spec file of its own. And its usual terminal state, handing off to
`flow-writing-plans`, is wrong inside an epic: the next artifact is a story spec, then a
build prompt.

A sibling skill, `flow-handover`, covers one plan handed to one session with one
report. This skill covers an epic of many stories with durable decision history.
Same discipline, different scale — use `flow-handover` for the smaller shape
rather than bootstrapping a ledger for it.
