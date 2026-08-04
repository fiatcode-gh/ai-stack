# DeepSeek credit + per-turn CH in the statusline — Implementation Plan

> Execute with flow-executing-plans, task by task.

**Goal:** Show the DeepSeek account's remaining credit (`$4.28`) in the
statusline's right-hand usage group when the active provider is `deepseek`,
and show the current turn's cache-hit rate beside the session average in the
stats row (`CH72.0% (turn 90.0%)` full / `CH72% T90%` compact).

**Spec:** `docs/superpowers/specs/2026-08-04-deepseek-statusline-design.md`

## Progress

- [x] Task 1: Make `Quota` a discriminated union — commit `425a3a0`
- [x] Task 2: DeepSeek pure logic — parser, readers, formatter — commit `f64a64b`
- [x] Task 3: Render credit in the right-hand group — commit `f5f115e`
- [x] Task 4: `buildStatsLine` gains a turn parameter — commit `5ef0a90`
- [x] Task 5: Wire the deepseek balance fetch — commit `f19f082`
- [x] Task 6: Wire per-turn usage tracking — commit `515f2ed`
- [x] Task 7: Docs — header comment and README — commit `2569ac3`

## Global constraints

- `QuotaState` / `QuotaFetch` / `applyFetch` / the 60s poll / the generation
  guard stay **unchanged** — only parsers wrap their result and `buildGroups`
  switches on `quota.kind`.
- "Turn" = since the last user message: accumulate all assistant-message usage
  after a user message; reset on `session_start` and on the next user
  `message_start`; an absent `usage` on a turn keeps the accumulation.
- `stale` expiry downgrade (`now > endMs`) applies to **windows only**; credit
  never expires by the clock, but a transient fetch still prefixes `~`.
- `is_available: false` is a valid reading, not a fault.
- Fault labels verbatim: `deepseek key missing` / `no key`;
  `deepseek auth failed` / `deepseek auth`.
- Colors come from the `COLORS` theme-slot map only, never hex.
- Pure functions stay exported and dependency-free: only `import type` at
  module scope; `@earendil-works/pi-tui` stays a dynamic import inside the
  default export.
- Run `node tests/statusline.test.mjs` after every task; run
  `sh tests/run.sh` before the final commit.

---

## Task 1: Make `Quota` a discriminated union

**Files:** `pi/extensions/statusline.ts`, `tests/statusline.test.mjs`

Refactor with no behavior change: `Quota` gains a `kind` discriminant, the
three existing parsers wrap their return in `{kind:"windows", …}`, and the
test file pins the new shape.

### 1a. Update the tests first (red)

In `tests/statusline.test.mjs`:

**Parser-assertion guards** — apply this exact pattern: every access of
`windows` on a **parse result** (`parseMinimaxQuota`, `parseZaiQuota`,
`parseCodexUsage`, and the `f.quota.windows` reads in `readMinimaxFetch` /
`readZaiFetch` / `readCodexFetch` ok-checks) gains a `q.kind === "windows" &&`
(or `f.quota.kind === "windows" &&`) guard right after the null check. Full
list of checks to edit (all in current file order):

1. `check("minimax direct fixture parses to two windows", …)` — body becomes
   `return q?.kind === "windows" && q.windows.length === 2;`
2. `check("minimax direct fixture keeps remaining percentages and epoch-ms
   resets", …)` — body becomes `return q && q.kind === "windows" &&
   q.windows[0].remainingPct === 98 && q.windows[0].endMs === 1785319200000 &&
   q.windows[1].remainingPct === 98 && q.windows[1].endMs === 1785715200000;`
3. `check("minimax HTTP 200 + captured payload -> ok", …)` — body becomes
   `return f.kind === "ok" && f.quota.kind === "windows" &&
   f.quota.windows[0].remainingPct === 98 &&
   f.quota.windows[1].endMs === 1785715200000;`
4. `check("zai interval consumed 3 -> 97 remaining", …)` — `z && z.kind ===
   "windows" && z.windows[0].remainingPct === 97`
5. `check("zai weekly consumed 30 -> 70 remaining", …)` — `z && z.kind ===
   "windows" && z.windows[1].remainingPct === 70`
6. `check("zai reset epochs", …)` — `z && z.kind === "windows" &&
   z.windows[0].endMs === 1785218214275 && z.windows[1].endMs ===
   1785519184998`
7. `check("zai boundary 0 consumed -> 100 remaining, 100 consumed -> 0
   remaining", …)` — `b && b.kind === "windows" && b.windows[0].remainingPct
   === 100 && b.windows[1].remainingPct === 0`
8. `check("zai fresh window parses despite the missing nextResetTime", …)` —
   `zf?.kind === "windows"`
9. `check("zai fresh window: 0 consumed -> 100 remaining", …)` — `zf &&
   zf.kind === "windows" && zf.windows[0].remainingPct === 100`
10. `check("zai fresh window: interval reset unknown -> null", …)` — `zf &&
    zf.kind === "windows" && zf.windows[0].endMs === null`
11. `check("zai fresh window: weekly still fully populated", …)` — `zf &&
    zf.kind === "windows" && zf.windows[1].remainingPct === 51 &&
    zf.windows[1].endMs === 1785519184998`
12. `check("codex real fixture parses to one window", …)` — `c?.kind ===
    "windows" && c.windows.length === 1`
13. `check("codex used 18 -> 82 remaining (consumed->remaining flip)", …)` —
    `c && c.kind === "windows" && c.windows[0].remainingPct === 82`
14. `check("codex reset_at epoch seconds -> endMs milliseconds", …)` — `c &&
    c.kind === "windows" && c.windows[0].endMs === 1785832022000`
15. `check("codex fresh window parses", …)` — `cf?.kind === "windows" &&
    cf.windows.length === 1`
16. `check("codex fresh window: 0 used -> 100 remaining", …)` — `cf &&
    cf.kind === "windows" && cf.windows[0].remainingPct === 100`
17. `check("codex fresh window: missing reset_at -> endMs null", …)` — `cf &&
    cf.kind === "windows" && cf.windows[0].endMs === null`
18. `check("codex secondary window present -> two windows", …)` — add
    `q.kind === "windows" &&` after the first `q &&`
19. `check("codex malformed secondary dropped, primary kept", …)` — `q &&
    q.kind === "windows" && q.windows.length === 1`
20. `check("codex string reset_at -> endMs null, parse still ok", …)` — `q &&
    q.kind === "windows" && q.windows[0].endMs === null`
21. `check("codex boundary 0 used -> 100 remaining, 100 used -> 0
    remaining", …)` — `a && a.kind === "windows" && a.windows[0].remainingPct
    === 100 && b && b.kind === "windows" && b.windows[0].remainingPct === 0`
22. `check("zai 200 valid -> ok with quota", …)` — `f.kind === "ok" &&
    f.quota.kind === "windows" && f.quota.windows[0].remainingPct === 97`
23. `check("codex 200 + real fixture -> ok", …)` — `f.kind === "ok" &&
    f.quota.kind === "windows" && f.quota.windows[0].remainingPct === 82`

**Quota literals** — add `kind: "windows"` as the first property of every
plain `{ windows: […] }` literal (they must mirror the new type):

1. `snap.quota` → `quota: { kind: "ok", quota: { kind: "windows", windows:
    [{ remainingPct: 66, endMs: 1_000_000 }, { remainingPct: 23, endMs:
    100_000_000 }] } }`
2. `const Q1 = { kind: "windows", windows: […] };` and
    `const Q2 = { kind: "windows", windows: […] };`
3. `ONE_WINDOW` → `{ kind: "ok", quota: { kind: "windows", windows:
    [{ remainingPct: 82, endMs: 1_000_000 }] } }`
4. `const unknownReset = { kind: "windows", windows: […] };`
5. `check("single-window with null reset renders bare percentage", …)` →
    inner literal gains `kind: "windows"`
6. `check("unknown weekly reset drops only the weekly timer", …)` → inner
    literal gains `kind: "windows"`
7. `check("both resets unknown renders percentages only", …)` and
    `check("a null reset never triggers the expiry downgrade", …)` → both
    inner literals gain `kind: "windows"`

Run `node tests/statusline.test.mjs` — the parser guards (items 1–23) fail:
parse results carry no `kind` yet. Confirm red, then:

### 1b. Implement (green) in `pi/extensions/statusline.ts`

Replace the `Quota` interface and its doc comment:

```ts
/** One currency's remaining balance, as reported by the provider. */
export interface CreditBalance {
 currency: string;
 amount: number;
}

/**
 * A provider's usage/entitlement payload, provider-shaped:
 * - `windows` — percent-remaining gauges with optional reset countdowns
 *   (MiniMax, Z.ai, Codex).
 * - `credit` — one or more dollar-amount balances (DeepSeek).
 * The renderer switches on `kind`; `QuotaState`, `QuotaFetch` and
 * `applyFetch` carry it opaquely.
 */
export type Quota =
 | { kind: "windows"; windows: QuotaWindow[] }
 | { kind: "credit"; balances: CreditBalance[] };
```

Wrap the three parser returns (behavior otherwise unchanged):

- `parseMinimaxQuota`:

  ```ts
  return {
      kind: "windows",
      windows: [
          { remainingPct: row.current_interval_remaining_percent, endMs: row.end_time },
          { remainingPct: row.current_weekly_remaining_percent, endMs: row.weekly_end_time },
      ],
  };
  ```

- `parseZaiQuota`: `return { kind: "windows", windows: [ …unchanged two
  windows… ] };`
- `parseCodexUsage`: `return { kind: "windows", windows: secondary ?
  [primary, secondary] : [primary] };`

Run `node tests/statusline.test.mjs` — green.

### 1c. Commit

```sh
git add pi/extensions/statusline.ts tests/statusline.test.mjs
git commit -m "refactor(pi): make statusline Quota a discriminated union"
```

---

## Task 2: DeepSeek pure logic — parser, readers, formatter

**Files:** `pi/extensions/statusline.ts`, `tests/statusline.test.mjs`

### 2a. Failing tests

In `tests/statusline.test.mjs`:

Extend the import block with `DEEPSEEK_NO_KEY` (after `MINIMAX_NO_KEY`),
`formatCredit` (after `formatUsage`), `parseDeepseekBalance` (after
`parseZaiQuota`), `readDeepseekFetch` (after `readZaiFetch`), `readDeepseekKey`
(after `readZaiKey`).

After the `// formatUsage` block, add:

```js
// formatCredit — currency codes from the balance response to display symbols.
check("formatCredit USD dollar", formatCredit({ currency: "USD", amount: 4.28 }) === "$4.28");
check("formatCredit CNY yen", formatCredit({ currency: "CNY", amount: 30 }) === "¥30.00");
check("formatCredit EUR euro", formatCredit({ currency: "EUR", amount: 9.99 }) === "€9.99");
check("formatCredit GBP pound", formatCredit({ currency: "GBP", amount: 12.5 }) === "£12.50");
check("formatCredit unknown code renders raw", formatCredit({ currency: "JPY", amount: 500 }) === "JPY 500.00");
check("formatCredit zero", formatCredit({ currency: "USD", amount: 0 }) === "$0.00");
```

After the `readZaiFetch` block (after the `ZAI_NO_KEY` marker check, before
`// applyFetch`), add:

```js
// parseDeepseekBalance / readDeepseekFetch / readDeepseekKey — DeepSeek is
// credit-based: GET /user/balance returns one entry per currency, total as a
// STRING. Verified live 2026-08-04: {"is_available":true,"balance_infos":[
// {"currency":"USD","total_balance":"4.28",...}]}.
const DS_BALANCE = JSON.stringify({
 is_available: true,
 balance_infos: [
  { currency: "USD", total_balance: "4.28", granted_balance: "0.00", topped_up_balance: "4.28" },
 ],
});

let ds = parseDeepseekBalance(DS_BALANCE);
check("deepseek live-shaped payload parses", ds && ds.kind === "credit" && ds.balances.length === 1 &&
 ds.balances[0].currency === "USD" && ds.balances[0].amount === 4.28);
check("deepseek multi-currency keeps order", (() => {
 const q = parseDeepseekBalance(JSON.stringify({ balance_infos: [
  { currency: "USD", total_balance: "4.28" },
  { currency: "CNY", total_balance: "30.00" },
 ] }));
 return q && q.kind === "credit" && q.balances.length === 2 &&
  q.balances[0].amount === 4.28 && q.balances[1].currency === "CNY";
})());
check("deepseek is_available false still parses (renders $0.00)", (() => {
 const q = parseDeepseekBalance(JSON.stringify({ is_available: false, balance_infos: [
  { currency: "USD", total_balance: "0.00" },
 ] }));
 return q !== null && q.kind === "credit" && q.balances[0].amount === 0;
})());
check("deepseek non-numeric total_balance -> null", parseDeepseekBalance(JSON.stringify({
 balance_infos: [{ currency: "USD", total_balance: "abc" }],
})) === null);
check("deepseek missing total_balance -> null", parseDeepseekBalance(JSON.stringify({
 balance_infos: [{ currency: "USD" }],
})) === null);
check("deepseek non-string currency -> null", parseDeepseekBalance(JSON.stringify({
 balance_infos: [{ currency: 42, total_balance: "1" }],
})) === null);
check("deepseek empty currency -> null", parseDeepseekBalance(JSON.stringify({
 balance_infos: [{ currency: "", total_balance: "1" }],
})) === null);
check("deepseek empty balance_infos -> null", parseDeepseekBalance(JSON.stringify({
 is_available: true, balance_infos: [],
})) === null);
check("deepseek missing balance_infos -> null", parseDeepseekBalance(JSON.stringify({ is_available: true })) === null);
check("deepseek malformed json -> null", parseDeepseekBalance("{not json") === null);

check("deepseek 200 valid -> ok with credit", (() => {
 const f = readDeepseekFetch(200, DS_BALANCE);
 return f.kind === "ok" && f.quota.kind === "credit" && f.quota.balances[0].amount === 4.28;
})());
check("deepseek 401 -> fatal auth failed", (() => {
 const f = readDeepseekFetch(401, "");
 return f.kind === "fatal" && f.full === "deepseek auth failed" && f.compact === "deepseek auth";
})());
check("deepseek 403 -> fatal auth failed", readDeepseekFetch(403, "").kind === "fatal");
check("deepseek null status (threw/timeout) -> transient", readDeepseekFetch(null, "").kind === "transient");
check("deepseek 402 -> transient", readDeepseekFetch(402, "").kind === "transient");
check("deepseek 500 -> transient", readDeepseekFetch(500, "").kind === "transient");
check("deepseek 200 unparseable -> transient", readDeepseekFetch(200, "{not json").kind === "transient");
check("DEEPSEEK_NO_KEY marker shape", DEEPSEEK_NO_KEY.kind === "fatal" &&
 DEEPSEEK_NO_KEY.full === "deepseek key missing" && DEEPSEEK_NO_KEY.compact === "no key");

const dsAuth = (entry) => () => JSON.stringify({ deepseek: entry, zai: { type: "api_key", key: "zk" } });
check("deepseek key from HOME default path", readDeepseekKey({ HOME: "/h" }, dsAuth({ type: "api_key", key: "ds-abc" })) === "ds-abc");
check("deepseek key reads auth.json under HOME/.pi/agent", readDeepseekKey({ HOME: "/h" }, (p) =>
 p === "/h/.pi/agent/auth.json" ? dsAuth({ key: "ds-abc" })() : throws(),
) === "ds-abc");
check("deepseek key honors PI_AUTH_DIR override", readDeepseekKey({ HOME: "/h", PI_AUTH_DIR: "/custom" }, (p) =>
 p === "/custom/auth.json" ? dsAuth({ key: "ds-abc" })() : throws(),
) === "ds-abc");
check("deepseek key unset HOME and no PI_AUTH_DIR -> null", readDeepseekKey({}, dsAuth({ key: "ds" })) === null);
check("deepseek key unreadable file -> null", readDeepseekKey({ HOME: "/h" }, throws) === null);
check("deepseek key bad json -> null", readDeepseekKey({ HOME: "/h" }, () => "{not json") === null);
check("deepseek key no deepseek entry -> null", readDeepseekKey({ HOME: "/h" }, authJson({ zai: { key: "zk" } })) === null);
check("deepseek key non-string -> null", readDeepseekKey({ HOME: "/h" }, dsAuth({ key: 42 })) === null);
check("deepseek key empty string -> null", readDeepseekKey({ HOME: "/h" }, dsAuth({ key: "" })) === null);
```

Run `node tests/statusline.test.mjs` — every new check fails with
`ReferenceError` (symbols don't exist yet). Confirm red, then:

### 2b. Implement (green) in `pi/extensions/statusline.ts`

After `formatUsage`, add:

```ts
/** Currency symbol for the codes DeepSeek reports; anything else renders its raw code. */
const CURRENCY_SYMBOLS: Record<string, string> = { USD: "$", CNY: "¥", EUR: "€", GBP: "£" };

/** Dollar amount: $4.28, ¥30.00; unknown currencies render `JPY 500.00`. */
export function formatCredit(b: CreditBalance): string {
 const symbol = CURRENCY_SYMBOLS[b.currency] ?? b.currency;
 return `${symbol}${b.amount.toFixed(2)}`;
}
```

After `parseCodexUsage`, add:

```ts
/**
 * Parse `GET /user/balance`; null on any fault.
 *
 * DeepSeek is credit-based: there is no percent window and no reset time —
 * just a remaining balance per currency, with `total_balance` as a STRING
 * (verified live 2026-08-04: `"4.28"`). `is_available: false` is NOT a
 * parse fault: it means the account is out of credit, which renders as the
 * parsed amount (typically `$0.00`) — a real state, not a fetch failure.
 * Multiple `balance_infos` entries (multi-currency) are kept in order.
 */
export function parseDeepseekBalance(json: string): Quota | null {
 try {
  const infos = JSON.parse(json)?.balance_infos;
  if (!Array.isArray(infos) || infos.length === 0) return null;
  const balances: CreditBalance[] = [];
  for (const info of infos) {
   const currency = info?.currency;
   const raw = info?.total_balance;
   const amount = typeof raw === "string" && raw.trim().length > 0 ? Number(raw) : NaN;
   if (typeof currency !== "string" || currency.length === 0 || !Number.isFinite(amount)) return null;
   balances.push({ currency, amount });
  }
  return { kind: "credit", balances };
 } catch {
  return null;
 }
}
```

After `readZaiKey`, add:

```ts
/** No deepseek credential in auth.json — raised by the dispatcher before any HTTP call. */
export const DEEPSEEK_NO_KEY: QuotaFetch = { kind: "fatal", full: "deepseek key missing", compact: "no key" };

/**
 * The deepseek API key from pi's own credential store — same file and
 * conventions as `readZaiKey` (`$PI_AUTH_DIR/auth.json`, else
 * `~/.pi/agent/auth.json`). Null on any fault.
 */
export function readDeepseekKey(env: NodeJS.ProcessEnv, readFile: (path: string) => string): string | null {
 const dir = env.PI_AUTH_DIR ?? (env.HOME ? `${env.HOME}/.pi/agent` : null);
 if (!dir) return null;
 try {
  const key = JSON.parse(readFile(`${dir}/auth.json`))?.deepseek?.key;
  return typeof key === "string" && key.length > 0 ? key : null;
 } catch {
  return null;
 }
}

/**
 * Classify a deepseek balance HTTP attempt. Only 401/403 are permanent
 * (wrong key); every other non-200 — including 402, not observed on this
 * endpoint — may recover on the next poll.
 */
export function readDeepseekFetch(status: number | null, body: string): QuotaFetch {
 if (status === 401 || status === 403) return { kind: "fatal", full: "deepseek auth failed", compact: "deepseek auth" };
 if (status !== 200) return { kind: "transient" };
 const quota = parseDeepseekBalance(body);
 return quota ? { kind: "ok", quota } : { kind: "transient" };
}
```

Run `node tests/statusline.test.mjs` — green.

### 2c. Commit

```sh
git add pi/extensions/statusline.ts tests/statusline.test.mjs
git commit -m "feat(pi): add deepseek balance parser, key reader and formatter to statusline"
```

---

## Task 3: Render credit in the right-hand group

**Files:** `pi/extensions/statusline.ts`, `tests/statusline.test.mjs`

### 3a. Failing tests

In `tests/statusline.test.mjs`, in the right-group section (after the
`single-window with null reset renders bare percentage` check), add:

```js
// DeepSeek credit: a dollar balance, no reset time.
const CREDIT = { kind: "credit", balances: [{ currency: "USD", amount: 4.28 }] };
check("credit renders dollar amount", withQuota({ kind: "ok", quota: CREDIT }) === "$4.28");
check("credit compact keeps the amount", withQuotaCompact({ kind: "ok", quota: CREDIT }) === "$4.28");
check("credit stale prefixes tilde", withQuota({ kind: "stale", quota: CREDIT }).startsWith("~$4.28"));
check("credit multi-balance joins with the window separator", withQuota({ kind: "ok", quota: {
 kind: "credit", balances: [{ currency: "USD", amount: 4.28 }, { currency: "CNY", amount: 30 }],
} }) === "$4.28 | ¥30.00");
check("credit has no reset: never expires regardless of now", withQuota({ kind: "ok", quota: CREDIT }, 9_999_999_999) === "$4.28");
```

And in the theme-slot section (after the `reset countdown is quieter than the
gauge it follows` check), add:

```js
const gCredit = buildGroups({ ...snap, quota: { kind: "ok", quota: CREDIT } });
check("credit token uses the usage slot", gCredit.rightFull.some((t) => t.text === "$4.28" && t.color === COLORS.usage));
```

Run `node tests/statusline.test.mjs` — the current `right()` reads
`q.windows.some(...)` on a credit quota, which throws `TypeError` (undefined
`.some`) and the suite crashes. Confirm red, then:

### 3b. Implement (green) in `pi/extensions/statusline.ts`

In `buildGroups`, replace the `right` function's quota-handling body:

```ts
  const q = st.quota;
  // A credit balance has no reset time, so it can never trip the
  // expiry downgrade — only windows can go stale by the clock.
  const stale =
   st.kind === "stale" ||
   (q.kind === "windows" && q.windows.some((w) => w.endMs !== null && s.now > w.endMs));
  if (q.kind === "credit") {
   const balances: Token[] = q.balances.flatMap((b, i) =>
    i > 0
     ? [sep(compact ? "|" : " | "), { text: formatCredit(b), color: COLORS.usage }]
     : [{ text: formatCredit(b), color: COLORS.usage }],
   );
   return stale ? [{ text: "~", color: COLORS.stale }, ...balances] : balances;
  }
```

(The rest of `right` — the `window` helper and the `gauges` flatMap — stays as
is; TypeScript narrows `q` to the windows variant after the `credit` early
return.)

Run `node tests/statusline.test.mjs` — green.

### 3c. Commit

```sh
git add pi/extensions/statusline.ts tests/statusline.test.mjs
git commit -m "feat(pi): render deepseek credit balance in statusline right group"
```

---

## Task 4: `buildStatsLine` gains a turn parameter

**Files:** `pi/extensions/statusline.ts`, `tests/statusline.test.mjs`

### 4a. Failing tests

In `tests/statusline.test.mjs`, replace the five existing statsline checks and
append the turn cases:

```js
check("statsline full", buildStatsLine(st, null) === "↑300 ↓60 R900 W50 CH72.0%");
check("statsline compact hitrate no decimal", buildStatsLine(st, null, true) === "↑300 ↓60 R900 W50 CH72%");
check("statsline omits zero parts", buildStatsLine({ input: 100, output: 0, cacheRead: 0, cacheWrite: 0, hitRate: null }, null) === "↑100");
check("statsline suppresses CH when hitRate null despite cache", buildStatsLine({ input: 100, output: 0, cacheRead: 50, cacheWrite: 0, hitRate: null }, null) === "↑100 R50");
check("statsline compact scales tokens", buildStatsLine({ input: 48200, output: 6100, cacheRead: 112700, cacheWrite: 0, hitRate: 89 }, null, true) === "↑48k ↓6k R113k CH89%");

const turnSt = sumTokenStats([{ input: 100, output: 10, cacheRead: 900, cacheWrite: 0 }]); // hitRate 90
check("statsline full adds turn CH in parens", buildStatsLine(st, turnSt) === "↑300 ↓60 R900 W50 CH72.0% (turn 90.0%)");
check("statsline compact adds terse turn CH", buildStatsLine(st, turnSt, true) === "↑300 ↓60 R900 W50 CH72% T90%");
check("statsline turn with null hitRate adds no turn part", buildStatsLine(st, { input: 0, output: 5, cacheRead: 0, cacheWrite: 0, hitRate: null }) === "↑300 ↓60 R900 W50 CH72.0%");
check("statsline turn CH shows even when session CH is absent", buildStatsLine({ input: 100, output: 0, cacheRead: 0, cacheWrite: 50, hitRate: null }, turnSt) === "↑100 W50 (turn 90.0%)");
```

Run `node tests/statusline.test.mjs` — the compact-with-turn call
(`buildStatsLine(st, null, true)`) still returns the full form under the old
signature, and all four turn checks fail. Confirm red, then:

### 4b. Implement (green) in `pi/extensions/statusline.ts`

Replace `buildStatsLine`:

```ts
export function buildStatsLine(s: TokenStats, turn: TokenStats | null = null, compact = false): string {
 const parts = [`↑${formatTokens(s.input, compact)}`];
 if (s.output) parts.push(`↓${formatTokens(s.output, compact)}`);
 if (s.cacheRead) parts.push(`R${formatTokens(s.cacheRead, compact)}`);
 if (s.cacheWrite) parts.push(`W${formatTokens(s.cacheWrite, compact)}`);
 if ((s.cacheRead > 0 || s.cacheWrite > 0) && s.hitRate !== null) {
  parts.push(`CH${compact ? Math.round(s.hitRate) : s.hitRate.toFixed(1)}%`);
 }
 if (turn && turn.hitRate !== null) {
  parts.push(compact ? `T${Math.round(turn.hitRate)}%` : `(turn ${turn.hitRate.toFixed(1)}%)`);
 }
 return parts.join(" ");
}
```

The default `turn = null` keeps the existing render call sites valid through
this commit (they are swapped to the real state in Task 6).

Run `node tests/statusline.test.mjs` — green.

### 4c. Commit

```sh
git add pi/extensions/statusline.ts tests/statusline.test.mjs
git commit -m "feat(pi): show per-turn cache-hit rate in statusline stats row"
```

---

## Task 5: Wire the deepseek balance fetch

**Files:** `pi/extensions/statusline.ts`

No unit tests (thin glue, verified live). In the default export:

1. Add the URL next to the other URL consts:

   ```ts
   const DEEPSEEK_BALANCE_URL = "https://api.deepseek.com/user/balance";
   ```

2. After `fetchZai`, add:

   ```ts
   const fetchDeepseek = async (): Promise<QuotaFetch> => {
       const key = readDeepseekKey(process.env, (p) => readFileSync(p, "utf8"));
       if (!key) return DEEPSEEK_NO_KEY;
       try {
           const res = await fetch(DEEPSEEK_BALANCE_URL, {
               headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
               signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
           });
           return readDeepseekFetch(res.status, await res.text());
       } catch {
           return readDeepseekFetch(null, "");
       }
   };
   ```

3. In `refreshQuota`, extend the dispatch: the provider-none guard becomes

   ```ts
   if (p !== "minimax" && p !== "zai" && p !== "openai-codex" && p !== "deepseek") {
   ```

   and the fetch ternary becomes

   ```ts
   const fetched = await (p === "minimax" ? fetchMinimax() : p === "zai" ? fetchZai() : p === "deepseek" ? fetchDeepseek() : fetchCodex()).catch(
   ```

Verify: `node tests/statusline.test.mjs` still green; then run pi on the
`deepseek/deepseek-v4-flash` default and confirm the right-hand group shows the
live balance (`$4.28` at spec time) within one poll; `/model` to `zai/glm-5.2`
swaps to GLM gauges without a stale deepseek frame; a transient (offline) poll
shows `~$4.28` and self-heals.

### Commit

```sh
git add pi/extensions/statusline.ts
git commit -m "feat(pi): fetch deepseek credit balance in statusline"
```

---

## Task 6: Wire per-turn usage tracking

**Files:** `pi/extensions/statusline.ts`

No unit tests (thin glue, verified live). In the default export:

1. Extend the type import:

   ```ts
   import type { AssistantMessage, Usage } from "@earendil-works/pi-ai";
   ```

2. Next to `let tokenStats: TokenStats = sumTokenStats([]);`, add:

   ```ts
   let turnUsages: Usage[] = [];
   let turnStats: TokenStats | null = null;
   ```

3. After the `model_select` handler, register:

   ```ts
   pi.on("message_start", async (event) => {
       if (event.message.role === "user") turnUsages = [];
   });
   ```

4. At the top of the `session_start` handler (before
   `thinkingLevel = pi.getThinkingLevel();`), add `turnUsages = [];` — a
   session switch must not carry a previous session's turn into the new one.
5. Replace the `turn_end` handler:

   ```ts
   pi.on("turn_end", async (event, ctx) => {
       await refreshChanges();
       refreshTokenStats(ctx);
       const usage = event.message?.usage;
       if (usage) turnUsages.push(usage);
       turnStats = sumTokenStats(turnUsages);
   });
   ```

6. In the footer render, swap the two stats-line calls:

   ```ts
   let statsText = buildStatsLine(tokenStats, turnStats);
   if (visibleWidth(statsText) > inner) statsText = buildStatsLine(tokenStats, turnStats, true);
   ```

Verify: `node tests/statusline.test.mjs` still green; then live — after a
user message with several tool rounds, the stats row shows a turn CH that
grows with the rounds; the next user message resets it; the compact form shows
`T90%`-style when the line overflows; a resumed session shows no turn CH until
the next user message.

### Commit

```sh
git add pi/extensions/statusline.ts
git commit -m "feat(pi): track per-turn usage in statusline"
```

---

## Task 7: Docs — header comment and README

**Files:** `pi/extensions/statusline.ts`, `pi/README.md`

### 7a. Module header comment in `pi/extensions/statusline.ts`

In the first paragraph, extend the provider list and describe the stats row:

- after `…on an \`openai-codex\` model, and no right-hand group on any other
  provider.` → insert `DeepSeek credit balance via HTTP on a \`deepseek\`
  model,` before `and no right-hand group on any other provider.` (the list
  then reads MiniMax, Z.ai, Codex, DeepSeek).
- after `Single line, left/right justified; degrades full -> compact -> two
  lines as the terminal narrows, never dropping a segment.` → append `The
  stats row shows session token totals plus the cache-hit rate as a session
  average and per current turn (CH … (turn …)).`

### 7b. `pi/README.md` — the `extensions/statusline.ts` bullet

Four targeted edits in that bullet:

1. After `…with the auth headers fed over stdin so the token never reaches
   argv, env, or disk.` append: `On a \`deepseek\` model, the account's
   remaining credit from \`api.deepseek.com/user/balance\` — a dollar balance
   (\`$4.28\`), keyed from the same \`auth.json\` store.`
2. In the fault-label list, extend
   `(\`minimax key missing\`, \`minimax auth failed\`, \`zai key missing\`,
   \`codex login missing\`, \`codex token expired\`, \`curl missing\`)` with
   `, \`deepseek key missing\`, \`deepseek auth failed\`` before the closing
   paren.
3. After `…Degrades full → compact → two lines as the terminal narrows,
   never dropping a segment.` append: `The stats row shows session token
   totals with the cache-hit rate as a session average plus the current turn —
   \`CH72.0% (turn 90.0%)\`, compact \`CH72% T90%\`; the turn rate accumulates
   per user request and resets on the next one.`
4. `pi-specific because all three quota sources are` → `pi-specific because
   all four quota sources are`

Also update the dead-code note after the bullet: replace
`**Two of those three gauges are currently dead code.** \`minimax\` and
\`zai\` are no longer authenticated on this harness, and the other live
provider, \`qwen-token-plan\`, has no gauge — so in practice the right-hand
group renders on \`openai-codex\` only.` with
`**Two of those four gauges are currently dead code.** \`minimax\` and
\`zai\` are no longer authenticated on this harness, and \`qwen-token-plan\`
has no gauge — so in practice the right-hand group renders on
\`openai-codex\` and on \`deepseek\` (the default provider).`

### 7c. Verify and commit

```sh
node tests/statusline.test.mjs
sh tests/run.sh
git add pi/extensions/statusline.ts pi/README.md
git commit -m "docs(pi): document deepseek credit and per-turn CH in statusline"
```

---

## Spec coverage check

- `parseDeepseekBalance` / `readDeepseekFetch` / `readDeepseekKey` /
  `DEEPSEEK_NO_KEY` / `formatCredit` → Task 2
- `Quota` union + existing parser wrappers → Task 1
- `buildGroups` credit rendering, stale rules, expiry for windows only →
  Task 3
- `buildStatsLine` signature + turn rendering → Task 4
- `DEEPSEEK_BALANCE_URL`, `fetchDeepseek`, dispatch → Task 5
- turn state, `session_start`/`message_start` reset, `turn_end` accumulation,
  render calls → Task 6
- header comment + README → Task 7
- Testing list (all red-first pure cases) → Tasks 1–4; live checklist →
  Tasks 5–6
- Non-goals (no conversion, no granted/topped-up split, no per-turn tokens,
  60s poll, no qwen-token-plan) → deliberately absent from every task

## Corrections (post-hoc, recorded during execution)

- **Task 2:** the plan's `formatCredit` code block rendered unknown currencies
  as `JPY500.00` (no space), contradicting its own test and the spec
  (`JPY 500.00`). Implemented per the test: the fallback is
  `` `${b.currency} ` `` (trailing space). The spec governs.
- **Task 4:** the plan claimed the `turn = null` default keeps the existing
  render call sites valid. That is false: `buildStatsLine(tokenStats, true)`
  would pass `true` into the `turn` slot, pass `turn && turn.hitRate !== null`
  (`undefined !== null`), and throw `TypeError` on `toFixed` when the compact
  fallback path ran. The approved spec §3 mandates the call-site migration;
  the render line became `buildStatsLine(tokenStats, null, true)` inside
  Task 4's commit. Task 6 still swaps `null` → `turnStats`.

## Recorded findings (never loop)

- **Minor (final whole-branch review):** between a user `message_start` and
  that turn's first `turn_end`, the footer still renders the previous turn's
  CH (`turnStats` is only recomputed at `turn_end`) — exactly what the plan
  prescribes, so not a deviation. Optional one-line improvement: null
  `turnStats` in the `message_start` handler to make the display strictly
  honest during that sub-second window.
- **Minor (pre-existing, outside branch):** `CODEX_AUTH_FAILED` is imported
  but unused in `tests/statusline.test.mjs` (used in the module itself).
  Deserves a one-line follow-up cleanup.
