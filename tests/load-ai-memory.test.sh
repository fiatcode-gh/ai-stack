#!/usr/bin/env sh
# Tests for hooks/load-ai-memory.sh scope-aware slicing.
#
# The hook always emits the intro + "## Global" section, plus the one
# "## [[Project]]" section matching the current project (from $WEFT_PROJECT,
# else the git repo basename). Everything else — other projects, "## Other" —
# loads on demand via recall-memory, not here.
#
# Dependency-free: POSIX sh + git. Run: sh tests/load-ai-memory.test.sh
set -eu

HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
HOOK="$HERE/../hooks/load-ai-memory.sh"
FIXTURE="$HERE/fixtures/graph"

fails=0
pass() { printf 'ok   - %s\n' "$1"; }
fail() { printf 'FAIL - %s\n%s\n' "$1" "$2"; fails=$((fails + 1)); }

# assert output CONTAINS / OMITS a marker
has()   { case "$2" in *"$1"*) return 0;; *) return 1;; esac; }
expect_has()  { if has "$2" "$3"; then pass "$1"; else fail "$1" "  expected to contain: $2"; fi; }
expect_omit() { if has "$2" "$3"; then fail "$1" "  expected to omit: $2"; else pass "$1"; fi; }

# --- override path (WEFT_PROJECT) -------------------------------------------

out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="weft" sh "$HOOK")
expect_has  "weft override: global present"      GLOBAL_MARK "$out"
expect_has  "weft override: weft section present" WEFT_MARK   "$out"
expect_omit "weft override: fruit tracker absent" FRUIT_MARK    "$out"
expect_omit "weft override: Other never injected" OTHER_MARK "$out"

# override normalisation: "Fruit Tracker" (space) matches "## [[Fruit Tracker]]"
out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="Fruit Tracker" sh "$HOOK")
expect_has  "spaced override: fruit tracker present" FRUIT_MARK   "$out"
expect_omit "spaced override: weft absent"           WEFT_MARK "$out"

# override normalisation: "fruit-tracker" (kebab) matches "## [[Fruit Tracker]]"
out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="fruit-tracker" sh "$HOOK")
expect_has  "kebab override: fruit tracker present" FRUIT_MARK "$out"

# unknown project → Global only
out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="nonesuch" sh "$HOOK")
expect_has  "unknown project: global present" GLOBAL_MARK "$out"
expect_omit "unknown project: weft absent"    WEFT_MARK   "$out"
expect_omit "unknown project: ft absent"      FRUIT_MARK     "$out"

# --- git-basename path (no WEFT_PROJECT) ------------------------------------

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/weft"
git -C "$tmp/weft" init -q

out=$(cd "$tmp/weft" && WEFT_GRAPH="$FIXTURE" env -u WEFT_PROJECT sh "$HOOK")
expect_has  "git basename: weft section present" WEFT_MARK "$out"
expect_omit "git basename: ft absent"            FRUIT_MARK   "$out"

# not a git repo → Global only
out=$(cd "$tmp" && WEFT_GRAPH="$FIXTURE" env -u WEFT_PROJECT sh "$HOOK")
expect_has  "no repo: global present" GLOBAL_MARK "$out"
expect_omit "no repo: weft absent"    WEFT_MARK   "$out"

# worktree: a linked worktree must resolve to its MAIN repo, so a worktree
# whose directory is NOT named after the project still gets that project's
# section. This is the regression that made the suite unusable in a worktree.
git -C "$tmp/weft" -c user.email=t@t -c user.name=t commit -q --allow-empty -m init
git -C "$tmp/weft" worktree add --detach -q "$tmp/weft-feature-x" HEAD

out=$(cd "$tmp/weft-feature-x" && WEFT_GRAPH="$FIXTURE" env -u WEFT_PROJECT sh "$HOOK")
expect_has  "worktree: parent project section present" WEFT_MARK "$out"
expect_omit "worktree: ft absent"                      FRUIT_MARK "$out"

# submodule: a submodule is a different project and keeps its OWN name. Pins
# the rule against a naive --git-common-dir fix, which yields the parent of the
# modules path ("vendor") instead of the submodule name ("weft").
mkdir -p "$tmp/superproj"
git -C "$tmp/superproj" init -q
git -C "$tmp/superproj" -c user.email=t@t -c user.name=t commit -q --allow-empty -m init
git -C "$tmp/superproj" -c protocol.file.allow=always -c user.email=t@t -c user.name=t \
	submodule add -q "$tmp/weft" vendor/weft

out=$(cd "$tmp/superproj/vendor/weft" && WEFT_GRAPH="$FIXTURE" env -u WEFT_PROJECT sh "$HOOK")
expect_has  "submodule: own project section present" WEFT_MARK "$out"

# --- backward compat: legacy bulleted "- ## " headings ----------------------

out=$(WEFT_GRAPH="$HERE/fixtures/graph-bulleted" WEFT_PROJECT="weft" sh "$HOOK")
expect_has  "bulleted headings: global present"      GLOBAL_MARK "$out"
expect_has  "bulleted headings: weft section present" WEFT_MARK  "$out"
expect_omit "bulleted headings: fruit tracker absent" FRUIT_MARK "$out"

# --- degrade paths ----------------------------------------------------------

out=$(WEFT_GRAPH="$tmp/empty-graph" WEFT_PROJECT="weft" sh "$HOOK")
expect_omit "missing hub: no output" GLOBAL_MARK "$out"

printf '\n'
if [ "$fails" -eq 0 ]; then
	printf 'PASS — all checks green\n'
else
	printf 'FAILED — %d check(s) red\n' "$fails"
	exit 1
fi
