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

1. **Test A first** — exercises the most critical new skill (`pi-executing-plans`) and produces a real project for Tests B and C
2. **Test B second** — builds on Test A's project; validates the brainstorm→plan handoff
3. **Test C third** — depends on Test A's PR being open; validates review reception discipline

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