---
name: pi-review
description: Auto-invoke for on-demand adversarial code review outside a build — dispatch a fresh-context reviewer for two verdicts (spec compliance + code quality) with severity-graded findings, on a diff, file, or whole branch. Trigger on "review this", "check my changes". Reads references/code-reviewer.md and references/role-wiring.md for reviewer wiring.
---

# pi-review — standalone adversarial review

> **Load first:** [`references/role-wiring.md`](references/role-wiring.md) — the single source for slot→role, model routing (`agentOverrides`), and dispatch-shape gotchas. This skill names the role and dispatch shape and defers the wiring to that file; it does not restate it. Model routing lives in `agentOverrides`, **not** on dispatch snippets — never carry `model:` as the routing mechanism.

## Your segment

Not a pipeline stage — this is the review dispatch pulled out standalone, for when there's completed work to review and no build loop running it. `pi-build` already does per-task and final-branch review inline (`references/task-reviewer-prompt.md` for per-task, `references/code-reviewer.md` for the final gate); this skill is the same dispatch shape for "review this" outside that loop — a diff, a file, a whole branch, on demand.

## When to use

Completed work, human-triggered: "review this," "check my changes," pre-merge audit, post-bugfix sanity check, a fresh perspective when stuck. Not for reviewing work that isn't done yet, and not a substitute for `pi-build`'s per-task loop (that review is automatic there; don't re-invoke this skill inside it).

## Dispatch

One `reviewer`, `context: "fresh"`, sync (the parent's only next step is to consume the verdict — role-wiring gotcha 3). Compose the `task` from [`references/code-reviewer.md`](references/code-reviewer.md) — that template carries the What-to-Check matrix, calibration, and DO/DON'T rules; the packaged `reviewer` role is generic without it.

Build the diff as a file first — never paste it into the dispatch prompt:

```bash
git diff --stat <BASE>..<HEAD> > /tmp/review.diff
git diff -U10 <BASE>..<HEAD> >> /tmp/review.diff
```

`<BASE>..<HEAD>` picks the scope: a task's pre-commit SHA for a per-task-shaped review, `git merge-base main HEAD` for a whole-branch review (never `main` directly — that pulls in commits the branch didn't make).

```
subagent({ agent: "reviewer", context: "fresh", async: false,
  task: "<code-reviewer.md, filled — points at the diff file and any plan/requirements doc>" })
```

The reviewer returns two verdicts (role-wiring row: per-task reviewer / final whole-branch review both resolve to this contract):

- **Spec Compliance** ✅/❌ (with ⚠️ cannot-verify items alongside, for anything outside the diff's range).
- **Code Quality** — Approved / Needs fixes.

Plus severity-graded findings (Critical / Important / Minor) with file:line evidence, per `references/code-reviewer.md`'s Output Format.

**Never pre-judge findings in the dispatch brief** (role-wiring gotcha 6). No "treat as Minor at most," "don't flag X," "the plan chose Y" — any of those overrides the reviewer's judgment before it forms. State what was built and what it should do; let the reviewer reach its own severity calls.

## Action on feedback

- **Critical / Important** — dispatch the same `worker` that wrote the code (role-wiring gotcha 2: fix slot is always `worker`, never `reviewer`) with the findings as scoped input, no new scope. Re-review after.
- **Minor** — log it; don't spin up a fix wave for nice-to-haves.
- **A finding that conflicts with the plan's text** — that's not the reviewer's call or yours. Surface finding + plan text to the human and ask which governs.

## Never

- Skip review because the change looks small — blast radius, not line count, is the gate.
- Paste a diff into the dispatch prompt. File handoff only.
- Omit `context: "fresh"` on the reviewer dispatch.
- Pre-judge findings in the brief.
- Treat a Critical or Important finding as optional.

## Provenance

Methodology adapted from `github.com/obra/superpowers`; the native pi-subagents wiring lives in [`references/role-wiring.md`](references/role-wiring.md), owned by `pi-build`. Review content in [`references/code-reviewer.md`](references/code-reviewer.md), also owned by `pi-build`.
