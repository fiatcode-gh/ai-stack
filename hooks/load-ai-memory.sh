#!/usr/bin/env sh
# Emits the weft AI Memory hub for session-start context injection.
# Pure file read — no graph engine, no network. Degrades silently if the hub
# is absent or empty (a missing $WEFT_GRAPH falls into the same no-op path,
# because the resolved $HUB won't point at a real file). Hub path is
# $WEFT_GRAPH/pages/AI Memory.md — see the weft SKILL.md files for the
# env-var contract.
HUB="${WEFT_GRAPH}/pages/AI Memory.md"
[ -s "$HUB" ] || exit 0
printf '# Stored AI memory (from the weft AI memory hub — recall-memory skill for depth)\n\n'
cat "$HUB"
