# Prompt for Field-Test A — pi-executing-plans on jsval

> You're driving this yourself in `/var/home/user/Development/Projects/_temp/jsval`. Use this as your working checklist; the rest of `ai-stack/pi/FIELD-TEST-PREP.md` has the full Test A scope in case you need it.

---

## Goal

Run **Field-Test A** from `ai-stack/pi/FIELD-TEST-PREP.md`. Build a small Python CLI that validates a JSON file against a JSON Schema, exercising `pi-executing-plans` end-to-end.

## Working directory

`/var/home/user/Development/Projects/_temp/jsval`. If not yet set up: create it, `cd` in, `git init`. This is the project's home for the duration of the test. (Do **not** use `/var/home/user/tmp/jsval`.)

## Skills to drive

- **`pi-executing-plans`** for the 4-task execution (inline single-agent — **NOT** `pi-sdd`; this test is specifically for the inline path).
- **`pi-tdd`** as the discipline for every code-producing step.
- **`pi-systematic-debugging`** if a bug surfaces mid-task.
- **`pi-verification-before-completion`** before every completion claim.
- **`pi-finishing-branch`** for end-of-plan integration decisions.

## Build scope (4 tasks)

1. **Project skeleton.** `pyproject.toml`, `src/jsval/` layout, click CLI entry point that prints help and exits 0. Use `pip install -e .[dev]` for editable install.
2. **JSON file parsing with proper exit codes.** Read JSON file from path; exit 0 on valid parse, 1 on invalid JSON syntax, 2 on file-not-found or other error.
3. **Schema validation via `jsonschema` library.** Validate parsed JSON against the schema file path. Exit 1 if validation fails; emit error details.
4. **`--format` option + tests + README.** Both `--format text` (human-readable) and `--format json` (machine-readable) outputs. Full `pytest` suite with ≥ 80% line coverage. README documents install + usage with examples.

## Acceptance criteria

1. `jsval sample.json --schema schema.json` validates a sample JSON against a sample schema (positive case).
2. Exit codes: **0** (valid), **1** (invalid — schema mismatch or invalid JSON), **2** (error — file not found, parse failure, etc.).
3. `--format text` and `--format json` both produce correct output for both valid and invalid inputs.
4. `pytest` passes; coverage ≥ 80% (`pytest --cov=jsval --cov-report=term`).
5. README documents installation + usage with examples (input file, schema file, expected output).

## Discipline

- **TDD-first** for every code-producing step. Failing test, watch it fail, minimal code to pass, watch it pass, refactor.
- **Root cause before fixes** if a verification fails. Don't patch symptoms.
- **Evidence before completion claims.** Run the actual command, read the output, cite it before saying "it works."
- **No batch-and-pray.** Implement one thing, verify it, move on.

## Constraints

- **No `pi-sdd`.** This test exercises the inline single-agent execution path. Per-task subagent dispatch would defeat the purpose.
- **No `pi-brainstorming`** for this test — the scope is given (4 tasks defined above), not vague intent.
- **Plain Python.** No Django/FastAPI/etc. Click for CLI, jsonschema for validation, pytest for tests.
- **Conventional commits.** `feat:` / `fix:` / `refactor:` / `test:` / `docs:` / `chore:`.

## At completion

Invoke `pi-finishing-branch`. Present the standard 4 options (merge / push+PR / keep / discard). Wait for my selection. Take whichever I pick.

## Report

Write **`jsval/docs/superpowers/plans/FIELD-TEST-REPORT-A.md`** with:
- Skills exercised (with model routing per role used)
- Acceptance criteria met (each one ticked with evidence — test output, exit code observed, file path)
- Brief errors caught (if any — should be few or zero since pi-executing-plans has no briefs)
- Description-tuning backlog — any miss-triggers surfaced (controller did X because description said Y but should have said Z)
- Recommended next-step adjustments

The report is gitignored (AI-generated docs stay local per standing preference). Path above is illustrative; the executor may use a slight variation if it makes more sense.

## Reference

Full Test A scope is in `/var/home/user/Development/Projects/fiatcode/ai-stack/pi/FIELD-TEST-PREP.md` (Test A section). If anything in this prompt contradicts FIELD-TEST-PREP.md, FIELD-TEST-PREP.md wins. This prompt is a checklist, not the spec.