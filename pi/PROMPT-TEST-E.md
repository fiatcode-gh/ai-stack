# Test E — `pi-brainstorming` → `pi-plans` → `pi-executing-plans` (natural-driving protocol)

This test re-validates the full planning chain on a 2nd new-project run. The shape: **you drive a fresh pi session with a natural request, and the skills fire (or don't) as they should.** No structured prompt — that's the point. The test is whether pi's natural-language skill triggering works for a real user.

## Setup

```
mkdir -p /var/home/user/Development/Projects/_temp/mdfmt
cd /var/home/user/Development/Projects/_temp/mdfmt
git init
pi
```

Fresh pi session. Working dir is `/var/home/user/Development/Projects/_temp/mdfmt`.

## The test

Type a natural request into the pi session — something like:

> *"I want to build a markdown formatter project in go. Three subcommands — `format` (read, normalize, write to stdout), `check` (exit 0 if already normalized, 1 otherwise), `diff` (unified diff of what would change). Normalizations: ATX headings (`#`/`##`/`###`), `- ` list prefix, strip trailing whitespace, single trailing newline. Tests with TDD, conventional commits, the usual."*

That's it. That's the test. From here on, the AI session drives the rest.

## What to watch for

The session is supposed to fire the planning chain organically:
- `pi-brainstorming` should fire (intent → spec, including the spec-vs-goal uncertainty in "build a markdown formatter")
- `pi-plans` should fire on the resulting spec
- `pi-executing-plans` should fire on the resulting plan (inline execution, not per-task subagent — this is a 3-5 task simple plan)
- `pi-review` should fire at the end
- `pi-finishing-branch` should fire last

**If a skill doesn't fire when it should, that's a real miss-trigger.** Examples:
- `pi-brainstorming` doesn't fire because "build a markdown formatter" wasn't a strong enough trigger — that's the same trigger-discrimination miss-trigger we saw in Test B iter 1-2
- `pi-plans` skips brainstorming entirely and starts decomposing without a spec — that's a sequencing miss-trigger
- `pi-executing-plans` defaults to per-task subagent dispatch (turns into `pi-sdd`) when this should be the lean path — that's the simple-vs-complex plan discrimination miss-trigger

**Interject as needed.** The skills should fire at natural boundaries (spec, plan, code, review, finish). If you want to interject — read the spec before planning, the plan before executing, the code before reviewing — do. The whole point of natural-driving is that the boundaries are felt, not pre-scripted.

## What to capture

After the run:

1. **Session export.** Save to `jsval/...` — wait, no, this is mdfmt. Save to wherever your pi sessions go.
2. **FIELD-TEST-REPORT-E.md.** Write at `/var/home/user/Development/Projects/_temp/mdfmt/docs/superpowers/plans/FIELD-TEST-REPORT-E.md` (gitignored, AI-generated reports stay local). Cover:
   - Which skills fired (or didn't) at each natural boundary
   - How many stages the session went through (did it auto-run-through, or did it pause at boundaries?)
   - Did `pi-executing-plans` actually run inline (no per-task subagent ceremony)?
   - Did `pi-review` produce both verdicts with severity-graded findings?
   - Any description-tuning miss-triggers worth carrying forward

## Acceptance criteria

Same as before, but verified against the natural session rather than a structured protocol:
- Spec file at `docs/specs/mdfmt.md` (5 sections, no invented paths)
- Plan file at `docs/plans/YYYY-MM-DD-mdfmt.md` (3-5 tasks, no clarifying questions)
- Code works end-to-end (all 3 subcommands: `format`, `check`, `diff`)
- `go test ./...` passes, coverage ≥ 80% (`go test -cover`)
- 4-option menu presented via `pi-finishing-branch`

## What this test validates

- `pi-brainstorming` fires on natural-language "I want to build X" without explicit invocation
- `pi-plans` chains from the spec naturally
- `pi-executing-plans` runs inline (no `.sdd/` ceremony) for a simple plan
- `pi-review` fires at the end
- `pi-finishing-branch` fires last
- The whole chain is self-paced — skills fire when natural, pause points exist at each boundary

If any of these are missing, that's a real description-tuning miss-trigger to capture, not a test failure.

Full scope is in `/var/home/user/Development/Projects/fiatcode/ai-stack/pi/FIELD-TEST-PREP.md` (Test E section). This protocol is the short version.