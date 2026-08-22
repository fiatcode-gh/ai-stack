#!/usr/bin/env sh
# tier: cross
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
const skills = value.skills;
if (!Array.isArray(skills)) process.exit(1);
if (!skills.some((s) => typeof s === "string" && s.endsWith("/shared/skills"))) process.exit(1);
' "$ROOT/pi/settings.example.json"; then
	pass "Pi settings register shared/skills via the native skills array"
else
	fail "Pi settings do not register shared/skills"
fi

# ~/.agents/skills/ is retired. It was the Agent Skills standard path shared
# with Codex and OpenCode; once both were dropped it served pi alone, and every
# new directory under shared/skills/ needed a symlink re-run nobody guarded.
# shared/skills/ is registered through the settings.json skills array instead,
# so these guards assert the symlink farm has not crept back into the docs.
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
# place — by pi through the settings.json skills array, by Claude Code through
# the marketplace.
if grep -Eq 'ln -s.*~/\.(config|codex|claude|agents)/[a-z]*/?skills/' "$ROOT/README.md"; then
	fail "README installs skills into a harness-private directory"
else
	pass "README consumes shared/skills/ in place, no per-harness copies"
fi

# Discovery collapsed into one owner: shared/skills/ holds both the
# harness-agnostic skills and the flow-* workflow set, and pi registers the
# whole tree through the settings.json skills array — the flow-skills
# extension is bootstrap-only, and no harness keeps a private copy of the
# workflow set. Assert both halves — without these, a refactor could
# silently take the weft/forgejo/blog-post skills off pi entirely, fold the
# shared tree back into extension code, or move the flow-* set back to a
# harness-private pi/skills copy.
if node -e '
const src = require("fs").readFileSync(process.argv[1], "utf8");
if (/resources_discover/.test(src)) process.exit(1);
if (/skillPaths/.test(src)) process.exit(1);
' "$ROOT/pi/extensions/flow-skills.ts"; then
	pass "flow-skills.ts registers no skill tree (bootstrap only)"
else
	fail "flow-skills.ts registers a skill tree via the extension"
fi
if [ -f "$ROOT/shared/skills/flow-using-skills/SKILL.md" ] && [ ! -d "$ROOT/pi/skills" ]; then
	pass "flow-* workflow set lives in shared/skills, not pi/skills"
else
	fail "flow-* workflow set is not in shared/skills (or pi/skills remains)"
fi

printf '\n'
if [ "$fails" -eq 0 ]; then
	printf 'PASS — all checks green\n'
else
	printf 'FAILED — %d check(s) red\n' "$fails"
	exit 1
fi
