#!/usr/bin/env sh
# Emits the Logseq AI Memory hub for session-start context injection.
# Pure file read — no Logseq engine, no network. Degrades silently if absent.
HUB="$HOME/Documents/fiat-codex/pages/AI Memory.md"
[ -f "$HUB" ] || exit 0
printf '# Stored AI memory (from Logseq hub — recall-memory skill for depth)\n\n'
cat "$HUB"
