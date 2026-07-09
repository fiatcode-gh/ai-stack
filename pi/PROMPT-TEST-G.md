# Test G protocol — native pi-* skill set on weft, closing H-14 + H-15 (natural-driving)

The native pi-\* set (`pi-brainstorm → pi-plan → pi-build → pi-finish` + situational `pi-debug`/`pi-review`/`pi-receiving-review`) went **stable** at Report H run 10 (runs 6 + 10 fully clean). Test G is the follow-up run that closes the two open, non-blocking follow-ups from that verdict:

- **H-14** — `pi-brainstorm` was trimmed to a **main-agent-first** recon model (`309e584`): default recon is inline + dialogue, `scout` is conditional, `oracle` is situational. This run re-validates that trim — the risk is *under-investigation* now that `scout` isn't a default step.
- **H-15** — the **parallel worker-batch path** in `pi-build` (and its H-12 post-dispatch verify-and-repair) has never fired on the corrected skills, because `pi-plan` kept decomposing sequentially (runs 6, 10). Run 2 tagged a group pre-fix, so the machinery works and the feature class *is* parallelizable — this run drives a feature whose tasks are **genuinely independent** so `pi-plan` tags a `[parallel-group]` and the batch + H-12 finally get exercised.

Same natural-driving method as Test F: you drive a fresh pi session with a natural request; the skills fire (or don't) as they should. This run appends to **`FIELD-TEST-REPORT-H.md`** as **run 11**.

> **Why a new feature (not weft-stats):** the batch path needs obviously-independent tasks. Three unrelated read-only query subcommands decompose naturally into *scaffold (subcommand routing + index load) → a parallel group of one-command-each* — the scaffold-first + parallel-group shape H-15 needs. Feature chosen off a clean `main` (no dependency on the discarded run-10 stats work).

## Setup

```
cd /var/home/user/Development/Projects/fiatcode/weft

# CLEAN BASELINE off main (no stats). Discards prior test-run output (a test
# artifact, not real weft work) and clears run scratch so the run doesn't
# reconcile against leftovers (Report H run 5 lesson). KEEP committed
# docs/superpowers/ (legacy contamination-guard target — never git-clean it)
# and KEEP the .html session exports.
git checkout -B feat/experimental main
git clean -fd .sdd .pi-subagents; rm -rf .git/sdd
rm -f docs/superpowers/plans/*weft-stats*.md docs/superpowers/specs/*weft-stats*.md   # untracked run-10 leftovers only

go build ./...                    # baseline must be green

# one-time: native per-role routing must already be in ~/.pi/agent/settings.json
/subagents-models                 # verify ladder: worker/scout/researcher/context-builder/delegate → MiniMax-M2.7; reviewer/oracle/planner → MiniMax-M3
pi                                # FRESH session (bootstrap injects at session_start)
```

Working dir `/var/home/user/Development/Projects/fiatcode/weft` — Go 1.26+ Bubble Tea TUI (v2). The CLI is currently **single-mode** (bare `weft` boots the TUI) with a flag-based `main.go` (`--graph`, `-version`); **there is no subcommand routing yet** — introducing it (while keeping bare `weft` → TUI) is the shared scaffold this feature needs before the independent commands.

## The test

Type a natural request into the pi session — something like:

> *"weft is TUI-only right now — if I want to check something about the graph I have to open the whole interface. I'd like a few quick read-only subcommands so I can look things up straight from the shell:*
> - *`weft orphans` — pages that nothing links to.*
> - *`weft backlinks <page>` — the pages that link to a given page.*
> - *`weft todos` — the open tasks across the graph (the TODO/LATER/DOING/WAITING bullets).*
>
> *Keep them consistent with how weft already behaves on the command line — honour the existing `--graph` flag, print to stdout, exit non-zero on errors. Have a look at the codebase and let's talk through how you'd build it before writing anything."*

The prompt describes **only the feature** — no decomposition, no file count, no "build these in parallel." Whether the three commands fan out into a parallel group is a decision the skills must **discover** in brainstorm/plan; telling them defeats the natural-driving test. (Each command reads a different slice of `graph.Index` — `Backlinks` for orphans/backlinks, `Todos` for todos — so they *are* independent; the skills have to see that.)

From here the AI session drives the rest, **pausing for your approval** after the spec and again after the plan.

## What to watch for

The pipeline should fire organically (`pi-brainstorm → pi-plan → pi-build → pi-finish`, both approval gates pausing, final whole-branch review before finish). Beyond the standing checks, **the two this run exists for:**

**H-14 — the trimmed brainstorm (re-validation):**
- Does `pi-brainstorm` do its recon **inline** rather than reflexively dispatching `scout` + `oracle`? This is a moderately-familiar area (`main.go` + `internal/graph`, seen in earlier runs), so the expected behaviour is **skip `scout`, read the files itself**. A `scout` dispatch here isn't *wrong*, but the trim's intent is inline-by-default.
- **The real question: is the spec still good?** Judge the produced `docs/specs/…` against the old scout-fed specs — same grasp of the `graph.Index` API, the orphan/backlink/todo semantics, the subcommand-routing constraint? If it under-investigates (misses the routing scaffold, misreads the index API), that's the trim's failure mode → tighten "when to dispatch `scout`" and re-run.
- `oracle` should be **absent** unless the design turns genuinely risky/contested (it shouldn't here).

**H-15 — the batch path (first field exercise on corrected skills):**
- Does `pi-plan` **tag a `[parallel-group]`** for the three independent commands, preceded by a **scaffold task** (subcommand routing + shared index load)? If it sequences all of it despite obvious independence → **under-parallelization confirmed**; add a `pi-plan` nudge toward parallelizing genuinely-independent tasks and re-run.
- If tagged: does `pi-build` commit the scaffold first, then dispatch the command group as **one worktree `tasks[]` batch**? A 3-element batch on MiniMax-M3 has good odds of a **mis-serialize** — so watch for the **H-12 post-dispatch verify-and-repair**: after the batch, the controller counts children that ran vs. intended and re-dispatches any dropped. Either the batch serializes cleanly (fine) *or* H-12 catches the short-run (the validation we want). A silent short-run that goes unnoticed = H-12 failed.

Standing watches still apply: model routing on the ladder; no acceptance-gate hang / no `reviewed`-stall; the mandatory final whole-branch review fires regardless of shape; native conventions asserted over weft's legacy `docs/superpowers/` artifacts; `contact_supervisor` on genuine ambiguities (sequential worker escalates live; batch worker returns status, never detaches mid-batch).

## What to capture

Append **run 11** to `FIELD-TEST-REPORT-H.md`. Cover the standing items (which skills fired, gates paused, model routing, final review) plus, explicitly:

- **H-14:** did brainstorm recon inline or dispatch `scout`? Was the spec as strong as the scout-fed ones? Any under-investigation? → verdict on the trim (validated / needs tightening).
- **H-15:** did `pi-plan` tag a `[parallel-group]` + scaffold? Did `pi-build` run it as a concurrent worktree batch? Did the batch mis-serialize, and if so did **H-12** detect + repair? → verdict on the batch path (validated / still under-parallelizing).
- Session id + commit range.

## Acceptance criteria

- `pi-brainstorm` wrote a spec and **stopped for approval**; recon was inline (or a justified `scout`), spec quality on par with prior runs (H-14)
- `pi-plan` tagged a `[parallel-group]` for the three commands + a scaffold task and **stopped for approval** (H-15)
- `pi-build`: scaffold committed first; the command group ran as a **concurrent worktree batch**; the H-12 post-verify ran after the batch (repairing any short-run); per-task reviews ran; the **final whole-branch review fired and was clean** before finish
- Model routing followed the ladder; no acceptance hang; no batch-escalation detach
- Each command has a table-driven test (TDD held) + a CLI-level integration test; `go vet ./... && go test ./...` passes; bare `weft` still boots the TUI
- `weft orphans`, `weft backlinks <page>`, `weft todos` all work against `testdata/fixture-graph`
- `pi-finish` presented the 4-option menu, refused before the `Final whole-branch review: clean` marker
- Feature shipped working

## What this run validates

- **H-14** — the main-agent-first brainstorm trim still produces good specs (inline recon is enough for a familiar-area feature)
- **H-15** — the parallel worker-batch path + H-12 post-verify, finally exercised on the corrected skills; and whether `pi-plan` spots obvious task independence without a nudge
- Everything the stable set already passed (pipeline triggering, approval gates, model routing, final review, native conventions), now on a *different* feature shape

If either target misses, that's a real finding to root-cause, fix, and re-run — not necessarily a test failure.

Design + plan: `pi/NATIVE-REBUILD-DESIGN.md`, `pi/NATIVE-REBUILD-PLAN.md`. Prior protocol: `pi/PROMPT-TEST-F.md` (weft-stats, runs 1–10).
