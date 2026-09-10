#!/usr/bin/env sh
# tests/install.test.sh — exercises scripts/ai-stack against a scratch $HOME.
# The real ~/.pi is never touched: every run uses HOME=<tmp>.
# tier: cross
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
# pi stub: shadows any real pi on PATH so package-sync calls are recorded,
# never executed — without it, every drifted-settings install test would drive
# the real pi CLI (network, real installs) inside the sandbox. run() prepends
# stubbin and points the stub's log at $TMP.
mkdir -p "$TMP/stubbin"
printf '#!/bin/sh\necho "$*" >> "${PI_CALLS_LOG:?}"\nexit 0\n' > "$TMP/stubbin/pi"
chmod +x "$TMP/stubbin/pi"
PI_CALLS_LOG="$TMP/pi-calls.log"
: > "$PI_CALLS_LOG"
run() { HOME="$TMP" PI_CALLS_LOG="$PI_CALLS_LOG" PATH="$TMP/stubbin:$PATH" "$SCRIPT" "$@"; }
make_fixture_repo() { # $1 dir  rest = opt-in bundles: skills | pi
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
  # omp tenant: bare install/verify cover all three tenants, so every fixture
  # carries the omp examples. shared/skills exists too — omp verify requires
  # the registered skills path to be a directory on disk.
  mkdir -p "$fxdir/omp/extensions" "$fxdir/shared/skills"
  printf '%s\n' \
    'extensions:' \
    '  - ~/Development/Projects/fiatcode/ai-stack/omp/extensions/ai-memory.ts' \
    '  - ~/Development/Projects/fiatcode/ai-stack/omp/extensions/flow-skills.ts' \
    'skills:' \
    '  customDirectories:' \
    '    - ~/Development/Projects/fiatcode/ai-stack/shared/skills' \
    > "$fxdir/omp/config.example.yml"
  printf '%s\n' '{"mcpServers":{"context7":{"command":"true"}}}' \
    > "$fxdir/omp/mcp.example.json"
  for fxbundle in "$@"; do
    case "$fxbundle" in
      skills)
        mkdir -p "$fxdir/shared/skills"
        ;;
      pi)
        mkdir -p "$fxdir/pi/agents"
        printf '{}\n' > "$fxdir/pi/web-search.example.json"
        printf '%s\n' '{"workflowsEnabled":false}' > "$fxdir/pi/subagents.example.json"
        ;;
      claude)
        mkdir -p "$fxdir/claude/marketplace/.claude-plugin" \
                 "$fxdir/claude/marketplace/plugins/demo/.claude-plugin" \
                 "$fxdir/claude/marketplace/plugins/demo/skills" \
                 "$fxdir/shared/skills/demo-skill"
        printf '%s\n' \
          '{"name":"fixture","plugins":[{"name":"demo","source":"./plugins/demo"}]}' \
          > "$fxdir/claude/marketplace/.claude-plugin/marketplace.json"
        printf '%s\n' '{"name":"demo"}' \
          > "$fxdir/claude/marketplace/plugins/demo/.claude-plugin/plugin.json"
        printf 'demo\n' > "$fxdir/shared/skills/demo-skill/SKILL.md"
        # Five levels up from plugins/demo/skills/ reaches the fixture root —
        # the same depth the real weft plugin's skill symlinks use.
        ln -s ../../../../../shared/skills/demo-skill \
              "$fxdir/claude/marketplace/plugins/demo/skills/demo-skill"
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
assert "dry-run creates nothing" sh -c "test ! -e \"$TMP/.pi\""
run install
assert "AGENTS.md is a symlink to GLOBAL.md" sh -c "test -L \"$TMP/.pi/agent/AGENTS.md\" && [ \"\$(readlink -f \"$TMP/.pi/agent/AGENTS.md\")\" = \"$ROOT/shared/agents/GLOBAL.md\" ]"
assert "agents/ symlinks to pi/agents" sh -c "test -L \"$TMP/.pi/agent/agents\" && [ \"\$(readlink -f \"$TMP/.pi/agent/agents\")\" = \"$ROOT/pi/agents\" ]"
expect_rc 0 "verify green after install" run verify --pi

# --- Task 2: settings merge + web-search ---
printf '%s\n' '{"defaultProvider":"deepseek","packages":["npm:pi-lens"]}' > "$TMP/.pi/agent/settings.json"
run install
expect_rc 0 "merge adds example keys and entries, keeps personal key; live-only package dropped (example is the package source of truth)" \
  node -e '
const fs = require("fs");
const s = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
const ex = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const miss = [];
if (s.defaultProvider !== "deepseek") miss.push("defaultProvider overwritten");
if ((s.packages || []).some(e => e.includes("pi-lens"))) miss.push("live-only pi-lens kept");
const livePkgs = (s.packages || []).map(e => e.split("/").pop()).sort();
const exPkgs = (ex.packages || []).map(e => e.split("/").pop()).sort();
if (JSON.stringify(livePkgs) !== JSON.stringify(exPkgs)) miss.push("packages not exact-synced: " + JSON.stringify(livePkgs));
for (const k of ["extensions","skills"]) {
  const have = new Set((s[k] || []).map(e => e.split("/").pop()));
  for (const e of (ex[k] || [])) if (!have.has(e.split("/").pop())) miss.push(k + ": " + e);
}
if (miss.length) { console.error(miss.join("\n")); process.exit(1); }
' "$TMP/.pi/agent/settings.json" "$ROOT/pi/settings.example.json"
assert "package sync ran pi remove for the live-only package" \
  sh -c "grep -qF 'remove npm:pi-lens --no-approve' \"$TMP/pi-calls.log\""
assert "package sync ran pi install for a missing example package" \
  sh -c "grep -qF 'install npm:pi-ollama-cloud --no-approve' \"$TMP/pi-calls.log\""
printf '%s\n' '{"extensions":["~/Development/Projects/fiatcode/ai-stack/pi/extensions/ai-memory.ts"]}' > "$TMP/.pi/agent/settings.json"
run install
assert "stale ~/… extension entry normalized to derived root" \
  grep -q "$ROOT/pi/extensions/ai-memory.ts" "$TMP/.pi/agent/settings.json"
assert "stale ~/… form removed" \
  sh -c "! grep -q '~/Development/Projects/fiatcode/ai-stack' \"$TMP/.pi/agent/settings.json\""
expect_rc 0 "verify green after merge" run verify --pi
printf '%s\n' '{"workflow":"summary-review"}' > "$TMP/.pi/web-search.json"
run install
assert "web-search.json left as-is when differing" \
  sh -c "grep -q summary-review \"$TMP/.pi/web-search.json\""
expect_rc 0 "verify tolerates differing web-search.json (warning only)" run verify --pi

# --- Sweep-06 Task 1: subagents.example.json copy semantics (web-search twin) ---
assert "subagents.json copied on install" \
  cmp -s "$TMP/.pi/agent/subagents.json" "$ROOT/pi/subagents.example.json"
printf '%s\n' '{"workflowsEnabled":true}' > "$TMP/.pi/agent/subagents.json"
run install --pi
assert "subagents.json left as-is when differing" \
  sh -c "grep -qF '{\"workflowsEnabled\":true}' \"$TMP/.pi/agent/subagents.json\""
expect_rc 0 "verify tolerates differing subagents.json (warning only)" run verify --pi
rm -f "$TMP/.pi/agent/subagents.json"
expect_rc 1 "verify fails when subagents.json missing" run verify --pi
run install --pi
assert "subagents.json restored by install" \
  cmp -s "$TMP/.pi/agent/subagents.json" "$ROOT/pi/subagents.example.json"

# --- Sweep-06 Task 2: package sync degrades gracefully without the pi CLI ---
# PATH gives node (so need_node passes and the merge runs) but no pi: the
# merge still pins settings.json to the example list, and the sync reports its
# skip instead of failing the whole install. NOPI_FAKEBIN mirrors the FAKEBIN
# scaffold used by the node-guard tests below, plus a node symlink — FAKEBIN
# itself is deliberately node-less and is only defined later in the file.
NOPI_HOME="$TMP/nopi-home"
mkdir -p "$NOPI_HOME/.pi/agent" "$TMP/nodebin" "$TMP/nopi-fakebin"
ln -s "$(command -v node)" "$TMP/nodebin/node"
for t in sh dirname mkdir ln cp cmp cat readlink awk; do
  ln -s "$(command -v "$t")" "$TMP/nopi-fakebin/$t"
done
printf '%s\n' '{"packages":["npm:gone-package"]}' > "$NOPI_HOME/.pi/agent/settings.json"
: > "$TMP/pi-calls.log"
set +e
HOME="$NOPI_HOME" PI_CALLS_LOG="$TMP/pi-calls.log" PATH="$TMP/nodebin:$TMP/nopi-fakebin" \
  "$SCRIPT" install --pi > "$TMP/nopi.out" 2>&1
rc=$?
set -e
if [ "$rc" -eq 0 ] \
  && grep -q 'package sync skipped' "$TMP/nopi.out" \
  && ! [ -s "$TMP/pi-calls.log" ]; then
  pass=$((pass+1)); echo "ok: install --pi without pi CLI skips sync, still exits 0"
else
  fail=$((fail+1)); echo "FAIL: install --pi without pi CLI (rc=$rc)"; cat "$TMP/nopi.out"
fi
assert "CLI-less install still pins settings.json packages to the example" \
  sh -c "! grep -qF 'npm:gone-package' \"$NOPI_HOME/.pi/agent/settings.json\""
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

# --- Sweep 01 Task 1: single-harness install exit codes ---
expect_rc 0 "install --pi exits 0" run install --pi
expect_rc 0 "install with no tenant flag exits 0" run install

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
# `mktemp`/`rm` are absent because the script no longer has a scratch-dir path
# at all (it went with the reasonix rendering). The other entries are listed
# defensively, not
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

# --- Reasonix-drop successor: the same existence gate, on the pi path.
# Sweep 10 closed this hole for reasonix's config.toml. Pi registers the very
# same shared/skills directory through settings.json's `skills` array, and
# check_pi_settings only text-matches entries — so the identical false all-clear
# was reachable through pi the whole time, and became the ONLY reachable one
# once reasonix was dropped. The fixture omits the `skills` bundle, so
# shared/skills is absent while settings.json still registers it.
# The fixture needs the skills dir ABSENT for the gate below — the omp fixture
# files added to the common core create it, so drop it explicitly.
PIMISS_HOME="$TMP/pimiss-home"
PIMISS_REPO="$PIMISS_HOME/repo"
make_fixture_repo "$PIMISS_REPO" pi
rmdir "$PIMISS_REPO/shared/skills"
printf '%s\n' "{\"skills\":[\"$PIMISS_REPO/shared/skills\"]}" \
  > "$PIMISS_REPO/pi/settings.example.json"
HOME="$PIMISS_HOME" "$PIMISS_REPO/scripts/ai-stack" install --pi >/dev/null
expect_rc 1 "pi: registered skills path that does not exist is rejected" \
  env HOME="$PIMISS_HOME" "$PIMISS_REPO/scripts/ai-stack" verify --pi
mkdir -p "$PIMISS_REPO/shared/skills"
expect_rc 0 "pi: same settings.json passes once the registered path exists" \
  env HOME="$PIMISS_HOME" "$PIMISS_REPO/scripts/ai-stack" verify --pi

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
mkdir -p "$T9FR/scripts" "$T9FR/pi/agents" "$T9FR/shared/agents"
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
mkdir -p "$T10FR/scripts" "$T10FR/pi/agents" "$T10FR/shared/agents"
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

# --- Claude tenant: argument surface --------------------------------------
# --claude and --all must parse. Asserted through OUTPUT rather than exit
# status: on a scratch $HOME the CLAUDE.md check legitimately fails, so rc 1 is
# the correct answer here and proves nothing about parsing. A named check in
# the output proves the tenant actually ran.
run verify --claude > "$TMP/claude-verify.out" 2>&1 || true
assert "verify --claude runs the marketplace symlink check" \
  grep -q 'marketplace symlink resolves' "$TMP/claude-verify.out"
assert "verify --claude runs the manifest check" \
  grep -q 'marketplace.json agrees' "$TMP/claude-verify.out"
run verify --all > "$TMP/all-verify.out" 2>&1 || true
assert "verify --all runs the pi checks too" \
  grep -q 'pi AGENTS.md' "$TMP/all-verify.out"
assert "verify --all runs the claude checks too" \
  grep -q 'marketplace symlink resolves' "$TMP/all-verify.out"
expect_rc 2 "verify rejects an unknown tenant" run verify --nosuchtenant

# --- Claude tenant: dangling plugin symlink ------------------------------
# A dangling plugin skill symlink loads zero skills while marketplace.json and
# the directory listing both still look right. Claude-side twin of the pi
# missing-skills-path gate, so it gets the same fixture treatment.
CLFR="$TMP/repo-claude"; CLFR_HOME="$TMP/home-claude"
make_fixture_repo "$CLFR" claude
# Satisfy the CLAUDE.md check by hand. Without this the fixture exits 1 for a
# reason unrelated to the marketplace, and EVERY expect_rc 1 below would pass
# vacuously — green whether or not the gate under test works. install --claude
# would do this, but it does not exist until Task 4, and a symlink needs no
# installer.
mkdir -p "$CLFR_HOME/.claude"
ln -s "$CLFR/shared/agents/GLOBAL.md" "$CLFR_HOME/.claude/CLAUDE.md"
clverify() { env HOME="$CLFR_HOME" "$CLFR/scripts/ai-stack" verify --claude; }

# Baseline FIRST: a healthy fixture must be fully green, or nothing below
# distinguishes "the gate fired" from "the fixture was broken all along".
expect_rc 0 "claude fixture: a healthy marketplace verifies clean" clverify

ln -sfn ../../../../../shared/skills/gone \
        "$CLFR/claude/marketplace/plugins/demo/skills/demo-skill"
expect_rc 1 "claude fixture: dangling plugin symlink is rejected" clverify
clverify > "$TMP/claude-dangling.out" 2>&1 || true
assert "claude fixture: the failure names the broken link" \
  grep -q 'demo/skills/demo-skill' "$TMP/claude-dangling.out"
ln -sfn ../../../../../shared/skills/demo-skill \
        "$CLFR/claude/marketplace/plugins/demo/skills/demo-skill"
expect_rc 0 "claude fixture: green again once the symlink is restored" clverify

# --- Claude tenant: manifest drift, both directions ----------------------
mkdir -p "$CLFR/claude/marketplace/plugins/unlisted"
expect_rc 1 "claude fixture: a plugin directory absent from the manifest is rejected" \
  clverify
clverify > "$TMP/claude-unlisted.out" 2>&1 || true
assert "claude fixture: the failure names the unlisted directory" \
  grep -q 'unlisted' "$TMP/claude-unlisted.out"
rmdir "$CLFR/claude/marketplace/plugins/unlisted"
expect_rc 0 "claude fixture: green again once the stray directory is gone" clverify

mv "$CLFR/claude/marketplace/plugins/demo/.claude-plugin" "$TMP/demo-manifest"
expect_rc 1 "claude fixture: a listed plugin with no plugin.json is rejected" clverify
mv "$TMP/demo-manifest" "$CLFR/claude/marketplace/plugins/demo/.claude-plugin"
expect_rc 0 "claude fixture: green again once plugin.json is back" clverify

# --- install --claude ------------------------------------------------------
# Clear the scratch dir first: the earlier bare `run install` now covers BOTH
# tenants (that is the deliberate behaviour change), so $TMP/.claude already
# exists by this point and the writes-nothing assertion below would be testing
# the earlier install rather than this dry-run.
rm -rf "$TMP/.claude"
# Dry-run must name what it would do and write nothing.
run install --claude --dry-run > "$TMP/claude-dry.out" 2>&1
assert "install --claude --dry-run names the CLAUDE.md symlink" \
  grep -q "$TMP/.claude/CLAUDE.md" "$TMP/claude-dry.out"
assert "install --claude --dry-run writes nothing" \
  sh -c "test ! -e \"$TMP/.claude\""
# The /plugin steps only Claude Code can perform must be PRINTED, not skipped.
# A tenant that half-installs and reports success is the failure this whole
# change exists to remove.
assert "install --claude prints the /plugin instructions" \
  grep -q '/plugin marketplace add' "$TMP/claude-dry.out"
assert "install --claude prints the flow plugin install step" \
  grep -q '/plugin install flow@fiatcode' "$TMP/claude-dry.out"

# A real install creates exactly one thing, and it is a symlink to GLOBAL.md.
expect_rc 0 "install --claude exits 0" run install --claude
assert "CLAUDE.md is a symlink to GLOBAL.md" \
  sh -c "test -L \"$TMP/.claude/CLAUDE.md\" && \
         [ \"\$(readlink -f \"$TMP/.claude/CLAUDE.md\")\" = \"$ROOT/shared/agents/GLOBAL.md\" ]"
# link() heals a dangling symlink rather than failing, same as the pi path.
ln -sfn /nonexistent/GLOBAL.md "$TMP/.claude/CLAUDE.md"
expect_rc 0 "install heals a dangling CLAUDE.md symlink" run install --claude
assert "healed CLAUDE.md points at the repo GLOBAL.md" \
  sh -c "[ \"\$(readlink -f \"$TMP/.claude/CLAUDE.md\")\" = \"$ROOT/shared/agents/GLOBAL.md\" ]"
# ...and refuses to clobber a real file, rather than destroying it silently.
rm -f "$TMP/.claude/CLAUDE.md"
printf 'hand written\n' > "$TMP/.claude/CLAUDE.md"
expect_rc 1 "install refuses to clobber a real CLAUDE.md file" run install --claude
assert "the hand-written CLAUDE.md is untouched" \
  grep -q 'hand written' "$TMP/.claude/CLAUDE.md"
rm -f "$TMP/.claude/CLAUDE.md"

# --- bare install/verify now cover BOTH tenants --------------------------
# The end-to-end assertion Task 3 could not make: with install covering both
# tenants, a bare verify must be green for both. That is the whole point — a
# bare verify covering half the deployment was the defect.
expect_rc 0 "bare install exits 0" run install
expect_rc 0 "bare verify is green for all tenants after a bare install" run verify
run verify > "$TMP/both-verify.out" 2>&1
assert "bare verify reports pi checks" grep -q 'pi AGENTS.md' "$TMP/both-verify.out"
assert "bare verify reports claude checks" \
  grep -q 'claude CLAUDE.md' "$TMP/both-verify.out"
assert "bare verify reports omp checks" \
  grep -q 'omp AGENTS.md' "$TMP/both-verify.out"

# --- omp tenant -----------------------------------------------------------
# install seeds a MISSING config.yml from the example and NEVER rewrites an
# existing one (it carries personal keys); a managed entry missing from an
# existing file is reported as an instruction, not written. verify accepts the
# ~ spelling from the example or this checkout's absolute path — but not a
# wrong-checkout path, which a loose ai-stack/... tail match would bless.
OMFR="$TMP/repo-omp"; OMHOME="$TMP/home-omp"
make_fixture_repo "$OMFR"
omrun() { HOME="$OMHOME" PATH="$TMP/stubbin:$PATH" "$OMFR/scripts/ai-stack" "$@"; }

omrun install --omp --dry-run > "$TMP/omp-dry.out" 2>&1
assert "install --omp --dry-run names the AGENTS.md symlink" \
  grep -q "$OMHOME/.omp/agent/AGENTS.md" "$TMP/omp-dry.out"
assert "install --omp --dry-run writes nothing" \
  sh -c "test ! -e '$OMHOME/.omp'"

expect_rc 0 "install --omp exits 0" omrun install --omp
assert "omp AGENTS.md is a symlink to GLOBAL.md" \
  sh -c "test -L '$OMHOME/.omp/agent/AGENTS.md' && \
         [ \"\$(readlink -f '$OMHOME/.omp/agent/AGENTS.md')\" = '$OMFR/shared/agents/GLOBAL.md' ]"
assert "omp config.yml seeded from the example" \
  cmp -s "$OMHOME/.omp/agent/config.yml" "$OMFR/omp/config.example.yml"
expect_rc 0 "verify --omp green after seed install" omrun verify --omp

# An existing config.yml is sacred: personal keys stay, and a missing managed
# entry is PRINTED as an instruction rather than written. A wrong-checkout
# registration must NOT satisfy the check.
printf '%s\n' \
  'modelRoles:' \
  '  default: ollama-cloud/glm-5.3' \
  'extensions:' \
  '  - /opt/other-checkout/ai-stack/omp/extensions/ai-memory.ts' \
  > "$OMHOME/.omp/agent/config.yml"
omrun install --omp > "$TMP/omp-merge.out" 2>&1
assert "install --omp leaves a personal config.yml untouched" \
  grep -q 'modelRoles' "$OMHOME/.omp/agent/config.yml"
assert "install --omp reports the missing managed entry" \
  grep -q 'flow-skills.ts' "$TMP/omp-merge.out"
assert "install --omp does not treat a wrong-checkout path as registered" \
  grep -q 'add to' "$TMP/omp-merge.out"
expect_rc 1 "verify --omp fails while a managed entry is missing" omrun verify --omp
omrun verify --omp > "$TMP/omp-verify.out" 2>&1 || true
assert "verify --omp names the missing entry" \
  grep -q 'flow-skills.ts' "$TMP/omp-verify.out"

# Both accepted spellings satisfy the same check: this checkout's absolute
# path, and the ~ spelling from the example.
printf '%s\n' \
  'extensions:' \
  "  - $OMFR/omp/extensions/ai-memory.ts" \
  '  - ~/Development/Projects/fiatcode/ai-stack/omp/extensions/flow-skills.ts' \
  'skills:' \
  '  customDirectories:' \
  "    - $OMFR/shared/skills" \
  > "$OMHOME/.omp/agent/config.yml"
expect_rc 0 "verify --omp accepts absolute and ~ spellings" omrun verify --omp

# mcp.json is a copy-by-hand file carrying the personal API key: its absence is
# a warning, its presence is only checked for parse + context7 presence.
printf 'not json at all\n' > "$OMHOME/.omp/agent/mcp.json"
expect_rc 1 "verify --omp fails on an unparseable mcp.json" omrun verify --omp
printf '%s\n' '{"mcpServers":{"other":{}}}' > "$OMHOME/.omp/agent/mcp.json"
expect_rc 1 "verify --omp fails when mcp.json lacks context7" omrun verify --omp
rm -f "$OMHOME/.omp/agent/mcp.json"
expect_rc 0 "verify --omp green without mcp.json (warn only)" omrun verify --omp

if [ "$fail" -eq 0 ]; then
  echo "install.test: all $pass assertions passed"
else
  echo "install.test: $fail assertion(s) failed"
  exit 1
fi
