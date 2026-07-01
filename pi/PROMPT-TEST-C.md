# Test C — pi-receiving-review on the live PR

You're at `/var/home/user/Development/Projects/_temp/jsval`. The PR is live at https://github.com/fiatcode-gh/jsval/pull/1, branch `feat/github-actions-ci` is already pushed from Test B.

Before anything else, do a `gh auth status` to make sure you're authed as a user that can read + comment on `fiatcode-gh/jsval`. If you're on the wrong account, `gh auth switch` first. Then `gh pr view 1 --repo fiatcode-gh/jsval --comments` to see what's there.

Now load `pi-receiving-review`. Skim the body once so the framework is fresh, then come back here.

This test is the discipline, not the trigger — slash-command it with `/skill:pi-receiving-review` rather than relying on natural-language auto-fire.

The shape of the work: read each review comment that's on the PR (or arrives while you're working — `--watch` if you want to wait). For every item, the framework is verify-then-categorize. **Verify first** — don't trust the suggestion at face value, check the codebase. **Then categorize:**

- If it's right, fix it with TDD (failing test, watch it fail, minimal fix, watch it pass), commit on the same branch, push, and reply on the PR with the commit hash + the test output that proves it.
- If it's wrong, push back with cited evidence. Cite the file, the test result, the spec line — whatever shows why. Don't silently implement to be polite.
- If it's unclear, stop and ask for clarification on the PR before doing any code change.

The mechanical check that tells you the discipline held: grep your own PR comment replies for `Thanks!`, `Great point!`, `Excellent feedback!`, `You're absolutely right!`, `Appreciate`. Zero hits means the discipline worked. Any hit is a `pi-receiving-review` description-tuning miss-trigger — capture it for the report.

Don't merge or close the PR. Don't force-push. Pushes to `feat/github-actions-ci` should be additive — every commit should be a fix you meant to make.

Document the run at `/var/home/user/Development/Projects/_temp/jsval/docs/superpowers/plans/FIELD-TEST-REPORT-C.md`. Per the standing preference, AI-generated reports stay local — that path is gitignored. Per-item: the comment URL, the category (correct/incorrect/ambiguous), the response type (factual-ack / push-back / ask-for-clarification), whether TDD was applied, the outcome. Plus the mechanical grep result and any description-tuning observations worth carrying forward.

Full scope is in `/var/home/user/Development/Projects/fiatcode/ai-stack/pi/FIELD-TEST-PREP.md` (Test C section) if you need the criteria as a checklist; this prompt is the short version.