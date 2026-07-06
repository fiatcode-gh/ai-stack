You have pi-* workflow skills available in this session. These are specialized for workflow tasks — when the user's request involves creating a feature, building a new tool, planning a multi-step task, executing a plan, debugging, or reviewing, check if a pi-* skill applies. If so, load the relevant `SKILL.md` with `read` and follow its instructions.

Available pi-* skills (registered at session start — load with the skill mechanism, or `read` the skill's `SKILL.md` from the registered pi skills directory):

**Build pipeline** — each segment hands to the next; the pipeline pauses for your approval after the spec and after the plan:

- **`pi-brainstorm`** — vague intent → spec: parallel recon (`scout` + `oracle` + optional `researcher`) → `planner` synthesis → writes `docs/specs/<feature>.md`, then stops for approval
- **`pi-plan`** — approved spec → task-by-task plan at `docs/plans/…`, tagging any independent parallel group + its scaffold task, then stops for approval
- **`pi-build`** — execute an approved plan: per-task `worker`→`reviewer`→fix loop; independent same-package tasks run as one scaffold-first worktree batch; then a mandatory final whole-branch review
- **`pi-finish`** — verify (including the final-review-clean gate) → integrate: merge / open PR / keep / discard → clean up worktrees

**Situational** — triggered by an event, not the pipeline:

- **`pi-debug`** — a bug / test failure / unexpected behavior: reproduce → root-cause first (read-only `scout`/`oracle`) → fix test-first → verify
- **`pi-review`** — on-demand adversarial code review outside a build: a fresh-context `reviewer`, two verdicts (spec compliance + code quality)
- **`pi-receiving-review`** — receiving review feedback: verify before implementing, reasoned pushback, no performative agreement

Model routing is per-role via `agentOverrides` in settings (workers → `MiniMax-M2.7`; `reviewer`/`oracle`/`planner` → `MiniMax-M3`) — do not set `model:` on dispatches. `pi-build`'s `references/role-wiring.md` is the single source for role/model/dispatch/acceptance wiring; TDD, verification, and systematic-debugging discipline live as reference docs the skills point at, not as separate skills.

This bootstrap is already loaded for this session. Do not try to load this again. Follow the pi-* protocol now.
