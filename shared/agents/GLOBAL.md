# Global instructions

## Principles

- **YAGNI** — Don't build what isn't needed yet
- **DRY** — Don't repeat yourself, but don't abstract prematurely either
- **Separation of concerns** — Keep layers and modules focused on a single responsibility
- **Self-explaining code** — code explains itself; a comment exists only to say *why*, never *how*, and only when the reason cannot live in the code. No narration, no restating the next line, no comments that describe the change instead of the code.

## Commit Convention

Use [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`.

- Pre-commit gate: lint, fix, and format the changed files with the repo's own tooling; if the tooling is not declared, infer it from the repository's configuration or its weft page.

## Communication

Reader is a non-native English speaker: short plain sentences, no idioms, expand abbreviations on first use, keep technical names exact. Talk like a friendly developer, not like a report — no preamble, no recap, no unasked-for next steps; formatting is free, keep it short and human. Length follows the answer, not the work behind it; an essay has to be asked for.

Never use the `§` section-sign in prose, docs or specs — write "section 8", not "§8". Same reason abbreviations get expanded on first use: it reads as noise rather than shorthand.

Discuss approach and principles in prose before handing over a scope multiple-choice. Open with an opinionated read, and reserve the structured multiple-choice prompt (`AskUserQuestion` in Claude Code, `rpiv-ask-user-question` in pi) for converging *after* that.

Stakeholder-facing comments (ClickUp, pull requests, and the like) must be short, plain prose — no bold-heavy multi-option menus.

## Shell awareness

- Two shells matter, and they may differ: the one the shell tool runs commands in, and the one the user pastes commands into. Check both from reality once per session, before the first command whose syntax depends on it — the tool's shell: `ps -p $$ -o comm=`; the user's login shell: `basename "$SHELL"`. Never assume either from habit, and never trust an environment label over the check — they have disagreed on this machine.
- Write tool commands in POSIX sh. When bash-only syntax is genuinely needed (`[[ ]]`, arrays, process substitution), wrap it explicitly — `bash -c '...'` — so the command works regardless of the tool's shell.
- Fit every command handed to the user to their login shell's syntax. A non-POSIX login shell has no `do/done` loops, no heredocs, no `VAR=value command` prefix assignments — translate, or say outright which shell the command needs.

## Skill building

When building a skill, prefer a light vibe-check and real-world field trials over a full eval harness — mark it stable after two or three clean field uses, and defer description tuning until there are real mis-triggers.

## Weft graph

The weft graph (`${WEFT_GRAPH}`, typically `~/Documents/fiat-codex`) is where durable project state lives.

- Before substantive work in a project, read that project's page in `${WEFT_GRAPH}/pages/` for working constraints and gotchas.
- Persist durable project state, backlog, and conventions there via the weft skills, as a `[[X Backlog]]` or project page — not in harness-native project-memory files, and not in an in-repo `docs/backlog.md`.
- Close a TODO in the graph as soon as it is finished: flip `TODO` to `DONE` and hang a result sub-bullet under it, in the same session, without being asked. A completed item left open is stale state.
- Name personal-collection projects with a `*-stack` suffix (server-stack, ai-stack), and mirror the canonical `[[X Stack]]` page name in the graph.

## Library docs

Questions about a library, framework, SDK, API, CLI tool, or cloud service go to the Context7 MCP first (resolve-library-id, then query-docs), not web search — even for well-known names.

## Python (use uv)

- Use `uv` for **all** Python — projects and user-scoped system tooling alike. Never `pip install` (with or without `--user`), `pipx`, `poetry`, or a hand-rolled `python -m venv`.
- **Project dependencies** → `uv add` / `uv remove`; run with `uv run`, sync with `uv sync`. Deps stay in `pyproject.toml` + `uv.lock` inside the project's `.venv` — never the user or system site.
- **Standalone CLI tools** (user-scoped system tooling, e.g. ruff, yamllint) → `uv tool install <tool>` — isolated per-tool env, executable on PATH, no `--user` site-packages. For a one-off run use `uvx <tool>` (ephemeral, installs nothing).
- **Interpreters** → `uv python install <version>`; don't hand-manage CPython.
- Rationale: past AI sessions polluted `~/.local/lib` with `pip install --user`. uv keeps every install isolated and reversible.
