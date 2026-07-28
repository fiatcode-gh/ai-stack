# Codex CLI Adapter Design

## Goal

Add Codex CLI as a fourth supported harness with parity across the stack's
three shared layers:

1. global doctrine,
2. reusable skills, and
3. automatically injected, project-scoped AI memory.

The integration must preserve `agents/`, `skills/`, and the existing memory
loader as canonical sources. Codex-specific code should only translate between
Codex's native interfaces and those shared artifacts.

## Chosen Approach

Use Codex's native user-level discovery paths with live symlinks:

- `~/.codex/AGENTS.md` points to `agents/GLOBAL.md`.
- Each directory under `skills/` is linked into `~/.agents/skills/`.
- `~/.codex/hooks.json` registers a `SessionStart` command pointing to a thin
  Codex adapter in this repository.

This matches the existing live-development model: edits in `ai-stack` become
available to every harness without copying or reinstalling artifacts.

A Codex plugin is intentionally out of scope. It would still require separate
global-doctrine wiring and may load an installed cache rather than the live
checkout. Repository-local Codex configuration is also out of scope because
these customizations are personal and should apply in every repository.

## Architecture

### Doctrine

Codex reads global guidance from `~/.codex/AGENTS.md`. The installation
documentation will link that path directly to `agents/GLOBAL.md`, alongside the
existing Claude Code, OpenCode, and Pi links.

No Codex-specific doctrine file will be introduced.

### Skills

Codex discovers global skills under `~/.agents/skills/` and follows symlinked
skill directories. Installation documentation will create one link per
canonical directory under `skills/`.

The canonical `SKILL.md` files keep bare, harness-neutral names. No Codex
copies, prefixes, or plugin namespaces will be introduced.

As part of the adapter work, text that incorrectly claims only three harnesses
are supported or assumes Claude Code where the workflow is actually
harness-neutral will be corrected. This is a compatibility wording audit, not
a redesign of the skills.

### AI Memory

The existing `hooks/load-ai-memory.sh` remains the sole shell implementation of
scope slicing. It will continue to:

- read `${WEFT_GRAPH}/pages/AI Memory.md`,
- always include the intro and `## Global`,
- include the matching `## [[Project]]` section,
- prefer `WEFT_PROJECT` over the git repository basename, and
- silently emit nothing when the memory hub is unavailable.

A new `hooks/codex-session-start.sh` will adapt Codex's lifecycle protocol:

1. Read the `SessionStart` JSON object from standard input.
2. Use `jq` to extract and validate its `cwd`.
3. Change to that directory before invoking `load-ai-memory.sh`, preserving
   git-root-based project detection even if the hook process starts elsewhere.
4. Exit successfully with no output if the input is invalid, `jq` is missing,
   the directory is unusable, or the shared loader emits no content.
5. Otherwise emit JSON in Codex's supported shape:

   ```json
   {
     "hookSpecificOutput": {
       "hookEventName": "SessionStart",
       "additionalContext": "..."
     }
   }
   ```

The user-level `hooks.json` entry will match `startup`, `resume`, `clear`, and
`compact`. Re-running after compaction ensures the baseline memory remains
available when Codex rebuilds context.

Codex requires changed non-managed hooks to be reviewed and trusted. The
installation guide will direct the user to `/hooks` after initial setup and
after hook-definition changes.

## Failure Handling

Memory injection is optional context, never a reason to prevent a Codex
session from starting. Every adapter failure therefore degrades to exit status
zero with no standard output.

The adapter will not write to the memory graph, infer a fallback graph path, or
duplicate slicing logic. The `recall-memory` skill remains the on-demand
fallback when baseline injection is unavailable.

Malformed hook input and invalid working directories are treated as no-op
conditions. Diagnostic output will not be added to stdout because Codex treats
plain stdout from `SessionStart` as developer context.

## Installation Documentation

The README will gain Codex in the project overview and layout narrative, plus a
dedicated Codex section containing:

- doctrine and skill symlink commands,
- the required `~/.codex/hooks.json` fragment,
- the `WEFT_GRAPH` environment requirement,
- hook trust instructions using `/hooks`,
- a note that a new Codex session is required after discovery/config changes,
  and
- a simple verification procedure.

The instructions will not silently overwrite unrelated existing Codex
configuration. Users with an existing `hooks.json` must merge the shown
`SessionStart` entry.

## Testing

A new shell test will feed representative Codex `SessionStart` JSON to the
adapter and assert:

- output is valid JSON,
- `hookEventName` is `SessionStart`,
- global memory is present,
- the project selected from `cwd` is present,
- unrelated project sections are absent,
- a working directory containing spaces is handled correctly,
- `WEFT_PROJECT` still overrides repository-name detection,
- missing or malformed input produces no output with success status, and
- a missing memory hub produces no output with success status.

The test will be added to `tests/run.sh`. Existing memory, OpenCode, statusline,
and model-ladder tests must continue to pass.

## Success Criteria

From a fresh Codex CLI session after following the documentation:

- Codex loads the same global doctrine as the other harnesses.
- All canonical skills are discoverable without copied files.
- Session startup injects only global memory and the current project's memory.
- Resuming, clearing, or compacting a session restores that scoped baseline.
- Missing optional memory prerequisites do not disrupt Codex.
- The full repository test suite passes.
