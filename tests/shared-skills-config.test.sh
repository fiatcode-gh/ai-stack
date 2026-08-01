#!/usr/bin/env sh
set -eu

HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ROOT="$HERE/.."
fails=0
pass() { printf 'ok   - %s\n' "$1"; }
fail() {
	printf 'FAIL - %s\n' "$1"
	fails=$((fails + 1))
}

if node -e '
const value = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
if (Object.hasOwn(value, "skills")) process.exit(1);
' "$ROOT/pi/settings.example.json"; then
	pass "Pi settings rely on native shared skill discovery"
else
	fail "Pi settings still contain a skills entry"
fi

# ~/.agents/skills/ is retired. It was the Agent Skills standard path shared
# with Codex and OpenCode; once both were dropped it served pi alone, and every
# new directory under shared/skills/ needed a symlink re-run nobody guarded.
# pi/extensions/pi-skills.ts registers both trees directly instead, so these
# guards assert the symlink farm has not crept back into the docs.
# Match the install *commands*, not the word — both READMEs keep a prose note
# explaining the retirement, and that note is wanted, not a regression.
for file in "$ROOT/README.md" "$ROOT/pi/README.md"; do
	label=${file#"$ROOT/"}
	if grep -Eq '^[[:space:]]*(mkdir|ln)[^#]*\.agents/skills' "$file"; then
		fail "$label still bootstraps the retired ~/.agents/skills/ symlinks"
	else
		pass "$label carries no ~/.agents/skills/ bootstrap"
	fi
done

# The rule the retired path used to enforce, kept alive: no harness gets its own
# private copy of the skills. One canonical source (shared/skills/), consumed in
# place — by pi through the extension, by Claude Code through the marketplace.
if grep -Eq 'ln -s.*~/\.(config|codex|claude|agents)/[a-z]*/?skills/' "$ROOT/README.md"; then
	fail "README installs skills into a harness-private directory"
else
	pass "README consumes shared/skills/ in place, no per-harness copies"
fi

# Discovery has one owner now, so assert the extension actually registers the
# shared tree — without this, dropping the symlinks would silently take the
# weft/forgejo/blog-post skills off pi entirely.
if node -e '
const src = require("fs").readFileSync(process.argv[1], "utf8");
if (!/sharedSkillsDir\s*=\s*resolve\(/.test(src)) process.exit(1);
if (!/skillPaths:\s*\[\s*skillsDir,\s*sharedSkillsDir/.test(src)) process.exit(1);
' "$ROOT/pi/extensions/pi-skills.ts"; then
	pass "pi-skills.ts registers both the pi-* and shared skill trees"
else
	fail "pi-skills.ts no longer registers shared/skills/"
fi

printf '\n'
if [ "$fails" -eq 0 ]; then
	printf 'PASS — all checks green\n'
else
	printf 'FAILED — %d check(s) red\n' "$fails"
	exit 1
fi
