# Install Script Robustness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `scripts/ai-stack` robust against six verified defects: an unchecked `node` dependency, `ln -sfn` silently mislinking into a real directory, logical-vs-physical path mismatch between install and verify, a fresh install that is never verify-green because `config.toml` is never mentioned, fragile `sed`/`awk` matching in `check_rx_config`, and a settings merge that fabricates empty arrays and rewrites the file on every run.

**Architecture:** All changes stay inside the single POSIX-sh script `scripts/ai-stack` (plus its test file `tests/install.test.sh`). Fixes are small guard functions (`need_node`, `link`), one extracted predicate (`rx_config_registered`) shared by install and verify, one `readlink -f` canonicalization of `ROOT`, and a rework of the embedded node merge script. No new files, no new dependencies.

**Tech Stack:** POSIX `sh` with `set -eu`; GNU coreutils (`readlink -f`, `ln -sfn`, `cmp`, `stat`), `awk`, and `node` (already the script's only heavyweight dependency, used for the JSON settings merge). Tests are plain `sh` run against a scratch `$HOME` (`HOME=<tmp>`), never the real `~/.pi` / `~/.reasonix`.

## Global Constraints

- POSIX `sh`; `set -eu` stays at the top of `scripts/ai-stack` and of `tests/install.test.sh`. No bashisms.
- Repo root is always derived from the script's own location (`HERE`/`ROOT` at the top of the script). Never hardcode `~/Development/Projects/fiatcode/ai-stack`.
- Installs must be idempotent and self-healing where safe (re-pointing a wrong symlink, re-copying a drifted managed copy), and must fail LOUDLY — a clear message naming the problem, plus a nonzero exit — where healing would be destructive (removing a user's real directory, editing the user's `config.toml`, running without a required tool).
- Every commit uses Conventional Commits with scope `ai-stack` (e.g. `fix(ai-stack): …`).
- Run the full suite `bash tests/run.sh` before EVERY commit, not just `tests/install.test.sh`.
- New test blocks are appended to `tests/install.test.sh` immediately BEFORE the final summary block, which reads (verbatim at commit `e157bc9`):

  ```sh
  if [ "$fail" -eq 0 ]; then
    echo "install.test: all $pass assertions passed"
  else
    echo "install.test: $fail assertion(s) failed"
    exit 1
  fi
  ```

  Keep that block last in the file at all times.

## Background

**Sequencing note — read first.** A prior plan (`sweep-01-install-critical-fixes`) will already have modified `scripts/ai-stack` and `tests/install.test.sh` before this plan runs: an if-based install case, backup-before-overwrite for the reasonix managed copies, rendered-path substitution, and abort-on-unparseable pi settings. All code quotes in this plan are VERBATIM as of commit `e157bc9`, i.e. before sweep-01. Anchor every edit on the FUNCTION NAME plus the quoted snippet; if sweep-01 moved or reworded a snippet, locate the equivalent spot in the current file and apply the same change there. Line numbers given below are `e157bc9` line numbers and will have drifted — treat them as hints only, never as anchors.

The script under change is `scripts/ai-stack`, an install/verify CLI for two AI-harness config dirs: `~/.pi` (symlinks + a node-merged `settings.json` + a copied `web-search.json`) and `~/.reasonix` (three managed file copies + a user-owned `config.toml` that install never writes). `verify` re-checks everything and exits 1 on any failure. Tests (`tests/install.test.sh`) run the real script against a scratch `$HOME` and are wired into `tests/run.sh`.

**Defect 1 — `node` assumed installed, unchecked.** `install_pi` creates both symlinks, then calls `merge_pi_settings`, which pipes a heredoc into `node`. If node is not on `PATH`, `set -eu` aborts mid-install with a raw `node: not found` (exit 127) and a half-installed state: symlinks made, settings unmerged, web-search never copied. `verify`'s `check_pi_settings` has the same blind spot — with node missing, its `if node - … <<'JS'` condition simply fails, so it reports the misleading `FAIL: pi settings.json missing example content`. Chosen fix: a `need_node()` guard called at the TOP of `install_pi` before any mutation (modeled on the existing `jq` guard at the top of `shared/hooks/claude-session-start.sh`: `command -v jq >/dev/null 2>&1 || exit 0` — except ours must fail loudly, not exit 0, because install cannot proceed without node), plus a graceful "node not found (needed to check settings merge)" FAIL branch in `check_pi_settings`.

**Defect 2 — `ln -sfn` when the destination is a real directory.** At the agents-dir symlink site in `install_pi` (`ln -sfn "$PI_AGENTS_SRC" "$PI_DIR/agents"`): if `~/.pi/agent/agents` already exists as a REAL directory (not a symlink), GNU `ln -sfn` does not replace it — it creates the link INSIDE it (`agents/agents`), reports success, and only a later `verify` fails with "not a symlink". `-n` only prevents dereferencing when the destination is a symlink-to-directory; it does nothing for a real directory. Chosen fix: a small `link()` helper used at both symlink sites that, before `ln -sfn`, fails loudly (message telling the user to move or remove the path; nonzero exit) when the destination exists and is NOT a symlink. Never `rm -rf` on the user's behalf — that would be destructive healing.

**Defect 3 — verify compares logical vs physical paths.** `ROOT` is computed with a logical `cd`+`pwd` (lines 10-11 at `e157bc9`), so it preserves symlinked path components. `check_symlink` compares against `readlink -f "$2"` (lines 132-133), which is fully physical. On a machine where the checkout path contains a symlinked component — Fedora Atomic's `/home -> var/home`, i.e. this exact machine — verify can fail on a CORRECT install depending on which path the script was invoked through. Chosen fix: canonicalize once at the top with `ROOT=$(readlink -f "$ROOT")`. `readlink -f` availability is already assumed by the script (it is used in `check_symlink`), so this adds no new dependency. The test file's own `ROOT` is canonicalized the same way so its expectations stay consistent.

**Defect 4 — fresh install is never verify-green.** `check_rx_config` requires `[skills].paths` in `~/.reasonix/config.toml` to register `$ROOT/shared/skills`, but install never writes that file or even mentions it. A user who runs `install` then `verify` on a fresh machine always gets a red verify with no prior warning. `tests/install.test.sh` currently papers over this by planting the file manually — see its comment at `e157bc9` lines 32-35: `# Task 4's check_rx_config runs on every verify; install never writes # config.toml, so plant a valid [skills] one here …`. Chosen fix: `install_reasonix` prints the same instruction verify prints when `config.toml` lacks the entry (it does NOT auto-edit the user's toml — that stays a loud, user-owned step), via a shared predicate `rx_config_registered` extracted from `check_rx_config`. Verify stays authoritative; the planted-file test lines stay.

**Defect 5 — `check_rx_config` fragile matching.** Two problems in the `e157bc9` implementation: (a) `want2="~/$(printf '%s' "$want1" | sed "s#^$HOME/##")"` uses `#` as the sed delimiter, so a `$HOME` containing `#` (or a replacement containing `&`) breaks the expression — sed errors out, `want2` degenerates to `~/`, and `index($0, w2)` then matches ANY `~/`-form path, producing false accepts; (b) the awk `index()` substring test also accepts a commented-out `# paths = […]` line inside `[skills]`. Chosen fix: drop the sed in favor of shell parameter expansion (`${want1#"$HOME"/}`), and make the awk skip comment lines (`/^[[:space:]]*#/ { next }`).

**Defect 6 — merge fabricates empty arrays and churns formatting.** In `merge_pi_settings`'s embedded node script, `live[key] = out;` runs unconditionally for `extensions`/`skills`/`packages`, so a key absent from BOTH the example and the live file is written back as `[]` — fabricated content the user never had. And `fs.writeFileSync` runs unconditionally, re-serializing (2-space) the whole file even when nothing changed, churning mtime and any user formatting on every install run. Chosen fix: only assign `live[key]` when `out.length > 0` or the key already existed in the live file; string-compare the serialized merge result against the raw file content and skip the write entirely when equal, printing an "up-to-date" line instead. The fabrication half is latent with the current `pi/settings.example.json` (all three keys populated), so its test drives the script through a fixture repo — legitimate, because `ROOT` derives from the script's location.

---

### Task 1: Guard the `node` dependency (defect 1)

**Files:**
- `scripts/ai-stack` (modify: add `need_node()`, call it in `install_pi`, guard `check_pi_settings`)
- `tests/install.test.sh` (modify: append test block)

**Interfaces:**
- `need_node()` — no arguments; returns silently when `node` is on `PATH`; otherwise prints `error: node not found on PATH — install needs it to merge pi settings.json; nothing was changed` to stderr and exits 1.
- `check_pi_settings()` — unchanged signature; gains an early branch that records `fail "node not found (needed to check settings merge)"` and returns when node is absent.

**Steps:**

- [ ] Write the failing test. Append this block to `tests/install.test.sh`, immediately before the final summary block quoted in Global Constraints:

  ```sh
  # --- Sweep-05 Task 1: node guard ---
  # A PATH directory containing every tool the script needs EXCEPT node.
  FAKEBIN="$TMP/fakebin"
  mkdir -p "$FAKEBIN"
  for t in sh dirname mkdir ln cp cmp cat readlink sed awk grep; do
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
  ```

  Notes for the implementer: `command -v` is a shell builtin, so it works inside the stripped-PATH run. The `for t in …` list is resolved with the test's own full PATH before the stripped run. `readlink` is in the list because Task 3 will add a `readlink -f` call at the top of the script; including it now keeps this block stable.

- [ ] Run `sh tests/install.test.sh` — expect the two new assertions to FAIL. Without the guard, the stripped-PATH install creates the symlinks first and dies at the node heredoc with rc 127 (not 1) and `$NONODE_HOME/.pi` existing; the stripped-PATH verify prints the misleading `FAIL: pi settings.json missing example content` and never the phrase `node not found (needed to check settings merge)`.

- [ ] Implement. In `scripts/ai-stack`, add `need_node()` next to the existing helpers (`e157bc9` anchor: directly after `info() { printf '%s\n' "$*"; }` / `badusage() …`):

  ```sh
  need_node() {
    command -v node >/dev/null 2>&1 || {
      printf 'error: node not found on PATH — install needs it to merge pi settings.json; nothing was changed\n' >&2
      exit 1
    }
  }
  ```

  In `install_pi`, call it as the very first statement after the `dry=$1` assignment, before any `mkdir`/`ln` (verbatim `e157bc9` anchor — the function currently opens with):

  ```sh
  install_pi() {
    dry=$1
    if [ "$dry" = 1 ]; then
  ```

  becomes:

  ```sh
  install_pi() {
    dry=$1
    need_node
    if [ "$dry" = 1 ]; then
  ```

  (Yes, `--dry-run` also requires node: a dry run whose real run would crash should say so up front.)

  In `check_pi_settings`, add the guard as the first lines of the function body (verbatim `e157bc9` anchor — the function currently opens with `check_pi_settings() {` followed directly by `if node - "$PI_SETTINGS_EX" "$PI_DIR/settings.json" "$ROOT" <<'JS'`):

  ```sh
  check_pi_settings() {
    if ! command -v node >/dev/null 2>&1; then
      fail "node not found (needed to check settings merge)"
      return 0
    fi
  ```

- [ ] Run `sh tests/install.test.sh` — expect PASS (all assertions, old and new).
- [ ] Run `bash tests/run.sh` — expect the full suite green.
- [ ] Commit: `git add scripts/ai-stack tests/install.test.sh && git commit -m "fix(ai-stack): guard install and verify on missing node"`

---

### Task 2: Refuse to mislink into a real directory (defect 2)

**Files:**
- `scripts/ai-stack` (modify: add `link()`, use it at both symlink sites in `install_pi`)
- `tests/install.test.sh` (modify: append test block)

**Interfaces:**
- `link()` — `link TARGET LINKNAME`; when `LINKNAME` exists and is NOT a symlink, prints `error: LINKNAME exists and is not a symlink — move or remove it, then re-run install` to stderr and exits 1; otherwise performs `ln -sfn TARGET LINKNAME` (so a wrong or broken symlink is still healed in place — safe self-healing stays).

**Steps:**

- [ ] Write the failing test. Append this block to `tests/install.test.sh`, before the final summary block:

  ```sh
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
  ```

- [ ] Run `sh tests/install.test.sh` — expect the new assertion to FAIL. Without the fix, GNU `ln -sfn` creates the link INSIDE the pre-existing real directory (`agents/agents`), install exits 0, and the nested link exists.

- [ ] Implement. In `scripts/ai-stack`, add `link()` next to `need_node()`:

  ```sh
  link() { # $1 target  $2 linkname — refuse to clobber a real file or directory
    if [ -e "$2" ] && [ ! -L "$2" ]; then
      printf 'error: %s exists and is not a symlink — move or remove it, then re-run install\n' "$2" >&2
      exit 1
    fi
    ln -sfn "$1" "$2"
  }
  ```

  In `install_pi`, replace both real (non-dry) symlink calls. Verbatim `e157bc9` anchor (inside the `else` branch of the dry check):

  ```sh
      ln -sfn "$GLOBAL_MD" "$PI_DIR/AGENTS.md"
      ln -sfn "$PI_AGENTS_SRC" "$PI_DIR/agents"
  ```

  becomes:

  ```sh
      link "$GLOBAL_MD" "$PI_DIR/AGENTS.md"
      link "$PI_AGENTS_SRC" "$PI_DIR/agents"
  ```

  (If sweep-01 restructured `install_pi`, find the two non-dry `ln -sfn` calls by searching for `ln -sfn` inside `install_pi` and wrap those. The dry-run `info "ln -sfn …"` echo lines are unchanged.)

- [ ] Run `sh tests/install.test.sh` — expect PASS.
- [ ] Run `bash tests/run.sh` — expect the full suite green.
- [ ] Commit: `git add scripts/ai-stack tests/install.test.sh && git commit -m "fix(ai-stack): fail loudly when a symlink destination is a real directory"`

---

### Task 3: Canonicalize `ROOT` so logical and physical paths agree (defect 3)

**Files:**
- `scripts/ai-stack` (modify: one added line after the `ROOT=` assignment)
- `tests/install.test.sh` (modify: canonicalize the test's own `ROOT`; append test block)

**Interfaces:** none new — `ROOT` simply becomes a fully physical path everywhere in the script.

**Steps:**

- [ ] Write the failing test. First, in `tests/install.test.sh`, canonicalize the test's own root. Verbatim `e157bc9` anchor (top of the test file):

  ```sh
  ROOT=$(CDPATH= cd -- "$HERE/.." && pwd)
  ```

  becomes:

  ```sh
  ROOT=$(CDPATH= cd -- "$HERE/.." && pwd)
  ROOT=$(readlink -f "$ROOT")
  ```

  Then append this block before the final summary block:

  ```sh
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
  ```

- [ ] Run `sh tests/install.test.sh` — expect both new assertions to FAIL. Without the fix: install via the alias writes alias-rooted entries into `settings.json`, which the real-path verify's `check_pi_settings` cannot match (its `atRoot` rewrite only touches `~/…/ai-stack/…` forms), so verify exits 1; and in the reverse direction, the alias-path verify's `check_symlink` compares an alias-rooted expected target against the physical `readlink -f` result and fails.

- [ ] Implement. In `scripts/ai-stack`, verbatim `e157bc9` anchor (lines 10-11):

  ```sh
  HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
  ROOT=$(CDPATH= cd -- "$HERE/.." && pwd)
  ```

  becomes:

  ```sh
  HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
  ROOT=$(CDPATH= cd -- "$HERE/.." && pwd)
  ROOT=$(readlink -f "$ROOT")
  ```

  `readlink -f` is already a hard assumption of this script (see `check_symlink`), so this adds no new dependency.

- [ ] Run `sh tests/install.test.sh` — expect PASS.
- [ ] Run `bash tests/run.sh` — expect the full suite green.
- [ ] Commit: `git add scripts/ai-stack tests/install.test.sh && git commit -m "fix(ai-stack): canonicalize ROOT so verify survives symlinked checkout paths"`

---

### Task 4: Tell the user about `config.toml` at install time (defect 4)

**Files:**
- `scripts/ai-stack` (modify: extract `rx_config_registered()` from `check_rx_config`; print a note from `install_reasonix`)
- `tests/install.test.sh` (modify: append test block)

**Interfaces:**
- `rx_config_registered()` — no arguments; exits 0 when `$RX_CONFIG` has a `[skills]` section whose `paths = …` line contains `$ROOT/shared/skills` (absolute or `~/` form), 1 otherwise (including when the file is missing). Pure predicate: no output.
- `install_reasonix()` — unchanged signature; after the three managed copies, prints a `note: …` line when `rx_config_registered` is false. It never writes `config.toml` — verify stays authoritative and the fix stays user-owned.

**Steps:**

- [ ] Write the failing test. Append this block to `tests/install.test.sh`, before the final summary block:

  ```sh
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
  ```

  The existing manual `config.toml` planting near the top of the test file (with its `# Task 4's check_rx_config runs on every verify; install never writes # config.toml …` comment, `e157bc9` lines 32-35) stays exactly as it is — install still never writes `config.toml`; this task only documents the contract in install's output.

- [ ] Run `sh tests/install.test.sh` — expect the first new assertion to FAIL (install prints no note today; the other three assertions in the block already hold and act as regression guards).

- [ ] Implement. In `scripts/ai-stack`, extract the predicate out of `check_rx_config`. Verbatim `e157bc9` anchor — the whole current function:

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

  becomes (matching logic unchanged in this task — Task 5 hardens it):

  ```sh
  rx_config_registered() {
    # Accept both the absolute and the ~/ form of the skills path.
    want1="$ROOT/shared/skills"
    want2="~/$(printf '%s' "$want1" | sed "s#^$HOME/##")"
    awk -v w1="$want1" -v w2="$want2" '
      /^\[skills\]/ { insec=1; next }
      /^\[/ { insec=0; next }
      insec && /paths[[:space:]]*=/ && (index($0, w1) || index($0, w2)) { found=1 }
      END { exit found ? 0 : 1 }
    ' "$RX_CONFIG" 2>/dev/null
  }

  check_rx_config() {
    if rx_config_registered; then
      ok "reasonix config.toml [skills].paths registers shared/skills"
    else
      fail "reasonix config.toml missing [skills].paths for shared/skills"
      info "  fix: under a [skills] section in $RX_CONFIG, set:"
      info "  paths = [\"$ROOT/shared/skills\"]"
    fi
  }
  ```

  Then in `install_reasonix`, append the note after the copies. Verbatim `e157bc9` anchor — the function currently ends with:

  ```sh
    copy_if_differs "$dry" "$RX_REASONIX_MD" "$RX_DIR/REASONIX.md"
    copy_if_differs "$dry" "$RX_SETTINGS_EX" "$RX_DIR/settings.json"
    copy_if_differs "$dry" "$GLOBAL_MD" "$RX_DIR/AGENTS.md"
  }
  ```

  Add before the closing brace:

  ```sh
    if ! rx_config_registered; then
      info "note: add $ROOT/shared/skills to [skills].paths in $RX_CONFIG — run 'scripts/ai-stack verify' for the exact line"
    fi
  ```

  (If sweep-01 added backup-before-overwrite around the `copy_if_differs` calls, the anchor is simply "the end of `install_reasonix`".)

- [ ] Run `sh tests/install.test.sh` — expect PASS.
- [ ] Run `bash tests/run.sh` — expect the full suite green.
- [ ] Commit: `git add scripts/ai-stack tests/install.test.sh && git commit -m "fix(ai-stack): surface the config.toml skills-path step during install"`

---

### Task 5: Harden `rx_config_registered` matching (defect 5)

Depends on Task 4 (edits the helper Task 4 extracted).

**Files:**
- `scripts/ai-stack` (modify: `rx_config_registered` — drop the sed, skip comment lines in awk)
- `tests/install.test.sh` (modify: append test block)

**Interfaces:** `rx_config_registered()` — same contract as Task 4, but: (a) computing the `~/` form no longer shells out to `sed`, so a `$HOME` containing `#` or `&` cannot corrupt the match; (b) commented-out `# paths = […]` lines inside `[skills]` no longer count.

**Steps:**

- [ ] Write the failing test. Append this block to `tests/install.test.sh`, before the final summary block:

  ```sh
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
  HASH_HOME="$TMP/ho#me"
  mkdir -p "$HASH_HOME"
  HOME="$HASH_HOME" "$SCRIPT" install --reasonix >/dev/null
  printf '%s\n' '[skills]' 'paths = ["~/somewhere-else/skills"]' > "$HASH_HOME/.reasonix/config.toml"
  expect_rc 1 "wrong ~-form path is rejected even when HOME contains '#'" \
    env HOME="$HASH_HOME" "$SCRIPT" verify --reasonix
  printf '%s\n' '[skills]' "paths = [\"$ROOT/shared/skills\"]" > "$HASH_HOME/.reasonix/config.toml"
  expect_rc 0 "absolute paths line accepted when HOME contains '#'" \
    env HOME="$HASH_HOME" "$SCRIPT" verify --reasonix
  ```

- [ ] Run `sh tests/install.test.sh` — expect assertions 1 and 3 of the block to FAIL. Today: (1) the awk `index()` substring test matches the commented `# paths = […]` line, so verify wrongly passes; (3) with `#` in `$HOME`, the sed expression `s#^$HOME/##` is malformed (the `#` in the path terminates the pattern early), sed errors, `want2` degenerates to `~/`, and `index($0, "~/")` matches the WRONG `~/somewhere-else/skills` entry, so verify wrongly passes.

- [ ] Implement. In `rx_config_registered` (as created by Task 4), replace the sed line:

  ```sh
    want2="~/$(printf '%s' "$want1" | sed "s#^$HOME/##")"
  ```

  with pure parameter expansion:

  ```sh
    want2="~/${want1#"$HOME"/}"
  ```

  and add a comment-skipping rule as the FIRST awk rule:

  ```sh
    awk -v w1="$want1" -v w2="$want2" '
      /^[[:space:]]*#/ { next }
      /^\[skills\]/ { insec=1; next }
      /^\[/ { insec=0; next }
      insec && /paths[[:space:]]*=/ && (index($0, w1) || index($0, w2)) { found=1 }
      END { exit found ? 0 : 1 }
    ' "$RX_CONFIG" 2>/dev/null
  ```

- [ ] Run `sh tests/install.test.sh` — expect PASS.
- [ ] Run `bash tests/run.sh` — expect the full suite green.
- [ ] Commit: `git add scripts/ai-stack tests/install.test.sh && git commit -m "fix(ai-stack): harden config.toml skills-path matching (no sed, skip comments)"`

---

### Task 6: Stop fabricating empty arrays and skip no-op settings writes (defect 6)

**Files:**
- `scripts/ai-stack` (modify: `merge_pi_settings` node script; drop the unconditional "merged" info line in `install_pi`)
- `tests/install.test.sh` (modify: append test block)

**Interfaces:**
- `merge_pi_settings()` — unchanged signature. New behavior: an array key (`extensions`/`skills`/`packages`) absent from both the example and the live file is NOT written back as `[]`; when the merged serialization is byte-identical to the current file content, nothing is written and `pi settings.json up-to-date` is printed; when a write happens, `merged pi settings.json (union)` is printed. The status line moves INTO the node script, so `install_pi` no longer prints its own unconditional `merged …` line.

**Steps:**

- [ ] Write the failing test. Append this block to `tests/install.test.sh`, before the final summary block:

  ```sh
  # --- Sweep-05 Task 6: merge fabrication + write churn ---
  # 6a: fixture repo whose settings.example.json has no skills/packages keys.
  # ROOT derives from the script's location, so a copied script sees the fixture.
  FR="$TMP/fakeroot"
  mkdir -p "$FR/scripts" "$FR/pi/agents" "$FR/shared/agents" "$FR/reasonix"
  cp "$SCRIPT" "$FR/scripts/ai-stack"
  printf '%s\n' '# fixture GLOBAL.md' > "$FR/shared/agents/GLOBAL.md"
  printf '%s\n' '{}' > "$FR/pi/web-search.example.json"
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
  ```

  Notes: `stat -c %y` includes nanoseconds on Fedora, so no sleep is needed between the two runs. The grep pattern `settings.json up-to-date` deliberately does NOT match the existing `web-search.json up-to-date` output line.

- [ ] Run `sh tests/install.test.sh` — expect all three new assertions to FAIL. Today: 6a's merged file contains fabricated `"skills": []` and `"packages": []`; 6b's second run rewrites the file (mtime changes) and never prints a settings up-to-date line.

- [ ] Implement. In `merge_pi_settings`, rework the node heredoc. Verbatim `e157bc9` anchors, with the replacement for each:

  Anchor 1 — the read (if sweep-01's abort-on-unparseable already replaced the `catch { live = {}; }` fallback with an abort, KEEP the abort; the only change here is capturing `raw`):

  ```js
  let live;
  try { live = JSON.parse(fs.readFileSync(livePath, 'utf8')); }
  catch { live = {}; }
  ```

  becomes:

  ```js
  let raw = '';
  let live;
  try { raw = fs.readFileSync(livePath, 'utf8'); live = JSON.parse(raw); }
  catch { live = {}; }
  ```

  Anchor 2 — the unconditional array assignment at the end of the `for (const key of ['extensions', 'skills', 'packages'])` loop:

  ```js
    live[key] = out;
  ```

  becomes:

  ```js
    if (out.length > 0 || key in live) live[key] = out;
  ```

  Anchor 3 — the unconditional write at the end of the script:

  ```js
  fs.writeFileSync(livePath, JSON.stringify(live, null, 2) + '\n');
  ```

  becomes:

  ```js
  const merged = JSON.stringify(live, null, 2) + '\n';
  if (merged === raw) {
    console.log('pi settings.json up-to-date');
  } else {
    fs.writeFileSync(livePath, merged);
    console.log('merged pi settings.json (union)');
  }
  ```

  Then in `install_pi`, delete the now-redundant unconditional status line that follows the merge call. Verbatim `e157bc9` anchor:

  ```sh
      merge_pi_settings
      info "merged $PI_DIR/settings.json (union)"
  ```

  becomes:

  ```sh
      merge_pi_settings
  ```

  (The node script now reports either `merged pi settings.json (union)` or `pi settings.json up-to-date` itself. The dry-run branch's `info "merge $PI_SETTINGS_EX into …"` echo is unchanged.)

- [ ] Run `sh tests/install.test.sh` — expect PASS (including every pre-existing merge assertion: the union/keep-personal-key tests, the stale-`~/` normalization tests, and the stale-path dedup test all still hold because populated example keys still merge exactly as before).

- [ ] Run `bash tests/run.sh` — expect the full suite green.
- [ ] Commit: `git add scripts/ai-stack tests/install.test.sh && git commit -m "fix(ai-stack): stop fabricating empty arrays and skip no-op settings writes"`
