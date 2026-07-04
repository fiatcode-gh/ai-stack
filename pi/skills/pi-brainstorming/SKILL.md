---
name: pi-brainstorming
description: "AUTO-INVOKE before any creative work — when the user wants to add a feature, build a new tool, design a new component, change behavior, or has a vague intent with unexplored design space. Dispatches `scout` (codebase recon), `oracle` (challenge assumptions), `researcher` (external facts), and `planner` (synthesize spec) to `<repo>/docs/specs/<feature>.md` for handoff to `pi-plans`. Do NOT explore the codebase directly (`ls`, `git log`, `cat README.md`) — that's scout's job. Skip when a spec already exists, intent is a one-line fix, or prose conversation is sufficient."
---

# pi-brainstorming

> **Harness:** pi-only. The brainstorming methodology is the upstream `brainstorming` pattern; the dispatch shape (multi-perspective parallel reconnaissance → planner synthesis) is the pi-subagents-native variant. Pi's role set (`scout`, `oracle`, `researcher`, `planner`) maps naturally to "recon the codebase / challenge assumptions / pull external facts / synthesize spec" — which is exactly the brainstorming shape. Upstream's generic `Subagent (general-purpose)` template cannot dispatch these roles by name; this skill wires the right role to each step.
>
> **Load first:** [`references/sdd-role-mapping.md`](references/sdd-role-mapping.md) — single source for the roles and dispatch gotchas used in this skill.

## What this is

Bridges **intent → spec**. Distinct from `pi-plans` (which takes a spec → produces a plan). The work pi-brainstorming does:

1. **Recon** what's in the codebase that already touches this area (`scout`)
2. **Pressure-test** the user's stated assumptions (`oracle`)
3. **Pull external facts** when there are unknowns (`researcher` — conditional)
4. **Synthesize** recon + challenges + external facts into a structured spec (`planner`)

The output is a durable spec file the user (or `pi-plans`) can read.

## When to use

Trigger pi-brainstorming when:

- **User arrives with intent, no spec.** "I want to add X," "let's build Y," "explore Z."
- **Intent is fuzzy enough that prose confirmation isn't enough.** Multiple trade-offs need surfacing before commitment.
- **Design space has obvious alternatives** that the user should know about before committing.
- **User says so explicitly.** "Brainstorm this," "think through X," "what would it take to..."

## When NOT to use

Skip pi-brainstorming when:

- **User already has a spec file.** Drop into `pi-plans` directly.
- **Intent is a one-line bug fix or trivial change.** Prose conversation is sufficient.
- **Prose conversation has already converged.** If you've already discussed the design in chat and the user agrees, author the spec yourself (no `planner` dispatch) and move to `pi-plans`. "Inline" waives the *planner dispatch* — it does **not** waive the spec *file*: still persist `docs/specs/<feature>.md` (gotcha 13). The only case that skips the file is a genuine one-line fix (next bullet).
- **User wants direct execution.** If they say "just build it" and have a clear picture, defer to `pi-plans` + `pi-sdd` (complex) or `pi-executing-plans` (simple).

The upstream `brainstorming` skill triggers on every "creative work" turn; this pi variant is more selective. Per the user's standing preference (prose-first discussion, scope multiple-choice only after opinionated read), small ideas stay in prose; structured exploration is reserved for non-trivial design spaces.

**Override clause:** if the user *explicitly invokes* brainstorming ("let's brainstorm it", "brainstorm this", "run pi-brainstorming on this"), honor the instruction regardless of size. Explicit invocation is an override of the small-task heuristic — the user is asking for the structured exploration even though it may feel ceremonious. Loaded 2026-07-01 after Test B observed the controller skipping the orchestration for small-but-explicitly-requested changes.

## The brainstorming shape

Two-pass orchestration: parallel recon, then sequential synthesis.

### Pass 1 — parallel reconnaissance

```javascript
// Dispatch three roles concurrently. Concurrency 3 is fine; each subagent
// is independent and there's no shared state between them.
subagent({
  tasks: [
    {
      agent: "scout",
      task: "Recon codebase: does this feature/concept already exist? " +
            "What patterns does the codebase use? Where would this fit? " +
            "Return a structured summary: existing related code, naming " +
            "conventions, integration points.",
      context: "fresh",
      async: false,
      model: "minimax/MiniMax-M2.7",
    },
    {
      agent: "oracle",
      task: "Challenge the user's stated assumptions about this intent. " +
            "Surface contradictions, unstated constraints, hidden dependencies. " +
            "Return a structured list: assumption / counter-evidence / implication.",
      context: "fresh",
      async: false,
      model: "minimax/MiniMax-M3",
    },
    {
      agent: "researcher",
      task: "Pull external facts: library docs, prior art, ecosystem state, " +
            "version compatibility. (Skip only if the design names no external " +
            "library/API/tool/version — NOT merely because there's no codebase to recon.) " +
            "Return a structured list: fact / source / relevance.",
      context: "fresh",
      async: false,
      model: "minimax/MiniMax-M2.7",
    }
  ]
})
```

**External-fact verification is a separate axis from codebase recon — don't skip it when you skip recon.** Whether the `researcher` runs is gated on whether the *design* touches external facts (does this library exist? what's its current API? version compatibility? prior art?), **not** on whether scout/oracle ran. Two independent axes:

- **Codebase recon** (`scout`) — skippable on a greenfield repo with nothing to survey.
- **External-fact verification** (`researcher`, or a direct `web_search`/`fetch_content`) — required whenever the spec is about to name a specific library, API, tool, or version. Picking `goldmark` over a hand-rolled parser, or `pmezard/go-difflib` for unified diffs, is an external claim — confirm it exists and check its current API before locking it into the spec. **Don't answer library/version questions from training memory.**

If you take the inline/prose path (see "When NOT to use") and skip the subagent pass entirely, you still owe the external-fact check: a quick `web_search` before any external name enters the spec. Inline authoring waives *codebase recon* — never *fact verification*. (The one case to omit research: the design names no external dependencies at all.)

### Pass 2 — sequential synthesis

```javascript
// After all three (or two) recon tasks return, dispatch planner.
// Planner reads the recon outputs and writes the spec file.
subagent({
  agent: "planner",
  context: "fresh", async: false, model: "minimax/MiniMax-M3",   // sync: single dispatch, parent waits for the spec (gotcha 6)
  // Doc authoring, NOT a code task. TWO guards, because the acceptance:none below is
  // controller-applied and easy to drop: (1) async:false → a *sync* writer infers the
  // lighter `checked` gate (satisfiable once the file is written + committed) instead of
  // the blocking `reviewed`; (2) acceptance:none removes the gate entirely. Keep BOTH.
  // See gotcha 12 in references/sdd-role-mapping.md.
  acceptance: { level: "none", reason: "doc synthesis — planner authors a markdown spec, not code" },
  task: "Synthesize the recon + challenges + external facts into a structured " +
        "spec file at <repo>/docs/specs/<feature>.md. Follow the spec structure " +
        "in this skill. Do NOT include a NO-GO verdict unless recon + oracle " +
        "unanimously agree the feature shouldn't be built.",
})
```

The controller reads the recon outputs and passes them as context to the planner dispatch. Planner doesn't re-recon — it synthesizes.

### Why planner for synthesis

The controller has all the inputs but doesn't have the right persona for structured synthesis. Dispatching `planner` makes the synthesis step use the planner's "structure a document" capability — same pattern as `pi-sdd` dispatching `reviewer` (not `worker`) for reviews.

## Spec file output

**Path:** `<repo>/docs/specs/<feature>.md`

Why `docs/specs/` not `docs/plans/`: plans are execution documents that get used and discarded; specs are durable design documents that may be referenced by multiple plans over time (initial build, future iterations, refactors). Different lifecycle.

### Spec structure (default outcome)

```markdown
# Spec: <feature>

## Intent
The user-stated intent, distilled to one paragraph.

## Design space
Alternatives considered, with trade-offs.

## Decision
What we're building (the chosen direction) — or pointer to NO-GO section.

## Constraints
Technical, business, time, scope.

## Open questions
Unresolved items. Can survive across sessions; re-read first thing
in the next brainstorming session.

## References
External facts surfaced during brainstorming: doc links, library
versions, prior art, ecosystem notes.
```

### NO-GO structure (when recon + oracle agree)

Sometimes brainstorming concludes "don't build this" — YAGNI, the existing pattern already handles it, scope is wrong, etc. Surface as a separate outcome:

```markdown
# Spec: <feature> — NO-GO

## Intent
The original intent, distilled.

## Why not
Reasoning from scout + oracle: existing pattern, YAGNI argument,
hidden cost, etc.

## Recommendation
What to do instead (use existing X, defer to Y, narrow scope to Z).
```

The `— NO-GO` suffix makes it grep-able so the user doesn't re-brainstorm. The controller's chat output acknowledges the no-go verdict and does **not** hand off to `pi-plans` — there's no plan to draft.

## Approval gate (hard — before any hand-off)

The spec is a proposal until the user approves it. After planner writes the spec file:

1. Present a compact decision summary in chat: chosen direction, key constraints, rejected alternatives (one line each), open questions.
2. Ask: **"Spec written to `docs/specs/<feature>.md`. Approve to hand off to `pi-plans`, or tell me what to change?"**
3. Wait for explicit approval. Silence, a topic change, or a new instruction is not approval.
4. On requested changes: re-dispatch `planner` with the delta (do not patch the spec inline in the controller), then re-present.
5. Only after approval: hand off to `pi-plans`.

NO-GO specs skip the gate — there is nothing to build; acknowledge the verdict and stop. Explicit user instruction ("write the spec and plan it, don't ask") overrides the gate, same as the existing explicit-invocation override.

## Hand-off to pi-plans

Once the spec file is written and approved at the gate (default outcome), the next step is `pi-plans` reading the spec and decomposing it into a plan. The spec must contain enough information for `pi-plans` to decompose cleanly:

- **Intent** — clear enough that a planner knows what the plan delivers
- **Design space / Decision** — the chosen direction is committed; alternatives are documented but not active
- **Constraints** — anything that affects task boundaries or scope
- **References** — doc links so downstream implementer dispatches can find them

If `pi-plans` reads the spec and finds gaps (missing constraints, vague decision, no references), it should surface them rather than fill them in. The brainstorming step's job is to produce a complete-enough spec; `pi-plans` doesn't add new design — it decomposes what's there.

## Multi-session carry-over

Brainstorming can take more than one session. State preservation:

- **Partial spec survives in `docs/specs/<feature>.md`** with an `## Open questions` section that lists what's still unresolved
- **Next session reads that file first** — don't restart from scratch
- **Open questions section is the re-entry point** — re-read it, address items, mark resolved, repeat
- **Don't leave context only in chat** — write it to the spec file before stopping the session

Compaction-safe by construction: the spec file is on disk; the `## Open questions` section is the durable re-entry.

## Common pitfalls

- **Brainstorming with no intent.** If the user says "let's brainstorm" without specifying what, ask for an intent first. Don't dispatch with no input — scout will wander.
- **Skipping scout for "greenfield" features.** Even when the user thinks they're starting fresh, scout the codebase first. There's almost always adjacent code or naming conventions to respect.
- **Controller synthesizing the spec inline.** Resist the urge to write the spec yourself in the controller. Dispatch planner. The planner persona is what makes synthesis structured rather than ad-hoc.
- **Skipping the no-go option.** If recon + oracle agree the feature shouldn't be built, write the no-go spec. Don't force a positive spec when the design space argues against.
- **Brainstorming what's already a plan.** If a spec exists or the user already wrote design notes, defer to `pi-plans`. Brainstorming on top of an existing spec just creates conflict.
- **Going straight to a plan with no spec file.** Even on the inline/prose path, persist `docs/specs/<feature>.md` before handing to `pi-plans`. Skipping the spec file because the target repo happens to keep only plans (a legacy-artifact habit) drops the durable design record `pi-plans` decomposes from (gotcha 13).

## Diagnostic commands

If the orchestration fails:

- **Re-run scout alone** to verify the recon output is complete (the most common failure is scout returning too thin a recon, which makes oracle and planner confused).
- **Check `/subagents-models`** if any role returns blank or errors — model routing may not have applied.
- **Re-read the spec file** after planner dispatches — if it's missing sections or contradicts itself, the synthesis input was incomplete; rerun with more detailed recon.

## Integration

- **Input:** intent (user-stated, may be vague)
- **Output:** spec file at `<repo>/docs/specs/<feature>.md` (or NO-GO variant)
- **Hand-off:** after user approval at the gate, `pi-plans` reads the spec, produces a plan file at `<repo>/docs/plans/YYYY-MM-DD-<feature>.md`
- **Adjacent:** `pi-executing-plans` or `pi-sdd` then executes the plan

## Provenance

Methodology adapted from `github.com/obra/superpowers`; this skill is ai-stack's pi-subagents-native reimplementation.