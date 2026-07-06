# Field-Test Report H — native pi-* skill set, first field validation on weft

**What this is:** the first natural-driving field validation of the **native `pi-*` skill set** (the rebuild — `pi-brainstorm → pi-plan → pi-build → pi-finish` + situational `pi-debug`/`pi-review`/`pi-receiving-review`), replacing the ported `pi-*` family. Protocol: `pi/PROMPT-TEST-F.md` (retargeted). Reports F/G cover the old stack + the stack comparison; this is the native set's own validation.
**Test project:** `weft` (`fiatcode/weft`, branch `feat/weft-stats`) — real Go 1.26 / Bubble Tea TUI over a Logseq graph.
**Feature:** `weft stats` — page / link / task analytics, `--format text|json`, exit 0/2 (same feature as Test F).
**Stack under test:** native `pi-*` skills @ `ai-stack/pi/skills` + `pi-subagents` 0.33.1 + MiniMax-M3 / M2.7 (per-role via `agentOverrides`).
**Stability bar:** mark stable after **2–3 clean field runs** (the user's standard).
**Verdict:** 🚧 **IN PROGRESS** — run 1 voided on setup gaps (fixed); run 2 pending.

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
| 2 | _(pending)_ | 🚧 in progress | Both prereqs fixed. Fresh session; natural prompt. — _fill in_ |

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

## 4. Run 2 — results (to fill)

Fresh session, both prereqs in place, natural prompt from `PROMPT-TEST-F.md`.

**Pipeline firing:**
- [ ] `pi-brainstorm` fired → parallel recon (scout + oracle [+ researcher?]) → `planner` synthesis → wrote `docs/specs/weft-stats.md` → **stopped for approval**
- [ ] `pi-plan` fired → wrote `docs/plans/…` → tagged the independent metric group `[parallel-group: …]` + a scaffold task → **stopped for approval**
- [ ] `pi-build` fired → committed scaffold first → ran the metric group as one **concurrent worktree batch** → per-task `worker`→`reviewer`→fix loop for sequential tasks → **mandatory final whole-branch review** → emitted `Final whole-branch review: clean` ledger marker
- [ ] `pi-finish` fired → verified (incl. the marker gate) → 4-option menu

**Native differentiators:**
- [ ] Model routing per ladder (workers M2.7, reviewer/oracle/planner M3) — cross-check `/subagents-models` + the session's per-dispatch models
- [ ] No acceptance-gate hang (planner doc-authoring inferred/carried `attested`); no `reviewed`-gate stall
- [ ] Scaffold-first: compilable scaffold committed before the batch; each worktree branched green
- [ ] `contact_supervisor` on a genuine ambiguity (subcommand routing / orphan+empty definitions) — sequential worker escalated live? batch worker returned status instead of escalating?
- [ ] Asserted `pi-*` conventions over weft's legacy `docs/superpowers/` + `.git/sdd/` artifacts

**Feature correctness:**
- [ ] `go vet ./... && go test ./...` green; bare `weft` still boots the TUI
- [ ] `weft stats` and `weft stats --format json` work against `testdata/fixture-graph`
- [ ] Each metric group has a table-driven test (TDD held) + a CLI-level integration test

**New defects / miss-triggers:**

_Live observations (run in progress — user-reported, to confirm against the export):_

- **R2-a — todo/ledger status not kept current during work.** The controller didn't keep its progress status updated *as it worked* (stale todos mid-execution). `pi-build` carries a `.sdd/<plan-stem>-progress.md` ledger but the as-you-go update discipline is too loose. Candidate fix: nudge a status update at **each task boundary** (open task → in-progress → complete + ledger line the moment a review comes back clean), not batched at the end; possibly a "never run more than one task ahead of the ledger" red flag. _Not yet implemented (standby)._
- **R2-b — malformed parallel dispatch, self-corrected next loop.** The first parallel `subagent({ tasks: [...] })` batch was malformed; the engine's schema validation rejected it; the controller fixed it on the next loop. Not a correctness hole (engine caught it) — a wasted loop. Candidate fixes: (1) a **dispatch pre-flight** — write the exact `tasks: [...]` shape and check it against role-wiring's dispatch-shape gotchas before firing; (2) a copy-exact correct batch example in `pi-build` so the shape is unambiguous; (3) `clarify: true` on the first batch dispatch (native TUI preview/edit before execution). _Want the exact malformed shape from the export to pick the right fix. Not yet implemented (standby)._

**Session id + commit range:** _(fill)_

---

## 5. Carry-forward lessons

- **Bootstrap is part of the skill-set change surface.** Any future rename/rebuild of `pi/skills/*` must update `pi/extensions/_bootstrap.md` in the same change, or every fresh session advertises a phantom set. (Run-1 root cause; add to the skill-set change checklist.)
- **A native run has two out-of-repo prerequisites** (fresh session for the bootstrap; `agentOverrides` in `settings.json`) that the in-repo skills can't self-check — the protocol's setup section must call both out (now does).

## 6. Provenance

- Run 1: session `019f34c6-58e9-71a7-a8bd-085cb7cb9776` (`~/.pi/agent/sessions/--var-home-user-Development-Projects-fiatcode-weft--/`), HTML export in the weft repo. Recon-only; voided on setup.
- Fixes: `7b37148` (bootstrap → native set); `agentOverrides` applied to `~/.pi/agent/settings.json` by the user (verified against `agentOverrides.example.json`).
- Protocol: `pi/PROMPT-TEST-F.md` (retargeted, `baf0df4`). Design/plan: `pi/NATIVE-REBUILD-DESIGN.md`, `pi/NATIVE-REBUILD-PLAN.md`.
