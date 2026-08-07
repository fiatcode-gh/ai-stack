# Sweep 10: Dead-Provider Collapse and the Verify Path-Existence Gate

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Delete the dead `minimax` and `zai` statusline provider surface, close the `verify --reasonix` hole that reports GREEN for a registered-but-missing skills directory, and clear the deferred-minor backlog so the 2026-08-05 sweep ends.

**Architecture:** Three independent changes. (1) A pure deletion in `pi/extensions/statusline.ts` and its tests — the shared fetch/classify/auth seam is KEPT, only the two dead providers' leaves are removed, and every doc comment that names them is re-anchored to a surviving provider. (2) A new existence check in `check_rx_config` in `scripts/ai-stack`, deliberately placed OUTSIDE the `rx_config_registered` predicate so the install-time note keeps its current meaning. (3) A batch of four small correctness-of-documentation fixes drawn from the sweep ledgers.

**Tech Stack:** POSIX `sh` (`scripts/ai-stack`, `tests/install.test.sh`), TypeScript loaded by Node's native type-stripping (`pi/extensions/statusline.ts`), dependency-free Node test scripts (`tests/*.test.mjs`). No package manager, no build step, no `node_modules` in this repo.

## Global Constraints

- **Baseline is green and must stay green:** `bash tests/run.sh` exits 0 with 13 suites PASS; `scripts/ai-stack verify` exits 0. Per-suite counts on the branch point: install 101, ai-memory 41, explore-upstream-drift 11, flow-skills-extension 24, flow-skills 106, memory-injector-parity 129, model-ladder 116, qwen-token-plan-catalog 66, skills-content-guard 185, statusline-extension 25, statusline 270.
- **`deepseek` must survive completely untouched.** It arrived 2026-08-04 as the harness DEFAULT provider and is the only live credit gauge. `QUOTA_HTTP.deepseek`, `parseDeepseekBalance`, `readDeepseekFetch`, `readDeepseekKey`, `DEEPSEEK_NO_KEY`, and the `credit` arm of the `Quota` union are all out of scope for deletion.
- **`openai-codex` must survive completely untouched**, including the `curl` child-process fetcher and every `CODEX_*` constant.
- **Do NOT touch `CATALOGS` in `pi/extensions/model-ladder.ts`**, its doc comments, `tests/model-ladder.test.mjs`, or `tests/qwen-token-plan-catalog.test.mjs`. The `MiniMax-M2.5` strings in those two test files are entries in FORBIDDEN/UNENTITLED exclusion lists — models the qwen catalog must NOT contain. They are about qwen's entitlements, not the dead statusline provider. Deleting them removes real coverage.
- **Do NOT touch `docs/superpowers/plans/*.md`** other than this file. Older plans are the historical record and legitimately name removed providers.
- **Do NOT touch `shared/skills/journal-update/references/voice.md`** — its MiniMax mention is example prose in a writing-style reference.
- **KEEP the shared quota seam.** After this deletion `classifyProviderFetch`, `readAuthKey`, `fetchProviderQuota` and `QUOTA_HTTP` each drop to one consumer. This is a ruled decision, not an oversight: they are exported and unit-tested as a contract, collapsing them would rewrite the live deepseek path, and provider churn on this harness is high. Do not inline them. Do not add a "TODO: collapse" comment either.
- **The `QuotaWindow[]` array abstraction stays.** `parseCodexUsage` returns `windows: secondary ? [primary, secondary] : [primary]` — it genuinely produces one OR two windows. Do not flatten it to a single window.
- **Negative controls are mandatory and have a validity precondition.** For every behaviour change, mutate the code and confirm the test reddens AND the runner exits non-zero. A control is INVALID unless you first print the mutation diff and prove it is non-empty, and confirm the mutated file still parses (`bash -n` for `sh`, `node --experimental-strip-types --check` or a successful import for `.ts`/`.mjs`). Beware pipes: `cmd | tail` reports `tail`'s exit status — capture `${PIPESTATUS[0]}` or redirect to a file first.
- **Prefer line-addressed `awk` over `perl -0pi -e "s/…/…/"` for mutating fixtures in controls.** The perl form has repeatedly died on embedded quotes, producing an empty diff that reads as a pass.
- **`grep` on this repo has misreported NOT-FOUND for patterns containing `$` or parentheses.** Use `grep -F` for literal strings, or diff against a saved copy.
- **Every reworded comment is a claim that needs evidence.** When you rewrite a doc comment, state in your report what the new comment asserts and the exact file:line whose code makes it true. A comment written to fix an inaccuracy has repeatedly introduced a new one in this codebase.
- **Commit per task**, Conventional Commits (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`).
- Do NOT push. Do NOT merge to `main`. Work only on branch `sweep-10-provider-collapse-and-verify-gate`.
- Do NOT delete anything under `.superpowers/sdd/` — those ledgers are the authoritative sweep record and are deliberately retained.

---

### Task 1: Delete the minimax and zai statusline surface

`pi/extensions/statusline.ts` and `tests/statusline.test.mjs` must change in ONE commit: the test file imports the symbols being deleted, so removing them from the source without amending the test in the same change breaks the import and reddens the entire suite.

**Files:**
- Modify: `pi/extensions/statusline.ts`
- Modify: `tests/statusline.test.mjs`
- Delete: `tests/fixtures/minimax/token-plan-remains-mid-window.json` (and the now-empty `tests/fixtures/minimax/` directory)
- Delete: `tests/fixtures/zai/quota-fresh-window.json` (and the now-empty `tests/fixtures/zai/` directory)

**Interfaces:**
- Consumes: nothing from earlier tasks — this is the first task.
- Produces: a `statusline.ts` whose only quota providers are `openai-codex` and `deepseek`. Task 2 documents this state in `pi/README.md` and must match it exactly.

#### Source deletions — `pi/extensions/statusline.ts`

Delete these symbols entirely:

| Symbol | Approx. line on branch point |
|---|---|
| `parseMinimaxQuota` | 182 |
| `MINIMAX_NO_KEY` | 212 |
| `readMinimaxKey` | 238 |
| `readMinimaxFetch` | 262 |
| `ZAI_NO_KEY` | 267 |
| `readZaiFetch` | 270 |
| `ZAI_INTERVAL_UNIT`, `ZAI_WEEKLY_UNIT` | 296-297 |
| `parseZaiQuota` | 318 |
| `readZaiKey` | 414 |
| `MINIMAX_QUOTA_URL` | 719 |
| `QUOTA_URL` (the zai one) | 718 |
| `QUOTA_HTTP.minimax`, `QUOTA_HTTP.zai` entries | 738-739 |
| `fetchMinimax`, `fetchZai` local consts | 815-816 |

Narrow the `QUOTA_HTTP` type from `Record<"minimax" | "zai" | "deepseek", QuotaHttpSource>` to `Record<"deepseek", QuotaHttpSource>`.

In `refreshQuota` (approx. 874-886), the guard and the dispatch both lose two arms:

```ts
		const p = provider;
		if (p !== "openai-codex" && p !== "deepseek") {
			quotaState = { kind: "none" };
			return;
		}
		const fetched = await (p === "deepseek" ? fetchDeepseek() : fetchCodex()).catch(
			(): QuotaFetch => ({ kind: "transient" }),
		);
```

Do NOT remove `finiteNumber` — `parseCodexUsage` and `parseDeepseekBalance` both use it.

#### Source doc comments — every one of these names a deleted provider

Each must be re-anchored to a surviving provider WITHOUT losing the fact it records. Verify each rewritten claim against the code before writing it.

1. **File header, ~lines 8-10** — drop the two sentences describing the minimax and zai gauges; keep the codex and deepseek sentences.
2. **`formatUsage`, ~line 116** — currently `/** Usage percent REMAINING (MiniMax's convention). Full "66.0%", compact "66%". */`. MiniMax is gone; the *convention* is not. Rewrite so it states that the gauge stores percent REMAINING (providers reporting CONSUMED are inverted at the reader boundary), without attributing it to a removed provider.
3. **`QuotaWindow`, ~lines 150-157** — the `endMs is nullable` rationale is currently anchored to Z.ai omitting `nextResetTime`. Re-anchor it to the surviving reason: `parseCodexUsage` treats `reset_at` as OPTIONAL (statusline.ts ~line 366, `const resetSec = finiteNumber(... .reset_at)` yielding `endMs: null`). Keep the "null means reset time unknown, not expired" distinction.
4. **`Quota` union, ~line 172** — `(MiniMax, Z.ai, Codex)` becomes `(Codex)`.
5. **`parseCodexUsage`, ~lines 346-356** — two separate citations of removed providers. `"flipped with 100 -, like Z.ai"` must lose the Z.ai comparison while keeping the inversion fact. `"reset_at is epoch SECONDS where MiniMax/Z.ai use milliseconds"` must keep the SECONDS-vs-milliseconds fact and the `~55-year countdown` consequence (this is what makes the `* 1000` at ~line 367 load-bearing) without citing removed parsers. The sentence `"requiring an ignorable field is exactly the mistake that broke the Z.ai parser when its 5-hour window went idle"` records a real historical lesson about a parser that no longer exists — reword it to state the rule (do not require a field the provider may legitimately omit) without pointing at deleted code.
6. **`readCodexToken`, ~line 448** — `"same file and conventions as readZaiKey"` must now point at `readDeepseekKey`.
7. **`QuotaHttpSource`, ~lines 726-731** — `"All three are GETs with no body"` is wrong after the deletion (one entry remains). Rewrite the count. The parenthetical `"(the old per-provider fetchers sent one out of cargo-culting, not need)"` refers to fetchers deleted in an earlier sweep; keep or drop it, but do not leave it implying the deleted minimax/zai fetchers.
8. **`refreshQuota`, ~lines 859-861** — the comment names `fetchMinimax` and `fetchZai` as the internally-guarded fetchers. Re-anchor to the surviving fetchers. The rest of that comment (why the `.catch` sits at the single fold site, the `session_start`/`Promise.all` consequence, the `quotaGuard` rationale) is still accurate and must be preserved.

#### Test changes — `tests/statusline.test.mjs`

This is the part where coverage silently dies. Classify EVERY minimax/zai occurrence into exactly one of two buckets:

**Bucket A — DELETE.** The check tests a deleted symbol. Remove the check and any fixture bound only to it.
- The `parseMinimaxQuota` block (~lines 128-153): `QUOTA_JSON` const, `quota picks general row`, `quota end epochs`, `quota malformed json -> null`, `quota no general row -> null`, `minimax direct fixture parses to two windows`, `minimax direct fixture keeps remaining percentages and epoch-ms resets`, `MINIMAX_NO_KEY has a plain missing-key label`.
- The `minimaxFixtures` / `minimaxMid` consts (~lines 49-50).
- The `parseZaiQuota` block (~lines 268-320): `ZAI_JSON` const, `zaiWith` helper, and all ten `zai …` checks.
- `ZAI_NO_KEY is the fatal missing-credential marker` (~line 408).
- The `minimax` and `zai` rows of the key-reader table (~lines 377-378) — keep the `deepseek` row and the loop.
- The `minimax` and `zai` rows of the fetch-classifier table (~lines 470-472) — keep the `deepseek` row and the loop.
- `QUOTA_HTTP minimax: …` and `QUOTA_HTTP zai: …` (~lines 502-509) — keep the `deepseek` one.
- The zai fresh-window block (~lines 633-645): the `zaiFreshWindow` fixture read and all six checks.
- The matching imports at the top of the file (~lines 15-31).

**Bucket B — RETARGET, DO NOT DELETE.** The check tests something that still exists and merely USES a minimax/zai-flavoured string as a value. Deleting these silently removes live coverage. Change the value to a surviving provider and keep the check:

| Line | What it really tests | Retarget to |
|---|---|---|
| ~120 | `prettyModel` strips the provider prefix | `prettyModel({ id: "deepseek/deepseek-v3.2" }) === "deepseek-v3.2"` |
| ~228-229, 233, 238 | layout renders full vs compact unavailable labels | `"deepseek auth failed"` / `"deepseek auth"` |
| ~372 | `readAuthKey` returns null for a missing provider entry | `authJson({ deepseek: { key: "dk" } })`, still querying `"moonshot"` |
| ~400, ~404 | `classifyProviderFetch` 401 path and 200+parse path with an INJECTED parser | `parseDeepseekBalance` with the existing `DS_BALANCE` payload |
| ~526, 530 | `applyFetch` fatal discards cached quota | `FATAL` labels become `"deepseek auth failed"` / `"deepseek auth"` |
| ~544-545 | renderer prints full vs compact unavailable label | `"deepseek auth failed"` / `"deepseek auth"` |
| ~678 | `readCodexToken` picks the codex entry when a SIBLING provider entry is present | sibling becomes `deepseek: { key: "dk" }` |
| ~703 | `readCodexToken` returns NO_LOGIN when only a foreign entry exists | `authJson({ deepseek: { key: "dk" } })` |
| ~815 | `buildGroups` renders an unavailable quota | `"deepseek auth failed"` / `"deepseek auth"` |

One comment also needs care: ~line 487 explains why the classifier statuses are named one-by-one rather than bundled, citing that "zai's and deepseek's equivalents were individually named". The REASON is still valid; the citation names a row you are deleting. Reword to keep the reason without referencing the removed row.

- [ ] **Step 1: Record the exact starting check count**

```bash
node tests/statusline.test.mjs | tail -2
```

Expected: `270/270 passed`. Write this number down — Step 5 reconciles against it.

- [ ] **Step 2: Build the reconciliation table BEFORE editing**

Produce a written table with one row per check you will delete (Bucket A) and one row per check you will retarget (Bucket B). Bucket B rows do not change the count. Compute: `270 - (count of Bucket A checks) = predicted final count`. Put this table and the predicted number in your report file. Do not start editing until the table exists — it is the only thing that catches a silently-lost check.

- [ ] **Step 3: Apply the source deletions and comment rewrites**

Follow the two source sections above.

- [ ] **Step 4: Apply the test deletions and retargets**

Follow the two buckets above. Delete the two fixture directories:

```bash
git rm -r tests/fixtures/minimax tests/fixtures/zai
```

- [ ] **Step 5: Run the suite and reconcile the count**

```bash
node tests/statusline.test.mjs | tail -2
```

Expected: `<predicted>/<predicted> passed`, where `<predicted>` is Step 2's number. **If the actual count does not equal the prediction, stop and reconcile** — a mismatch means a check was lost, duplicated, or misclassified. Do not adjust the prediction to match reality; find the discrepancy.

- [ ] **Step 6: Prove no dead-provider identifier survives**

```bash
grep -Fin -e minimax -e zai pi/extensions/statusline.ts tests/statusline.test.mjs
```

Expected: no output. (`grep -F` is required — plain `grep` has misreported on this repo.)

```bash
ls tests/fixtures/
```

Expected: no `minimax` or `zai` entries.

- [ ] **Step 7: Negative control — prove the RETARGETED checks still exercise real code**

This is the control that matters. A retargeted check that became a tautology would pass forever. Pick the three retargets that cover distinct code paths — `classifyProviderFetch` (~400), `readCodexToken`'s sibling-entry case (~678), and `prettyModel` (~120) — and for each: mutate the SOURCE function it covers, print the diff to prove it is non-empty, confirm the file still loads, run the suite, and confirm it reddens with a non-zero exit.

Example for `prettyModel` (statusline.ts ~line 133) — use line-addressed `awk`, not `perl`:

```bash
cp pi/extensions/statusline.ts /tmp/sl.orig.ts
awk 'NR==133 { print "\tif (model?.id) return model.id;"; next } { print }' \
  /tmp/sl.orig.ts > pi/extensions/statusline.ts
diff /tmp/sl.orig.ts pi/extensions/statusline.ts   # MUST be non-empty — read it
node tests/statusline.test.mjs > /tmp/ctl.out 2>&1; echo "EXIT=$?"
head -3 /tmp/ctl.out; tail -3 /tmp/ctl.out
cp /tmp/sl.orig.ts pi/extensions/statusline.ts
git diff --stat pi/extensions/statusline.ts
```

Expected: non-empty diff, `EXIT=1`, and a reported FAIL on `model strips provider prefix`.

**The control is INVALID if the run died on a load/syntax error instead** — that proves only that you broke the parse, not that the check covers the code. Distinguish them from the output: a valid control still prints the suite's normal check lines and ends with an `N/M passed` summary showing the failure; an invalid one aborts with a `SyntaxError`/`ERR_*` stack and no summary. If you see the latter, fix the mutation so the file still parses and re-run. Confirm the restore is clean before the next control.

- [ ] **Step 8: Run the full runner**

```bash
bash tests/run.sh > /tmp/run.out 2>&1; echo "EXIT=$?"; tail -16 /tmp/run.out
```

Expected: `EXIT=0`, 13 suites PASS. Every suite other than `statusline.test.mjs` must hold its baseline count exactly — in particular `statusline-extension.test.mjs` stays at 25 and `model-ladder.test.mjs` stays at 116. A change in either means scope leaked.

- [ ] **Step 9: Commit**

```bash
git add -A pi/extensions/statusline.ts tests/statusline.test.mjs tests/fixtures
git commit -m "refactor(statusline): remove the dead minimax and zai provider surface

Neither provider is authenticated on this harness and no .json or .toml
names either; they survived only as code and tests. The shared fetch,
classify and auth-read seam is kept deliberately — deepseek and codex
still use it, and provider churn here is high.

Doc comments that cited MiniMax or Z.ai for still-true facts (percent
REMAINING normalization, nullable reset epochs, seconds-vs-milliseconds)
are re-anchored to the surviving providers rather than dropped."
```

---

### Task 2: Update the pi README to the two-provider reality

**Files:**
- Modify: `pi/README.md:120-162`
- Modify: `tests/statusline-extension.test.mjs:74`

**Interfaces:**
- Consumes: the post-Task-1 state of `pi/extensions/statusline.ts` — exactly two quota providers, `openai-codex` and `deepseek`.
- Produces: nothing later tasks depend on.

The `extensions/statusline.ts` bullet currently describes four gauges and is followed by a `>` note block (~lines 153-162) whose entire purpose is to say two of them are dead code and point at the now-superseded plan `2026-07-30-two-provider-ladder-collapse.md`.

- [ ] **Step 1: Rewrite the statusline bullet**

Remove the MiniMax and Z.ai sentences (~lines 122-126). Keep the codex and deepseek descriptions verbatim. Two knock-on edits inside the same bullet:
- `"Percentages are always remaining, normalized across all providers — Z.ai and Codex report consumed, so their numbers are inverted at the reader boundary"` — drop Z.ai, keep Codex and the inversion fact.
- The fault-label list `(minimax key missing, minimax auth failed, zai key missing, codex login missing, codex token expired, curl missing, deepseek key missing, deepseek auth failed)` — remove the three dead labels. The remaining five must match the live constants in `statusline.ts` exactly; verify each against its `full:` string rather than transcribing from the README.
- `"pi-specific because all four quota sources are"` — the count is now two.

- [ ] **Step 2: Delete the dead-code note block**

Remove the whole `> **Two of those four gauges are currently dead code.** …` block (~lines 153-162). Its content is now false and its plan reference is superseded by this file.

One fact inside it is worth preserving in the surviving prose because it is still true and not stated elsewhere: `qwen-token-plan` has no gauge, and `settings.example.json` sets `defaultProvider` to `openai-codex` while the live `~/.pi/agent/settings.json` uses `deepseek`. Fold what survives into the bullet rather than dropping it silently.

- [ ] **Step 3: Fix the extension-test comment**

`tests/statusline-extension.test.mjs:74` reads:

```js
		// NOT one of {minimax, zai, openai-codex, deepseek}: refreshQuota
		// must take its no-network early return.
```

The set must match the post-Task-1 guard in `refreshQuota`:

```js
		// NOT one of {openai-codex, deepseek}: refreshQuota must take its
		// no-network early return.
```

- [ ] **Step 4: Verify the README claims against the source**

For every provider fact left in the bullet, confirm the matching line in `statusline.ts` — URLs against `CODEX_USAGE_URL` and `DEEPSEEK_BALANCE_URL`, fault labels against the `full:` strings, the credentials-location sentence against `authDir`. Report each claim with its file:line. Do not transcribe from the old README text.

- [ ] **Step 5: Confirm nothing regressed**

```bash
grep -Fin -e minimax -e zai pi/README.md tests/statusline-extension.test.mjs
```

Expected: no output.

```bash
bash tests/run.sh > /tmp/run.out 2>&1; echo "EXIT=$?"; tail -16 /tmp/run.out
```

Expected: `EXIT=0`, 13 PASS, `statusline-extension.test.mjs` still at 25 checks.

- [ ] **Step 6: Commit**

```bash
git add pi/README.md tests/statusline-extension.test.mjs
git commit -m "docs(pi): describe the two surviving statusline quota gauges

Drops the MiniMax and Z.ai descriptions and the dead-code note block that
existed only to flag them, now that the code is gone. The note's still-true
facts (qwen-token-plan has no gauge; example vs live defaultProvider) move
into the bullet."
```

---

### Task 3: Make verify fail when the registered skills path does not exist

`scripts/ai-stack:329` `rx_config_registered` text-matches the `[skills].paths` line in `config.toml` and stops. A `config.toml` registering a `shared/skills` that is absent from disk therefore passes `verify --reasonix` — reasonix loads zero skills and the gate reports GREEN.

**Files:**
- Modify: `scripts/ai-stack` — `check_rx_config` (~lines 361-369)
- Modify: `tests/install.test.sh`

**Interfaces:**
- Consumes: nothing from Tasks 1-2 (disjoint files).
- Produces: nothing later tasks depend on.

**Design constraint — do NOT fold the existence check into `rx_config_registered`.** That predicate has two callers with different meanings:
- `check_rx_config` (~line 362) — the verify gate.
- `install_reasonix` (~line 162) — `if ! rx_config_registered; then info "note: add $ROOT/shared/skills to [skills].paths in $RX_CONFIG"; fi`

If existence joined the predicate, a correctly-registered-but-missing path would make install print *"add … to [skills].paths"* — telling the user to add a line that is already there. `rx_config_registered` stays purely about registration; the existence check is a separate step in `check_rx_config` only.

The path to stat is `$ROOT/shared/skills` — the same path `check_rx_config`'s existing `fix:` line tells the user to register, and the path both the absolute (`want1`) and `~/` (`want2`) forms denote.

Registered-but-missing is a **fail** (exit 1), not a warning: it means a silently broken install, which is exactly what the gate exists to catch.

- [ ] **Step 1: Write the failing test**

Add to `tests/install.test.sh`, after the Sweep-05 Task 8 block (after the trailing-slash assertion, ~line 472). It uses a fixture repo built WITHOUT the `skills` bundle, so `shared/skills` is genuinely absent while `config.toml` registers it:

```sh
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
```

The second assertion is the pair that keeps the first honest: it pins that the new check reacts to the DIRECTORY and not to something incidental about the fixture.

- [ ] **Step 2: Run it and confirm it fails for the right reason**

```bash
bash tests/install.test.sh > /tmp/t3.out 2>&1; echo "EXIT=$?"; grep -n 'registered skills path' /tmp/t3.out
```

Expected: `EXIT=1`, and `FAIL: registered skills path that does not exist is rejected (rc=0, want 1)`. The `rc=0` is the bug — verify currently reports green. The second new assertion should already pass. If the first fails with any other `rc`, stop: the test is wrong, not the code.

- [ ] **Step 3: Implement the existence check**

In `scripts/ai-stack`, replace `check_rx_config` (~lines 361-369):

```sh
check_rx_config() {
  if ! rx_config_registered; then
    fail "reasonix config.toml missing [skills].paths for shared/skills"
    info "  fix: under a [skills] section in $RX_CONFIG, set:"
    info "  paths = [\"$ROOT/shared/skills\"]"
    return
  fi
  # Registration is a text match on config.toml; it says nothing about the
  # disk. A registered path that is absent (or is a file) makes reasonix load
  # zero skills while every text-level check still passes — a silent broken
  # install, which is precisely what this gate exists to catch. Deliberately
  # NOT folded into rx_config_registered: install_reasonix uses that predicate
  # to decide whether to print "add ... to [skills].paths", and that note would
  # be wrong for a path that IS registered.
  if [ ! -d "$ROOT/shared/skills" ]; then
    fail "reasonix config.toml registers $ROOT/shared/skills, which is not a directory"
    info "  fix: restore the directory, or point [skills].paths in $RX_CONFIG at the real one"
    return
  fi
  ok "reasonix config.toml [skills].paths registers shared/skills"
}
```

- [ ] **Step 4: Run the tests**

```bash
bash tests/install.test.sh > /tmp/t3.out 2>&1; echo "EXIT=$?"; tail -3 /tmp/t3.out
```

Expected: `EXIT=0`, `install.test: all 103 assertions passed` (101 + 2 new).

- [ ] **Step 5: Negative control A — revert the fix**

```bash
cp scripts/ai-stack /tmp/ai-stack.orig
# delete the `if [ ! -d ... ]` guard block added in Step 3
awk '/^  if \[ ! -d "\$ROOT\/shared\/skills" \]; then$/,/^  fi$/ { next } { print }' \
  /tmp/ai-stack.orig > scripts/ai-stack
diff /tmp/ai-stack.orig scripts/ai-stack   # MUST be non-empty — read it
sh -n scripts/ai-stack && echo "PARSES OK"
bash tests/install.test.sh > /tmp/ctlA.out 2>&1; echo "EXIT=$?"
grep -n 'registered skills path' /tmp/ctlA.out
cp /tmp/ai-stack.orig scripts/ai-stack
git diff --stat scripts/ai-stack
```

Expected: non-empty diff, `PARSES OK`, `EXIT=1`, the new assertion FAILing with `rc=0`.

- [ ] **Step 6: Negative control B — the discriminator from the ledger**

This is the control the whole task exists to enable. Before the fix, deleting `mkdir -p "$fxdir/shared/skills"` from `make_fixture_repo` left the suite at exit 0 with all assertions passing, because nothing stat-ed the directory. It must now redden.

```bash
cp tests/install.test.sh /tmp/it.orig.sh
awk 'NR==57 && /mkdir -p "\$fxdir\/shared\/skills"/ { next } { print }' \
  /tmp/it.orig.sh > tests/install.test.sh
diff /tmp/it.orig.sh tests/install.test.sh   # MUST be non-empty — read it
sh -n tests/install.test.sh && echo "PARSES OK"
bash tests/install.test.sh > /tmp/ctlB.out 2>&1; echo "EXIT=$?"
grep -c '^FAIL' /tmp/ctlB.out
cp /tmp/it.orig.sh tests/install.test.sh
git diff --stat tests/install.test.sh
```

Expected: non-empty diff, `PARSES OK`, `EXIT=1`, and at least one `FAIL`. Confirm the line number is still 57 before running — Step 1 added lines lower in the file, but if anything shifted it, re-derive rather than trusting the number.

- [ ] **Step 7: Confirm real-world verify is unaffected**

```bash
scripts/ai-stack verify; echo "EXIT=$?"
bash tests/run.sh > /tmp/run.out 2>&1; echo "RUN=$?"; tail -16 /tmp/run.out
```

Expected: both exit 0, 13 suites PASS. The real `shared/skills` exists, so the new check passes.

- [ ] **Step 8: Commit**

```bash
git add scripts/ai-stack tests/install.test.sh
git commit -m "fix(verify): reject a [skills].paths entry whose directory is missing

rx_config_registered text-matches the config.toml line and stops, so
verify --reasonix reported GREEN for a config registering a shared/skills
that does not exist — reasonix would load zero skills. The existence check
lives in check_rx_config, not in the predicate: install_reasonix uses the
predicate to decide whether to print the 'add ... to [skills].paths' note,
which would be wrong for a path that is already registered."
```

---

### Task 4: Close the deferred-minor residue

Four fixes drawn from the sweep ledgers. Every other deferred minor is struck as won't-fix by the controller in the same pass (ledger bookkeeping, not code).

Two items the ledgers list are already dead and must NOT be "fixed" — confirm and move on:
- *"the `ho#me` fixture omits the `chmod +x` its sibling RXFIX fixture does"* — obsolete. `make_fixture_repo` (`tests/install.test.sh:47`) chmods for every fixture, and `HASH_REPO` goes through it (line 363).
- *"the 'both entries' pin … Legitimate guard, imprecise comment"* — the assertion is `tests/install.test.sh:454`, named `superstring entry alongside the real entry is still accepted`, which states exactly what it pins. There is no inaccurate text in the tree.

**Files:**
- Modify: `scripts/ai-stack` — `link()` (~lines 55-61), `merge_pi_settings` node heredoc (~lines 203-217)
- Modify: `tests/install.test.sh` — `make_fixture_repo`'s `*)` arm (~lines 63-66), plus two new assertions

**Interfaces:**
- Consumes: the post-Task-3 `scripts/ai-stack` and `tests/install.test.sh`. Assertion count starts at 103.
- Produces: nothing.

#### 4a — `link()`: document and TEST the dangling-symlink path

Current code:

```sh
link() { # $1 target  $2 linkname — refuse to clobber a real file or directory
  if [ -e "$2" ] && [ ! -L "$2" ]; then
```

For a DANGLING symlink, `-e` is false (it follows the link to a missing target), so the guard does not fire and `ln -sfn` heals it. The healing is done by `-e` short-circuiting, not by the `! -L` arm. Nothing documents this and no test pins it, so a future "simplification" of the predicate — e.g. to `[ -e "$2" ] || [ -L "$2" ]` — would turn silent healing into a hard error.

- [ ] **Step 1: Write the failing test**

Add to `tests/install.test.sh`, immediately after the Task 3 block from the previous task:

```sh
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
```

- [ ] **Step 2: Run it and confirm it passes**

```bash
bash tests/install.test.sh > /tmp/t4.out 2>&1; echo "EXIT=$?"; grep -n 'dangling' /tmp/t4.out
```

Expected: `EXIT=0`, both new assertions `ok`. This test documents existing correct behaviour — it is a regression pin, so green now is correct. Step 3 proves it is not vacuous.

- [ ] **Step 3: Negative control — prove the pin is load-bearing**

Mutate `link()`'s predicate to the plausible "simplification" the comment warns about, and confirm the new assertion reddens:

```bash
cp scripts/ai-stack /tmp/ai-stack.orig
awk 'NR==56 { print "  if [ -e \"$2\" ] || [ -L \"$2\" ]; then"; next } { print }' \
  /tmp/ai-stack.orig > scripts/ai-stack
diff /tmp/ai-stack.orig scripts/ai-stack   # MUST be non-empty — read it
sh -n scripts/ai-stack && echo "PARSES OK"
bash tests/install.test.sh > /tmp/ctlC.out 2>&1; echo "EXIT=$?"
grep -n 'dangling' /tmp/ctlC.out
cp /tmp/ai-stack.orig scripts/ai-stack
git diff --stat scripts/ai-stack
```

Expected: non-empty diff, `PARSES OK`, `EXIT=1`, and `FAIL: install heals a dangling AGENTS.md symlink instead of failing`. Confirm line 56 is still the `if` before mutating.

This mutation will also redden several unrelated assertions — `[ -L ]` is true for every already-installed symlink, so re-running install over an existing deployment now hard-fails too. That is expected and does not invalidate the control: what matters is that the dangling assertion is among the failures. Do not "fix" the mutation to isolate it.

- [ ] **Step 4: Add the explanatory comment**

```sh
link() { # $1 target  $2 linkname — refuse to clobber a real file or directory
  # `-e` follows the link, so a DANGLING symlink makes this false and falls
  # through to `ln -sfn`, which re-points it — healing a broken link is
  # deliberate. The `! -L` arm only spares a live symlink pointing somewhere
  # else. Do not "simplify" to `[ -e ] || [ -L ]`: that turns healing into a
  # hard error. Pinned by the dangling-symlink assertions in tests/install.test.sh.
  if [ -e "$2" ] && [ ! -L "$2" ]; then
```

#### 4b — `make_fixture_repo`: name the failure instead of a bare abort

The `*)` arm (~lines 63-66) aborts without incrementing `fail` or printing a `FAIL:` line, so the runner reports a bare non-zero exit with no failing assertion named.

- [ ] **Step 5: Fix the guard**

```sh
      *)
        fail=$((fail+1))
        echo "FAIL: make_fixture_repo: unknown bundle '$fxbundle'" >&2
        exit 1
        ;;
```

Unreachable from any current call site; this is about the diagnostic when a future call site typos a bundle name.

#### 4c — `merge_pi_settings`: document which error wins

When BOTH the example and the live file hold a non-array value for the same key, the example's error always wins because it is checked first (`scripts/ai-stack:205` before `:213`). Reasonable, undocumented.

- [ ] **Step 6: Add the comment**

Above the `for (const key of ['extensions', 'skills', 'packages'])` loop at ~line 203, extend the existing comment block with:

```js
// The example is checked BEFORE the live file, so when both hold a bad value
// for the same key the example's error is the one reported. Deliberate: the
// example is repo-controlled and breaks install for every user, so it is the
// one to fix first.
```

#### 4d — pin that the install note prints under `--dry-run`

The `[skills].paths` note is a pure read plus `info`, so printing it during `--dry-run` is correct — but no assertion pins it either way.

- [ ] **Step 7: Add the assertion**

Extend the Sweep-05 Task 4 block (after the `note suppressed when config.toml already registers the path` assertion, ~line 343):

```sh
# The note is a pure read + info, never a write, so --dry-run must still show
# it: it is the one line telling the user about a step install cannot perform.
DRYNOTE_HOME="$TMP/drynote-home"
mkdir -p "$DRYNOTE_HOME"
HOME="$DRYNOTE_HOME" "$SCRIPT" install --reasonix --dry-run > "$TMP/drynote.out" 2>&1
assert "install --dry-run still prints the [skills].paths note" \
  grep -qF "note: add $ROOT/shared/skills" "$TMP/drynote.out"
assert "install --dry-run wrote nothing while printing the note" \
  sh -c "test ! -e \"$DRYNOTE_HOME/.reasonix\""
```

The second assertion keeps the first honest — it pins that the note appeared on a run that genuinely wrote nothing.

- [ ] **Step 8: Run everything**

```bash
bash tests/install.test.sh > /tmp/t4.out 2>&1; echo "EXIT=$?"; tail -3 /tmp/t4.out
```

Expected: `EXIT=0`, `install.test: all 107 assertions passed` (103 + 2 dangling + 2 dry-run note).

```bash
scripts/ai-stack verify; echo "VERIFY=$?"
bash tests/run.sh > /tmp/run.out 2>&1; echo "RUN=$?"; tail -16 /tmp/run.out
```

Expected: both 0, 13 suites PASS.

- [ ] **Step 9: Negative control for 4d**

```bash
cp scripts/ai-stack /tmp/ai-stack.orig
# neutralize the install-time note (the `info "note: add ...` line, ~line 163)
awk '/info "note: add \$ROOT\/shared\/skills/ { next } { print }' \
  /tmp/ai-stack.orig > scripts/ai-stack
diff /tmp/ai-stack.orig scripts/ai-stack   # MUST be non-empty — read it
sh -n scripts/ai-stack && echo "PARSES OK"
bash tests/install.test.sh > /tmp/ctlD.out 2>&1; echo "EXIT=$?"
grep -n 'dry-run still prints' /tmp/ctlD.out
cp /tmp/ai-stack.orig scripts/ai-stack
git diff --stat scripts/ai-stack
```

Expected: non-empty diff, `PARSES OK`, `EXIT=1`, the dry-run note assertion FAILing. (4b's arm is unreachable and has no control; say so in the report rather than inventing one.)

- [ ] **Step 10: Commit**

```bash
git add scripts/ai-stack tests/install.test.sh
git commit -m "fix: close the deferred-minor residue from the 2026-08-05 sweep

- link(): document that a dangling symlink is healed because -e follows the
  link and short-circuits, not by the ! -L arm, and pin it with a test so a
  future rewrite of the predicate cannot silently break healing.
- make_fixture_repo: the unknown-bundle guard now names a failing assertion
  instead of aborting bare.
- merge_pi_settings: record that the example-side error wins when both the
  example and live file hold a bad value for the same key.
- pin that install --dry-run still prints the [skills].paths note."
```

---

## Post-plan controller work (not a dispatched task)

After Task 4 lands, strike the remaining deferred minors from the four sweep ledgers by appending a Sweep-10 disposition line to each `progress.md` — one line per struck minor, each with its ruling. Do NOT delete the ledgers or rewrite their history; append only. Then mark both backlog items DONE on `[[AI Stack Backlog]]` in weft and log the session via `journal-update` under a `## [[AI Stack]]` heading.
