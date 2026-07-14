#!/usr/bin/env sh
# Emits the weft AI Memory hub for session-start context injection, sliced to
# the current project. Always emits the page intro + the "## Global" section;
# additionally emits the one "## [[Project]]" section whose name matches the
# current project. Every other section — other projects, "## Other" — is left
# for the recall-memory skill to pull on demand, keeping the always-injected
# baseline scoped to what the current session is actually about.
#
# Project key: $WEFT_PROJECT wins (per-repo escape hatch), else the git repo
# directory name, else empty (⇒ Global-only). Matching is normalised (lowercase,
# alphanumerics only) on both sides, so "fruit-tracker" ⇔ "## [[Fruit Tracker]]".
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
	top=$(git rev-parse --show-toplevel 2>/dev/null) && key=$(basename "$top")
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
