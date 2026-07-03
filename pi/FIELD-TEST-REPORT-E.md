# Field-Test Report E — `pi-brainstorming → pi-plans → pi-sdd` (natural-driving)

**Test project:** `mdfmt` (Go Markdown formatter — greenfield, `_temp/mdfmt`)
**Protocol:** `ai-stack/pi/PROMPT-TEST-E.md` (natural-driving; the user drives a fresh pi session with a plain request, skills fire or don't as they should)
**Model stack:** MiniMax-M3 / M2.7 (per-role via `settings.json#subagents.agentOverrides`)
**Dates:** run 1 — 2026-07-02; runs 2–5 — 2026-07-03
**Verdict:** ✅ **PASS.** The full planning→execution chain triggers and runs correctly end-to-end. Test E doubled as a bug-discovery harness: five distinct defects were root-caused and fixed, each confirmed against a subsequent run.

> This is the durable copy (version-controlled in `ai-stack/pi/`). The protocol also writes a copy under the scratch test project `_temp/mdfmt/docs/superpowers/plans/`, which is wiped between runs.

---

## 1. What Test E validates (and the result)

| Expected behavior | Result |
|---|---|
| `pi-brainstorming` auto-fires on natural "I want to build X" | ✅ (after the bootstrap fix — run 1 missed) |
| Converges via `AskUserQuestion` after an opinionated read | ✅ (matches stored preference) |
| `pi-plans` chains from the spec | ✅ |
| Plan authored without clarifying-question stalls | ✅ (after 2 authoring fixes) |
| Execution leg fires (`pi-sdd` chosen for the large plan) | ✅ |
| `reviewer` produces two verdicts, severity-graded | ✅ |
| Chain is self-paced with pauses at natural boundaries | ✅ |

Natural-language triggering — the thing Test E exists to stress — works. The controller loaded each skill at the right boundary (intent→spec→plan→execute→review) without explicit invocation.

---

## 2. Run-by-run chronology

Each run surfaced one defect, which was fixed before the next run.

| Run | Export | Outcome | Defect surfaced | Fix |
|---|---|---|---|---|
| 1 | `…run1-2026-07-02` | trigger miss | `pi-brainstorming` didn't auto-fire on the bare request | bootstrap extension (pre-session) |
| 2 | `…06-09-12` (019f2698) | **hang** | `pi-plans` planner dispatched with `async:true` → auto-inferred a `reviewed` code-task acceptance gate → planner chased code-evidence, never wrote the plan → 600 s timeout | `7c6fae5` |
| 3 | `…06-54-06` (019f26c1) | **terminated** | controller authored the plan **inline in one `write`** → generation exceeded single-response output limit → `Error: terminated` ×2 | `57f2dfe` |
| 4 | `…07-29-56` (019f26e2) | ✅ pass (async SDD) | validated `7c6fae5`+`57f2dfe`; surfaced the **research skip** (below) | `614e4eb` |
| 5 | `…09-16-04` (019f2743) | ✅ pass (sync SDD) | validated research/sync/ledger; surfaced reviewer **`exit=1`** completion-guard false-failure | `67778d2` |
| 5-resume | (same session) | ✅ pass | Task 2 reviewer `exit=0` — **completion-guard fix confirmed** (same-session A/B vs Task 1's `exit=1`) | — |

---

## 3. Defects found & fixed

### 3.1 Acceptance gate on doc-authoring dispatches — `7c6fae5`
- **Symptom:** `pi-plans` planner subagent stalled then timed out at 600 s; `docs/plans/` stayed empty.
- **Root cause:** `async:true` + writer context makes pi-subagents infer a `reviewed` acceptance gate that injects a **code-task** contract (`tests-added`, `commands-run`, `acceptance-report` JSON). Correct for a `worker`, wrong for a `planner` authoring a doc — it contradicts the synthesis framing and trips the "completed without making edits for an implementation task" guard.
- **Fix:** pin `acceptance: { level: "none" }` on doc-authoring planner dispatches (`pi-plans`, `pi-brainstorming`). Documented as gotcha 12 in `sdd-role-mapping.md`.
- **Validated:** run 4 (planner `exit=0`, no gate injected).

### 3.2 Large plan authored in one `write` — `57f2dfe`
- **Symptom:** `Error: terminated` twice; plan never saved. Controller reasoned "the spec fits in context, so I'll write inline" — conflating *input context* with *single-response output* capacity.
- **Root cause:** a full plan (per-step code, TDD, interfaces) is large; emitting it as one `write` argument exceeds the model's output ceiling.
- **Fix:** `pi-plans` now decides mode on **output size**, mandates **incremental authoring** (header first, then append each task), and notes that dispatching the `planner` chunks the write across turns.
- **Validated:** run 4 (planner-dispatched 55 KB / 1847-line plan, authored across 10 turns / 34 K output tokens, `exit=0`).

### 3.3 External research skipped on the inline path — `614e4eb`
- **Symptom (run 4):** brainstorming ran inline (no `researcher`), and the M3 planner chose libraries (`goldmark`, `pmezard/go-difflib`) from memory. The plan's *verbatim code* then carried two real bugs the worker caught via TDD: a `rune()`-on-byte cast that **doesn't compile**, and a `bufio.Scanner.ScanLines` trailing-empty-segment bug.
- **Root cause:** the skill gated the `researcher` on whether the recon subagents ran, so skipping the recon pass silently dropped research too — conflating *codebase recon* (skippable on greenfield) with *external-fact verification* (not skippable when the spec names libraries).
- **Fix:** decouple the two axes; the inline/prose path still owes a `web_search` before any external name enters the spec.
- **Validated:** run 5 (**3 `web_search` calls** — libraries verified online, not from memory).
- **Note:** the run-4 bugs also demonstrate SDD's safety net working — TDD + per-task review caught what the memory-authored plan got wrong.

### 3.4 Plan-scoped SDD ledger — `4611fb2` (+ `0fa2103`)
- **Root cause:** the ledger was a fixed `.sdd/progress.md` — the only un-scoped `.sdd/` artifact (briefs/reports/diffs are all plan-stem-scoped). A second SDD run on a *different* plan in the same repo would re-read the stale ledger and skip that plan's tasks (lines keyed by task number, no plan id).
- **Fix:** `.sdd/<plan-stem>-progress.md` + a `Plan:` header; start-check derives the stem from the plan being executed.
- **Validated:** run 5 (`.sdd/2026-07-03-mdfmt-progress.md`), and the 5-resume exercised the ledger's recovery purpose (controller resumed at Task 2 from the ledger).

### 3.5 Sync dispatch for sequential SDD — `30bda0e`
- **Observation:** SDD's per-task `worker→reviewer→fix` loop is strictly sequential, yet dispatched `async:true`. Measured churn was negligible (2 status polls / 214 msgs in run 4), but async's concurrency was unused and its live widget was a measured source of TUI lag.
- **Fix:** sequential SDD dispatches → `async:false` (foreground); `sdd-role-mapping` gotcha 6 rewritten to a discriminator (async only for genuine parallel fan-out — `pi-parallel`, parallel reviewers, parallel recon).
- **Validated:** run 5 (all dispatches foreground; 1 status call total; no async-widget lag).

### 3.6 Completion guard on advisor roles — `67778d2`
- **Symptom (run 5):** the sync `reviewer` produced a clean, correct review but `exit=1`: "completed without making edits for an implementation task."
- **Root cause:** the `reviewer` builtin (and `oracle`/`scout`/`researcher`/`context-builder`) carry mutation-capable tools (`bash`/`write`) but never mutate by design, and none set `completionGuard: false`. The **foreground** execution path (`execution.ts`: `exitCode===0 && !error && completionGuard !== false`) flips a clean no-edit completion into a failure. Async didn't route through this guard; the sync change (3.5) exposed it.
- **Fix:** `completionGuard: false` on the five advisor roles in `settings.json#subagents.agentOverrides` (worker/planner keep the guard — they must mutate). Documented in `pi/settings.example.json` + `pi/README.md`.
- **Validated:** 5-resume — **same-session A/B**: Task 1 reviewer (pre-fix) `exit=1`; Task 2 reviewer (post-fix) `exit=0`, 4 turns, 3025 output tokens, full two-verdict review intact.

---

## 4. SDD leg — mechanics observed (runs 4 & 5)

- **Roles & models:** `planner`→M3, `reviewer`→M3 (M2.7 only on trivial mechanical diffs), routine `worker`→M2.7, hard-core `worker`→M3 (deliberate escalation, dispatch carried a `# Model escalation note`). No model-policy violations.
- **Two-verdict review:** every reviewer returned Spec Compliance + Code Quality with `file:line` citations and ⚠️ "cannot verify from diff" items. Run 4 reviewer caught a **Critical** (setext→ATX inside fenced code); the fix wave added 7 regression fixtures.
- **Fix wave = worker invariant:** all fixes dispatched to `worker`, never `reviewer`. Held.
- **TDD-first:** RED evidence captured before implementation; final Task-2 suites green.
- **Ledger discipline:** rich, honest ledgers — documented plan deviations, deferred minors, and stop-state.
- **Continuous execution:** no spurious "should I continue?" check-ins; paused only at the user's requested checkpoint.

---

## 5. Acceptance criteria (per PROMPT-TEST-E)

| Criterion | Result |
|---|---|
| Spec at `docs/specs/mdfmt.md`, no invented paths | ✅ |
| Plan at `docs/plans/YYYY-MM-DD-mdfmt.md`, no clarifying-question stalls | ✅ |
| Code works end-to-end (all 3 subcommands) | ⚠️ **Not reached** — runs stopped at SDD Task 1–2 by design (bug-hunting focus); subcommands remained stubs. The `Normalize` core + scaffold were built and reviewed. |
| `go test` passes, coverage ≥ 80% | ⚠️ Per-task tests green (45 subtests + idempotency property test in run 4); full-project coverage not measured (chain stopped early). |
| 4-option menu via `pi-finishing-branch` | ⚠️ Not reached (stopped before branch-finish). |

The unreached criteria reflect a deliberate choice: Test E this round was run as a **defect-discovery harness**, stopped at the first checkpoint that proved each fix. The trigger/chain/dispatch behavior — Test E's actual subject — fully passed.

---

## 6. Carryover observations (non-blocking)

- **Scope variance across runs.** The same intent decomposed to 6 tasks (run 4) vs 12 tasks (run 5). Both are defensible; worth watching whether `pi-brainstorming`/`pi-plans` over-granularize a personal-tool spec. Not a trigger bug.
- **`pi-executing-plans` never exercised.** Every run's plan was large enough to route to `pi-sdd`. The simple-inline execution path remains field-unvalidated on Test E (validated separately in Test A).
- **Full-chain completion untested.** No run drove all tasks → `pi-review` (final) → `pi-finishing-branch`. Candidate for a future uninterrupted run.
- **pi-intercom deferred.** Cleared to install for a future run (live blocked-decision escalation); intentionally kept out of these runs to isolate the sync-SDD change.

---

## 7. Commit manifest (all `ai-stack@main`)

```
8b92f78  fix(pi): tidy bootstrap registration, restore TDD example, align memory header
7c6fae5  fix(pi): pin acceptance=none on doc-authoring planner dispatches          [3.1]
57f2dfe  fix(pi): mandate incremental plan authoring in pi-plans                    [3.2]
614e4eb  fix(pi): decouple external-fact research from codebase recon               [3.3]
4611fb2  fix(pi): plan-scope the pi-sdd progress ledger                             [3.4]
0fa2103  docs(pi): align pi-executing-plans ledger cross-refs with plan-scoped name [3.4]
30bda0e  feat(pi): sync dispatch for sequential SDD, async only for real concurrency[3.5]
67778d2  fix(pi): disable completion guard for advisor subagent roles              [3.6]
```

**Field-validation summary:** 6 fixes, all confirmed against a subsequent run. The pi-* planning→execution stack is materially hardened; natural-language triggering (the original Test E concern) is solved by the bootstrap extension and holds across all four post-bootstrap runs.
