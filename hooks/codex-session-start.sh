#!/usr/bin/env sh
# Codex SessionStart adapter. Reads Codex hook JSON from stdin, runs the
# harness-neutral memory loader in the session cwd, and emits additionalContext.
# Optional context must never prevent a session from starting: every missing or
# invalid prerequisite is a silent successful no-op.
command -v jq >/dev/null 2>&1 || exit 0

INPUT=$(cat) || exit 0
CWD=$(printf '%s' "$INPUT" | jq -er '.cwd | select(type == "string" and length > 0)' 2>/dev/null) ||
	exit 0
[ -d "$CWD" ] || exit 0

DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd) || exit 0
CONTENT=$(cd -- "$CWD" && "$DIR/load-ai-memory.sh") || exit 0
[ -n "$CONTENT" ] || exit 0

printf '%s' "$CONTENT" |
	jq -Rs '{hookSpecificOutput:{hookEventName:"SessionStart",additionalContext:.}}'
