# Test D — pi-parallel + pi-review on a 3-script fan-out

You're at `/var/home/user/Development/Projects/_temp/multitool/` (create it if missing). The project is a small Python package with 3 standalone CLI scripts — no shared code between them, which is the point: `pi-parallel` is for genuinely independent jobs that can fan out concurrently.

This test exercises the two pi-* skills that haven't been field-validated yet: `pi-parallel` (concurrent dispatch) and `pi-review` (adversarial post-completion review). Both are workflow-shaped — they need real work to validate.

Before anything else, load `pi-parallel` and `pi-review`. Skim the bodies once so the contracts are fresh, then come back here. Slash-command both with `/skill:pi-parallel` and `/skill:pi-review`.

The 3 scripts to build:

**1. `multitool/check_url.py`** — URL reachability check.
- HTTP HEAD request to the URL given on the command line.
- Output: status code, redirect count, DNS resolution time, total elapsed time.
- Exit codes: 0 reachable, 1 unreachable, 2 error (DNS fail / connection refused / timeout).

**2. `multitool/word_count.py`** — word counter.
- Read from a file path or stdin if no path.
- Output: word count, line count, character count.
- Optional `--exclude-stopwords` flag.

**3. `multitool/json_validate.py`** — JSON schema validator (library function, not CLI).
- `validate(data: dict, schema: dict) -> list[str]` returning error messages.
- No CLI; pure function so it can be imported by other tools.

Each script is independent. No shared `__init__.py` constants, no shared helpers. That's deliberate — `pi-parallel` only makes sense when there's no shared state to conflict on.

Phase 1 is the fan-out. Use `pi-parallel` to dispatch 3 worker subagents concurrently, one per script. Each worker: TDD the script (failing test first, watch it fail, minimal code, watch it pass), commit on its own, push a brief report. Watch the session event log to verify the dispatches actually ran concurrently (not pipelined). If they came out sequential, that's a `pi-parallel` miss-trigger to capture.

Phase 2 is the review. After all 3 workers report, invoke `pi-review` on the cumulative changes. The reviewer is dispatched with fresh context — it should not see this chat's reasoning, only the diff. It produces two verdicts: Spec Compliance (does the code match the request?) and Code Quality (clean, idiomatic, well-tested?). Findings are severity-graded: Critical / Important / Minor / Nitpick. If only one verdict came back, that's a `pi-review` miss-trigger to capture.

Phase 3 is the fix wave. Apply accepted findings with TDD where applicable. Run the test suite after each fix. Don't batch-and-pray. Once clean, invoke `pi-finishing-branch` for the standard 4-option menu (merge / push+PR / keep / discard). Don't merge or close anything — just present the options.

Document the run at `/var/home/user/Development/Projects/_temp/multitool/docs/superpowers/plans/FIELD-TEST-REPORT-D.md`. Per the standing preference, AI-generated reports stay local — that path is gitignored. The report should cover: did pi-parallel actually fan out concurrently, did pi-review produce both verdicts with severity-graded findings, and any description-tuning miss-triggers worth carrying forward.

Conventional commits per script: `feat: add check_url`, `feat: add word_count`, `feat: add json_validate`. Plus `fix: <description>` for each accepted finding.

Full scope is in `/var/home/user/Development/Projects/fiatcode/ai-stack/pi/FIELD-TEST-PREP.md` (Test D section). This prompt is the short version.