#!/usr/bin/env sh
# Runs every ai-stack test suite. Run before committing hook/extension changes.
set -eu
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)

sh "$HERE/load-ai-memory.test.sh"
printf '\n'
sh "$HERE/shared-skills-config.test.sh"
printf '\n'
sh "$HERE/install.test.sh"
printf '\n'
node "$HERE/ai-memory.test.mjs"

printf '\n'
node "$HERE/statusline.test.mjs"

printf '\n'
node "$HERE/model-ladder.test.mjs"

printf '\n'
node "$HERE/qwen-token-plan-catalog.test.mjs"

printf '\n'
node "$HERE/explore-upstream-drift.test.mjs"

printf '\n'
node "$HERE/flow-skills.test.mjs"

printf '\n'
node "$HERE/flow-skills-extension.test.mjs"

printf '\n'
node "$HERE/statusline-extension.test.mjs"

printf '\n'
node "$HERE/skills-content-guard.test.mjs"
