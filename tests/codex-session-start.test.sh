#!/usr/bin/env sh
set -eu

HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
HOOK="$HERE/../hooks/codex-session-start.sh"
FIXTURE="$HERE/fixtures/graph"

fails=0
pass() { printf 'ok   - %s\n' "$1"; }
fail() { printf 'FAIL - %s\n%s\n' "$1" "$2"; fails=$((fails + 1)); }
expect_empty() {
	if [ -z "$2" ]; then pass "$1"; else fail "$1" "  expected no output"; fi
}
expect_jq() {
	name=$1
	filter=$2
	expected=$3
	json=$4
	actual=$(printf '%s' "$json" | jq -r "$filter")
	if [ "$actual" = "$expected" ]; then
		pass "$name"
	else
		fail "$name" "  expected: $expected\n  actual: $actual"
	fi
}

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/fruit tracker"
git -C "$tmp/fruit tracker" init -q

input=$(jq -nc --arg cwd "$tmp/fruit tracker" \
	'{session_id:"session-1",cwd:$cwd,hook_event_name:"SessionStart",source:"startup"}')
out=$(printf '%s' "$input" | WEFT_GRAPH="$FIXTURE" sh "$HOOK")

expect_jq "event name" \
	'.hookSpecificOutput.hookEventName' "SessionStart" "$out"
context=$(printf '%s' "$out" | jq -r '.hookSpecificOutput.additionalContext')
case "$context" in *GLOBAL_MARK*) pass "global memory present";;
	*) fail "global memory present" "  GLOBAL_MARK missing";; esac
case "$context" in *FRUIT_MARK*) pass "cwd with spaces selects project";;
	*) fail "cwd with spaces selects project" "  FRUIT_MARK missing";; esac
case "$context" in *WEFT_MARK*) fail "unrelated project omitted" "  WEFT_MARK present";;
	*) pass "unrelated project omitted";; esac

out=$(printf '%s' "$input" |
	WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="weft" sh "$HOOK")
context=$(printf '%s' "$out" | jq -r '.hookSpecificOutput.additionalContext')
case "$context" in *WEFT_MARK*) pass "WEFT_PROJECT overrides cwd";;
	*) fail "WEFT_PROJECT overrides cwd" "  WEFT_MARK missing";; esac
case "$context" in *FRUIT_MARK*) fail "override omits cwd project" "  FRUIT_MARK present";;
	*) pass "override omits cwd project";; esac

malformed_stdout="$tmp/malformed-stdout"
malformed_stderr="$tmp/malformed-stderr"
if printf '%s' '{bad json' | WEFT_GRAPH="$FIXTURE" sh "$HOOK" \
	>"$malformed_stdout" 2>"$malformed_stderr"; then
	pass "malformed input exits successfully"
else
	fail "malformed input exits successfully" "  expected exit 0"
fi
out=$(cat "$malformed_stdout")
err=$(cat "$malformed_stderr")
expect_empty "malformed input stdout is silent" "$out"
expect_empty "malformed input stderr is silent" "$err"

out=$(printf '%s' '{"hook_event_name":"SessionStart"}' |
	WEFT_GRAPH="$FIXTURE" sh "$HOOK")
expect_empty "missing cwd is silent" "$out"

input=$(jq -nc --arg cwd "$tmp/missing" \
	'{cwd:$cwd,hook_event_name:"SessionStart",source:"startup"}')
out=$(printf '%s' "$input" | WEFT_GRAPH="$FIXTURE" sh "$HOOK")
expect_empty "unusable cwd is silent" "$out"

input=$(jq -nc --arg cwd "$tmp/fruit tracker" \
	'{cwd:$cwd,hook_event_name:"SessionStart",source:"startup"}')
out=$(printf '%s' "$input" | WEFT_GRAPH="$tmp/no-graph" sh "$HOOK")
expect_empty "missing memory hub is silent" "$out"

out=$(printf '%s' "$input" |
	env PATH=/nonexistent WEFT_GRAPH="$FIXTURE" /bin/sh "$HOOK")
expect_empty "missing jq is silent" "$out"

printf '\n'
if [ "$fails" -eq 0 ]; then
	printf 'PASS — all checks green\n'
else
	printf 'FAILED — %d check(s) red\n' "$fails"
	exit 1
fi
