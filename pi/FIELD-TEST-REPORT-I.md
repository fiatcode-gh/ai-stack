# Field-Test Report I — native pi-* skill set on the tintinweb engine

**What this is:** first field validation of the native `pi-*` set after the **Bailon → tintinweb engine migration** (`pi/TINTINWEB-MIGRATION-BRIEF.md`). Report H validated the set on Bailon's `pi-subagents` (closed at run 11, stable); this report covers the same set re-homed on tintinweb's `@tintinweb/pi-subagents` — the `Agent` tool, per-agent model in `.pi/agents/*.md` frontmatter, and spec/plan authoring inlined into the controller.
**Test project:** `weft` (`fiatcode/weft`, branch `feat/experimental`) — Go 1.26 / Bubble Tea TUI over a Logseq graph.
**Feature:** three read-only CLI subcommands — `weft orphans` / `backlinks` / `todos`.
**Stack under test:** native pi-* skills @ `ai-stack/pi/skills` + `@tintinweb/pi-subagents` 0.13.0 + MiniMax-M3 (controller + `reviewer`) / M2.7 (`worker`), routed via agent frontmatter.
**Stability bar:** 2–3 clean field runs.
**Verdict:** 🟢 **Run 1 = clean end-to-end pass — the port works.** Full pipeline `pi-brainstorm → pi-plan → pi-build → pi-finish`; **every subagent dispatch is the tintinweb `Agent` tool** (zero Bailon `subagent`); models resolved from frontmatter (`worker`→M2.7, `reviewer`→M3, no per-dispatch `model:`); per-task `worker`→`reviewer`→fix loop ran (T1 took a fix cycle); final whole-branch review clean; `pi-finish` presented the merge/PR/keep/discard menu; feature shipped green (`3b049de`, 8/8 packages). The **`tasks[]` mis-serialize class (half of Report H's findings) is structurally gone** — parallelism is now individual `Agent(run_in_background)` calls, no array to fumble. **The inlined spec authoring + self-review (migration D1) paid off visibly:** the controller caught two real bugs in its *own* spec on the self-review re-read. Three findings, none blocking: **I-1** (todos didn't render — a widget-display matter, not a skill bug), **I-2** (brainstorm skipped the open design-shaping beat before writing — fixed `3953800`), **I-3** (parallel worktree path still unexercised — planner sequential, 4th run; **decided: leave the planner alone, close the mechanic opportunistically — the stability bar doesn't depend on it**). **Run 2 (`019f4647`) = a second clean end-to-end pass, and validated the I-2 fix** — brainstorm presented the design shape with an explicit "what would you change?" beat *before* writing (row 32), self-review again caught real spec drift, and the run root-caused I-1 (rpiv-todo loses its *own* task state mid-run; the `.sdd` ledger held, so build correctness was never at risk). **2 of the 2–3 clean-run bar — one more clean run marks the tintinweb set stable.**

## 1. Setup prerequisites

- **tintinweb enabled, Bailon disabled** — `packages` carries `@tintinweb/pi-subagents`; `npm:pi-subagents` (Bailon) removed, so only the `Agent` tool is present (not two competing dispatch tools).
- **Agents installed** — `pi/agents/{worker,reviewer}.md` symlinked into `~/.pi/agent/agents/`; `/agents` lists both.
- **Fresh session** — the bootstrap injects the tintinweb-updated pipeline descriptions.

## 2. Run log

| Run | Session | Outcome | Notes |
|---|---|---|---|
| 1 | `019f45be` (2026-07-09T07:19Z) | 🟢 **clean pass** (complete) | Full pipeline on tintinweb; `Agent`-tool dispatch, frontmatter model routing; per-task `worker`→`reviewer`→fix loop (T1 fix cycle); final review clean; `pi-finish` menu → user chose "keep"; shipped `3b049de`, `go test ./...` 8/8 green. Findings I-1/I-2/I-3. §3. |
| 2 | `019f4647` (2026-07-09T09:49Z) | 🟢 **clean pass** (complete) | Full pipeline; **I-2 validated** — design-shaping beat fired (row 32 "what would you change?" → approved → *then* spec); self-review caught 4 drifted line-refs. `worker`→`reviewer`→fix loops (T1, T3); whole-branch review → fix → re-review → `pi-finish` menu; shipped `feat/cli-subcommands`, 6 commits, 7 packages green. Spec landed in native `docs/specs/`. **I-1 root-caused** (todo state lost mid-run; ledger held). §4. |

## 3. Run 1 (`019f45be`) — results + findings

**Validation (the port):**
- [x] Pipeline fired and was followed: `pi-brainstorm` (row 4) → `pi-plan` (row 74) → `pi-build` (row 107) → `pi-finish` (row 233). Distinct spec ("spec approved", row 73) + plan ("plan approved", row 106) gates.
- [x] **tintinweb dispatch throughout** — every subagent call is `Agent({ subagent_type: … })`; **zero** Bailon `subagent(...)`. `model` unset on all dispatches → resolved from `worker.md`/`reviewer.md` frontmatter (M2.7 / M3).
- [x] Per-task `worker`→`reviewer`→fix→re-review (T1 scaffold took a real fix cycle: rows 128→138→151→160). T2/T3/T4 each `worker`→`reviewer`.
- [x] **Final whole-branch review** dispatched (`reviewer`, row 216) → clean, "Ready to merge" (row 237).
- [x] `pi-finish` ran the verify gate (final-review-clean ledger marker + fresh `go test ./...` 8/8, row 239), detected the Forgejo remote, and **presented the merge/PR/keep/discard menu** (row 244) — user chose "keep" (row 245).
- [x] Shipped green: `28b93ed` → `3b049de`; feature works.
- [x] **No mis-serialize** — parallelism model is individual `Agent` calls, so there is no `tasks[]` array to short-run. The entire H-5/11/12/13/15 failure class is structurally absent.
- [x] **D1 (inline spec + self-review) validated in the field** — the controller authored the spec incrementally (rows 30–69), then on the self-review re-read caught **two real bugs in its own spec**: the orphans example was wrong against the actual fixture (`proj/nested` is linked, not orphaned — row 50) and a backlinks lexical-ordering bug (digits sort before letters — row 68). That is exactly the second-set-of-eyes value the `planner` subagent used to provide, now inline.

### Findings

- **I-1 (not a skill bug) — todos didn't render in the widget.** The controller created its task list with the *correct* `todo({ action: "create", subject: … })` shape (row 122), and later `todo` `update`/`list` by id worked — so the tasks existed and were tracked. They simply didn't appear in the rpiv-todo aboveEditor overlay for the user. That's a `@juicesharp/rpiv-todo` display/config matter (widget toggle, or a render quirk), independent of the skills and the migration; `/todos` lists them. **Corrects the in-run hypothesis** that it was a wrong-shape (Claude-Code `TodoWrite`-style) call — the shape was fine; the extra `status`/`id` fields on `create` were tolerated, not fatal. Low priority. **Run 2 root-caused it further (§4):** the package loses its own task state mid-run (`todo list` → "No tasks" after successful creates+updates); the `.sdd` ledger is unaffected, so build correctness holds. Fix deferred (de-emphasize the todo tracker in `pi-build`, post-stability).
- **I-2 (skill fix, applied `3953800`) — brainstorm under-shaped the design before writing.** It opened with an opinionated prose read and fired `ask_user_question` with four design choices *before* writing (row 19) — which is good and matches the prose-then-converge preference — but it converged purely via multiple-choice decision questions and went straight to the full spec, with no open "here's the shape; what would you change?" beat. The design was *presented finished*, not *co-developed*. Fix: `pi-brainstorm` now has an explicit **"Shape the design with the user (before writing)"** step ahead of the write — opinionated prose read → invite open changes → `ask_user_question` only to converge remaining discrete choices, never to lead. Re-validates on run 2.
- **I-3 (open, non-blocking) — the parallel worktree path is still unexercised.** The inlined `pi-plan` again produced a sequential plan — T1 scaffold, then T2/T3/T4 (the three subcommands) sequential — no `[parallel-group]`. That's the **4th straight run** with no parallel group (Report H runs 6, 10; Test G; this). The three subcommands *are* independent and could parallelize; the planner keeps choosing sequential for small features. So the tintinweb worktree-branch reintegration — the one genuinely new mechanic in the port — has never fired. **Decision: leave the planner alone.** Sequential is a defensible call for small features (worktree setup + branch-merge cost can exceed the gain), so no `pi-plan` nudge — forcing parallelism on small work would produce worse plans. Two consequences: (a) the **stability bar does not depend on I-3** — ordinary sequential runs validate the common path, so runs 2–3 can be normal features; (b) the worktree mechanic stays a latent untested path, to be closed **opportunistically** — force it once with a deliberately chunky, obviously-parallel feature when convenient, or let the next naturally-big feature trip it.

**Minors:** spec/plan landed in the legacy `docs/superpowers/` dir again (accepted); a couple of `( … )`-compound bash calls tripped the "hypa" shell and self-corrected (environmental — Report H run 1 noted the same).

## 4. Run 2 (`019f4647`) — second clean pass; I-2 validated, I-1 root-caused

Fresh session, clean `feat/experimental` baseline. Full pipeline end-to-end on tintinweb; shipped `feat/cli-subcommands` (6 commits, 7 packages green); `pi-finish` presented the integration menu.

- **I-2 validated (the point of the run).** After inline recon, the controller presented the design shape and *explicitly invited changes before writing anything*: row 32 — *"Recon done. Here's the shape I'd take — write back with anything you'd change before I persist anything."* User approved the shape (row 33, "approved"), *then* it wrote the spec, *then* the distinct spec-approval gate (row 63, "spec's good"). The design-shaping step (`3953800`) fired exactly as intended — prose read → invite changes → converge → write.
- **Port re-confirmed.** All dispatches `Agent(...)` (zero Bailon `subagent`), `model` unset (frontmatter routing); per-task `worker`→`reviewer`→fix (T1 + T3 fix cycles); mandatory whole-branch review → one fix → re-review (row 245) → `pi-finish` verify + menu. No `tasks[]` mis-serialize — structurally impossible.
- **D1 still paying** — self-review caught **4 drifted reference-line ranges** in the spec (row 58) and patched them.
- **Native docs path** — spec landed in `docs/specs/` this run, not the legacy `docs/superpowers/` (H-10 did not recur).

**I-1 root-caused (todo tracking) — two distinct rpiv-todo issues, neither touching build correctness:**
1. **row 88** — creates errored on forward `blockedBy: [#3, #4]` (Task 1 blocked by not-yet-created Tasks 3/4: *"Error: blockedBy: #3 not found"*) → controller recreated (row 94). Controller-usage; `blockedBy` is not something the skill instructs.
2. **row 126** — `todo list` returned **"No tasks"** after successful creates (row 94) + updates (rows 100–120), with **no git-branch change** since row 94 → the package lost its *own* state mid-run (compaction / branch-replay persistence). Controller recreated (row 127).

**Build correctness was never at risk:** at *both* recreation points the controller also wrote the `.sdd/<plan>-progress.md` **ledger** — the durable record held throughout, exactly as `pi-build` intends (trust the ledger, not the widget). **Decision: accept for now.** The churn is cosmetic plus a few wasted turns. **Deferred fix (post-stability):** de-emphasize the todo tracker in `pi-build` — state it is best-effort, the `.sdd` ledger is authoritative, and a vanished list should not be rebuilt or fought. Not touched mid-validation.

**Minor:** a harness "🔴 THRASHING" warning fired on the incremental spec edits (3 consecutive `edit`s) — non-fatal; the incremental-write pattern trips that heuristic.

## 5. Provenance

- Run 1: session `019f45be-c32b-76f1-9dab-9222a4f08ec5` (`~/.pi/agent/sessions/--var-home-user-Development-Projects-fiatcode-weft--/`), HTML export in the weft repo. Baseline `28b93ed` → `3b049de` (`feat/experimental`, kept — then reset for run 2).
- Run 2: session `019f4647-e187-75f3-a854-3798af1f004b`, HTML export in the weft repo. Baseline `28b93ed` (fresh `feat/experimental` reset) → `feat/cli-subcommands` (6 commits ahead, kept). Fix `3953800` (I-2 design-shaping) was in effect.
- Migration: `pi/TINTINWEB-MIGRATION-BRIEF.md` (steps 1–5 done; step 6 = this report). Engine: `@tintinweb/pi-subagents` 0.13.0. Agents: `pi/agents/{worker,reviewer}.md`. Prior report: `pi/FIELD-TEST-REPORT-H.md` (Bailon engine, runs 1–11, closed).
