# Design — a NATIVE skill set built around Bailon's `pi-subagents`

**Status:** design approved in brainstorm (2026-07-05); pending user review of this doc, then a `writing-plans` pass.
**Supersedes as direction:** the `pi/skills/pi-*` port (kept as fallback). See `pi/NATIVE-REBUILD-BRIEF.md` for the kickoff,
`pi/FIELD-TEST-REPORT-G.md` §4 for the decision, `FIELD-TEST-REPORT-F.md` for the hardening lessons carried forward.
**Foundation:** `pi-subagents` by Nico Bailon, **0.33.1** (installed `~/.pi/agent/npm/node_modules/pi-subagents`).
**Models:** `minimax/MiniMax-M3` (strong) / `minimax/MiniMax-M2.7` (cheap). Harness: pi (`@earendil-works/pi-coding-agent`).

---

## 1. The reframe (why this is a rebuild, not another port)

The `pi-*` family **ported** `obra/superpowers` onto Bailon's engine: it took superpowers' ~14 hand-holding
orchestration skills — each of which assumes *a blank general-purpose subagent* and *review-as-an-explicit-workflow-step*
— and pasted them onto an engine whose whole point is **named specialist roles + engine-driven sequencing + an
infra-level acceptance gate**. Two orchestrators doing the same job produced every defect in Reports E/F: the
`reviewed`-gate hang, the un-pinnable `acceptance`, the completion-guard bugs. The 13 gotchas in `sdd-role-mapping.md`
are scar tissue from that fight.

**The native inversion:** stop describing *how to orchestrate*. Describe *what to build* in the engine's own vocabulary
and let it orchestrate. Keep only what superpowers is genuinely good at — the **discipline** (TDD, root-cause-first
debugging, verify-before-done, review rigor) — and demote it from orchestration skills to reference content the
specialists read. A gotcha you make structurally impossible beats a gotcha you document.

---

## 2. How it differs from superpowers (and from the pi-* port)

| | superpowers (upstream) | pi-* port (fallback) | **native (this design)** |
|---|---|---|---|
| Shape | ~14 skills, each a manual checklist | 11 `pi-*` skills (ported checklists) | 4 thin workflow skills + light situational + 1 shared wiring doc + discipline docs |
| Who orchestrates | the skill tells Claude, step by step | the skill (re-describing the engine) | **the engine** (chains + named roles + `agentOverrides`) |
| Subagents | one blank general-purpose agent, re-instructed | mapped to roles, but via per-dispatch prose | named specialists; wiring in one shared reference |
| Review | a separate manual step | explicit `reviewer` dispatch (this part worked) | explicit `reviewer` dispatch (kept) + engine's `checked` gate |
| Model routing | not addressed | `model:` re-passed on every dispatch (gotcha 1) | **`settings.json → subagents.agentOverrides`, set once per role** |
| Quality gate | run the review skill | infra `acceptance` gates (net-negative) + reviewer | inference-default acceptance + explicit reviewer as the real gate |

One-line: **superpowers tells Claude how to orchestrate; the native set tells the engine what to build.** The port's
mistake was never the *number* of skills — it was each skill carrying orchestration prose that duplicated the engine.
Thin skills + engine-driven sequencing removes the duplication.

---

## 3. The three buckets

Everything superpowers covers sorts into three kinds. Only the first is the pipeline.

1. **Build pipeline** — the feature-build flow: brainstorm → plan → build → finish.
2. **Situational workflows** — triggered by an *event*, not a build: debugging (you hit a bug), receiving-review
   (feedback arrived), standalone review ("just review this"). Kept **light** — discipline doc + a thin dispatch note,
   never full pipeline machinery.
3. **Discipline content** — not workflows at all; *rules the specialists follow* while doing bucket-1 or bucket-2 work:
   TDD, verification-before-completion. Lifted verbatim from the port; demoted from skills to reference docs.

---

## 4. The native skill set

### 4.1 Workflow skills (thin: trigger + segment job + stop point; all read the shared wiring doc)

| Skill | Job | Ends by |
|---|---|---|
| `brainstorm` | parallel recon (`scout` + `oracle` + optional `researcher`) → `planner` synthesis → write spec | writing `docs/specs/<feature>.md`, **stopping for user approval** |
| `plan` | spec → task-by-task plan (`planner`), tag independent/parallel groups, emit scaffold task | writing `docs/plans/YYYY-MM-DD-<feature>.md`, **stopping for user approval** |
| `build` | per-task `worker`→`reviewer`→fix loop; parallel groups as one worktree batch (scaffold-first); **mandatory final whole-branch `reviewer`** | all tasks green + final review clean → hands to `finish` |
| `finish` | verify tests → detect env → merge / PR / keep / discard → clean up worktrees | user's integration choice executed |

- **"One pipeline start-to-finish"** = each segment hands to the next.
- **"Jump to a single step"** = trigger one skill directly (`plan` on an already-approved spec, `build` on an approved plan).
- **Approval gates** = the boundaries between `brainstorm`/`plan`/`build`. The two manual gates the user wants (spec,
  plan) *are* those boundaries — the same seams that enable single-step entry. No extra machinery.

### 4.2 Situational (light)

| Skill | Kind | Wiring |
|---|---|---|
| `debug` | discipline doc + thin dispatch note | reproduce → root-cause (read-only `scout`/`oracle`) → fix (`worker`, TDD) → verify. "No fix before root cause" is the content. |
| standalone `review` | invocation of the build pipeline's reviewer on demand | `reviewer`, `context: fresh`, two-verdict contract |
| `receiving-review` | **pure discipline doc** (no dispatch) | verify before implementing; reasoned pushback; no performative agreement |

### 4.3 Shared wiring reference (the one heavy doc — evolves from `sdd-role-mapping.md`)

Owned by one skill, referenced by all. Contents: slot→specialist mapping, model policy (expressed as `agentOverrides`),
dispatch shapes, the minimal-acceptance stance, and the carried-forward hardening gotchas (§7). This file is already
organized by the engine's roles, not superpowers' skills — it survives the rebuild nearly intact.

### 4.4 Discipline docs (pure content, read by specialists)

`tdd`, `verification-before-completion`, `systematic-debugging` (discipline half), `receiving-review`. Lifted from the
port's reference files.

---

## 5. Flow (worked example: "add a stats command to weft")

```
brainstorm  ──► scout ‖ oracle ‖ researcher   (parallel recon)
                        └─► planner synthesis ──► docs/specs/weft-stats.md
                                                       ⏸  USER APPROVES SPEC
plan        ──► planner ──► docs/plans/2026-07-05-weft-stats.md
                            (tags parallel group + scaffold task)
                                                       ⏸  USER APPROVES PLAN
build       ──► scaffold commit (compilable stubs, if same-package group)
            ──► parallel group  ►  worktree batch: worker ‖ worker ‖ worker  ──► reviewer each
            ──► sequential tasks  ►  worker ──► reviewer ──► fix (same worker)   [loop]
            ──► FINAL whole-branch reviewer   (mandatory, any execution shape)
finish      ──► verify ► merge / PR / keep / discard ► clean worktrees
```

Bucket-2 example — a bug arrives mid-stream: `debug` fires on its own (no spec/plan), runs its short loop with the same
specialists, and returns. It is not a pipeline segment.

---

## 6. Resolutions to the six open questions (from the brief)

1. **Skill boundaries.** Neither a 1:1 superpowers mirror nor one mega-skill. **Thin per-segment workflow skills** (crisp
   triggers, single-step entry, natural stop points) **+ one shared wiring doc** (no orchestration duplication) **+ light
   situational skills + discipline docs.** The count isn't the problem; duplicated orchestration was.
2. **Chains vs. controller loops — hybrid.** `pi-subagents` 0.33.1 has a first-class `CHAIN` mode (sequential
   `{previous}`/`{outputs.name}` threading, static `parallel` steps, and **dynamic fanout** — `expand` a prior step's
   structured output into N parallel children, `collect` the results). Use chains for what they fit:
   - the **recon fan-out** inside `brainstorm` (static parallel step),
   - the **parallel task-group batch** inside `build` (dynamic fanout over the plan's tagged group, `worktree: true`).
   Do **not** force the whole thing into one chain: (a) the **per-task loop is not a fanout** — tasks have dependencies
   and each is a worker→review→fix mini-cycle, which a concurrent `expand` can't express; (b) the **approval gates are
   human stops** — a chain runs to completion, so the gates must be *segment boundaries between* chains, not steps
   inside one. Net: **chains sequence within a segment; the controller drives the per-task loop; the gates separate
   segments.**
3. **Where model policy lives — `settings.json → subagents.agentOverrides`, per role.** This is the native home
   (0.33.1 also has a `profiles` system that *generates* these blocks). It kills gotcha 1 ("pass `model:` on every
   dispatch") — that rule was itself port residue, hand-carrying what the engine holds centrally. The shared wiring doc
   documents the mapping; the actual routing lives in settings.
   - **Sub-decision (DECIDED — keep the ladder):** the native `profiles` role→tier map says **worker→strong**; the pi-*
     ladder says **worker→cheap, escalate on demand**. With only two MiniMax models the "medium" tier collapses. **We
     keep the cost-conscious ladder** — floor `worker`→`MiniMax-M2.7` in `agentOverrides`, `reviewer`/`oracle`/`planner`
     →`MiniMax-M3`, and let the `build` skill escalate a stuck worker per the existing ladder heuristic. Don't adopt the
     name-inferred profile bands (they won't recognize `MiniMax-*` and would misclassify).
4. **Acceptance — lean on inference; explicit `reviewer` is the real gate.** 0.33.1 infers a level per dispatch:
   read-only roles (`scout`/`researcher`/`context-builder`/`reviewer`) → `attested` (harmless), **sync** code `worker` →
   `checked` (useful: runs the `no-staged-files` git check + evidence presence), **async** writers → `reviewed` (the
   blocker). Explicit level is max'd against inferred; `none`+reason is the only way below the floor. So the native
   stance is **not "pin `none` everywhere"**:
   - keep code workers **sync** → they infer `checked`, which a code writer satisfies naturally;
   - the **only** override needed is the doc-authoring `planner` (a writer, infers `checked`, but has no tests/commands
     to show → would fail the structural check) → pin **`attested`** (lightweight report, no code-evidence checks);
   - **never** design around the `reviewed` gate (gotcha 12); explicit `reviewer` dispatches remain the real quality
     gate. This collapses the entire gotcha-12 saga to one override on one role.
5. **Salvage vs. rewrite.** **Salvage the content, discard the shape.** Lift all discipline docs (TDD, systematic-
   debugging, verification, receiving-review) verbatim. Evolve `sdd-role-mapping.md` into the shared wiring doc — nearly
   intact, minus gotcha 1 (model now in `agentOverrides`) and with gotcha 12 reduced to the single-override rule.
   Discard the superpowers-shaped orchestration prose in every `pi-*` SKILL.md; the thin skills only say "you're this
   segment, here's your job and stop point, read the wiring doc."
6. **Naming / coexistence (DECIDED — keep `pi-*`, wipe-and-replace).** The native set **reuses the `pi-*` prefix** and
   **replaces the existing port in place** — the old `pi/skills/pi-*` SKILL.md files are wiped (their reusable content
   lifted first, §6.5). Because the old port is removed, there is no coexistence problem: `pi-*` (native fallback) vs
   `superpowers:*` (daily driver) stays unambiguous. This matches Report G's stated future direction for the fallback.
   *(Safety mechanic for the wipe timing → §8.)*

---

## 7. Carried-forward hardening (stack-independent; from Reports E/F §3, G §5)

These are content, not shape — they survive the rebuild and belong in the shared wiring doc and/or the `build` skill:

- **Size→mode routing** — count `### Task N` headers; a tagged parallel group or large task count drives the batch path.
- **Scaffold-first buildability** — same-package parallel fan-out commits a compilable scaffold (types + stubs) before
  the worktree batch, so each worker branches green (`907edc7`).
- **Batch workers never escalate mid-batch** — a blocked batch worker returns a status (`BLOCKED`/`DONE_WITH_CONCERNS`);
  live `contact_supervisor` is for sequential/foreground dispatches only (`0c71867`). If a batched task genuinely needs
  a decision, don't batch it.
- **Sync sequential dispatches** — `async` only helps when the parent has other work; the SDD loop's parent always waits
  (gotcha 6). Sync also backstops acceptance (§6.4).
- **Final whole-branch review is a mandatory completion gate** — fires regardless of execution shape (loop, inline, or
  batch); no `finish`/merge before it is clean (`e5da09b`).
- **Assert native conventions over a repo's legacy artifacts** — follow a target repo's directory layout, but emit our
  own skill names, re-derive routing from the actual task count, and always persist the spec file (gotcha 13, `d058f3a`).

---

## 8. Extension dependencies (DECIDED — pi-subagents-only for orchestration)

**Creator-recommended companions (`pi-intercom`, `pi-prompt-template-model`) — do NOT install; both are superseded by
native features.** Bailon *briefly* surfaced these as recommended companions, then **removed the recommendation**
(CHANGELOG: added in one release, *"Removed again in the next release after #381 because context-visible package
recommendations were too noisy"*) and folded both capabilities into pi-subagents itself:
- **`pi-intercom`** → replaced by native `contact_supervisor` + `subagent_supervisor` (README:270, :1252 — talk-back
  *"without installing `pi-intercom`"*). We already use this as the escalation path (sequential/foreground only, per the
  batch-no-escalation gotcha). This is what Report F §6 independently found when it dropped intercom.
- **`pi-prompt-template-model`** → replaced by pi-subagents' native prompt-workflow adapter (README:1421;
  `src/slash/prompt-template-bridge.ts`). Not a dependency — but the native adapter is a *packaging option* for our
  dispatch prompts (`implementer-prompt.md`, `task-reviewer-prompt.md`): reusable native templates instead of inline
  prose. Flag for the plan phase (§9), not the design.

Two *independent* sibling extensions are also installed (unrelated to the recommended companions):

- **`pi-web-access` (0.13.0) — optional dependency, not designed around.** The builtin `researcher` role's web tools
  (`web_search`, `fetch_content`, `get_search_content`) come from it, so the `brainstorm` researcher recon step leans on
  it. That step is already optional (§4.1): present → researcher recon works; absent → `brainstorm` degrades to
  `scout` + `oracle`. Document the dependency; do **not** make it load-bearing.
- **`pi-lens` (3.8.65) — ambient, not wired in.** Live LSP/lint/type/structural feedback is tempting for workers and
  reviewers, but wiring it as a dependency cuts against the rebuild's minimize-conflict-surface thesis; buildability is
  already covered by scaffold-first + TDD + the reviewer gate. If present in the environment, a `worker` invokes the
  linter/type-checker **via `bash`** opportunistically — the skill set does not hard-wire it.

**Net:** orchestration depends only on pi-subagents' own surface (roles, chains, `agentOverrides`, acceptance,
`contact_supervisor`, `worktree`, `clarify`). pi-web-access enhances the researcher path when present; pi-lens stays
ambient.

## 9. Open items for the plan phase

**Wipe timing (DECIDED — option A):** wipe the existing `pi/skills/pi-*` on `main` now and rebuild in place. The old
skills stay recoverable from git history if the native set needs a reference during hardening; we accept running without
a live fallback net during the 2–3-run field-validation window.

**Minor — I'll default these unless you object:**
- Wiring-doc filename: rename `sdd-role-mapping.md` → something native-accurate (the set is no longer strictly "SDD"),
  e.g. `role-wiring.md`, owned by the `build` skill, symlinked by the others. *(default: rename)*
- `agentOverrides`: ship an **example block in-repo** (version-controlled reference) while the live state stays in
  `~/.pi/agent/settings.json`. *(default: ship example + document)*
- `debug` and `receiving-review`: keep **separate** files — they trigger on different events; `receiving-review` is
  pure discipline (no dispatch). *(default: separate)*
- Dispatch-prompt packaging: keep the implementer/reviewer prompts as inline reference files (as the port does), or
  express them via pi-subagents' native prompt-workflow adapter (§8) as reusable templates. *(default: inline reference
  files; evaluate the native adapter only if inline drifts)*

These are plan-level decisions; the design above is the frame they resolve within.
