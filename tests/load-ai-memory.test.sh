#!/usr/bin/env sh
# Tests for hooks/load-ai-memory.sh scope-aware slicing.
#
# The hook always emits the intro + "## Global" section, plus the one
# "## [[Project]]" section matching the current project (from $WEFT_PROJECT,
# else the git repo basename). Everything else — other projects, "## Other" —
# loads on demand via recall-memory, not here.
#
# Dependency-free: POSIX sh + git. Run: sh tests/load-ai-memory.test.sh
# tier: cross
set -eu

HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
HOOK="$HERE/../shared/hooks/load-ai-memory.sh"
FIXTURE="$HERE/fixtures/graph"

fails=0
pass() { printf 'ok   - %s\n' "$1"; }
fail() {
	printf 'FAIL - %s\n%s\n' "$1" "$2"
	fails=$((fails + 1))
}

# assert output CONTAINS / OMITS a marker
has() { case "$2" in *"$1"*) return 0 ;; *) return 1 ;; esac }
expect_has() { if has "$2" "$3"; then pass "$1"; else fail "$1" "  expected to contain: $2"; fi; }
expect_omit() { if has "$2" "$3"; then fail "$1" "  expected to omit: $2"; else pass "$1"; fi; }

# --- override path (WEFT_PROJECT) -------------------------------------------

out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="weft" sh "$HOOK")
expect_has "weft override: global present" GLOBAL_MARK "$out"
expect_has "weft override: weft section present" WEFT_MARK "$out"
expect_omit "weft override: fruit tracker absent" FRUIT_MARK "$out"
expect_omit "weft override: Other never injected" OTHER_MARK "$out"
expect_omit "weft override: Global Fruit not leaked" GBLFRT_MARK "$out"
expect_omit "weft override: Globalization not leaked" GLOBALIZATION_MARK "$out"

# override normalisation: "Fruit Tracker" (space) matches "## [[Fruit Tracker]]"
out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="Fruit Tracker" sh "$HOOK")
expect_has "spaced override: fruit tracker present" FRUIT_MARK "$out"
expect_omit "spaced override: weft absent" WEFT_MARK "$out"

# override normalisation: "fruit-tracker" (kebab) matches "## [[Fruit Tracker]]"
out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="fruit-tracker" sh "$HOOK")
expect_has "kebab override: fruit tracker present" FRUIT_MARK "$out"

# exact-Global rule: a Global-prefixed PROJECT section stays reachable by its
# own key — it just stops leaking into every other project's session
out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="global-fruit" sh "$HOOK")
expect_has "global-fruit override: own section present" GBLFRT_MARK "$out"
expect_omit "global-fruit override: weft absent" WEFT_MARK "$out"

# exact-Global rule: a bare "## Global" heading (no em-dash descriptor) must
# still inject — pins the fix against a naive literal-equality change
out=$(WEFT_GRAPH="$HERE/fixtures/graph-bare-global" WEFT_PROJECT="nonesuch" sh "$HOOK")
expect_has "bare Global heading: still injected" BAREGLOBAL_MARK "$out"
expect_omit "bare Global heading: weft absent" WEFT_MARK "$out"

# unknown project → Global only
out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="nonesuch" sh "$HOOK")
expect_has "unknown project: global present" GLOBAL_MARK "$out"
expect_omit "unknown project: weft absent" WEFT_MARK "$out"
expect_omit "unknown project: ft absent" FRUIT_MARK "$out"

# --- git-basename path (no WEFT_PROJECT) ------------------------------------

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# Hermetic git. An ambient global/system config — core.worktree, an init
# template, a submodule setting — could skew these fixtures on another machine,
# and the key under test is derived from git's own layout. Matches the env the
# TypeScript fixtures in tests/ai-memory.test.mjs pass per invocation.
GIT_CONFIG_GLOBAL=/dev/null
GIT_CONFIG_SYSTEM=/dev/null
export GIT_CONFIG_GLOBAL GIT_CONFIG_SYSTEM

mkdir -p "$tmp/weft"
git -C "$tmp/weft" init -q

out=$(cd "$tmp/weft" && WEFT_GRAPH="$FIXTURE" env -u WEFT_PROJECT sh "$HOOK")
expect_has "git basename: weft section present" WEFT_MARK "$out"
expect_omit "git basename: ft absent" FRUIT_MARK "$out"

# not a git repo → Global only
out=$(cd "$tmp" && WEFT_GRAPH="$FIXTURE" env -u WEFT_PROJECT sh "$HOOK")
expect_has "no repo: global present" GLOBAL_MARK "$out"
expect_omit "no repo: weft absent" WEFT_MARK "$out"

# worktree: a linked worktree must resolve to its MAIN repo, so a worktree
# whose directory is NOT named after the project still gets that project's
# section. This is the regression that made the suite unusable in a worktree.
git -C "$tmp/weft" -c user.email=t@t -c user.name=t commit -q --allow-empty -m init
git -C "$tmp/weft" worktree add --detach -q "$tmp/weft-feature-x" HEAD

out=$(cd "$tmp/weft-feature-x" && WEFT_GRAPH="$FIXTURE" env -u WEFT_PROJECT sh "$HOOK")
expect_has "worktree: parent project section present" WEFT_MARK "$out"
expect_omit "worktree: ft absent" FRUIT_MARK "$out"

# submodule: a submodule is a different project and keeps its OWN name. Pins
# the rule against a naive --git-common-dir fix, which yields the parent of the
# modules path ("vendor") instead of the submodule name ("weft").
mkdir -p "$tmp/superproj"
git -C "$tmp/superproj" init -q
git -C "$tmp/superproj" -c user.email=t@t -c user.name=t commit -q --allow-empty -m init
git -C "$tmp/superproj" -c protocol.file.allow=always -c user.email=t@t -c user.name=t \
	submodule add -q "$tmp/weft" vendor/weft

out=$(cd "$tmp/superproj/vendor/weft" && WEFT_GRAPH="$FIXTURE" env -u WEFT_PROJECT sh "$HOOK")
expect_has "submodule: own project section present" WEFT_MARK "$out"

# The three shapes where a --git-common-dir rule diverges from the TS peer
# implementation in pi/extensions/ai-memory.ts.
# A gitdir name does NOT track the working-tree path, so any rule reading the
# gitdir basename answers with the wrong name here while the TypeScript answers
# with the directory. Each fixture puts the working tree at a dir named "weft"
# and the gitdir under some other name, so the correct answer selects the
# "## [[weft]]" section and a wrong one selects nothing at all.

# (1) submodule added with --name != path: gitdir is .git/modules/oddname,
# working tree is vendor/weft. The old rule answered "oddname".
mkdir -p "$tmp/super-named"
git -C "$tmp/super-named" init -q
git -C "$tmp/super-named" -c user.email=t@t -c user.name=t commit -q --allow-empty -m init
git -C "$tmp/super-named" -c protocol.file.allow=always -c user.email=t@t -c user.name=t \
	submodule add -q --name oddname "$tmp/weft" vendor/weft

out=$(cd "$tmp/super-named/vendor/weft" && WEFT_GRAPH="$FIXTURE" env -u WEFT_PROJECT sh "$HOOK")
expect_has "submodule --name != path: working-tree name wins" WEFT_MARK "$out"
expect_omit "submodule --name != path: ft absent" FRUIT_MARK "$out"

# (2) submodule relocated with `git mv` — ordinary maintenance. The gitdir stays
# .git/modules/vendor/oldname forever; only the working tree moves. The old rule
# answered "oldname", permanently splitting this repo from the other harnesses.
mkdir -p "$tmp/super-moved"
git -C "$tmp/super-moved" init -q
git -C "$tmp/super-moved" -c user.email=t@t -c user.name=t commit -q --allow-empty -m init
git -C "$tmp/super-moved" -c protocol.file.allow=always -c user.email=t@t -c user.name=t \
	submodule add -q "$tmp/weft" vendor/oldname
git -C "$tmp/super-moved" -c user.email=t@t -c user.name=t commit -q -m add-submodule
git -C "$tmp/super-moved" -c protocol.file.allow=always -c user.email=t@t -c user.name=t \
	mv vendor/oldname vendor/weft

out=$(cd "$tmp/super-moved/vendor/weft" && WEFT_GRAPH="$FIXTURE" env -u WEFT_PROJECT sh "$HOOK")
expect_has "submodule after git mv: new path wins" WEFT_MARK "$out"
expect_omit "submodule after git mv: ft absent" FRUIT_MARK "$out"

# (3) git init --separate-git-dir: the gitdir is not under the working tree at
# all and carries no commondir, so this is not a worktree. The old rule answered
# the gitdir's name ("sep-gitdir-elsewhere") in every repo laid out this way.
mkdir -p "$tmp/sep/weft"
git init -q --separate-git-dir "$tmp/sep-gitdir-elsewhere" "$tmp/sep/weft"

out=$(cd "$tmp/sep/weft" && WEFT_GRAPH="$FIXTURE" env -u WEFT_PROJECT sh "$HOOK")
expect_has "separate-git-dir: working-tree name wins" WEFT_MARK "$out"
expect_omit "separate-git-dir: ft absent" FRUIT_MARK "$out"

# Worktree of a BARE repo — the only shape that reaches the `basename … .git`
# strip, since commondir resolves to "<repo>.git" rather than "<repo>/.git".
# Both implementations carry that branch and neither suite covered it.
git clone -q --bare "$tmp/weft" "$tmp/weft.git"
git -C "$tmp/weft.git" worktree add --detach -q "$tmp/bare-checkout" HEAD

out=$(cd "$tmp/bare-checkout" && WEFT_GRAPH="$FIXTURE" env -u WEFT_PROJECT sh "$HOOK")
expect_has "bare-repo worktree: strips .git from the main repo name" WEFT_MARK "$out"
expect_omit "bare-repo worktree: ft absent" FRUIT_MARK "$out"

# A repo git itself cannot resolve must degrade SILENTLY. This hook writes
# session context, so anything on stderr surfaces at every session start.
#
# Making commondir unreadable breaks git before it breaks us: `git rev-parse
# --absolute-git-dir` cannot resolve the worktree, so $gitdir comes back empty,
# the -f test short-circuits, and the --show-toplevel fallback answers instead.
# That is why the inline `$(cat commondir)` cannot leak in practice even though
# the construct leaks in isolation — reaching it requires a readable commondir.
# What this pins is the silence of the fallback: the guard fails if any
# `git rev-parse` in the key derivation loses its 2>/dev/null.
#
# Skipped as root, which bypasses the permission bits the fixture relies on.
if [ "$(id -u)" != 0 ]; then
	git -C "$tmp/weft" worktree add --detach -q "$tmp/weft-unreadable" HEAD
	unreadable_gitdir=$(cd "$tmp/weft-unreadable" && git rev-parse --absolute-git-dir)
	chmod 000 "$unreadable_gitdir/commondir"

	err=$(cd "$tmp/weft-unreadable" && WEFT_GRAPH="$FIXTURE" env -u WEFT_PROJECT sh "$HOOK" 2>&1 >/dev/null)
	out=$(cd "$tmp/weft-unreadable" && WEFT_GRAPH="$FIXTURE" env -u WEFT_PROJECT sh "$HOOK" 2>/dev/null)
	chmod 644 "$unreadable_gitdir/commondir"

	if [ -z "$err" ]; then
		pass "unresolvable repo: nothing on stderr"
	else
		fail "unresolvable repo: nothing on stderr" "  stderr was: $err"
	fi
	expect_has "unresolvable repo: still emits Global" GLOBAL_MARK "$out"
	expect_omit "unresolvable repo: no project section" WEFT_MARK "$out"
fi

# --- backward compat: legacy bulleted "- ## " headings ----------------------

out=$(WEFT_GRAPH="$HERE/fixtures/graph-bulleted" WEFT_PROJECT="weft" sh "$HOOK")
expect_has "bulleted headings: global present" GLOBAL_MARK "$out"
expect_has "bulleted headings: weft section present" WEFT_MARK "$out"
expect_omit "bulleted headings: fruit tracker absent" FRUIT_MARK "$out"

# --- degrade paths ----------------------------------------------------------

out=$(WEFT_GRAPH="$tmp/empty-graph" WEFT_PROJECT="weft" sh "$HOOK")
expect_omit "missing hub: no output" GLOBAL_MARK "$out"

# non-empty hub, but NO section matches (no Global, unknown project): the hook
# must emit NOTHING — not a header-only block that defeats the adapter's
# empty-content guard
out=$(WEFT_GRAPH="$HERE/fixtures/graph-unmatched" WEFT_PROJECT="nonesuch" sh "$HOOK")
if [ -z "$out" ]; then
	pass "unmatched-only hub: hook emits nothing"
else
	fail "unmatched-only hub: hook emits nothing" "  output was: $out"
fi

# and the Claude Code adapter therefore emits no JSON at all — meaningful only
# when jq is on PATH: claude-session-start.sh exits 0 silently without it, which
# would make this check vacuously green regardless of whether the fix is
# correct. Skip loudly rather than counting a silent pass, so a green suite is
# never mistaken for coverage it does not have.
if command -v jq >/dev/null 2>&1; then
	out=$(WEFT_GRAPH="$HERE/fixtures/graph-unmatched" WEFT_PROJECT="nonesuch" sh "$HERE/../claude/hooks/claude-session-start.sh")
	if [ -z "$out" ]; then
		pass "unmatched-only hub: claude-session-start emits no JSON"
	else
		fail "unmatched-only hub: claude-session-start emits no JSON" "  output was: $out"
	fi
else
	printf 'SKIP - unmatched-only hub: claude-session-start emits no JSON (no jq on PATH)\n'
fi

# non-empty hub whose only emitted content is whitespace, spanning TWO blank
# lines (blank intro above a heading that never matches): the raw awk slice
# is a non-empty string joined by an interior newline that command
# substitution does not strip, so a guard that only excludes space/tab (and
# not the newline joining the lines) would still let it through. The
# TypeScript peer's memoryBlock .trim()s the same shape to null (pinned in
# tests/ai-memory.test.mjs) — the hook must match.
out=$(WEFT_GRAPH="$HERE/fixtures/graph-whitespace-only" WEFT_PROJECT="nonesuch" sh "$HOOK")
if [ -z "$out" ]; then
	pass "whitespace-only hub: hook emits nothing"
else
	fail "whitespace-only hub: hook emits nothing" "  output was: $out"
fi

# --- harness axis -----------------------------------------------------------

out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="weft" sh "$HOOK" claude)
expect_has "harness claude: own harness section present" CLAUDEHARNESS_MARK "$out"
expect_omit "harness claude: other harness section absent" PIHARNESS_MARK "$out"
expect_has "harness claude: global still present" GLOBAL_MARK "$out"
expect_has "harness claude: project still present" WEFT_MARK "$out"

out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="weft" sh "$HOOK" pi)
expect_has "harness pi: own harness section present" PIHARNESS_MARK "$out"
expect_omit "harness pi: other harness section absent" CLAUDEHARNESS_MARK "$out"

# no argument at all -> no harness section, everything else unchanged
out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="weft" sh "$HOOK")
expect_omit "no harness arg: no harness section" CLAUDEHARNESS_MARK "$out"
expect_omit "no harness arg: no other harness section" PIHARNESS_MARK "$out"
expect_has "no harness arg: global unaffected" GLOBAL_MARK "$out"

# empty and whitespace-only arguments both normalise to "" and match nothing —
# never a section literally named "## Harness:"
out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="weft" sh "$HOOK" "")
expect_omit "empty harness arg: behaves as absent" CLAUDEHARNESS_MARK "$out"

out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="weft" sh "$HOOK" "   ")
expect_omit "whitespace-only harness arg: behaves as absent" CLAUDEHARNESS_MARK "$out"

# the two axes cannot collide
out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="claude" sh "$HOOK")
expect_has "project key claude: pulls the project section" CLAUDEPROJ_MARK "$out"
expect_omit "project key claude: does not pull the harness section" CLAUDEHARNESS_MARK "$out"

out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="nonesuch" sh "$HOOK" claude)
expect_has "harness key claude: pulls the harness section" CLAUDEHARNESS_MARK "$out"
expect_omit "harness key claude: does not pull the project section" CLAUDEPROJ_MARK "$out"

# normalisation applies to the harness key too
out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="nonesuch" sh "$HOOK" CLAUDE)
expect_has "harness key normalises: CLAUDE" CLAUDEHARNESS_MARK "$out"

printf '\n'
if [ "$fails" -eq 0 ]; then
	printf 'PASS — all checks green\n'
else
	printf 'FAILED — %d check(s) red\n' "$fails"
	exit 1
fi
