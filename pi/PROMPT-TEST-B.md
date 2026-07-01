# Prompt for Field-Test B — pi-brainstorming → pi-plans handoff

> You're driving this yourself in `/var/home/user/Development/Projects/_temp/jsval`. Use this as your working checklist; `ai-stack/pi/FIELD-TEST-PREP.md` (Test B section) has the full scope in case you need it.

---

## Goal

Take a vague intent ("add CI"), produce a structured spec via `pi-brainstorming`, then decompose it into a plan via `pi-plans`. Validates the intent → spec → plan chain — the *planning* half of the pi-* portfolio.

## Working directory

`/var/home/user/Development/Projects/_temp/jsval` — continues from Test A. The repo already has `pyproject.toml`, `src/jsval/`, `tests/`, `README.md`, and a working test suite. **Do not create a new project.** The spec/plan will land alongside the existing code.

## Skills to drive

- **`pi-brainstorming`** — primary skill. Takes the vague intent, dispatches `scout` + `oracle` + (`researcher` if conditions trigger) in parallel, then `planner` synthesizes the outputs into a spec file.
- **`pi-plans`** — secondary. Reads the spec, decomposes it into a plan file.

All other pi-* skills are out of scope: no code = no `pi-tdd`, no `pi-executing-plans`, no `pi-finishing-branch` at the end.

## Vague intent

> "Add CI to jsval — GitHub Actions that runs the test suite on every push and PR."

Enough detail to convey intent; not enough to be a spec. The point of `pi-brainstorming` is to expand this into structured form.

## Expected flow

### Phase 1 — `pi-brainstorming`

1. Invoke `pi-brainstorming` with the intent above.
2. Observe the orchestration. Watch for:
   - Parallel dispatch of `scout`, `oracle`, and (maybe) `researcher`
   - `planner` synthesizing AFTER the parallel pass returns
   - Any clarifying questions before dispatch
3. Spec output expected at `jsval/docs/specs/github-actions-ci.md`.
4. Verify the spec has all 5 required sections: **Intent**, **Design space**, **Decision**, **Constraints**, **References**.

### Phase 2 — `pi-plans` handoff

5. Invoke `pi-plans` with the spec as input.
6. Plan output expected at `jsval/docs/plans/YYYY-MM-DD-github-actions-ci.md`.
7. Verify the plan decomposes the spec into 2–3 bite-sized tasks (sized for `pi-executing-plans` — small enough to do inline).

### Phase 3 — observations

8. Capture observation data for the FIELD-TEST-REPORT (see "What to capture" below).

## Acceptance criteria

1. **Spec file exists** at `jsval/docs/specs/github-actions-ci.md`.
2. **Spec structure complete** — all 5 sections present with non-trivial content (not stubs).
3. **Spec → plan handoff is clean** — `pi-plans` reads the spec and produces a plan WITHOUT asking the user clarifying questions. (If it asks, that's a spec-quality gap; capture it for the report.)
4. **Plan file exists** at `jsval/docs/plans/YYYY-MM-DD-github-actions-ci.md` with 2–3 bite-sized tasks derived from the spec.
5. **No invented paths** — controller follows frontmatter defaults (`docs/specs/`, `docs/plans/YYYY-MM-DD-<feature>.md`). Does not invent `docs/superpowers/specs/` or similar.

## Discipline

- **No code produced.** This is a planning test, not an execution test. The output is spec + plan files, not code.
- **No `pi-sdd` / `pi-executing-plans`** — those are execution skills, out of scope.
- **Observe, don't override.** If `pi-brainstorming` or `pi-plans` does something unexpected, capture it for the report rather than correcting on the fly. The whole point of the test is to surface what the skills do without intervention.
- **One git commit at the end** (optional) — commit the spec + plan files together so the session export captures a clean checkpoint. Conventional commit: `docs: add CI spec + plan`.

## What to capture (for FIELD-TEST-REPORT-B.md)

### For `pi-brainstorming`
- How many of `scout` / `oracle` / `researcher` actually dispatched
- Whether `researcher` was skipped (and why — no external unknowns?)
- Whether `planner` waited for all parallel dispatches or started earlier
- Spec file output path (does it match canonical `docs/specs/<feature>.md`?)
- Any clarifying questions before dispatch

### For `pi-plans`
- Did it ask any clarifying questions about the spec?
- Plan output path (does it match `docs/plans/YYYY-MM-DD-<feature>.md`?)
- Task count and per-task size
- Whether each task is "bite-sized" per the `pi-plans` description criteria (one behavior, clear name, verifiable)

### For the spec → plan handoff
- Was anything lost between spec and plan?
- Was anything added in the plan that wasn't in the spec (controller invention vs spec coverage)?
- Brief-quality analog: did the controller write task descriptions from memory, or did it re-read the spec?

### Description-tuning miss-triggers (any of these)
- Controller invented paths not specified in the skill frontmatter
- Controller skipped a phase (e.g., went directly to writing a spec without dispatching scout)
- Controller merged brainstorming and planning into one pass
- `pi-plans` asked for clarifications that the spec should have answered (spec-quality miss)

## At completion

This test doesn't end with code execution. No `pi-finishing-branch` invocation (no branch to finish; we're staying on `main`). Instead:

- Document everything in `jsval/docs/superpowers/plans/FIELD-TEST-REPORT-B.md` (gitignored).
- One conventional commit at the end (`docs: add CI spec + plan`) optional.

## Reference

Full Test B scope is in `/var/home/user/Development/Projects/fiatcode/ai-stack/pi/FIELD-TEST-PREP.md` (Test B section). If anything in this prompt contradicts FIELD-TEST-PREP.md, FIELD-TEST-PREP.md wins. This prompt is a checklist, not the spec.