#!/usr/bin/env sh
# Emits the weft AI Memory hub for session-start context injection, sliced to
# the current project. Always emits the page intro + the "## Global" section;
# additionally emits the one "## [[Project]]" section whose name matches the
# current project. Every other section — other projects, "## Other" — is left
# for the recall-memory skill to pull on demand, keeping the always-injected
# baseline scoped to what the current session is actually about.
#
# Project key: $WEFT_PROJECT wins (per-repo escape hatch), else the git repo
# directory name — resolving a linked worktree back to its main repository, so a
# worktree keeps the parent project's memory, while a submodule keeps its own —
# else empty (⇒ Global-only). Matching is normalised (lowercase, alphanumerics
# only) on both sides, so "fruit-tracker" ⇔ "## [[Fruit Tracker]]".
#
# Pure file read + git rev-parse — no graph engine, no network. Degrades
# silently (exit 0, no output) if the hub is absent or empty (a missing
# $WEFT_GRAPH falls into the same no-op path, because the resolved $HUB won't
# point at a real file). Hub path is $WEFT_GRAPH/pages/AI Memory.md — see the
# weft SKILL.md files for the env-var contract.
HUB="${WEFT_GRAPH}/pages/AI Memory.md"
[ -s "$HUB" ] || exit 0

key="${WEFT_PROJECT:-}"
if [ -z "$key" ]; then
	# --git-common-dir resolves a linked worktree back to its main repo, so a
	# worktree keeps the parent project's memory. --path-format=absolute is
	# required because the flag alone returns a bare ".git" in the main
	# checkout; it needs git >= 2.31, and older git falls through to the
	# worktree-blind toplevel rather than emitting an empty key.
	common=$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)
	if [ -n "$common" ]; then
		# ".../<repo>/.git" -> "<repo>". Anything else is a submodule's
		# .git/modules/<path>, whose basename is already the submodule name.
		if [ "$(basename "$common")" = ".git" ]; then
			key=$(basename "$(dirname "$common")")
		else
			key=$(basename "$common" .git)
		fi
	else
		top=$(git rev-parse --show-toplevel 2>/dev/null) && key=$(basename "$top")
	fi
fi

printf '# Stored AI memory (from the weft AI memory hub — recall-memory skill for depth)\n\n'

awk -v key="$key" '
	function norm(s) { gsub(/[^a-zA-Z0-9]/, "", s); return tolower(s) }
	BEGIN { emit = 1; nkey = norm(key) }
	/^(- )?## / {
		name = $0; sub(/^(- )?## /, "", name); gsub(/\[\[|\]\]/, "", name)
		emit = (name ~ /^Global/) || (nkey != "" && norm(name) == nkey)
	}
	{ if (emit) print }
' "$HUB"
