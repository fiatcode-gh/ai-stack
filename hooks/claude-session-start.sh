#!/usr/bin/env sh
# Claude Code SessionStart adapter — wraps the harness-neutral memory loader
# output into the additionalContext JSON that SessionStart requires. Exits 0
# with no output (no injection) when there's no stored memory.
DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
CONTENT=$("$DIR/load-ai-memory.sh")
[ -z "$CONTENT" ] && exit 0
printf '%s' "$CONTENT" | python3 -c 'import json,sys; print(json.dumps({"hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":sys.stdin.read()}}))'
