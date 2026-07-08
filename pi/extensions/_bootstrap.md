You have pi-* workflow skills available in this session. These are specialized for workflow tasks — when the user's request involves creating a feature, building a new tool, planning a multi-step task, executing a plan, debugging, or reviewing, check if a pi-* skill applies. If so, load the relevant `SKILL.md` with `read` and follow its instructions.

**A multi-step feature or change runs through the pipeline — `pi-brainstorm` → `pi-plan` → `pi-build` (which dispatches workers + reviewers and runs the final review). Do NOT hand-roll the spec, plan, or build inline as "light ceremony" — that inline shortcut is the exact anti-pattern these skills exist to replace.** How concrete or well-specified the request is does not exempt it: concreteness changes what goes *in* the spec, not *whether* the pipeline runs. "The request is already clear, I'll just build it" is a rationalization — load the skills and follow them.

Available pi-* skills (registered at session start — load with the skill mechanism, or `read` the skill's `SKILL.md` from the registered pi skills directory):

**Build pipeline** — each segment hands to the next; the pipeline pauses for your approval after the spec and after the plan:

- **`pi-brainstorm`** — feature/change work → spec (whether the request is vague **or already concrete**): light recon (investigate inline; dispatch `scout`/`oracle`/`researcher` only when it pays) → **you write the spec inline and incrementally** at `docs/specs/<feature>.md`, then stops for approval. A concrete, well-specified request still gets a persisted spec — "it's not vague" is not a reason to skip.
- **`pi-plan`** — a feature ready to plan → **you author a task-by-task plan inline** at `docs/plans/…`, tagging any independent parallel group + its scaffold task, then stops for approval. Fires from an approved spec **or directly from a concrete approved request** — a pre-existing formal spec is not required.
- **`pi-build`** — execute an approved plan: per-task `worker`→`reviewer`→fix loop (dispatched via the `Agent` tool); independent same-package tasks run as one scaffold-first worktree batch; then a mandatory final whole-branch review
- **`pi-finish`** — verify (including the final-review-clean gate) → integrate: merge / open PR / keep / discard → clean up worktrees

**Situational** — triggered by an event, not the pipeline:

- **`pi-debug`** — a bug / test failure / unexpected behavior: reproduce → root-cause first (inline, or a read-only `Explore` dispatch) → fix test-first → verify
- **`pi-review`** — on-demand adversarial code review outside a build: a fresh `reviewer` (`Agent` tool), two verdicts (spec compliance + code quality)
- **`pi-receiving-review`** — receiving review feedback: verify before implementing, reasoned pushback, no performative agreement

Subagents run on tintinweb `@tintinweb/pi-subagents` (`Agent` tool). The two agents — `worker` (`MiniMax-M2.7`) and `reviewer` (`MiniMax-M3`) — are defined in `~/.pi/agent/agents/*.md`; their models live in that frontmatter, not on dispatches. Spec/plan authoring is inline (the controller writes them); subagents are used in `pi-build` (and situationally in `pi-review`/`pi-debug`). `pi-build`'s `references/role-wiring.md` is the single source for agent/dispatch wiring; TDD, verification, and systematic-debugging discipline live in the agent definitions + reference docs.

This bootstrap is already loaded for this session. Do not try to load this again. Follow the pi-* protocol now.
