#!/usr/bin/env bash
# Structural lint for the native pi-* skill set. Exit 0 = clean.
set -uo pipefail
cd "$(dirname "$0")"
fail=0
FORBIDDEN='superpowers:|pi-sdd|pi-plans\b|pi-executing-plans|pi-parallel|pi-brainstorming|pi-finishing-branch|pi-systematic-debugging|pi-tdd\b|pi-verification-before-completion|acceptance: *"?reviewed'
for s in pi-brainstorm pi-plan pi-build pi-finish pi-debug pi-review pi-receiving-review; do
  f="$s/SKILL.md"
  [ -f "$f" ] || { echo "MISSING: $f"; fail=1; continue; }
  grep -qE '^name:' "$f" || { echo "NO name: $f"; fail=1; }
  grep -qE '^description:' "$f" || { echo "NO description: $f"; fail=1; }
  if grep -nEi "$FORBIDDEN" "$f"; then echo "FORBIDDEN string in $f"; fail=1; fi
done
# reference docs (real files, not symlinks) must also be free of forbidden strings
for f in $(find pi-*/references -type f -name '*.md' 2>/dev/null); do
  if grep -nEi "$FORBIDDEN" "$f"; then echo "FORBIDDEN string in $f"; fail=1; fi
done
# every symlink resolves
for l in $(find pi-* -type l 2>/dev/null); do
  [ -e "$l" ] || { echo "DANGLING SYMLINK: $l -> $(readlink "$l")"; fail=1; }
done
# example overrides is valid JSON
if [ -f pi-build/references/agentOverrides.example.json ]; then
  python3 -c "import json,sys; json.load(open('pi-build/references/agentOverrides.example.json'))" \
    || { echo "INVALID JSON: agentOverrides.example.json"; fail=1; }
fi
[ "$fail" = 0 ] && echo "SKILLS LINT: clean"
exit $fail
