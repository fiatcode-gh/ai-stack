# Migration brief — native pi-* skill set: Bailon → tintinweb engine

**What this proposes:** move the native `pi-*` skill set off **Bailon's** `pi-subagents` (nicobailon, 0.34.0 — the engine the set was rebuilt around) onto **tintinweb's** `@tintinweb/pi-subagents` (0.13.0 — the engine the daily driver already uses), and finish inlining the "thinking" phases so subagents are used in exactly one skill (`pi-build`). Net effect: one engine across daily-driver and fallback, the whole `tasks[]` mis-serialize finding-class deleted, and a much smaller skill/reference surface.

> Status: **green-lit; ported.** Steps 1–5 below are done (`0436dba` inlined spec/plan authoring; `61bf5c1` ported `pi-build` + dispatch to tintinweb, added `pi/agents/worker.md`+`reviewer.md`, rewrote `role-wiring.md`, dropped `agentOverrides`). **Next: step 6 — field-test under Report I** (first run re-confirms the pipeline + the parallel worktree-branch path without the old mis-serialize risk). Bailon (`npm:pi-subagents`) stays installed until Report I is clean (step 7).

## 1. Why — the premise for Bailon collapsed

The native set was built on Bailon for **one** stated reason: per-role model routing — *"the differentiator tintinweb flattened to a single model"* (Report H, every section). **That premise is false.** Verified against the installed 0.13.0:

- tintinweb routes **per-agent models** — `model:` in `.pi/agents/<name>.md` frontmatter (authoritative) or `Agent({ model })`, fuzzy-resolved, provider fallback, optional `/scoped-models` allowlist enforcement. The "flattened" behaviour was *superpowers* (model-agnostic, never pins per-role models) running on tintinweb — a usage artifact, not an engine limit.

With routing off the table, here is what Bailon *uniquely* offers over tintinweb — and what we actually did with each across 10 runs:

| Bailon-unique | Our usage |
|---|---|
| Acceptance gates (`auto`/`checked`/`reviewed`/…) | Pure friction (H-4); defanged to `attested`/`none` |
| 8 named builtin roles | Used ~4; inlining down to **2** (worker, reviewer) |
| `contact_supervisor` | Barely fired (run 2: n/a) |
| Chains | Unused |

Everything distinctive about Bailon is ceremony we spent the field test stripping or fighting. Meanwhile tintinweb brings **two things that fix our actual pain:**

1. **The `tasks[]` mis-serialize class disappears.** Our entire H-5 → H-11 → H-12 → H-13 → H-15 arc (~half of Report H) is MiniMax-M3 fumbling a single `subagent({ tasks: [a,b,c] })` **array**. tintinweb has no batch array — parallelism is *"a single message with multiple `Agent` calls, `run_in_background: true` on each"* (verified in its Agent-tool docs). N independent tool calls, nothing to mis-serialize. The verify-and-repair apparatus (gotcha 15, H-12) becomes unnecessary.
2. **Compact tool-description mode** — *"~75% smaller… for small/local models where tool-spec tokens are expensive."* We run MiniMax. Bailon's heavy tool schema is plausibly *why* M3 mis-serializes; tintinweb has a mode built for our tier.

Plus consolidation: the daily driver already runs tintinweb. One engine = one mental model, one maintenance surface, Claude-Code-familiar tool names (`Agent` / `get_subagent_result` / `steer_subagent`).

**Test G run 1 (session `019f424a`) green-lights the inlining half.** The trimmed `pi-brainstorm` did inline recon and *consciously skipped `scout`* (*"small enough to read myself, no scout dispatch warranted"*), produced a spec that *"honours all 10 decisions,"* with distinct direction/spec gates. Inline thinking produces good specs — so pushing the inlining further (oracle, planner) is safe, and it's engine-independent (transfers to tintinweb unchanged).

## 2. Target shape — subagents in one place

| Skill | After migration |
|---|---|
| `pi-brainstorm` | Main-agent inline recon + dialogue → writes the spec. `scout` optional (conditional, big/unfamiliar recon only). **No `oracle`/`planner` dispatch.** |
| `pi-plan` | Main-agent reads spec → writes the plan inline. **No `planner` dispatch.** |
| `pi-build` | **The only dispatcher.** Per-task `worker`→`reviewer`→fix; parallel task groups = multiple `Agent(run_in_background)` in one message + `get_subagent_result` join; mandatory final whole-branch review (a `reviewer` spawn). |
| `pi-finish` | Unchanged (controller-side: verify gates + integration menu). |
| `pi-review` / `pi-receiving-review` | `pi-review` dispatches a single `reviewer`; `pi-receiving-review` is controller-side. |
| `pi-debug` | Controller-side (systematic debugging); may spawn one investigator via `Agent` if a fresh context helps. |

Custom agents defined once as `.pi/agents/*.md`:

- **`worker.md`** — `model: minimax/MiniMax-M2.7`, full tool access; prompt = implement one plan task, TDD, report what changed.
- **`reviewer.md`** — `model: minimax/MiniMax-M3`, read + bash (no write); prompt = two-verdict review (spec compliance + code quality).
- **`scout.md`** *(optional)* — `model: minimax/MiniMax-M2.7`, read-only; or just use tintinweb's built-in `Explore`.

## 3. Engine mapping (Bailon → tintinweb)

| Bailon | tintinweb |
|---|---|
| `subagent({ agent, task, context, async })` | `Agent({ subagent_type, prompt, description, run_in_background })` |
| `subagent({ tasks: [a,b,c], worktree:true })` (batch) | one message, three `Agent({…, run_in_background:true, isolation:"worktree" })` calls + `get_subagent_result({ agent_id, wait:true })` join |
| `settings.subagents.agentOverrides` (per-role model) | `model:` frontmatter in each `.pi/agents/*.md` (+ optional `/scoped-models`) |
| `acceptance: { level }` gates | dropped — rely on the explicit `reviewer` dispatch (tintinweb has no acceptance mechanism, which is what we want) |
| `contact_supervisor` (`need_decision`) | sequential worker → `ask_user_question` (rpiv package, installed); batch worker → returns `BLOCKED`/status in its result, never detaches; controller can `steer_subagent` |
| `worktree: true` | `isolation: "worktree"` |
| gotcha 15 / H-12 post-dispatch verify-and-repair | **deleted** — no array to short-run; keep a trivial "did all spawns return?" join check as cheap insurance |

## 4. What collapses

- **`settings.json`** — remove the `subagents.agentOverrides` block; routing moves into agent `.md` frontmatter. Enable compact tool-description mode + set concurrency.
- **`role-wiring.md`** — the 8-role slot table, the acceptance-level ladder, the `tasks[]` dispatch-shape gotchas (incl. gotcha 15), and the whole mis-serialize/H-12 narrative all go. What remains: a short note on the 2 agents, their model pins, the parallel = multiple-`Agent`-calls idiom, and the sequential-escalates / batch-returns-status rule. Likely a third its current size.
- **`_bootstrap.md`** — update the pipeline description (brainstorm/plan are now fully inline; `pi-build` dispatches via `Agent`).
- **Report H** — closed. H-14 validated (run 11 / Test G); H-15 + H-12 shelved as Bailon-`tasks[]`-specific (moot under tintinweb). A fresh **Report I** covers tintinweb validation.

## 5. Open decisions (with recommendations)

- **D1 — inline the planner (spec + plan authoring)?** *Recommend yes.* Context-hygiene is negligible at 1M; the controller is already MiniMax-M3, so no model-quality loss; and the planner re-reads the project redundantly post-trim. Counter-data: Test G run 1's planner *caught* a real inconsistency — so add a "re-read your own spec/plan for internal consistency before the gate" step to the skill to replace the lost second-set-of-eyes. (This is the same change whether we stay or switch; do it as part of the migration.)
- **D2 — keep the worker(M2.7)/reviewer(M3) model split?** *Recommend keep initially* — it's free to configure in frontmatter and saves tokens on the generation-heavy worker. Revisit if cheap workers cause rework (run 2's cheap `scout` got fixture counts wrong). Because routing is now per-`.md`, flipping workers to M3 later is a one-line change.
- **D3 — keep a `scout`/`Explore` dispatch at all?** *Recommend keep as conditional* — one read-only `Explore` spawn for a genuinely large unfamiliar recon is cheap and occasionally useful; expect it to rarely fire.
- **D4 — is `pi-build`'s parallel path worth keeping**, given the planner has produced 0 parallel groups in 3 straight runs (small features)? *Recommend keep the capability* (tintinweb makes it trivial and mis-serialize-free) but default to sequential; it costs nothing to support and pays on a genuinely big feature.

## 6. Migration plan (ordered, low-risk)

1. **Install tintinweb** (done) — keep Bailon installed until cutover.
2. **Author `.pi/agents/worker.md` + `reviewer.md`** (models pinned); decide `scout.md`/`Explore` (D3).
3. **Inline brainstorm + plan** (D1) — remove the `planner` dispatches, add the self-consistency step, drop `oracle` to a situational inline challenge. (This half is engine-independent — could even land before the engine cutover.)
4. **Rewrite `pi-build` dispatch** — `Agent` spawns, sequential loop + parallel-via-multiple-calls, `get_subagent_result` join, reviewer for the final review; escalation per §3.
5. **Update `role-wiring.md`, `_bootstrap.md`, `settings.json`** (§4); enable compact tool mode.
6. **Field-test** on weft (new Report I) — first run re-confirms the pipeline + the parallel path *without* the mis-serialize risk; mark stable at 2–3 clean runs.
7. **Retire Bailon** — remove `npm:pi-subagents` + the `agentOverrides` block once Report I is clean.
8. **Post-stability cleanup** (only *after* Report I is stable — 2–3 clean runs — and the queued `pi-brainstorm` design-dialogue fix has landed; don't polish a moving target). One pass, in order:
   - **Orphaned templates** — `references/{implementer-prompt,task-reviewer-prompt,code-reviewer}.md` (~500 lines) now duplicate the `worker.md`/`reviewer.md` system prompts. If the runs show the agent prompts hold up, delete them (or slim to a one-line pointer); if the agents needed the fuller rubric, keep them as the source. Gated on the run, not a polish whim.
   - **`pi-receiving-review`** (238 lines — the fat outlier, untouched by the migration) — audit for Bailon-isms and compact.
   - **Light trim across the set** — tighten prose the iterations left redundant; measure controller-path load (one SKILL.md + `role-wiring.md`), not raw totals.
   - **Stale README lower sections** — still name-drop `pi-sdd` / the 11-skill family; rewrite for the tintinweb 7-skill set.
   - **De-emphasize the `pi-build` todo tracker (Report I, I-1)** — rpiv-todo loses its own task state mid-run (confirmed run 2); state it's best-effort, the `.sdd` ledger is authoritative, and a vanished list should not be rebuilt/fought (stops the re-creation churn). Build correctness is unaffected either way.

## 7. Risks

- **Re-test cost** — we just stabilized the Bailon set (runs 6+10); this resets the clock. Mitigated by the tiny engine-coupled surface (one skill) and the likely deletion of our worst failure class.
- **No acceptance gate** — tintinweb has none; we rely entirely on the explicit `reviewer` dispatch + the final whole-branch review. That's already how we operate (we defanged Bailon's gates), so it's a non-loss.
- **Escalation is thinner** — no `contact_supervisor`; sequential workers use `ask_user_question`, batch workers return status. `contact_supervisor` barely fired, so low risk.
- **`Agent` tool param drift** — mapping in §3 is from tintinweb 0.13.0's docs; confirm exact param names against the live tool spec during step 4.

## 8. Provenance

- Verified against installed `@tintinweb/pi-subagents` 0.13.0 (`~/.pi/agent/npm/node_modules/@tintinweb/pi-subagents`) and `pi-subagents` 0.34.0 (nicobailon).
- Supersedes the Bailon-specific parts of `pi/NATIVE-REBUILD-DESIGN.md`; the skill *shape* + discipline content carry over. Field history: `pi/FIELD-TEST-REPORT-H.md` (runs 1–11). Green-light evidence: Test G run 1 (session `019f424a`).
