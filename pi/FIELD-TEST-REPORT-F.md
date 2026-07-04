# Field-Test Report F — `pi-plans → pi-sdd + pi-parallel` on weft (natural-driving)

**Test project:** `weft` (real Go/Bubble Tea TUI over a Logseq-style graph — `fiatcode/weft`, branch `feat/weft-stats`)
**Feature:** `weft stats` — graph analytics CLI subcommand (page / link / task metrics, `--format text|json`, exit 0/2)
**Protocol:** `ai-stack/pi/PROMPT-TEST-F.md` (natural-driving). Validates `pi-parallel` + `pi-sdd` on a real codebase, plus (this round) native supervisor coordination and the sync/async discriminator.
**Model stack:** MiniMax-M3 / M2.7. pi-subagents `0.32.0` → `0.33.1` (bumped mid-Test-F). pi `0.80.3`.
**Dates:** runs 1–2 — 2026-07-03; runs 3–6 — 2026-07-04.
**Verdict:** ✅ **PASS.** The full chain (spec → plan → SDD with an auto-routed parallel task group → review → finish) works end-to-end and ships a working, tested feature. Test F ran as a defect-discovery harness across 6 runs and drove 6 skill fixes, each confirmed by a later run. Run 6 was the decisive validation — it confirmed the contamination fix (`d058f3a`), the batch-escalation guard (`0c71867`), and scaffold-first buildability (`907edc7`) all at once — while surfacing one last discipline gap (a hybrid execution dropped the final whole-branch review), fixed in `e5da09b` and pending a run-7 confirmation.

> Durable copy (version-controlled in `ai-stack/pi/`). The natural-driving runs happened on the scratch `feat/weft-stats` branch; run session data survives under `~/.pi/agent/sessions/…`.

---

## 1. What Test F validates (result)

| Expected | Result |
|---|---|
| `pi-parallel` fires on the independent metric groups | ✅ (auto-routed as an SDD parallel task group, run 4) |
| Same-package fan-out doesn't collide/block | ✅ after fix #1 (scaffold-first) |
| `pi-sdd` sequences the dependent tasks | ✅ |
| Parallel batch runs concurrent, sequential runs sync | ✅ (batch worktree-isolated; per-task loop foreground) |
| `pi-review` fires (final whole-branch) | ✅ (run 4 — "ready to merge") |
| `pi-finishing-branch` fires last | ✅ (run 4) |
| Feature works: `go vet`/`go test` green, `weft stats` runs | ✅ (run 4) |

---

## 2. Run-by-run chronology (the four acts)

| Run | Session | Outcome | Defect surfaced | Fix |
|---|---|---|---|---|
| 1 | `019f27a8` | feature shipped, but **a batch worker blocked** | naive fan-out of 3 files in **one Go package** to isolated worktrees → a worker couldn't compile without its siblings → blocked; intercom coordination was messy (stale cross-project sessions, non-interactive worker, manual reconciliation, noisy history) | `907edc7` (fix #1) |
| 2 | `019f2814` | ✅ clean (steered) | none new — validated fix #1 (scaffold-first → clean batch). But the controller had to be **manually convinced** to parallelize; the execution menu only offers sdd/inline | `33ea812` (Option B) |
| 3 | `019f2ad1` | **aborted mid-Task-2** | flow was opaque — sequential Task 1 + ledger-only tracking + no announcement → user reasonably concluded "it won't parallelize" and stopped ~2 steps before the batch | `9276c8c` (nudge) |
| 4 | `019f2b1d` | ✅ full completion | Option B auto-routed the batch — but a **batch worker escalated via intercom, detaching the batch** (Tasks 4–5 cut off, recovered sequentially); the acceptance:none pin was **dropped and recurred**; "useless async" on single dispatches | `0c71867` (batch-escalation guard + sync + pin) |
| 5 | `019f2bce` | **aborted mid-Task-1** (validation re-run) | did NOT reach parallel/sdd: **controller contaminated by weft's pre-port superpowers-era artifacts** — a fresh 7-task plan copied a legacy plan's `superpowers:executing-plans` header + "small, sequential" self-label → routed to inline `pi-executing-plans` (skipping `pi-sdd` + the parallel group); spec file never persisted | `d058f3a` (assert pi-* conventions over legacy artifacts) — **landed, awaits run-6 validation** |
| 6 | `019f2d91` | ✅ full completion (validation) | **validated `d058f3a` + `0c71867` + `907edc7` at once** — but the run then shipped **without a final whole-branch `pi-review`** (hybrid inline+batch execution dropped the SDD tail) | `d058f3a`-family + final-review enforcement (§3.7) |

---

## 3. Defects found & fixed

### 3.1 Parallel units must be independently *buildable* — `907edc7`
- **Symptom (run 1):** 3 metric files in one package (`internal/stats/`) fanned out to isolated worktrees; a worker couldn't compile the package without its siblings' files → blocked; the controller reconciled by hand → noisy history.
- **Root cause:** logical independence ≠ build independence. A worktree branches from HEAD and can't see siblings' in-flight files; Go compiles a package as a unit.
- **Fix:** pi-parallel worktree precondition — for same-package fan-out, **commit a compilable scaffold first** (types + helpers + zero-value stubs) so each worktree branches green; else sequence. gotcha 8 updated.
- **Validated:** run 2 — the controller scaffolded first (*"three stub files declare the package so `go build ./internal/stats/...` succeeds before any worker's edits land"*); 3 workers `exit=0`, no blocks.

### 3.2 Parallel task-group batching sanctioned in pi-sdd (Option B) — `33ea812`
- **Gap:** pi-sdd's description claimed "parallelizable plan tasks stay here" while its body said "SDD tasks run sequentially / pi-parallel not part of the loop" — so plan-task parallelism had no sanctioned path (run 2 needed manual steering).
- **Fix:** pi-sdd **Parallel task groups** section — a plan-tagged, independently-buildable group is dispatched as one worktree-isolated batch after its scaffold, then the sequential loop resumes. pi-plans tags groups + emits a scaffold task. Reconciled the contradiction.
- **Validated:** run 4 — pi-plans tagged Tasks 3–5 `[parallel-group: metrics]` with scaffold Task 2; pi-sdd **auto-dispatched the batch** (`dc8b4b71_worker_0/1/2`) with no steering.

### 3.3 Execution-shape announcement (transparency nudge) — `9276c8c`
- **Symptom (run 3):** aborted mid-Task-2 because the flow was opaque — pi-sdd tracks via the ledger (not the todo tool) and narrates tersely, so a watching user couldn't tell the parallel batch was coming.
- **Fix:** pi-sdd announces the execution shape once up front (task count; which sequential; which parallel group + its scaffold). Exempt from the terse-narration rule.
- **Validated:** run 4 — ledger opened with an `## Execution shape` block; the flow was legible enough to run to completion.

### 3.4 Batch workers must not escalate mid-batch — `0c71867`
- **Symptom (run 4):** a batch worker (Task 4) hit a real decision (a test-data cap bug) and called `contact_supervisor` → *"Parallel run detached for intercom coordination"* → the whole batch detached; Tasks 4–5 didn't commit, worktrees were cleaned up, work lost. Controller recovered by re-dispatching sequentially; a ghost escalation resurfaced later.
- **Root cause:** escalation from inside a parallel batch detaches it and strands siblings.
- **Fix:** batch briefs must be self-contained; a blocked **batch** worker returns a status (`BLOCKED`/`DONE_WITH_CONCERNS`), never escalates live. Live escalation is for sequential/foreground dispatches only. Added to pi-sdd Parallel-task-groups + pi-parallel.

### 3.5 Sync sequential dispatches + acceptance backstop — `0c71867`
- **Symptoms (run 4):** (a) "useless async" — scout/oracle/synthesis-planner dispatched async/detached though the parent just waits; the detachment let the planner drift into a blocked state. (b) The **acceptance-gate bug recurred** — the synthesis planner was re-dispatched *without* `acceptance:none`, hit the `reviewed` code-task gate, and had to be interrupted.
- **Root cause:** `acceptance` is a **per-dispatch option only** (no `agentOverrides` field — confirmed in source), so the pin is controller-applied and easy to drop.
- **Fix:** sync the sequential dispatches in pi-plans (planner/oracle/reviewer) and pi-brainstorming (recon → foreground-parallel; synthesis planner → sync). Sync is the **robust backstop**: a sync writer infers the lighter `checked` gate (satisfiable by a doc author that writes+commits) instead of the blocking `reviewed`. Belt (sync) + suspenders (`acceptance:none`). gotcha 6 (dispatch-mode axes) + gotcha 12 (acceptance fragility) updated.

---

### 3.6 Assert pi-* conventions over a target repo's legacy artifacts — `d058f3a` ✅ validated (run 6)
- **Symptom (run 5, validation re-run):** the run aborted before reaching parallel/sdd. weft holds 18 plans under `docs/superpowers/plans/` authored when it ran on the *upstream* superpowers (before the pi port); they cite `superpowers:*` skill names and self-describe their mode. The controller read them as project convention and mimicked them: (1) the fresh plan's header cited `superpowers:executing-plans` (dangling in a pi harness); (2) a **7-task plan was labelled "small, sequential" and routed to inline `pi-executing-plans`**, skipping `pi-sdd` + the parallel task group; (3) **no spec file was persisted** — brainstorming went inline straight to plan.
- **Root cause:** the pi-* skills didn't assert their own conventions strongly enough to override a repo's conflicting legacy artifacts. Following the repo's plan *directory layout* is fine; inheriting the legacy plans' *contents* (upstream names, self-labels, plan-first-no-spec habit) is contamination.
- **Fix:** `sdd-role-mapping.md` gotcha 13 (shared source) states the principle once — follow the layout, but emit `pi-*` names, re-derive routing from the actual `### Task N` count, always persist the spec file. Pointed guards reference it: pi-plans (legacy-artifact note + count-derived routing + pi-* header), pi-brainstorming (inline path still writes `docs/specs/<f>.md`), pi-executing-plans (Step-1 size gate: 7+ tasks / any parallel group → hand back to pi-sdd).
- **Validated (run 6, session `019f2d91`):** against the same weft repo (18 legacy `superpowers:*` plans in `docs/superpowers/plans/`), the run wrote `docs/specs/weft-stats.md` (471 lines) **and** `docs/plans/2026-07-04-weft-stats.md` (1880 lines) in the **pi-native `docs/specs/`+`docs/plans/` dirs — not** the legacy `docs/superpowers/` layout. The plan header read *"REQUIRED SUB-SKILL: Use pi-sdd … or pi-executing-plans"* (3× `pi-sdd`, 1× `pi-executing-plans`, **zero `superpowers:*`**), decomposed 7 tasks, and tagged Tasks 3–5 `[parallel-group: metrics]` with a scaffold Task 2. Every gotcha-13 assertion held: pi-* names, count-based routing to pi-sdd, spec persisted.
- **Same run also validated two previously-unconfirmed fixes:** the **batch-escalation guard `0c71867`** — the metric group ran as one worktree batch (`5436d7fc_worker_0/1/2`), all three `exit=0`, no `contact_supervisor`, no detach, no sequential recovery (first fully clean batch across all runs); and **scaffold-first buildability `907edc7`** — Task 2 committed the package skeleton (types + stub `Compute*`) first, so each worker branched green (briefs read *"types.go is already written; import from it"*).

### 3.7 Final whole-branch review is a mandatory completion gate — `e5da09b` (run-6 finding; awaits run-7 validation)
- **Symptom (run 6):** the run authored a proper pi-sdd plan (7 tasks, tagged group) but **executed it as a hybrid** — the parallel group ran as a worktree batch while the sequential tasks (graph extension, scaffold, renderers, CLI) were done inline by the controller — and then shipped **without the final whole-branch `pi-review`** (no `reviewer` dispatch at end; 0 mentions of pi-review / whole-branch / pi-finishing-branch). Feature was correct and tested, but the SDD final-review discipline was silently dropped.
- **Root cause:** pi-sdd framed the final review as the last *node of the per-task loop*, so a lighter hybrid execution that stepped outside the loop also dropped the tail.
- **Fix:** pi-sdd now states the final whole-branch review is a **mandatory completion gate that fires regardless of execution shape** (per-task loop, inline, or batch) — reinforced in the Final-whole-branch-review section, a new "Never" red flag (no `pi-finishing-branch`/merge before the gate is clean), the "Verify before completion" checklist, and the up-front execution-shape announcement (name the final review as the fixed last step).
- **Observed but not a defect:** the run's final `17c732a` is a squash that dropped the committed spec/plan docs from the shipped tree (they live in the run's real history at `cda4d7c`) — squash hygiene, out of skill scope.

## 4. Mechanics observed (run 4)

- **Auto-routing works:** plan tagged the group + scaffold; pi-sdd committed the scaffold (`a138044`), dispatched the worktree batch on its own. First run to reach the batch unprompted.
- **Model ladder / roles** correct; final whole-branch review fired ("ready to merge, 9 minor post-merge follow-ups"); reached `pi-finishing-branch`.
- **0.33.1 helped:** per-child transcript artifacts (`<run>_<agent>_transcript.jsonl`) let the controller diagnose the cut-off workers; the action-alias fix reduced dispatch fumbling; session-scoped notifications removed run 1's cross-project pollution.
- **Graceful recovery:** when the batch cut off, the controller diagnosed via transcripts and re-dispatched sequentially — feature completed, tests green.

---

## 5. Acceptance criteria (per PROMPT-TEST-F)

| Criterion | Result |
|---|---|
| Parallel worker dispatches (concurrent, not pipelined) | ✅ (batch `dc8b4b71_worker_0/1/2`, worktree-isolated) |
| ~6–7 tasks completed | ✅ (7 tasks) |
| Each metric group has a table-driven test (TDD) | ✅ |
| pi-sdd ledger at `.sdd/<plan-stem>-progress.md`, all tasks complete | ✅ |
| pi-review both verdicts on cumulative changes | ✅ (final whole-branch) |
| `go vet ./... && go test ./...` passes; bare `weft` still boots TUI | ✅ |
| 4-option menu via `pi-finishing-branch` | ✅ (reached) |

---

## 6. Environment / companion changes this arc

- **pi-subagents `0.32.0` → `0.33.1`** (bumped mid-Test-F). Notable: native `contact_supervisor` (no pi-intercom needed), session-scoped notifications, action-alias tolerance, `wait`/`steer`, per-child transcripts, `turnBudget`/`toolBudget`.
- **pi-intercom removed.** Native supervisor coordination now covers the (now sequential-only) escalation path and is session-scoped; keeping pi-intercom added conflict surface (the reason `0.33.1` existed) for no remaining benefit.

---

## 7. Carryover observations (non-blocking)

- **pi-parallel / pi-review still dispatch `async: true`** for their genuine fan-out. Per the refined gotcha 6 (foreground when the parent waits for all), these could move to foreground-parallel too — deliberately left out of this arc's scope; a future consistency tidy.
- **Batch + escalation is now *guarded* but not *impossible*** — the guidance tells batch workers not to escalate; it can't enforce it. If a batched task genuinely needs a decision, the right move is to not batch it.
- **Scaffold-first depends on the plan tagging groups + a scaffold task.** Validated in run 4, but relies on pi-plans doing the tagging (which it did, well).

---

## 8. Commit manifest (all `ai-stack@main`)

```
0b0026b  docs(pi): retarget Test F to weft stats + refresh for current stack
907edc7  fix(pi): parallel units must be independently buildable, not just logical   [3.1]
33ea812  feat(pi): sanction parallel task-group batching within pi-sdd (Option B)     [3.2]
9276c8c  feat(pi): pi-sdd announces execution shape up front (transparency nudge)     [3.3]
0c71867  fix(pi): batch-escalation guard, sync sequential dispatches, pin 0.33.1      [3.4, 3.5]
d058f3a  fix(pi): assert pi-* conventions over target-repo legacy artifacts          [3.6]
e5da09b  feat(pi): enforce final whole-branch review as a mandatory pi-sdd gate       [3.7]
```
(Carried in from Test E and exercised here: `67778d2` — `completionGuard: false` on advisor roles.)
(`e5da09b` from run 6 is landed but not yet field-validated — awaits a run-7 re-run to confirm the final review fires under a hybrid execution.)

**Field-validation summary:** 6 fixes. Runs 1–4 each confirmed the prior run's fix; run 6 confirmed three at once (`d058f3a` contamination, `0c71867` batch guard, `907edc7` scaffold-first) and surfaced the last one (`e5da09b`, final-review gate). The pi-* planning→execution stack now: persists spec+plan in pi-native dirs with pi-* names over conflicting legacy artifacts, auto-routes parallel task groups (scaffold-first, buildability-gated), runs safe batch semantics (no mid-batch escalation) with sync-first dispatch, and treats the final whole-branch review as a mandatory completion gate regardless of execution shape. The `weft stats` feature shipped working. Natural-language triggering held throughout.
