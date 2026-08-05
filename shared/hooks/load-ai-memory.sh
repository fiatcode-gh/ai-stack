#!/usr/bin/env sh
# Emits the weft AI Memory hub for session-start context injection, sliced to
# the current project. Always emits the page intro + the Global section
# (heading name, cut at the first em-dash descriptor, must normalise to
# exactly "global" — never a prefix match);
# additionally emits the one "## [[Project]]" section whose name matches the
# current project. Every other section — other projects, "## Other" — is left
# for the recall-memory skill to pull on demand, keeping the always-injected
# baseline scoped to what the current session is actually about.
#
# Project key: $WEFT_PROJECT wins (per-repo escape hatch), else the git repo
# directory name — a linked worktree resolves back to its main repository, so it
# keeps the parent project's memory; a submodule keeps its own name, because it
# is a different project; any other shape falls back to the working-tree root —
# else empty (⇒ Global-only) outside a repo entirely. Matching is normalised
# (lowercase, alphanumerics only) on both sides, so "fruit-tracker" ⇔
# "## [[Fruit Tracker]]".
#
# Pure file read + git rev-parse — no graph engine, no network. Degrades
# silently (exit 0, no output) if the hub is absent or empty, or when no
# section matches at all — never a header-only block (a missing
# $WEFT_GRAPH falls into the same no-op path, because the resolved $HUB won't
# point at a real file). Hub path is $WEFT_GRAPH/pages/AI Memory.md — see the
# weft SKILL.md files for the env-var contract.
HUB="${WEFT_GRAPH}/pages/AI Memory.md"
[ -s "$HUB" ] || exit 0

key="${WEFT_PROJECT:-}"
if [ -z "$key" ]; then
	# Mirror pi/extensions/ai-memory.ts's mechanism, not just its results: a linked
	# worktree's gitdir contains a `commondir` file pointing at the main repo's
	# .git; a submodule's does not. Testing for that file is what keeps the two
	# implementations in step.
	#
	# Do NOT use --git-common-dir here. It names the *gitdir*, and gitdir names
	# do not track working-tree paths: .git/modules/<name> is keyed by submodule
	# NAME, so `git mv`-ing a submodule, adding one with --name, or using
	# --separate-git-dir all make it disagree with the TypeScript.
	#
	# The -f test is also what makes the fallback reachable on old git:
	# `git rev-parse` ECHOES an unrecognized option and exits 0, so a pre-2.13
	# git returns garbage here, fails the file test, and falls through.
	gitdir=$(git rev-parse --absolute-git-dir 2>/dev/null)
	if [ -n "$gitdir" ] && [ -f "$gitdir/commondir" ]; then
		common=$(CDPATH= cd -- "$gitdir" 2>/dev/null && CDPATH= cd -- "$(cat commondir)" 2>/dev/null && pwd)
		# ".../<repo>/.git" -> "<repo>"; a bare "<repo>.git" -> "<repo>".
		if [ "$(basename "$common")" = ".git" ]; then
			key=$(basename "$(dirname "$common")")
		else
			key=$(basename "$common" .git)
		fi
	else
		top=$(git rev-parse --show-toplevel 2>/dev/null) && key=$(basename "$top")
	fi
fi

# Slice first, print after: the header must only appear above a non-empty
# body. A header-only block would defeat claude-session-start.sh's
# empty-content guard and inject a pointless one-line context block. Command
# substitution strips trailing newlines, so a body of only blank lines also
# collapses to empty — matching the TypeScript peer, whose memoryBlock trims
# the slice and returns null. (printf re-adds the final newline.)
body=$(awk -v key="$key" '
	function norm(s) { gsub(/[^a-zA-Z0-9]/, "", s); return tolower(s) }
	function isglobal(s, i) { i = index(s, "—"); if (i) s = substr(s, 1, i - 1); return norm(s) == "global" }
	BEGIN { emit = 1; nkey = norm(key) }
	/^(- )?## / {
		name = $0; sub(/^(- )?## /, "", name); gsub(/\[\[|\]\]/, "", name)
		emit = isglobal(name) || (nkey != "" && norm(name) == nkey)
	}
	{ if (emit) print }
' "$HUB")
[ -n "$body" ] || exit 0

printf '%s\n\n%s\n' '# Stored AI memory (from the weft AI memory hub — recall-memory skill for depth)' "$body"
