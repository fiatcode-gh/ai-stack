# DeepSeek credit + per-turn CH in the statusline

**Date:** 2026-08-04
**Status:** Draft — awaiting approval
**Location:** `pi/extensions/statusline.ts`, `tests/statusline.test.mjs`, `pi/README.md`

## Goal

Two changes to the statusline footer:

1. When the active provider is `deepseek`, the right-hand usage group shows the
   DeepSeek account's remaining credit as a dollar amount (`$4.28`), instead of
   nothing.
2. The stats line's CH indicator additionally shows the **current turn's**
   cache-hit rate beside the existing session average: full
   `CH92.3% (turn 87.1%)`, compact `CH92% T87%`.

## Background

### DeepSeek balance endpoint — verified live 2026-08-04

`GET https://api.deepseek.com/user/balance`, header `Authorization: Bearer
<key>`, key from `~/.pi/agent/auth.json` (`{"deepseek":{"type":"api_key",
"key":"…"}}`, honoring `PI_AUTH_DIR`) — the same credential pattern as
`readZaiKey`. Live response with the user's own key:

```json
{"is_available":true,"balance_infos":[
  {"currency":"USD","total_balance":"4.28",
   "granted_balance":"0.00","topped_up_balance":"4.28"}]}
```

Official docs confirm the contract: `is_available` is "whether the user's
balance is sufficient for API calls"; `balance_infos[]` holds one entry per
currency (`CNY` | `USD`); `total_balance` is a **string** (granted + topped up).
Multiple currency entries are possible. A balance has **no reset time** — there
is nothing to count down.

### Why `Quota` becomes a discriminated union

The existing `Quota` model is percent windows with reset countdowns. A dollar
balance cannot be expressed as a percentage window. Two options considered:

- **Parallel credit state** (a second `QuotaState`-like union for credit only)
  — rejected: `stale` would have to carry either a quota or a balance, so the
  state machine bifurcates; the render site would juggle two parallel states.
- **`Quota` as a discriminated union** — accepted. `QuotaState` /
  `QuotaFetch` / `applyFetch` / the poll loop / the generation guard are all
  untouched; only the three existing parsers wrap their result in
  `{kind:"windows"}`, and `buildGroups` switches on `quota.kind`.

### Turn semantics — user decision

"Turn" = **since the last user message**: accumulate usage of all assistant
messages that follow a user message; reset when the next user message arrives.
(Rejected: last-LLM-round only — too noisy, each tool round replaces the number
and small all-cached rounds read ~100%.)

Display format — user decision: full `CH92.3% (turn 87.1%)`, compact
`CH92% T87%`. The session average keeps its existing position and spelling.

## Architecture

### 0. New pure types

```ts
export interface CreditBalance {
    currency: string; // "USD" | "CNY" | …  (raw code, not a symbol)
    amount: number;   // parsed total_balance
}
export type Quota =
    | { kind: "windows"; windows: QuotaWindow[] }       // existing providers
    | { kind: "credit"; balances: CreditBalance[] };    // deepseek
```

`QuotaState` and `QuotaFetch` are unchanged; a credit quota rides through the
same `ok` / `stale` / `unavailable` / `none` machinery.

### 1. Pure parsers and readers (exported, unit-tested)

- `parseDeepseekBalance(json: string): Quota | null` — parses
  `balance_infos[]`; each entry requires a string `currency` (non-empty) and a
  string `total_balance` that parses to a finite number. Empty array,
  malformed JSON, or any malformed entry → `null`. Returns
  `{kind:"credit", balances}`. `is_available` is **not** required: `false`
  just means the parsed amount renders (typically `$0.00`) — a real,
  actionable state, not a fetch failure.
- `readDeepseekFetch(status: number | null, body: string): QuotaFetch` —
  401/403 → fatal `{full:"deepseek auth failed", compact:"deepseek auth"}`;
  any other non-200 (incl. 402, not observed on this endpoint) → `transient`;
  200 with a parse failure → `transient`.
- `readDeepseekKey(env, readFile): string | null` — mirror of `readZaiKey`
  against `data.deepseek.key`.
- `DEEPSEEK_NO_KEY: QuotaFetch` — `{kind:"fatal", full:"deepseek key missing",
  compact:"no key"}`.
- `formatCredit(b: CreditBalance): string` — `${symbol}${amount.toFixed(2)}`;
  symbol map `USD → $`, `CNY → ¥`, `EUR → €`, `GBP → £`; any other currency
  renders the raw code (`JPY 500.00`). No thousands separators, no currency
  conversion — native amounts only.
- Existing parsers `parseMinimaxQuota`, `parseZaiQuota`, `parseCodexUsage`
  wrap their return in `{kind:"windows", windows: …}` (behavior otherwise
  unchanged).

### 2. Right-hand rendering in `buildGroups`

```ts
const q = st.quota;
if (q.kind === "credit") {
    // one token per balance, joined with sep(" | ") like windows:
    //   $4.28 | ¥30.00
    // color COLORS.usage; stale prefix "~" identical to windows.
}
// q.kind === "windows": unchanged path.
```

The `stale` **expiry** downgrade (`s.now > w.endMs`) applies to windows only —
credit has no reset time. A `stale` credit from a transient fetch still renders
the `~` prefix.

### 3. Turn stats (pure, exported)

- `sumTokenStats` unchanged — it is already a cumulative reducer over a list.
- `buildStatsLine(s: TokenStats, turn: TokenStats | null, compact = false)`
  — signature change: `turn` becomes the second parameter (data before the
  format flag). Existing call sites update from `buildStatsLine(st, true)` to
  `buildStatsLine(st, null, true)`.
- Rendering: after the session CH part, when `turn !== null` and
  `turn.hitRate !== null`, append `(turn 87.1%)` (full) or `T87%`
  (compact). A null turn hitRate (zero-prompt turn, or no turn yet) appends
  nothing. The turn part is independent of the session CH — it may appear
  even when the session has no CH (no cacheRead but a cached turn).

### 4. Wiring (default export, live-verified, not unit-tested)

- `DEEPSEEK_BALANCE_URL = "https://api.deepseek.com/user/balance"`.
- `fetchDeepseek()`: `readDeepseekKey` → `fetch(url, {headers:{Authorization:
  \`Bearer ${key}\`}, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)})` →
  `readDeepseekFetch` — same shape as `fetchMinimax`/`fetchZai`.
- `refreshQuota` dispatch gains `p === "deepseek"` → `fetchDeepseek()`.
- Turn tracking:
  - `let turnUsages: Usage[] = []` at module scope (next to `tokenStats`).
  - `pi.on("session_start")`: reset `turnUsages = []` — a session switch must
    not carry a previous session's turn into the new one.
  - `pi.on("message_start", e => { if (e.message.role === "user") turnUsages = []; })`.
  - In the existing `turn_end` handler: if `event.message.usage` is present,
    push it, then `turnStats = sumTokenStats(turnUsages)`; an absent usage
    leaves the accumulation untouched (a provider that reports no usage must
    not zero the turn rate).
  - `let turnStats: TokenStats | null = null` (null until the first turn).
- Stats-line render: `buildStatsLine(tokenStats, turnStats)` then the compact
  variant on overflow, then truncate — same ladder as today. The existing
  "all-zero session → no stats line" guard is unchanged.

Behavior notes: a resumed session shows session CH without a turn CH until the
next user message (honest — no synthetic turn). Turn stats span providers,
exactly like the session stats already do.

## Error handling

| condition | `QuotaFetch` | renders |
| --- | --- | --- |
| 200, valid payload | `ok` | `$4.28` (per balance, ` | `-joined) |
| `readDeepseekKey` → null | `fatal` | `deepseek key missing` / `no key` |
| HTTP 401 / 403 | `fatal` | `deepseek auth failed` / `deepseek auth` |
| status null (threw/timeout), 5xx, other non-200 | `transient` | `~`-stale cache, else `quota unavailable` / `quota ?` |
| 200, unparseable body | `transient` | as above |
| provider not deepseek | — | existing dispatch, unchanged |

`is_available: false` is not in this table — it is a valid reading (`$0.00`).
Nothing in this path throws: `fetchDeepseek` faults fold into `QuotaFetch`
like every other fetcher, and the existing `.catch` at the fold site keeps its
promise.

## Testing (TDD, red first)

Extends `tests/statusline.test.mjs` (dependency-free, Node TS type-stripping,
wired through `tests/run.sh`):

- `parseDeepseekBalance`: live payload → `{kind:"credit", balances:
  [{currency:"USD", amount:4.28}]}`; two-currency payload → both entries in
  order; non-numeric `total_balance` → `null`; empty `balance_infos` → `null`;
  malformed JSON → `null`; missing `balance_infos` → `null`.
- `readDeepseekFetch`: 200+valid → `ok`; 401 and 403 → fatal "deepseek auth
  failed"; `status:null` → `transient`; 500 → `transient`; 200+unparseable →
  `transient`.
- `readDeepseekKey`: key present; `PI_AUTH_DIR` override; missing file → `null`;
  bad JSON → `null`; no deepseek entry → `null`; non-string key → `null`.
- `formatCredit`: `$4.28`; `¥30.00`; `€9.99`; unknown code `JPY 500.00`;
  zero `$0.00`.
- Existing parser assertions: mechanical update for the `{kind:"windows"}`
  wrapper (each `q.windows…` becomes `q.kind === "windows" && q.windows…`).
- `buildStatsLine`: new signature — turn present → full
  `… CH72.0% (turn 87.1%)` and compact `… CH72% T87%`; turn null → output
  byte-identical to today; turn with null hitRate → no turn part; turn CH
  shown while session CH absent.
- `buildGroups`: credit state → `$4.28` token (usage color); stale credit →
  `~$4.28`; `unavailable`/`none` unchanged.
- `applyFetch`, `makeGenerationGuard`, `layout`: untouched, existing cases
  carry over.

Live verification checklist: on `deepseek` the right group shows the live
balance (`$4.28` at spec time); `/model` to `zai/*` swaps to GLM gauges with
no stale frame; `/model` to `openai-codex` swaps to Codex usage; turn CH
appears after the first user message and resets on the next; the compact stats
line shows `T87%`; a narrow terminal still truncates rather than breaking.

## Docs

- Header comment of `pi/extensions/statusline.ts`: add deepseek to the
  provider list (credit via `/user/balance`), note the CH turn + session pair.
- `pi/README.md`: statusline bullet — deepseek credit from `auth.json` /
  `pi /login`, CH shows turn + session average.
- `pi/settings.example.json`: no change (no new packages).

## Non-goals (YAGNI)

- No currency conversion — native amounts only.
- No granted vs topped-up split — `total_balance` only.
- No per-turn token totals or cost — only the CH rate.
- No poll-cadence change (60s stands).
- No quota work for `qwen-token-plan` — a zero-cost subscription.

> **Post-implementation note (2026-08-04):** `buildStatsLine`'s `turn`
> parameter was implemented with a default (`turn: TokenStats | null = null`)
> rather than required, so the signature change lands in one commit and the
> real state is wired in a later one — no intermediate commit regresses the
> live footer. Behavior at the tip is identical to the spec's required form.
