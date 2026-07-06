# Field-Test Report H — native pi-* skill set, first field validation on weft

**What this is:** the first natural-driving field validation of the **native `pi-*` skill set** (the rebuild — `pi-brainstorm → pi-plan → pi-build → pi-finish` + situational `pi-debug`/`pi-review`/`pi-receiving-review`), replacing the ported `pi-*` family. Protocol: `pi/PROMPT-TEST-F.md` (retargeted). Reports F/G cover the old stack + the stack comparison; this is the native set's own validation.
**Test project:** `weft` (`fiatcode/weft`, branch `feat/weft-stats`) — real Go 1.26 / Bubble Tea TUI over a Logseq graph.
**Feature:** `weft stats` — page / link / task analytics, `--format text|json`, exit 0/2 (same feature as Test F).
**Stack under test:** native `pi-*` skills @ `ai-stack/pi/skills` + `pi-subagents` 0.33.1 + MiniMax-M3 / M2.7 (per-role via `agentOverrides`).
**Stability bar:** mark stable after **2–3 clean field runs** (the user's standard).
**Verdict:** 🟢 **Run 2 = strong pass.** Full native pipeline fired (`pi-brainstorm → pi-plan → pi-build`), both approval gates paused, per-role model routing resolved correctly, final whole-branch review drove a fix wave + re-review, feature shipped green. Blemishes: `pi-finish` didn't fire (controller hand-parked the branch), one silently-malformed reviewer batch (self-corrected), some todo-status drift, non-fatal acceptance exit-1 noise on planner dispatches. **1–2 more clean runs to mark stable.**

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

## 5. Carry-forward lessons

- **Bootstrap is part of the skill-set change surface.** Any future rename/rebuild of `pi/skills/*` must update `pi/extensions/_bootstrap.md` in the same change, or every fresh session advertises a phantom set. (Run-1 root cause; add to the skill-set change checklist.)
- **A native run has two out-of-repo prerequisites** (fresh session for the bootstrap; `agentOverrides` in `settings.json`) that the in-repo skills can't self-check — the protocol's setup section must call both out (now does).
- **Run-2 fixes implemented (`94a53cc`):** H-3 — `pi-build` now has a "Hand off to pi-finish (terminal step)" section + Never bullets (firing `pi-finish` is the build's last step; parking a review-clean branch is not a substitute); H-5 — new role-wiring **gotcha 15** (batch dispatch pre-flight: a task outside the `tasks[]` array is silently dropped) + `pi-build` pre-flights both the worker and reviewer batches; H-6 — `pi-build` keeps the todo tracker in lockstep with the ledger (flip at each boundary; never run more than one task ahead). **H-4 deferred** (low-priority; the exit-1 is benign and handled). Next 1–2 runs validate the corrected skills toward the stability bar.

## 6. Provenance

- Run 1: session `019f34c6-58e9-71a7-a8bd-085cb7cb9776` (`~/.pi/agent/sessions/--var-home-user-Development-Projects-fiatcode-weft--/`), HTML export in the weft repo. Recon-only; voided on setup.
- Fixes: `7b37148` (bootstrap → native set); `agentOverrides` applied to `~/.pi/agent/settings.json` by the user (verified against `agentOverrides.example.json`).
- Protocol: `pi/PROMPT-TEST-F.md` (retargeted, `baf0df4`). Design/plan: `pi/NATIVE-REBUILD-DESIGN.md`, `pi/NATIVE-REBUILD-PLAN.md`.
