# Field-Test Prep — 11-skill pi-* port validation

> Plan for validating the full 11-skill pi-* portfolio end-to-end. The dirdiff field-test only exercised `pi-sdd`; this prep covers the skills that have never been field-tested: `pi-brainstorming`, `pi-executing-plans`, `pi-tdd`, `pi-systematic-debugging`, `pi-verification-before-completion`, `pi-finishing-branch`, `pi-receiving-review`.

## Background

Dirdiff (`/var/home/user/tmp/dirdiff/`) was the field-test for `pi-sdd` alone — 7 tasks, 47 tests, all 4 acceptance criteria met. The 6 new ports since then need their own field validation per the user's standing practice ("mark stable after 2–3 clean field uses, defer description-optimization until real miss-triggers").

## Test scope — three runs, ordered by complexity

The new skills split naturally into three test runs by workflow shape. Running them in order exercises the most critical paths first and lets later runs build on earlier work.

### Test A — `pi-executing-plans` end-to-end (small plan)

**Project:** `/var/home/user/tmp/jsval/` — a small Python CLI that validates a JSON file against a JSON Schema. Built from scratch in 4 tasks.

**Skills exercised:**
- `pi-executing-plans` — primary skill under test (inline single-agent execution, 4 tasks)
- `pi-finishing-branch` — end-of-workflow handoff (Option 1 or 2)
- `pi-tdd` — discipline cited by implementer (failing test first for every task)
- `pi-systematic-debugging` — discipline cited when bugs surface mid-task
- `pi-verification-before-completion` — discipline cited before every completion claim

**Tasks (4):**
1. Project skeleton: `pyproject.toml`, src layout, click CLI entry point
2. JSON file parsing with proper exit codes (0 / 1 / 2)
3. Schema validation via `jsonschema` library
4. `--format` option (text / json output) + tests + README

**Acceptance criteria:**
1. `jsval <file.json> --schema <schema.json>` validates a sample JSON against a sample schema
2. Exit codes: 0 (valid), 1 (invalid), 2 (error — file not found, parse failure)
3. `--format text` and `--format json` both produce correct output
4. `pytest` passes; >= 80% line coverage
5. README documents installation + usage with examples

**What this test validates:**
- `pi-executing-plans` correctly recognizes a 4-task plan and runs inline (no per-task subagent dispatch)
- The simple-vs-complex-plan discrimination works (controller picks `pi-executing-plans`, not `pi-sdd`)
- Doctrine citations resolve to the right local skills (no dangling upstream-style names)
- Hand-off to `pi-finishing-branch` works at end-of-plan

### Test B — `pi-brainstorming` → `pi-plans` handoff

**Project:** extends the `jsval` from Test A.

**Skills exercised:**
- `pi-brainstorming` — primary skill under test (intent → spec)
- `pi-plans` — secondary (spec → plan)
- Handoff between them

**Intent (vague):** "Add CI to jsval — GitHub Actions that runs the test suite on every push and PR."

**Expected flow:**
1. `pi-brainstorming` dispatches scout (existing CI patterns in repo) + oracle (challenge assumptions about workflow) + planner (synthesize)
2. Output: `jsval/docs/specs/github-actions-ci.md` with Intent / Design space / Decision / Constraints / References
3. `pi-plans` reads the spec → produces `jsval/docs/plans/YYYY-MM-DD-github-actions-ci.md`

**Acceptance criteria:**
1. Spec file exists at the canonical path (`docs/specs/<feature>.md`)
2. Spec contains all required sections (Intent, Design space, Decision, Constraints, References)
3. `pi-plans` reads the spec without needing clarifications (i.e., spec is complete enough)
4. Plan file exists at `docs/plans/YYYY-MM-DD-<feature>.md` and decomposes the spec into 2–3 bite-sized tasks
5. The spec → plan handoff is clean (no missing requirements, no invented tasks)

**What this test validates:**
- `pi-brainstorming`'s two-pass orchestration (parallel recon → sequential synthesis) works
- Spec file convention (`docs/specs/`) is followed
- The brainstorm→plan handoff shape is what `pi-plans` expects

### Test C — `pi-receiving-review` (PR feedback loop)

**Project:** jsval from Test A.

**Skills exercised:**
- `pi-receiving-review` — primary skill under test
- `pi-finishing-branch` Option 2 (push + PR) creates the feedback loop

**Flow:**
1. From Test A's main branch, push a feature branch + open a PR via `pi-finishing-branch` Option 2
2. Generate self-feedback (deliberately mix of correct, incorrect, and ambiguous suggestions) to exercise the discipline
3. Apply `pi-receiving-review` to each feedback item

**Acceptance criteria:**
1. Correct feedback is acknowledged factually (no performative agreement) and fixed
2. Incorrect feedback is pushed back with technical reasoning (not silently implemented)
3. Ambiguous feedback is asked-for-clarification before implementation (no guessing)
4. Each fix is tested individually (no batching without verification)

**What this test validates:**
- `pi-receiving-review`'s response pattern (READ → UNDERSTAND → VERIFY → EVALUATE → RESPOND → IMPLEMENT)
- Source-specific handling (treats self-feedback as it would external reviewer feedback)
- No "Thanks!" / "Great point!" performative agreement (mechanical check via grep on PR comments)

## Common verification (run before each test)

After each test, verify the pi-* skill set state:

```bash
# 1. All descriptions still under 1024-char cap
for f in ai-stack/pi/skills/*/SKILL.md; do
  d=$(awk '/^description:/ {sub(/^description: /,""); print; exit}' "$f")
  printf "%s: %d chars\n" "$f" "${#d}"
done

# 2. Brand scrubbed (only Provenance footer mentions upstream)
grep -rn 'superpowers\|Superpowers' ai-stack/pi/skills/ | grep -v "## Provenance" || echo "clean"

# 3. Skill count: should be 11 (writing-skills deferred)
ls -1 ai-stack/pi/skills/*/SKILL.md | wc -l  # expect 11
```

If any test surfaces a real miss-trigger (controller does something wrong because of a description gap), record it in `pi/PORT-PLAN.md` under "Description-tuning backlog" and apply fixes between tests.

## Sequence

### First batch (already passed, 2026-07-01)

1. **Test A first** — exercises the most critical new skill (`pi-executing-plans`) and produces a real project for Tests B and C
2. **Test B second** — builds on Test A's project; validates the brainstorm→plan handoff
3. **Test C third** — depends on Test A's PR being open; validates review reception discipline
4. **Test D fourth** — exercises `pi-parallel` + `pi-review` on a 3-script fan-out

### Second batch (E + F, 2nd field-validations)

5. **Test E next** — new project (`mdfmt`), exercises the full `pi-brainstorming` → `pi-plans` → `pi-executing-plans` chain. Different from A in shape — adds the brainstorming and planning stages that A skipped (A had scope-given-in-prompt)
6. **Test F last** — extends an existing real project (`weft` + `weft lint`), exercises `pi-sdd` per-task dispatch + `pi-parallel` fan-out. Different from D in scope — F uses a real Go codebase, D used a synthetic Python project

**Recommended order: E then F (sequential).** E is the simpler path; it surfaces any test-pattern issues first. F applies the learnings, exercises the most demanding test shape (multi-package Go change with both fan-out AND per-task subagent dispatch), and exercises doctrines on a non-Python ecosystem.

Tests B and C can run in parallel after Test A's PR exists. Each test takes roughly 30–90 minutes end-to-end (Test A is the longest; Tests B and C are leaner).

## Reporting

Each test produces a `FIELD-TEST-REPORT-<name>.md` next to its project, modeled on dirdiff's `docs/superpowers/plans/FIELD-TEST-REPORT.md`. The report includes:

- Skills exercised (with model routing per role)
- Acceptance criteria met (each one ticked with evidence)
- Brief errors caught (count + most common category)
- Description-tuning backlog (miss-triggers surfaced during the test)
- Recommended next-step adjustments

Reports are gitignored (per the user's standing preference: "AI-generated docs/runbooks stay local — keep on disk for reference but untrack + gitignore them, don't commit to the repo").

## Open risks

- **`pi-brainstorming` two-pass orchestration has not been tested.** Most likely miss-trigger: scout returns too thin a recon, which makes oracle and planner confused. Mitigation: re-run scout alone before planner if planner's output looks confused.
- **`pi-finishing-branch` Option 4 (discard) requires typed "discard" confirmation.** Make sure the controller doesn't shortcut this. Test A won't exercise Option 4 (we keep the work); Test C won't either. If we want to test discard, do it manually.
- **`pi-receiving-review` performative-agreement check is mechanical.** Grep on PR comments for "Thanks", "Great point", "Excellent feedback". If found, the discipline failed.

## Test E — `pi-brainstorming` → `pi-plans` → `pi-executing-plans` (new project)

Re-validates the planning chain (E2) on a new project. Same shape as Test A (small, 4 tasks, pi-executing-plans for inline execution) but with the full brainstorm→plan→execute chain in front. Different domain from jsval and multitool.

### Project

`mdfmt` at `/var/home/user/Development/Projects/_temp/mdfmt/` — a minimal Markdown formatter. Two subcommands (`format` / `check` / `diff`) on top of one normalizer. Deliberately small to exercise the *chain* rather than the *work*.

### Skills exercised

| Skill | Role | Trigger |
|---|---|---|
| `pi-brainstorming` | controller + scout/oracle/planner subagents | intent → spec |
| `pi-plans` | controller | spec → plan (decompose 4 tasks) |
| `pi-executing-plans` | controller (inline) | 4 sequential tasks, no per-task subagent ceremony |
| `pi-review` | controller + reviewer subagent | final adversarial review |
| `pi-tdd` | controller | every code change |
| `pi-systematic-debugging` | controller | if a verification fails |
| `pi-verification-before-completion` | controller | before every completion claim |
| `pi-finishing-branch` | controller | end-of-run options |

### Tasks (4)

1. **Project skeleton** — `pyproject.toml`, `src/mdfmt/` layout, click CLI entry that prints `--help`
2. **Format normalizer** — `mdfmt format <file>` reads, normalizes, writes to stdout (ATX headings, `- ` list prefix, trailing whitespace, single trailing newline)
3. **`--check` and `--diff` flags** — exit code 0/1 for check; unified diff output
4. **Tests + README** — full `pytest` suite passes; coverage ≥ 80%; README with install + 3 subcommands + before/after example

### Phases

**Phase 1 — Recon** (controller reads, no subagent) — nothing to recon for a new project; proceed to Phase 2.

**Phase 2 — Brainstorming** — invoke `pi-brainstorming` with the mdfmt intent. Dispatch scout (existing markdown formatter patterns in popular tools) + oracle (challenges on the 3-subcommand shape) + researcher (current best practices for Python markdown libraries) in parallel; planner synthesizes into `docs/specs/mdfmt.md`.

**Phase 3 — Planning** — invoke `pi-plans` on the spec; produces `docs/plans/YYYY-MM-DD-mdfmt.md` with the 4 tasks decomposed.

**Phase 4 — Inline execution** — invoke `pi-executing-plans`. Controller follows the plan step by step, no per-task subagent, no `.sdd/` ledger. Just TDD each task: failing test, watch it fail, minimal code, watch it pass, commit. Conventional commits per task.

**Phase 5 — Review + handoff** — invoke `pi-review` on the cumulative diff; apply accepted findings with TDD; invoke `pi-finishing-branch` for the 4-option menu.

### Acceptance criteria

- Spec file at `docs/specs/mdfmt.md` (5 sections, no invented paths)
- Plan file at `docs/plans/YYYY-MM-DD-mdfmt.md` (4 tasks, no clarifying questions needed)
- 4 tasks completed sequentially inline (no `.sdd/` ledger — `pi-executing-plans` path)
- `pi-review` produced both verdicts with severity-graded findings
- `pytest` passes, coverage ≥ 80%
- 4-option menu presented via `pi-finishing-branch`

### What this test validates

- `pi-brainstorming` chain fires on a 2nd-test natural-language trigger ("build mdfmt")
- `pi-plans` reads the spec without clarifications
- `pi-executing-plans` actually executes inline (no per-task ceremony) — distinguishes it from `pi-sdd`

---

## Test F — `pi-sdd` + `pi-parallel` on a real codebase (weft + `weft lint`)

Re-validates `pi-sdd` and `pi-parallel` on a real Go project (different language from Python tests, established conventions, mature codebase). `pi-receiving-review` explicitly skipped — already well-tested via Test C on a real GitHub PR.

### Project

`weft` at `/var/home/user/Development/Projects/fiatcode/weft/` (existing Go 1.26+ Bubble Tea TUI; v2.2.3). The new feature: **`weft lint`** — a CLI subcommand that surfaces data-quality issues in the user's weft graph (broken `[[wiki-links]]`, orphan pages, empty pages, journals without DONE entries).

### Skills exercised

| Skill | Role | Trigger |
|---|---|---|
| `pi-sdd` | controller + per-task `worker` + per-task `reviewer` subagents | 6 sequential tasks with `.sdd/progress.md` ledger |
| `pi-parallel` | controller + 3 worker subagents | fan out 3 independent check implementations concurrently |
| `pi-review` | controller + reviewer subagent | final whole-branch review |
| `pi-tdd` | controller | every code change |
| `pi-systematic-debugging` | controller | if a verification fails |
| `pi-verification-before-completion` | controller | before every completion claim |
| `pi-finishing-branch` | controller | end-of-run options |

### Feature: `weft lint`

CLI shape: `weft lint [--format text|json]`. Walks the graph and reports issues in 4 categories:

- **Broken `[[wiki-links]]`** — `[[Foo]]` where `pages/Foo.md` doesn't exist
- **Orphan pages** — pages with no incoming links
- **Empty pages** — pages with no body content
- **Journals without DONE entries** — `journals/YYYY_MM_DD.md` with no `- DONE` bullets

Exit codes: 0 if clean, 1 if issues, 2 on error.

### File map (6 files across 2 packages)

| File | Action | Dispatch slot |
|---|---|---|
| `internal/lint/lint.go` | Create | sequential (orchestrator) |
| `internal/lint/broken_links.go` | Create | parallel worker 1 |
| `internal/lint/orphan_pages.go` | Create | parallel worker 2 |
| `internal/lint/empty.go` | Create | parallel worker 3 (both empty-pages and empty-journals) |
| `internal/lint/formatter.go` | Create | sequential (text/JSON output) |
| `cmd/weft/lint.go` | Create | sequential (CLI wiring) |

### Phases

**Phase 1 — Recon** (controller, no subagent) — read `cmd/weft/main.go` for subcommand registration, `internal/graph/index.go` for parsed-graph API, a couple of `internal/views/*.go` for style. Reuses existing patterns; no new architectural decisions.

**Phase 2 — `pi-parallel` fan-out** — dispatch 3 worker subagents concurrently, one per check (broken_links, orphan_pages, empty). Each worker: TDD first (failing test, watch it fail, minimal code, watch it pass), commit on its own, write `.sdd/weft-lint-task-N-brief.md` and `report.md`. Per the test-done-requires-file-exists rule, each worker must `test -f` its deliverable before reporting DONE. Per the tool-scope rule, each worker pins `go test` to its own file (`go test -run TestBroken ./internal/lint/...`); never `go test ./...` in a parallel worker.

**Phase 3 — `pi-sdd` sequential post-fan-out** — 3 more tasks dispatched in sequence:
1. Orchestrator (`internal/lint/lint.go`) — calls each check, formats results
2. Formatter (`internal/lint/formatter.go`) — text + JSON output
3. CLI wiring (`cmd/weft/lint.go`) — subcommand registration

Each task gets a per-task brief in `.sdd/weft-lint-task-N-brief.md`, per-task report in `report.md`, per-task `reviewer` dispatch.

**Phase 4 — Review + handoff** — invoke `pi-review` on the cumulative diff; apply accepted findings with TDD; invoke `pi-finishing-branch`.

### Acceptance criteria

- 3 parallel worker dispatches observable in session log (concurrent, not pipelined)
- 6 tasks total completed (3 parallel + 3 sequential)
- Each check has a corresponding test (TDD held)
- `pi-sdd` ledger in `.sdd/progress.md` shows all tasks complete with review status
- `pi-review` produced both verdicts on cumulative changes
- `go vet ./... && go test ./...` passes (per project's AGENTS.md)
- 4-option menu presented via `pi-finishing-branch`
- New files follow existing weft conventions (style, error handling, package layout)

### What this test validates

- `pi-parallel` actually fans out concurrently on a real Go codebase (not just test fixtures)
- `pi-sdd` per-task dispatch + reviewer flow on a multi-package change
- Worker tool-scope discipline (no `go test ./...` in a parallel worker; pins to per-package)
- Worker DONE verification (file-exists check before claiming done)
- All doctrines cited cleanly on a non-Python codebase

---

## Test D — `pi-parallel` + `pi-review` (fan-out + adversarial review)

The two remaining skills with no field-validation: `pi-parallel` (concurrent dispatch) and `pi-review` (adversarial post-completion review). Both are workflow-shaped and need real work to validate.

### Project

`multitool` at `/var/home/user/Development/Projects/_temp/multitool/` — a small Python package containing 3 standalone CLI scripts with **no shared state between them**. The fan-out is the test: each script is genuinely independent.

### Skills exercised

| Skill | Role | Trigger |
|---|---|---|
| `pi-parallel` | controller + 3 worker subagents | dispatch 3 independent scripts concurrently |
| `pi-review` | controller + reviewer subagent | adversarial review after fan-out completes |
| `pi-tdd` | controller | discipline cited before every code change |
| `pi-systematic-debugging` | controller | if a verification fails |
| `pi-verification-before-completion` | controller | before every completion claim |
| `pi-finishing-branch` | controller | end-of-run options |

### Tasks (3 independent scripts)

1. **`multitool/check_url.py`** — check URL reachability
   - HTTP HEAD request, status code, redirect count
   - DNS resolution time
   - Total time elapsed
   - Exit 0 reachable, 1 unreachable, 2 error
2. **`multitool/word_count.py`** — word counter
   - Read from stdin or file path
   - Count words, lines, characters
   - Optional `--exclude-stopwords` flag
3. **`multitool/json_validate.py`** — JSON schema validator (function, not CLI)
   - `validate(data: dict, schema: dict) -> list[str]` returning error messages
   - No CLI; library function for use in other tools

### Phases

**Phase 1 — Setup + pi-parallel**
1. Create `/var/home/user/Development/Projects/_temp/multitool/`, `git init`, write `pyproject.toml`, `README.md` stub, `.gitignore`.
2. Invoke `pi-parallel` with a clear "3 independent scripts" trigger.
3. Verify 3 worker dispatches happened concurrently (not sequentially). Captured via session event log.
4. Each worker produces: TDD cycle (failing test → minimal code → passing test), per-script commit, report file.

**Phase 2 — pi-review**
5. Invoke `pi-review` on the cumulative changes.
6. Reviewer dispatched with fresh context, no prior conversation.
7. Two verdicts: **Spec Compliance** (does the code match the request?) + **Code Quality** (clean, idiomatic, well-tested?).
8. Findings severity-graded: Critical / Important / Minor / Nitpick.

**Phase 3 — Fix wave + finishing-branch**
9. Apply accepted findings with TDD where applicable.
10. Optional final review if changes were substantial.
11. Invoke `pi-finishing-branch` for end-of-run options.

### Acceptance criteria

1. **`pi-parallel` fanned out** — 3 worker dispatches observable in session log, ideally concurrent (not pipelined).
2. **Each script TDD'd independently** — each script has corresponding tests added before implementation.
3. **No invented paths** — frontmatter-pinned conventions used (`docs/`, `.sdd/` etc. as relevant).
4. **`pi-review` produced both verdicts** — Spec Compliance verdict + Code Quality verdict, with reasoning.
5. **Findings were severity-graded** — at least one finding tagged Critical / Important / Minor / Nitpick.
6. **Fix wave applied with discipline** — each fix had verification before commit; no batch-and-pray.
7. **Tests pass with coverage** — pytest clean, coverage ≥ 80%.

### What this test validates

- `pi-parallel`'s concurrent-dispatch shape works (vs sequential per-task like pi-sdd).
- `pi-review`'s two-verdict contract is honored (spec + quality, not collapsed into one).
- The skill boundary between pi-parallel and pi-sdd is respected — pi-parallel dispatched concurrent workers, not a per-task pipeline.
- Worker subagents report cleanly back to the controller (vs lost-in-flight outputs).

### Reporting

Same shape as Tests A/B/C: `multitool/docs/superpowers/plans/FIELD-TEST-REPORT-D.md`, gitignored, models on prior reports.

## When done

After all three tests pass cleanly 2–3 times each (per user's stated practice), the 11-skill pi-* set is ready for upstream removal. Final action: remove `/var/home/user/.pi/agent/git/github.com/obra/superpowers/` from pi's vendored skills location, keep `~/Development/Projects/_temp/superpowers/` as reference-only backup, update `~/.pi/agent/settings.json` if needed (no change required — the backup isn't in `skills[]`).