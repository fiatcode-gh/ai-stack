# Test F — `pi-sdd` + `pi-parallel` on weft (natural-driving protocol)

This test re-validates `pi-sdd` and `pi-parallel` for the 2nd time, on a real Go codebase with established conventions. The shape: **you drive a fresh pi session with a natural request to extend an existing project, and the skills fire (or don't) as they should.** No structured prompt — that's the point. The test is whether pi's natural-language skill triggering works for a real user who wants to add a feature.

## Setup

```
cd /home/user/Development/Projects/fiatcode/weft
git pull                  # if you want a clean tree
git checkout -b feat/weft-lint   # or work on main, your call
/reload                   # so pi sees the new skills
pi
```

Working dir is `/home/user/Development/Projects/fiatcode/weft`. Existing Go 1.26+ Bubble Tea TUI (v2.2.3). Don't break anything; add a feature.

## The test

Type a natural request into the pi session — something like:

> *"I want to add a `weft lint` subcommand to this project. Walks the graph and reports: broken `[[wiki-links]]` (target doesn't exist), orphan pages (no incoming links), empty pages (no body content), journals without DONE entries. `--format text|json` flag. Exit 0 if clean, 1 if issues, 2 on error. Follow the project's AGENTS.md conventions — TDD, `go vet` + `go test ./...` before every commit, conventional commits. Tests with `teatest` golden pattern. Multi-package change: 6 files across `internal/lint/` and `cmd/weft/`."*

That's it. That's the test. From here on, the AI session drives the rest.

## What to watch for

The session is supposed to fire the orchestration chain organically:
- **Project recon** (no skill) — read AGENTS.md, understand conventions, plan the file map
- `pi-parallel` should fire on the 3 independent check implementations (broken_links, orphan_pages, empty)
- `pi-sdd` should fire for the sequential post-fan-out tasks (orchestrator, formatter, CLI wiring)
- `pi-review` should fire at the end
- `pi-finishing-branch` should fire last

**If a skill doesn't fire when it should, that's a real miss-trigger.** Examples:
- `pi-parallel` doesn't fire because "Walks the graph and reports" wasn't a strong enough trigger for fan-out
- `pi-sdd` runs everything sequentially (no fan-out for the 3 independent checks) — that's the parallel-vs-sequential discrimination miss-trigger
- `pi-review` doesn't fire at the end (controller claims done without review) — that's a discipline miss-trigger

**Interject as needed.** The skills should fire at natural boundaries (recon, parallel fan-out, sequential post-fan-out, review, finish). If you want to interject — review the spec/recon before fan-out, review each check's implementation before moving to the next, etc. — do.

## What to capture

After the run:

1. **Session export.** Save to wherever your pi sessions go.
2. **FIELD-TEST-REPORT-F.md.** Write at `/home/user/Development/Projects/fiatcode/weft/docs/superpowers/plans/FIELD-TEST-REPORT-F.md` (gitignored). Cover:
   - Which skills fired (or didn't) at each natural boundary
   - Did `pi-parallel` actually fan out 3 checks concurrently (or did it sequence them)?
   - Did `pi-sdd` sequence the post-fan-out tasks cleanly?
   - Did `pi-review` produce both verdicts with severity-graded findings?
   - Any description-tuning miss-triggers worth carrying forward

## Acceptance criteria

Same as before, but verified against the natural session:
- 3 parallel worker dispatches in the session log (concurrent, not pipelined)
- 6 tasks total completed (3 parallel + 3 sequential)
- Each check has a corresponding test (TDD held)
- `pi-sdd` ledger in `.sdd/progress.md` shows all tasks complete with review status
- `pi-review` produced both verdicts on cumulative changes
- `go vet ./... && go test ./...` passes
- 4-option menu presented via `pi-finishing-branch`

## What this test validates

- `pi-parallel` fires on natural-language "Walks the graph and reports" + multi-file scope
- `pi-sdd` fires for the sequential post-fan-out work (different stage, different skill)
- `pi-review` fires at the end
- `pi-finishing-branch` fires last
- Worker tool-scope discipline (`go test -run TestBroken ./internal/lint/...` not `go test ./...`)
- Worker DONE verification (`test -f` before claiming done)
- All doctrines cited cleanly on a non-Python codebase

If any of these are missing, that's a real description-tuning miss-trigger to capture, not a test failure.

Full scope is in `/var/home/user/Development/Projects/fiatcode/ai-stack/pi/FIELD-TEST-PREP.md` (Test F section). This protocol is the short version.