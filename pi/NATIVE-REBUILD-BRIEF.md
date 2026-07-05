# Kickoff brief — design a NATIVE skill set around Bailon's `pi-subagents`

> **Paste to start the fresh session:** *"Read `pi/NATIVE-REBUILD-BRIEF.md`, then let's run the design brainstorm for
> the native skill set (don't write skills yet — design first)."*
> This is a **design/brainstorm** task. Invoke the brainstorming skill first; do NOT jump to writing skills.

## The one-line goal
Design (not yet build) a **native** workflow-skill set built *around* the primitives of **Nico Bailon's
`npm:pi-subagents`** — instead of *porting* `obra/superpowers` onto it (which is what the existing `pi/skills/pi-*`
family did, and which caused the friction below).

## Why — the reframe that drives this (read before designing)
Across Test E + F, the pi-* **port** kept hitting the same class of defect: superpowers assumes
**review-as-an-explicit-workflow-step** on **generic general-purpose subagents**, while Bailon's engine is built on
**named roles + review-as-an-infra-`acceptance`-gate**. Forcing superpowers' shape onto that engine produced the
`reviewed`-gate hangs, the "no settings override for `acceptance`", the completion-guard bugs (see Report F).
**Diagnosis: impedance mismatch from porting, NOT a defect in the extension.** So invert the question — build skills
whose shape follows the *engine's* primitives; let superpowers contribute only harness-agnostic discipline.

## Decisions already made (don't relitigate these — they're settled; see `pi/FIELD-TEST-REPORT-G.md`)
- **Daily driver going forward = upstream `obra/superpowers` + `npm:@tintinweb/pi-subagents`.** The hardened pi-* skills
  are a **fallback**. This design work is about the *next iteration of the fallback*, done right.
- **Approach = build native, NOT port, and NOT "re-port onto tintinweb"** (that idea was considered and superseded).
- **Foundation = Bailon's `npm:pi-subagents`** (chosen for named roles + chains + per-role model routing + TUI
  clarification — the last of which tintinweb lacks; and per-role models, which the tintinweb run flattened to a single
  MiniMax-M3 because upstream hardcodes sonnet/opus).

## Design north-star (the constraints the brainstorm works within)
- **Engine primitives are the vocabulary:** roles (worker/reviewer/scout/oracle/researcher/planner/context-builder/
  delegate), `chains`, `tasks[]` batches, `worktree`, per-role model policy (settings `agentOverrides`), TUI
  clarification, `contact_supervisor`. Skill boundaries follow *these*, not superpowers' 14-skill layout.
- **Superpowers = discipline content only:** TDD, systematic-debugging, verification-before-completion, review rigor,
  brainstorm→spec→plan. Lift the content; drop the orchestration shape.
- **Quality gating = explicit `reviewer` dispatches** (the part that actually worked in E/F). Keep `acceptance`
  deliberately **minimal** (`none`/`checked`) — never design around the `reviewed` gate that caused gotcha-12.
- **Per-role model routing is first-class:** worker→`MiniMax-M2.7`, reviewer/oracle/planner→`MiniMax-M3` (the two models
  on the user's MiniMax plan). This is Bailon's differentiated strength — design to exploit it.
- **Carry forward the stack-independent E/F hardening lessons** (Report F §3, Report G §5): size→mode routing,
  scaffold-first buildability for same-package parallel groups, batch workers must not escalate mid-batch, mandatory
  final whole-branch review, and the gotcha-13 contamination guards (assert your own conventions over a target repo's
  legacy artifacts).

## Open design questions to resolve in the brainstorm (the actual work)
1. **Skill boundaries.** Does brainstorm→plan→execute stay 3 skills, or collapse into fewer chain-driven skills that
   the engine sequences? What's the minimal skill set that covers the discipline without 1:1-mirroring superpowers?
2. **Chains vs. controller-driven loops.** Bailon has `chains` as a first-class primitive — should the SDD loop BE a
   chain definition rather than prose instructions the controller follows? What does that buy / cost?
3. **Where model policy lives.** In each skill's dispatch prompts (current pi-* approach), or centralized in settings
   `agentOverrides` per role, or both? What's least-drift?
4. **Acceptance strategy.** Confirm the "minimal acceptance + explicit reviewer" stance holds under a native design, or
   find whether any `acceptance` level (`checked`/`verified`) is actually worth using natively.
5. **Salvage vs. rewrite.** How much of the current `pi/skills/pi-*` content is reusable as-is (the discipline refs,
   `sdd-role-mapping.md`) vs. needs redesign because it encodes the port's shape?
6. **Naming / coexistence.** New native skills alongside the fallback pi-* — same names, new namespace, or replace?

## Pointers (read as needed)
- `pi/FIELD-TEST-REPORT-G.md` — the stack comparison, the decision, §4 (this direction), §5 (carry-forward lessons).
- `pi/FIELD-TEST-REPORT-F.md` — the 6 hardening fixes + why each (the acceptance-gate pain is §3.4/§3.5, gotcha-12).
- `pi/PORT-PLAN.md` — port history + the direction-change banner; `pi/skills/pi-*` — the current fallback skills;
  `pi/skills/pi-sdd/references/sdd-role-mapping.md` — the role/model/dispatch reference (candidate to salvage).
- Bailon's extension: installed at `~/.pi/agent/npm/node_modules/pi-subagents`; source `github.com/nicobailon/pi-subagents`.
  Read its current API surface (roles, `chains`, `acceptance` levels, `subagent()` options) fresh — it moves (was 0.33.1).
- Test bed + method: natural-driving field tests on `weft` (`pi/PROMPT-TEST-F.md`). Mark a skill stable after 2–3 clean
  field uses (the user's standard). Prose-first discussion; opinionated read before any scope multiple-choice.

## Constraints
- Models: MiniMax-M3 (strong) / MiniMax-M2.7 (cheap) only. Harness: pi (`@earendil-works/pi-coding-agent`).
- Commit style: `git commit -F <file>` (backticks in `-m` get bash-substituted); commit direct to `main`; push when asked.
