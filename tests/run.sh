#!/usr/bin/env sh
# Runs every ai-stack test suite. Run before committing hook/extension changes.
# Suites are discovered by glob — drop a *.test.sh or *.test.mjs file into
# tests/ and it runs, nothing is hand-listed. Every suite runs even when an
# earlier one fails: failures are counted, a PASS/FAIL summary prints at the
# end, and the exit status is nonzero if any suite failed.
set -eu
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)

failures=0
summary=""

# $1 = suite path, $2 = interpreter (sh or node). The suite runs inside the
# `if`, so a failing suite does not trip `set -e` — it is counted instead.
run_suite() {
	name=$(basename -- "$1")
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
[ "$failures" -eq 0 ]
