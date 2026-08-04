# ai-stack install+verify script — Implementation Plan

> Execute with flow-executing-plans, task by task.

## Progress

- [x] Task 1: CLI skeleton — `58393f7`, reviewer APPROVED (2 Minor, see bottom)
- [x] Task 2: pi settings union merge + web-search config — `e309e40` + fix `1c0ff67` (reviewer Important: stale-path dedup, fixed + re-reviewed APPROVED)
- [x] Task 3: reasonix three managed copies — `f9a197b`, reviewer APPROVED (0 findings)
- [x] Task 4: config.toml verify + boot note — `91ff7e6` + fix `8afb5b9` (test-order coupling + suite exit guard, re-reviewed APPROVED)
- [x] Task 5: docs — `f4b3eab`, reviewer APPROVED (1 Minor: README "both symlinks" overclaim + Claude symlink doc gap, fix in final round)
- [x] Final whole-branch review + flow-finishing — final review APPROVED (1 Important: README overclaim, 1 Minor: unused die(), 1 Informational: user-commit settings.json hardcoded path); fixes in `a31b023`, re-review APPROVED, 0 residual

**Goal:** one idempotent `scripts/ai-stack` CLI that installs and verifies the ai-stack deployment into the pi and reasonix harness config dirs, replacing the manual symlink/copy steps.
**Spec:** `docs/superpowers/specs/2026-08-04-ai-stack-install-verify-script-design.md`

## Global constraints

- Repo root is derived from the script's own location: `HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)`, `ROOT=$(CDPATH= cd -- "$HERE/.." && pwd)`. Never hardcode `~/Development/Projects/fiatcode/ai-stack`.
- POSIX `sh`, `set -eu`. Only external dep: `node` (settings merge + settings verify). Linux/GNU only (`readlink -f`).
- Pi doctrine/agents are **symlinks** (`ln -sfn`, the `-n` is mandatory); reasonix instruction files are **managed copies** (never symlinks — symlink-escape guard).
- `~/.reasonix/config.toml` is never written by install — verify-only, with the exact fix line printed.
- `~/.pi/web-search.json` is copied only when missing; a differing present file is never clobbered (pi's `/curator` rewrites it).
- Path normalization: any `~/…/ai-stack/…` entry is rewritten to the derived `$ROOT` form via `p.replace(/^~\/[^]*?\/ai-stack(?=\/|$)/, root)` (JS). This is HOME-independent, so verify works under a scratch `$HOME` in tests and tolerates both `~/…` and absolute forms in real files.
- Tests run the real script against a scratch `$HOME` (`HOME="$TMP" "$SCRIPT" …`) — the real `~/.pi` / `~/.reasonix` are never touched.
- TDD per task: append test → run (red) → implement → run (green) → commit (Conventional Commits, scope `ai-stack`).
- The test file `tests/install.test.sh` grows cumulatively; each task runs the whole file.
- Docs live in `docs/superpowers/{specs,plans}/` per repo convention (not `docs/flow/`).

---

## Task 1: CLI skeleton — dispatch, flags, verify framework, pi symlinks

**Files:**
- `scripts/ai-stack` (create, `chmod +x`)
- `tests/install.test.sh` (create)
- `tests/run.sh` (modify — wire the new suite)

**Write the failing test** — append to `tests/install.test.sh` (the whole file; helpers first, then Task 1 block):

```sh
#!/usr/bin/env sh
# tests/install.test.sh — exercises scripts/ai-stack against a scratch $HOME.
# The real ~/.pi and ~/.reasonix are never touched: every run uses HOME=<tmp>.
set -eu
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ROOT=$(CDPATH= cd -- "$HERE/.." && pwd)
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

# --- Task 1: skeleton ---
expect_rc 2 "no subcommand exits 2" run
expect_rc 2 "unknown subcommand exits 2" run bogus
expect_rc 2 "verify --dry-run rejected" run verify --dry-run
expect_rc 1 "verify on empty HOME fails" run verify
run install --dry-run
assert "dry-run creates nothing" sh -c "test ! -e \"$TMP/.pi\" && test ! -e \"$TMP/.reasonix\""
run install
assert "AGENTS.md is a symlink to GLOBAL.md" sh -c "test -L \"$TMP/.pi/agent/AGENTS.md\" && [ \"\$(readlink -f \"$TMP/.pi/agent/AGENTS.md\")\" = \"$ROOT/shared/agents/GLOBAL.md\" ]"
assert "agents/ symlinks to pi/agents" sh -c "test -L \"$TMP/.pi/agent/agents\" && [ \"\$(readlink -f \"$TMP/.pi/agent/agents\")\" = \"$ROOT/pi/agents\" ]"
expect_rc 0 "verify green after install" run verify
```

**Run it, confirm it fails:** `sh tests/install.test.sh` — fails: `scripts/ai-stack` does not exist.

**Write the minimal implementation** — `scripts/ai-stack`:

```sh
#!/usr/bin/env sh
# ai-stack — install/verify the ai-stack deployment into the pi and reasonix
# harness config dirs. Idempotent and re-runnable. Linux (GNU readlink -f).
# Repo root is derived from this script's location, so the checkout may move.
#
#   scripts/ai-stack install [--pi|--reasonix] [--dry-run]
#   scripts/ai-stack verify  [--pi|--reasonix]
set -eu

HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ROOT=$(CDPATH= cd -- "$HERE/.." && pwd)

PI_DIR="$HOME/.pi/agent"
PI_WEB_DIR="$HOME/.pi"
RX_DIR="$HOME/.reasonix"

GLOBAL_MD="$ROOT/shared/agents/GLOBAL.md"
PI_AGENTS_SRC="$ROOT/pi/agents"
PI_SETTINGS_EX="$ROOT/pi/settings.example.json"
PI_WEB_EX="$ROOT/pi/web-search.example.json"
RX_REASONIX_MD="$ROOT/reasonix/REASONIX.md"
RX_SETTINGS_EX="$ROOT/reasonix/settings.example.json"
RX_CONFIG="$RX_DIR/config.toml"

info() { printf '%s\n' "$*"; }
die()  { printf 'error: %s\n' "$*" >&2; exit 1; }
badusage() { printf 'error: %s\n' "$*" >&2; usage >&2; exit 2; }

usage() {
  cat <<'EOF'
usage: ai-stack {install|verify} [--pi|--reasonix] [--dry-run]

  install    symlink/copy/merge the repo into the harness config dirs (idempotent)
  verify     check the deployment matches the repo; exit 1 on any failure
  --pi       only the pi harness (~/.pi)
  --reasonix only the reasonix harness (~/.reasonix)
  --dry-run  install only: print what would be done without writing
EOF
}

install_pi() {
  dry=$1
  if [ "$dry" = 1 ]; then
    info "mkdir -p $PI_DIR"
    info "ln -sfn $GLOBAL_MD $PI_DIR/AGENTS.md"
    info "ln -sfn $PI_AGENTS_SRC $PI_DIR/agents"
  else
    mkdir -p "$PI_DIR"
    ln -sfn "$GLOBAL_MD" "$PI_DIR/AGENTS.md"
    ln -sfn "$PI_AGENTS_SRC" "$PI_DIR/agents"
    info "linked $PI_DIR/AGENTS.md -> shared/agents/GLOBAL.md"
    info "linked $PI_DIR/agents -> pi/agents"
  fi
}

install_reasonix() {
  dry=$1
  # Task 3 adds the three managed copies here.
  :
}

CHECKS=0; FAILS=0
ok()  { CHECKS=$((CHECKS+1)); printf '  ok:   %s\n' "$*"; }
fail() { CHECKS=$((CHECKS+1)); FAILS=$((FAILS+1)); printf '  FAIL: %s\n' "$*"; }
warncheck() { CHECKS=$((CHECKS+1)); printf '  warn: %s\n' "$*"; }

check_symlink() { # $1 label  $2 link  $3 expected resolved target
  if [ -L "$2" ]; then
    real=$(readlink -f "$2" 2>/dev/null || true)
    if [ "$real" = "$3" ]; then ok "$1"; else fail "$1 (points at ${real:-<broken>}, want $3)"; fi
  else
    fail "$1 ($2 is not a symlink)"
  fi
}

verify_pi() {
  check_symlink "pi AGENTS.md -> shared/agents/GLOBAL.md" "$PI_DIR/AGENTS.md" "$GLOBAL_MD"
  check_symlink "pi agents/ -> pi/agents" "$PI_DIR/agents" "$PI_AGENTS_SRC"
}

verify_reasonix() {
  # Task 3 adds the three byte-identity checks here.
  :
}

verify() {
  CHECKS=0; FAILS=0
  [ "$PI" = 1 ] && verify_pi
  [ "$RX" = 1 ] && verify_reasonix
  printf '%s checks, %s failed\n' "$CHECKS" "$FAILS"
  [ "$FAILS" -eq 0 ]
}

MODE=""; PI=0; RX=0; DRY=0
for arg in "$@"; do
  case "$arg" in
    install) MODE=install ;;
    verify)  MODE=verify ;;
    --pi) PI=1 ;;
    --reasonix) RX=1 ;;
    --dry-run) DRY=1 ;;
    *) badusage "unknown argument: $arg" ;;
  esac
done
[ -n "$MODE" ] || badusage "no subcommand given"
if [ "$MODE" = verify ] && [ "$DRY" = 1 ]; then badusage "--dry-run applies to install only"; fi
[ "$PI" = 0 ] && [ "$RX" = 0 ] && { PI=1; RX=1; }
case "$MODE" in
  install)
    [ "$PI" = 1 ] && install_pi "$DRY"
    [ "$RX" = 1 ] && install_reasonix "$DRY"
    ;;
  verify)
    verify
    ;;
esac
```

Wire into `tests/run.sh` — add after `shared-skills-config.test.sh`:

```sh
printf '\n'
sh "$HERE/install.test.sh"
```

**Run the tests, confirm they pass:** `sh tests/install.test.sh` — all Task 1 assertions green (`chmod +x scripts/ai-stack` first).

**Commit:**

```sh
git add scripts/ai-stack tests/install.test.sh tests/run.sh
git commit -m "feat(ai-stack): scaffold install/verify CLI with scratch-HOME tests"
```

---

## Task 2: pi settings union merge + web-search config

**Files:**
- `scripts/ai-stack` (modify)
- `tests/install.test.sh` (append)

**Write the failing test** — append to `tests/install.test.sh`:

```sh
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
```

Note: this block runs *before* a fresh `run install` for the normalization checks — the plant after the first `expect_rc` overwrites `settings.json`, then `run install` re-merges.

**Run it, confirm it fails:** `sh tests/install.test.sh` — the merge assertions fail (install does not merge yet; the planted settings.json is not replaced because `merge_pi_settings` does not exist).

**Write the minimal implementation** — extend `scripts/ai-stack`. Add after `install_reasonix`:

```sh
merge_pi_settings() {
  # Non-destructive union: add missing top-level keys and array entries; keep
  # every personal key and live-only entry; normalize path entries to ROOT.
  if [ ! -f "$PI_DIR/settings.json" ]; then cp "$PI_SETTINGS_EX" "$PI_DIR/settings.json"; fi
  node - "$PI_SETTINGS_EX" "$PI_DIR/settings.json" "$ROOT" <<'JS'
const fs = require('fs');
const [exPath, livePath, root] = process.argv.slice(2);
const ex = JSON.parse(fs.readFileSync(exPath, 'utf8'));
let live;
try { live = JSON.parse(fs.readFileSync(livePath, 'utf8')); }
catch { live = {}; }
const atRoot = p => p.replace(/^~\/[^]*?\/ai-stack(?=\/|$)/, root);
const base = p => p.split('/').pop();
for (const key of ['extensions', 'skills', 'packages']) {
  const exArr = (ex[key] || []).map(atRoot);
  const byBase = new Map(exArr.map(e => [base(e), e]));
  const liveArr = live[key] || [];
  const seen = new Set(liveArr.map(atRoot));
  const out = liveArr.map(e => {
    const c = atRoot(e);
    return byBase.has(base(c)) ? byBase.get(base(c)) : c;
  });
  for (const e of exArr) if (!seen.has(e)) { out.push(e); seen.add(e); }
  live[key] = out;
}
for (const k of Object.keys(ex)) if (!(k in live)) live[k] = ex[k];
fs.writeFileSync(livePath, JSON.stringify(live, null, 2) + '\n');
JS
}
```

Replace `install_pi` with:

```sh
install_pi() {
  dry=$1
  if [ "$dry" = 1 ]; then
    info "mkdir -p $PI_DIR"
    info "ln -sfn $GLOBAL_MD $PI_DIR/AGENTS.md"
    info "ln -sfn $PI_AGENTS_SRC $PI_DIR/agents"
    info "merge $PI_SETTINGS_EX into $PI_DIR/settings.json (non-destructive union)"
  else
    mkdir -p "$PI_DIR"
    ln -sfn "$GLOBAL_MD" "$PI_DIR/AGENTS.md"
    ln -sfn "$PI_AGENTS_SRC" "$PI_DIR/agents"
    info "linked $PI_DIR/AGENTS.md -> shared/agents/GLOBAL.md"
    info "linked $PI_DIR/agents -> pi/agents"
    merge_pi_settings
    info "merged $PI_DIR/settings.json (union)"
  fi
  if [ ! -e "$PI_WEB_DIR/web-search.json" ]; then
    if [ "$dry" = 1 ]; then
      info "cp $PI_WEB_EX $PI_WEB_DIR/web-search.json"
    else
      cp "$PI_WEB_EX" "$PI_WEB_DIR/web-search.json"
      info "copied $PI_WEB_DIR/web-search.json"
    fi
  elif cmp -s "$PI_WEB_DIR/web-search.json" "$PI_WEB_EX"; then
    info "web-search.json up-to-date"
  else
    info "left $PI_WEB_DIR/web-search.json as-is (differs from example — pi's /curator may have rewritten it; not clobbered)"
  fi
}
```

Add the two verify checks after `check_symlink`:

```sh
check_pi_settings() {
  if node - "$PI_SETTINGS_EX" "$PI_DIR/settings.json" "$ROOT" <<'JS'
const fs = require('fs');
const [exPath, livePath, root] = process.argv.slice(2);
const ex = JSON.parse(fs.readFileSync(exPath, 'utf8'));
let live;
try { live = JSON.parse(fs.readFileSync(livePath, 'utf8')); }
catch { console.error('  (settings.json missing or invalid)'); process.exit(1); }
const atRoot = p => p.replace(/^~\/[^]*?\/ai-stack(?=\/|$)/, root);
const missing = [];
for (const k of Object.keys(ex)) if (!(k in live)) missing.push('key ' + k);
for (const key of ['extensions', 'skills', 'packages']) {
  const want = new Set((ex[key] || []).map(atRoot));
  for (const e of (live[key] || [])) want.delete(atRoot(e));
  for (const w of want) missing.push(key + ': ' + w);
}
if (missing.length) {
  console.error('  missing from settings.json:');
  for (const m of missing) console.error('    ' + m);
  process.exit(1);
}
JS
  then ok "pi settings.json has every example key and entry"; else fail "pi settings.json missing example content"; fi
}

check_pi_websearch() {
  if [ -f "$PI_WEB_DIR/web-search.json" ]; then
    if cmp -s "$PI_WEB_DIR/web-search.json" "$PI_WEB_EX"; then
      ok "pi web-search.json matches example"
    else
      warncheck "pi web-search.json differs from example (may be a deliberate /curator rewrite)"
    fi
  else
    fail "pi web-search.json missing"
  fi
}
```

Add the two calls to `verify_pi`:

```sh
verify_pi() {
  check_symlink "pi AGENTS.md -> shared/agents/GLOBAL.md" "$PI_DIR/AGENTS.md" "$GLOBAL_MD"
  check_symlink "pi agents/ -> pi/agents" "$PI_DIR/agents" "$PI_AGENTS_SRC"
  check_pi_settings
  check_pi_websearch
}
```

**Run the tests, confirm they pass:** `sh tests/install.test.sh` — Task 2 assertions green.

**Commit:**

```sh
git add scripts/ai-stack tests/install.test.sh
git commit -m "feat(ai-stack): non-destructive union merge for pi settings.json"
```

---

## Task 3: reasonix three managed copies

**Files:**
- `scripts/ai-stack` (modify)
- `tests/install.test.sh` (append)

**Write the failing test** — append to `tests/install.test.sh`:

```sh
# --- Task 3: reasonix copies ---
run install
assert "reasonix REASONIX.md is a copy of reasonix/REASONIX.md" \
  cmp -s "$ROOT/reasonix/REASONIX.md" "$TMP/.reasonix/REASONIX.md"
assert "reasonix settings.json is a copy of settings.example.json" \
  cmp -s "$ROOT/reasonix/settings.example.json" "$TMP/.reasonix/settings.json"
assert "reasonix AGENTS.md is a copy of shared/agents/GLOBAL.md" \
  cmp -s "$ROOT/shared/agents/GLOBAL.md" "$TMP/.reasonix/AGENTS.md"
# The full reasonix deployment includes the config.toml skills registration;
# plant it here so "verify green with reasonix installed" is a true statement.
# (Added in the Task 4 fix round: without it, Task 4's check_rx_config made
# this earlier assertion fail — test-order coupling.)
printf '%s\n' '[skills]' "paths = [\"$ROOT/shared/skills\"]" > "$TMP/.reasonix/config.toml"
expect_rc 0 "verify green with reasonix installed" run verify
printf '%s\n' 'corrupted' > "$TMP/.reasonix/REASONIX.md"
expect_rc 1 "verify fails when reasonix REASONIX.md differs" run verify
run install
assert "install restores corrupted REASONIX.md" \
  cmp -s "$ROOT/reasonix/REASONIX.md" "$TMP/.reasonix/REASONIX.md"
```

**Run it, confirm it fails:** `sh tests/install.test.sh` — the `cmp` assertions fail (install_reasonix is still a stub; `$TMP/.reasonix` has no copies).

**Write the minimal implementation** — replace `install_reasonix` in `scripts/ai-stack`:

```sh
copy_if_differs() { # $1 dry  $2 source  $3 dest
  if [ -f "$3" ] && cmp -s "$2" "$3"; then
    info "up-to-date: $3"
  elif [ "$1" = 1 ]; then
    info "cp $2 $3"
  else
    cp "$2" "$3"
    info "copied $2 -> $3"
  fi
}

install_reasonix() {
  dry=$1
  if [ "$dry" = 1 ]; then
    info "mkdir -p $RX_DIR"
  else
    mkdir -p "$RX_DIR"
  fi
  copy_if_differs "$dry" "$RX_REASONIX_MD" "$RX_DIR/REASONIX.md"
  copy_if_differs "$dry" "$RX_SETTINGS_EX" "$RX_DIR/settings.json"
  copy_if_differs "$dry" "$GLOBAL_MD" "$RX_DIR/AGENTS.md"
}
```

Add `check_copy` and replace `verify_reasonix`:

```sh
check_copy() { # $1 label  $2 source  $3 deployed
  if [ -f "$3" ]; then
    if cmp -s "$2" "$3"; then ok "$1"; else fail "$1 (differs — run install)"; fi
  else
    fail "$1 (missing — run install)"
  fi
}

verify_reasonix() {
  check_copy "reasonix REASONIX.md" "$RX_REASONIX_MD" "$RX_DIR/REASONIX.md"
  check_copy "reasonix settings.json" "$RX_SETTINGS_EX" "$RX_DIR/settings.json"
  check_copy "reasonix AGENTS.md (copy of shared/agents/GLOBAL.md)" "$GLOBAL_MD" "$RX_DIR/AGENTS.md"
}
```

**Run the tests, confirm they pass:** `sh tests/install.test.sh` — Task 3 assertions green.

**Commit:**

```sh
git add scripts/ai-stack tests/install.test.sh
git commit -m "feat(ai-stack): manage reasonix REASONIX.md, settings.json and AGENTS.md copies"
```

---

## Task 4: config.toml verify + boot note

**Files:**
- `scripts/ai-stack` (modify)
- `tests/install.test.sh` (append)

**Write the failing test** — append to `tests/install.test.sh`:

```sh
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
```

**Run it, confirm it fails:** `sh tests/install.test.sh` — without the config check, `verify` exits 0 despite the missing `config.toml`, so the first assertion fails (red).

**Write the minimal implementation** — add `check_rx_config` to `scripts/ai-stack` (after `check_copy`):

```sh
check_rx_config() {
  # Accept both the absolute and the ~/ form of the skills path.
  want1="$ROOT/shared/skills"
  want2="~/$(printf '%s' "$want1" | sed "s#^$HOME/##")"
  if awk -v w1="$want1" -v w2="$want2" '
    /^\[skills\]/ { insec=1; next }
    /^\[/ { insec=0; next }
    insec && /paths[[:space:]]*=/ && (index($0, w1) || index($0, w2)) { found=1 }
    END { exit found ? 0 : 1 }
  ' "$RX_CONFIG" 2>/dev/null; then
    ok "reasonix config.toml [skills].paths registers shared/skills"
  else
    fail "reasonix config.toml missing [skills].paths for shared/skills"
    info "  fix: under a [skills] section in $RX_CONFIG, set:"
    info "  paths = [\"$ROOT/shared/skills\"]"
  fi
}
```

Add the call to `verify_reasonix` and the boot note to `verify`:

```sh
verify_reasonix() {
  check_copy "reasonix REASONIX.md" "$RX_REASONIX_MD" "$RX_DIR/REASONIX.md"
  check_copy "reasonix settings.json" "$RX_SETTINGS_EX" "$RX_DIR/settings.json"
  check_copy "reasonix AGENTS.md (copy of shared/agents/GLOBAL.md)" "$GLOBAL_MD" "$RX_DIR/AGENTS.md"
  check_rx_config
}

verify() {
  CHECKS=0; FAILS=0
  [ "$PI" = 1 ] && verify_pi
  [ "$RX" = 1 ] && verify_reasonix
  if [ "$RX" = 1 ]; then
    info "note: reasonix hooks load at boot — copied settings.json takes effect on next launch"
  fi
  printf '%s checks, %s failed\n' "$CHECKS" "$FAILS"
  [ "$FAILS" -eq 0 ]
}
```

**Run the tests, confirm they pass:** `sh tests/install.test.sh` — Task 4 assertions green.

**Commit:**

```sh
git add scripts/ai-stack tests/install.test.sh
git commit -m "feat(ai-stack): verify reasonix config.toml skills path and print fix"
```

---

## Task 5: docs — point install instructions at the script

**Files:**
- `README.md` (modify)
- `pi/README.md` (modify)

No TDD test for docs; verification is a grep + full suite run.

**Implementation:**

In `README.md`:
- Replace the two `ln -sf …` lines in "Global doctrine" with: "Run `scripts/ai-stack install` to create both symlinks; `scripts/ai-stack verify` checks them."
- In "Shared skills — Pi and Reasonix": no change to the mechanism prose; add one line after the reasonix copy snippet: "The whole deployment (symlinks, managed copies, config merge) is installed by `scripts/ai-stack install` and checked by `scripts/ai-stack verify`."
- In the Reasonix section, replace the two `cp` snippets (REASONIX.md and settings.example.json) with: "Both are installed as managed copies by `scripts/ai-stack install` (re-copy after every edit is then just re-running install)." Add the third copy: "`shared/agents/GLOBAL.md` is also deployed as a managed copy to `~/.reasonix/AGENTS.md` (Reasonix reads it natively every session); the script keeps it in sync too."

In `pi/README.md` "Install" section:
- Replace the "Plus two Pi-specific symlinks" `ln` block with: "Both symlinks, the settings merge and the web-search copy are applied by `scripts/ai-stack install` (idempotent) and checked by `scripts/ai-stack verify`; the raw commands below are the reasoning reference." Keep the two `ln` lines as reference, annotated as applied by the script.

**Verify:**
```sh
grep -n "scripts/ai-stack" README.md pi/README.md
sh tests/run.sh
```

**Commit:**

```sh
git add README.md pi/README.md
git commit -m "docs(ai-stack): point install docs at the script; document reasonix AGENTS.md copy"
```

---

## Plan check against the spec

- §4 script shape (dispatch, flags, derived root, dry-run) → Task 1.
- §5 pi install: two symlinks → Task 1; union merge + web-search copy-if-missing → Task 2.
- §6 reasonix three managed copies (cmp-then-copy) → Task 3; config.toml never touched → Task 4 (verify-only).
- §7 verify checks: pi symlinks → Task 1; pi settings (root-normalized comparison) + web-search warn → Task 2; reasonix byte-identity → Task 3; config.toml + boot note → Task 4.
- §8 error handling (install fail-fast/idempotent, verify aggregate exit 1, usage exit 2) → Task 1 framework, exercised every task.
- §9 testing: scratch-HOME, coverage list (fresh install, idempotence via re-run asserts, personal-key preservation, dry-run, corrupt→fail) → Tasks 1–4; `tests/run.sh` wiring → Task 1.
- §10 docs → Task 5.

No gaps; every spec requirement maps to a task.

## Minor findings (recorded, not looped)

- Task 1 (review `58393f7`): `tests/run.sh` wiring order — `sh install.test.sh`
  before its new `printf '\n'` instead of after; functionally identical, every
  suite still blank-line separated. No action.
- Task 1 (review `58393f7`): `tests/install.test.sh` never exits non-zero on
  failure. **RESOLVED in the Task 4 fix round (1c0ff67+...):** the missing
  config.toml check made a Task 3 assertion fail while `tests/run.sh` still
  exited 0 — silent-failure hazard confirmed live. Added a final
  `if [ "$fail" -eq 0 ] … else exit 1` summary guard.

- Task 5 (review `f4b3eab`): README.md Global doctrine — the replacement
  "Run `scripts/ai-stack install` to create both symlinks" overclaims (the
  script creates only the Pi symlinks, not `~/.claude/CLAUDE.md`), and the old
  `ln -sf … ~/.claude/CLAUDE.md` line was dropped, so nothing documents the
  Claude symlink anymore. Fix in the final round: qualify the sentence and
  restore the Claude symlink as a manual step note.

## Fix rounds

- Task 2 (reviewer Important): `merge_pi_settings` stale-path dedup — fixed in
  `1c0ff67`, regression test added, re-reviewed APPROVED.
- Task 4 (orchestrator, gate failure): Task 3's "verify green with reasonix
  installed" assertion failed once `check_rx_config` landed, because the test
  sequence reached it before any config.toml existed (test-order coupling).
  Fix: Task 3's block now plants a valid `[skills]` config.toml before that
  assertion. Same round: added the test-suite exit guard (see Minor #2).
  Companion fix (implementer, same round): the exit guard revealed the same
  coupling in THREE earlier assertions (`verify green after install`, `verify
  green after merge`, `verify tolerates differing web-search.json`) — all ran
  before any config.toml existed. A single valid `[skills]` config.toml plant
  right after the first `run install` in the Task 1 block covers the whole
  suite; Task 4's negative test (rm config → verify fails) still passes.
  Fixed in commit `8afb5b9`.
