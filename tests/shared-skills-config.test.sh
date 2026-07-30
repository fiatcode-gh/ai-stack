#!/usr/bin/env sh
set -eu

HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ROOT="$HERE/.."
fails=0
pass() { printf 'ok   - %s\n' "$1"; }
fail() { printf 'FAIL - %s\n' "$1"; fails=$((fails + 1)); }

if node -e '
const value = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
if (Object.hasOwn(value, "skills")) process.exit(1);
' "$ROOT/pi/settings.example.json"; then
	pass "Pi settings rely on native shared skill discovery"
else
	fail "Pi settings still contain a skills entry"
fi

for file in "$ROOT/README.md" "$ROOT/pi/README.md"; do
	label=${file#"$ROOT/"}
	if grep -Fqx 'mkdir -p ~/.agents/skills' "$file" &&
		grep -Fqx 'for skill in ~/Development/Projects/fiatcode/ai-stack/shared/skills/*; do' "$file" &&
		grep -Fqx '  ln -sfn "$skill" "$HOME/.agents/skills/$(basename "$skill")"' "$file"; then
		pass "$label documents canonical shared skill links"
	else
		fail "$label omits canonical shared skill links"
	fi
done

# OpenCode support was dropped (pi replaced it), so the two guards that lived
# here — no `weft-*` skill aliases, no installs into
# ~/.config/opencode/skills/ — would now pass vacuously and assert nothing.
# This one keeps the underlying rule alive against the harnesses that remain:
# no harness gets its own private skill directory, because ~/.agents/skills/
# is the single shared discovery path.
if grep -Eq 'ln -s.*~/\.(config|codex|claude)/[a-z]*/?skills/' "$ROOT/README.md"; then
	fail "README installs skills into a harness-private directory"
else
	pass "README keeps skills in the shared ~/.agents/skills/ path"
fi

printf '\n'
if [ "$fails" -eq 0 ]; then
	printf 'PASS — all checks green\n'
else
	printf 'FAILED — %d check(s) red\n' "$fails"
	exit 1
fi
