# Install Script Critical Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix four verified defects in `scripts/ai-stack`: (1) `install --pi` exits 1 on success, (2) install silently overwrites user-customized `~/.reasonix/settings.json` and `~/.reasonix/AGENTS.md` with no backup, (3) deployed reasonix files carry a hardcoded checkout path instead of the derived repo root, (4) the pi settings merge silently discards an unparseable live `settings.json`.

**Architecture:** One POSIX-sh CLI, `scripts/ai-stack`, installs and verifies the ai-stack deployment into the pi (`~/.pi`) and reasonix (`~/.reasonix`) harness config dirs. The repo root `$ROOT` is derived from the script's own location (`HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)`; `ROOT=$(CDPATH= cd -- "$HERE/.." && pwd)`), so the checkout may move between machines. Pi doctrine files are symlinks; reasonix instruction files are managed copies (`copy_if_differs`); pi `settings.json` is merged by an embedded node script (`merge_pi_settings`). Verification runs `check_*` functions and exits 1 on any failure. The shell test suite `tests/install.test.sh` runs the real script against a scratch `HOME=$TMP` so the real `~/.pi` / `~/.reasonix` are never touched.

**Tech Stack:** POSIX sh (`set -eu`), awk (new path rendering — `index`/`substr`, no regex), node (JSON merge — already a dependency), `cmp`/`grep` shell-test assertions.

## Global Constraints

- **POSIX sh only** in `scripts/ai-stack` and `tests/*.sh` — no bashisms (no `[[`, no arrays, no `local`, no `${var/…}`). Both files run under `sh`.
- **Tests:** full suite via `bash tests/run.sh`; the single suite under change via `bash tests/install.test.sh`. Extend `tests/install.test.sh` in its existing style: the shared scratch `TMP=$(mktemp -d)`, the `run() { HOME="$TMP" "$SCRIPT" "$@"; }` wrapper, and the `expect_rc` / `assert` helpers. Never touch the real `~/.pi` or `~/.reasonix`.
- **Conventional Commits**, scope `install` (e.g. `fix(install): …`). Commit after each task; each task is independently committable.
- **Repo root stays derived** from the script location (`$ROOT`). Never hardcode `~/Development/Projects/fiatcode/ai-stack` into deployed artifacts or into new script logic (the one permitted literal is the rendering constant in Task 3, which names the string *inside the example files* that must be replaced).
- **Execute tasks in order.** Task 2's and Task 3's test blocks call `run install --reasonix` unguarded (the test file has `set -eu`), which only exits 0 after Task 1's fix.
- Test blocks are appended to `tests/install.test.sh` immediately before the final summary block, whose first line is `if [ "$fail" -eq 0 ]; then` (unique in the file). Appending in task order keeps the sweep sections sequential.
- Baseline before this sweep: `bash tests/install.test.sh` prints `install.test: all 23 assertions passed`.
- Line numbers cited below are as of commit `e157bc9` and may drift; the verbatim quoted snippets are the anchors for every edit.

---

### Task 1: Exit 0 when a single harness is selected

**Background.** The dispatch at the bottom of `scripts/ai-stack` (lines 241–249) ends the `install)` case with two AND-lists. Under `set -e`, a failing `[ … ] && cmd` list does not abort the script (POSIX exempts commands in AND-OR lists), so execution falls off the end of the script — and the script's exit status becomes the status of the last list executed. With `install --pi` (`PI=1`, `RX=0`), `install_pi` succeeds but the final list `[ "$RX" = 1 ] && install_reasonix "$DRY"` evaluates its test to false, so the whole script exits 1 even though the install succeeded. (`install --reasonix` and plain `install` happen to exit 0 because their *last* list succeeds.) The `verify)` case itself has no AND-list — it only calls `verify` — but the `verify()` function (lines 216–225) contains the same fragile pattern; it does not corrupt the exit status there because the function ends with `[ "$FAILS" -eq 0 ]`, but convert it too so the pattern is gone. The arg-default line `[ "$PI" = 0 ] && [ "$RX" = 0 ] && { PI=1; RX=1; }` (line 240) is always followed by the `case` statement and is never the last command — leave it alone.

**Files:**
- Modify: `scripts/ai-stack`
- Test: `tests/install.test.sh`

**Interfaces:**
- Consumes: `install_pi`, `install_reasonix`, `verify_pi`, `verify_reasonix` (existing functions, unchanged).
- Produces: no new functions — `if`-guarded dispatch in the `install)` case and inside `verify()`.

**Steps:**

- [ ] Write the failing test. In `tests/install.test.sh`, insert this block immediately before the summary block (anchor: the line `if [ "$fail" -eq 0 ]; then`):

  ```sh
  # --- Sweep 01 Task 1: single-harness install exit codes ---
  expect_rc 0 "install --pi exits 0" run install --pi
  expect_rc 0 "install --reasonix exits 0" run install --reasonix
  expect_rc 0 "install (both) exits 0" run install
  ```

- [ ] Run `bash tests/install.test.sh` — expect FAIL. Exactly one new assertion fails:

  ```
  FAIL: install --pi exits 0 (rc=1, want 0)
  ```

  and the suite ends with `install.test: 1 assertion(s) failed` (exit 1). The other two new checks pass (their last AND-list happens to succeed — that is the trap).

- [ ] Minimal implementation. In `scripts/ai-stack`, replace this verbatim snippet:

  ```sh
  case "$MODE" in
    install)
      [ "$PI" = 1 ] && install_pi "$DRY"
      [ "$RX" = 1 ] && install_reasonix "$DRY"
      ;;
  ```

  with:

  ```sh
  case "$MODE" in
    install)
      if [ "$PI" = 1 ]; then install_pi "$DRY"; fi
      if [ "$RX" = 1 ]; then install_reasonix "$DRY"; fi
      ;;
  ```

  And inside `verify()`, replace this verbatim snippet:

  ```sh
    [ "$PI" = 1 ] && verify_pi
    [ "$RX" = 1 ] && verify_reasonix
  ```

  with:

  ```sh
    if [ "$PI" = 1 ]; then verify_pi; fi
    if [ "$RX" = 1 ]; then verify_reasonix; fi
  ```

- [ ] Run `bash tests/install.test.sh` — expect PASS: `install.test: all 26 assertions passed`.
- [ ] Run `bash tests/run.sh` — expect every suite green.
- [ ] Commit:

  ```sh
  git add scripts/ai-stack tests/install.test.sh
  git commit -m "fix(install): exit 0 when a single harness is selected"
  ```

---

### Task 2: Back up customized reasonix files before overwriting

**Background.** `install_reasonix` (lines 81–91 of `scripts/ai-stack`) deploys three managed copies — `~/.reasonix/REASONIX.md`, `~/.reasonix/settings.json`, `~/.reasonix/AGENTS.md` — through `copy_if_differs` (lines 70–79). When the destination exists and its content differs from the source, `copy_if_differs` unconditionally runs `cp "$2" "$3"`: a user who customized `~/.reasonix/settings.json` or `~/.reasonix/AGENTS.md` loses the customization with no backup and no warning. Fix inside `copy_if_differs` (so all three copies get it): when the destination exists and differs, first copy it to `<dest>.bak` (overwriting any older `.bak`), then install the new content, and print a visible `backed up <dest> -> <dest>.bak` line. Dry-run mode must print the would-be backup `cp` too. An up-to-date destination is untouched, so a re-run never overwrites a fresh `.bak` with already-managed content.

**Files:**
- Modify: `scripts/ai-stack`
- Test: `tests/install.test.sh`

**Interfaces:**
- Consumes: `info` (existing print helper), `cmp -s`.
- Produces: modified `copy_if_differs` — same signature (`$1` dry, `$2` source, `$3` dest), new side effect: writes `"$3.bak"` before overwriting a differing existing dest.

**Steps:**

- [ ] Write the failing test. In `tests/install.test.sh`, insert this block immediately before the summary block (anchor: the line `if [ "$fail" -eq 0 ]; then` — the block lands after the Sweep 01 Task 1 section):

  ```sh
  # --- Sweep 01 Task 2: backup before overwriting customized reasonix files ---
  printf '%s\n' '{"my-custom-key": true}' > "$TMP/.reasonix/settings.json"
  run install --reasonix > "$TMP/backup.out" 2>&1
  assert "old customized settings.json preserved in .bak" \
    grep -q 'my-custom-key' "$TMP/.reasonix/settings.json.bak"
  assert "new settings.json content installed over the customized one" \
    grep -q 'load-ai-memory.sh' "$TMP/.reasonix/settings.json"
  assert "install output mentions the backup" \
    grep -q 'backed up' "$TMP/backup.out"
  run install --reasonix
  assert "up-to-date re-run leaves the .bak untouched" \
    grep -q 'my-custom-key' "$TMP/.reasonix/settings.json.bak"
  printf '%s\n' '{"my-custom-key-2": true}' > "$TMP/.reasonix/settings.json"
  run install --reasonix --dry-run > "$TMP/backup-dry.out" 2>&1
  assert "dry-run prints the would-be backup" \
    grep -q '\.bak' "$TMP/backup-dry.out"
  assert "dry-run does not overwrite the customized file" \
    grep -q 'my-custom-key-2' "$TMP/.reasonix/settings.json"
  run install --reasonix
  ```

  (The trailing `run install --reasonix` restores the managed copy so later sections start from a clean deployment.)

- [ ] Run `bash tests/install.test.sh` — expect FAIL, exactly these four:

  ```
  FAIL: old customized settings.json preserved in .bak
  FAIL: install output mentions the backup
  FAIL: up-to-date re-run leaves the .bak untouched
  FAIL: dry-run prints the would-be backup
  ```

  ending with `install.test: 4 assertion(s) failed`.

- [ ] Minimal implementation. In `scripts/ai-stack`, replace the whole function, verbatim:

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
  ```

  with:

  ```sh
  copy_if_differs() { # $1 dry  $2 source  $3 dest
    if [ -f "$3" ] && cmp -s "$2" "$3"; then
      info "up-to-date: $3"
    elif [ "$1" = 1 ]; then
      if [ -f "$3" ]; then info "cp $3 $3.bak"; fi
      info "cp $2 $3"
    else
      if [ -f "$3" ]; then
        cp "$3" "$3.bak"
        info "backed up $3 -> $3.bak"
      fi
      cp "$2" "$3"
      info "copied $2 -> $3"
    fi
  }
  ```

- [ ] Run `bash tests/install.test.sh` — expect PASS: `install.test: all 32 assertions passed`.
- [ ] Run `bash tests/run.sh` — expect every suite green.
- [ ] Commit:

  ```sh
  git add scripts/ai-stack tests/install.test.sh
  git commit -m "fix(install): back up customized reasonix files before overwriting"
  ```

---

### Task 3: Render the derived repo root into deployed reasonix files

**Background.** Two reasonix example files carry the literal checkout path `~/Development/Projects/fiatcode/ai-stack` (with a literal tilde character — it is data inside the files, never expanded by a shell). `reasonix/settings.example.json` line 5 reads `"command": "sh ~/Development/Projects/fiatcode/ai-stack/shared/hooks/load-ai-memory.sh",` and `reasonix/REASONIX.md` line 4 names the same path in its prose. `install_reasonix` copies both files without substitution, so on any machine where the checkout lives elsewhere, the deployed SessionStart hook points at a nonexistent script — contradicting the script header's "the checkout may move" claim. Fix: at install time, render each example through a substitution that replaces the literal with the derived `$ROOT` (write rendered content to a `mktemp` file, then run the existing copy/backup logic against the rendered file). The `verify` subcommand must compare against the same rendered content: `verify_reasonix` (lines 209–214) currently feeds the raw repo files to `check_copy`, so a correct rendered install would fail verify — render inside `verify_reasonix` too. Substitution uses awk with `index`/`substr` (no regex, no sed delimiter problem — safe for any characters in `$ROOT`), and both strings pass through `ENVIRON` so awk's `-v` backslash-escape processing is avoided. One stated limitation: `$ROOT` must not contain `"` or `\`, or the rendered `settings.json` would stop being valid JSON — the script already assumes sane paths. `~/.reasonix/AGENTS.md` (a copy of `shared/agents/GLOBAL.md`) is not rendered; it does not carry the literal. Because `install --dry-run` also renders (to temp files only), the existing "dry-run creates nothing" assertion still holds — nothing is written under `$TMP`. Three existing Task 3 assertions in `tests/install.test.sh` compare deployed files byte-for-byte against the raw examples; they must be updated to compare against rendered expectations, mirrored by a test-side helper.

**Files:**
- Modify: `scripts/ai-stack`
- Test: `tests/install.test.sh` (three existing assertions updated + one new helper + one new section)

**Interfaces:**
- Consumes: `copy_if_differs` (as left by Task 2), `check_copy`, `check_rx_config`, `$ROOT`, `$RX_REASONIX_MD`, `$RX_SETTINGS_EX`, `$GLOBAL_MD`.
- Produces: new script constant `RX_PATH_LITERAL`; new script function `render_rx` (arg: source file; prints rendered content on stdout); `copy_if_differs` gains an optional 4th display-name argument; modified `install_reasonix` and `verify_reasonix`; new test helper `render_expected` (args: source file, dest file).

**Steps:**

- [ ] Write the failing tests. Three edits to `tests/install.test.sh`:

  1. Add the mirror helper directly below the line `run() { HOME="$TMP" "$SCRIPT" "$@"; }`:

     ```sh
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
     ```

  2. In the existing `# --- Task 3: reasonix copies ---` section, replace this verbatim snippet:

     ```sh
     assert "reasonix REASONIX.md is a copy of reasonix/REASONIX.md" \
       cmp -s "$ROOT/reasonix/REASONIX.md" "$TMP/.reasonix/REASONIX.md"
     assert "reasonix settings.json is a copy of settings.example.json" \
       cmp -s "$ROOT/reasonix/settings.example.json" "$TMP/.reasonix/settings.json"
     ```

     with:

     ```sh
     render_expected "$ROOT/reasonix/REASONIX.md" "$TMP/expected-REASONIX.md"
     render_expected "$ROOT/reasonix/settings.example.json" "$TMP/expected-settings.json"
     assert "reasonix REASONIX.md is the rendered copy of reasonix/REASONIX.md" \
       cmp -s "$TMP/expected-REASONIX.md" "$TMP/.reasonix/REASONIX.md"
     assert "reasonix settings.json is the rendered copy of settings.example.json" \
       cmp -s "$TMP/expected-settings.json" "$TMP/.reasonix/settings.json"
     ```

     and, a few lines further down in the same section, replace this verbatim snippet:

     ```sh
     assert "install restores corrupted REASONIX.md" \
       cmp -s "$ROOT/reasonix/REASONIX.md" "$TMP/.reasonix/REASONIX.md"
     ```

     with:

     ```sh
     assert "install restores corrupted REASONIX.md" \
       cmp -s "$TMP/expected-REASONIX.md" "$TMP/.reasonix/REASONIX.md"
     ```

  3. Insert this block immediately before the summary block (anchor: the line `if [ "$fail" -eq 0 ]; then` — the block lands after the Sweep 01 Task 2 section). The positive grep targets the exact rendered hook path; the negative greps use `-F` so the literal tilde string is matched as a fixed string — robust even on a checkout that really lives under `~/Development/Projects/fiatcode/ai-stack`, because `$ROOT` is always absolute and never starts with a tilde character:

     ```sh
     # --- Sweep 01 Task 3: derived repo root rendered into deployed reasonix files ---
     run install --reasonix
     assert "deployed settings.json points the hook at the derived root" \
       grep -qF "$ROOT/shared/hooks/load-ai-memory.sh" "$TMP/.reasonix/settings.json"
     assert "deployed settings.json carries no literal example checkout path" \
       sh -c "! grep -qF '~/Development/Projects/fiatcode/ai-stack' \"$TMP/.reasonix/settings.json\""
     assert "deployed REASONIX.md carries no literal example checkout path" \
       sh -c "! grep -qF '~/Development/Projects/fiatcode/ai-stack' \"$TMP/.reasonix/REASONIX.md\""
     expect_rc 0 "verify --reasonix green on a rendered deployment" run verify --reasonix
     ```

- [ ] Run `bash tests/install.test.sh` — expect FAIL, exactly these six (the rendered expectation always differs from the raw example because `$ROOT` is absolute and the literal starts with a tilde):

  ```
  FAIL: reasonix REASONIX.md is the rendered copy of reasonix/REASONIX.md
  FAIL: reasonix settings.json is the rendered copy of settings.example.json
  FAIL: install restores corrupted REASONIX.md
  FAIL: deployed settings.json points the hook at the derived root
  FAIL: deployed settings.json carries no literal example checkout path
  FAIL: deployed REASONIX.md carries no literal example checkout path
  ```

  ending with `install.test: 6 assertion(s) failed`. (`verify --reasonix` is still green at this point — pre-fix, verify compares raw against raw.)

- [ ] Minimal implementation, five edits to `scripts/ai-stack`:

  1. Directly below the line `RX_CONFIG="$RX_DIR/config.toml"`, add:

     ```sh
     # Literal checkout path used inside the reasonix example files; rendered to
     # the derived $ROOT at install/verify time so a moved checkout keeps working.
     RX_PATH_LITERAL='~/Development/Projects/fiatcode/ai-stack'
     ```

  2. Directly below the `copy_if_differs` function (as left by Task 2), add:

     ```sh
     render_rx() { # $1 source file — print its content with RX_PATH_LITERAL replaced by $ROOT
       LIT="$RX_PATH_LITERAL" SUB="$ROOT" awk '
         {
           line = $0; out = ""
           while ((i = index(line, ENVIRON["LIT"])) > 0) {
             out = out substr(line, 1, i - 1) ENVIRON["SUB"]
             line = substr(line, i + length(ENVIRON["LIT"]))
           }
           print out line
         }
       ' "$1"
     }
     ```

  3. Give `copy_if_differs` an optional display name so install messages show the repo example path, not a `mktemp` path. Replace the whole function (as left by Task 2, quoted verbatim in Task 2's implementation step) with:

     ```sh
     copy_if_differs() { # $1 dry  $2 source  $3 dest  $4 display name for source (optional)
       src_label=${4:-$2}
       if [ -f "$3" ] && cmp -s "$2" "$3"; then
         info "up-to-date: $3"
       elif [ "$1" = 1 ]; then
         if [ -f "$3" ]; then info "cp $3 $3.bak"; fi
         info "cp $src_label $3"
       else
         if [ -f "$3" ]; then
           cp "$3" "$3.bak"
           info "backed up $3 -> $3.bak"
         fi
         cp "$2" "$3"
         info "copied $src_label -> $3"
       fi
     }
     ```

  4. Replace `install_reasonix`, verbatim:

     ```sh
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

     with:

     ```sh
     install_reasonix() {
       dry=$1
       if [ "$dry" = 1 ]; then
         info "mkdir -p $RX_DIR"
       else
         mkdir -p "$RX_DIR"
       fi
       rendered_md=$(mktemp)
       rendered_settings=$(mktemp)
       render_rx "$RX_REASONIX_MD" > "$rendered_md"
       render_rx "$RX_SETTINGS_EX" > "$rendered_settings"
       copy_if_differs "$dry" "$rendered_md" "$RX_DIR/REASONIX.md" "$RX_REASONIX_MD (rendered)"
       copy_if_differs "$dry" "$rendered_settings" "$RX_DIR/settings.json" "$RX_SETTINGS_EX (rendered)"
       copy_if_differs "$dry" "$GLOBAL_MD" "$RX_DIR/AGENTS.md"
       rm -f "$rendered_md" "$rendered_settings"
     }
     ```

  5. Replace `verify_reasonix`, verbatim:

     ```sh
     verify_reasonix() {
       check_copy "reasonix REASONIX.md" "$RX_REASONIX_MD" "$RX_DIR/REASONIX.md"
       check_copy "reasonix settings.json" "$RX_SETTINGS_EX" "$RX_DIR/settings.json"
       check_copy "reasonix AGENTS.md (copy of shared/agents/GLOBAL.md)" "$GLOBAL_MD" "$RX_DIR/AGENTS.md"
       check_rx_config
     }
     ```

     with:

     ```sh
     verify_reasonix() {
       rendered_md=$(mktemp)
       rendered_settings=$(mktemp)
       render_rx "$RX_REASONIX_MD" > "$rendered_md"
       render_rx "$RX_SETTINGS_EX" > "$rendered_settings"
       check_copy "reasonix REASONIX.md (rendered)" "$rendered_md" "$RX_DIR/REASONIX.md"
       check_copy "reasonix settings.json (rendered)" "$rendered_settings" "$RX_DIR/settings.json"
       check_copy "reasonix AGENTS.md (copy of shared/agents/GLOBAL.md)" "$GLOBAL_MD" "$RX_DIR/AGENTS.md"
       check_rx_config
       rm -f "$rendered_md" "$rendered_settings"
     }
     ```

- [ ] Run `bash tests/install.test.sh` — expect PASS: `install.test: all 36 assertions passed`.
- [ ] Run `bash tests/run.sh` — expect every suite green.
- [ ] Commit:

  ```sh
  git add scripts/ai-stack tests/install.test.sh
  git commit -m "fix(install): render the derived repo root into deployed reasonix files"
  ```

---

### Task 4: Abort the pi settings merge on an unparseable settings.json

**Background.** `merge_pi_settings` in `scripts/ai-stack` (lines 93–123) merges `pi/settings.example.json` into `~/.pi/agent/settings.json` with an embedded node script. That script reads the live file with `try { live = JSON.parse(fs.readFileSync(livePath, 'utf8')); } catch { live = {}; }` and unconditionally writes the merge result at the end — so a live file that node cannot parse (a comment, a trailing comma) is treated as empty and every user key is silently destroyed on the next `install`. Fix: on parse failure, print a clear error to stderr and `process.exit(1)` before anything is written. No shell change is needed for propagation: `merge_pi_settings` runs `node - … <<'JS'` as a plain command under `set -eu`, so node exiting 1 aborts `install_pi` (and the whole script) with status 1, and the `info "merged $PI_DIR/settings.json (union)"` line that follows the `merge_pi_settings` call in `install_pi` never prints. Do not touch the similar-looking `try`/`catch` inside `check_pi_settings` (lines 144–146) — its catch already reports and exits 1; the quoted snippet below (with `catch { live = {}; }`) appears exactly once.

**Files:**
- Modify: `scripts/ai-stack`
- Test: `tests/install.test.sh`

**Interfaces:**
- Consumes: `merge_pi_settings` call site in `install_pi` (unchanged), `set -eu` error propagation.
- Produces: modified embedded node script inside `merge_pi_settings` — exits 1 with an error on stderr instead of defaulting `live` to `{}`.

**Steps:**

- [ ] Write the failing test. In `tests/install.test.sh`, insert this block immediately before the summary block (anchor: the line `if [ "$fail" -eq 0 ]; then` — the block lands after the Sweep 01 Task 3 section). The `set +e` / `rc` / `grep` shape mirrors the existing `# --- Task 4: config.toml verify ---` section:

  ```sh
  # --- Sweep 01 Task 4: unparseable pi settings.json must not be clobbered ---
  printf '%s\n' '{"defaultProvider": "deepseek",}' > "$TMP/.pi/agent/settings.json"
  cp "$TMP/.pi/agent/settings.json" "$TMP/settings.before"
  set +e
  run install --pi > "$TMP/merge-err.out" 2>&1
  rc=$?
  set -e
  if [ "$rc" -ne 0 ] && grep -q 'cannot parse' "$TMP/merge-err.out"; then
    pass=$((pass+1)); echo "ok: install --pi fails loudly on unparseable settings.json"
  else
    fail=$((fail+1)); echo "FAIL: install --pi on unparseable settings.json (rc=$rc, or error line missing)"
  fi
  assert "unparseable settings.json left byte-identical" \
    cmp -s "$TMP/settings.before" "$TMP/.pi/agent/settings.json"
  printf '%s\n' '{}' > "$TMP/.pi/agent/settings.json"
  run install --pi
  ```

  (The last two lines restore a parseable live file and re-merge, so the suite ends in a clean state.)

- [ ] Run `bash tests/install.test.sh` — expect FAIL, exactly these two (pre-fix, the merge succeeds with rc 0 and rewrites the file):

  ```
  FAIL: install --pi on unparseable settings.json (rc=0, or error line missing)
  FAIL: unparseable settings.json left byte-identical
  ```

  ending with `install.test: 2 assertion(s) failed`.

- [ ] Minimal implementation. In the `merge_pi_settings` heredoc in `scripts/ai-stack`, replace this verbatim snippet:

  ```js
  let live;
  try { live = JSON.parse(fs.readFileSync(livePath, 'utf8')); }
  catch { live = {}; }
  ```

  with:

  ```js
  let live;
  try { live = JSON.parse(fs.readFileSync(livePath, 'utf8')); }
  catch (e) {
    console.error('error: cannot parse ' + livePath + ' — fix or remove it, then re-run install');
    console.error('  ' + e.message);
    process.exit(1);
  }
  ```

- [ ] Run `bash tests/install.test.sh` — expect PASS: `install.test: all 38 assertions passed`.
- [ ] Run `bash tests/run.sh` — expect every suite green.
- [ ] Commit:

  ```sh
  git add scripts/ai-stack tests/install.test.sh
  git commit -m "fix(install): abort pi settings merge on unparseable settings.json"
  ```
