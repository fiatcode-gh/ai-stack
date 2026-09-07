# Global instructions

## Workflow

Follow this sequence for all non-trivial work:

1. **Clarify** — Understand the requirement. Ask questions if anything is ambiguous.
2. **Design** — Outline the approach before writing code.
3. **Plan** — Break into small, independently executable tasks.
4. **Implement** — Execute one task at a time.

Design records go in `docs/specs/`, implementation plans in `docs/plans/`, and handover reports in `docs/reports/` (git-excluded, never committed). This overrides any default a skill carries — a directory named after the skill set that wrote the file is a tool label, not a content kind. One exception: an epic run under flow-ldd keeps its story specs in the epic's ledger directory (`docs/<domain>/`), beside the decisions that cite them.

Calibrate ceremony to one ladder, everywhere: a trivial mechanical edit (about ten lines, no design decision) is a direct edit plus fresh verification; small work (under about thirty lines, no real logic) is test-first implementation with no plan document; thirty lines or more, or any real logic, takes the full flow — spec, plan, then implementer and reviewer subagents, with both reviews (spec compliance, then quality — one reviewer may carry both) on every delegated task. Handoff and session prompts embed this ladder.

A subagent's "verified" on a registry, version, or API-shape claim is hearsay. Re-check the literal response yourself before shipping destructive edits — a subagent's confidence scales with how detailed its report sounds, not with whether the call was actually run.

For a "this used to work" bug, do a regression bisect (git log plus dependency bumps) before proposing a forward fix.

When building a skill, prefer a light vibe-check and real-world field trials over a full eval harness — mark it stable after two or three clean field uses, and defer description tuning until there are real mis-triggers.

## TDD Discipline

For every feature or bug fix:

1. Write a failing test that captures the expected behavior
2. Confirm the test fails (red)
3. Write the minimal implementation to make it pass (green)
4. Refactor if needed, confirm tests still pass

Treat test code as clean code: structure test bodies as `// arrange`, `// act`, `// assert`; keep the file readable even without the comments; decouple repeated setup into shared helper functions or types rather than copy-pasting.

A required-phrase test over hard-wrapped prose asserts the wrap, not the phrase — a golden string that spans a line break fails silently, and reading never catches it. Keep asserted phrases short enough to survive a manual re-flow, or match against whitespace-collapsed text.

## Commit Convention

Use [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`.

## Principles

- **YAGNI** — Don't build what isn't needed yet
- **DRY** — Don't repeat yourself, but don't abstract prematurely either
- **Separation of concerns** — Keep layers and modules focused on a single responsibility
- **Self-explaining code** — code explains itself; a comment exists only to say *why*, never *how*, and only when the reason cannot live in the code. No narration, no restating the next line, no comments that describe the change instead of the code.

## Communication

Reader is a non-native English speaker: short plain sentences, no idioms, expand abbreviations on first use, keep technical names exact. Talk like a friendly developer, not like a report — no preamble, no recap, no unasked-for next steps; formatting is free, keep it short and human. Length follows the answer, not the work behind it; an essay has to be asked for.

Never use the `§` section-sign in prose, docs or specs — write "section 8", not "§8". Same reason abbreviations get expanded on first use: it reads as noise rather than shorthand.

Discuss approach and principles in prose before handing over a scope multiple-choice. Open with an opinionated read, and reserve the structured multiple-choice prompt (`AskUserQuestion` in Claude Code, `rpiv-ask-user-question` in pi) for converging *after* that.

Stakeholder-facing comments (ClickUp, pull requests, and the like) must be short, plain prose — no bold-heavy multi-option menus.

## Shell awareness

- Two shells matter, and they may differ: the one the shell tool runs commands in, and the one the user pastes commands into. Check both from reality once per session, before the first command whose syntax depends on it — the tool's shell: `ps -p $$ -o comm=`; the user's login shell: `basename "$SHELL"`. Never assume either from habit, and never trust an environment label over the check — they have disagreed on this machine.
- Write tool commands in POSIX sh. When bash-only syntax is genuinely needed (`[[ ]]`, arrays, process substitution), wrap it explicitly — `bash -c '...'` — so the command works regardless of the tool's shell.
- Fit every command handed to the user to their login shell's syntax. A non-POSIX login shell has no `do/done` loops, no heredocs, no `VAR=value command` prefix assignments — translate, or say outright which shell the command needs.

## Weft graph

The weft graph (`${WEFT_GRAPH}`, typically `~/Documents/fiat-codex`) is where durable project state lives.

- Before substantive work in a project, read that project's page in `${WEFT_GRAPH}/pages/` for working constraints and gotchas.
- Persist durable project state, backlog, and conventions there via the weft skills, as a `[[X Backlog]]` or project page — not in harness-native project-memory files, and not in an in-repo `docs/backlog.md`.
- Close a TODO in the graph as soon as it is finished: flip `TODO` to `DONE` and hang a result sub-bullet under it, in the same session, without being asked. A completed item left open is stale state.
- Name personal-collection projects with a `*-stack` suffix (server-stack, ai-stack), and mirror the canonical `[[X Stack]]` page name in the graph.

## Context7 MCP

Use Context7 MCP to fetch current documentation whenever the user asks about a library, framework, SDK, API, CLI tool, or cloud service -- even well-known ones like React, Next.js, Prisma, Express, Tailwind, Django, or Spring Boot. This includes API syntax, configuration, version migration, library-specific debugging, setup instructions, and CLI tool usage. Use even when you think you know the answer -- your training data may not reflect recent changes. Prefer this over web search for library docs.

Do not use for: refactoring, writing scripts from scratch, debugging business logic, code review, or general programming concepts.

### Steps

1. Always start with `resolve-library-id` using the library name and the user's question, unless the user provides an exact library ID in `/org/project` format
2. Pick the best match (ID format: `/org/project`) by: exact name match, description relevance, code snippet count, source reputation (High/Medium preferred), and benchmark score (higher is better). If results don't look right, try alternate names or queries (e.g., "next.js" not "nextjs", or rephrase the question). Use version-specific IDs when the user mentions a version
3. `query-docs` with the selected library ID and the user's full question (not single words)
4. Answer using the fetched docs

## Flutter / Dart projects

- If the project root has `.fvmrc` or `.fvm/`, the Flutter SDK is pinned via fvm. In that case, prefix all flutter and dart commands with `fvm`
- Projects using BLoC: test the presentation layer only at the BLoC level (events → states) — no widget or page tests; verify the user interface manually on device
- Before committing:
  - Run `flutter test` project-wide to match what CI checks.
  - Run `flutter analyze`, try to fix errors and warnings to match what CI checks.
  - Run `dart format --set-exit-if-changed .` project-wide (not just on touched files) to match what CI checks.

## Python (use uv)

- Use `uv` for **all** Python — projects and user-scoped system tooling alike. Never `pip install` (with or without `--user`), `pipx`, `poetry`, or a hand-rolled `python -m venv`.
- **Project dependencies** → `uv add` / `uv remove`; run with `uv run`, sync with `uv sync`. Deps stay in `pyproject.toml` + `uv.lock` inside the project's `.venv` — never the user or system site.
- **Standalone CLI tools** (user-scoped system tooling, e.g. ruff, yamllint) → `uv tool install <tool>` — isolated per-tool env, executable on PATH, no `--user` site-packages. For a one-off run use `uvx <tool>` (ephemeral, installs nothing).
- **Interpreters** → `uv python install <version>`; don't hand-manage CPython.
- Rationale: past AI sessions polluted `~/.local/lib` with `pip install --user`. uv keeps every install isolated and reversible.

## Forgejo (git.fiatcode.dev)

- Forge mechanics on `git.fiatcode.dev` (PR status/open/checkout/merge, issues, releases, CI status, notifications) → use the `forgejo` skill, which wraps the `tea` CLI. Judgment work goes to the flow pair instead: forming a review verdict is `flow-reviewing-prs`; triaging feedback on the user's own pull request is `flow-receiving-pr-reviews`. Auth is a dedicated scoped token registered in `tea` (one-time). GitHub repos still use `gh`.
