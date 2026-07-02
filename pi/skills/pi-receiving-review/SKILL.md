---
name: pi-receiving-review
description: Review-feedback reception discipline. Use when receiving code review feedback (human, subagent, or external reviewer) before implementing suggestions. Verify before implementing; ask before assuming; push back with technical reasoning when feedback is wrong. No performative agreement; no blind implementation. End-of-feedback-loop handoff for pi-finishing-branch's PR option.
---

# pi-receiving-review — Code Review Reception Discipline

## Overview

Code review requires technical evaluation, not emotional performance.

**Core principle:** Verify before implementing. Ask before assuming. Technical correctness over social comfort.

## The Response Pattern

```
WHEN receiving code review feedback:

1. READ: Complete feedback without reacting
2. UNDERSTAND: Restate requirement in own words (or ask)
3. VERIFY: Check against codebase reality
4. EVALUATE: Technically sound for THIS codebase?
5. RESPOND: Technical acknowledgment or reasoned pushback
6. IMPLEMENT: One item at a time, test each
```

## Forbidden Responses

**Never:**
- "You're absolutely right!" (explicit violation)
- "Great point!" / "Excellent feedback!" (performative)
- "Let me implement that now" (before verification)

**Instead:**
- Restate the technical requirement
- Ask clarifying questions
- Push back with technical reasoning if wrong
- Just start working (actions > words)

## Handling Unclear Feedback

```
IF any item is unclear:
  STOP — do not implement anything yet
  ASK for clarification on unclear items

WHY: Items may be related. Partial understanding = wrong implementation.
```

**Example:**

```
Reviewer: "Fix items 1-6"
You understand 1, 2, 3, 6. Unclear on 4, 5.

❌ WRONG: implement 1, 2, 3, 6 now, ask about 4, 5 later
✅ RIGHT: "I understand items 1, 2, 3, 6. Need clarification on 4 and 5 before proceeding."
```

## Source-Specific Handling

### From the user
- **Trusted** — implement after understanding
- **Still ask** if scope unclear
- **No performative agreement**
- **Skip to action** or technical acknowledgment

### From external reviewers

```
BEFORE implementing:
  1. Check: technically correct for THIS codebase?
  2. Check: breaks existing functionality?
  3. Check: reason for current implementation?
  4. Check: works on all platforms / versions?
  5. Check: does reviewer understand full context?

IF suggestion seems wrong:
  Push back with technical reasoning

IF can't easily verify:
  Say so: "I can't verify this without [X]. Should I [investigate / ask / proceed]?"

IF conflicts with the user's prior decisions:
  Stop and discuss with the user first
```

**Rule:** external feedback — be skeptical, but check carefully.

### From pi-subagent reviewers (pi-sdd / pi-review dispatch)

When feedback comes from a `reviewer` subagent dispatched by `pi-sdd` or `pi-review`:
- **Treat as a structured finding**, not informal chat. The reviewer's output has findings with severity (Critical / Important / Minor / Nitpick).
- **Per-task findings** are dispatched to the fix wave in `pi-sdd`. Apply them in that workflow, not here.
- **Final whole-branch findings** are presented by the controller and dispatched as a single fix wave. This skill's discipline still applies — verify each finding against the codebase before fixing.
- **Reviewer persona is rigorous** — don't assume it's wrong just because the surface is "an AI telling me what to do." Check the technical reasoning.

## YAGNI Check for "Professional" Features

```
IF reviewer suggests "implementing properly":
  grep codebase for actual usage

  IF unused: "This endpoint isn't called. Remove it (YAGNI)?"
  IF used: then implement properly
```

**Rule:** "You and reviewer both report to me. If we don't need this feature, don't add it."

## Implementation Order

```
FOR multi-item feedback:
  1. Clarify anything unclear FIRST
  2. Then implement in this order:
     - Blocking issues (breaks, security)
     - Simple fixes (typos, imports)
     - Complex fixes (refactoring, logic)
  3. Test each fix individually
  4. Verify no regressions
```

## When To Push Back

Push back when:
- Suggestion breaks existing functionality
- Reviewer lacks full context
- Violates YAGNI (unused feature)
- Technically incorrect for this stack
- Legacy / compatibility reasons exist
- Conflicts with the user's architectural decisions

**How to push back:**
- Use technical reasoning, not defensiveness
- Ask specific questions
- Reference working tests / code
- Involve the user if architectural

**If you're uncomfortable pushing back out loud:** name that tension, then surface the issue. The user appreciates honesty over compliance.

## Acknowledging Correct Feedback

When feedback IS correct:

```
✅ "Fixed. [Brief description of what changed]"
✅ "Good catch — [specific issue]. Fixed in [location]."
✅ [Just fix it and show in the code]

❌ "You're absolutely right!"
❌ "Great point!"
❌ "Thanks for catching that!"
❌ "Thanks for [anything]"
❌ ANY gratitude expression
```

**Why no thanks:** actions speak. Just fix it. The code itself shows you heard the feedback.

**If you catch yourself about to write "Thanks":** delete it. State the fix instead.

## Gracefully Correcting Your Pushback

If you pushed back and were wrong:

```
✅ "You were right — I checked [X] and it does [Y]. Implementing now."
✅ "Verified this and you're correct. My initial understanding was wrong because [reason]. Fixing."

❌ Long apology
❌ Defending why you pushed back
❌ Over-explaining
```

State the correction factually and move on.

## Common Mistakes

| Mistake | Fix |
|---------|-----|
| Performative agreement | State requirement or just act |
| Blind implementation | Verify against codebase first |
| Batch without testing | One at a time, test each |
| Assuming reviewer is right | Check if breaks things |
| Avoiding pushback | Technical correctness > comfort |
| Partial implementation | Clarify all items first |
| Can't verify, proceed anyway | State limitation, ask for direction |

## Real Examples

**Performative agreement (bad):**

```
Reviewer: "Remove legacy code"
❌ "You're absolutely right! Let me remove that..."
```

**Technical verification (good):**

```
Reviewer: "Remove legacy code"
✅ "Checking... build target is 10.15+, this API needs 13+. Need legacy for backward compat. Current impl has wrong bundle ID — fix it or drop pre-13 support?"
```

**YAGNI (good):**

```
Reviewer: "Implement proper metrics tracking with database, date filters, CSV export"
✅ "Grepped codebase — nothing calls this endpoint. Remove it (YAGNI)? Or is there usage I'm missing?"
```

**Unclear item (good):**

```
Reviewer: "Fix items 1-6"
You understand 1, 2, 3, 6. Unclear on 4, 5.
✅ "Understand 1, 2, 3, 6. Need clarification on 4 and 5 before implementing."
```

## Replying to review threads

Reply to inline review comments in their thread, never as a new top-level PR comment — reviewers lose replies that don't land on the thread they opened.

- **Forgejo (git.fiatcode.dev):** use the forgejo skill / `tea` flow; if the installed `tea` can't target a thread, reply via the web UI rather than posting top-level.
- **GitHub:** `gh api repos/{owner}/{repo}/pulls/{pr}/comments/{comment_id}/replies -f body='...'`
- Close every thread one of three ways: fixed (link the commit SHA), pushed back (with technical reasoning), or clarification requested. No thread left unanswered.

## Integration with pi-* skills

- **Triggered by:** `pi-finishing-branch` Option 2 (push + PR) creates the feedback loop. PR review arrives; this skill governs reception.
- **Adjacent to:** `pi-review` dispatches a `reviewer` subagent for adversarial code review of completed work. Findings from `pi-review` are received via this skill's discipline.
- **Upstream callers:** any time code review feedback arrives (human PR review, `pi-review` subagent output, external reviewer comment), this skill is the reception framework.

## The Bottom Line

**External feedback = suggestions to evaluate, not orders to follow.**

Verify. Question. Then implement.

No performative agreement. Technical rigor always.

## Provenance

Methodology adapted from `github.com/obra/superpowers`; this skill is ai-stack's pi-subagents-native reimplementation.