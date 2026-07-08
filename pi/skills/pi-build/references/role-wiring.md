# role-wiring — single-source role/model/dispatch reference for the native pi-* skills

**Audience:** the controller (parent pi session) executing `pi-build`, `pi-brainstorm`, `pi-plan`, `pi-review`, or `pi-debug`. Skill authors editing those SKILL.md files.
**Owner:** `pi-build` owns this file; `pi-brainstorm`, `pi-plan`, `pi-debug`, and `pi-review` symlink to it, matching the `journal-update/references/conventions.md` ownership pattern in this ai-stack repo.

## Why this file exists

The native pi-* skills are thin workflow segments: each states *what* its segment builds, hands to the next, and stops at the human approval gate — the engine does the orchestrating. `pi-subagents` has eight first-class roles (`worker`, `reviewer`, `scout`, `oracle`, `researcher`, `planner`, `context-builder`, `delegate`), each a separate markdown file with its own system prompt. The skills dispatch **the right role for each pipeline slot**; the right *model* per role is set once in settings, not re-passed per dispatch.

Without a single source, every skill would re-derive the slot→role mapping and the dispatch-shape gotchas, drifting apart over time. This file is that single source. Read it before authoring or running any pi-* skill.

## Model routing (`agentOverrides`)

Model routing is configured **once**, per role, in `~/.pi/agent/settings.json` under `subagents.agentOverrides`. `agentOverrides.example.json` (next to this file) is the version-controlled example to merge into that settings file. Dispatch snippets do **not** carry `model:` as the routing mechanism — the engine resolves each role's model from `agentOverrides` at dispatch time. `worker`'s floor is `MiniMax-M2.7`; per-task escalation to `MiniMax-M3` is a decision `pi-build` makes for a specific stuck/complex task (see the ladder below), not a settings change.

Verify a merge with `/subagents-models` (see Diagnostic commands).

## Slot → role mapping

The **Model** column names the `agentOverrides` role and the tier it resolves to — it is not a per-dispatch value.

| Pipeline slot | Role (`pi-subagents` builtin) | Why this role | Model (via `agentOverrides`) |
|---|---|---|---|
| Pre-flight conflict check (reads plan + code, flags contradictions before any worker runs) | `oracle` | Reads plan + code, flags contradictions — exactly oracle's job | `oracle` → M3 |
| Context gathering (what files exist, where the entry points are) | `scout` | Read-only recon, cheap extraction | `scout` → M2.7 |
| External fact-check (lib version, API change, behavior of an external system) | `researcher` | Verifies external sources with citations | `researcher` → M2.7 |
| Spec / plan authoring | *(inline — no dispatch)* | The controller writes the spec (`pi-brainstorm`) and plan (`pi-plan`) itself, incrementally + self-reviewed; the `planner` role is retired for the pipeline (Report H run 11 / migration D1) | controller (M3) |
| **Per-task implementer** | `worker` | Generic implementer role; the TDD / self-review / status contract comes from `references/implementer-prompt.md` in the dispatch | `worker` → M2.7 floor; `pi-build` escalates per the ladder below |
| **Per-task reviewer (spec compliance + code quality)** | `reviewer` | Generic review role; the two-verdict contract and calibration come from `references/task-reviewer-prompt.md` (`pi-build`) / `references/code-reviewer.md` (`pi-review`) | `reviewer` → M3 |
| Per-task fix subagent | `worker` | **Same role as the implementer** — the subagent that wrote the code fixes it. Setting this slot to anything else is a bug. | `worker` → per fix complexity |
| Controller-side triage when an implementer asks ("where is X?", "what calls Y?") | `scout` | Offloads read-only questions from controller context | `scout` → M2.7 |
| Controller-side triage when an implementer is BLOCKED on an external fact | `researcher` | Cheaper than a re-dispatch with a more capable model | `researcher` → M2.7 |
| Controller-side triage when an implementer is BLOCKED on direction (architecture / scope / approach) | `oracle` | Smart-friend escalation, advisory only — never edits | `oracle` → M3 |
| **Final whole-branch code review** | `reviewer` | Built specifically for this pattern | `reviewer` → M3 |

`context-builder` and `delegate` are the two remaining builtins. They are not wired into a current pipeline slot: `context-builder` produces structured-handoff material (overkill at the per-task scale) and `delegate` is a generic pass-through. They earn their place if a future workflow needs them; the pipeline above does not.

## Model policy

The user's subscription exposes two models: `minimax/MiniMax-M3` (strong reasoning) and `minimax/MiniMax-M2.7` (cheap extraction). `agentOverrides` above encodes the **default** per role. Override only when evidence shows the default is wrong on a specific task — for `worker`, that override is the escalation `pi-build` performs, not a settings edit.

**Heuristic — what earns the strong model:**
- Reasoning density per output token is high (judgments, advice, plans).
- Output volume is low (verdicts, plans, recommendations).
- No cheap feedback loop (the next artifact depends on this one being right).

**Heuristic — what stays on the cheap model:**
- Mechanical / extractive / transcriptive work.
- Output volume is high (research notes, plan.md, code).
- A cheap feedback loop catches errors (tests, build, review).

**Per-task worker model ladder (escalation is `pi-build`'s call):**
- 1–2 files, complete spec in the brief, mechanical transcription → `MiniMax-M2.7`.
- Multiple files, integration concerns, prose description of intent → start on `MiniMax-M2.7`, escalate to `MiniMax-M3` if turn count balloons past a reasonable budget or the implementer reports `BLOCKED` on judgment.
- Architectural judgment required (greenfield, restructuring, novel pattern) → `MiniMax-M3` from the start.

**Per-reviewer model ladder:**
- Small mechanical diff (single file, well-tested, complete spec) → `MiniMax-M2.7`.
- Subtle review needed (concurrency, security, contracts, cross-cutting changes) → `MiniMax-M3`.
- Whole-branch review at the end → `MiniMax-M3` always.

`reviewer` defaults to `MiniMax-M3` because review is judgment-heavy and short-output. Downgrading to `MiniMax-M2.7` saves cost but loses adversarial rigor; only do it on small mechanical diffs.

## Dispatch-shape gotchas

These rules apply to every `subagent(...)` call any pi-* skill issues. Wrong on any of them = silent failures or wasted cost.

1. **Always pass `context: "fresh"` on `reviewer` dispatches.** Reviewers need zero parent history to give clean adversarial verdicts. The `reviewer` builtin's default context is `fresh`, but explicit is safer when the call originates from a controller session carrying project context.

2. **The fix subagent slot always uses `worker`.** The subagent that wrote the code fixes it — same role as the implementer. Setting `fix` to anything else — including `reviewer` — is a bug.

3. **Match dispatch mode to work shape — `async` only buys something when the parent has *other work* while children run.** Two orthogonal axes; don't conflate them: **concurrency** comes from a `tasks: [...]` *batch* (its tasks run at once regardless of the async flag), while **async** only controls whether the parent detaches (keeps working / gets notified) vs. blocks. So use `async: false` (foreground) whenever the parent's only next step is to consume the child(ren)'s result — that covers a sequential single dispatch (`pi-build`'s per-task loop, `pi-plan`'s planner, `pi-brainstorm`'s synthesis planner) **and** a parallel batch the parent waits on in full (recon fan-out, a parallel task group). You block-wait either way, so async there buys no latency — it only adds the live async-widget redraw cost (a measured source of TUI lag) and orchestration surface. Reach for `async: true` only when the parent genuinely has independent work to do while a child runs (rare in these workflows). `async: false` is also the pi-subagents default (gotcha 10). **Acceptance interaction:** sync writers infer the light `checked` gate, which a code writer satisfies naturally; async writers infer the heavy async-writer gate — a reason to keep writers sync (see gotcha 8).

4. **Never dispatch multiple writer subagents in parallel on the same worktree** — they collide on shared files. Isolate with `worktree: true` or sequence. **But worktree isolation only works when each unit is independently *buildable*:** a worktree branches from HEAD and can't see siblings' in-flight files, so same-compilation-unit work (files in one Go package, a shared `types`/init, a shared test helper) won't compile in isolation and the worker stalls/blocks. For same-package fan-out, commit a compilable scaffold (types + helpers + stubs) first so every worktree branches green, then fan out; otherwise sequence. (Root-caused from Report F.)

5. **Batch workers never escalate mid-batch.** A blocked worker inside a `tasks: [...]` batch returns a status (`BLOCKED` / `DONE_WITH_CONCERNS`) rather than calling for help — live `contact_supervisor` talk-back is for sequential/foreground dispatches only. If a batched task genuinely needs a decision, don't batch it; run it in the sequential loop.

6. **Never pre-judge reviewer findings in dispatch prompts.** No "treat this as Minor at most," "do not flag X," "the plan chose Y." That overrides the reviewer's judgment and is a hallmark of pre-judging. Let the reviewer raise what they raise; adjudicate in the review loop.

7. **The final whole-branch review is a mandatory completion gate.** It fires regardless of execution shape (per-task loop, inline, or parallel batch); nothing hands to `pi-finish` (no merge/PR) until it is clean.

8. **Acceptance is left to engine inference; the one override is the doc-authoring planner.** `pi-subagents` infers an acceptance level per dispatch: read-only roles (`scout` / `researcher` / `context-builder` / `reviewer`) infer `attested`; sync code `worker`s infer `checked` — both are satisfiable as-is (a code writer produces the edits + tests + git state that `checked` looks for). The **one** override: a doc-authoring `planner` also infers `checked` (it writes a file) but has no code evidence — tests, commands — to show, so pin `acceptance: { level: "attested", reason: "doc synthesis, not a code task" }` (lightweight report, no code-evidence checks). Keep code workers **sync** so they infer `checked`, never the `reviewed` level (the heavy async-writer gate); never pin or design around that heavy gate. Explicit `reviewer` dispatches are the real quality gate.

9. **Use file handoff for large artifacts.** An implementer's report and a reviewer's diff package can both be large; pass them through `output: "<file>"` + `outputMode: "file-only"` to keep the controller's context clean. Concatenate into parent context only when explicitly needed.

10. **pi-subagents defaults: `worktree: false`, `async: false`** — both must be set explicitly when needed.

11. **Implementer status uses the four-status protocol.** `DONE`, `DONE_WITH_CONCERNS`, `NEEDS_CONTEXT`, `BLOCKED`. See `pi-build` for per-status handling.

12. **Name report files after brief files.** Convention: `<plan-stem>-task-<N>-brief.md` (input) → `<plan-stem>-task-<N>-report.md` (output). Reviewers find the report by convention.

13. **Dispatching from a skill ≠ running a skill.** These gotchas apply when the **controller** (the parent session invoking a pi-* skill) calls `subagent(...)`. The pi-* skills themselves are workflow instructions, not agents — they don't run themselves.

14. **Assert pi-* conventions over a target repo's legacy artifacts.** A repo may already hold plans/specs authored under a different (non-pi) harness — they cite foreign skill names (dangling in a pi harness) and often self-describe their own size/mode ("a small, sequential plan"). The controller reads these as "project convention" and mimics them, which silently misroutes the workflow (Report F run 5: a fresh 7-task plan copied a legacy plan's foreign header + "small, sequential" self-label → skipped the parallel task group and the spec file). Three assertions override any conflicting legacy artifact — the repo's *directory layout* is fine to follow (`docs/plans/`, `docs/specs/`), but its *contents* are not authoritative for these three: (a) **emit `pi-*` skill names** in plan headers — never copy a foreign harness's skill names. (b) **Re-derive routing from the actual task count**, not from any self-description a copied plan carries — count the `### Task N` headers; a large count or any tagged parallel group → `pi-build`'s batch path, regardless of a "small/sequential" label. (c) **Always persist the spec file** — a prose/inline brainstorm still writes `docs/specs/<feature>.md`; skipping it because a legacy repo went plan-first is a contamination artifact, not a convention. (Root-caused from Report F run 5.)

15. **A parallel dispatch is ONE `subagent({ tasks: [...] })` call — pre-flight its shape *and* its count.** Two failure modes, both silent:
    - **Wrong shape (Report H run 7):** N separate `subagent({ agent: … })` single-dispatches instead of one `tasks: [...]` batch. Each sync single-dispatch block-waits, so they run **sequentially** — no concurrency (gotcha 3: concurrency comes from the `tasks:` array, not from issuing multiple calls). The work still happens, just serialized, defeating the parallel step.
    - **Dropped task (Report H runs 2/5/8):** a task object that doesn't land as a proper `tasks[]` element is **not rejected** — the engine runs the well-formed entries and silently drops the rest (run 2: a 5-reviewer batch ran 1, dropped 4; run 5: recon ran only scout; run 8: the model emitted `tasks: [scout]` **plus a stray `item:` key** holding oracle, and only scout ran).

    Before firing any parallel dispatch — workers, reviewers, or recon — pre-flight both: (a) it is a **single** `subagent` call whose one argument object carries a `tasks: [ … ]` array (not multiple calls, not per-agent dispatches); (b) the array's length equals the number of agents you intend to run in parallel.

    **Verify after — this is the reliable guard.** The pre-flight is necessary but *not sufficient*: a multi-element `tasks[]` array can be silently mis-serialized — a task spilled into a stray key, or fewer entries emitted than intended — and **the dispatching model cannot see its own malformed emission**, so it believes it passed N while the engine received N−1 (Report H run 8). The engine does not error. So after **every** batch, count the children that actually ran / produced output against the number you intended; if it ran short, the missing task was silently dropped — **re-dispatch the missing agent(s)** before consuming the batch's results. The post-dispatch count is the only guard that catches it.

    *(Model note: the current controller model, `MiniMax-M3`, trips this intermittently — roughly half the time on 2+ element arrays — because it mis-serializes arrays-of-objects in tool calls. It's a model reliability limit, not a skill or engine bug. A more reliable tool-call model would trip it far less, but the post-dispatch check is cheap and correct to keep regardless.)*

## Diagnostic commands

- `/subagents-models [name]` — show the runtime-loaded builtin model mapping (or one agent's). Use after editing `agentOverrides` in `settings.json` to verify the merge resolved correctly.
- `/subagents-doctor` — read-only setup diagnostic: discovery, async paths, intercom bridge, runtime paths.

## Cross-references

This file owns the wiring contract. The native skills that consume it:

- [`../SKILL.md`](../SKILL.md) — `pi-build` (per-task `worker`→`reviewer`→fix loop + parallel batch + mandatory final review).
- `../../pi-brainstorm/SKILL.md` — inline recon → controller writes the spec inline → spec (produces what `pi-plan` consumes).
- `../../pi-plan/SKILL.md` — spec → task-by-task plan (produces what `pi-build` consumes).
- `../../pi-review/SKILL.md` — standalone code review outside the build loop.
- `../../pi-debug/SKILL.md` — reproduce → root-cause (read-only `scout`/`oracle`) → fix (`worker`, TDD) → verify.

Discipline content (rules the specialists follow; read from dispatch briefs, not role-wired — the discipline is the same on any harness):

- `references/tdd.md` — TDD discipline for implementation tasks. Every `pi-build` implementer dispatches `worker` with a brief that *requires* this.
- `references/verification.md` — evidence before success claims. The implementer's report contract requires it.
- `references/testing-anti-patterns.md` — what a `reviewer` flags in test code.
- systematic-debugging discipline — the implementer's `BLOCKED` path and `pi-debug` assume it (no fix before root cause).
- `../../pi-receiving-review/SKILL.md` — verify before implementing feedback; reasoned pushback; no performative agreement.

The `[[global-doctrine]]` link (in the user's Logseq/weft graph at `~/Documents/fiat-codex/pages/AI Memory.md`) records the user's "agent-ledger-driven architect workflow" guidance for multi-session plans — `pi-build`'s plan-scoped progress ledger is the on-disk realization of that.

## Update discipline

When the user's subscription adds a third model, or when `pi-subagents` adds a new builtin role, update this file **first** (and `agentOverrides.example.json`), then update every SKILL.md that cites it. Do not let the slot→role table diverge across the pi-* family.
