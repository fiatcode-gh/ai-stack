# Port Plan — ai-stack pi-* skills vs OG superpowers

> Mapping ai-stack's pi-* portfolio to upstream superpowers' 14-skill set. Target *(original)*: fully retire upstream `github.com/obra/superpowers` after port completes.

> **⚠️ DIRECTION CHANGE (2026-07-05) — the original "retire upstream" target is REVERSED.** A stack comparison
> (`FIELD-TEST-REPORT-G.md`) pitted the hardened pi-* skills + Bailon's `npm:pi-subagents` against vanilla upstream
> `obra/superpowers` + `npm:@tintinweb/pi-subagents`. Decision: **adopt the new stack (upstream superpowers + tintinweb)
> as the default**, chosen mainly on a *maintenance* argument — it runs a correct SDD cycle out of the box with **no
> `acceptance`/`completionGuard` machinery**, which was the single largest defect source across Test E + F. **The pi-\*
> skills are KEPT AS A FALLBACK** (working, field-hardened on Bailon's extension). **Chosen future direction (2026-07-05):
> build a native skill set *around* Bailon's `npm:pi-subagents`** — NOT another port. The Test E/F friction was an
> impedance mismatch (superpowers' explicit-review shape vs. Bailon's acceptance-gate engine), so invert it: the engine's
> primitives (roles, chains, per-role models, TUI clarification) are the spec; superpowers supplies only discipline
> content. This supersedes the earlier "re-port onto tintinweb" idea. The port record below stays valid as history and as
> the source of stack-independent skill content (the E/F hardening lessons).
> **Next-session kickoff brief for the native rebuild: `pi/NATIVE-REBUILD-BRIEF.md`** (design pass — parked, not started).

## TL;DR

**Status (2026-07-01):** All 11 must-port skills ported. Field-validation status:

| Status | Count | Skills |
|---|---|---|
| ✅ Ported + field-validated (1 use) | 11 | `pi-sdd`, `pi-plans`, `pi-parallel`, `pi-review`, `pi-brainstorming`, `pi-executing-plans`, `pi-tdd`, `pi-systematic-debugging`, `pi-verification-before-completion`, `pi-finishing-branch`, `pi-receiving-review` |
| ⏸ Opportunistic (not ported) | 1 | `pi-writing-skills` |
| 🚫 Skipped with documented replacement | 2 | `using-superpowers` → pi native discovery; `using-git-worktrees` → pi-subagents `worktree: true` + `pi-parallel` body |

**Total: 14. Ported: 11/14. Field-validated (any): 11/11.**

**Stability caveat:** marking stable on 1 field use is below the user's stated standard (2–3 clean field uses). Applied as explicit override on 2026-07-01; future miss-triggers on these skills will be treated as tuning opportunities, not stability failures. All 11 ported skills now field-validated.

Doctrine citation sweep completed 2026-06-30 across `pi-sdd`, `pi-executing-plans`, `pi-plans`, `pi-review` — all references now resolve to local `pi-*` doctrine skills. No more upstream-style names.

**Correction 2026-07-02:** the 2026-06-30 sweep missed the workflow hand-off names — pi-sdd cited finishing-a-development-branch and pi-plans routed to upstream executing-plans/writing-plans until the 2026-07-02 hardening pass fixed them. Sweeps must grep for ALL upstream names, not just the doctrine trio (see PROMPT-UPSTREAM-SYNC.md step 6). The same pass moved the task-count discriminator to 3–6 inline / 7+ sdd and re-routed parallelizable *plan* tasks to pi-sdd (`pi-parallel` = independent non-plan jobs) — dated notes below describe the descriptions as they stood on 2026-07-01.

## Field-validation matrix

Per-skill status as of 2026-07-01:

| Skill | Ported | Field-tested | Stable | Test(s) | Notes |
|---|---|---|---|---|---|
| `pi-sdd` | ✅ | ✅ | ✅ (1 use) | Test B bonus | Worker+reviewer per task; ledger discipline held |
| `pi-plans` | ✅ | ✅ | ✅ (1 use) | Test B | Spec→plan handoff clean, no clarifying questions |
| `pi-parallel` | ✅ | ✅ | ✅ (1 use) | Test D | 3 worker subagents dispatched concurrently; 7 acceptance criteria met |
| `pi-review` | ✅ | ✅ | ✅ (1 use) | Test D | Both verdicts produced; 22 findings severity-graded (0C/3I/9M/5N/5P) |
| `pi-brainstorming` | ✅ | ✅ | ✅ (4 iterations, 1 PASS) | Test B runs 1-4 | Override clause landed during iter 4 |
| `pi-executing-plans` | ✅ | ✅ | ✅ (1 use) | Test A | 5/5 criteria, 19 tests, 100% coverage |
| `pi-tdd` | ✅ | ✅ (cited) | ✅ (1 use) | Tests A, B, C (cited) | Discipline held every time |
| `pi-systematic-debugging` | ✅ | ✅ (cited) | ✅ (1 use) | Tests A, C (cited) | Caught action-ref deprecation bug in C |
| `pi-verification-before-completion` | ✅ | ✅ (cited) | ✅ (1 use) | Tests A, B, C (cited) | Multiple "evidence before claims" wins |
| `pi-finishing-branch` | ✅ | ✅ | ✅ (1 use) | Test A | N/A labelling fix applied |
| `pi-receiving-review` | ✅ | ✅ | ✅ (1 use) | Test C | 7 items processed, 1 pushback, 1 caught bug |
| `pi-writing-skills` | ❌ | ❌ | ❌ | — | Opportunistic — port when authoring cadence warrants |

**Field-test artifacts:**
- Test A report: `/var/home/user/Development/Projects/_temp/jsval/docs/superpowers/plans/FIELD-TEST-REPORT-A.md`
- Test B report: `/var/home/user/Development/Projects/_temp/jsval/docs/superpowers/plans/FIELD-TEST-REPORT-B.md`
- Test C report: `/var/home/user/Development/Projects/_temp/jsval/docs/superpowers/plans/FIELD-TEST-REPORT-C.md`
- Test D report: `/var/home/user/Development/Projects/_temp/multitool/docs/superpowers/plans/FIELD-TEST-REPORT-D.md`
- Test E report: `/var/home/user/Development/Projects/fiatcode/ai-stack/pi/FIELD-TEST-REPORT-E.md` (durable copy; runs 1–5, 6 fixes — 2026-07-03)
- Test F report: `/var/home/user/Development/Projects/fiatcode/ai-stack/pi/FIELD-TEST-REPORT-F.md` (durable copy; weft `stats`, runs 1–6, 6 fixes — 2026-07-04)
- Report G (stack comparison): `/var/home/user/Development/Projects/fiatcode/ai-stack/pi/FIELD-TEST-REPORT-G.md` (old stack vs upstream+tintinweb; adopt new stack, keep pi-* as fallback — 2026-07-05)
- Test prompts: `/var/home/user/Development/Projects/fiatcode/ai-stack/pi/PROMPT-TEST-{A,B,C,D,E,F}.md`
- Field-test prep: `/var/home/user/Development/Projects/fiatcode/ai-stack/pi/FIELD-TEST-PREP.md`

**Test E hardening session (2026-07-03):** Test E (natural-driving, `mdfmt`) ran as a defect-discovery harness across 5 runs and surfaced 6 fixes to the pi-* planning→execution stack, each validated against a subsequent run. Natural-language triggering (the original Test E concern) holds across all four post-bootstrap runs. Full writeup: `pi/FIELD-TEST-REPORT-E.md`. Fixes (all `ai-stack@main`):
- `7c6fae5` — pin `acceptance:none` on doc-authoring planner dispatches (async-writer `reviewed`-gate hang). Gotcha 12 in `sdd-role-mapping.md`.
- `57f2dfe` — `pi-plans` mandates incremental authoring; mode chosen on output size (single-`write` termination on large plans).
- `614e4eb` — `pi-brainstorming` decouples external-fact research from codebase recon (inline path still owes a `web_search`).
- `4611fb2` (+`0fa2103`) — plan-scope the SDD ledger (`.sdd/<plan-stem>-progress.md`).
- `30bda0e` — sync (`async:false`) dispatch for sequential SDD; gotcha 6 rewritten as an async-only-when-concurrent discriminator.
- `67778d2` — `completionGuard:false` on advisor roles (reviewer/oracle/scout/researcher/context-builder) so read-only advisors don't trip the foreground completion guard.

**Test F hardening session (2026-07-04):** Test F (natural-driving, weft `stats` on a real Go codebase) validated `pi-parallel` + `pi-sdd` across 4 runs and drove 4 fixes, each confirmed by the next run. Full writeup: `pi/FIELD-TEST-REPORT-F.md`. Fixes (all `ai-stack@main`):
- `907edc7` — parallel units must be independently *buildable*; same-package fan-out needs a scaffold-first commit (gotcha 8).
- `33ea812` — sanction parallel task-group batching within pi-sdd (Option B): plan tags an independent group + scaffold task; pi-sdd dispatches it as one worktree batch, then resumes sequential.
- `9276c8c` — pi-sdd announces the execution shape up front (transparency; run 3 aborted from opacity).
- `0c71867` — batch workers must not escalate mid-batch (detaches the batch); sync the sequential dispatches in pi-plans/pi-brainstorming (useless-async + acceptance backstop: sync writer infers the satisfiable `checked`); pin pi-subagents → `0.33.1`.
- `d058f3a` — assert pi-* conventions over a target repo's pre-port superpowers artifacts (gotcha 13): follow the plan *directory layout* but emit `pi-*` names, re-derive routing from actual task count, always persist the spec file. Surfaced by run 5 (a 7-task plan mimicked weft's legacy `superpowers:executing-plans` header + "small, sequential" label → misrouted to inline, spec skipped). **✅ validated run 6** — spec + 7-task plan written in pi-native `docs/specs/`+`docs/plans/` with pi-* names; also validated `0c71867` (first clean worktree batch) and `907edc7` (scaffold-first).
- `e5da09b` — enforce the final whole-branch review as a **mandatory pi-sdd completion gate that fires regardless of execution shape** (per-task loop, inline, or batch). Surfaced by run 6 (a proper 7-task plan executed as a hybrid inline+batch run shipped without the final review). **Landed, awaits run-7.**
- Companion change: **pi-intercom removed** — pi-subagents 0.33.0 ships native session-scoped `contact_supervisor`, and escalation is now sequential-only, so the companion was redundant conflict surface.

**Skill-tuning changes made during testing:**
- `pi-brainstorming` description: structured `AUTO-INVOKE WHEN USER SAYS:` prefix + 6 trigger phrasings + forbidden-behavior clause (Test B iter 2). **Updated 2026-07-01:** description rewritten with upstream's pattern — imperative `AUTO-INVOKE before any creative work` opener + semantic category list (`add a feature, build a new tool, design a new component, change behavior`) instead of exact-phrase patterns. Semantic match is more robust than exact-phrase match for natural-language triggering.
- `pi-brainstorming` body: explicit-invocation override clause (Test B iter 4)
- `pi-plans` description: **rewritten 2026-07-01** with upstream's pattern — imperative `AUTO-INVOKE when the user has a spec ready` + semantic handoff description (3–6 tasks for `pi-executing-plans`, 7+ for `pi-sdd`). Same semantic-match principle.
- `pi-executing-plans` description: **rewritten 2026-07-01** — imperative `AUTO-INVOKE when the user has a plan file ready` + semantic discriminator (3–6 tasks simple path, skip for 7+ use `pi-sdd`)
- `pi-sdd` description: **rewritten 2026-07-01** — imperative `AUTO-INVOKE when the user has a complex plan (7+ tasks)` + semantic discriminator (skip small plans use `pi-executing-plans`, skip parallelizable use `pi-parallel`)
- `pi-parallel` description: **rewritten 2026-07-01** — imperative `AUTO-INVOKE when the user wants concurrent fan-out` + semantic discriminator (N independent components, N independent files, N independent checks) + tool-scope reminder (per-file pinning)
- `pi-finishing-branch` body: "When env state makes options N/A" guidance for no-remote / already-on-base cases (Test A)
- `pi-parallel` body: 2 new rows in Common mistakes table — "Reporting DONE without writing the report file" (verify deliverable file exists before claiming DONE) and "Package-wide tool execution" (pin tools to per-file scope; never run package-wide commands in a parallel worker) (Test D applied 2026-07-01)
- `pi-review` body: 1 new bullet in "If reviewer dispatches fail to produce verdicts" — "Async dispatch crashed twice consecutively (upstream pi-subagents #334) — retry with `async: false` (foreground)" (Test D applied 2026-07-01). **Update 2026-07-01:** upstream fix landed in pi-subagents v0.32.0 (PR #352, closes issue #334). Verified via static check (0 value-imports of `@earendil-works/*` in runner's load chain) + constructed-cfg smoke test (runner boots in 1ms, full lifecycle artifacts written). Async now works reliably — the `async: false` fallback hint in pi-review body stays as defensive insurance, no longer required.

**Description-tuning rationale (2026-07-01):** the upstream's `superpowers/.pi/extensions/superpowers.ts` ships an extension that auto-injects the `using-superpowers` skill content as a bootstrap message on `session_start` and `session_compact` — wrapped in `<EXTREMELY_IMPORTANT>` markers, with `pi-tool-mapping` appended. That's the upstream's solution to natural-language skill triggering: don't just describe the trigger, prime the model to ALWAYS consult skills before responding. Our 5-skill description rewrite above is the same idea expressed in frontmatter only — semantic-category triggers instead of exact-phrase patterns. **But frontmatter alone has limits** (Test E first-try miss-trigger showed it).

**Bootstrap extension applied 2026-07-01 (second pass):** built `ai-stack/pi/extensions/pi-bootstrap.ts` + `extensions/_bootstrap.md` mirroring upstream's `superpowers.ts` mechanism. The extension auto-injects a bootstrap message at session start AND after every compaction, wrapped in `<EXTREMELY_IMPORTANT>` markers, listing the 11 pi-* skills and instructing the model to consult them. Registered in `~/.pi/agent/settings.json` extensions array. This is the proper fix for the natural-language trigger miss; the description-rewrite above is the frontmatter half. **Both needed** — the description makes skills discoverable, the bootstrap makes the model actually consult them.

**Test D self-noted description-tuning observations still deferred:**

The Test D controller self-reported 6 description-tuning miss-triggers; 3 were applied above (Test D applied 2026-07-01), 3 deferred as out-of-skill-body-fixable or marginal:

1. **First-dispatch retry shape** — controller's own mistake (omitted word_count from task array); skill body wouldn't prevent shape-mistakes without overfitting.
2. **Worker creative interpretation** — broader behavioral pattern (workers gitignored `.sdd/` on their own); needs architectural guidance, not a single paragraph.
3. **First-dispatch cleanup** — useful but marginal situational advice ("verify clean tree before dispatch" is general, not pi-parallel-specific).

**Stable-on-1-use override:**
- User's stated standard is "mark stable after 2-3 clean field uses" (per stored AI memory).
- This override marks all 11 ported skills stable on 1 use each, because the user explicitly directed "mark them as stable for now" on 2026-07-01 (initially 9 after Test C; expanded to 11 after Test D passed).
- Future miss-triggers on these skills will be treated as tuning opportunities rather than stability failures.
- `pi-parallel` and `pi-review` were marked stable after Test D passed 7/7 acceptance criteria on 2026-07-01.

## Why this scope is bigger than initially framed

The prior "deliberately not ported" framing assumed upstream stays installed as fallback. Once upstream is fully removed:

- `pi-sdd`'s references to `test-driven-development`, `systematic-debugging`, `verification-before-completion` become dangling pointers
- `pi-executing-plans`'s references to `writing-plans`, `finishing-a-development-branch`, `using-git-worktrees` become dangling pointers
- Every citation by name must resolve to a local skill — even the "just discipline essays" ones

This means doctrine skills need local ports not because they're functionally different on pi, but because **citations by name require a target**. A 30-line port is the cost of insurance against upstream removal.

## Coverage map

| Upstream | pi-* | Status | Why |
|---|---|---|---|
| `brainstorming` | `pi-brainstorming` | ✅ ported + field-validated 2026-07-01 (Test B) | Workflow + role wiring (scout/oracle/researcher/planner) |
| `dispatching-parallel-agents` | `pi-parallel` | ✅ ported + field-validated 2026-07-01 (Test D) | Workflow + role wiring (worker/researcher/scout) |
| `executing-plans` | `pi-executing-plans` | ✅ ported + field-validated 2026-07-01 (Test A) | Distinct execution mode from pi-sdd; see correction below. Description explicitly mentions "simple plans (3–6 tasks)" for trigger discrimination. |
| `finishing-a-development-branch` | `pi-finishing-branch` | ✅ ported + field-validated 2026-07-01 (Test A) | Integration endpoint cited by pi-sdd + pi-executing-plans |
| `receiving-code-review` | `pi-receiving-review` | ✅ ported + field-validated 2026-07-01 (Test C) | Discipline skill; cite-by-name target for upstream removal |
| `requesting-code-review` | `pi-review` | ✅ ported + field-validated 2026-07-01 (Test D) | Workflow + role wiring (reviewer) |
| `subagent-driven-development` | `pi-sdd` | ✅ ported + field-validated 2026-07-01 (Test B bonus) | Workflow + role wiring (worker/reviewer) + ledger |
| `systematic-debugging` | `pi-systematic-debugging` | ✅ ported + field-validated 2026-07-01 (Tests A + C cited) | Doctrine essay; lifted faithfully |
| `test-driven-development` | `pi-tdd` | ✅ ported + field-validated 2026-07-01 (Tests A + B + C cited) | Doctrine essay; lifted faithfully |
| `using-git-worktrees` | _(n/a — replaced)_ | 🚫 skip | pi-subagents exposes `worktree: true` on parallel dispatch; discipline narrative lives in `pi-parallel` body. No standalone port needed. |
| `using-superpowers` | _(n/a — replaced)_ | 🚫 skip | pi has native discovery via `settings.json#skills[]` + frontmatter description XML; weft handles durable memory. Porting would recreate retired `.claude/projects/` pattern. |
| `verification-before-completion` | `pi-verification-before-completion` | ✅ ported + field-validated 2026-07-01 (Tests A + B + C cited) | Discipline essay; lifted faithfully |
| `writing-plans` | `pi-plans` | ✅ ported + field-validated 2026-07-01 (Test B) | Workflow + role wiring (scout/oracle/researcher/planner) |
| `writing-skills` | `pi-writing-skills` | ⏸ opportunistic | Meta-skill; port when authoring cadence warrants |

## The executing-plans vs subagent-driven-development distinction (correction)

I had this wrong in the prior PORT-PLAN revision. They are **not** supersession — they're two execution modes for the same input (a plan from `pi-plans`):

| Mode | Skill | When | Ceremony |
|---|---|---|---|
| Subagent-orchestrated | `pi-sdd` | Complex plans (7+ tasks, parallelizable sub-tasks, role-differentiated reviews) | Heavy — per-task implementer + per-task reviewer + fix wave + final review |
| Inline single-agent | `pi-executing-plans` | Simple plans (3–6 tasks, low ceremony, no parallelization needed) | Light — agent follows steps inline, user reviews at checkpoints |

Both:
- Take a plan file (typically from `pi-plans`)
- Follow TDD discipline
- Track progress via todos
- Stop and ask when blocked
- Hand off to `pi-finishing-branch` on completion

Differences:
- `pi-sdd` dispatches fresh `worker` per task + `reviewer` per task, with `.sdd/progress.md` ledger, fix wave, final whole-branch review
- `pi-executing-plans` executes inline as a single agent, with user review at task boundaries; no role wiring needed

**Upstream's note** in `executing-plans`: *"If subagents are available, use superpowers:subagent-driven-development instead of this skill."* This is presented as universal advice but in pi-world (where subagents are always available) it's correctly read as "for complex plans only." For simple plans, the inline execution mode is the right pick.

## Next port: `pi-brainstorming`

[authored 2026-06-30; see `pi/skills/pi-brainstorming/SKILL.md`. Two-pass orchestration: parallel recon (scout + oracle + researcher) → sequential synthesis (planner). Spec file output at `<repo>/docs/specs/<feature>.md`. NO-GO outcome for honest YAGNI surfaces. Multi-session carry-over via `## Open questions` section.]

## Doctrine ports: `pi-tdd`, `pi-systematic-debugging`, `pi-verification-before-completion`

Three sibling skills. Discipline essays to apply **during** work, not workflows to dispatch. They're simpler ports than the workflow skills — no role wiring, no ledger, no path conventions. Just frontmatter + body content + Provenance footer.

**Why port even though they're "just discipline":**
- `pi-sdd`'s implementer dispatch references them by name ("the implementer follows TDD")
- `pi-sdd`'s reviewer dispatch assumes verification-before-completion
- `pi-executing-plans`'s body references "Don't skip verifications" + "Follow plan steps exactly" — same citation pattern
- Once upstream is removed, these citations become dangling pointers

**Port shape (common across all 3):**
- Single frontmatter `description:` adapted from upstream
- Body: lifted from upstream with editorial tidying (any path conventions, Provenance footer)
- No role-wiring (these are not subagent dispatchers)

**Order of authoring:** batch all three together; they're tiny and independent. Estimated 30 min total.

## Integration ports: `pi-finishing-branch`, `pi-receiving-review`, `pi-writing-skills`

These complete the integration graph. Both `pi-sdd` and `pi-executing-plans` end with "hand off to `pi-finishing-branch`." The user-flow skills (`pi-receiving-review`, `pi-writing-skills`) sit adjacent to the orchestration skills but aren't dispatched by them.

### `pi-finishing-branch`

From upstream: "Use when implementation is complete, all tests pass, and you need to decide how to integrate the work — guides completion of development work by presenting structured options for merge, PR, or cleanup."

Pi-port shape:
- Walk the user through structured options (merge / PR / cleanup / abandon)
- Could dispatch a `worker` for cleanup commits if needed
- Frontmatter trim + Provenance footer

### `pi-receiving-review`

From upstream: "Use when receiving code review feedback, before implementing suggestions, especially if feedback seems unclear or technically questionable — requires technical rigor and verification, not performative agreement or blind implementation."

Pi-port shape:
- Discipline checklist (verify the feedback, push back if wrong, surface disagreements)
- No role wiring
- Frontmatter trim + Provenance footer

### `pi-writing-skills` (opportunistic)

From upstream: "Use when creating new skills, editing existing skills, or verifying skills work before deployment."

Pi-port shape: defer until authoring cadence warrants. Upstream version works fine on pi today.

## Backup clone

Upstream `github.com/obra/superpowers` is also cloned at `~/Development/Projects/_temp/superpowers` as a manual backup before pi's vendored copy at `/var/home/user/.pi/agent/git/github.com/obra/superpowers/` gets removed post-port. The backup is **not** auto-loaded by pi (not in `settings.json#skills[]`) — it's reference material during porting only.

Latest upstream commit at backup time: `896224c Release v6.0.3: SDD artifacts move out of the .git/ protected path`. Notable — upstream converged on the same external-directory pattern we chose for `.sdd/`.

## Citation sweep — completed 2026-06-30

Doctrine citation sweep completed across `pi-sdd`, `pi-executing-plans`, `pi-plans`, `pi-review`. All references updated from upstream-style names (`test-driven-development`, etc.) to local pi-* names (`pi-tdd`, `pi-systematic-debugging`, `pi-verification-before-completion`). The citation graph is now self-contained — no pi-* skill points at an upstream name that doesn't exist locally.

## Skipped skills (with documented replacement)

### `using-superpowers`

Claude-Code-flavored bootstrap. Lists installed skills, reminds agent to invoke them, manages `.claude/projects/<id>/memory/`.

Pi replacement:
- Skill listing → `settings.json#skills[]` + system-prompt XML
- Slash-command invocation → `skill:name` autocomplete + natural-language trigger
- Project memory → weft graph (`memory-update` / `journal-update` skills)

The `.claude/projects/<id>/memory/` pattern is **explicitly retired** per stored AI memory ("persist durable project state/backlog/conventions in the Logseq graph via the logseq skills, NOT Claude Code project-memory files"). Porting would recreate that pattern. Hard skip.

### `using-git-worktrees`

Tool discipline for isolation via `git worktree add`.

Pi replacement:
- Runtime integration → pi-subagents `worktree: true` flag on parallel dispatch (does the actual worktree creation)
- Discipline narrative → embedded in `pi-parallel` body where it's cited

No standalone port needed. The pi-subagents dispatch flag is the equivalent of the upstream skill's runtime advice, and `pi-parallel` carries the when-to-use narrative.

## Port order (proposed)

1. **`pi-brainstorming`** — fills a real gap, useful independently of upstream removal
2. **`pi-executing-plans`** — corrected scope; needed for simple-plan execution path
3. **Doctrine trio** (`pi-tdd`, `pi-systematic-debugging`, `pi-verification-before-completion`) — quick batch
4. **`pi-finishing-branch`** — integration endpoint, unblocks pi-sdd + pi-executing-plans handoff
5. **`pi-receiving-review`** — integration endpoint
6. **`pi-writing-skills`** — opportunistic, defer until authoring cadence warrants
7. **Retire upstream** — gate: verify every pi-* skill's citations resolve locally

## Open questions (all resolved 2026-06-30)

1. ✅ pi-executing-plans frontmatter description: explicitly mention simple plans / low ceremony
2. ✅ Doctrine port naming: `pi-tdd` (short form); others keep full upstream-style names
3. ✅ pi-writing-skills scope: fold in ai-stack-specific conventions (path conventions, Provenance footer, frontmatter trim pattern)
4. ✅ pi-executing-plans vs pi-sdd: distinct execution modes, not supersession — both ports needed

No open questions remain for the port plan. Next phase: field-test the 11-skill set end-to-end (see `FIELD-TEST-PREP.md`).

## Sync state (used by pi/PROMPT-UPSTREAM-SYNC.md)

| Upstream | Pinned | Where |
|---|---|---|
| obra/superpowers | `896224c` (v6.0.3) | `~/Development/Projects/_temp/superpowers` |
| pi-subagents | `0.33.1` | `~/.pi/agent/npm/node_modules/pi-subagents` |
| pi (@earendil-works/pi-coding-agent) | `0.80.3` | extension API surface used by pi/extensions/*.ts |

Last synced: 2026-07-04 (Test F hardening — parallel-group batching, sync dispatch, batch-escalation, completion-guard). pi-subagents bumped `0.32.0` → `0.33.1` (native `contact_supervisor`, session-scoped notifications, action-alias tolerance, `wait`/`steer`, per-child transcripts). pi still `0.80.3`. Update this table on every sync run.