---
name: pi-receiving-review
description: Auto-invoke when receiving code-review feedback, before implementing suggestions — verify each point against the code before acting, ask before assuming, push back with reasoning where warranted, no performative agreement. Trigger on "here's the review", incoming PR comments, reviewer findings to address.
---

# pi-receiving-review — code review reception discipline

## Not a dispatch

This skill has no subagent of its own. It doesn't fire a `worker` or a `reviewer` — it governs how *you* behave once review feedback has already arrived, from whatever source produced it (a human, `pi-build`'s per-task or final-branch reviewer, `pi-review`'s standalone dispatch, or an external PR comment). Pure discipline: verify before implementing, ask before assuming, push back with reasoning, no performative agreement.

**Core principle:** technical correctness over social comfort.

## The response pattern

```
WHEN receiving code review feedback:

1. READ: complete feedback without reacting
2. UNDERSTAND: restate the requirement in your own words (or ask)
3. VERIFY: check it against the codebase, not against memory of writing the code
4. EVALUATE: technically sound for THIS codebase?
5. RESPOND: technical acknowledgment or reasoned pushback
6. IMPLEMENT: one item at a time, test each
```

## Forbidden responses

**Never:**
- "You're absolutely right!" (explicit violation)
- "Great point!" / "Excellent feedback!" (performative)
- "Let me implement that now" (before verification)

**Instead:**
- Restate the technical requirement
- Ask clarifying questions
- Push back with technical reasoning if wrong
- Just start working — actions over words

## Handling unclear feedback

```
IF any item is unclear:
  STOP — do not implement anything yet
  ASK for clarification on the unclear items
```

Items may be related. Partial understanding produces a wrong implementation, not a partial-but-correct one.

**Example:**

```
Reviewer: "Fix items 1-6"
You understand 1, 2, 3, 6. Unclear on 4, 5.

WRONG: implement 1, 2, 3, 6 now, ask about 4, 5 later
RIGHT: "I understand items 1, 2, 3, 6. Need clarification on 4 and 5 before proceeding."
```

## Source-specific handling

### From the user

- Trusted — implement after understanding.
- Still ask if scope is unclear.
- No performative agreement; skip straight to action or a terse technical acknowledgment.

### From a dispatched reviewer (`pi-build`'s per-task/final-branch review, or `pi-review`'s standalone dispatch)

Treat this as a structured finding, not informal chat — it carries a verdict (Spec Compliance / Code Quality) and severity-graded findings (Critical / Important / Minor), not a conversational suggestion.

- The reviewer persona is rigorous by design — don't discount a finding just because the surface is "a subagent telling me what to do." Check the technical reasoning underneath it, same as any other feedback.
- Per-task findings inside `pi-build`'s loop go back to the same `worker` that wrote the code — that routing is `pi-build`'s job, not this skill's. What this skill governs is *how you evaluate the finding* before it's acted on: verify it against the diff, don't wave it through because a reviewer said so.
- A finding that conflicts with the plan's own text isn't yours or the reviewer's call to resolve silently — surface finding + plan text to the user and ask which governs.

### From external reviewers (human PR comments, third-party tools)

```
BEFORE implementing:
  1. Is this technically correct for THIS codebase?
  2. Does it break existing functionality?
  3. Is there a reason for the current implementation?
  4. Does it hold across all platforms / versions in use here?
  5. Does the reviewer have full context on why this was built this way?

IF the suggestion seems wrong:
  push back with technical reasoning

IF you can't easily verify it:
  say so — "I can't verify this without [X]. Should I investigate, ask, or proceed?"

IF it conflicts with a prior decision the user made:
  stop and discuss with the user first
```

**Rule:** external feedback is skepticism-first, but checked carefully — not dismissed and not rubber-stamped.

## The YAGNI check on "do it properly" suggestions

```
IF a reviewer suggests "implementing this properly":
  grep the codebase for actual usage

  IF unused: "This isn't called anywhere. Remove it instead (YAGNI)?"
  IF used: implement it properly
```

Reviewer and implementer both answer to the same requirement. If the feature isn't needed, polishing it is the wrong fix.

## Implementation order

```
FOR multi-item feedback:
  1. Clarify anything unclear FIRST — before touching any of it
  2. Then implement in this order:
     - blocking issues (breaks, security)
     - simple fixes (typos, imports)
     - complex fixes (refactoring, logic)
  3. Test each fix individually
  4. Verify no regressions
```

## When to push back

Push back when:
- the suggestion breaks existing functionality
- the reviewer is missing context you have
- it violates YAGNI (an unused feature dressed up as "proper")
- it's technically wrong for this stack
- there's a legacy/compatibility reason the current code is the way it is
- it conflicts with a decision the user already made

**How:**
- technical reasoning, not defensiveness
- specific questions, not vague objection
- reference the actual working code or test that contradicts the suggestion
- escalate to the user if it's architectural

If pushing back out loud feels uncomfortable, that discomfort is not a reason to stay quiet — name the tension, then raise the issue anyway. Compliance that hides a real problem isn't the safe choice.

## Taste vs correctness

Not every finding is a bug. Sort each one before acting on it:

- **Correctness** — a real bug, a broken contract, a missed requirement, something that fails or contradicts the spec. Verify it. If it's real, fix it. Not negotiable.
- **Taste** — a stylistic or preference call with no functional argument behind it (naming, formatting, "I'd structure this differently," a preferred pattern with no failure mode it prevents). Weigh it on its merits. Adopt it if it genuinely improves the code, push back with reasoning if it doesn't, or note it and move on — it is not a defect and does not get silently obeyed just because a reviewer stated it.

The tell: ask "what breaks if I don't do this?" An answer describing a failure, a violated contract, or unmet spec is correctness. An answer that's just "it reads better to me" is taste. Don't dress up taste as correctness to force compliance, and don't wave off correctness as "just a preference" to avoid the work.

## Acknowledging correct feedback

```
"Fixed. [what changed]"
"Good catch — [the issue]. Fixed in [location]."
[just fix it and show the diff]
```

Not:
```
"You're absolutely right!"
"Great point!"
"Thanks for catching that!"
any gratitude expression
```

Actions carry the acknowledgment. If you catch yourself typing "Thanks," delete it and state the fix instead.

## Correcting your own pushback

If you pushed back and turn out to be wrong:

```
"You were right — I checked [X] and it does [Y]. Implementing now."
"Verified this and you're correct. My initial read was wrong because [reason]. Fixing."
```

Not a long apology, not a defense of why you pushed back, not over-explaining. State the correction factually and move on.

## Common mistakes

| Mistake | Fix |
|---|---|
| Performative agreement | State the requirement, or just act |
| Blind implementation | Verify against the codebase first |
| Batch without testing | One item at a time, test each |
| Assuming the reviewer is right | Check whether it actually breaks something |
| Avoiding pushback | Technical correctness beats comfort |
| Partial implementation | Clarify every item first |
| Proceeding when you can't verify | State the limitation, ask for direction |

## Worked examples

**Performative agreement (bad):**
```
Reviewer: "Remove legacy code"
"You're absolutely right! Let me remove that..."
```

**Technical verification (good):**
```
Reviewer: "Remove legacy code"
"Checking... build target is 10.15+, this API needs 13+. Legacy path is load-bearing for
backward compat. The current impl does have the wrong bundle ID though — fix that, or drop
pre-13 support instead?"
```

**YAGNI (good):**
```
Reviewer: "Implement proper metrics tracking with database, date filters, CSV export"
"Grepped the codebase — nothing calls this endpoint. Remove it (YAGNI)? Or is there usage
I'm missing?"
```

**Unclear item (good):**
```
Reviewer: "Fix items 1-6"
"Understand 1, 2, 3, 6. Need clarification on 4 and 5 before implementing."
```

## Replying to review threads

Reply inside the thread a comment opened, never as a new top-level comment — reviewers lose replies that don't land on the thread they started.

- **Forgejo (git.fiatcode.dev):** use the `forgejo` skill's `tea` flow; if the installed `tea` can't target a thread, reply via the web UI rather than posting top-level.
- **GitHub:** `gh api repos/{owner}/{repo}/pulls/{pr}/comments/{comment_id}/replies -f body='...'`
- Close every thread one of three ways: fixed (link the commit SHA), pushed back (with technical reasoning), or clarification requested. No thread left unanswered.

## The bottom line

External feedback is suggestions to evaluate, not orders to follow.

Verify. Question. Then implement.

No performative agreement. Technical rigor, always.

## Provenance

Methodology adapted from `github.com/obra/superpowers`; this is ai-stack's native pi-subagents reimplementation — pure discipline content, no dispatch of its own.
