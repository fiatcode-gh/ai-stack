#!/usr/bin/env sh
# tests/install.test.sh — exercises scripts/ai-stack against a scratch $HOME.
# The real ~/.pi and ~/.reasonix are never touched: every run uses HOME=<tmp>.
set -eu
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ROOT=$(CDPATH= cd -- "$HERE/.." && pwd)
ROOT=$(readlink -f "$ROOT")
SCRIPT="$ROOT/scripts/ai-stack"

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

pass=0; fail=0
expect_rc() { # $1 expected rc  $2 name  rest = command
  want=$1; name=$2; shift 2
  set +e; "$@"; got=$?; set -e
  if [ "$got" -eq "$want" ]; then pass=$((pass+1)); echo "ok: $name"; else fail=$((fail+1)); echo "FAIL: $name (rc=$got, want $want)"; fi
}
assert() { # $1 name, rest = condition command
  name=$1; shift
  if "$@"; then pass=$((pass+1)); echo "ok: $name"; else fail=$((fail+1)); echo "FAIL: $name"; fi
}
run() { HOME="$TMP" "$SCRIPT" "$@"; }
render_expected() { # $1 source  $2 dest — mirror the install-time checkout-path rendering
  LIT='~/Development/Projects/fiatcode/ai-stack' SUB="$ROOT" awk '
    {
      line = $0; out = ""
      while ((i = index(line, ENVIRON["LIT"])) > 0) {
        out = out substr(line, 1, i - 1) ENVIRON["SUB"]
        line = substr(line, i + length(ENVIRON["LIT"]))
      }
      print out line
    }
  ' "$1" > "$2"
}
make_fixture_repo() { # $1 dir  rest = opt-in bundles: reasonix | skills | pi
  # Common core, shared by every fixture-repo scaffold below: a copied-script
  # technique so ROOT derives from the fixture, not the real checkout, plus
  # the GLOBAL.md every install/verify path touches.
  fxdir=$1; shift
  mkdir -p "$fxdir/scripts" "$fxdir/shared/agents"
  cp "$SCRIPT" "$fxdir/scripts/ai-stack"
  # cp already preserves $SCRIPT's executable bit (verified: cp'd copies of a
  # chmod +x source stay 755 on this filesystem), so this chmod is a no-op in
  # practice. Kept explicit so the invocation-by-path technique below is
  # self-evident without relying on that cp behaviour.
  chmod +x "$fxdir/scripts/ai-stack"
  printf 'fixture GLOBAL\n' > "$fxdir/shared/agents/GLOBAL.md"
  for fxbundle in "$@"; do
    case "$fxbundle" in
      reasonix)
        mkdir -p "$fxdir/reasonix"
        printf 'fixture REASONIX\n' > "$fxdir/reasonix/REASONIX.md"
        printf '{}\n' > "$fxdir/reasonix/settings.example.json"
        ;;
      skills)
        mkdir -p "$fxdir/shared/skills"
        ;;
      pi)
        mkdir -p "$fxdir/pi/agents"
        printf '{}\n' > "$fxdir/pi/web-search.example.json"
        ;;
      *)
        # `exit 1` skips the summary block, so incrementing $fail here would be
        # inert — the FAIL: prefix is what names the failure in the output.
        echo "FAIL: make_fixture_repo: unknown bundle '$fxbundle'" >&2
        exit 1
        ;;
    esac
  done
}

# --- Task 1: skeleton ---
expect_rc 2 "no subcommand exits 2" run
expect_rc 2 "unknown subcommand exits 2" run bogus
expect_rc 2 "verify --dry-run rejected" run verify --dry-run
expect_rc 1 "verify on empty HOME fails" run verify
run install --dry-run
assert "dry-run creates nothing" sh -c "test ! -e \"$TMP/.pi\" && test ! -e \"$TMP/.reasonix\""
run install
# Task 4's check_rx_config runs on every verify; install never writes
# config.toml, so plant a valid [skills] one here for the earlier
# "verify green" assertions (test-order coupling fix).
printf '%s\n' '[skills]' "paths = [\"$ROOT/shared/skills\"]" > "$TMP/.reasonix/config.toml"
assert "AGENTS.md is a symlink to GLOBAL.md" sh -c "test -L \"$TMP/.pi/agent/AGENTS.md\" && [ \"\$(readlink -f \"$TMP/.pi/agent/AGENTS.md\")\" = \"$ROOT/shared/agents/GLOBAL.md\" ]"
assert "agents/ symlinks to pi/agents" sh -c "test -L \"$TMP/.pi/agent/agents\" && [ \"\$(readlink -f \"$TMP/.pi/agent/agents\")\" = \"$ROOT/pi/agents\" ]"
expect_rc 0 "verify green after install" run verify

# --- Task 2: settings merge + web-search ---
printf '%s\n' '{"defaultProvider":"deepseek","packages":["npm:pi-mcp-adapter"]}' > "$TMP/.pi/agent/settings.json"
run install
expect_rc 0 "merge adds example keys and entries, keeps personal key and live package" \
  node -e '
const fs = require("fs");
const s = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
const ex = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const miss = [];
if (s.defaultProvider !== "deepseek") miss.push("defaultProvider overwritten");
if (!(s.packages || []).includes("npm:pi-mcp-adapter")) miss.push("pi-mcp-adapter dropped");
for (const k of ["extensions","skills","packages"]) {
  const have = new Set((s[k] || []).map(e => e.split("/").pop()));
  for (const e of (ex[k] || [])) if (!have.has(e.split("/").pop())) miss.push(k + ": " + e);
}
if (miss.length) { console.error(miss.join("\n")); process.exit(1); }
' "$TMP/.pi/agent/settings.json" "$ROOT/pi/settings.example.json"
printf '%s\n' '{"extensions":["~/Development/Projects/fiatcode/ai-stack/pi/extensions/ai-memory.ts"]}' > "$TMP/.pi/agent/settings.json"
run install
assert "stale ~/… extension entry normalized to derived root" \
  grep -q "$ROOT/pi/extensions/ai-memory.ts" "$TMP/.pi/agent/settings.json"
assert "stale ~/… form removed" \
  sh -c "! grep -q '~/Development/Projects/fiatcode/ai-stack' \"$TMP/.pi/agent/settings.json\""
expect_rc 0 "verify green after merge" run verify
printf '%s\n' '{"workflow":"summary-review"}' > "$TMP/.pi/web-search.json"
run install
assert "web-search.json left as-is when differing" \
  sh -c "grep -q summary-review \"$TMP/.pi/web-search.json\""
expect_rc 0 "verify tolerates differing web-search.json (warning only)" run verify
# --- Task 2 fix round (reviewer Important): stale-path entry dedup ---
printf '%s\n' '{"extensions":["/tmp/elsewhere/ai-memory.ts"]}' > "$TMP/.pi/agent/settings.json"
run install
expect_rc 0 "stale-path extension entry deduped to a single canonical entry" \
  node -e '
const fs = require("fs");
const s = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
const ext = (s.extensions || []).filter(e => e.split("/").pop() === "ai-memory.ts");
if (ext.length !== 1) { console.error("expected 1 ai-memory.ts entry, got " + ext.length + ": " + JSON.stringify(ext)); process.exit(1); }
if (ext[0] !== process.argv[2] + "/pi/extensions/ai-memory.ts") { console.error("entry not canonical: " + ext[0]); process.exit(1); }
' "$TMP/.pi/agent/settings.json" "$ROOT"

# --- Task 3: reasonix copies ---
run install
render_expected "$ROOT/reasonix/REASONIX.md" "$TMP/expected-REASONIX.md"
render_expected "$ROOT/reasonix/settings.example.json" "$TMP/expected-settings.json"
assert "reasonix REASONIX.md is the rendered copy of reasonix/REASONIX.md" \
  cmp -s "$TMP/expected-REASONIX.md" "$TMP/.reasonix/REASONIX.md"
assert "reasonix settings.json is the rendered copy of settings.example.json" \
  cmp -s "$TMP/expected-settings.json" "$TMP/.reasonix/settings.json"
assert "reasonix AGENTS.md is a copy of shared/agents/GLOBAL.md" \
  cmp -s "$ROOT/shared/agents/GLOBAL.md" "$TMP/.reasonix/AGENTS.md"
# The full reasonix deployment includes the config.toml skills registration;
# plant it here so "verify green with reasonix installed" is a true statement.
printf '%s\n' '[skills]' "paths = [\"$ROOT/shared/skills\"]" > "$TMP/.reasonix/config.toml"
expect_rc 0 "verify green with reasonix installed" run verify
printf '%s\n' 'corrupted' > "$TMP/.reasonix/REASONIX.md"
expect_rc 1 "verify fails when reasonix REASONIX.md differs" run verify
run install
assert "install restores corrupted REASONIX.md" \
  cmp -s "$TMP/expected-REASONIX.md" "$TMP/.reasonix/REASONIX.md"

# --- Task 4: config.toml verify ---
rm -f "$TMP/.reasonix/config.toml"
set +e
run verify > "$TMP/verify.out" 2>&1
rc=$?
set -e
if [ "$rc" -eq 1 ] && grep -q 'paths = ' "$TMP/verify.out"; then
  pass=$((pass+1)); echo "ok: verify fails and prints the paths fix without config.toml"
else
  fail=$((fail+1)); echo "FAIL: verify without config.toml (rc=$rc, fix line missing)"
fi
printf '%s\n' '[skills]' "paths = [\"$ROOT/shared/skills\"]" > "$TMP/.reasonix/config.toml"
expect_rc 0 "verify green with correct config.toml" run verify

# --- Sweep 01 Task 1: single-harness install exit codes ---
expect_rc 0 "install --pi exits 0" run install --pi
expect_rc 0 "install --reasonix exits 0" run install --reasonix
expect_rc 0 "install (both) exits 0" run install

# --- Sweep 01 Task 2: backup before overwriting customized reasonix files ---
printf '%s\n' '{"my-custom-key": true}' > "$TMP/.reasonix/settings.json"
run install --reasonix > "$TMP/backup.out" 2>&1
assert "old customized settings.json preserved in .bak" \
  grep -q 'my-custom-key' "$TMP/.reasonix/settings.json.bak"
assert "new settings.json content installed over the customized one" \
  grep -q 'load-ai-memory.sh' "$TMP/.reasonix/settings.json"
assert "install output mentions the backup" \
  grep -q 'backed up' "$TMP/backup.out"
assert "install output names the repo example, not a temp file" \
  grep -q 'reasonix/settings.example.json (rendered)' "$TMP/backup.out"
run install --reasonix
assert "up-to-date re-run leaves the .bak untouched" \
  grep -q 'my-custom-key' "$TMP/.reasonix/settings.json.bak"
printf '%s\n' '{"my-custom-key-2": true}' > "$TMP/.reasonix/settings.json"
run install --reasonix --dry-run > "$TMP/backup-dry.out" 2>&1
assert "dry-run prints the would-be backup" \
  grep -q '\.bak' "$TMP/backup-dry.out"
assert "dry-run does not overwrite the customized file" \
  grep -q 'my-custom-key-2' "$TMP/.reasonix/settings.json"
assert "dry-run does not touch the existing .bak" \
  grep -q '"my-custom-key": true' "$TMP/.reasonix/settings.json.bak"

# --- Sweep 01 Task 2 fix round (Finding 1): a second differing install must
# not clobber a .bak that already holds a different, still-relevant backup.
# The my-custom-key-2 write above plus this install reproduce "the rendered
# content changed again" without touching the repo's reasonix/ example files.
run install --reasonix
assert "second differing install leaves the original .bak untouched" \
  grep -q '"my-custom-key": true' "$TMP/.reasonix/settings.json.bak"
timestamped_bak=$(find "$TMP/.reasonix" -maxdepth 1 -name 'settings.json.bak.*' | head -n1)
assert "second differing install timestamps a new backup instead of clobbering .bak" \
  sh -c "[ -n \"$timestamped_bak\" ]"
assert "the timestamped backup holds the second customization" \
  grep -q '"my-custom-key-2": true' "$timestamped_bak"
assert "the deployed file still gets updated to the current rendering" \
  grep -q 'load-ai-memory.sh' "$TMP/.reasonix/settings.json"

# --- Sweep 01 Task 3: derived repo root rendered into deployed reasonix files ---
run install --reasonix
assert "deployed settings.json points the hook at the derived root" \
  grep -qF "$ROOT/shared/hooks/load-ai-memory.sh" "$TMP/.reasonix/settings.json"
assert "deployed settings.json carries no literal example checkout path" \
  sh -c "! grep -qF '~/Development/Projects/fiatcode/ai-stack' \"$TMP/.reasonix/settings.json\""
assert "deployed REASONIX.md carries no literal example checkout path" \
  sh -c "! grep -qF '~/Development/Projects/fiatcode/ai-stack' \"$TMP/.reasonix/REASONIX.md\""
assert "deployed REASONIX.md names the derived root" \
  grep -qF "$ROOT" "$TMP/.reasonix/REASONIX.md"
expect_rc 0 "verify --reasonix green on a rendered deployment" run verify --reasonix

# --- Sweep 01 Task 4: unparseable pi settings.json must not be clobbered ---
printf '%s\n' '{"defaultProvider": "deepseek",}' > "$TMP/.pi/agent/settings.json"
cp "$TMP/.pi/agent/settings.json" "$TMP/settings.before"
set +e
run install --pi > "$TMP/merge-err.out" 2>&1
rc=$?
set -e
if [ "$rc" -ne 0 ] && grep -q 'cannot read or parse' "$TMP/merge-err.out"; then
  pass=$((pass+1)); echo "ok: install --pi fails loudly on unparseable settings.json"
else
  fail=$((fail+1)); echo "FAIL: install --pi on unparseable settings.json (rc=$rc, or error line missing)"
fi
assert "unparseable settings.json left byte-identical" \
  cmp -s "$TMP/settings.before" "$TMP/.pi/agent/settings.json"
printf '%s\n' '{}' > "$TMP/.pi/agent/settings.json"
run install --pi

# --- Sweep-05 Task 1: node guard ---
# A PATH directory used only for the `install --pi` / `verify --pi` node-guard
# runs below, EXCEPT node itself. It is NOT "every tool the script needs":
# `mktemp`/`rm` (ensure_tmp/cleanup_tmp) are absent because neither run reaches
# the scratch-dir path at all. The other entries are listed defensively, not
# because each is required — only `sh` (the `#!/usr/bin/env sh` shebang lookup
# under this overridden PATH), `dirname`, and `readlink` (HERE/ROOT derivation)
# were empirically confirmed load-bearing: removing any one of those reddens
# the two assertions below, removing any of the rest does not.
#
# "Not required" is not the same as "not reached". `install --pi` does exit at
# need_node before touching anything else, but `verify --pi` does NOT stop at
# its node check: check_pi_settings calls `fail` and then `return 0`, so
# verify_pi carries on into check_pi_websearch, whose `cmp -s` does run. So
# `cmp` is reached and simply is not load-bearing — a missing `cmp` there
# fails its own check, which cannot change an exit code the node failure has
# already set to 1.
FAKEBIN="$TMP/fakebin"
mkdir -p "$FAKEBIN"
for t in sh dirname mkdir ln cp cmp cat readlink awk; do
  ln -s "$(command -v "$t")" "$FAKEBIN/$t"
done
NONODE_HOME="$TMP/nonode-home"
mkdir -p "$NONODE_HOME"
set +e
HOME="$NONODE_HOME" PATH="$FAKEBIN" "$SCRIPT" install --pi > "$TMP/nonode.out" 2>&1
rc=$?
set -e
if [ "$rc" -eq 1 ] && grep -q 'node not found' "$TMP/nonode.out" && [ ! -e "$NONODE_HOME/.pi" ]; then
  pass=$((pass+1)); echo "ok: install --pi without node fails before any mutation"
else
  fail=$((fail+1)); echo "FAIL: install --pi without node (rc=$rc)"; cat "$TMP/nonode.out"
fi
# verify's settings check must name node, not report a bogus merge failure.
NONODE_V_HOME="$TMP/nonode-verify-home"
mkdir -p "$NONODE_V_HOME"
HOME="$NONODE_V_HOME" "$SCRIPT" install --pi >/dev/null
set +e
HOME="$NONODE_V_HOME" PATH="$FAKEBIN" "$SCRIPT" verify --pi > "$TMP/nonode-verify.out" 2>&1
rc=$?
set -e
if [ "$rc" -eq 1 ] && grep -q 'node not found (needed to check settings merge)' "$TMP/nonode-verify.out"; then
  pass=$((pass+1)); echo "ok: verify --pi without node names node in the FAIL line"
else
  fail=$((fail+1)); echo "FAIL: verify --pi without node (rc=$rc)"; cat "$TMP/nonode-verify.out"
fi

# --- Sweep-05 Task 2: real directory at a symlink destination ---
REALDIR_HOME="$TMP/realdir-home"
mkdir -p "$REALDIR_HOME/.pi/agent/agents"   # a REAL directory where the symlink belongs
set +e
HOME="$REALDIR_HOME" "$SCRIPT" install --pi > "$TMP/realdir.out" 2>&1
rc=$?
set -e
if [ "$rc" -eq 1 ] && grep -q 'not a symlink' "$TMP/realdir.out" && [ ! -e "$REALDIR_HOME/.pi/agent/agents/agents" ]; then
  pass=$((pass+1)); echo "ok: install fails loudly on a real directory at the agents symlink site"
else
  fail=$((fail+1)); echo "FAIL: real-directory destination (rc=$rc)"; cat "$TMP/realdir.out"
fi

# --- Sweep-05 Task 3: logical vs physical ROOT ---
# An alias path to the repo with a symlinked component (like /home -> var/home).
ln -s "$ROOT" "$TMP/repo-alias"
ALIAS_HOME="$TMP/alias-home"
mkdir -p "$ALIAS_HOME"
HOME="$ALIAS_HOME" "$TMP/repo-alias/scripts/ai-stack" install --pi >/dev/null
expect_rc 0 "verify via real path is green after install via alias path" \
  env HOME="$ALIAS_HOME" "$SCRIPT" verify --pi
ALIAS_HOME2="$TMP/alias-home2"
mkdir -p "$ALIAS_HOME2"
HOME="$ALIAS_HOME2" "$SCRIPT" install --pi >/dev/null
expect_rc 0 "verify via alias path is green after install via real path" \
  env HOME="$ALIAS_HOME2" "$TMP/repo-alias/scripts/ai-stack" verify --pi

# --- Sweep-05 Task 3 fix round 1: check_rx_config's ~/-form must survive a
# logical (symlinked) $HOME, not just a logical repo path. Scratch layout: a
# physical home dir under one path, with a symlinked logical HOME pointing at
# it, and a fixture repo nested inside that home so a "~/repo/..." shorthand
# is meaningful — reproducing Fedora Atomic's /home -> var/home shape without
# touching the real filesystem or hardcoding the real checkout path.
RXFIX="$TMP/rxfix"
mkdir -p "$RXFIX/var_home/u"
ln -s "var_home/u" "$RXFIX/home_u"
RXFIX_HOME="$RXFIX/home_u"
FIXTURE_REPO="$RXFIX_HOME/repo"
make_fixture_repo "$FIXTURE_REPO" reasonix skills
HOME="$RXFIX_HOME" "$FIXTURE_REPO/scripts/ai-stack" install --reasonix >/dev/null
printf '%s\n' '[skills]' 'paths = ["~/repo/shared/skills"]' > "$RXFIX_HOME/.reasonix/config.toml"
expect_rc 0 "reasonix config.toml ~/-form matches when HOME is a logical (symlinked) path" \
  env HOME="$RXFIX_HOME" "$FIXTURE_REPO/scripts/ai-stack" verify --reasonix
# Negative direction: a ~/-form path pointing elsewhere must still be rejected.
printf '%s\n' '[skills]' 'paths = ["~/elsewhere/shared/skills"]' > "$RXFIX_HOME/.reasonix/config.toml"
expect_rc 1 "reasonix config.toml ~/-form pointing elsewhere is still rejected" \
  env HOME="$RXFIX_HOME" "$FIXTURE_REPO/scripts/ai-stack" verify --reasonix

# --- Sweep-05 Task 4: install surfaces the config.toml step ---
NOTE_HOME="$TMP/note-home"
mkdir -p "$NOTE_HOME"
HOME="$NOTE_HOME" "$SCRIPT" install --reasonix > "$TMP/note.out" 2>&1
assert "fresh install --reasonix prints the [skills].paths note" \
  grep -qF "note: add $ROOT/shared/skills" "$TMP/note.out"
expect_rc 1 "verify stays authoritative: still fails until config.toml is edited" \
  env HOME="$NOTE_HOME" "$SCRIPT" verify --reasonix
printf '%s\n' '[skills]' "paths = [\"$ROOT/shared/skills\"]" > "$NOTE_HOME/.reasonix/config.toml"
expect_rc 0 "verify green once config.toml registers shared/skills" \
  env HOME="$NOTE_HOME" "$SCRIPT" verify --reasonix
HOME="$NOTE_HOME" "$SCRIPT" install --reasonix > "$TMP/note2.out" 2>&1
assert "note suppressed when config.toml already registers the path" \
  sh -c "! grep -qF 'note: add' \"$TMP/note2.out\""

# The note is a pure read + info, never a write, so --dry-run must still show
# it: it is the one line telling the user about a step install cannot perform.
DRYNOTE_HOME="$TMP/drynote-home"
mkdir -p "$DRYNOTE_HOME"
HOME="$DRYNOTE_HOME" "$SCRIPT" install --reasonix --dry-run > "$TMP/drynote.out" 2>&1
assert "install --dry-run still prints the [skills].paths note" \
  grep -qF "note: add $ROOT/shared/skills" "$TMP/drynote.out"
assert "install --dry-run wrote nothing while printing the note" \
  sh -c "test ! -e \"$DRYNOTE_HOME/.reasonix\""

# --- Sweep-05 Task 5: rx config matching hardening ---
CMT_HOME="$TMP/cmt-home"
mkdir -p "$CMT_HOME"
HOME="$CMT_HOME" "$SCRIPT" install --reasonix >/dev/null
printf '%s\n' '[skills]' "# paths = [\"$ROOT/shared/skills\"]" > "$CMT_HOME/.reasonix/config.toml"
expect_rc 1 "commented-out paths line is rejected" \
  env HOME="$CMT_HOME" "$SCRIPT" verify --reasonix
printf '%s\n' '[skills]' "paths = [\"$ROOT/shared/skills\"]" > "$CMT_HOME/.reasonix/config.toml"
expect_rc 0 "uncommented paths line still accepted" \
  env HOME="$CMT_HOME" "$SCRIPT" verify --reasonix

# --- Sweep-05 Task 5: a '#' in $HOME must not corrupt the ~/-form match ---
# A repo living UNDER a '#'-containing $HOME. With the old sed expression
# `s#^$HOME/##`, the '#' inside $HOME terminates the pattern early and the rest
# begins a sed COMMENT, so the strip silently mangles want2 into garbage
# (~/me/#me/repo/shared/skills) and a VALID ~/-form entry is falsely rejected.
# Pure parameter expansion cannot be confused by any character in $HOME.
HASH_HOME="$TMP/ho#me"
HASH_REPO="$HASH_HOME/repo"
make_fixture_repo "$HASH_REPO" reasonix skills
HOME="$HASH_HOME" "$HASH_REPO/scripts/ai-stack" install --reasonix >/dev/null
printf '%s\n' '[skills]' 'paths = ["~/repo/shared/skills"]' > "$HASH_HOME/.reasonix/config.toml"
expect_rc 0 "valid ~/-form accepted when HOME contains '#'" \
  env HOME="$HASH_HOME" "$HASH_REPO/scripts/ai-stack" verify --reasonix
printf '%s\n' '[skills]' 'paths = ["~/somewhere-else/skills"]' > "$HASH_HOME/.reasonix/config.toml"
expect_rc 1 "wrong ~/-form still rejected when HOME contains '#'" \
  env HOME="$HASH_HOME" "$HASH_REPO/scripts/ai-stack" verify --reasonix

# --- Sweep-05 Task 6: merge fabrication + write churn ---
# 6a: fixture repo whose settings.example.json has no skills/packages keys.
# ROOT derives from the script's location, so a copied script sees the fixture.
FR="$TMP/fakeroot"
make_fixture_repo "$FR" pi
# pi/settings.example.json content here is unique to this site (a dummy
# extension entry to exercise the merge-fabrication check below).
printf '%s\n' '{"extensions":["~/x/ai-stack/pi/extensions/dummy.ts"]}' > "$FR/pi/settings.example.json"
FR_HOME="$TMP/fakeroot-home"
mkdir -p "$FR_HOME"
HOME="$FR_HOME" "$FR/scripts/ai-stack" install --pi >/dev/null
expect_rc 0 "keys absent from example and live are not fabricated as []" \
  node -e '
const s = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
const bad = ["skills", "packages"].filter(k => k in s);
if (bad.length) { console.error("fabricated: " + bad.join(", ")); process.exit(1); }
' "$FR_HOME/.pi/agent/settings.json"
# 6b: a second install run must not rewrite an already-merged settings.json.
UPD_HOME="$TMP/upd-home"
mkdir -p "$UPD_HOME"
HOME="$UPD_HOME" "$SCRIPT" install --pi >/dev/null
m1=$(stat -c %y "$UPD_HOME/.pi/agent/settings.json")
HOME="$UPD_HOME" "$SCRIPT" install --pi > "$TMP/upd.out" 2>&1
m2=$(stat -c %y "$UPD_HOME/.pi/agent/settings.json")
assert "second install run does not rewrite settings.json" test "$m1" = "$m2"
assert "second install run reports settings up-to-date" \
  grep -q 'settings.json up-to-date' "$TMP/upd.out"

# --- Sweep-05 Task 7: one script-level temp dir, single EXIT trap ---
# Fixture repo (copied-script technique, as used above) so a chmod'd source
# file only ever affects this scratch tree, never the real repo.
LEAKFR="$TMP/leakroot"
make_fixture_repo "$LEAKFR" reasonix
LEAK_HOME="$TMP/leak-home"
mkdir -p "$LEAK_HOME"
# A dedicated TMPDIR makes the script's mktemp scratch area observable.
LEAK_TMPDIR="$TMP/leak-tmpdir"
mkdir -p "$LEAK_TMPDIR"

# Make render_rx's source unreadable so install_reasonix dies (under set -eu)
# after both mktemp calls but before the old trailing `rm -f` — the leak
# window the fix must close.
chmod 000 "$LEAKFR/reasonix/REASONIX.md"
set +e
HOME="$LEAK_HOME" TMPDIR="$LEAK_TMPDIR" "$LEAKFR/scripts/ai-stack" install --reasonix > "$TMP/leak.out" 2>&1
rc=$?
set -e
chmod 644 "$LEAKFR/reasonix/REASONIX.md"
leaked=$(find "$LEAK_TMPDIR" -mindepth 1 | wc -l)
if [ "$rc" -ne 0 ] && [ "$leaked" -eq 0 ]; then
  pass=$((pass+1)); echo "ok: failing install --reasonix leaves no orphaned temp files in TMPDIR"
else
  fail=$((fail+1)); echo "FAIL: failing install --reasonix leaked $leaked temp file(s) (rc=$rc)"; cat "$TMP/leak.out"
fi

# Happy path must also leave TMPDIR clean (proves the trap cleans up on
# success too, not only on failure). Clear out whatever the failing run above
# left behind first, so this measures only the successful run.
rm -rf "${LEAK_TMPDIR:?}"/* 2>/dev/null || true
HOME="$LEAK_HOME" TMPDIR="$LEAK_TMPDIR" "$LEAKFR/scripts/ai-stack" install --reasonix >/dev/null
leaked2=$(find "$LEAK_TMPDIR" -mindepth 1 | wc -l)
assert "successful install --reasonix also leaves TMPDIR clean" test "$leaked2" -eq 0

# --- Sweep-05 Task 8: anchor config.toml [skills].paths match (whole quoted
# element, not a substring) ---
# The old awk test used index() — a bare substring search — so a paths entry
# that merely CONTAINS the wanted path as a prefix (e.g. a "-backup" sibling)
# falsely counted as registering it. The fix must match a whole quoted TOML
# array element (double- or single-quoted) instead.
T8_HOME="$TMP/t8-home"
mkdir -p "$T8_HOME"
HOME="$T8_HOME" "$SCRIPT" install --reasonix >/dev/null

printf '%s\n' '[skills]' "paths = [\"$ROOT/shared/skills-backup\"]" > "$T8_HOME/.reasonix/config.toml"
expect_rc 1 "config.toml entry that is only a superstring (…skills-backup) is rejected" \
  env HOME="$T8_HOME" "$SCRIPT" verify --reasonix

printf '%s\n' '[skills]' "paths = [\"$ROOT/shared/skills\"]" > "$T8_HOME/.reasonix/config.toml"
expect_rc 0 "exact absolute-form entry is still accepted" \
  env HOME="$T8_HOME" "$SCRIPT" verify --reasonix

printf '%s\n' '[skills]' "paths = [\"$ROOT/shared/skills-backup\", \"$ROOT/shared/skills\"]" > "$T8_HOME/.reasonix/config.toml"
expect_rc 0 "superstring entry alongside the real entry is still accepted" \
  env HOME="$T8_HOME" "$SCRIPT" verify --reasonix

printf '%s\n' '[skills]' "paths = [\"$ROOT/shared\"]" > "$T8_HOME/.reasonix/config.toml"
expect_rc 1 "a shorter prefix (…/shared, no /skills) is still rejected" \
  env HOME="$T8_HOME" "$SCRIPT" verify --reasonix

printf '%s\n' '[skills]' "paths = ['$ROOT/shared/skills']" > "$T8_HOME/.reasonix/config.toml"
expect_rc 0 "single-quoted TOML literal-string form of the real path is accepted" \
  env HOME="$T8_HOME" "$SCRIPT" verify --reasonix

# --- Sweep-05 Task 8 fix round 1: a trailing slash on the wanted path must
# still be ACCEPTED. The old bare-index() code accepted this ordinary spelling
# (reasonix treats "shared/skills/" as the same directory as "shared/skills");
# the anchored has_elem() must not turn that into a false reject.
printf '%s\n' '[skills]' "paths = [\"$ROOT/shared/skills/\"]" > "$T8_HOME/.reasonix/config.toml"
expect_rc 0 "trailing-slash spelling of the real path is accepted" \
  env HOME="$T8_HOME" "$SCRIPT" verify --reasonix

# --- Sweep-10 Task 3: a registered path that does not exist on disk must FAIL.
# Text-matching the config.toml line is not enough: reasonix loads zero skills
# from a missing directory, so a green verify here is a false all-clear. The
# fixture repo deliberately omits the `skills` bundle, so shared/skills is
# absent while config.toml still names it.
MISSFX_HOME="$TMP/missfx-home"
MISSFX_REPO="$MISSFX_HOME/repo"
make_fixture_repo "$MISSFX_REPO" reasonix
HOME="$MISSFX_HOME" "$MISSFX_REPO/scripts/ai-stack" install --reasonix >/dev/null
printf '%s\n' '[skills]' "paths = [\"$MISSFX_REPO/shared/skills\"]" \
  > "$MISSFX_HOME/.reasonix/config.toml"
expect_rc 1 "registered skills path that does not exist is rejected" \
  env HOME="$MISSFX_HOME" "$MISSFX_REPO/scripts/ai-stack" verify --reasonix
mkdir -p "$MISSFX_REPO/shared/skills"
expect_rc 0 "same config.toml passes once the registered path exists" \
  env HOME="$MISSFX_HOME" "$MISSFX_REPO/scripts/ai-stack" verify --reasonix

# --- Sweep-10 Task 4a: a DANGLING symlink must be healed, not rejected.
# link()'s guard is `[ -e ] && [ ! -L ]`. On a dangling link `-e` is false
# (it follows the link to a missing target), so the guard does not fire and
# `ln -sfn` re-points it. That healing is a property of `-e`, not of the
# `! -L` arm — this assertion pins it so a future rewrite of the predicate
# cannot silently turn healing into a hard failure.
DANGLE_HOME="$TMP/dangle-home"
mkdir -p "$DANGLE_HOME/.pi/agent"
ln -s "$DANGLE_HOME/nonexistent-target" "$DANGLE_HOME/.pi/agent/AGENTS.md"
expect_rc 0 "install heals a dangling AGENTS.md symlink instead of failing" \
  env HOME="$DANGLE_HOME" "$SCRIPT" install --pi
assert "healed AGENTS.md points at the repo GLOBAL.md" \
  sh -c "[ \"\$(readlink -f \"$DANGLE_HOME/.pi/agent/AGENTS.md\")\" = \"$ROOT/shared/agents/GLOBAL.md\" ]"

# --- Sweep-05 Task 9: malformed (non-array) value for extensions/skills/
# packages in settings.json must fail LOUDLY naming the offending key, not
# crash with a raw node TypeError. The current code already exits non-zero on
# this input, so a bare exit-code check would pass without the fix — every
# assertion below instead requires the exact distinctive phrase the fix will
# print ('non-array value for key "skills"') AND the absence of 'TypeError'.
# (A looser grep for bare 'skills' was tried first and was caught giving a
# false pass on the verify case below — see that case's comment.)
NEEDLE='non-array value for key "skills"'
printf '%s\n' '{"skills": "foo"}' > "$TMP/.pi/agent/settings.json"
cp "$TMP/.pi/agent/settings.json" "$TMP/t9-string.before"
set +e
run install --pi > "$TMP/t9-string.out" 2>&1
rc=$?
set -e
if [ "$rc" -ne 0 ] && grep -qF "$NEEDLE" "$TMP/t9-string.out" && ! grep -qF 'TypeError' "$TMP/t9-string.out"; then
  pass=$((pass+1)); echo "ok: install --pi fails loudly naming the key on a non-array (string) skills value, no TypeError"
else
  fail=$((fail+1)); echo "FAIL: install --pi on non-array (string) skills value (rc=$rc)"; cat "$TMP/t9-string.out"
fi
assert "non-array (string) skills value leaves settings.json byte-identical" \
  cmp -s "$TMP/t9-string.before" "$TMP/.pi/agent/settings.json"

printf '%s\n' '{"skills": 42}' > "$TMP/.pi/agent/settings.json"
cp "$TMP/.pi/agent/settings.json" "$TMP/t9-number.before"
set +e
run install --pi > "$TMP/t9-number.out" 2>&1
rc=$?
set -e
if [ "$rc" -ne 0 ] && grep -qF "$NEEDLE" "$TMP/t9-number.out" && ! grep -qF 'TypeError' "$TMP/t9-number.out"; then
  pass=$((pass+1)); echo "ok: install --pi fails loudly naming the key on a non-array (number) skills value, no TypeError"
else
  fail=$((fail+1)); echo "FAIL: install --pi on non-array (number) skills value (rc=$rc)"; cat "$TMP/t9-number.out"
fi
assert "non-array (number) skills value leaves settings.json byte-identical" \
  cmp -s "$TMP/t9-number.before" "$TMP/.pi/agent/settings.json"

# null is deliberately healed to [] rather than rejected — it carries no user
# data, so silently replacing it with the merged array is safe.
printf '%s\n' '{"skills": null}' > "$TMP/.pi/agent/settings.json"
run install --pi
expect_rc 0 "null skills value still heals silently to an array (deliberate, not a rejection)" \
  node -e '
const s = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
if (!Array.isArray(s.skills)) { console.error("skills is not an array: " + JSON.stringify(s.skills)); process.exit(1); }
' "$TMP/.pi/agent/settings.json"

# verify must show the same clear detail line, not the generic FAIL alone.
# NOTE: a first draft of this assertion checked only for a bare 'skills'
# substring and, pre-fix, gave a FALSE PASS: check_pi_settings's
# `for (const e of (live[key] || []))` iterates a string's characters
# without crashing, so with live.skills = "foo" it produces a misleading
# "missing from settings.json: skills: <example entries>" list instead of
# either an error or a crash — that list happens to contain the word
# "skills" and no "TypeError", satisfying the loose check for the wrong
# reason. Requiring the exact fix phrase closes that gap.
printf '%s\n' '{"skills": "foo"}' > "$TMP/.pi/agent/settings.json"
set +e
run verify --pi > "$TMP/t9-verify.out" 2>&1
rc=$?
set -e
if [ "$rc" -eq 1 ] && grep -qF "$NEEDLE" "$TMP/t9-verify.out" && ! grep -qF 'TypeError' "$TMP/t9-verify.out"; then
  pass=$((pass+1)); echo "ok: verify --pi fails loudly naming the key on a non-array skills value, no TypeError"
else
  fail=$((fail+1)); echo "FAIL: verify --pi on non-array skills value (rc=$rc)"; cat "$TMP/t9-verify.out"
fi
printf '%s\n' '{}' > "$TMP/.pi/agent/settings.json"
run install --pi >/dev/null

# A malformed EXAMPLE file (repo-controlled) must be distinguishable in the
# output from a malformed LIVE file. Copied-script fixture, as used for
# Sweep-05 Task 6/7: ROOT derives from the script's own location, so the
# copy sees the fixture's example instead of the repo's.
T9FR="$TMP/t9-fakeroot"
mkdir -p "$T9FR/scripts" "$T9FR/pi/agents" "$T9FR/shared/agents" "$T9FR/reasonix"
cp "$SCRIPT" "$T9FR/scripts/ai-stack"
printf '%s\n' '# fixture GLOBAL.md' > "$T9FR/shared/agents/GLOBAL.md"
printf '%s\n' '{}' > "$T9FR/pi/web-search.example.json"
printf '%s\n' '{"skills": "foo"}' > "$T9FR/pi/settings.example.json"
T9FR_HOME="$TMP/t9-fakeroot-home"
mkdir -p "$T9FR_HOME"
set +e
HOME="$T9FR_HOME" "$T9FR/scripts/ai-stack" install --pi > "$TMP/t9-example.out" 2>&1
rc=$?
set -e
if [ "$rc" -ne 0 ] \
  && grep -qF "$T9FR/pi/settings.example.json" "$TMP/t9-example.out" \
  && grep -qF "$NEEDLE" "$TMP/t9-example.out" \
  && ! grep -qF "$T9FR_HOME/.pi/agent/settings.json" "$TMP/t9-example.out" \
  && ! grep -qF 'TypeError' "$TMP/t9-example.out"; then
  pass=$((pass+1)); echo "ok: install --pi names the EXAMPLE file (not the live one) when settings.example.json has a non-array value"
else
  fail=$((fail+1)); echo "FAIL: install --pi example-file guard (rc=$rc)"; cat "$TMP/t9-example.out"
fi

# --- Sweep-05 Task 9 fix round 1: check_pi_settings (verify) has the SAME
# example-file hazard as merge_pi_settings, and was left unguarded — a
# malformed pi/settings.example.json crashes `verify --pi` with a raw
# TypeError instead of a clean message naming the example file. Reuse the
# T9FR fixture repo (its settings.example.json is already {"skills": "foo"})
# with a dedicated fresh HOME whose live settings.json/web-search.json are
# planted directly (not via `install`, which would itself fail on this same
# malformed example) so `verify --pi` reaches the settings check instead of
# failing earlier for an unrelated reason (missing/unparseable live file).
T9FR_VHOME="$TMP/t9-fakeroot-verify-home"
mkdir -p "$T9FR_VHOME/.pi/agent"
printf '%s\n' '{}' > "$T9FR_VHOME/.pi/agent/settings.json"
printf '%s\n' '{}' > "$T9FR_VHOME/.pi/web-search.json"
set +e
HOME="$T9FR_VHOME" "$T9FR/scripts/ai-stack" verify --pi > "$TMP/t9-verify-example.out" 2>&1
rc=$?
set -e
if [ "$rc" -ne 0 ] \
  && grep -qF "$T9FR/pi/settings.example.json" "$TMP/t9-verify-example.out" \
  && grep -qF "$NEEDLE" "$TMP/t9-verify-example.out" \
  && ! grep -qF "$T9FR_VHOME/.pi/agent/settings.json" "$TMP/t9-verify-example.out" \
  && ! grep -qF 'TypeError' "$TMP/t9-verify-example.out"; then
  pass=$((pass+1)); echo "ok: verify --pi names the EXAMPLE file (not the live one) when settings.example.json has a non-array value"
else
  fail=$((fail+1)); echo "FAIL: verify --pi example-file guard (rc=$rc)"; cat "$TMP/t9-verify-example.out"
fi

# --- Sweep-05 Task 10: the parsed TOP-LEVEL settings.json value itself must be
# a plain object, not just its extensions/skills/packages keys. Task 9 only
# guarded the three array keys via `k in live` / `Object.keys(ex)`, both of
# which silently misbehave on a non-object top level: `null`/a string throw a
# raw TypeError before those key checks ever run, and — the serious one — a
# top-level ARRAY doesn't throw at all: `for (const k of Object.keys(ex)) if
# (!(k in live)) live[k] = ex[k]` sets NAMED properties on the array, which
# JSON.stringify then silently drops, so install exits 0, rewrites the file,
# and NOTHING is actually merged. NEEDLE10 is the new top-level guard's
# distinctive phrase, deliberately different from Task 9's "non-array value
# for key" phrasing so a reader can tell "the whole document is the wrong
# shape" from "one key holds the wrong type".
NEEDLE10='must be a JSON object at the top level'
# The brief requires the message to say what was found versus what was
# expected (`shapeOf`'s "found <shape>, expected an object" detail line) and
# to keep the example and live messages distinguishable by their trailing
# fix-it suffix. Neither was pinned by any assertion above — a helper feeding
# the message body, or a suffix, can regress with zero red even while the
# guard CONDITIONS above stay green, since those only check exit code and the
# shared "must be a JSON object" phrase. Pin both explicitly.
NEEDLE10_EX="$NEEDLE10 — fix pi/settings.example.json, then re-run install"
NEEDLE10_LIVE="$NEEDLE10 — fix or remove it, then re-run install"

# RED DRIVER, the important one: a top-level ARRAY live settings.json exits 0
# today and REWRITES the file while merging nothing in. Assert all three:
# nonzero exit, the clear message, and byte-identical (untouched) file.
printf '%s\n' '[1,2]' > "$TMP/.pi/agent/settings.json"
cp "$TMP/.pi/agent/settings.json" "$TMP/t10-array.before"
set +e
run install --pi > "$TMP/t10-array.out" 2>&1
rc=$?
set -e
if [ "$rc" -ne 0 ] \
  && grep -qF "$TMP/.pi/agent/settings.json" "$TMP/t10-array.out" \
  && grep -qF "$NEEDLE10" "$TMP/t10-array.out"; then
  pass=$((pass+1)); echo "ok: install --pi rejects a top-level array settings.json, naming the file"
else
  fail=$((fail+1)); echo "FAIL: install --pi on top-level array settings.json (rc=$rc)"; cat "$TMP/t10-array.out"
fi
assert "top-level array settings.json leaves the file byte-identical (nothing rewritten)" \
  cmp -s "$TMP/t10-array.before" "$TMP/.pi/agent/settings.json"
assert "top-level array settings.json detail line says 'found an array, expected an object'" \
  grep -qF 'found an array, expected an object' "$TMP/t10-array.out"
assert "top-level array (live) message carries the LIVE suffix, not the example one" \
  sh -c "grep -qF \"\$1\" \"\$2\" && ! grep -qF \"\$3\" \"\$2\"" _ "$NEEDLE10_LIVE" "$TMP/t10-array.out" "$NEEDLE10_EX"

# RED DRIVER: a top-level `null` live settings.json already exits non-zero
# today (JSON.parse succeeds, then `k in live` throws), so an exit-code-only
# assertion would pass without the fix — assert the absence of the raw
# TypeError explicitly, plus the new clear message.
printf '%s\n' 'null' > "$TMP/.pi/agent/settings.json"
cp "$TMP/.pi/agent/settings.json" "$TMP/t10-null.before"
set +e
run install --pi > "$TMP/t10-null.out" 2>&1
rc=$?
set -e
if [ "$rc" -ne 0 ] && grep -qF "$NEEDLE10" "$TMP/t10-null.out" && ! grep -qF 'TypeError' "$TMP/t10-null.out"; then
  pass=$((pass+1)); echo "ok: install --pi rejects a top-level null settings.json with a clear message, no TypeError"
else
  fail=$((fail+1)); echo "FAIL: install --pi on top-level null settings.json (rc=$rc)"; cat "$TMP/t10-null.out"
fi
assert "top-level null settings.json leaves the file byte-identical (nothing rewritten)" \
  cmp -s "$TMP/t10-null.before" "$TMP/.pi/agent/settings.json"
assert "top-level null settings.json detail line says 'found null, expected an object'" \
  grep -qF 'found null, expected an object' "$TMP/t10-null.out"
assert "top-level null (live) message carries the LIVE suffix, not the example one" \
  sh -c "grep -qF \"\$1\" \"\$2\" && ! grep -qF \"\$3\" \"\$2\"" _ "$NEEDLE10_LIVE" "$TMP/t10-null.out" "$NEEDLE10_EX"

# RED DRIVER: same for a top-level string.
printf '%s\n' '"just a string"' > "$TMP/.pi/agent/settings.json"
cp "$TMP/.pi/agent/settings.json" "$TMP/t10-string.before"
set +e
run install --pi > "$TMP/t10-string.out" 2>&1
rc=$?
set -e
if [ "$rc" -ne 0 ] && grep -qF "$NEEDLE10" "$TMP/t10-string.out" && ! grep -qF 'TypeError' "$TMP/t10-string.out"; then
  pass=$((pass+1)); echo "ok: install --pi rejects a top-level string settings.json with a clear message, no TypeError"
else
  fail=$((fail+1)); echo "FAIL: install --pi on top-level string settings.json (rc=$rc)"; cat "$TMP/t10-string.out"
fi
assert "top-level string settings.json leaves the file byte-identical (nothing rewritten)" \
  cmp -s "$TMP/t10-string.before" "$TMP/.pi/agent/settings.json"
# shapeOf falls through to bare `typeof` for string/number/boolean (only null
# and array are special-cased), so this is lower-risk than the null/array
# cases above — but it is still a spec-required detail line, so pin it too
# since the output is already captured.
assert "top-level string settings.json detail line says 'found string, expected an object'" \
  grep -qF 'found string, expected an object' "$TMP/t10-string.out"

# PIN: a normal object settings.json must still install fine — guards the
# obvious over-rejection failure mode of the new guard.
printf '%s\n' '{}' > "$TMP/.pi/agent/settings.json"
expect_rc 0 "a normal object settings.json still installs fine after the top-level guard" run install --pi

# PIN: genuinely unparseable JSON must still produce the EXISTING
# "cannot read or parse" message, not the new NEEDLE10 one — this proves the
# new guard runs AFTER the parse, not before it.
printf '%s\n' '{not valid json' > "$TMP/.pi/agent/settings.json"
cp "$TMP/.pi/agent/settings.json" "$TMP/t10-unparseable.before"
set +e
run install --pi > "$TMP/t10-unparseable.out" 2>&1
rc=$?
set -e
if [ "$rc" -ne 0 ] \
  && grep -qF 'cannot read or parse' "$TMP/t10-unparseable.out" \
  && ! grep -qF "$NEEDLE10" "$TMP/t10-unparseable.out"; then
  pass=$((pass+1)); echo "ok: genuinely unparseable settings.json still gets the existing cannot-read-or-parse message"
else
  fail=$((fail+1)); echo "FAIL: unparseable settings.json message regressed (rc=$rc)"; cat "$TMP/t10-unparseable.out"
fi
assert "unparseable settings.json is left byte-identical" \
  cmp -s "$TMP/t10-unparseable.before" "$TMP/.pi/agent/settings.json"
printf '%s\n' '{}' > "$TMP/.pi/agent/settings.json"
run install --pi >/dev/null

# RED DRIVER: verify --pi must reject a top-level array live settings.json too
# (check_pi_settings has the identical `k in live` / Object.keys(ex) hazard).
printf '%s\n' '[1,2]' > "$TMP/.pi/agent/settings.json"
set +e
run verify --pi > "$TMP/t10-verify-array.out" 2>&1
rc=$?
set -e
if [ "$rc" -eq 1 ] && grep -qF "$NEEDLE10" "$TMP/t10-verify-array.out" && ! grep -qF 'TypeError' "$TMP/t10-verify-array.out"; then
  pass=$((pass+1)); echo "ok: verify --pi rejects a top-level array settings.json with a clear message, no TypeError"
else
  fail=$((fail+1)); echo "FAIL: verify --pi on top-level array settings.json (rc=$rc)"; cat "$TMP/t10-verify-array.out"
fi
printf '%s\n' '{}' > "$TMP/.pi/agent/settings.json"
run install --pi >/dev/null

# check_pi_settings carries its OWN copy of isPlainObject, so covering only the
# array case there leaves the null and string cases pinned by nothing: a
# regression narrowing that copy to `v => !Array.isArray(v)` keeps the whole
# suite green while `verify --pi` goes back to emitting a raw
# `TypeError: Cannot use 'in' operator ... in null`. Cover the two shapes the
# predicate special-cases, so the two copies cannot silently diverge.
for t10_shape in null '"just a string"'; do
  printf '%s\n' "$t10_shape" > "$TMP/.pi/agent/settings.json"
  set +e
  run verify --pi > "$TMP/t10-verify-shape.out" 2>&1
  rc=$?
  set -e
  if [ "$rc" -eq 1 ] && grep -qF "$NEEDLE10" "$TMP/t10-verify-shape.out" \
    && ! grep -qF 'TypeError' "$TMP/t10-verify-shape.out"; then
    pass=$((pass+1)); echo "ok: verify --pi rejects a top-level $t10_shape settings.json with a clear message, no TypeError"
  else
    fail=$((fail+1)); echo "FAIL: verify --pi on top-level $t10_shape settings.json (rc=$rc)"; cat "$TMP/t10-verify-shape.out"
  fi
done
printf '%s\n' '{}' > "$TMP/.pi/agent/settings.json"
run install --pi >/dev/null

# RED DRIVER: a fixture repo whose pi/settings.example.json is a top-level
# array must produce a clear error naming the EXAMPLE file, not the live one.
# Copied-script fixture technique, as used for Sweep-05 Task 9: ROOT derives
# from the script's own location, so the copy sees the fixture's example
# instead of the repo's. install_pi needs pi/web-search.example.json,
# shared/agents/GLOBAL.md, and pi/agents/ to reach the merge at all.
T10FR="$TMP/t10-fakeroot"
mkdir -p "$T10FR/scripts" "$T10FR/pi/agents" "$T10FR/shared/agents" "$T10FR/reasonix"
cp "$SCRIPT" "$T10FR/scripts/ai-stack"
printf '%s\n' '# fixture GLOBAL.md' > "$T10FR/shared/agents/GLOBAL.md"
printf '%s\n' '{}' > "$T10FR/pi/web-search.example.json"
printf '%s\n' '[1,2]' > "$T10FR/pi/settings.example.json"
T10FR_HOME="$TMP/t10-fakeroot-home"
mkdir -p "$T10FR_HOME"
set +e
HOME="$T10FR_HOME" "$T10FR/scripts/ai-stack" install --pi > "$TMP/t10-example.out" 2>&1
rc=$?
set -e
if [ "$rc" -ne 0 ] \
  && grep -qF "$T10FR/pi/settings.example.json" "$TMP/t10-example.out" \
  && grep -qF "$NEEDLE10" "$TMP/t10-example.out" \
  && ! grep -qF "$T10FR_HOME/.pi/agent/settings.json" "$TMP/t10-example.out" \
  && ! grep -qF 'TypeError' "$TMP/t10-example.out"; then
  pass=$((pass+1)); echo "ok: install --pi names the EXAMPLE file (not the live one) when settings.example.json is a top-level array"
else
  fail=$((fail+1)); echo "FAIL: install --pi top-level-array example-file guard (rc=$rc)"; cat "$TMP/t10-example.out"
fi
assert "top-level array EXAMPLE settings.example.json detail line says 'found an array, expected an object'" \
  grep -qF 'found an array, expected an object' "$TMP/t10-example.out"
assert "top-level array (example) message carries the EXAMPLE suffix, not the live one" \
  sh -c "grep -qF \"\$1\" \"\$2\" && ! grep -qF \"\$3\" \"\$2\"" _ "$NEEDLE10_EX" "$TMP/t10-example.out" "$NEEDLE10_LIVE"

# --- Sweep-05 Task 10 fix round 1: check_pi_settings (verify) has the SAME
# example-file top-level-array hazard as merge_pi_settings, and was left
# uncovered — a malformed pi/settings.example.json is caught by the guard at
# runtime, but no assertion pinned it, so a future refactor could delete or
# break that guard with nothing objecting. Reuse the T10FR fixture repo (its
# settings.example.json is already [1,2]) with a dedicated fresh HOME whose
# live settings.json/web-search.json are planted directly (not via `install`,
# which would itself fail on this same malformed example) so `verify --pi`
# reaches the settings check instead of failing earlier for an unrelated
# reason (missing/unparseable live file). Without the guard, `Object.keys`
# on the array yields ['0','1'], so the unguarded code confabulates a bogus
# "key 0" missing-key diagnosis instead of naming the real problem — assert
# its absence explicitly, the sharpest discriminator for this guard.
T10FR_VHOME="$TMP/t10-fakeroot-verify-home"
mkdir -p "$T10FR_VHOME/.pi/agent"
printf '%s\n' '{}' > "$T10FR_VHOME/.pi/agent/settings.json"
printf '%s\n' '{}' > "$T10FR_VHOME/.pi/web-search.json"
set +e
HOME="$T10FR_VHOME" "$T10FR/scripts/ai-stack" verify --pi > "$TMP/t10-verify-example.out" 2>&1
rc=$?
set -e
if [ "$rc" -ne 0 ] \
  && grep -qF "$T10FR/pi/settings.example.json" "$TMP/t10-verify-example.out" \
  && grep -qF "$NEEDLE10" "$TMP/t10-verify-example.out" \
  && ! grep -qF "$T10FR_VHOME/.pi/agent/settings.json" "$TMP/t10-verify-example.out" \
  && ! grep -qF 'TypeError' "$TMP/t10-verify-example.out" \
  && ! grep -qF 'key 0' "$TMP/t10-verify-example.out"; then
  pass=$((pass+1)); echo "ok: verify --pi names the EXAMPLE file (not the live one) when settings.example.json is a top-level array"
else
  fail=$((fail+1)); echo "FAIL: verify --pi top-level-array example-file guard (rc=$rc)"; cat "$TMP/t10-verify-example.out"
fi

# The example-side no-write property, pinned directly rather than transitively.
# merge_pi_settings seeds a missing live file with `cp "$PI_SETTINGS_EX"` BEFORE
# the node script runs, so on this path the live file legitimately exists and
# equals the malformed example. What must hold is that the ex-guard fired before
# any FURTHER mutation — i.e. the live file is still byte-equal to the example,
# not a partially merged or reserialized version of it.
assert "top-level-array example: live file left byte-equal to the copied example (no further mutation)" \
  cmp -s "$T10FR_HOME/.pi/agent/settings.json" "$T10FR/pi/settings.example.json"

if [ "$fail" -eq 0 ]; then
  echo "install.test: all $pass assertions passed"
else
  echo "install.test: $fail assertion(s) failed"
  exit 1
fi
