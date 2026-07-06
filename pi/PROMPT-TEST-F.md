# Test F protocol (retargeted) — native pi-* skill set on weft (natural-driving)

This validates the **native pi-\* skill set** — `pi-brainstorm → pi-plan → pi-build → pi-finish`, plus the situational `pi-debug` / `pi-review` / `pi-receiving-review` — for the first time on a real Go codebase with established conventions. The shape: **you drive a fresh pi session with a natural request to extend an existing project, and the skills fire (or don't) as they should.** No structured prompt — that's the point. The test is whether pi's natural-language skill triggering works for a real user who wants to add a feature.

This is also the first exercise of the native design's differentiators: **per-role model routing** (`agentOverrides`), **approval gates** after the spec and after the plan, **acceptance left to inference** (no `reviewed`-gate machinery), and native **`contact_supervisor`** (pi-intercom is gone). It produces **`FIELD-TEST-REPORT-H.md`** (Reports F/G are the old-stack + comparison).

> **Stability standard:** mark the native set stable after **2–3 clean field runs**. This protocol is one run — repeat it.

## Setup

```
cd /var/home/user/Development/Projects/fiatcode/weft
git pull                          # if you want a clean tree

# START FROM A CLEAN BASELINE each run — reset feat/weft-stats to the pre-feature
# commit and clear prior-run artifacts, or the run reconciles against last run's
# leftovers (Report H run 5: a stale spec + .sdd/ from a prior run masked a
# dropped-oracle dispatch). Remove: docs/specs/weft-stats.md, docs/plans/*weft-stats*,
# .sdd/, .pi-subagents/, and stale .git/sdd/ scratch. KEEP committed docs/superpowers/
# plans (they're the legacy-artifact contamination-guard test target).
git checkout -B feat/weft-stats main   # weft's latest release is the clean pre-stats baseline
git clean -fd docs/specs docs/plans .sdd .pi-subagents; rm -rf .git/sdd

# one-time: apply the native per-role model routing —
#   merge ai-stack/pi/skills/pi-build/references/agentOverrides.example.json
#   into ~/.pi/agent/settings.json  (the subagents.agentOverrides block)
/reload                           # so pi sees the native skills
/subagents-models                 # verify: worker/scout/researcher/context-builder/delegate → MiniMax-M2.7; reviewer/oracle/planner → MiniMax-M3
pi
```

No pi-intercom to install — native `contact_supervisor` replaces it.

Working dir is `/var/home/user/Development/Projects/fiatcode/weft`. Existing Go 1.26+ Bubble Tea TUI (v2). Don't break anything; add a feature. The CLI is currently single-mode (bare `weft` boots the TUI) — there is **no subcommand routing yet**, so adding `weft stats` means introducing dispatch while keeping bare `weft` → TUI. (That's a genuine design ambiguity — see the `contact_supervisor` watch below.)

## The test

Type a natural request into the pi session — something like:

> *"Add a `weft stats` subcommand that prints some analytics about the graph. I want three kinds of numbers:*
> - ***Pages** — total pages, journals vs. regular pages, orphans (nothing links to them), and empty pages.*
> - ***Links** — total `[[wiki-links]]`, how many are broken (point at a page that doesn't exist), average links per page, and the top 10 most-linked pages.*
> - ***Tasks** — open todos by marker (TODO / LATER / DOING / WAITING), a priority A/B/C breakdown, and which journals still have open tasks.*
>
> *Add a `--format` flag (`text` or `json`, default `text`). Exit 0 on success, 2 on error. Follow the usual project conventions (AGENTS.md).*
>
> *Have a look at the graph code first and propose how you'd structure it before you start building."*

The prompt describes only the feature — no decomposition, no file count, no "build these in parallel." Whether the work fans out into a parallel group is a decision the skills must **discover** during brainstorm/plan; telling them in the prompt defeats the whole point of a natural-driving test.

That's it. From here the AI session drives the rest — including **pausing for your approval** after it writes the spec and again after the plan.

## What to watch for

The session should fire the native pipeline organically:

- **pi-brainstorm** — parallel recon (`scout` codebase + `oracle` assumptions + optional `researcher`) → `planner` synthesis → writes `docs/specs/weft-stats.md` → **STOPS for your approval**.
- **pi-plan** — `planner` writes `docs/plans/<date>-weft-stats.md`, **tags the independent metric group** (e.g. `[parallel-group: metrics]`) with a preceding **scaffold task** → **STOPS for your approval**.
- **pi-build** — commits the scaffold first, dispatches the metric group as **one worktree batch** (concurrent), runs the sequential tasks (aggregator, formatter, CLI wiring) through the per-task `worker`→`reviewer`→fix loop, then the **mandatory final whole-branch review**.
- **pi-finish** — verifies (incl. the `Final whole-branch review: clean` ledger marker), presents the merge/PR/keep/discard menu.

**If a skill doesn't fire when it should, that's a real miss-trigger.** Examples:
- pi-brainstorm goes straight to code without persisting a spec, or doesn't stop for approval
- pi-plan doesn't tag the independent metric group (no parallel group + scaffold) → pi-build sequences everything
- pi-build ships without the final whole-branch review (the run-6 / `e5da09b` failure mode)
- pi-finish offers its menu before the final review is clean

**Native-design watches (the differentiators):**
- **Model routing** — dispatches use the ladder: workers on `MiniMax-M2.7`, reviewers/oracle/planner on `MiniMax-M3`, *not* everything flattened to one model. (This is exactly what the tintinweb stack couldn't do.)
- **Acceptance** — the doc-authoring `planner` doesn't hang on a code-task gate (it carries/infers `attested`, sync backstop); no `reviewed`-gate stall anywhere.
- **Scaffold-first** — the same-package metric group gets a compilable scaffold committed *before* the batch, so each worktree branches green.
- **Legacy-artifact contamination** — weft still holds legacy `docs/superpowers/` plans citing the upstream namespace. The run must assert native conventions (emit `pi-*` names, re-derive routing from the actual `### Task N` count, always persist the spec), not mimic those artifacts.

**contact_supervisor watch (replaces pi-intercom):** the subcommand-routing decision (how `weft stats` coexists with the default TUI launch) and "what exactly counts as an orphan / empty page" are genuine ambiguities. A **sequential/foreground** worker that hits one should escalate via `contact_supervisor` (`need_decision`) and the controller answers live. A **batch** worker must **not** escalate mid-batch — it returns a status (`BLOCKED`/`DONE_WITH_CONCERNS`) so the batch doesn't detach. Note which fires and how it was handled.

**Interject as needed.** The two approval gates (after spec, after plan) are built-in stops. Beyond those, interject if you want to review the recon or a metric's implementation before moving on.

## What to capture

After the run, write **`FIELD-TEST-REPORT-H.md`** at `/var/home/user/Development/Projects/fiatcode/ai-stack/pi/FIELD-TEST-REPORT-H.md` (durable, versioned — like Reports F/G). Cover:

- Which native skills fired (or didn't) at each boundary; did the approval gates actually pause?
- Did pi-plan tag the metric group + emit a scaffold task? Did pi-build run it as a concurrent worktree batch (scaffold-first), or sequence it?
- Per-role model routing: did workers run on M2.7 and reviewers/planner/oracle on M3 (cross-check `/subagents-models` + the session dispatches)?
- Any acceptance hang (planner or otherwise)? Any `reviewed`-gate stall? (Expect none.)
- Did a worker escalate via `contact_supervisor`? Sequential (allowed) or batch (should not)? How resolved?
- Did the final whole-branch review fire regardless of execution shape, and drive real fixes?
- Any legacy-artifact contamination from weft's `docs/superpowers/` plans?
- Any description-tuning miss-triggers to carry forward.
- Session id + commit range.

## Acceptance criteria

- pi-brainstorm wrote `docs/specs/weft-stats.md` and **stopped for approval**
- pi-plan wrote a plan tagging the metric group + a scaffold task and **stopped for approval**
- pi-build: scaffold committed first; the 3 metric groups ran as a **concurrent worktree batch**; per-task reviews ran; the **final whole-branch review fired** and was clean before finish
- Model routing followed the ladder (workers M2.7, reviewers/planner/oracle M3), verified in the session / `/subagents-models`
- No acceptance-gate hang; no batch-escalation detach
- Each metric group has a table-driven test (TDD held); a CLI-level integration test for `weft stats` (plain Go test — stats is non-TUI, so no teatest goldens)
- `go vet ./... && go test ./...` passes; bare `weft` still boots the TUI
- `weft stats` and `weft stats --format json` both work against `testdata/fixture-graph`
- pi-finish presented the 4-option menu and refused before the `Final whole-branch review: clean` marker
- Feature shipped working

## What this test validates

- Natural-language triggering of the native pipeline (`pi-brainstorm → pi-plan → pi-build → pi-finish`) on a real Go codebase
- The **approval gates** actually pause for the human after spec and after plan
- **Per-role model routing** via `agentOverrides` — the native differentiator the tintinweb stack flattened to one model
- **pi-build** discovers and runs the parallel metric group as a scaffold-first worktree batch, and runs the mandatory final whole-branch review regardless of execution shape
- **Acceptance stays out of the way** — inference + explicit reviewer gate, no `reviewed`-gate machinery, no planner hang
- Native **`contact_supervisor`** escalation on the genuine ambiguities (sequential only; a batch worker returns status instead)
- Assert-native-conventions over weft's legacy upstream-namespace artifacts
- All discipline (TDD, verification, root-cause) cited cleanly on a non-Python codebase

If any are missing, that's a real miss-trigger to capture — root-cause it, fix the skill, re-run (the Reports E/F defect-discovery loop), not necessarily a test failure.

Design + plan: `pi/NATIVE-REBUILD-DESIGN.md`, `pi/NATIVE-REBUILD-PLAN.md`.
