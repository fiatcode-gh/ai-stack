# role-wiring — subagent/model/dispatch reference for the native pi-* skills

**Audience:** the controller (parent pi session) executing `pi-build`, `pi-review`, or `pi-debug`. (Spec/plan authoring in `pi-brainstorm`/`pi-plan` is inline — the controller writes those itself and dispatches no subagent.) Engine: **tintinweb `@tintinweb/pi-subagents`** — the `Agent` tool, custom agents defined as markdown files, per-agent model in frontmatter.

## The two agents

The pipeline uses **two** custom agents, defined once as markdown with YAML frontmatter and discovered automatically:

| Slot | Agent | Where defined | Model (in frontmatter) |
|---|---|---|---|
| Implement one task (TDD, self-review, four-status report) | `worker` | `pi/agents/worker.md` → symlinked to `~/.pi/agent/agents/worker.md` | `minimax/MiniMax-M2.7` |
| Review one change (two verdicts, read-only) | `reviewer` | `pi/agents/reviewer.md` → `~/.pi/agent/agents/reviewer.md` | `minimax/MiniMax-M3` |

The discipline lives in the agent's **system prompt** (the `.md` body): `worker.md` carries TDD / verification / the four-status report; `reviewer.md` carries the two-verdict rubric / do-not-trust-the-report / severity calibration / read-only. So a dispatch supplies only per-task specifics (brief path, cross-task context, report path; for the reviewer also the diff package + Global Constraints), never the discipline.

`pi-brainstorm`'s optional recon can also dispatch tintinweb's built-in read-only **`Explore`** agent for a large/unfamiliar codebase scan — but that's conditional and rare (recon is inline by default).

## Model routing (agent frontmatter — not settings)

Each agent's model is pinned in its own `.md` frontmatter (`model: minimax/MiniMax-M2.7` etc.), fuzzy-resolved with provider fallback. There is **no** `agentOverrides` block and no per-dispatch `model:` as the routing mechanism. The subscription exposes two models: `minimax/MiniMax-M3` (strong reasoning → `reviewer`) and `minimax/MiniMax-M2.7` (cheap generation → `worker`).

**The one deliberate per-dispatch `model:`** is a task escalation: when a `worker` returns `BLOCKED` for want of more reasoning, `pi-build` re-dispatches that one task with `Agent({ …, model: "minimax/MiniMax-M3" })`. That is a targeted override for a stuck task, not a routing change.

## Dispatch idiom (the `Agent` tool)

- **Sequential / foreground** (the per-task loop): `Agent({ subagent_type, description, prompt })` — blocks until the child returns, which is what you want when your only next step is to consume its result. A fresh `Agent` has no memory of the conversation, so the `prompt` must be self-contained (hand paths, not pasted content).
- **Parallel** (a plan-tagged independent group): issue **one `Agent` call per task in a single message**, each with `run_in_background: true` and `isolation: "worktree"`. Background calls run concurrently (queue cap default 4); foreground calls run one at a time, so a single foreground call per task would serialize them. Then `get_subagent_result({ agent_id, wait: true })` per child to join.
- **Worktree reintegration:** an `isolation: "worktree"` agent runs in an isolated repo copy and, on completion, auto-commits its changes to a branch (returned in its result). After joining, **merge each returned branch** into the working branch (`git merge --no-ff <branch>`). This reintegration step is new vs. the old engine — scaffold-first + independent files keep the merges conflict-free.
- **Mid-run steering:** `steer_subagent({ agent_id, … })` redirects a running background agent; `x` in `/agents` stops one. There is no supervisor/escalation channel — a subagent that needs a decision **returns a status** and the controller acts on it.

## Build gotchas

(Numbers are stable across the pi-* family; the skills cite them. Gaps — 1, 3, 8–11, 13 — were Bailon-engine specifics, retired in the tintinweb migration: per-role `agentOverrides`, acceptance-gate inference, `async`/`tasks[]` batch mechanics, the four-status contract now living in `worker.md`, and the `tasks[]` mis-serialize class that no longer exists.)

2. **The fix slot is the *same* `worker` that wrote the code.** Setting it to anyone else (including the `reviewer`) is a bug — the author holds the context to fix its own work; the reviewer has no write tools by design.
4. **Worktree isolation needs independent buildability.** A worktree branches from HEAD and can't see siblings' in-flight files, so same-compilation-unit work (one package, shared types/init, a shared test helper) won't compile in isolation and the worker stalls. For same-package fan-out, commit a compilable **scaffold** (types + helpers + a zero-value stub per group task) first so every worktree branches green; separate-package groups need no scaffold. Never launch parallel writers without `isolation: "worktree"` — they collide on the shared tree.
5. **Batch workers return a status; they never escalate mid-run.** There is no supervisor to call. A batched brief must carry everything the worker needs to finish; a blocked batch worker returns `BLOCKED`/`DONE_WITH_CONCERNS` and the controller handles it after the join. If a group's tasks likely need a mid-run decision, sequence them instead of batching.
6. **Never pre-judge findings in a review dispatch** — no "treat as Minor," "don't flag X," "the plan chose Y." The reviewer judges the code cold; the controller adjudicates ⚠️ items and plan-conflicts afterward.
7. **The final whole-branch review is mandatory and fires regardless of execution shape** — full loop, inline, or batch. Per-task/self-verification never substitutes; it is the one review that sees the cumulative `MERGE_BASE..HEAD` branch.
12. **File convention.** Extract each task to `.sdd/<plan-stem>-task-<N>-brief.md`; the worker reads the brief (not the plan) and writes its report to `.sdd/<plan-stem>-task-<N>-report.md` itself. The reviewer gets the brief, the report, and a pre-built diff package (`.sdd/review-<base7>..<head7>.diff`) — paths, never pasted content.
14. **Assert pi-* conventions over a repo's legacy artifacts.** A repo may hold plans/specs from another harness that cite foreign skill names or self-label their size/mode ("small, sequential"). Follow the repo's *directory layout* (`docs/plans/`, `docs/specs/`), but not its *contents* for these: (a) emit `pi-*` skill names, never a foreign harness's; (b) re-derive routing from the actual `### Task N` count + parallel-group tags, not a copied self-label; (c) always persist the spec file.
15. **Confirm a parallel group ran complete.** You issue one `Agent` call per group task — after the join, count the results collected against the number launched, and confirm each report file landed and each worktree branch merged. If a spawn you meant to issue is missing (or a child died), re-dispatch it before continuing.

## Discipline references (read by the agents / cited by the skills)

- `tdd.md`, `verification.md`, `testing-anti-patterns.md` — the discipline `worker.md` enforces.
- `implementer-prompt.md`, `task-reviewer-prompt.md`, `code-reviewer.md` — the source templates the agent system prompts were distilled from; kept for provenance and as fuller rubrics.

## Related skills

- `../../pi-brainstorm/SKILL.md` — inline recon → controller writes the spec inline → spec (feeds `pi-plan`).
- `../../pi-plan/SKILL.md` — controller writes the task-by-task plan inline, tags parallel groups (feeds `pi-build`).
- `../SKILL.md` (`pi-build`) — executes the plan via `worker`/`reviewer` dispatches.
- `../../pi-review/SKILL.md`, `../../pi-debug/SKILL.md` — situational `reviewer` / read-only dispatches.

## Maintenance

Add a model or change routing → edit the agent `.md` frontmatter (and re-symlink if new). Add a new agent → create `pi/agents/<name>.md`, symlink into `~/.pi/agent/agents/`, and cite it here. Keep this file and the agent defs in step; don't let the slot table drift from the `.md` files.
