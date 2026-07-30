# Global instructions

## Workflow

Follow this sequence for all non-trivial work:

1. **Clarify** — Understand the requirement. Ask questions if anything is ambiguous.
2. **Design** — Outline the approach before writing code.
3. **Plan** — Break into small, independently executable tasks.
4. **Implement** — Execute one task at a time.

## TDD Discipline

For every feature or bug fix:

1. Write a failing test that captures the expected behavior
2. Confirm the test fails (red)
3. Write the minimal implementation to make it pass (green)
4. Refactor if needed, confirm tests still pass

## Commit Convention

Use [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`.

## Principles

- **YAGNI** — Don't build what isn't needed yet
- **DRY** — Don't repeat yourself, but don't abstract prematurely either
- **Separation of concerns** — Keep layers and modules focused on a single responsibility

## Communication

Reader is a non-native English speaker: short plain sentences, no idioms, expand abbreviations on first use, keep technical names exact.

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

- Forge/CI ops on `git.fiatcode.dev` (PRs, reviews, issues, releases, CI status) → use the `forgejo` skill, which wraps the `tea` CLI. Auth is a dedicated scoped token registered in `tea` (one-time). GitHub repos still use `gh`.
