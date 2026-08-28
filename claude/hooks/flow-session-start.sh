#!/bin/sh
# Claude Code SessionStart adapter — injects the flow-using-skills
# bootstrap. Renders shared/skills/flow-using-skills/SKILL.md exactly as
# pi/extensions/flow-skills.ts does (frontmatter stripped, <skills-dir>
# substituted, same EXTREMELY_IMPORTANT wrapper text);
# tests/flow-bootstrap-parity.test.mjs holds the two peers byte-identical.
# Any failure — jq missing, skill file missing or unreadable, empty
# content — exits 0 with no output: the injection is forgone, the session
# is never broken.
# harness-bound: Claude Code's SessionStart contract requires stdout to
# be a hookSpecificOutput.additionalContext JSON envelope; no other
# harness consumes that shape. The rendered text itself is
# harness-neutral: both peers read the same shared/skills source.
command -v jq >/dev/null 2>&1 || exit 0
SCRIPT=$(readlink -f -- "$0") || exit 0
ROOT=$(CDPATH= cd -- "$(dirname -- "$SCRIPT")/../.." && pwd) || exit 0
SKILLS_DIR=${FLOW_SKILLS_DIR:-"$ROOT/shared/skills"}
FILE="$SKILLS_DIR/flow-using-skills/SKILL.md"
[ -f "$FILE" ] || exit 0
# Strip only the FIRST frontmatter block, then leading blank lines — the
# byte-equivalent of the TS peer's stripFrontmatter + trim ($( ) already
# drops trailing newlines).
BODY=$(awk 'NR==1 && $0=="---" {f=1; next} f==1 && $0=="---" {f=2; next} f!=1 {print}' "$FILE" | sed '/./,$!d')
[ -n "$BODY" ] || exit 0
OUT=$(printf '%s\n' "$BODY" | awk -v dir="$SKILLS_DIR" '{ gsub(/<skills-dir>/, dir); print }')
[ -n "$OUT" ] || exit 0
RENDERED=$(printf '<EXTREMELY_IMPORTANT>\nflow-using-skills bootstrap\n\nThe flow-using-skills skill is loaded below. Follow it now. Do not load\nflow-using-skills again.\n\n%s\n\nSkills directory: %s\n</EXTREMELY_IMPORTANT>' "$OUT" "$SKILLS_DIR")
[ -n "$RENDERED" ] || exit 0
printf '%s' "$RENDERED" | jq -Rs '{hookSpecificOutput:{hookEventName:"SessionStart",additionalContext:.}}'
