#!/usr/bin/env sh
# Usage: load-ai-memory.sh [harness]
#
# Emits the weft AI Memory hub for session-start context injection, sliced on
# TWO flat, independent axes — project and harness. Always emits the page intro
# + the Global section (heading name, cut at the first em-dash descriptor, must
# normalise to exactly "global" — never a prefix match);
# additionally emits the one "## [[Project]]" section whose name matches the
# current project, and the one "## Harness: [[Name]]" section whose name matches
# the optional harness argument. Every other section — other projects, other
# harnesses, "## Other" — is left
# for the recall-memory skill to pull on demand, keeping the always-injected
# baseline scoped to what the current session is actually about.
#
# The axes never cross: there is no project-by-harness intersection scope, and
# they cannot collide either, because a harness section is matched as "harness"
# concatenated with the normalised key ("## Harness: [[Claude]]" ⇒
# "harnessclaude"), which no project key can ever equal.
#
# This script stays harness-NEUTRAL: it is told which harness is running, it
# never derives or guesses one. $1 absent or empty ⇒ no harness section, which
# is exactly the pre-harness behaviour. claude/hooks/claude-session-start.sh
# passes "claude"; pi has its own peer implementation (see below).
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
# Trim leading/trailing whitespace off $WEFT_PROJECT and $WEFT_GRAPH, ENDS
# ONLY, to match pi/extensions/ai-memory.ts:118's `env.WEFT_PROJECT?.trim()`
# and :127's `env.WEFT_GRAPH?.trim()`. Without this, `[ -z "$key" ]` below
# sees a whitespace-only WEFT_PROJECT as *set* (it is non-empty text) and
# keeps it literally instead of falling through to git derivation the way
# the TypeScript does, and a WEFT_GRAPH with padding is used verbatim in the
# path built two lines down, so it silently fails the file test below instead
# of resolving. Trimming must stop at the ends: a real project key can
# contain interior spaces ("Fruit Tracker"), and mangling that would corrupt
# the literal key rather than just its incidental padding.
#
# Reuses the same slurped-sed idiom the body trim near the bottom of this
# file uses, instead of a `case … [[:space:]]…` bracket pattern: that trim's
# own comment already documents that POSIX tr's [:space:] class is
# well-specified for this in a way a case bracket expression is not, and
# that reasoning applies here too. One trimming mechanism in this file beats
# two that could drift apart. Neither env var is expected to actually be
# multi-line, but the slurp handles that shape too, at no extra cost, so
# there is no reason to hand-roll a second, narrower idiom.
trim_ws() {
	printf '%s' "$1" | sed -e ':a' -e '$!{N' -e 'ba' -e '}' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//'
}
WEFT_PROJECT=$(trim_ws "${WEFT_PROJECT:-}")
# A directory whose real name genuinely ends (or starts) in whitespace
# becomes unreachable through this hook after this trim -- deliberate, not
# an oversight: the TypeScript peer already behaves this way
# (env.WEFT_GRAPH?.trim()), and matching it is the point of this change.
WEFT_GRAPH=$(trim_ws "${WEFT_GRAPH:-}")

# Harness key: supplied by the adapter as $1 ("claude", "pi", "codex"), never
# derived and never read from the environment. Unlike $WEFT_PROJECT there is
# nothing to derive and therefore nothing to correct, so an env override would
# only add an invisible second place for a known-correct value to go wrong.
# Absent or empty means "no harness section" — which is what keeps this script
# honest as the harness-neutral loader its header claims to be.
#
# No trim_ws here, deliberately: norm() inside the awk strips whitespace along
# with every other non-alphanumeric, so a whitespace-only key normalises to ""
# and matches nothing. Guarding the NORMALISED key is what makes that true on
# both sides of the peer contract — see the matching note in the awk below.
harness="${1:-}"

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

# Slice first, print after: the header must only appear above a body with
# real content. A header-only block would defeat claude-session-start.sh's
# empty-content guard and inject a pointless context block. Command
# substitution only strips trailing newlines, so a body made of nothing but
# blank lines survives as a string of spaces/tabs, not "" — the case guard
# below catches that explicitly. This is what makes the shell match the
# TypeScript peer's memoryBlock, which .trim()s the slice before comparing it
# to null: a bare `[ -n "$body" ]` test would not have caught that shape.
# (printf re-adds the final newline.)
body=$(awk -v key="$key" -v harness="$harness" '
	function norm(s) { gsub(/[^a-zA-Z0-9]/, "", s); return tolower(s) }
	function isglobal(s, i) { i = index(s, "—"); if (i) s = substr(s, 1, i - 1); return norm(s) == "global" }
	BEGIN { emit = 1; nkey = norm(key); nharness = norm(harness) }
	/^(- )?## / {
		name = $0; sub(/^(- )?## /, "", name); gsub(/\[\[|\]\]/, "", name)
		nname = norm(name)
		# Three flat, independent scopes. A harness section is matched as
		# "harness" concatenated with the normalised key, so a project named
		# "claude" (norm "claude") can never pull "## Harness: [[Claude]]"
		# (norm "harnessclaude"). The prefix IS the collision check.
		emit = isglobal(name) \
			|| (nkey != "" && nname == nkey) \
			|| (nharness != "" && nname == "harness" nharness)
	}
	{ if (emit) print }
' "$HUB")

# Trim the whole body's two ENDS ONLY, mirroring pi/extensions/ai-memory.ts's
# sliceHubForProject(), which joins its lines and calls .trim() on the result
# before memoryBlock() ever asks whether it is empty. We must trim before that
# same emptiness question below, for the same reason: it has to be asked about
# the same string the TypeScript side asks it about.
#
# This must NOT be a per-line strip (e.g. `sed 's/[[:space:]]*$//'` applied
# line-by-line): that would also delete the \r ending every interior line of a
# CRLF hub, corrupting content .trim() never touches. So the whole pattern
# space is slurped into one string first (the ":a; $!{N;ba}" loop -- N must be
# gated by "$!" so it is never invoked once already on the last line, or a
# single-line body would hit sed's end-of-input N behaviour and skip the
# substitutions entirely), and the two substitutions anchor "^" and "$" to the
# ends of that single string, never to an embedded newline.
body=$(printf '%s' "$body" | sed -e ':a' -e '$!{N' -e 'ba' -e '}' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')

# Empty, or made only of whitespace -- nothing to inject. The trim above
# already collapses a body of nothing-but-blank-lines to "" (there is no
# non-whitespace character anywhere for "^[[:space:]]*" and "[[:space:]]*$" to
# stop at, so the two patterns meet in the middle and consume everything), so
# in practice this now mostly re-confirms what the trim already produced
# rather than doing the original heavy lifting itself. It stays as a second,
# independent check of the same "did anything survive" question the trim is
# supposed to answer -- stripping every whitespace character (not just the
# ends) and testing what remains for emptiness -- as a guard against the trim
# step above ever regressing (a future edit to the sed, a POSIX `sed` whose
# [:space:] disagrees byte-for-byte with this shell's `tr`, etc.) and letting
# a whitespace-only body slip through as if it were real content. POSIX
# `tr`'s [:space:] class, unlike a `case` bracket expression, is
# well-specified for this.
case "$(printf '%s' "$body" | tr -d '[:space:]')" in
	"") exit 0 ;;
esac

printf '%s\n\n%s\n' '# Stored AI memory (from the weft AI memory hub — recall-memory skill for depth)' "$body"
