---
name: flow-receiving-pr-reviews
description: Use when feedback arrives on the user's own pull request on GitHub or Forgejo and has to be triaged, fixed, and answered; not when reviewing another contributor's pull request
---

# Receiving pull request reviews

You are the author. A reviewer's finding is a claim, not a verdict.

## Scope guard

- The authenticated account must be the pull request author. If it is not, read
  flow-reviewing-prs instead.
- Feedback on a local branch with no pull request stays in the implementation
  workflow.
- Mechanics-only forge asks on git.fiatcode.dev (merge, re-request, status)
  belong to the forgejo skill; this workflow triages and answers the
  feedback itself.
- Detect GitHub or Forgejo from the remote. Unsupported or ambiguous: stop.

## Hard gates

- Read [`references/forge-auth.md`](references/forge-auth.md) and
  [`references/author-operations.md`](references/author-operations.md).
- Never reset, force-push, or discard the author's branch. Fetch and compare.
- No file changes before the first gate. No forge writes before the second.
- Every finding gets exactly one disposition. None is dropped.

## 1. Build the feedback packet

Collect four channels: submitted reviews with their inline comments, plain pull
request comments carrying an actionable request, check results on the head, and
bot or linter comments.

Record per finding: source class, the commit it was written against, the thread
or comment identifier, `file:line` where present, and verbatim text.

Source class is `maintainer`, `other human`, `bot`, or `check`. A maintainer
holds merge authority or was formally requested; when the forge cannot prove
merge authority, treat a requested reviewer as one and say so. Source never
decides whether a factual claim is true. It decides authority over judgment
calls and sets triage order. A comment carrying no actionable request is
context, not a finding.

## 2. Re-anchor to the current head

A review is attached to the commit it was written against, and the branch has
usually moved since. Judge nothing against that commit. Compare it to the
current head and mark each finding **still applies**, **already addressed**, or
**obsolete**. The last two still need a reply; neither is dropped.

A local branch that differs from the remote head stops the workflow.

## 3. Triage and classify

A factual claim asserts something checkable: a defect, a missing test, a broken
contract, a regression, a failing check. Evidence settles it. Read the cited
code, trace the path, and run the test or command that proves or refutes it.
Source carries no weight here.

A judgment call asserts a preference no evidence can settle: naming,
decomposition, layout, taste. Authority settles it. Comply with a maintainer by
default, noting real cost once and without argument. A bot's judgment call
carries no authority.

The step 2 marks already addressed and obsolete are themselves terminal. Every
other finding takes one disposition: **fix**, **disproved**, **deferred** with a
named destination, or **needs clarification**. Coupled findings that cannot be
understood separately block together; never implement half a set.

Show the full list with evidence and wait. This is the first gate.

## 4. Fix

Fix through flow-tdd: failing test first, confirm red, implement, confirm green.
One finding or coherent group per commit, so every reply can cite its commit. A
fix no test can drive states why. Re-run the full suite after the last fix and
report the command with its output.

## 5. Reply and re-request

The reply carries the state, because Forgejo exposes no thread identifier and no
thread resolution. Every reply states its disposition and, for a fix, the commit
that carries it. Replies are short plain prose, with no bold-heavy formatting
and no multi-option menus. A disproof states its evidence, never a verdict on
the reviewer.

GitHub replies once per thread, then resolves the threads whose finding was
fixed, accepted as disproved, already addressed, or obsolete — never a
clarification or deferred thread. Forgejo posts one consolidated comment
walking the findings by `file:line`. Both re-request review afterwards.

Show the exact reply text, the resolve set, and the re-request target, then
wait. This is the second gate. Declined: post nothing and report what is unsent.

## Later rounds

Reconstruct the previous round from the user's own prior replies, which the
authenticated account identifies. A reviewer repeating a finding an earlier
round marked disproved has not accepted it: do not repeat the argument, and
escalate to the user with both positions stated. A new finding on older code is
an ordinary new finding.

## When evidence runs out

A finding whose cited location exists in no commit of the pull request is
unlocatable: report it to the user and never guess at it. A failing check that
will not reproduce locally is reported with its output and the reason it could
not be reproduced, never dismissed. Local verification uses existing project
tooling and never mutates dependency manifests; unavailable tooling is reported,
not worked around.

## Publish safely

Query the remote head again immediately before posting. A moved head means the
drafted replies may cite the wrong commits: post nothing and rebuild against the
new head. Partial write: report exactly what posted and never retry blindly.
Success: report each reply URL, then invoke `journal-update` with the pull
request, head, round, and the counts per disposition.
