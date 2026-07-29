# Codex Quota in the pi Statusline — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On an `openai-codex` model, pi's statusline shows real Codex Plus plan usage (remaining % + reset countdown), sourced from a curl poll of `chatgpt.com/backend-api/codex/usage` with pi's own stored token.

**Architecture:** `Quota` generalizes from two hardcoded windows to a 1–2 element windows list (MiniMax/Z.ai rendering stays byte-identical). A new codex branch in `refreshQuota` composes `readCodexToken` (pi's `auth.json`) → a `curl` child process (auth headers fed over stdin, never argv/disk/env) → `readCodexFetch` classification → the existing `applyFetch`/`buildGroups`/`layout` pipeline. Also fixes `sumTokenStats` so `CH%` is session-cumulative.

**Tech Stack:** TypeScript (pi extension, Node type-stripping), Node built-ins only (`node:child_process`, `node:fs`), dependency-free test harness (`tests/statusline.test.mjs`, `check(name, cond)`).

**Spec:** `docs/superpowers/specs/2026-07-29-codex-quota-statusline-design.md` — read it before starting any task.

## Global Constraints

- **No new dependencies.** Node built-ins only.
- **`pi/extensions/statusline.ts` module scope may contain only `import type`.** Runtime imports go inside the default export via `await import()`. The test harness loads the `.ts` via Node type-stripping with no `node_modules`.
- **Nothing in the quota path may throw.** Every fault resolves to a `QuotaFetch` variant. Exported pure functions must be total.
- **Never log, echo, or persist a credential.** The codex token travels only: `auth.json` → memory → curl's stdin. Never argv, never env, never a file, never a fixture, never test output.
- **Fault labels are plain words, never color-coded** (deuteranomaly — greyscale legible).
- **Percentages normalize to REMAINING** at the reader boundary (codex `used_percent` is consumed → flip `100 −`).
- **`reset_at` is epoch SECONDS** → convert `× 1000` to `endMs`.
- **Fixtures live in `tests/fixtures/codex/` and are tracked in git** — never `.superpowers/` (gitignored; caused ENOENT on fresh clones before).
- Conventional Commits. Work on branch `feat/codex-quota-statusline` (already created). Never commit to `main`.
- Gate: `sh tests/run.sh` green before every commit.
- The repo uses **tabs** for indentation in `.ts` files; the test file also uses tabs. Match the surrounding style exactly.

## File Structure

- **Modify** `pi/extensions/statusline.ts` — all pure additions (types, parsers, readers, classifier) at module scope; the impure curl fetcher and dispatch inside the default export. This file deliberately holds the whole extension (established pattern); no split.
- **Modify** `tests/statusline.test.mjs` — migrated + new checks.
- **Create** `tests/fixtures/codex/usage-plus-midwindow.json` — real capture, identity-redacted.
- **Create** `tests/fixtures/codex/usage-plus-fresh-window.json` — synthetic fresh-window state.
- **Create** `tests/fixtures/codex/cf-challenge.html` — real Cloudflare challenge page head.
- **Modify** `pi/README.md` — statusline bullet gains the codex source.

---

### Task 1: Generalize `Quota` to a windows list

The type change and the migration of both existing parsers and all existing tests, in one atomic commit. Rendering for MiniMax/Z.ai must stay byte-identical — the migrated render tests keep their exact expected strings.

**Files:**
- Modify: `pi/extensions/statusline.ts` (interface `Quota` ~line 103, `parseMinimaxQuota` ~111, `parseZaiQuota` ~251, `buildGroups` right-group ~375)
- Test: `tests/statusline.test.mjs`

**Interfaces:**
- Consumes: existing `QuotaFetch`, `QuotaState`, `buildGroups`, `layout` (unchanged aside from the `Quota` payload shape).
- Produces: `interface QuotaWindow { remainingPct: number; endMs: number | null }` and `interface Quota { windows: QuotaWindow[] }` (exported). `parseMinimaxQuota(json): Quota | null` and `parseZaiQuota(json): Quota | null` now return `{ windows: [interval, weekly] }`. `buildGroups` renders any 1–2-window quota; render-time stale downgrade fires when **any** window's non-null `endMs` is in the past. Later tasks build `Quota` values with 1 window.

- [ ] **Step 1: Migrate the quota-shape tests and add the new-behavior tests (failing first)**

In `tests/statusline.test.mjs`, apply ALL of the following edits:

1. mmx parser checks (~line 92):

```js
let q = parseMinimaxQuota(QUOTA_JSON);
check("quota picks general row", q && q.windows.length === 2 && q.windows[0].remainingPct === 66 && q.windows[1].remainingPct === 23);
check("quota end epochs", q && q.windows[0].endMs === 1784091600000 && q.windows[1].endMs === 1784505600000);
```

2. `readMinimaxFetch` ok-checks (two places, ~lines 127 and 176): replace `f.quota.intervalRemainingPct === 66` with `f.quota.windows[0].remainingPct === 66`.

3. `snap.quota` (~line 191):

```js
	quota: { kind: "ok", quota: { windows: [{ remainingPct: 66, endMs: 1_000_000 }, { remainingPct: 23, endMs: 100_000_000 }] } },
```

4. zai parser checks (~line 288):

```js
let z = parseZaiQuota(ZAI_JSON);
check("zai interval consumed 3 -> 97 remaining", z && z.windows[0].remainingPct === 97);
check("zai weekly consumed 30 -> 70 remaining", z && z.windows[1].remainingPct === 70);
check("zai reset epochs", z && z.windows[0].endMs === 1785218214275 && z.windows[1].endMs === 1785519184998);
```

5. zai boundary check body (~line 318): `b && b.windows[0].remainingPct === 100 && b.windows[1].remainingPct === 0`.

6. `readZaiFetch` 200-check (~line 354): `f.quota.windows[0].remainingPct === 97`.

7. `applyFetch` block quotas (~line 363):

```js
const Q1 = { windows: [{ remainingPct: 66, endMs: 1_000_000 }, { remainingPct: 23, endMs: 100_000_000 }] };
const Q2 = { windows: [{ remainingPct: 10, endMs: 2_000_000 }, { remainingPct: 5, endMs: 200_000_000 }] };
```

8. Expiry-downgrade checks (~line 388) — index into windows, and pin the new any-window rule:

```js
check("ok past first-window reset downgrades to stale", withQuota(OKQ, Q1.windows[0].endMs + 1).startsWith("~"));
check("ok exactly at first-window reset is not yet stale", withQuota(OKQ, Q1.windows[0].endMs).startsWith("66.0%"));
check("ok past SECOND window reset also downgrades (any window)", withQuota(OKQ, Q1.windows[1].endMs + 1).startsWith("~"));
```

9. zai fresh-window fixture checks (~line 458):

```js
const zf = parseZaiQuota(zaiFreshWindow);
check("zai fresh window parses despite the missing nextResetTime", zf !== null);
check("zai fresh window: 0 consumed -> 100 remaining", zf && zf.windows[0].remainingPct === 100);
check("zai fresh window: interval reset unknown -> null", zf && zf.windows[0].endMs === null);
check("zai fresh window: weekly still fully populated", zf && zf.windows[1].remainingPct === 51 && zf.windows[1].endMs === 1785519184998);
```

10. Unknown-reset rendering block (~line 475) — replace the old object spreads with explicit windows lists (the spreads `{ ...unknownReset, intervalEndMs: … }` no longer type-make sense):

```js
const unknownReset = { windows: [{ remainingPct: 100, endMs: null }, { remainingPct: 51, endMs: 200_000_000 }] };
const rNull = plain(buildGroups({ ...snap, quota: { kind: "ok", quota: unknownReset }, now: 0 }).rightFull);
check("unknown interval reset still renders the percentage", rNull.includes("100.0%"));
check("unknown interval reset renders no interval timer", rNull === "100.0% | 51.0% 2d7h33m");
check("unknown interval reset does NOT force stale", !rNull.startsWith("~"));
check(
	"unknown weekly reset drops only the weekly timer",
	plain(buildGroups({ ...snap, quota: { kind: "ok", quota: { windows: [{ remainingPct: 100, endMs: 1_000_000 }, { remainingPct: 51, endMs: null }] } }, now: 0 }).rightFull) === "100.0% 16m | 51.0%",
);
check(
	"both resets unknown renders percentages only",
	plain(buildGroups({ ...snap, quota: { kind: "ok", quota: { windows: [{ remainingPct: 100, endMs: null }, { remainingPct: 51, endMs: null }] } }, now: 0 }).rightFull) === "100.0% | 51.0%",
);
check(
	"a null reset never triggers the expiry downgrade",
	!plain(buildGroups({ ...snap, quota: { kind: "ok", quota: { windows: [{ remainingPct: 100, endMs: null }, { remainingPct: 51, endMs: null }] } }, now: 9_999_999_999 }).rightFull).startsWith("~"),
);
```

Note the last check deliberately uses an all-null-reset quota, NOT `unknownReset`: `unknownReset`'s weekly window has `endMs: 200_000_000`, which `now: 9_999_999_999` has passed — under the new any-window rule that correctly makes it stale, which would defeat the check's purpose (pinning that *null* never triggers the downgrade).

(Keep the `"stale still marks a null-reset quota when the fetch actually failed"` check, migrated to `unknownReset` as redefined above.)

11. NEW single-window rendering checks — add right after the `withQuota` helpers block:

```js
// A one-window quota (codex Plus shape) renders a single gauge, no separator.
const ONE_WINDOW = { kind: "ok", quota: { windows: [{ remainingPct: 82, endMs: 1_000_000 }] } };
check("single-window quota renders one gauge, no separator", withQuota(ONE_WINDOW) === "82.0% 16m");
check("single-window compact", withQuotaCompact(ONE_WINDOW) === "82% 16m");
check("single-window stale prefixes tilde", withQuota({ kind: "stale", quota: ONE_WINDOW.quota }).startsWith("~82.0%"));
check("single-window with null reset renders bare percentage", withQuota({ kind: "ok", quota: { windows: [{ remainingPct: 82, endMs: null }] } }) === "82.0%");
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node tests/statusline.test.mjs`
Expected: FAIL — parser checks read `.windows` of the old shape (undefined), render checks mismatch.

- [ ] **Step 3: Implement the windows-list shape in `statusline.ts`**

Replace the `Quota` interface (keep the doc-comment's nullable-reset rationale, reworded for the list):

```ts
/**
 * One provider usage window, normalized to percent REMAINING.
 *
 * `endMs` is nullable because Z.ai omits `nextResetTime` on a bucket whose
 * consumption is 0 — a window that rolled over unused has no reset scheduled.
 * A null means "reset time unknown", not "expired": the renderer drops that
 * countdown and keeps the percentage.
 */
export interface QuotaWindow {
	remainingPct: number;
	endMs: number | null;
}

/**
 * A provider's usage windows (1–2, soonest-reset first). MiniMax and Z.ai
 * report [rolling-interval, weekly]; the Codex Plus plan reports a single
 * weekly window. The renderer joins windows with " | " and renders one gauge
 * per window, so providers with different window counts share one path.
 */
export interface Quota {
	windows: QuotaWindow[];
}
```

`parseMinimaxQuota` (same validation strength — all four fields must be numbers):

```ts
/** Parse `mmx quota show --output json`; null on any fault. */
export function parseMinimaxQuota(json: string): Quota | null {
	try {
		const data = JSON.parse(json);
		const row = data?.model_remains?.find((m: { model_name?: string }) => m.model_name === "general");
		if (!row) return null;
		const fields = [
			row.current_interval_remaining_percent,
			row.end_time,
			row.current_weekly_remaining_percent,
			row.weekly_end_time,
		];
		if (fields.some((v) => typeof v !== "number")) return null;
		return {
			windows: [
				{ remainingPct: row.current_interval_remaining_percent, endMs: row.end_time },
				{ remainingPct: row.current_weekly_remaining_percent, endMs: row.weekly_end_time },
			],
		};
	} catch {
		return null;
	}
}
```

`parseZaiQuota` — only the return statement changes:

```ts
		// absent/garbage nextResetTime -> null (unknown), not a parse failure
		return {
			windows: [
				{ remainingPct: 100 - ip, endMs: finiteNumber(interval.nextResetTime) },
				{ remainingPct: 100 - wp, endMs: finiteNumber(weekly.nextResetTime) },
			],
		};
```

`buildGroups` right-group — the window helper takes a `QuotaWindow`, gauges are built by flatMap, and the stale rule generalizes:

```ts
		const right = (compact: boolean): Token[] => {
			const st = s.quota;
			if (st.kind === "none") return [];
			if (st.kind === "unavailable") return [{ text: compact ? st.compact : st.full, color: COLORS.cyanBright }];
			const q = st.quota;
			// An "ok" with ANY known reset already passed is provably out of date —
			// mark it stale even though no fetch failed. Expiry happens between
			// polls, so it can only be detected here, at render. A null reset is
			// UNKNOWN, not expired: it must not trigger the downgrade.
			const stale = st.kind === "stale" || q.windows.some((w) => w.endMs !== null && s.now > w.endMs);
			// A window with no known reset renders its percentage and drops the
			// countdown — the gauge is still true, only the timer is unknown.
			const window = (w: QuotaWindow): Token[] =>
				w.endMs === null
					? [{ text: formatUsage(w.remainingPct, compact), color: COLORS.cyanBright }]
					: [
							{ text: formatUsage(w.remainingPct, compact), color: COLORS.cyanBright },
							sep(" "),
							{ text: compactDuration(w.endMs - s.now), color: COLORS.cyan },
						];
			const gauges: Token[] = q.windows.flatMap((w, i) => (i > 0 ? [sep(compact ? "|" : " | "), ...window(w)] : window(w)));
			return stale ? [{ text: "~", color: COLORS.gray }, ...gauges] : gauges;
		};
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `node tests/statusline.test.mjs`
Expected: PASS, all checks (count grows by the new single-window/any-window checks).

- [ ] **Step 5: Run the full gate and commit**

```bash
sh tests/run.sh
git add pi/extensions/statusline.ts tests/statusline.test.mjs
git commit -m "refactor(pi): generalize Quota to a windows list

MiniMax/Z.ai render byte-identically as two-window lists; the codex Plus
plan reports a single weekly window and now fits without a parallel
rendering path. Stale downgrade fires when any window's known reset has
passed."
```

---

### Task 2: `sumTokenStats` cumulative hit rate

**Files:**
- Modify: `pi/extensions/statusline.ts` (`sumTokenStats`, ~line 300)
- Test: `tests/statusline.test.mjs` (stats block, ~line 257)

**Interfaces:**
- Consumes: `TokenStats` (unchanged shape).
- Produces: `sumTokenStats` unchanged signature; `hitRate` is now cumulative `cacheRead / (input + cacheRead + cacheWrite)` over ALL messages, `null` only when the total prompt is 0.

- [ ] **Step 1: Update the hit-rate tests (failing first)**

Replace the `"stats hitRate = latest msg"` check and the two statsline expectations, and add the trailing-zero-prompt regression:

```js
const st = sumTokenStats(usages);
check("stats sums fields", st.input === 300 && st.output === 60 && st.cacheRead === 900 && st.cacheWrite === 50);
check("stats hitRate cumulative over all messages", st.hitRate === 72); // 900/(300+900+50)*100
check("stats empty -> zero + null hit", (() => { const z = sumTokenStats([]); return z.input === 0 && z.hitRate === null; })());
check("stats zero prompt -> null hit", sumTokenStats([{ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }]).hitRate === null);
check("stats trailing zero-prompt message does not null the session rate", sumTokenStats([
	{ input: 100, output: 0, cacheRead: 300, cacheWrite: 0 },
	{ input: 0, output: 5, cacheRead: 0, cacheWrite: 0 },
]).hitRate === 75); // 300/(100+300)*100

check("statsline full", buildStatsLine(st) === "↑300 ↓60 R900 W50 CH72.0%");
check("statsline compact hitrate no decimal", buildStatsLine(st, true) === "↑300 ↓60 R900 W50 CH72%");
```

(The remaining statsline checks — `"omits zero parts"`, `"suppresses CH when hitRate null"`, `"compact scales tokens"` — pass literal `TokenStats` objects and stay as they are.)

- [ ] **Step 2: Run tests to verify the new checks fail**

Run: `node tests/statusline.test.mjs`
Expected: FAIL on `"stats hitRate cumulative"` (current code yields 75, the last message's rate) and the two statsline strings.

- [ ] **Step 3: Fix `sumTokenStats`**

```ts
export function sumTokenStats(
	usages: { input: number; output: number; cacheRead: number; cacheWrite: number }[],
): TokenStats {
	const t: TokenStats = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, hitRate: null };
	for (const u of usages) {
		t.input += u.input;
		t.output += u.output;
		t.cacheRead += u.cacheRead;
		t.cacheWrite += u.cacheWrite;
	}
	// Cumulative over the whole session, not the last message's ratio — a
	// trailing zero-prompt message must not null out an established rate.
	const prompt = t.input + t.cacheRead + t.cacheWrite;
	t.hitRate = prompt > 0 ? (t.cacheRead / prompt) * 100 : null;
	return t;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `node tests/statusline.test.mjs`
Expected: PASS.

- [ ] **Step 5: Run the full gate and commit**

```bash
sh tests/run.sh
git add pi/extensions/statusline.ts tests/statusline.test.mjs
git commit -m "fix(pi): make the statusline CH% cumulative across the session

sumTokenStats assigned hitRate inside the per-message loop, so the footer
showed the LAST message's cache hit rate and went blank whenever that
message had zero prompt tokens."
```

---

### Task 3: Codex fixtures + `parseCodexUsage`

**Files:**
- Create: `tests/fixtures/codex/usage-plus-midwindow.json`
- Create: `tests/fixtures/codex/usage-plus-fresh-window.json`
- Modify: `pi/extensions/statusline.ts` (new parser, place after `parseZaiQuota`)
- Test: `tests/statusline.test.mjs`

**Interfaces:**
- Consumes: `Quota`/`QuotaWindow` from Task 1; the existing `finiteNumber` helper.
- Produces: `parseCodexUsage(json: string): Quota | null` (exported) — 1 window from `rate_limit.primary_window`, plus a 2nd if a well-formed `secondary_window` is present.

- [ ] **Step 1: Create the fixtures**

`tests/fixtures/codex/usage-plus-midwindow.json` — real payload captured live 2026-07-29 from `GET https://chatgpt.com/backend-api/codex/usage`; `user_id`/`account_id`/`email` redacted (the parser never reads them). Verbatim:

```json
{
  "user_id": "REDACTED",
  "account_id": "REDACTED",
  "email": "REDACTED",
  "plan_type": "plus",
  "rate_limit": {
    "allowed": true,
    "limit_reached": false,
    "primary_window": {
      "used_percent": 18,
      "limit_window_seconds": 604800,
      "reset_after_seconds": 535411,
      "reset_at": 1785832022
    },
    "secondary_window": null
  },
  "code_review_rate_limit": null,
  "additional_rate_limits": null,
  "credits": {
    "has_credits": false,
    "unlimited": false,
    "overage_limit_reached": false,
    "balance": "0",
    "approx_local_messages": [
      0,
      0
    ],
    "approx_cloud_messages": [
      0,
      0
    ]
  },
  "spend_control": {
    "reached": false,
    "individual_limit": null
  },
  "rate_limit_reached_type": null,
  "promo": null,
  "rate_limit_reset_credits": {
    "available_count": 0,
    "applicable_available_count": 0
  }
}
```

`tests/fixtures/codex/usage-plus-fresh-window.json` — SYNTHETIC (constructed, not captured): the fresh/idle-window state that broke Z.ai and could not be sampled live. `used_percent` 0, no `reset_at`:

```json
{
  "_note": "SYNTHETIC fixture — constructed, not captured. Fresh window: 0 used, no reset scheduled. The real capture is usage-plus-midwindow.json.",
  "plan_type": "plus",
  "rate_limit": {
    "allowed": true,
    "limit_reached": false,
    "primary_window": {
      "used_percent": 0,
      "limit_window_seconds": 604800
    },
    "secondary_window": null
  },
  "credits": {
    "has_credits": false,
    "unlimited": false,
    "balance": "0"
  }
}
```

- [ ] **Step 2: Write the failing tests**

Append to `tests/statusline.test.mjs` (import `parseCodexUsage` in the import block at the top):

```js
// parseCodexUsage — codex reports percent CONSUMED (flip to remaining) and
// reset_at in epoch SECONDS (convert to ms). The Plus plan exposes a single
// weekly window: primary_window only, secondary_window null.
const codexFixtures = path.join(here, "fixtures/codex");
const codexMid = readFileSync(path.join(codexFixtures, "usage-plus-midwindow.json"), "utf8");
const codexFresh = readFileSync(path.join(codexFixtures, "usage-plus-fresh-window.json"), "utf8");

let c = parseCodexUsage(codexMid);
check("codex real fixture parses to one window", c !== null && c.windows.length === 1);
check("codex used 18 -> 82 remaining (consumed->remaining flip)", c && c.windows[0].remainingPct === 82);
check("codex reset_at epoch seconds -> endMs milliseconds", c && c.windows[0].endMs === 1785832022000);

let cf = parseCodexUsage(codexFresh);
check("codex fresh window parses", cf !== null && cf.windows.length === 1);
check("codex fresh window: 0 used -> 100 remaining", cf && cf.windows[0].remainingPct === 100);
check("codex fresh window: missing reset_at -> endMs null", cf && cf.windows[0].endMs === null);

const codexWith = (rate_limit) => JSON.stringify({ plan_type: "plus", rate_limit });
check("codex secondary window present -> two windows", (() => {
	const q = parseCodexUsage(codexWith({
		primary_window: { used_percent: 40, reset_at: 100 },
		secondary_window: { used_percent: 10, reset_at: 200 },
	}));
	return q && q.windows.length === 2 && q.windows[0].remainingPct === 60 && q.windows[0].endMs === 100_000 && q.windows[1].remainingPct === 90 && q.windows[1].endMs === 200_000;
})());
check("codex malformed secondary dropped, primary kept", (() => {
	const q = parseCodexUsage(codexWith({ primary_window: { used_percent: 40, reset_at: 100 }, secondary_window: { reset_at: 200 } }));
	return q && q.windows.length === 1;
})());
check("codex missing used_percent -> null", parseCodexUsage(codexWith({ primary_window: { reset_at: 100 } })) === null);
check("codex string used_percent -> null (no arithmetic on digit strings)", parseCodexUsage(codexWith({ primary_window: { used_percent: "18", reset_at: 100 } })) === null);
check("codex string reset_at -> endMs null, parse still ok", (() => {
	const q = parseCodexUsage(codexWith({ primary_window: { used_percent: 18, reset_at: "soon" } }));
	return q && q.windows[0].endMs === null;
})());
check("codex boundary 0 used -> 100 remaining, 100 used -> 0 remaining", (() => {
	const a = parseCodexUsage(codexWith({ primary_window: { used_percent: 0, reset_at: 1 } }));
	const b = parseCodexUsage(codexWith({ primary_window: { used_percent: 100, reset_at: 1 } }));
	return a && a.windows[0].remainingPct === 100 && b && b.windows[0].remainingPct === 0;
})());
check("codex malformed json -> null", parseCodexUsage("{not json") === null);
check("codex missing rate_limit -> null", parseCodexUsage(JSON.stringify({ plan_type: "plus" })) === null);
check("codex missing primary_window -> null", parseCodexUsage(JSON.stringify({ rate_limit: { secondary_window: { used_percent: 1 } } })) === null);
check("codex credits/spend_control absent entirely -> still parses", parseCodexUsage(codexWith({ primary_window: { used_percent: 5, reset_at: 9 } })) !== null);
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `node tests/statusline.test.mjs`
Expected: FAIL — `parseCodexUsage` is not exported (import error) or checks fail.

- [ ] **Step 4: Implement `parseCodexUsage`**

Place after `parseZaiQuota` in `statusline.ts`:

```ts
/**
 * Parse `GET chatgpt.com/backend-api/codex/usage`; null on any fault.
 *
 * Codex reports percent CONSUMED (`used_percent`) where the gauge stores
 * REMAINING — flipped with `100 -`, like Z.ai. `reset_at` is epoch SECONDS
 * where mmx/zai use milliseconds; unconverted it renders a ~55-year countdown.
 *
 * `reset_at` is OPTIONAL: no captured payload covers a fresh/idle window, and
 * requiring an ignorable field is exactly the mistake that broke the Z.ai
 * parser when its 5-hour window went idle. `used_percent` stays mandatory on
 * `primary_window` (a window without it says nothing); a malformed
 * `secondary_window` is dropped rather than failing the whole reading. The
 * Plus plan currently sends `secondary_window: null` — a single weekly window.
 * `credits`, `spend_control`, `plan_type` etc. are tolerated and ignored.
 */
export function parseCodexUsage(json: string): Quota | null {
	try {
		const rl = JSON.parse(json)?.rate_limit;
		if (!rl || typeof rl !== "object") return null;
		const window = (w: unknown): QuotaWindow | null => {
			if (!w || typeof w !== "object") return null;
			const used = finiteNumber((w as { used_percent?: unknown }).used_percent);
			if (used === null) return null;
			const resetSec = finiteNumber((w as { reset_at?: unknown }).reset_at);
			return { remainingPct: 100 - used, endMs: resetSec === null ? null : resetSec * 1000 };
		};
		const primary = window(rl.primary_window);
		if (!primary) return null;
		const secondary = window(rl.secondary_window);
		return { windows: secondary ? [primary, secondary] : [primary] };
	} catch {
		return null;
	}
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `node tests/statusline.test.mjs`
Expected: PASS.

- [ ] **Step 6: Run the full gate and commit**

```bash
sh tests/run.sh
git add tests/fixtures/codex/usage-plus-midwindow.json tests/fixtures/codex/usage-plus-fresh-window.json pi/extensions/statusline.ts tests/statusline.test.mjs
git commit -m "feat(pi): parse the codex usage payload into quota windows

Real Plus-plan capture as the primary fixture (identity fields redacted);
synthetic fresh-window fixture pins the state that broke the zai parser.
used_percent flips to remaining; reset_at converts seconds->ms and is
optional."
```

---

### Task 4: `readCodexToken` — pi's credential store, expiry-aware

**Files:**
- Modify: `pi/extensions/statusline.ts` (place after `readZaiKey`)
- Test: `tests/statusline.test.mjs`

**Interfaces:**
- Consumes: nothing new.
- Produces (exported):

```ts
export const CODEX_NO_LOGIN: QuotaFetch;      // fatal: "codex login missing" / "no login"
export const CODEX_TOKEN_EXPIRED: QuotaFetch; // fatal: "codex token expired" / "codex auth"
export type CodexCredential =
	| { kind: "ok"; access: string; accountId: string | null }
	| { kind: "fatal"; full: string; compact: string };
export function readCodexToken(
	env: NodeJS.ProcessEnv,
	readFile: (path: string) => string,
	nowMs: number,
): CodexCredential;
```

- [ ] **Step 1: Write the failing tests**

Append (import `readCodexToken`, `CODEX_NO_LOGIN`, `CODEX_TOKEN_EXPIRED` at the top):

```js
// readCodexToken — pi's own openai-codex oauth entry, expiry-aware. "expired"
// and "missing" are distinct fatals because the fixes differ: expired
// self-heals on the next codex turn (pi refreshes the store); missing needs
// pi /login.
const codexAuth = (entry) => () => JSON.stringify({ "openai-codex": entry, zai: { type: "api_key", key: "zk" } });
const T_NOW = 1_000_000;

check("codex token ok", (() => {
	const c = readCodexToken({ HOME: "/h" }, codexAuth({ type: "oauth", access: "tok-a", refresh: "r", expires: T_NOW + 1, accountId: "acc-1" }), T_NOW);
	return c.kind === "ok" && c.access === "tok-a" && c.accountId === "acc-1";
})());
check(
	"codex token reads auth.json under HOME/.pi/agent",
	readCodexToken({ HOME: "/h" }, (p) => (p === "/h/.pi/agent/auth.json" ? codexAuth({ access: "tok-a" })() : throws()), T_NOW).kind === "ok",
);
check(
	"codex token honors PI_AUTH_DIR override",
	readCodexToken({ HOME: "/h", PI_AUTH_DIR: "/custom" }, (p) => (p === "/custom/auth.json" ? codexAuth({ access: "tok-a" })() : throws()), T_NOW).kind === "ok",
);
check("codex expires in the past -> token expired fatal", (() => {
	const c = readCodexToken({ HOME: "/h" }, codexAuth({ access: "tok-a", expires: T_NOW }), T_NOW);
	return c.kind === "fatal" && c.full === "codex token expired" && c.compact === "codex auth";
})());
check("codex expires absent -> treated as valid", readCodexToken({ HOME: "/h" }, codexAuth({ access: "tok-a" }), T_NOW).kind === "ok");
check("codex accountId absent -> tolerated as null", (() => {
	const c = readCodexToken({ HOME: "/h" }, codexAuth({ access: "tok-a" }), T_NOW);
	return c.kind === "ok" && c.accountId === null;
})());
check("codex no openai-codex entry -> login missing", (() => {
	const c = readCodexToken({ HOME: "/h" }, authJson({ zai: { key: "zk" } }), T_NOW);
	return c.kind === "fatal" && c.full === "codex login missing" && c.compact === "no login";
})());
check("codex non-string access -> login missing", readCodexToken({ HOME: "/h" }, codexAuth({ access: 42 }), T_NOW).kind === "fatal");
check("codex empty access -> login missing", readCodexToken({ HOME: "/h" }, codexAuth({ access: "" }), T_NOW).kind === "fatal");
check("codex unreadable file -> login missing", readCodexToken({ HOME: "/h" }, throws, T_NOW).kind === "fatal");
check("codex bad json -> login missing", readCodexToken({ HOME: "/h" }, () => "{not json", T_NOW).kind === "fatal");
check("codex unset HOME and no PI_AUTH_DIR -> login missing", readCodexToken({}, codexAuth({ access: "tok-a" }), T_NOW).kind === "fatal");
check("CODEX_NO_LOGIN marker shape", CODEX_NO_LOGIN.kind === "fatal" && CODEX_NO_LOGIN.full === "codex login missing" && CODEX_NO_LOGIN.compact === "no login");
check("CODEX_TOKEN_EXPIRED marker shape", CODEX_TOKEN_EXPIRED.kind === "fatal" && CODEX_TOKEN_EXPIRED.full === "codex token expired" && CODEX_TOKEN_EXPIRED.compact === "codex auth");
```

(`authJson` and `throws` already exist in the file — reuse them.)

- [ ] **Step 2: Run tests to verify they fail**

Run: `node tests/statusline.test.mjs`
Expected: FAIL — imports not exported yet.

- [ ] **Step 3: Implement**

Place after `readZaiKey` in `statusline.ts`:

```ts
/** No usable openai-codex credential in pi's auth store — fix: `pi /login`. */
export const CODEX_NO_LOGIN: QuotaFetch = { kind: "fatal", full: "codex login missing", compact: "no login" };

/**
 * The stored access token's `expires` stamp has passed. Distinct from
 * "missing" because the fix differs: pi refreshes and persists the token on
 * the next codex turn, and the 60s poll then picks it up — no /login needed.
 * (The token lives ~10 days, so this takes >10 idle days to reach.)
 */
export const CODEX_TOKEN_EXPIRED: QuotaFetch = { kind: "fatal", full: "codex token expired", compact: "codex auth" };

export type CodexCredential =
	| { kind: "ok"; access: string; accountId: string | null }
	| { kind: "fatal"; full: string; compact: string };

/**
 * The openai-codex oauth entry from pi's own credential store — same file and
 * conventions as `readZaiKey`, plus an expiry check against the entry's
 * `expires` epoch-ms stamp. `accountId` absent is tolerated (header omitted)
 * rather than fatal — requiring a field the endpoint may not need would be
 * another unsampled-state assumption.
 */
export function readCodexToken(
	env: NodeJS.ProcessEnv,
	readFile: (path: string) => string,
	nowMs: number,
): CodexCredential {
	const dir = env.PI_AUTH_DIR ?? (env.HOME ? `${env.HOME}/.pi/agent` : null);
	if (!dir) return CODEX_NO_LOGIN;
	try {
		const entry = JSON.parse(readFile(`${dir}/auth.json`))?.["openai-codex"];
		const access = entry?.access;
		if (typeof access !== "string" || access.length === 0) return CODEX_NO_LOGIN;
		if (typeof entry.expires === "number" && entry.expires <= nowMs) return CODEX_TOKEN_EXPIRED;
		const accountId = typeof entry.accountId === "string" && entry.accountId.length > 0 ? entry.accountId : null;
		return { kind: "ok", access, accountId };
	} catch {
		return CODEX_NO_LOGIN;
	}
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `node tests/statusline.test.mjs`
Expected: PASS.

- [ ] **Step 5: Run the full gate and commit**

```bash
sh tests/run.sh
git add pi/extensions/statusline.ts tests/statusline.test.mjs
git commit -m "feat(pi): read the openai-codex token from pi's auth store, expiry-aware"
```

---

### Task 5: `curlConfig`, `splitCurlOutput`, `readCodexFetch` + Cloudflare fixture

**Files:**
- Create: `tests/fixtures/codex/cf-challenge.html`
- Modify: `pi/extensions/statusline.ts`
- Test: `tests/statusline.test.mjs`

**Interfaces:**
- Consumes: `parseCodexUsage` (Task 3), `QuotaFetch`, `CODEX_NO_LOGIN`.
- Produces (exported):

```ts
export const CODEX_UA: string;              // "pi-statusline/1.0"
export const CODEX_AUTH_FAILED: QuotaFetch; // fatal: "codex auth failed" / "codex auth"
export const CURL_MISSING: QuotaFetch;      // fatal: "curl missing" / "no curl"
export function curlConfig(access: string, accountId: string | null): string | null;
export function splitCurlOutput(stdout: string): { status: number | null; body: string };
export function readCodexFetch(status: number | null, body: string): QuotaFetch;
```

- [ ] **Step 1: Create the Cloudflare challenge fixture**

`tests/fixtures/codex/cf-challenge.html` — head of the real challenge page served to a blocked client on 2026-07-29 (403, `cf-mitigated: challenge`); enough for the "403 body is not JSON" classification test:

```html
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style global>body{font-family:Arial,Helvetica,sans-serif}.container{align-items:center;display:flex;flex-direction:column;gap:2rem;height:100%;justify-content:center;width:100%}</style>
  <meta http-equiv="refresh" content="360"></head>
  <body>
    <div class="container">
      <div class="logo">
        <svg width="41" height="41" viewBox="0 0 41 41" fill="none" xmlns="http://www.w3.org/2000/svg" strokeWidth="2" class="scale-appear">
          <path d="M37.5324 16.8707C37.9808 15.5241 38.1363 14.0974 37.9886 12.6859" fill="currentColor"></path>
        </svg>
      </div>
      <div class="data"></div>
    </div>
  </body>
</html>
```

- [ ] **Step 2: Write the failing tests**

Append (extend the import block with `curlConfig`, `splitCurlOutput`, `readCodexFetch`, `CODEX_AUTH_FAILED`, `CURL_MISSING`, `CODEX_UA`):

```js
// curlConfig — the auth headers as a curl config document, fed via `-K -` on
// stdin so the credential never appears in argv, env, or a file. Values that
// could break out of curl's quoting are rejected: real JWTs/UUIDs are
// base64url/hex and never contain them, so that's a malformed credential.
check("curlConfig emits all four header lines", (() => {
	const cfg = curlConfig("tok123", "acc-9");
	return cfg !== null &&
		cfg.includes('header = "Authorization: Bearer tok123"') &&
		cfg.includes('header = "chatgpt-account-id: acc-9"') &&
		cfg.includes(`header = "User-Agent: ${CODEX_UA}"`) &&
		cfg.includes('header = "Accept: application/json"') &&
		cfg.endsWith("\n");
})());
check("curlConfig omits the account header when accountId null", (() => {
	const cfg = curlConfig("tok123", null);
	return cfg !== null && !cfg.includes("chatgpt-account-id");
})());
check("curlConfig rejects a double quote in the token", curlConfig('to"k', null) === null);
check("curlConfig rejects a backslash in the token", curlConfig("to\\k", null) === null);
check("curlConfig rejects a newline in the token", curlConfig("to\nk", null) === null);
check("curlConfig rejects a bad accountId", curlConfig("tok", 'a"b') === null);

// splitCurlOutput — the `-w` status trailer on the last line of stdout.
check("splitCurlOutput splits body and status", (() => {
	const r = splitCurlOutput('{"a":1}\n__CODEX_STATUS__:200');
	return r.status === 200 && r.body === '{"a":1}';
})());
check("splitCurlOutput missing trailer -> null status (curl died mid-transfer)", splitCurlOutput('{"a":1}').status === null);
check("splitCurlOutput garbage status -> null", splitCurlOutput("body\n__CODEX_STATUS__:xx").status === null);
check("splitCurlOutput uses the LAST trailer when the body embeds one", (() => {
	const r = splitCurlOutput("x\n__CODEX_STATUS__:999\n__CODEX_STATUS__:200");
	return r.status === 200 && r.body === "x\n__CODEX_STATUS__:999";
})());
check("splitCurlOutput empty stdout -> null status, empty body", (() => {
	const r = splitCurlOutput("");
	return r.status === null && r.body === "";
})());

// readCodexFetch — classification. The 403 split is deliberate: a real API
// 403 is JSON ("auth failed" names the fix); Cloudflare's challenge page is
// HTML and NOT user-actionable, so it degrades to transient (~-stale gauge)
// instead of sending the user to pi /login for nothing.
const cfChallenge = readFileSync(path.join(codexFixtures, "cf-challenge.html"), "utf8");
check("codex 200 + real fixture -> ok", (() => {
	const f = readCodexFetch(200, codexMid);
	return f.kind === "ok" && f.quota.windows[0].remainingPct === 82;
})());
check("codex 200 unparseable -> transient", readCodexFetch(200, "{not json").kind === "transient");
check("codex 401 -> fatal auth failed", (() => {
	const f = readCodexFetch(401, "");
	return f.kind === "fatal" && f.full === "codex auth failed" && f.compact === "codex auth";
})());
check("codex 403 with JSON body -> fatal auth failed", readCodexFetch(403, '{"detail":"unauthorized"}').kind === "fatal");
check("codex 403 with the real challenge page -> transient", readCodexFetch(403, cfChallenge).kind === "transient");
check("codex 404 -> transient", readCodexFetch(404, "").kind === "transient");
check("codex 429 -> transient", readCodexFetch(429, "").kind === "transient");
check("codex 500 -> transient", readCodexFetch(500, "").kind === "transient");
check("codex null status (curl-level fault) -> transient", readCodexFetch(null, "").kind === "transient");
check("CURL_MISSING marker shape", CURL_MISSING.kind === "fatal" && CURL_MISSING.full === "curl missing" && CURL_MISSING.compact === "no curl");
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `node tests/statusline.test.mjs`
Expected: FAIL — new exports missing.

- [ ] **Step 4: Implement**

Place after `readCodexToken`:

```ts
/**
 * Honest UA, verified 2026-07-29: Cloudflare passes curl's TLS fingerprint
 * with this UA (and with codex's own), but 403-challenges curl's DEFAULT
 * `curl/8.x` UA string. The header is therefore mandatory, not decorative.
 */
export const CODEX_UA = "pi-statusline/1.0";

/** The usage endpoint rejected pi's token — fix: `pi /login`. */
export const CODEX_AUTH_FAILED: QuotaFetch = { kind: "fatal", full: "codex auth failed", compact: "codex auth" };

/** curl is not on PATH — the codex quota fetcher cannot run without it. */
export const CURL_MISSING: QuotaFetch = { kind: "fatal", full: "curl missing", compact: "no curl" };

/**
 * curl config document (fed via `-K -` on stdin) carrying the auth headers,
 * so the credential never appears in argv (/proc/*/cmdline), the child's
 * environment, or a file on disk. Null when a value could break out of curl's
 * double-quoted config syntax — legitimate JWTs and UUIDs are base64url/hex
 * and never contain `"`, `\`, or newlines, so such input is a malformed
 * credential to refuse, not a quoting problem to solve.
 */
export function curlConfig(access: string, accountId: string | null): string | null {
	const bad = /["\\\r\n]/;
	if (bad.test(access) || (accountId !== null && bad.test(accountId))) return null;
	const lines = [
		`header = "Authorization: Bearer ${access}"`,
		...(accountId !== null ? [`header = "chatgpt-account-id: ${accountId}"`] : []),
		`header = "User-Agent: ${CODEX_UA}"`,
		`header = "Accept: application/json"`,
	];
	return lines.join("\n") + "\n";
}

const CURL_STATUS_TRAILER = "\n__CODEX_STATUS__:";

/**
 * Split curl stdout into body + the `-w` status trailer. A missing or
 * unparseable trailer yields `status: null` (curl died mid-transfer) — the
 * caller classifies that as transient. `lastIndexOf` so a body that happens
 * to embed the marker text cannot spoof the status.
 */
export function splitCurlOutput(stdout: string): { status: number | null; body: string } {
	const idx = stdout.lastIndexOf(CURL_STATUS_TRAILER);
	if (idx === -1) return { status: null, body: stdout };
	const status = parseInt(stdout.slice(idx + CURL_STATUS_TRAILER.length), 10);
	return { status: Number.isFinite(status) ? status : null, body: stdout.slice(0, idx) };
}

/**
 * Classify a codex usage HTTP attempt. The 403 fork: a real API 403 carries a
 * JSON body ("auth failed" — actionable via `pi /login`); Cloudflare's
 * challenge page is HTML and NOT user-actionable, so it degrades to transient
 * (`~`-stale cache) rather than a false "logged out". The JSON test is
 * JSON.parse, the same discriminator the parser applies anyway.
 */
export function readCodexFetch(status: number | null, body: string): QuotaFetch {
	if (status === 401) return CODEX_AUTH_FAILED;
	if (status === 403) {
		try {
			JSON.parse(body);
			return CODEX_AUTH_FAILED;
		} catch {
			return { kind: "transient" };
		}
	}
	if (status !== 200) return { kind: "transient" };
	const quota = parseCodexUsage(body);
	return quota ? { kind: "ok", quota } : { kind: "transient" };
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `node tests/statusline.test.mjs`
Expected: PASS.

- [ ] **Step 6: Run the full gate and commit**

```bash
sh tests/run.sh
git add tests/fixtures/codex/cf-challenge.html pi/extensions/statusline.ts tests/statusline.test.mjs
git commit -m "feat(pi): classify codex usage fetches, credential via curl stdin config

403-with-JSON is a real auth failure; 403-with-HTML is a Cloudflare
challenge and degrades to transient rather than a false logged-out label."
```

---

### Task 6: Wire the codex fetcher into `refreshQuota` + composed-path test

**Files:**
- Modify: `pi/extensions/statusline.ts` (constants near `QUOTA_URL` ~line 453; default export: spawn import, `fetchCodex`, `refreshQuota` gate; module doc comment ~lines 1–26)
- Test: `tests/statusline.test.mjs`

**Interfaces:**
- Consumes: `readCodexToken`, `curlConfig`, `splitCurlOutput`, `readCodexFetch`, `CODEX_NO_LOGIN`, `CURL_MISSING` (Tasks 4–5); existing `refreshQuota`, `quotaGuard`, `applyFetch`.
- Produces: `refreshQuota` handles provider `"openai-codex"`. No new exports.

- [ ] **Step 1: Write the failing composed-path test**

This is the reader → reducer → `buildGroups` → `layout` chain the spec demands — asserted on rendered output, not units. Append:

```js
// Composed path: real fixture -> readCodexFetch -> applyFetch -> buildGroups
// -> layout. now is set 1,000,000 ms before the fixture's reset epoch so the
// countdown is a stable "16m".
const composedState = applyFetch({ kind: "none" }, readCodexFetch(200, codexMid));
check("composed: fetch+reduce yields ok", composedState.kind === "ok");
const composedGroups = buildGroups({ ...snap, quota: composedState, now: 1785832022000 - 1_000_000 });
check("composed: right group renders 82.0% + countdown, single gauge", plain(composedGroups.rightFull) === "82.0% 16m");
check("composed: compact form", plain(composedGroups.rightCompact) === "82% 16m");
const composedLines = layout(composedGroups, 200, (s) => s.length, (s) => s);
check("composed: layout emits one line containing the gauge", composedLines.length === 1 && composedLines[0].includes("82.0% 16m"));
```

Note: `layout` here gets identity-ish `measure`/`truncate` — the painted string contains SGR escapes, so `s.length` over-counts and a 200-column width absorbs that; this pins composition, not width math (width math is pinned by the earlier layout tests).

- [ ] **Step 2: Run tests to verify the new checks fail**

Run: `node tests/statusline.test.mjs`
Expected: The composed checks PASS already (they use only Task 3+5 exports) — that is fine; they are regression armor for this task's wiring refactor. Confirm the suite is green before touching the wiring, so any post-wiring failure is attributable.

- [ ] **Step 3: Wire the fetcher**

In `statusline.ts`:

1. Constants (next to `QUOTA_URL`):

```ts
const CODEX_USAGE_URL = "https://chatgpt.com/backend-api/codex/usage";
const CURL_MAX_TIME_S = 8; // curl-enforced transfer deadline
const CURL_KILL_MS = 10_000; // belt to --max-time's suspenders: hard kill a wedged child
```

2. In the default export, extend the runtime imports:

```ts
	const { spawn } = await import("node:child_process");
```

3. Add `fetchCodex` beside `fetchZai`:

```ts
	// Codex usage rides a curl child process because Cloudflare accepts curl's
	// TLS fingerprint but hard-challenges Node fetch/undici (verified
	// 2026-07-29; see the design doc). The auth headers travel as a curl
	// config document over STDIN (-K -): never argv, never env, never disk.
	// Resolves a QuotaFetch on every path — a double resolve (error + close)
	// is harmless, the promise keeps the first.
	const fetchCodex = (): Promise<QuotaFetch> =>
		new Promise((resolve) => {
			const cred = readCodexToken(process.env, (p) => readFileSync(p, "utf8"), Date.now());
			if (cred.kind === "fatal") return resolve(cred);
			const cfg = curlConfig(cred.access, cred.accountId);
			if (cfg === null) return resolve(CODEX_NO_LOGIN);
			let child: ReturnType<typeof spawn>;
			try {
				child = spawn(
					"curl",
					["-sS", "-K", "-", "--max-time", String(CURL_MAX_TIME_S), "-w", "\n__CODEX_STATUS__:%{http_code}", CODEX_USAGE_URL],
					{ stdio: ["pipe", "pipe", "ignore"] },
				);
			} catch {
				return resolve({ kind: "transient" });
			}
			let out = "";
			const timer = setTimeout(() => child.kill("SIGKILL"), CURL_KILL_MS);
			child.on("error", (err: NodeJS.ErrnoException) => {
				clearTimeout(timer);
				resolve(err?.code === "ENOENT" ? CURL_MISSING : { kind: "transient" });
			});
			child.stdout?.on("data", (d: Buffer) => (out += d.toString()));
			child.on("close", (code: number | null) => {
				clearTimeout(timer);
				if (code !== 0) return resolve({ kind: "transient" });
				const { status, body } = splitCurlOutput(out);
				resolve(readCodexFetch(status, body));
			});
			child.stdin?.on("error", () => {}); // EPIPE if curl exits early must not throw
			child.stdin?.write(cfg);
			child.stdin?.end();
		});
```

4. `refreshQuota` — widen the gate and the dispatch:

```ts
		const p = provider;
		if (p !== "minimax" && p !== "zai" && p !== "openai-codex") {
			quotaState = { kind: "none" };
			return;
		}
		const fetched = await (p === "minimax" ? fetchMinimax() : p === "zai" ? fetchZai() : fetchCodex()).catch(
			(): QuotaFetch => ({ kind: "transient" }),
		);
```

5. Module doc comment (lines ~5–11): extend the provider list sentence to mention Codex, e.g. "… Z.ai GLM Coding Plan gauges via HTTP on a `zai` model, Codex Plus plan usage via a `curl` poll of the usage endpoint on an `openai-codex` model, and no right-hand group on any other provider."

- [ ] **Step 4: Run the suite; verify module-scope purity survived**

Run: `node tests/statusline.test.mjs && sh tests/run.sh`
Expected: PASS everywhere. The test harness itself proves module scope stayed `import type`-only — a stray top-level runtime import fails the whole file's load.

- [ ] **Step 5: Manual smoke test (implementer-run, no credential output)**

Run a headless pi turn on a codex model and confirm no crash and a rendered footer (the footer itself isn't visible in `-p` mode, so this checks "extension loads, nothing throws"):

```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack && timeout 150 pi -p --no-session --no-tools --provider openai-codex --model gpt-5.4-mini "Reply with the single word: ok"
```

Expected: prints `ok`, exit 0. (Full visual verification is the user's live checklist — do not attempt to automate it.)

- [ ] **Step 6: Commit**

```bash
git add pi/extensions/statusline.ts tests/statusline.test.mjs
git commit -m "feat(pi): show codex Plus plan usage in the statusline

openai-codex joins minimax and zai in refreshQuota: pi's own token, a curl
child (config over stdin), and the shared applyFetch/buildGroups pipeline.
Composed-path test pins fixture -> classifier -> reducer -> render."
```

---

### Task 7: README + full verification

**Files:**
- Modify: `pi/README.md` (statusline bullet, lines 54–70)

**Interfaces:**
- Consumes: everything landed in Tasks 1–6.
- Produces: documentation; a green suite in the repo and in a fresh worktree.

- [ ] **Step 1: Update the README statusline bullet**

Replace the bullet's provider sentences so they read (keep surrounding prose/style; adjust wording to flow):

```markdown
- **`extensions/statusline.ts`** — a ccstatusline-faithful, responsive
  single-line footer: git branch/changes, model, thinking effort, context
  length, and **provider-aware** usage gauges. On a `minimax` model it shows
  MiniMax block + weekly quota from `mmx quota`; on a `zai` model, GLM Coding
  Plan 5-hour + weekly quota from `api.z.ai/api/monitor/usage/quota/limit`;
  on an `openai-codex` model, Codex Plus plan usage (a single weekly window)
  from `chatgpt.com/backend-api/codex/usage` — fetched through a `curl` child
  process because Cloudflare accepts curl's TLS fingerprint but challenges
  Node's, with the auth headers fed over stdin so the token never reaches
  argv, env, or disk. Credentials come from `auth.json` under `$PI_AUTH_DIR`,
  else `~/.pi/agent/` — i.e. whatever `pi /login` stored; never from an
  environment variable. On any other provider, no usage segments at all.
  Percentages are always **remaining**, normalized across all providers —
  Z.ai and Codex report *consumed*, so their numbers are inverted at the
  reader boundary (and Codex's reset epoch converts seconds → ms). Faults
  name their own fix instead of rendering an empty gap (`mmx not installed`,
  `mmx logged out`, `zai key missing`, `codex login missing`, `codex token
  expired`, `curl missing`), and a transient failure — including a Cloudflare
  challenge — keeps the last known values behind a `~`. Degrades full →
  compact → two lines as the terminal narrows, never dropping a segment.
  pi-specific because all three quota sources are, so it lives here — not in
  the shared doctrine.
```

- [ ] **Step 2: Full gate, then fresh-worktree gate**

```bash
sh tests/run.sh
git worktree add /tmp/claude-1000/ai-stack-verify feat/codex-quota-statusline \
  && sh /tmp/claude-1000/ai-stack-verify/tests/run.sh \
  && git worktree remove /tmp/claude-1000/ai-stack-verify
```

Expected: both runs fully green — the worktree run proves the fixtures are tracked, not incidentally present.

- [ ] **Step 3: Commit**

```bash
git add pi/README.md
git commit -m "docs(pi): document the codex quota source in the statusline README"
```

---

## Post-plan: user-run live verification (from the spec, verbatim)

Hand this checklist to the user after Task 7 — do not attempt to automate it:

1. `pi` on an `openai-codex` model: right group shows one gauge — remaining % + countdown — within a second or two of session start (no turn needed); sanity-check the % against codex TUI `/status` or chatgpt.com/codex/settings/usage.
2. Countdown ticks down across the 30 s liveness tick; used % moves after a few turns (60 s poll).
3. `/model` to a `zai` model → GLM gauges; back to codex → codex gauge, no stale frame.
4. `/model` to an OpenRouter model → right group empty, left group unpadded.
5. `PI_AUTH_DIR=$(mktemp -d) pi` on a codex model → `codex login missing`.
6. Corrupt `auth.json` copy in a scratch `PI_AUTH_DIR` → footer still renders (label, no crash).
7. Narrow the terminal: full → compact → two-line wrap, gauge never silently dropped.
8. `sh tests/run.sh` green in the repo and in a fresh worktree (already proven in Task 7, re-runnable).
