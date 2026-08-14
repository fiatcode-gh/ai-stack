#!/usr/bin/env sh
# Claude Code SessionStart adapter — wraps the harness-neutral memory loader
# output into the additionalContext JSON that SessionStart requires. Uses jq for
# robust JSON escaping. Exits 0 with no output (no injection) when there's no
# stored memory, or when jq is unavailable — a missing tool must not break the
# session, only forgo the baseline (recall-memory still works on demand).
command -v jq >/dev/null 2>&1 || exit 0
DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
CONTENT=$("$DIR/load-ai-memory.sh" claude)
[ -z "$CONTENT" ] && exit 0
printf '%s' "$CONTENT" | jq -Rs '{hookSpecificOutput:{hookEventName:"SessionStart",additionalContext:.}}'
