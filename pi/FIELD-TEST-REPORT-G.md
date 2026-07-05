# Field-Test Report G — stack comparison: hardened pi-* + Bailon vs. upstream superpowers + tintinweb

**What this is:** a head-to-head of two whole *stacks* on the same feature, to answer a single question —
**was the superpowers→pi-\* port + hardening worth it, versus just running upstream `obra/superpowers` on a
Claude-Code-style subagent extension?**
**Test project:** `weft` (`fiatcode/weft`, branch `feat/weft-stats`) — real Go/Bubble Tea TUI over a Logseq graph.
**Feature:** `weft stats` — the same natural-driving Test F prompt used across Report F.
**Date:** 2026-07-05.
**Verdict:** the **new stack (upstream superpowers + tintinweb) is the chosen default going forward** — primarily on a
*maintenance* argument, not on a single-run diff. The hardened pi-* stack is **kept as a fallback**; the chosen future
direction for it is to **build a native skill set *around* Bailon's `npm:pi-subagents`** (not another port — see §4).

> Durable copy (version-controlled in `ai-stack/pi/`). Runs happened on the scratch `feat/weft-stats` branch;
> session data survives under `~/.pi/agent/sessions/…`.

---

## 1. The two stacks

| | **Old stack (Arm A)** | **New stack (Arm B)** |
|---|---|---|
| Skills | hardened **pi-\*** family (this repo) | vanilla **`obra/superpowers`** (upstream) |
| Extension | **`pi-subagents`** by Nico Bailon (0.33.1) | **`@tintinweb/pi-subagents`** (0.13.0) |
| Dispatch API | `subagent({agent, tasks[], acceptance, completionGuard, worktree})`, 8 named roles | `Agent({subagent_type, run_in_background, isolation})`, 3 builtins + `.pi/agents/*.md` custom types |
| Quality gate | infra-level `acceptance` gates + explicit `reviewer` dispatches | explicit review as a *workflow step* (no infra acceptance gate) |
| Representative run | **run 6** — session `019f2d91` (last clean old-stack run) | session `019f2e21` (clean new-stack run) |

**Honest caveat on the method:** both variables changed together (skills *and* extension), so this compares whole
*stacks*, not skills-vs-extension in isolation. That's the right question for the decision (keep porting, or adopt
upstream+tintinweb) — but it can't attribute a difference to one variable alone.

**Arm A caveat:** run 6 predates `e5da09b` (the fix that makes the final whole-branch review a mandatory gate). So on
the review-completeness axis, Arm A is measured *before* its own fix — see §3.1.

---

## 2. Head-to-head

| Dimension | Old stack (run 6) | New stack (`019f2e21`) |
|---|---|---|
| **Shipped & correct** | ✅ vet/build/test green, feature works | ✅ vet/build/test green, `weft stats` runs (16 pages, orphans, …) |
| **Artifacts** | spec (471L) + plan (1880L) in pi-native `docs/specs/`+`docs/plans/`, `pi-*` names | spec + plan in `docs/superpowers/`, `superpowers:*` names |
| **Execution shape** | **hybrid** — one clean 3-worker worktree batch (`5436d7fc_worker_0/1/2`, all `exit=0`, M2.7:high) + sequential tasks done **inline** by the controller | **full SDD** — 12 `Agent` dispatches, heavy worktree isolation (51 mentions), parallel throughout |
| **Per-task review** | ❌ none for the inline tasks | ✅ real per-task reviews |
| **Final whole-branch review** | ❌ **skipped** (the run-6 finding → `e5da09b`) | ✅ **ran, drove real fixes** (fixture-pin tighten, DRY refactor, `--graph` edge cases), "ready to merge" ×4 |
| **TDD** | ✅ per-metric red→green | ✅ per-metric red→green |
| **Friction** | low; but end-of-run squash (`17c732a`) dropped the spec/plan from the shipped tree | moderate; long loop (577 msg entries, 139 bash), `--graph` thrash (4 fix commits), 2 mid-run user questions |
| **Cost** | lean — 3 M2.7 workers (~51 turns, ~$0.57 each) + inline controller | high — 12 subagents + a long controller loop (exact tokens not cleanly extractable from tintinweb artifacts) |
| **Run-to-run variance** | run 5 aborted (contamination); run 6 clean | broken first attempt (`019f2dca`) went fully inline, 0 dispatches; clean re-run used subagents properly |

---

## 3. Honest reading (not a rubber-stamp)

### 3.1 The new stack ran a *more proper* process — but part of that gap is already closed
Arm B did the per-task **and** final whole-branch review end-to-end, with review actually catching and fixing defects.
That's a real, legitimate reason to prefer it. **But the single biggest gap in Arm A — the skipped final review — is
exactly what `e5da09b` fixes.** Run 6 predates it; the fixed old stack was deliberately not re-run. So Arm B's
process-completeness edge over the *current* old stack is smaller than the run-6 diff suggests.

### 3.2 "No contamination" is a tautology for the new stack, not a win
Upstream superpowers *is* the `docs/superpowers/` + `superpowers:*` convention, so it cannot be contaminated by its own
artifacts. Arm A's run 6 actually handled weft's legacy artifacts *well* (pi-native dirs, `pi-*` names — validating
`d058f3a`). Contamination is a non-differentiator here.

### 3.3 The old stack was leaner
One tight 3-worker batch vs. 12 dispatches + `--graph` churn, at meaningfully lower cost. For a clear 7-task feature,
Arm A's minimal-ceremony shape was efficient.

### 3.4 The decisive argument is maintenance, not the run diff
The new stack delivers a correct SDD cycle **out of the box, upstream-tracked, with no `acceptance`/`completionGuard`
machinery** — and that machinery was the single largest source of defects across the entire Test E + F arc:
- the `reviewed`-gate hang on doc-authoring dispatches (gotcha 12),
- `acceptance` having **no `agentOverrides` field** so the pin was controller-applied and kept getting dropped,
- the `completionGuard` exit=1 bug on advisor roles.

The port bought named roles + acceptance gates; **the gates cost more than they returned.** Getting the proper process
without maintaining any of that is the strongest reason to switch — stronger than any single run.

---

## 4. Decision

- **Adopt the new stack (upstream `obra/superpowers` + `@tintinweb/pi-subagents`) as the default.** Chosen for
  robustness + zero maintenance of the acceptance-gate layer, not for the run-6 diff.
- **Keep the hardened pi-\* skills as a fallback** — they remain a working, field-hardened stack on Bailon's extension
  (`npm:pi-subagents`), and the skill *content* (the SDD discipline, contamination guards, parallel-group/scaffold-first
  rules, the final-review gate) is independently valuable.
- **Chosen future direction (2026-07-05): build a native skill set *around* Bailon's `npm:pi-subagents`** — not another
  *port*. The reframe: superpowers' review-as-explicit-step fought Bailon's review-as-infra-acceptance-gate, and *that
  impedance mismatch* was the root of the Test E/F friction — not a defect in the extension. So invert the question —
  the engine's primitives become the spec (named roles, `chains`, `tasks[]` batches, per-role model policy, TUI
  clarification, `contact_supervisor`); superpowers contributes only harness-agnostic *discipline* (TDD,
  systematic-debugging, verification, review rigor, brainstorm→spec→plan). Quality gating stays in explicit `reviewer`
  dispatches with **acceptance kept minimal** (`none`/`checked`) — never the `reviewed` gate that caused gotcha-12.
  **Per-role model routing (worker→M2.7, reviewer/oracle→M3) is a first-class design element** — the differentiated
  strength the tintinweb stack flattens (its run collapsed all 12 dispatches to a single MiniMax-M3 because upstream
  hardcodes sonnet/opus and tintinweb's frontmatter pin overrode them). The Test E/F hardening lessons carry forward as
  stack-independent content (§5). *(Supersedes the earlier "re-port onto tintinweb's Agent API" idea — the reframe is
  build-native, not translate-again.)*

---

## 5. What each run's insights fed back into the skills (still valid regardless of stack choice)
The Test E/F hardening produced skill *content* that is stack-independent and worth carrying into any future re-port:
size→mode routing, spec/plan persistence + `pi-*` naming over legacy artifacts (gotcha 13), parallel units must be
independently *buildable* (scaffold-first), batch workers must not escalate mid-batch, and the final whole-branch review
as a mandatory completion gate. See Reports E and F for the derivations.

## 6. Data provenance
- Old stack (Arm A): run 6 — session `019f2d91`; feature history in `feat/weft-stats` reflog (`cda4d7c` spec+plan;
  squash `17c732a`). Full run analysis in `FIELD-TEST-REPORT-F.md` §3.6.
- New stack (Arm B): clean run — session `019f2e21` (branch `feat/weft-stats`, `docs/superpowers/` spec+plan dated
  2026-07-05); broken first attempt — session `019f2dca` (0 dispatches, inline).
- Both natural-driving Test F on `weft` (`ai-stack/pi/PROMPT-TEST-F.md`).
