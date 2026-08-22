#!/usr/bin/env sh
# Runs the ai-stack test suites. Run before committing hook/extension changes.
# Suites are discovered by glob — drop a *.test.sh or *.test.mjs file into
# tests/ and it runs, nothing is hand-listed. Every suite runs even when an
# earlier one fails: failures are counted, a PASS/FAIL summary prints at the
# end, and the exit status is nonzero if any suite failed.
#
#   run.sh [shared|claude|pi|cross|all]     default: all
#
# Tier filter. Suites declare their own tier in a header comment line of the
# form `# tier: pi` / `// tier: cross`; nothing is hand-listed here, so a new
# suite needs no edit to this file. A target runs its OWN tier plus `cross`,
# because cross suites are exactly the ones either side can break. A suite with
# NO tier line runs in every target — fail-safe: a new suite is never silently
# skipped, and the summary names it so the omission is visible rather than quiet.
set -eu
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)

TARGET=${1:-all}
case "$TARGET" in
	shared|claude|pi|cross|all) ;;
	*) printf 'usage: run.sh [shared|claude|pi|cross|all]\n' >&2; exit 2 ;;
esac

failures=0
summary=""
untiered=""
skipped=0

# $1 = suite path. Prints the declared tier, or empty if none. The pattern is
# anchored to a WHOLE comment line, so the word "tier:" occurring inside a
# suite's prose cannot be misread as a declaration — which is what lets the
# scan window be generous rather than clipping a long file header.
tier_of() {
	sed -n '1,60p' "$1" \
		| sed -n 's,^[#/][#/]*[[:space:]]*tier:[[:space:]]*\([a-z][a-z]*\)[[:space:]]*$,\1,p' \
		| head -n 1
}

# $1 = suite path, $2 = interpreter (sh or node). The suite runs inside the
# `if`, so a failing suite does not trip `set -e` — it is counted instead.
run_suite() {
	name=$(basename -- "$1")
	t=$(tier_of "$1")
	if [ -z "$t" ]; then
		untiered="${untiered}  ${name}\n"
	elif [ "$TARGET" != all ] && [ "$t" != "$TARGET" ] && [ "$t" != cross ]; then
		skipped=$((skipped + 1))
		return 0
	fi
	if "$2" "$1"; then
		summary="${summary}PASS ${name}\n"
	else
		failures=$((failures + 1))
		summary="${summary}FAIL ${name}\n"
	fi
	printf '\n'
}

for f in "$HERE"/*.test.sh; do
	[ -e "$f" ] || continue
	run_suite "$f" sh
done
for f in "$HERE"/*.test.mjs; do
	[ -e "$f" ] || continue
	run_suite "$f" node
done

printf '%b' "$summary"
[ "$skipped" -gt 0 ] && printf 'skipped %s suite(s) outside tier "%s"\n' "$skipped" "$TARGET"
if [ -n "$untiered" ]; then
	printf 'no tier declared (ran anyway):\n'
	printf '%b' "$untiered"
fi
[ "$failures" -eq 0 ]
