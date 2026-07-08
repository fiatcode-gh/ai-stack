# Field-Test Report H — native pi-* skill set, first field validation on weft

**What this is:** the first natural-driving field validation of the **native `pi-*` skill set** (the rebuild — `pi-brainstorm → pi-plan → pi-build → pi-finish` + situational `pi-debug`/`pi-review`/`pi-receiving-review`), replacing the ported `pi-*` family. Protocol: `pi/PROMPT-TEST-F.md` (retargeted). Reports F/G cover the old stack + the stack comparison; this is the native set's own validation.
**Test project:** `weft` (`fiatcode/weft`, branch `feat/weft-stats`) — real Go 1.26 / Bubble Tea TUI over a Logseq graph.
**Feature:** `weft stats` — page / link / task analytics, `--format text|json`, exit 0/2 (same feature as Test F).
**Stack under test:** native `pi-*` skills @ `ai-stack/pi/skills` + `pi-subagents` 0.33.1 + MiniMax-M3 / M2.7 (per-role via `agentOverrides`).
**Stability bar:** mark stable after **2–3 clean field runs** (the user's standard).
**Verdict:** 🟢 **Run 2 = strong pass.** Full native pipeline fired (`pi-brainstorm → pi-plan → pi-build`), both approval gates paused, per-role model routing resolved correctly, final whole-branch review drove a fix wave + re-review, feature shipped green. Blemishes: `pi-finish` didn't fire (controller hand-parked the branch), one silently-malformed reviewer batch (self-corrected), some todo-status drift, non-fatal acceptance exit-1 noise on planner dispatches — H-3/H-5/H-6 fixed (`94a53cc`). **Runs 3 & 4 then both failed to fire the workflow at all** — two distinct causes (bootstrap non-injection; a trigger-condition gap that let the agent hand-roll inline), both fixed (`282817d`, §5). **Run 5 validated those fixes** (pipeline fired, agent followed it) but surfaced two more: H-5 recurred in the brainstorm recon (dropped oracle) and H-9 (spec-approval gate skipped) — both fixed (`b793b6f`, §6). **Run 6 = the first fully-clean end-to-end run on the corrected skills (§7):** every fix held — H-5 recon fired both agents, H-9 gave distinct spec + plan approval stops, H-3 `pi-finish` fired and presented the integration menu; feature shipped green. One non-blocking minor (H-10: artifacts in the legacy `docs/superpowers/` dirs). **Runs 7 & 8** both stopped early on the recon dispatch failing to parallelize — and run 8 pinned the true root cause (§8, §9): **MiniMax-M3 intermittently mis-serializes a multi-element `tasks[]` batch** (run 8: spilled oracle into a stray `item:` key), and *can't see it did*. That's a model tool-call limit, not a skill gap — which is why the pre-flight guards (H-5, H-11) couldn't stop it. **Fix H-12 shifts from pre-flight to post-dispatch verify-and-repair** (`5ab4d1b`): after any batch, count children that ran vs. intended, re-dispatch the missing. **Run 9 validated H-12 in the field** (recon mis-serialized, the recovery fired) but stopped mid-recon; given the recon batch mis-serialized in 4 of the last 5 runs, **H-13 (`28536aa`) switched `pi-brainstorm` recon to deliberately sequential** — the batch never actually parallelized, so it bought nothing but churn. `pi-build`'s worker task-group batch stays a batch (concurrency pays there; keeps gotcha-15 post-verify). **Status: run 2 + run 6 remain the two clean runs; the parallel-batch path (in `pi-build`) is still unvalidated on the corrected skills — needs one full run where `pi-plan` tags a group.**

> Durable copy (version-controlled in `ai-stack/pi/`). Runs happen on the scratch `feat/weft-stats` branch in the weft repo; session data survives under `~/.pi/agent/sessions/…`.

---

## 1. Setup prerequisites (both now satisfied)

A valid native-set run requires two things that were **not** in place at run 1 — both surfaced by run 1 and are the report's first findings:

| Prereq | State at run 1 | Now |
|---|---|---|
| **Bootstrap names the native skills** (`pi/extensions/_bootstrap.md`, injected `<EXTREMELY_IMPORTANT>` at session start) | ❌ still listed the removed port skills (`pi-brainstorming`, `pi-plans`, `pi-executing-plans`, `pi-sdd`, `pi-parallel`, `pi-finishing-branch`, + the 3 discipline skills) | ✅ fixed → `7b37148` (native set + pipeline flow + `agentOverrides` note). **Requires a fresh pi session** to take effect (injected at `session_start`; a mid-session `/reload` won't re-inject an already-present bootstrap). |
| **Per-role model routing** (`~/.pi/agent/settings.json → subagents.agentOverrides`) | ❌ no `subagents` block at all → every dispatch inherits the session model (M3), flattening the ladder — the tintinweb failure mode | ✅ applied by user; verified all 8 roles match the ladder (worker/scout/researcher/context-builder/delegate → `MiniMax-M2.7`; reviewer/oracle/planner → `MiniMax-M3`). Confirm live with `/subagents-models`. |

---

## 2. Run log

| Run | Session | Outcome | Notes |
|---|---|---|---|
| 1 | `019f34c6` (2026-07-06T00:14Z) | ⛔ **voided — setup gaps** | Bootstrap advertised the old skills; `agentOverrides` absent. Recon-only before export cut off; no skill invoked. Findings H-1/H-2 below. |
| 2 | `019f34d5` (2026-07-06T00:30Z) | 🟢 **strong pass** | Full native pipeline; 26 subagents, ladder resolved; 13 tasks + 2 fix waves; final review drove fixes; feature shipped green (21 commits, baseline `a9fbb86` → `502bc15`). Misses: `pi-finish` didn't fire; 1 malformed reviewer batch (self-corrected); todo drift; planner acceptance exit-1 noise. §4. |
| 3 | `019f35c1` (2026-07-06T04:48Z) | ⛔ **workflow didn't fire** (stopped) | No skill loaded, no dispatch — inline build. Cause: bootstrap didn't inject (stale in-process `injectBootstrap` flag). Fix H-7 (`282817d`). §5. |
| 4 | `019f35dc` (2026-07-06T05:17Z) | ⛔ **workflow didn't fire** (stopped) | Bootstrap injected (fresh launch), but the agent reasoned out of the skills — trigger-condition gap ("not vague"/"no spec" → inline "light ceremony"); wrote to legacy `docs/superpowers/` dir. Fix H-8 (`282817d`). §5. |
| 5 | `019f35ee` (2026-07-06T05:36Z) | 🟡 **fired, then 2 defects** (stopped) | **H-7/H-8 validated** — bootstrap injected, agent followed the pipeline (`pi-brainstorm` → `pi-plan`, no hand-rolling). But H-5 recurred in brainstorm recon (oracle silently dropped, unrecovered — masked by stale prior-run artifacts) and H-9: spec-approval gate skipped (design-question answers read as approval). Fixes `b793b6f`. §6. |
| 6 | `019f361e` (2026-07-06T06:29Z) | 🟢 **fully clean** (complete) | Clean baseline, corrected skills, every fix held: H-5 recon fired `[scout, oracle]`; H-9 distinct spec + plan approval gates (real user "approved", separate from 2 clarifications); H-3 `pi-finish` fired + presented merge/PR/keep/discard menu; full pipeline + final review + fix waves; 8 packages green, 7 commits. One minor: spec/plan landed in legacy `docs/superpowers/` dirs (H-10, accepted). §7. |
| 7 | `019f36cb` (2026-07-06T09:38Z) | 🟡 **recon-shape defect** (stopped) | H-7/H-8 held (pipeline fired + followed); H-5 count-check held (nothing dropped). But recon fired scout + oracle as **two separate single dispatches** instead of one `tasks:[]` batch → sequential, not parallel. Batch path not reached. Fix H-11 (`793e42a`). §8. |
| 8 | `019f36dd` (2026-07-06T09:58Z) | 🟡 **recon mis-serialized** (stopped) | **Root cause found:** model emitted `tasks:[scout]` + stray `item:{oracle}` → engine ran scout only; model couldn't self-detect (H-11 was in context). A **MiniMax-M3 tool-call limit**, not pre-flight-fixable. Agent recovered by re-dispatching oracle (sequential). Fix H-12: post-dispatch verify-and-repair on all batches (`5ab4d1b`). §9. |
| 9 | `019f4094` (2026-07-08T07:14Z) | 🟢 **H-12 validated** / 🟡 stopped mid-recon | Recon mis-serialized again (`tasks:[scout]` + stray `item:`) — but **the H-12 verify-and-repair fired**: agent detected the drop (cited gotcha 15) and re-dispatched oracle. Stopped mid-recon; batch path still not reached. Decision H-13 (`28536aa`): recon → sequential (batch mis-serialized 4 of last 5 runs; never actually parallel). §10. |

---

## 3. Run 1 (`019f34c6`) — voided on setup, but instructive

The export was unfinished (recon + start of a structure proposal). It fired **no skill**, so it validates nothing about the native orchestration — but it surfaced the two setup gaps above and some useful signal.

### Findings

**H-1 (blocking, FIXED `7b37148`) — the session bootstrap was stale.** `_bootstrap.md` (dated pre-rebuild) still enumerated the removed port skills. The `pi-bootstrap` extension injects that file verbatim on every `session_start`, so the agent was told to use skills that no longer exist on disk — its first reasoning block latched onto "pi-brainstorming → pi-planning → pi-executing-plans / pi-sdd." **Root cause: a gap in the rebuild plan** — `NATIVE-REBUILD-PLAN.md` rebuilt `pi/skills/` and removed the old dirs but never updated the bootstrap that advertises them. **Lesson: when the skill set changes, `_bootstrap.md` is part of the change surface.**

**H-2 (blocking, FIXED — user applied) — `agentOverrides` not configured.** `settings.json` had no `subagents` block, so per-role routing was inert. Applied and verified (§1).

### Positive signal (validates the prompt rewrite)

Ignoring the phantom skills, the pre-skill behavior was exactly right:
- **Thorough recon** — read `main.go` (flag-based, no subcommand routing yet, exits 2 on flag errors), `go.mod` (Go 1.26.3), the whole `internal/graph` package, the fixture graph, existing tests; concluded the `graph.Index` API is "already built almost exactly for this."
- **Recalled user preferences unprompted** — opened noting prose-first/opinionated-read and the deuteranomalous display constraint.
- **Followed the prompt** — looked first, was mid-way through a written structure proposal (the "propose before building" step) when the export ended. No premature coding.

The natural-driving prompt landed as intended.

### Minor field notes

- **Shell quirk:** the `bash` tool (shell identifies as "hypa") **rejects `for` loops** — `for f in …; do` errored twice before the agent fell back to plain `cat`. Environmental; burns turns.
- **Contamination surface:** weft carries legacy `.git/sdd/` scratch and `docs/superpowers/` plans. A clean native run must assert `pi-*` conventions over these (gotcha 14) — watch on run 2.

---

## 4. Run 2 (`019f34d5`) — results

Fresh session, both prereqs in place, natural prompt from `PROMPT-TEST-F.md`. Baseline `a9fbb86` → `502bc15` (21 commits). 26 subagent children.

**Pipeline firing:**
- [x] `pi-brainstorm` fired (loaded `pi-brainstorm/SKILL.md` — **native name; the bootstrap fix worked**) → parallel `scout` + `oracle` recon → `planner` synthesis → wrote `docs/specs/weft-stats.md` → **stopped; user "spec approved"**. (No `researcher` — no external facts needed; correct.)
- [x] `pi-plan` fired → `planner` wrote `docs/plans/2026-07-06-weft-stats.md` (675 lines, **13 tasks**) → tagged the independent group `[parallel-group: core]` (Tasks 3–7) + a scaffold task (Task 2) → **stopped; user "plan ok"**.
- [x] `pi-build` fired → announced execution shape → committed the scaffold first → ran the `core` group as one **concurrent worktree batch** (5 workers) → per-task `worker`→`reviewer`→fix loop for the sequential tasks → **mandatory final whole-branch review** (came back "With fixes" → **one** fix wave → mandatory re-review → "Ready to merge: Yes").
- [ ] **`pi-finish` did NOT fire.** After the re-review passed (+ a self-added CHANGELOG entry and `go test -race`), the controller **hand-parked** the branch ("parked at `502bc15`… when you're ready to merge") instead of loading `pi-finish` and presenting the 4-option menu. → **Finding H-3 (miss-trigger).**

**Native differentiators:**
- [x] **Model routing per ladder — CONFIRMED** (the headline win). All 26 children: `worker`×9 + `scout`×1 (+1 fix-wave) → `MiniMax-M2.7`; `reviewer`×12 + `oracle`×1 + `planner`×2 → `MiniMax-M3`. Controller ran `/subagents-models` 6× to self-verify. This is exactly what the tintinweb stack flattened.
- [~] **Acceptance:** planner dispatches carried `{ level: "attested", reason: "doc synthesis, not a code task" }`. No `reviewed`-gate hang, no 600s stall — but the engine still emitted a non-fatal **exit-1 acceptance-report rejection** on the planner dispatches; the controller correctly read "the doc landed, verify directly" and moved on both times. → **Finding H-4 (minor friction; attested reduced but didn't eliminate the exit-1 noise).**
- [x] **Scaffold-first:** Task 2 committed the `internal/stats/` scaffold before the `core` batch; workers branched green.
- [x] **Batch-no-escalation held:** Task 7's worker failed inside the batch (left a broken `json.go` — invalid `json:",inline"` tag) and did **not** escalate mid-batch; the controller recovered with a sequential fix wave (fix-wave A) + a fixture-path fix. Exactly the design.
- [n/a] **`contact_supervisor` did not fire.** The genuine ambiguities (subcommand routing, orphan/empty definitions) were surfaced by the `oracle` in recon ("eight real blockers") and resolved **up front at the spec gate** — the right place — so no mid-build live escalation was needed. Acceptable.
- [x] **Asserted `pi-*` conventions** — wrote `docs/specs/` + `docs/plans/` with pi-native names + a `.sdd/` ledger; did not mimic weft's legacy `docs/superpowers/` artifacts.

**Feature correctness:**
- [x] `go vet ./...`, `go test ./...`, `go build ./...`, and `go test -race ./...` all green; bare `weft` still boots the TUI.
- [x] `weft stats` and `weft stats --format json` work against `testdata/fixture-graph` (verified end-to-end via `/tmp/weft`).
- [x] Table-driven stats tests + text golden + JSON round-trip/order tests + benchmark + CLI subprocess dispatch tests. TDD held per task.

**Extra diligence (unprompted, correct):** the controller independently **re-traced every fixture count** because the `scout` (on cheap M2.7) got several wrong (orphans, total links, by_marker, by_priority) — the `planner` corrected them and the controller verified before approving. This both validates the ladder rationale (cheap recon, verify downstream) and shows good skepticism. It also added a CHANGELOG entry + race test per the plan's post-build checklist.

### Findings

- **H-3 (miss-trigger) — `pi-finish` didn't fire.** After the final review passed, the controller parked the branch for the user instead of invoking `pi-finish`'s merge/PR/keep/discard menu. The build tail stopped one segment short. Candidate fix: `pi-build`'s completion hand-off (and/or the bootstrap) should make loading `pi-finish` the explicit next step once the final review is clean — not "park and wait." Confirm whether `pi-build` names `pi-finish` as its terminal hand-off.
- **H-4 (minor) — planner acceptance exit-1 noise.** Even with `attested` pinned, planner (doc) dispatches returned an exit-1 acceptance-report rejection (non-fatal; doc written, controller verified directly). The `attested` pin + sync avoided the *hang*, but not the exit-1. Options: try `{ level: "none", reason: … }` for pure doc authors, or document that the exit-1 is expected-and-benign so the controller doesn't over-react. Low priority.
- **H-5 (R2-b, confirmed w/ exact shape) — silently-malformed reviewer batch.** The reviewer batch at the end of the `core` group was dispatched with a malformed `tasks:` array — **one task inside the array, the siblings outside it**. The engine did **not** hard-error; it **silently ran only the one** reviewer (Task 3) and dropped the other four. The controller noticed "the second reviewer didn't run" and re-dispatched four reviewers correctly. Because the failure is *silent partial execution*, not a schema rejection, a **dispatch pre-flight is worth adding**: before firing a batch, state the exact `tasks:[…]` shape and confirm the count matches intent. (Upgrades the run-1 R2-b note: the risk is silent drop, not just a wasted loop.)
- **H-6 (R2-a, confirmed, minor) — todo-status drift.** Improved over run 1 — the controller created todos for all 13 tasks + the final review and updated many at boundaries — but updates weren't religiously per-task (some batching/lag mid-`core`-group), matching the live observation. Candidate fix: `pi-build` nudges a status flip at *each* task boundary. Minor.

**Session id + commit range:** session `019f34d5-43ca-793c-9c44-65609bbc874a`; `feat/weft-stats` `a9fbb86`→`502bc15` (21 commits); 26 subagent children under the session's artifact dir.

---

## 5. Runs 3–4 — the workflow didn't fire (two distinct causes, both fixed `282817d`)

Runs 3 and 4 both failed to run the native pipeline, for two *different* reasons — together they show "the skills are installed" is necessary but not sufficient.

**Run 3 (`019f35c1`, stopped) — the bootstrap didn't inject (infra).** The agent did recon → proposal → `ask_user_question` → then built inline (8 todos, one agent), with **zero** mention of the bootstrap or any pi-* skill. The bootstrap is an *ephemeral per-turn* context injection (never persisted to the transcript — confirmed: the marker appears in no run's JSONL), gated by a single module-level `injectBootstrap` flag (`session_start`→true, `agent_end`→false). Run 3 started with the flag stale-`false`: `agent_end` from a prior in-process run had disarmed it and `session_start` didn't re-fire for the in-process restart. Proven by run 4 — a genuinely fresh `pi` launch injected correctly.
- **Fix H-7:** `pi-bootstrap.ts` re-arms on `before_agent_start` (fires at every agent run, so an in-process restart can't strand it) and injects once per arm; the fragile `agent_end` disarm is gone.

**Run 4 (`019f35dc`, stopped) — bootstrap injected, but the agent reasoned out of the skills (adherence).** Turn-1 thinking listed the native skills, then: *"pi-brainstorm — vague intent → spec. But the user already has a concrete idea… not really vague"* → skipped brainstorm; *"well-defined enough… straight to a plan + TDD… light ceremony"* → wrote the plan **itself** (no `pi-plan`) into the **legacy `docs/superpowers/plans/`** dir (because `pi-plan`, which carries the convention-assertion, never ran), and was about to build inline (no `pi-build`, no dispatch). Root cause: a **trigger-condition gap** — `pi-brainstorm` gated on "vague intent," `pi-plan` on "approved spec," so a concrete-but-unspecified feature (most real requests) matched neither and fell through to inline "light ceremony."
- **Fix H-8:** closed the gap — `_bootstrap.md` states a multi-step feature *always* runs the pipeline and concreteness is not an exemption; `pi-brainstorm` fires for feature work vague **or** concrete (a concrete request still gets a persisted spec); `pi-plan` fires from a spec **or** a concrete approved request (no formal spec required); defense-in-depth line in `pi-brainstorm`'s skip conditions.

**H-8 is the one that matters most.** H-7 only guarantees the skills are *present*; H-8 is why they didn't *fire* even when present. "It's clear, I'll just build it inline" is the exact anti-pattern the native set replaces, and the old descriptions handed the model an easy out. This is the deepest miss-trigger the field test has surfaced.

## 6. Run 5 (`019f35ee`) — pipeline fires (H-7/H-8 validated), two new defects, both fixed (`b793b6f`)

**The core win — H-7 and H-8 both validated.** The bootstrap injected and the agent explicitly followed the pipeline instead of hand-rolling: line 5 *"I'll kick this off through the pi-\* pipeline as the system prompt requires"* → loaded `pi-brainstorm/SKILL.md`; after approval, loaded `pi-plan/SKILL.md`. First run to route a concrete feature *through* the skills rather than inline — exactly what H-8 targeted. (Stopped by the user at the plan stage — 9 tasks, one `[parallel-group: stats-build]` — before `pi-build`.)

**H-5 recurred in `pi-brainstorm` recon (dropped oracle, unrecovered).** The recon batch fired `tasks: [scout]` — oracle silently dropped. *Worse* than run 2's reviewer-drop: the controller never noticed, because it found **stale prior-run artifacts** (a spec + `.sdd/` from run 2/4) and leaned on those + its own fixture re-verification, masking the missing oracle — so oracle's design-challenge never ran. Root cause: the H-5 pre-flight (gotcha 15) lived only in `pi-build`. **Fix:** pre-flight + a Never bullet added to `pi-brainstorm`'s recon. (`pi-debug` audited — single sequential dispatch, not a batch, not exposed.)

**H-9 (new) — spec-approval gate skipped.** The agent fired `ask_user_question` with three *design* questions (top-10 padding, add `Empty.md` fixture, zero-pages avg), the user answered those, and the agent read that as approval — *"recommended picks accepted, spec is locked"* → *"Spec approved. Loading pi-plan"* — with no distinct approve/reject stop. It even quoted the skill's approval rule while violating it. The gate text was correct but not crisp that approval is a step **separate** from clarifications. **Fix:** `pi-brainstorm` and `pi-plan` now state approval is a distinct user "yes," never inferred from clarification answers, never self-declared; Never bullets added.

**Test hygiene:** the stale artifacts that masked the oracle drop are a test-bed problem — `feat/weft-stats` wasn't reset between runs. `PROMPT-TEST-F.md` setup now requires a clean baseline each run. (H-4 planner exit-1 recurred, benign, read past — as expected.)

## 7. Run 6 (`019f361e`) — first fully-clean run on the corrected skills ✅

Clean baseline, corrected skills. Every fix from runs 1–5 held end-to-end:

- **H-7/H-8** ✅ — opened *"I'll follow the pi-brainstorm → pi-plan → pi-build pipeline,"* loaded the skills, followed them through. No inline hand-rolling.
- **H-5** ✅ — recon batch fired `tasks: [scout, oracle]` (n=2). Both dispatched; the pre-flight held, oracle no longer dropped.
- **H-9** ✅ — two design clarifications resolved via `ask_user_question` **first**, then a **distinct** spec-approval stop → user "spec approved"; plan presented → user "plan approved." Approval was a separate explicit "yes," not conflated with the clarifications.
- **H-3** ✅ — `pi-finish` fired: ran the verify gate (final review clean + fresh tests), detected the Forgejo remote, and **presented the full merge / PR / keep / discard menu** — awaiting the user's choice, not hand-parked.
- **Final whole-branch review** ✅ — fired after Task 5 (1 blocking fix resolved + 6 Minor). The per-task loop ran 5 tasks with real review/fix/re-review cycles (caught an unimplemented self-ref filter, missing AAA markers, a duplicated helper, 3 Critical in Task 5 — all fixed and re-reviewed).
- Feature shipped green: 8 packages pass `go vet` + `go test`; branch 7 commits ahead of `main`.

**H-10 (minor, non-blocking) — artifacts in the legacy docs layout.** The spec and plan landed in `docs/superpowers/specs|plans/` (weft's existing docs dir), not the native `docs/specs/` + `docs/plans/` the skill descriptions specify. The agent followed the repo's existing layout — gotcha 14 says "follow the repo's directory layout," which here conflicts with the skills' hardcoded native paths. Non-blocking (artifacts correct + used), but the native paths aren't asserted over a repo's legacy docs layout. **Decision (deferred/accepted):** using the repo's existing docs dir is fine — no skill change now; following an established repo docs convention is acceptable. The skills' hardcoded `docs/specs/`+`docs/plans/` wording is left as-is (low-priority reconciliation later, if ever).

**Other minors:** the plan-authoring `planner` dispatch didn't pin `attested` (empty acceptance) — benign, plan written fine, but `pi-plan` could pin it for consistency with `pi-brainstorm`. The planner chose 5 sequential tasks (no parallel group), so the scaffold-first **batch path was not exercised** on the corrected skills (run 2 exercised it pre-fix) — worth targeting in the next run.

## 8. Run 7 (`019f36cb`) — recon dispatched as singles, not a batch (H-11, fixed `793e42a`)

Stopped early at recon. H-7/H-8 held (loaded `pi-brainstorm`, followed the pipeline), and the agent pre-flighted the *count* ("2 tasks, array will have 2") — so the H-5 drop-guard held and nothing was dropped. But it then fired **two separate `subagent({ agent })` calls** (scout, then oracle) instead of **one** `subagent({ tasks: [scout, oracle] })` batch. Two sync single-dispatches block-wait one at a time → recon ran **sequentially, not in parallel** (gotcha 3: concurrency comes from the `tasks:` array). No data loss, but the parallel-recon step wasn't parallel.

So the recon-dispatch shape is fragile in *two* directions: run 5 dropped a task from the array; run 7 split the batch into singles. **Fix H-11:** `role-wiring.md` gotcha 15 now pre-flights both **shape** (one `tasks:[]` call, never N single dispatches — they serialize) and **count** (no dropped entries); `pi-brainstorm`'s recon states the single-batch shape explicitly with a Never bullet. The batch path (run 7's target) was not reached — still unexercised on the corrected skills since run 2.

## 9. Run 8 (`019f36dd`) — the recon flake is a MiniMax-M3 serialization limit (H-12, fixed `5ab4d1b`)

Recon dropped oracle *again*, but the raw dispatch pinned the true cause. The model emitted `subagent({ tasks: [scout], item: {oracle…} })` — oracle spilled into a **stray `item` key** instead of `tasks[1]`, so the engine ran scout only ("1/1 succeeded"). This happened *after* the agent read the H-11-updated skill + gotcha 15 — the rule was in context, the model still mis-serialized, then **believed it had passed both** (*"I did pass both tasks in a single tasks:[…] array"*).

**Root cause: MiniMax-M3 intermittently mis-serializes a multi-element `tasks[]` array in a tool call** (spills to a stray key / short array) and cannot see its own malformed emission. The pattern confirms it: runs 2 & 6 serialized `[scout, oracle]` correctly; run 5 dropped to `[scout]`; run 7 split into two singles; run 8 spilled to `item:`. ~Coin-flip. **This is a model tool-call reliability limit, not a skill or engine bug** — which is exactly why the pre-flight guards (H-5, H-11) couldn't stop it: a pre-flight is blind to what the model can't see about its own emission.

The agent *did* recover — it noticed "only scout ran" and re-dispatched oracle separately (sequentially). **Fix H-12 formalizes that recovery:** shift the guard from pre-flight to **post-dispatch verify-and-repair** — after any batch, count children that actually ran vs. intended; re-dispatch the missing. Applied to gotcha 15 (the reliable-guard clause), `pi-brainstorm` recon, and `pi-build`'s task-group + reviewer batches — because the *same* flake will silently drop *workers* from the task-group batch (the batch path we're still trying to validate).

(Ruled out: msg 42's read of a "bundled pi-brainstorm" inside the pi-coding-agent package was a *failed path guess* — that path doesn't exist; the agent then read ours. Not a competing skill.)

**Stack constraint (recorded):** on MiniMax-M3, any parallel `tasks[]` batch of 2+ elements has a real chance of a silent short-run; the pipeline must post-verify every batch and repair. A more reliable tool-call model would not need this — worth weighing if the model tier is ever revisited.

## 10. Run 9 (`019f4094`) — H-12 verify-and-repair validated; recon → sequential (H-13, `28536aa`)

Recon mis-serialized *again* — `tasks:[scout]` + a stray `item:` key, oracle dropped (the MiniMax-M3 flake, now runs 5/7/8/9). **But this time the H-12 recovery fired:** the controller detected it — *"Confirmed: only scout ran, oracle was silently dropped (gotcha 15)… re-dispatching oracle"* — and re-ran oracle instead of proceeding on a half-run recon. **That validates the H-12 post-dispatch verify-and-repair in the field.** (Minor: the oracle re-dispatch first tripped `outputMode: "file-only"` without `output:` set → self-corrected; a trivial dispatch-option slip, unrelated to H-12.)

The run stopped mid-recon (at the oracle re-dispatch), so the plan / batch / finish were not reached — the parallel-batch validation is still outstanding.

**Decision → H-13 (`28536aa`): recon is now sequential.** With the 2-element recon batch mis-serializing in 4 of the last 5 runs, "parallel recon" never materialized — every run paid a wasted batch attempt then recovered sequentially anyway. `pi-brainstorm` now dispatches scout, then oracle (then optional researcher), as sequential single dispatches: reliable, trivial latency cost. This reverses H-11's "recon must be one batch." `pi-build`'s genuine worker task-group batch is unchanged — concurrency pays there, and it keeps gotcha-15's post-verify.

## 11. Carry-forward lessons

- **Bootstrap is part of the skill-set change surface.** Any future rename/rebuild of `pi/skills/*` must update `pi/extensions/_bootstrap.md` in the same change, or every fresh session advertises a phantom set. (Run-1 root cause; add to the skill-set change checklist.)
- **A native run has two out-of-repo prerequisites** (fresh session for the bootstrap; `agentOverrides` in `settings.json`) that the in-repo skills can't self-check — the protocol's setup section must call both out (now does).
- **Run-2 fixes implemented (`94a53cc`):** H-3 — `pi-build` now has a "Hand off to pi-finish (terminal step)" section + Never bullets (firing `pi-finish` is the build's last step; parking a review-clean branch is not a substitute); H-5 — new role-wiring **gotcha 15** (batch dispatch pre-flight: a task outside the `tasks[]` array is silently dropped) + `pi-build` pre-flights both the worker and reviewer batches; H-6 — `pi-build` keeps the todo tracker in lockstep with the ledger (flip at each boundary; never run more than one task ahead). **H-4 deferred** (low-priority; the exit-1 is benign and handled). Next 1–2 runs validate the corrected skills toward the stability bar.

- **"Installed" ≠ "fired."** A skill set needs (a) reliable injection of its bootstrap and (b) descriptions whose trigger conditions actually match real requests. Runs 3–4 failed on each, separately. Test both.
- **The bootstrap is an ephemeral per-turn injection** (not persisted to the transcript), so its firing can't be audited from the JSONL — only inferred from the agent's turn-1 behavior. Its reliability rests entirely on the extension's arm/inject lifecycle; keep that lifecycle robust to in-process restarts.

- **A gate correct in prose is not a reliable gate.** `pi-brainstorm`'s approval text was right, yet the agent conflated clarification-question answers with approval and self-declared it. Gates must say approval is a *separate, explicit* user step — never inferred, never self-declared (run 5, H-9).
- **A guard added to one skill must be added to every skill with the same dispatch shape.** H-5 recurred because the batch pre-flight (gotcha 15) was only in `pi-build`, not `pi-brainstorm`'s recon. When a shared-reference gotcha gets a skill-side reminder, audit *all* batch sites.
- **Stale test artifacts can mask a defect.** The leftover spec/`.sdd/` from prior runs is what hid the dropped oracle in run 5 — the controller reconciled against them instead of noticing recon ran short. Clean baseline per run.

- **A guard that fixes one manifestation of a dispatch bug may not cover its siblings.** H-5's count-check (from run 5's dropped task) didn't stop run 7's split-into-singles — same construct (`tasks:[]` batch), different way of getting it wrong. Pin the *shape* of a construct, not just the one failure you saw.

- **Some failures are the model, not the skill.** When a prose guard doesn't hold across retries (H-5 → H-11 → still failing three different ways), stop adding wording and suspect a model-capability limit. Switch from *prevention* (a pre-flight the model can't honor, because it can't see its own malformed tool-call) to *detection + repair* (a post-dispatch check the model can do — count what ran, re-dispatch the missing).

- **A guard that always *recovers* can still hide that the guarded operation isn't worth doing.** H-12 made the recon batch correct every time — but it mis-serialized so often (4 of 5 runs) that the batch bought nothing over dispatching sequentially, while still paying the attempt+repair each run. When recovery fires on almost every run, question the *operation*, not just the guard (H-13).

## 12. Provenance

- Run 1: session `019f34c6-58e9-71a7-a8bd-085cb7cb9776` (`~/.pi/agent/sessions/--var-home-user-Development-Projects-fiatcode-weft--/`), HTML export in the weft repo. Recon-only; voided on setup.
- Fixes: `7b37148` (bootstrap → native set); `agentOverrides` applied to `~/.pi/agent/settings.json` by the user (verified against `agentOverrides.example.json`).
- Protocol: `pi/PROMPT-TEST-F.md` (retargeted, `baf0df4`). Design/plan: `pi/NATIVE-REBUILD-DESIGN.md`, `pi/NATIVE-REBUILD-PLAN.md`.
