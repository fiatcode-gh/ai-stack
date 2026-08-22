#!/usr/bin/env sh
# Guard: the session-start memory block stays small enough to arrive intact.
#
# WHY THIS EXISTS — the failure it catches is silent. Claude Code's SessionStart
# hook writes an oversized `additionalContext` to a file and injects a short
# preview in its place, so the memory baseline degrades from *pre-emptive* to
# *opt-in* with nothing reporting an error. The whole point of the injected layer
# is to carry what the agent cannot know to ask about; a truncated block means it
# silently stops doing that, in every project whose slice is too big. This was
# happening undetected for months before two harnesses disagreed and exposed it.
#
# THE THRESHOLD IS EMPIRICAL, NOT DOCUMENTED. Two observations bracket it:
# 7,947 bytes arrived whole in a real session; 10,507 bytes was truncated to a
# ~2 KB preview. 8192 (8 KiB) fits both, but is an inference. So this guard
# asserts against the largest size *observed to work* rather than the inferred
# cap — anything at or under LIMIT has empirically survived injection. Raise it
# only on new evidence of a larger block arriving intact, never to make a red
# build green.
# tier: shared
LIMIT=7947
#
# Only the shell peer is measured. pi's TypeScript peer produces a byte-identical
# slice (pinned by tests/memory-injector-parity.test.mjs), and pi showed no cap up
# to 9,293 bytes anyway — the budget is Claude Code's, so the shell loader that
# feeds its adapter is the right thing to measure.
#
# Dependency-free: POSIX sh + the loader itself. Run: sh tests/slice-size.test.sh
set -eu

HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
HOOK="$HERE/../shared/hooks/load-ai-memory.sh"

# Refuse to run at all without the loader. Without this the size checks measure
# nothing, every size comes back 0, and a "no slice exceeds the limit" assertion
# passes vacuously — the exact silent-pass this file exists to prevent. Found by
# running a copy of this script from another directory, where $HOOK no longer
# resolved and the live-hub check reported green having measured zero slices.
[ -f "$HOOK" ] || {
	printf 'FAIL - loader not found at %s\n' "$HOOK"
	printf '\nFAILED — cannot measure anything\n'
	exit 1
}

fails=0
pass() { printf 'ok   - %s\n' "$1"; }
fail() {
	printf 'FAIL - %s\n%s\n' "$1" "$2"
	fails=$((fails + 1))
}

# Size of the block the loader emits for a given graph / project / harness.
# Prints nothing and returns 1 if the loader itself fails, so a broken loader
# surfaces as a red check rather than a plausible-looking 0.
size_of() { # $1=graph $2=project $3=harness
	_out=$(WEFT_GRAPH="$1" WEFT_PROJECT="$2" sh "$HOOK" "$3") || return 1
	printf '%s' "$_out" | wc -c | tr -d ' '
}

# --- part 1: the mechanism has teeth ----------------------------------------
#
# A guard that only ever passes proves nothing. These two cases show the
# comparison can go both ways, using synthetic hubs rather than the real graph,
# so they hold in any environment.

TMP=$(mktemp -d "${TMPDIR:-/tmp}/ai-stack-slice-size.XXXXXX")
trap 'rm -rf "$TMP"' EXIT INT TERM

mkdir -p "$TMP/small/pages" "$TMP/big/pages"

printf '%s\n' \
	'Intro.' \
	'' \
	'## Global — workflow & preferences' \
	'- one short global bullet' \
	> "$TMP/small/pages/AI Memory.md"

# ~12 KiB of Global bullets: comfortably past LIMIT on its own.
{
	printf 'Intro.\n\n## Global — workflow & preferences\n'
	i=0
	while [ "$i" -lt 60 ]; do
		printf -- '- padding bullet %s %s\n' "$i" \
			'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
		i=$((i + 1))
	done
} > "$TMP/big/pages/AI Memory.md"

small=$(size_of "$TMP/small" nonesuch claude)
big=$(size_of "$TMP/big" nonesuch claude)

if [ "$small" -le "$LIMIT" ]; then
	pass "mechanism: a small hub is under the limit ($small B)"
else
	fail "mechanism: a small hub is under the limit" "  got $small B, limit $LIMIT"
fi

if [ "$big" -gt "$LIMIT" ]; then
	pass "mechanism: an oversized hub trips the limit ($big B)"
else
	fail "mechanism: an oversized hub trips the limit" \
		"  got $big B, which did not exceed limit $LIMIT — the guard cannot fail, so it guards nothing"
fi

# --- part 2: the live hub, every project ------------------------------------
#
# This is the canary, and the reason the file exists. It reads the user's real
# graph, so it is environment-conditional: skipped when $WEFT_GRAPH is unset or
# the hub is missing (CI, a fresh clone, a machine without the graph). Skipping
# is reported, never silently passed — an invisible skip would read as coverage.
#
# A FAILURE HERE IS NOT A CODE DEFECT. It means the hub outgrew its channel.
# The fix is a memory-gc pass — move situational knowledge onto project pages and
# standing rules into doctrine — not a larger LIMIT.

HUB="${WEFT_GRAPH:-}/pages/AI Memory.md"
if [ -z "${WEFT_GRAPH:-}" ] || [ ! -s "$HUB" ]; then
	printf 'SKIP - live hub not available (WEFT_GRAPH unset or hub missing)\n'
else
	# Every project section, plus a key matching nothing, so the Global-only
	# floor is measured too. Section names are normalised by the loader, so the
	# bracket-stripped heading text is a usable project key.
	keys=$(sed -n 's/^## \(.*\)$/\1/p' "$HUB" \
		| sed 's/\[\[//g; s/\]\]//g' \
		| grep -vE '^(Global|Harness|Other)' \
		| sed 's/[[:space:]]*$//')
	# Redirect from a file rather than piping into the loop: a pipeline puts the
	# loop in a subshell, where $over and $worst would be lost on exit and the
	# whole check would silently always pass.
	{
		printf '__no_such_project__\n'
		printf '%s\n' "$keys"
	} > "$TMP/keys"

	over=0
	worst=0
	worst_label=''
	measured=0
	while read -r key; do
		[ -n "$key" ] || continue
		for h in claude pi; do
			b=$(size_of "$WEFT_GRAPH" "$key" "$h") || b=''
			# A real hub always emits at least the header plus Global, so an
			# empty or zero result means the measurement failed, not that the
			# slice is tiny. Counting it as "under the limit" would be a
			# vacuous pass.
			if [ -z "$b" ] || [ "$b" -eq 0 ]; then
				fail "live hub: measuring $key / $h" \
					"  loader produced no output — measurement failed, not a small slice"
				continue
			fi
			measured=$((measured + 1))
			if [ "$b" -gt "$worst" ]; then
				worst=$b
				worst_label="$key / $h"
			fi
			if [ "$b" -gt "$LIMIT" ]; then
				over=$((over + 1))
				printf '       over: %-22s %-6s %s B\n' "$key" "$h" "$b"
			fi
		done
	done < "$TMP/keys"

	# Zero measurements is a broken test, not a clean bill of health.
	if [ "$measured" -eq 0 ]; then
		fail "live hub: at least one slice was measured" \
			"  measured 0 slices — the check would have passed without testing anything"
	elif [ "$over" -eq 0 ]; then
		pass "live hub: all $measured slices under $LIMIT B (worst $worst B — $worst_label)"
	else
		fail "live hub: every slice under $LIMIT B" \
			"  $over of $measured slice(s) over the limit (worst $worst B — $worst_label)
  the hub outgrew its channel — run a memory-gc pass, do not raise LIMIT"
	fi
fi

printf '\n'
if [ "$fails" -eq 0 ]; then
	printf 'PASS — all checks green\n'
else
	printf 'FAILED — %d check(s) red\n' "$fails"
	exit 1
fi
