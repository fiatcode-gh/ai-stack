# sdd-role-mapping — single-source slot/role/model reference for the pi-* workflow skills

**Audience:** the controller (parent pi session) that is executing `pi-sdd`, `pi-plans`, `pi-parallel`, or `pi-review`. Skill authors and reviewers editing those SKILL.md files.
**Owner:** `pi-sdd` owns this file; `pi-plans`, `pi-parallel`, and `pi-review` symlink to it (matching the `journal-update/references/conventions.md` ownership pattern in this ai-stack repo).

## Why this file exists

The pi-* workflow skills replace the upstream generic "Subagent (general-purpose)" workflow-skills template with native `pi-subagents` wiring. pi-subagents has eight first-class roles (`worker`, `reviewer`, `scout`, `oracle`, `researcher`, `planner`, `context-builder`, `delegate`) — each is a separate markdown file with its own system prompt. The pi-* skills are responsible for **dispatching the right role for each SDD slot** and **passing the right `model:` per dispatch**.

Without a single source, every pi-* skill would re-derive the slot→role mapping and the dispatch-shape gotchas, drifting apart over time. This file is that single source. Read it before authoring or running any pi-* skill.

## Slot → role mapping

| SDD slot | Role (pi-subagents builtin) | Why this role | Default model |
|---|---|---|---|
| Plan-level pre-flight (resolve plan/code conflicts before dispatching any worker) | `oracle` | Reads plan + code, flags contradictions — exactly oracle's job | `minimax/MiniMax-M3` |
| Plan-level context gathering (what files exist, where the entry points are) | `scout` | Read-only recon, cheap extraction | `minimax/MiniMax-M2.7` |
| Plan-level external fact-check (lib version, API change, behavior of an external system) | `researcher` | Verifies external sources with citations | `minimax/MiniMax-M2.7` |
| Plan author (decomposes scope into ordered tasks with contracts) | `planner` | Built for plan decomposition | `minimax/MiniMax-M3` |
| **Per-task implementer** | `worker` | Generic implementer role; the TDD/self-review/status contract comes from references/implementer-prompt.md in the dispatch | per task complexity — see ladder below |
| **Per-task reviewer (spec compliance + code quality)** | `reviewer` | Generic review role; the two-verdict contract and calibration come from references/task-reviewer-prompt.md (pi-sdd) / references/code-reviewer.md (pi-review) | `minimax/MiniMax-M3` |
| Per-task fix subagent | `worker` | **Same role as implementer, per upstream SDD invariant** ("same subagent fixes them"). Setting this slot to anything else is a bug. | per fix complexity |
| Controller-side triage when implementer asks before/during implementation ("where is X?", "what calls Y?") | `scout` | Offloads read-only questions from controller context | `minimax/MiniMax-M2.7` |
| Controller-side triage when implementer BLOCKED on an external fact | `researcher` | Cheaper than a re-dispatch with a more capable model | `minimax/MiniMax-M2.7` |
| Controller-side triage when implementer BLOCKED on direction (architecture / scope / approach) | `oracle` | Smart-friend escalation, advisory only — never edits | `minimax/MiniMax-M3` |
| **Final whole-branch code review** | `reviewer` | Built specifically for this pattern | `minimax/MiniMax-M3` |

`planner` and `context-builder` are also listed by `pi-subagents` but are not the right choice here: `planner` is for plan *decomposition* (an upstream-stage role, owned by `pi-plans`), and `context-builder` is for structured-handoff material (overkill at the per-task scale). They earn their place in different workflows, not in the SDD per-task loop.

## Model policy

The user's subscription exposes two models: `minimax/MiniMax-M3` (strong reasoning) and `minimax/MiniMax-M2.7` (cheap extraction). The mapping above is the **default**. Override only when evidence shows the default is wrong on the specific task.

**Heuristic — what earns the strong model:**
- Reasoning density per output token is high (judgments, advice, plans).
- Output volume is low (verdicts, plans, recommendations).
- No cheap feedback loop (the next artifact depends on this one being right).

**Heuristic — what stays on the cheap model:**
- Mechanical / extractive / transcriptive work.
- Output volume is high (research.md, plan.md, code).
- A cheap feedback loop catches errors (tests, build, review).

**Per-task worker model ladder:**
- 1–2 files, complete spec in the brief, mechanical transcription → `MiniMax-M2.7`.
- Multiple files, integration concerns, prose description of intent → start on `MiniMax-M2.7`, escalate to `MiniMax-M3` if turn count balloons past a reasonable budget or the implementer reports `BLOCKED` on judgment.
- Architectural judgment required (greenfield, restructuring, novel pattern) → `MiniMax-M3` from the start.

**Per-reviewer model ladder:**
- Small mechanical diff (single file, well-tested, complete spec) → `MiniMax-M2.7`.
- Subtle review needed (concurrency, security, contracts, cross-cutting changes) → `MiniMax-M3`.
- Whole-branch review at the end → `MiniMax-M3` always.

`MiniMax-M3` is the default for reviewer dispatches because review is judgment-heavy and short-output. Downgrading to `MiniMax-M2.7` saves cost but loses adversarial rigor; only do it on small mechanical diffs.

## Dispatch-shape gotchas

These rules apply to every `subagent(...)` call any pi-* skill issues. Wrong on any of them = silent failures or wasted cost.

1. **Always pass `model:` explicitly.** Omitted `model:` inherits the parent's session model, which is usually the most capable and most expensive — silently defeating cost discipline. The default in the table above is the floor; the right answer is the table's value for that slot.

2. **Always pass `context: "fresh"` on `reviewer` dispatches.** Reviewers need zero parent history to give clean adversarial verdicts. The `reviewer` builtin's default context is `fresh`, but explicit is safer when the call originates from a controller session with project context.

3. **The fix subagent slot always uses `worker`.** Per upstream SDD invariant ("same subagent fixes them"). Setting `fix` to anything else — including `reviewer` — is a bug.

4. **Use file handoff for large artifacts.** The implementer's report and the reviewer's diff package can both be large; passing them through `output: "<file>"` + `outputMode: "file-only"` keeps the controller's context clean. Concatenate them into parent context only if explicitly needed.

5. **Name report files after brief files.** Convention: `.sdd/<plan-stem>-task-<N>-brief.md` (input) → `.sdd/<plan-stem>-task-<N>-report.md` (output). Reviewers find the report by convention.

6. **Match dispatch mode to work shape — `async` only buys something when the parent has *other work* while children run.** Two orthogonal axes; don't conflate them: **concurrency** comes from a `tasks: [...]` *batch* (its tasks run at once regardless of the async flag), while **async** only controls whether the parent detaches (keeps working / gets notified) vs. blocks. So use `async: false` (foreground) whenever the parent's only next step is to consume the child(ren)'s result — that covers a sequential single dispatch (`pi-sdd`'s per-task loop, `pi-plans`' planner, `pi-brainstorming`'s synthesis planner) **and** a parallel batch the parent waits on in full (recon fan-out, a parallel task group). You block-wait either way, so async there buys no latency — it only adds the live async-widget redraw cost (a measured source of TUI lag) and orchestration surface. Reach for `async: true` only when the parent genuinely has independent work to do while a child runs (rare in these workflows). `async: false` is also the pi-subagents default (gotcha 11). **Acceptance interaction:** a *writer* dispatch infers its gate from this — async writers infer `reviewed`, sync writers infer the lighter `checked` (see gotcha 12).

7. **Implementer status uses the four-status protocol.** `DONE`, `DONE_WITH_CONCERNS`, `NEEDS_CONTEXT`, `BLOCKED`. See `pi-sdd` for per-status handling.

8. **Never dispatch multiple writer subagents in parallel on the same worktree** — they collide on shared files. Isolate with `worktree: true` or sequence. **But worktree isolation only works when each unit is independently *buildable*:** a worktree branches from HEAD and can't see siblings' in-flight files, so same-compilation-unit work (files in one Go package, a shared `types`/init, a shared test helper) won't compile in isolation and the worker stalls/blocks. For same-package fan-out, commit a compilable scaffold (types + helpers + stubs) first so every worktree branches green, then fan out; otherwise sequence. See `pi-parallel`'s worktree-isolation precondition. (Root-caused from Test F.)

9. **Never pre-judge reviewer findings in dispatch prompts.** No "treat this as Minor at most," "do not flag X," "the plan chose Y." That overrides the reviewer's judgment and is a hallmark of pre-judging (per upstream's calibration guidance). Let the reviewer raise what they raise; adjudicate in the review loop.

10. **Dispatching from a skill ≠ running a skill.** This file's gotchas apply when the **controller** (the parent session invoking a pi-* skill) calls `subagent(...)`. The pi-* skills themselves are workflow instructions, not agents — they don't run themselves.

11. **pi-subagents defaults: `worktree: false`, `async: false`** — both must be set explicitly when needed.

12. **Pin `acceptance` on doc-authoring dispatches — `async` writers auto-infer a *code-task* gate.** pi-subagents infers an acceptance policy per dispatch: read-only `reviewer`/`scout` tasks get lightweight attestation, but **async/writer contexts infer a `reviewed` gate** that injects a code-task acceptance contract (required evidence: `changed-files`, `tests-added`, `commands-run`, `no-staged-files`, plus a fenced `acceptance-report` JSON). That contract is correct for a `worker` writing code — but **wrong for a `planner` authoring a spec or plan**: it contradicts the "this is synthesis, not code" framing, drives the model to chase code evidence (run commands, add tests) instead of writing the doc, and trips the *"completed without making edits for an implementation task"* guard when the file isn't written in-turn → stall → retry → 600s timeout. **Fix:** on any doc-authoring dispatch (`planner` writing a spec/plan, or any non-code writer), pass `acceptance: { level: "none", reason: "doc synthesis, not a code task" }` (use `attested` instead if you want the structured report but not the code-evidence checks). `worker` code dispatches keep whatever gate they infer — `reviewed` when async, `checked` when sync (SDD runs its per-task workers sync per gotcha 6) — both fit a code writer that produces edits + tests, and SDD layers its own per-task `reviewer` on top regardless. (Root-caused from Test E: the plan-authoring planner hung on exactly this.) **`acceptance` is a per-dispatch option only — there is NO `agentOverrides` field for it** (unlike `completionGuard`), so it can't be pinned in `settings.json`; the controller must include it on every doc-authoring dispatch and *may forget* (Test F: the synthesis planner was re-dispatched without it and hit the `reviewed` gate again → had to be interrupted). **Backstop it with sync** (gotcha 6): a sync writer infers `checked`, which a doc author *satisfies* by writing + committing its file — so even if `acceptance:none` gets dropped, sync avoids the hard `reviewed` block. Belt (sync) and suspenders (`acceptance:none`) — keep both on every doc-synthesis dispatch.

13. **Assert pi-* conventions over a target repo's pre-port artifacts.** A repo may already hold plans/specs authored under the *upstream* superpowers (before it was ported to pi) — they cite `superpowers:executing-plans` / `superpowers:subagent-driven-development` skill names, and often self-describe their own size/mode ("a small, sequential plan"). The controller reads these as "project convention" and mimics them, which silently misroutes the workflow (Test F run 5: a fresh 7-task plan copied a legacy plan's `superpowers:executing-plans` header + "small, sequential" self-label → got routed to inline `pi-executing-plans`, skipping `pi-sdd` and its parallel task group; the spec file was skipped too). Three assertions override any conflicting legacy artifact — the repo's *directory layout* is fine to follow (`docs/superpowers/plans/`, `docs/superpowers/specs/`), but its *contents* are not authoritative for these three: (a) **emit `pi-*` skill names** (`pi-sdd`, `pi-executing-plans`) in plan headers — never copy a legacy plan's `superpowers:*` names; those are dangling in a pi harness. (b) **Re-derive routing from the actual task count**, not from any self-description a copied plan carries — count the `### Task N` headers; 7+ (or any tagged parallel group) → `pi-sdd`, regardless of a "small/sequential" label. (c) **Always persist the spec file** — a prose/inline brainstorm still writes `docs/specs/<feature>.md`; skipping it because a legacy repo went plan-first is a contamination artifact, not a convention. (Root-caused from Test F run 5.)

## Diagnostic commands

- `/subagents-models [name]` — show the runtime-loaded builtin model mapping (or one agent's). Use after editing `agentOverrides` in `settings.json` to verify the merge resolved correctly.
- `/subagents-doctor` — read-only setup diagnostic: discovery, async paths, intercom bridge, runtime paths.

## Cross-references

This file owns the wiring contract. The pi-* skills that consume it:

- [`../SKILL.md`](../SKILL.md) — `pi-sdd` (subagent-driven-development).
- `../../pi-plans/SKILL.md` — planning workflow that produces the input `pi-sdd` consumes.
- `../../pi-parallel/SKILL.md` — independent parallel jobs outside a plan context.
- `../../pi-review/SKILL.md` — focused code review outside the SDD loop.

Doctrine (harness-agnostic discipline skills; cited by name from `pi-sdd` — not role-wired because the discipline is the same on any harness):

- `pi-tdd` — TDD discipline for implementation tasks. Every `pi-sdd` implementer dispatches `worker` with a brief that *requires* this.
- `pi-systematic-debugging` — debug before proposing fixes. The implementer's `BLOCKED` path assumes this discipline.
- `pi-verification-before-completion` — evidence before success claims. The implementer's report contract requires it.

The `[[global-doctrine]]` link (in the user's Logseq/weft graph at `~/Documents/fiat-codex/pages/AI Memory.md`) records the user's "agent-ledger-driven architect workflow" guidance for multi-session plans — `pi-sdd`'s plan-scoped `.sdd/<plan-stem>-progress.md` ledger is the on-disk realization of that.

## Update discipline

When the user's subscription adds a third model, or when `pi-subagents` adds a new builtin role, update this file **first**, then update every SKILL.md that cites it. Do not let the slot→role table diverge across the pi-* family.
