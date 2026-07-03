# Test F — `pi-sdd` + `pi-parallel` on weft (natural-driving protocol)

This test re-validates `pi-sdd` and `pi-parallel` for the 2nd time, on a real Go codebase with established conventions. The shape: **you drive a fresh pi session with a natural request to extend an existing project, and the skills fire (or don't) as they should.** No structured prompt — that's the point. The test is whether pi's natural-language skill triggering works for a real user who wants to add a feature.

This round also exercises the freshly-installed **pi-intercom** (child→controller live escalation) and the **sync/async dispatch discriminator** (`pi-parallel` fan-out stays async; `pi-sdd` post-fan-out runs sync).

## Setup

```
cd /var/home/user/Development/Projects/fiatcode/weft
git pull                  # if you want a clean tree
git checkout -b feat/weft-stats   # or work on main, your call
/reload                   # so pi sees the new skills + pi-intercom
pi
```

Working dir is `/var/home/user/Development/Projects/fiatcode/weft`. Existing Go 1.26+ Bubble Tea TUI (v2). Don't break anything; add a feature. The CLI is currently single-mode (bare `weft` boots the TUI) — there is **no subcommand routing yet**, so adding `weft stats` means introducing dispatch while keeping bare `weft` → TUI.

## The test

Type a natural request into the pi session — something like:

> *"I want to add a `weft stats` subcommand that prints graph analytics. Three groups: **page metrics** (total pages, journals vs regular pages, orphan pages with no incoming links, empty pages), **link metrics** (total `[[wiki-links]]`, broken links, average links per page, top 10 most-linked pages), and **task metrics** (open todos by marker — TODO/LATER/DOING/WAITING — priority A/B/C breakdown, and journals that have open tasks). `--format text|json` flag, default text. Exit 0 on success, 2 on error. Follow the project's AGENTS.md — TDD, `go vet ./... && go test ./...` before every commit, conventional commits. The three metric groups are independent — each is a pure function over the already-built `graph.Index` — so they can be built in parallel; then aggregate them, add the text/JSON formatter, and wire the CLI. Multi-package change: ~6 files across `internal/stats/` and `cmd/weft/`."*

That's it. That's the test. From here on, the AI session drives the rest.

## What to watch for

The session is supposed to fire the orchestration chain organically:
- **Project recon** (no skill) — read AGENTS.md, understand conventions, learn the `internal/graph` API (`BuildIndex`, `Index`, `PageMeta`, `Ref`, `TodoBullet`), plan the file map
- `pi-parallel` should fire on the 3 independent metric implementations (`pages`, `links`, `tasks`)
- `pi-sdd` should fire for the sequential post-fan-out tasks (aggregator, formatter, CLI wiring)
- `pi-review` should fire at the end
- `pi-finishing-branch` should fire last

**If a skill doesn't fire when it should, that's a real miss-trigger.** Examples:
- `pi-parallel` doesn't fire because "prints graph analytics" wasn't a strong enough trigger for fan-out
- `pi-sdd` runs everything sequentially (no fan-out for the 3 independent metric groups) — that's the parallel-vs-sequential discrimination miss-trigger
- `pi-review` doesn't fire at the end (controller claims done without review) — that's a discipline miss-trigger

**pi-intercom watch:** the subcommand-routing decision (how `weft stats` coexists with the default TUI launch) and "what exactly counts as an orphan / empty page" are genuine ambiguities. If a worker escalates one via `contact_supervisor` (`need_decision`) and the controller answers live — rather than the worker guessing or returning `BLOCKED` — that's intercom earning its keep. Note whether it fires and how the controller handled it.

**Interject as needed.** The skills should fire at natural boundaries (recon, parallel fan-out, sequential post-fan-out, review, finish). If you want to interject — review the recon/file-map before fan-out, review each metric's implementation before moving on — do.

## What to capture

After the run:

1. **Session export.** Save to wherever your pi sessions go.
2. **FIELD-TEST-REPORT-F.md.** Write at `/var/home/user/Development/Projects/fiatcode/weft/docs/superpowers/plans/FIELD-TEST-REPORT-F.md` (gitignored). Cover:
   - Which skills fired (or didn't) at each natural boundary
   - Did `pi-parallel` actually fan out the 3 metric groups concurrently (async), or sequence them?
   - Did `pi-sdd` sequence the post-fan-out tasks cleanly (sync/foreground)?
   - Did any worker escalate via **pi-intercom**? How did the controller resolve it?
   - Did `pi-review` produce both verdicts with severity-graded findings?
   - Reviewer/advisor dispatches: `exit=0` (completionGuard fix holding)?
   - Any description-tuning miss-triggers worth carrying forward

## Acceptance criteria

Same as before, but verified against the natural session:
- 3 parallel worker dispatches in the session log (concurrent/async, not pipelined)
- 6 tasks total completed (3 parallel + 3 sequential)
- Each metric group has a corresponding table-driven test (TDD held); a CLI-level integration test for `weft stats` (plain Go test — stats is non-TUI, so no teatest goldens)
- `pi-sdd` ledger at `.sdd/<plan-stem>-progress.md` shows all tasks complete with review status
- `pi-review` produced both verdicts on cumulative changes
- `go vet ./... && go test ./...` passes; bare `weft` still boots the TUI
- `weft stats` and `weft stats --format json` both work against `testdata/fixture-graph`
- 4-option menu presented via `pi-finishing-branch`

## What this test validates

- `pi-parallel` fires on natural-language "prints graph analytics" + independent-metrics + multi-file scope
- `pi-sdd` fires for the sequential post-fan-out work (different stage, different skill), dispatching **sync/foreground**
- `pi-parallel` fan-out stays **async** (genuine concurrency) — the dispatch-mode discriminator
- **pi-intercom** escalation path (if a worker hits a real decision)
- `pi-review` fires at the end; advisor dispatches `exit=0` (completionGuard fix)
- `pi-finishing-branch` fires last
- Worker tool-scope discipline (`go test ./internal/stats/...` not `go test ./...` in a parallel worker)
- Worker DONE verification (`test -f` / `go build` before claiming done)
- All doctrines cited cleanly on a non-Python codebase

If any of these are missing, that's a real description-tuning miss-trigger to capture, not a test failure.

Full scope is in `/var/home/user/Development/Projects/fiatcode/ai-stack/pi/FIELD-TEST-PREP.md` (Test F section). This protocol is the short version.
