# Skills Audit Fixes Implementation Plan

> Execute with flow-executing-plans, task by task.

**Goal:** Apply the audit-fix design — resolve every conflict and defect the 2026-09-02 skills sweep found.
**Spec:** docs/specs/2026-09-03-skills-audit-fixes-design.md

## Global constraints

- Every flow SKILL.md stays at or under 120 lines (`tests/flow-skills.test.mjs`). Current headroom: flow-auditing-codebases 0, flow-reviewing-prs 1, flow-receiving-pr-reviews 5. After editing any flow SKILL.md, run `wc -l` on it.
- Pinned phrases that must survive verbatim (`tests/flow-skills.test.mjs`, `tests/flow-ldd.test.mjs`): flow-brainstorming "ONE at a time", "docs/specs/"; flow-using-skills "trivial, it is not - use the full flow", "prove the edit with fresh evidence"; flow-executing-plans "dual review", "not all review"; flow-handover "Invoke flow-using-skills natively", "Never write it to a file"; flow-receiving-pr-reviews "obsolete", "disproved"; "journal-update" stays present in flow-reviewing-prs, flow-auditing-codebases, flow-receiving-pr-reviews; build-prompt.md "carries commands, never shell blocks".
- Never introduce these strings: "TodoWrite", "Claude Code", "Skill tool", "superpowers:", "`Edit`", "`Write`", "Edit tool", "Write tool", "weft:", "## Provenance"; no "fallback" in flow-using-skills; no "--bg" or "claude -n" in build-prompt.md; no model names (opus/sonnet/haiku/gpt/…) in the PR skills.
- Match each file's dash style: flow SKILL.md files use ASCII " - "; ldd references and weft files use " — ".
- These are prose edits: no new tests (spec, Testing section). Per-task verification is targeted grep plus `wc -l`; the full suite (`tests/run.sh`) runs in Task 8.
- One conventional commit per task, exact messages given below.

### Task 1: Doctrine — one ladder, LDD carve-out, Forgejo routing

**Files:** shared/agents/GLOBAL.md

- [x] Append to the docs-locations paragraph (ends "…is a tool label, not a content kind."):
  " One exception: an epic run under flow-ldd keeps its story specs in the epic's ledger directory (`docs/<domain>/`), beside the decisions that cite them."
- [x] Replace the paragraph "Handoff and session prompts must embed this full execution workflow (plan → delegate-and-review → TDD). Never drop planning for "small" tasks." with:
  "Calibrate ceremony to one ladder, everywhere: a trivial mechanical edit (about ten lines, no design decision) is a direct edit plus fresh verification; small work (under about thirty lines, no real logic) is test-first implementation with no plan document; thirty lines or more, or any real logic, takes the full flow — spec, plan, then implementer and reviewer subagents, with both reviews (spec compliance, then quality) on every delegated task. Handoff and session prompts embed this ladder."
- [x] Delete the paragraph "When delegating a task to a subagent, run both reviews (spec, then quality) per task — do not skip on "trivial" tasks. But scale the ceremony to the task: …" (its surviving content now lives in the ladder). The subagent-hearsay paragraph between the two stays.
- [x] Replace the Forgejo bullet "- Forge/CI ops on `git.fiatcode.dev` (PRs, reviews, issues, releases, CI status) → use the `forgejo` skill, …" with:
  "- Forge mechanics on `git.fiatcode.dev` (PR status/open/checkout/merge, issues, releases, CI status, notifications) → use the `forgejo` skill, which wraps the `tea` CLI. Judgment work goes to the flow pair instead: forming a review verdict is `flow-reviewing-prs`; triaging feedback on the user's own pull request is `flow-receiving-pr-reviews`. Auth is a dedicated scoped token registered in `tea` (one-time). GitHub repos still use `gh`."
- [x] Verify: `grep -c "Never drop planning" shared/agents/GLOBAL.md` prints 0; `grep -c "flow-reviewing-prs" shared/agents/GLOBAL.md` prints 1.
- [x] Commit: `git commit -am "docs(doctrine): one ceremony ladder, ldd spec carve-out, forgejo routing split"`

### Task 2: flow-using-skills — mailbox row, gate clause, write grant

**Files:** shared/skills/flow-using-skills/SKILL.md

- [x] Insert a table row after the flow-handover row:
  `| flow-mailbox              | Two sessions must converse durably through files, or a skill names the mailbox |`
- [x] In the trivial-change bullet, after "Make the edit directly in this session.", insert:
  "This gate skips the whole flow; a workflow above it may separately drop just the plan document for small work."
- [x] Replace the dispatch-rule bullet's ending "; work that writes still needs the user." with:
  "; work that writes still needs the user - and a user-approved plan, or a direct instruction to execute one, is that authorization for the write dispatches its execution defines."
- [x] Verify: `wc -l` ≤ 120; `grep -c "flow-mailbox" SKILL.md` ≥ 1; the two pinned phrases still present; no "fallback".
- [x] Commit: `git commit -am "fix(flow-using-skills): mailbox row, trivial-gate scope, plan-approval write grant"`

### Task 3: flow-brainstorming — read first, review before commit

**Files:** shared/skills/flow-brainstorming/SKILL.md

- [x] Replace step 2 with:
  "2. Open with an opinionated read: your reading of the intent, the forks
     it implies, and a recommendation - in prose. Then converge with
     clarifying questions ONE at a time, structured multiple-choice where
     the fork is enumerable. Cover purpose, constraints, success criteria."
- [x] Step 6: drop " and commit it" — becomes "On approval, write the spec to `docs/specs/YYYY-MM-DD-<topic>-design.md`."
- [x] Step 8: becomes "Ask the user to review the spec file. Wait for approval, then commit it."
- [x] Verify: `wc -l` ≤ 120; "ONE at a time" and "docs/specs/" present.
- [x] Commit: `git commit -am "fix(flow-brainstorming): opinionated read first, review the spec before committing"`

### Task 4: executing-plans, finishing, handover — ordering and wording

**Files:** shared/skills/flow-executing-plans/SKILL.md, shared/skills/flow-finishing/SKILL.md, shared/skills/flow-handover/SKILL.md

- [ ] executing-plans, direct-mode paragraph: replace "then still dispatch ONE reviewer over the whole branch before flow-finishing (the dual-review step below applies)." with "then still run the whole-branch review before flow-finishing - the After the last task section applies unchanged, so a high-risk branch may take dual review, otherwise ONE reviewer."
- [ ] executing-plans, After the last task step 2: replace "same prompt over MERGE_BASE..HEAD, plus the recorded Minor findings for triage." with:
  "The prompt: "Review commits MERGE_BASE..HEAD (run `git diff MERGE_BASE..HEAD`) against the whole plan: <every task's text + global constraints>. Check BOTH: (1) spec compliance; (2) code quality. Report APPROVED, or findings as Critical/Important/Minor with file:line." Append the recorded Minor findings for triage."
- [ ] finishing: swap steps 3 and 4 so "Confirm the base branch (usually main). Unsure? Ask…" comes before "Measure the change: `git diff <base>...<branch> --stat`…". Renumber nothing else.
- [ ] finishing step 5: "Present exactly these options" becomes "Present these options".
- [ ] handover step 1: after "…frees this checkout while the labor session runs.", insert "Name the branch after the spec topic - recovery below depends on that."
- [ ] handover step 2: append to the exclude-file paragraph: "(flow-auditing-codebases asks before this same write - its contract allows only the report; this skill owns its workspace.)"
- [ ] handover starter prompt: re-flow the orphaned "No plan / yet?" wrap into "No plan yet? Read flow-writing-plans, write the plan, get the user's approval." across clean lines. No content change.
- [ ] Verify: all three files ≤ 120 lines; "dual review", "not all review", "400 changed lines", "Invoke flow-using-skills natively" all still present.
- [ ] Commit: `git commit -am "fix(flow): base-first finishing, direct-mode review wording, handover naming rule"`

### Task 5: PR skills and build prompt — routing guards, taxonomy, shell-block clause

**Files:** shared/skills/flow-reviewing-prs/SKILL.md, shared/skills/flow-receiving-pr-reviews/SKILL.md, shared/skills/flow-auditing-codebases/SKILL.md, shared/skills/flow-ldd/references/build-prompt.md

- [ ] reviewing-prs scope guard, add bullet: "- Mechanics-only asks on git.fiatcode.dev (status, checkout, merge, an approve the user already decided) belong to the forgejo skill."
- [ ] reviewing-prs step 5: tighten the success sentence to fit the cap: "Success: report the review URL; invoke `journal-update` (where available) with head/action/blocker/follow-up counts — its approval gate covers the wording, never blocking the review — then remove the worktree and ref." File must end ≤ 120 lines; reflow this paragraph to absorb the added guard bullet.
- [ ] receiving-pr-reviews scope guard, add bullet: "- Mechanics-only forge asks on git.fiatcode.dev (merge, re-request, status) belong to the forgejo skill; this workflow triages and answers the feedback itself."
- [ ] receiving-pr-reviews step 5: replace "then resolves only threads that were fixed, accepted as disproved, or obsolete — never a clarification thread." with "then resolves the threads whose finding was fixed, accepted as disproved, already addressed, or obsolete — never a clarification or deferred thread."
- [ ] auditing-codebases scope guard: "(docs/superpowers/, leftover docs/flow/, or nothing)" becomes "(leftover directories from other tools, or nothing)".
- [ ] auditing-codebases closing paragraph: "Afterwards offer both, never auto-run:" becomes "Where available, offer both, never auto-run:". Net line count must not grow — the file is exactly at the cap.
- [ ] build-prompt.md: replace the shell-blocks paragraph with:
  "**The prompt carries commands, never shell blocks.** Allowed, and required verbatim: the shipped tool's own command lines, with the absolute path you resolved. Banned: any copy-ready compound shell — a `timeout ... sh -c '...'` wrapper, a heredoc, a redirection — that reinvents a mechanic the tool owns. The protocol has no by-hand write path, and a prompt must not reinvent one: a build session that meets such a block runs the block, because a fence is the strongest thing on a page — one did, with the tool's own line sitting further down the same prompt. Name the tool's command for every mechanic. If the worker cannot reach the tool, its instruction is to stop and say so." (Re-wrap to the file's column width.)
- [ ] Verify: the three SKILL.md files ≤ 120 lines each; "journal-update" present in both reviewing and auditing; "carries commands, never shell blocks" present in build-prompt.md; `node tests/flow-ldd.test.mjs` passes.
- [ ] Commit: `git commit -am "fix(flow): forge-mechanics guards, resolve-set taxonomy, build-prompt shell-block clause"`

### Task 6: weft — shell-neutral setup, DOING, grep -rl, portable injector path

**Files:** shared/skills/journal-update/references/conventions.md, shared/skills/journal-update/SKILL.md, shared/skills/find-todo/SKILL.md, shared/skills/memory-update/SKILL.md, shared/skills/memory-gc/SKILL.md, shared/skills/recall-memory/SKILL.md, shared/skills/retrofit/SKILL.md

- [ ] conventions.md, new section after "Git and sync":

  "## Graph path — `WEFT_GRAPH`

  The graph root lives in the shell variable `${WEFT_GRAPH}` (commonly `~/Documents/fiat-codex`). Every skill checks it before touching the graph and stops on MISSING — never a hardcoded default. To persist it, hand the user a command in their login shell's own syntax — check the shell first (`basename "$SHELL"`), never assume bash:

  - fish: `set -Ux WEFT_GRAPH ~/Documents/fiat-codex`
  - POSIX shells (bash, zsh): `export WEFT_GRAPH="$HOME/Documents/fiat-codex"` in the shell's rc file

  Then have the user start a fresh session so the variable is present."
- [ ] In find-todo, memory-update, memory-gc, recall-memory, retrofit: replace the whole "Graph path — required env var" section body with:

  "Before any other step, confirm the graph root is set and exists:

  ```bash
  [ -n "${WEFT_GRAPH:-}" ] && [ -d "${WEFT_GRAPH}" ] && echo "ok: ${WEFT_GRAPH}" || echo "MISSING"
  ```

  On MISSING, stop and ask the user to configure it — the persist command, fitted to their login shell, is in `references/conventions.md` ("Graph path"). Never fall back to a hardcoded path. Always write `${WEFT_GRAPH}` with braces inside commands."
- [ ] journal-update Step 0: replace "(`export WEFT_GRAPH="$HOME/Documents/fiat-codex"` in their shell rc)" with "— the persist command, fitted to their login shell, is in `references/conventions.md` ("Graph path")".
- [ ] find-todo DOING bullet: replace "If you encounter one, treat it as `TODO`." with "The search still includes it so a stray one surfaces; report it as a `TODO`."
- [ ] find-todo search block: comment becomes "# Open TODOs (open = TODO, LATER, or a stray DOING - not DONE)"; pattern becomes `'^\s*-\s+(TODO|LATER|DOING)\b'`.
- [ ] retrofit Step 5: `grep -l` becomes `grep -rl`.
- [ ] memory-gc injected-size block: replace the paragraph and command with:

  "Report the injected slice size at the start of every pass, so growth is visible before it becomes truncation rather than after. The injector ships beside this skill set — `hooks/load-ai-memory.sh`, two levels up from this skill's own directory in both the shared checkout and the installed plugin:

  ```bash
  sh "<this skill's base directory>/../../hooks/load-ai-memory.sh" claude | wc -c
  ```"
- [ ] Verify: `grep -rn "bashrc" shared/skills/` empty; `grep -rn "DOING" shared/skills/find-todo/SKILL.md` shows the new pattern; `grep -c "ai-stack" shared/skills/memory-gc/SKILL.md` prints 0; `node tests/journal-update-slim.test.mjs` passes.
- [ ] Commit: `git commit -am "fix(weft): shell-neutral graph-path setup, DOING in search, grep -rl, portable injector path"`

### Task 7: blog-post and forgejo — trigger fixes and boundary

**Files:** shared/skills/blog-post/SKILL.md, shared/skills/forgejo/SKILL.md

- [ ] blog-post description tail: replace "even if the user hasn't explicitly framed it as a post. Do not trigger for weft journal entries (that's `journal-update`), for one-line fixes, or for work the user hasn't approved as publishable." with "even if the user hasn't explicitly framed it as a post — a proactive trigger means offering a draft, drafting waits for the user's yes, and publishing is always the user's call. Do not trigger for weft journal entries (that's `journal-update`) or for one-line fixes."
- [ ] forgejo description: drop the phrase ", "check the review on my PR"" from the trigger phrasings; "checkout, review/approve/reject, merge" becomes "checkout, record an approve/reject the user already decided, merge"; extend the do-not-trigger sentence with "Not for forming a review verdict (flow-reviewing-prs) or triaging feedback on the user's own PR (flow-receiving-pr-reviews)," before "Not for repo/org admin…" (merge into one sentence cleanly).
- [ ] forgejo guard section, append paragraph:
  "This skill is the mechanics layer. Forming a review verdict on a pull request is `flow-reviewing-prs`; triaging review feedback on the user's own pull request is `flow-receiving-pr-reviews`. `tea pr approve` / `reject` run here only when the user has already decided the verdict."
- [ ] forgejo everyday-loop table: "| Review / approve / reject |" becomes "| Record a decided verdict |" (commands cell unchanged).
- [ ] Verify: `grep -c "check the review on my PR" shared/skills/forgejo/SKILL.md` prints 0; `grep -c "hasn't approved as publishable" shared/skills/blog-post/SKILL.md` prints 0.
- [ ] Commit: `git commit -am "fix(skills): blog-post proactive-offer trigger, forgejo mechanics boundary"`

### Task 8: Acceptance

**Files:** none (verification only)

- [ ] `grep -rn "Never drop planning" shared/` — empty.
- [ ] `grep -rn "docs/superpowers" shared/` — empty.
- [ ] `grep -rn "bashrc" shared/skills/` — empty.
- [ ] `grep -rn "check the review on my PR" shared/skills/forgejo/` — empty.
- [ ] `wc -l shared/skills/flow-*/SKILL.md` — every file ≤ 120.
- [ ] Full suite: `sh tests/run.sh` — everything that passed before passes.
- [ ] No commit; this task gates the whole-branch review.
