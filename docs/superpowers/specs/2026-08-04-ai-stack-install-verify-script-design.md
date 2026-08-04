# Spec — ai-stack install + verify script

Date: 2026-08-04
Status: approved (design reviewed and accepted before this spec was written)
Scope: `scripts/ai-stack` — one CLI that installs and verifies the ai-stack
deployment into the pi and reasonix harness config dirs, replacing the manual
symlink/copy steps documented in `README.md` and `pi/README.md`.

## 1. Problem

Using ai-stack from the pi and reasonix harnesses requires six manual steps
spread across two mechanisms (symlinks for pi, managed copies for reasonix)
plus a hand-edited `config.toml` entry. They are documented in prose but every
install is hand-done, and drift is already real:

- `~/.reasonix/AGENTS.md` is a live, load-bearing copy of
  `shared/agents/GLOBAL.md` (Reasonix reads it natively every session) but the
  repo never documents it, so nothing keeps it in sync.
- The live `~/.pi/agent/settings.json` carries personal keys and a package
  (`pi-mcp-adapter`) that the example file does not — a blind copy would nuke
  them.

Goal: one idempotent `install` command that applies everything, and one
`verify` command that proves the deployment matches the repo.

## 2. Scope

- `scripts/ai-stack` — POSIX-`sh` CLI with `install` and `verify` subcommands.
- Tests: `tests/install.test.sh`, wired into `tests/run.sh`.
- Docs: README.md and pi/README.md install sections rewritten to point at the
  script; the reasonix section documents the AGENTS.md managed copy.

## 3. Non-goals (cut for now)

- No `uninstall`.
- No `reasonix doctor capabilities` integration.
- No per-file flags beyond `--pi` / `--reasonix` / `--dry-run`.
- No Windows support.
- No `status` subcommand — `verify` already is the status report.

## 4. Script shape

One executable file `scripts/ai-stack`, `set -eu`, no runtime deps except
`node` (used only for the pi settings merge). Repo root is derived from the
script's own location: `HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)`,
root = parent of `HERE`. All source paths are computed from root; deployed
files are written with derived absolute paths (never a hardcoded
`~/Development/...`).

Subcommands:

- `install [--pi|--reasonix] [--dry-run]` — applies everything for the selected
  harnesses (default both), idempotent and re-runnable. `--dry-run` prints what
  it would do without writing.
- `verify [--pi|--reasonix]` — checks all invariants for the selected harnesses
  (default both), aggregates every check into one pass, exits 0 when all pass,
  1 when any fail. Prints one line per check, naming the exact paths.

## 5. Pi install

1. `mkdir -p ~/.pi/agent`.
2. `ln -sfn <root>/shared/agents/GLOBAL.md → ~/.pi/agent/AGENTS.md`.
3. `ln -sfn <root>/pi/agents → ~/.pi/agent/agents`. The `-n` is mandatory: on
   re-runs, `ln -sf` without it would dereference the existing directory link
   and nest a new link inside the target instead of replacing it.
4. Non-destructive union merge of `pi/settings.example.json` into the live
   `~/.pi/agent/settings.json` (create the live file from the example if
   missing). Semantics:
   - Top-level keys from the example are added only when absent; existing
     personal values are never overwritten.
   - For `extensions`, `skills`, `packages` arrays: append example entries that
     are missing, keep live-only entries (`pi-mcp-adapter`), preserve live
     order.
   - Path-bearing array entries are normalized to the derived root (matched by
     basename), so a live entry pointing at the same file via `~/…` or a stale
     absolute path is rewritten rather than duplicated.
   - Implemented as a small inline `node` script (present on this machine; the
     repo's test suite is already `.mjs`).
5. `pi/web-search.example.json → ~/.pi/web-search.json`: copy only if missing.
   If present and differing, install does not overwrite and prints why (pi's
   `/curator` and Ctrl+Shift+S legitimately rewrite `workflow` in this file —
   clobbering would undo the user's pin).

## 6. Reasonix install

Three managed copies, each **cmp-then-copy** (copy only when bytes differ; all
must be copies, never symlinks, because Reasonix rejects instruction docs whose
symlink resolves outside `~/.reasonix` — the documented symlink-escape guard):

1. `reasonix/REASONIX.md → ~/.reasonix/REASONIX.md`
2. `reasonix/settings.example.json → ~/.reasonix/settings.json`
3. `shared/agents/GLOBAL.md → ~/.reasonix/AGENTS.md` — the third copy, newly
   documented; source lives in `shared/` not `reasonix/`, so the mapping is
   explicit in the script.

`~/.reasonix/config.toml` is never touched by install (verify-only, see §8).

## 7. Verify checks

Pi:

- `~/.pi/agent/AGENTS.md` is a symlink whose resolved target is
  `<root>/shared/agents/GLOBAL.md` and exists.
- `~/.pi/agent/agents` is a symlink whose resolved target is
  `<root>/pi/agents` and is a directory.
- `~/.pi/agent/settings.json` exists and contains every top-level key from the
  example and every example array entry. Path comparison normalizes both sides
  to the derived repo root before comparing, so pre-existing `~/…`-style
  entries and stale absolute paths (a moved checkout) do not false-fail.
  Implemented via a HOME-independent rewrite
  (`p.replace(/^~\/[^]*?\/ai-stack(?=\/|$)/, root)`) — chosen over plain `~`
  expansion so verify also works under the scratch `$HOME` the tests use.
- `~/.pi/web-search.json` exists. A content diff against the example is a
  warning, not a failure (machine-mutable file).

Reasonix:

- `~/.reasonix/REASONIX.md` byte-identical to `reasonix/REASONIX.md`.
- `~/.reasonix/settings.json` byte-identical to `reasonix/settings.example.json`.
- `~/.reasonix/AGENTS.md` byte-identical to `shared/agents/GLOBAL.md`.
- `~/.reasonix/config.toml` has `[skills].paths` containing the repo
  `shared/skills` path; if missing, fail and print the exact
  `paths = ["<root>/shared/skills"]` line to add under `[skills]`.

Both:

- Trailing note printed: reasonix hooks load at boot, so copied
  `settings.json` takes effect on the next Reasonix launch, not mid-session.

## 8. Error handling

- Install: fail-fast on the first error. Every step is idempotent, so a partial
  run is safely re-runnable. `--dry-run` performs no writes.
- Verify: aggregates all checks into a single pass; prints each check line
  (pass/fail/warn) and exits 1 if any check failed.
- Every message names the exact paths involved.

## 9. Testing

`tests/install.test.sh` (POSIX sh), wired into `tests/run.sh` before the node
suites. Runs the real `scripts/ai-stack` against a scratch `$HOME` (tmpdir with
fake `~/.pi` and `~/.reasonix`); because the script derives everything from
`$HOME` and its own location, the real config is never touched. Coverage:

- Fresh install → `verify` exits 0.
- Idempotence: second `install` is a no-op and verify stays green.
- Merge preserves a planted personal key and a live-only package
  (`pi-mcp-adapter`) in `~/.pi/agent/settings.json`.
- `--dry-run` writes nothing (config dirs unchanged).
- Corrupting one deployed file → `verify` exits 1 and names the check.

## 10. Docs

- README.md: install instructions per tenant rewritten to "run
  `scripts/ai-stack install`, check with `scripts/ai-stack verify`"; the raw
  `ln`/`cp` snippets stay as the reasoning reference. The reasonix section
  gains the AGENTS.md managed-copy line.
- pi/README.md: the Install section's two symlink commands + merge/copy steps
  point at the script.

## 11. Decisions record

- Single `scripts/ai-stack` CLI with subcommands (user choice).
- Non-destructive union merge for pi settings (user choice).
- config.toml verify-only with exact fix command (user choice).
- `~/.reasonix/AGENTS.md` managed as a third copy and documented (user choice).
- Specs/plans live under `docs/superpowers/{specs,plans}/` per repo convention.

## 12. Known limitation (informational, deferred)

`reasonix/settings.example.json` hardcodes the repo path
(`~/Development/Projects/fiatcode/ai-stack`) in its SessionStart hook command,
and install copies that file verbatim. On this machine the path is correct, but
a relocated checkout would install a stale hook path. Fixing it means
normalizing the hook path during the copy (breaking byte-identical verify) or
making the example path-agnostic — deferred; the pi settings merge already
normalizes, this file does not.
