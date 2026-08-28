# Ollama Cloud usage windows in the statusline

**Date:** 2026-08-28
**Status:** Approved (poll amended to 120s, 2026-08-28)
**Location:** `pi/extensions/statusline.ts`, `tests/statusline.test.mjs`, `pi/README.md`

## Goal

When the active provider is `ollama-cloud`, the right-hand usage group shows the
account's two usage windows as percent remaining with period labels:

```
… | glm-5.3-flash, high - 41k/128k    5h 90% | 7d 96%
```

Everything else on the bar is unchanged; codex stays a single unlabeled
percentage, deepseek stays a dollar balance.

## Background

### Ollama usage endpoint — verified live 2026-08-28

`GET https://ollama.com/api/usage`, header `Authorization: Bearer <key>`, key
from `~/.pi/agent/auth.json` (`{"ollama-cloud":{"type":"api_key","key":"…"}}`,
honoring `PI_AUTH_DIR`) — the same credential store every other quota source
reads via `readAuthKey`. Live response with the user's own key:

```json
{"activity":{"cost":"0.00000","period":{"type":"last_4_weeks",
  "starting_at":"2026-08-03T00:00:00Z","ending_at":"…"}},
 "limits":{
   "session":{"usage":0.104,"models":[{"name":"glm-5.3-flash","request_count":120},…]},
   "weekly":{"usage":0.04,"models":[{"name":"glm-5.2","request_count":82},…]}}}
```

- `usage` is a 0–1 fraction **consumed**; the gauge stores percent REMAINING —
  flipped with `100 - usage*100`, like every windows provider before.
- `models[]` and `activity` are tolerated and ignored: the gauge is the two
  percentages, nothing else.
- The endpoint is undocumented (same caveat class as the codex poll). The
  response shape above matches what `pi-ollama-cloud` itself validates for
  (`isUsageResponse` requires both `session` and `weekly`); the parser here
  requires the same two fields and treats everything else as noise.

### No reset timestamps — the user decision

The endpoint exposes **no reset timestamps**. Verified live 2026-08-28:
`/api/usage` carries only the two fractions; `POST /api/me` returns account
info only (`Plan`, no usage); `GET /settings` (which the dashboard renders
reset times from) 303-redirects — browser-session only, the API key does not
authenticate it. There is an open feature request for `resets_at`
(ollama/ollama#15132); until it ships, no key-authed surface can produce an
honest countdown.

Options considered:

- **Estimated countdown** (anchor the window locally at the first observed
  usage, render `~2h`) — rejected by user decision: can be wrong by up to a
  full window after a restart, needs persisted state the statusline does not
  have, and a 7-day countdown with ±3.5 days of error is noise.
- **Scrape ollama.com/settings with browser cookies** (how Entelligentsia's
  tracker gets true countdowns) — rejected: cookie-decryption plus
  HTML-scraping machinery in a quota gauge, fragile against page changes.
- **Period labels** — accepted: `5h` / `7d` state the window length, which is
  also the maximum time to reset. Zero state, zero guesswork.

`QuotaWindow.endMs` already exists and stays: when Ollama ships `resets_at`,
the parser gains one field and true countdowns light up with no renderer
change.

## Architecture

### 0. `QuotaWindow` gains an optional label

```ts
export interface QuotaWindow {
    remainingPct: number;
    endMs: number | null;
    label?: string; // "5h" | "7d" — rendered before the percentage when present
}
```

Optional, so codex (which sends no label) renders byte-identically to today.
Two unlabeled percentages would be ambiguous (`42% | 88%` — which window is
which?); the label is the fix, and it matches the built-in bar's own
`5h … 7d …` vocabulary.

### 1. Pure parsers and readers (exported, unit-tested)

- `parseOllamaUsage(json: string): Quota | null` — requires
  `limits.session.usage` and `limits.weekly.usage`, both finite numbers
  (a string fraction is a fault, like every other numeric field here). Each
  maps to `{remainingPct: 100 - clamp(round(usage*100), 0, 100), endMs: null,
  label}` with labels `5h` (session) and `7d` (weekly), in that order.
  `remainingPct` clamps to 0–100 so an API drift past 1.0 cannot render a
  negative gauge. Missing either window, malformed JSON, or a non-numeric
  fraction → `null` (transient, like every unparseable body). Returns
  `{kind:"windows", windows:[…]}`.
- `readOllamaKey(env, readFile): string | null` — `readAuthKey(env, readFile,
  "ollama-cloud")`. auth.json only, per user decision: no `OLLAMA_API_KEY`
  env fallback (the key is already in auth.json; deepseek sets the
  auth-only precedent).
- `readOllamaFetch(status: number | null, body: string): QuotaFetch` —
  `classifyProviderFetch` with auth-failed labels
  `{full:"ollama auth failed", compact:"ollama auth"}`.
- `OLLAMA_NO_KEY: QuotaFetch` — `{kind:"fatal", full:"ollama key missing",
  compact:"no key"}`.

### 2. Labeled rendering in `buildGroups`

A window renders as today (percentage token in `COLORS.usage`, optional
countdown token after it), plus — only when `label` is present — a leading
`{text: label, color: COLORS.resetTimer}` token followed by `sep(" ")`:

```
5h 90% | 7d 96%        (muted "5h"/"7d", accent percentages)
```

`resetTimer` is the established "metadata beside a gauge" slot (muted,
secondary to the value it frames), so the value ramp is preserved: labels
quiet, gauges brightest. Labels render in compact mode too — dropping them
there would reintroduce the ambiguity the label exists to fix. Windows with
no label are untouched (codex regression guard).

### 3. Wiring (default export, live-verified, not unit-tested)

- `OLLAMA_USAGE_URL = "https://ollama.com/api/usage"`.
- `QUOTA_HTTP` widens to `Record<"deepseek" | "ollama-cloud", QuotaHttpSource>`;
  the ollama entry is a Bearer-header GET like deepseek's.
- `fetchOllama()` — the shared `fetchProviderQuota` path:
  `readOllamaKey` → GET → `readOllamaFetch`, same shape as `fetchDeepseek`.
- `refreshQuota` dispatch gains `p === "ollama-cloud"` → `fetchOllama()`.
- **Poll cadence 60s → 120s** (user decision, 2026-08-28): `POLL_MS` rises to
  120_000 for ALL quota sources — codex, deepseek, and ollama share the one
  poll loop, and none of these gauges move fast enough to warrant 60s. The
  codex curl child (the most expensive path) and the undocumented ollama
  endpoint both benefit from the gentler cadence. `TICK_MS` stays 30s — it
  drives countdown re-rendering, not fetching. `pi-ollama-cloud`'s own opt-in
  status bar (`/ollama-usage-status`) polls `/api/usage` on a 5-minute timer
  and is currently off; if the user ever enables both, they duplicate by
  choice — no coordination is built.

## Error handling

| condition | `QuotaFetch` | renders |
| --- | --- | --- |
| 200, valid payload | `ok` | `5h 90% \| 7d 96%` |
| `readOllamaKey` → null | `fatal` | `ollama key missing` / `no key` |
| HTTP 401 / 403 | `fatal` | `ollama auth failed` / `ollama auth` |
| status null (threw/timeout), 5xx, other non-200 | `transient` | `~`-stale cache, else `quota unavailable` / `quota ?` |
| 200, unparseable body (either window missing/malformed) | `transient` | as above |
| provider not ollama-cloud | — | existing dispatch, unchanged |

Both windows are an all-or-nothing reading: the endpoint has always returned
both, and a payload missing one is a shape drift better caught as transient
than half-rendered. Nothing in this path throws: `fetchOllama` faults fold
into `QuotaFetch` like every other fetcher, and the existing `.catch` at the
fold site keeps its promise.

## Testing (TDD, red first)

Extends `tests/statusline.test.mjs` (dependency-free, Node TS type-stripping,
wired through `tests/run.sh`), plus the assembled-path file where the provider
dispatch is exercised:

- `parseOllamaUsage`: live payload → `{kind:"windows", windows:[{remainingPct:
  90, endMs:null, label:"5h"}, {remainingPct:96, endMs:null, label:"7d"}]}`;
  `usage: 0` → `remainingPct: 100`; `usage: 1` → `remainingPct: 0`;
  `usage: 1.5` clamps to `0`; missing `session` → `null`; missing `weekly` →
  `null`; string fraction → `null`; malformed JSON → `null`; `models[]` and
  `activity` present → ignored, still parses.
- `readOllamaFetch`: 200+valid → `ok`; 401 and 403 → fatal "ollama auth
  failed"; `status:null` → `transient`; 500 → `transient`; 200+unparseable →
  `transient`.
- `readOllamaKey`: key present; `PI_AUTH_DIR` override; missing file → `null`;
  bad JSON → `null`; no ollama-cloud entry → `null`.
- `QUOTA_HTTP["ollama-cloud"]`: url is the usage endpoint;
  `buildHeaders(key)` yields `Authorization: Bearer <key>`.
- `buildGroups`: labeled window → muted label token + accent percentage token;
  two labeled windows joined ` | `; unlabeled window (codex shape) renders
  byte-identically to today; labeled + stale → leading `~` token; label with
  `endMs` set (future-proofing) → label, percentage, countdown in order.
- `applyFetch`, `layout`, `makeGenerationGuard`: untouched, existing cases
  carry over.

Live verification checklist: on `ollama-cloud` the right group shows the live
windows (`5h 90% | 7d 96%` at spec time); `/model` away and back swaps the
group with no stale frame; a narrowed terminal degrades full → compact without
dropping the labels; `/theme` switch repaints the new tokens through the same
slots.

## Docs

- Header comment of `pi/extensions/statusline.ts`: add ollama-cloud to the
  provider list (session/weekly windows via `/api/usage`, no reset stamps).
- `pi/README.md`: statusline bullet — ollama-cloud usage from `auth.json`,
  labels give the window length (the API exposes no reset time).

## Non-goals (YAGNI)

- No reset countdowns — the API exposes no timestamps (feature request
  ollama/ollama#15132 open); `endMs` plumbing stays for the day it does.
- No settings-page cookie scraping.
- No `OLLAMA_API_KEY` env fallback — auth.json only, like deepseek.
- No activity cost, no per-model request counts — the gauge is two percentages.
- No coordination with `pi-ollama-cloud`'s opt-in `/ollama-usage-status` bar.
- No per-provider poll cadences — one shared 120s `POLL_MS` for every source.