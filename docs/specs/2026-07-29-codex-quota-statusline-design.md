# codex quota in the pi statusline — Plus plan usage on `openai-codex` models

**Date:** 2026-07-29
**Status:** Approved, pending implementation
**Location:** `pi/extensions/statusline.ts`, `tests/statusline.test.mjs`,
`tests/fixtures/codex/`, `pi/README.md`
**Builds on:** `2026-07-28-provider-aware-statusline-design.md` (the provider
seam, `QuotaFetch`/`QuotaState`, error-handling conventions — all reused here)

## Goal

On an `openai-codex` model, the statusline's right-hand group shows real Codex
Plus plan usage, the same way it already shows MiniMax and Z.ai GLM quota. On
every other provider nothing changes. A missing or unusable credential renders
a `fatal` label naming the fix, never a silent empty gap.

Also in scope, from review of the existing implementation:

- fix `sumTokenStats` so `CH%` is the session-cumulative cache hit rate rather
  than the last message's (and doesn't go `null` mid-session when the last
  message happens to have zero prompt tokens);
- generalize `Quota` from two hardcoded windows to a list, because the Plus
  plan reports **one** window and forcing it into the two-window shape would
  be a lie in the type.

Out of scope: credits display (the account reads `has_credits: false,
balance: "0"` — YAGNI until credits actually exist to show), the
`code_review_rate_limit` / `additional_rate_limits` fields, and replacing the
mmx CLI for MiniMax (see Follow-ups).

## Background — how the data source was chosen

Four candidate routes were probed live on 2026-07-29. Three died; the survivor
was verified with the exact client that will run in production.

### Dead: Node `fetch` against the usage endpoint

`GET https://chatgpt.com/backend-api/codex/usage` exists (confirmed below),
but every request from Node's `fetch` (undici) — with a valid `Bearer` token,
`chatgpt-account-id`, and a codex-style `User-Agent` — returns **403 with
`cf-mitigated: challenge`**: Cloudflare bot-challenges undici's TLS fingerprint
before any routing happens. Not fixable within the no-new-dependencies
constraint.

### Dead: piggybacking on `after_provider_response`

The brief's option 2. The event signature (`{ status, headers }`) is real, and
the codex binary does contain `x-codex-credits-balance` /
`x-codex-rate-limit-reached-type` header strings — but the route is
structurally unavailable in pi:

- pi-ai's `openai-codex-responses` api calls `onResponse` (the hook that fires
  `after_provider_response`) **only on its SSE fetch path**;
- with the default `transport: "auto"`, codex turns ride a **WebSocket**, so
  the event never fires — verified with a live headless pi turn and a capture
  extension (extension loaded, `session_start` fired, turn completed, no
  `after_provider_response`);
- forcing `transport: "sse"` globally hung the session >150s before the probe
  was killed — consistent with the same Cloudflare challenge hitting the SSE
  fetch. The only transport that works is the one that never fires the event.

### Viable fallback: `codex app-server` JSON-RPC

`codex app-server` speaks JSON-RPC over stdio; its `account/rateLimits/read`
method (the one codex's own TUI uses for `/status`) returns the full snapshot
in ~950 ms including spawn, with clean errors (`"codex account authentication
required to read rate limits"` on a scratch `CODEX_HOME`). Rejected as primary
because it measures the **codex CLI's own login** (`~/.codex/auth.json`) — a
credential parallel to the one pi actually spends — and needs JSON-RPC framing
plus a heavyweight spawn. Documented here as the swap-in fallback if the
chosen route ever breaks: the reader/classifier seam means only the fetcher
changes.

### Chosen: `curl` against the usage endpoint with pi's own token

curl's TLS fingerprint passes where undici's is challenged. Verified live:

```
GET https://chatgpt.com/backend-api/codex/usage
Authorization: Bearer <openai-codex access token from pi's auth.json>
chatgpt-account-id: <accountId from the same entry>
User-Agent: codex_cli_rs/0.145.0 (Fedora 44.0.0; x86_64) kitty
→ 200 application/json
```

```json
{
  "plan_type": "plus",
  "rate_limit": {
    "allowed": true,
    "limit_reached": false,
    "primary_window": {
      "used_percent": 18,
      "limit_window_seconds": 604800,
      "reset_after_seconds": 536112,
      "reset_at": 1785832022
    },
    "secondary_window": null
  },
  "credits": { "has_credits": false, "unlimited": false, "balance": "0", … },
  "spend_control": { "reached": false, "individual_limit": null }
}
```

(Identity fields — `user_id`, `account_id`, `email` — omitted here and
placeholder-redacted in the fixture; the parser never reads them.)

Why this route wins: it measures **exactly the credential pi is spending
against**; the parser is as simple as Z.ai's; data is available at session
start with no turn required. Known risk, accepted deliberately: Cloudflare
allows curl's fingerprint **by policy we don't control**. If that flips, the
gauge degrades to `~`-stale / "quota unavailable" (visible, never silent), and
the app-server fallback above is the designed escape hatch.

### The payload's three traps

- `used_percent` is percent **consumed** — flip with `100 −`, like Z.ai. An
  unflipped gauge is silently inverted, the worst failure mode this feature
  family has.
- `reset_at` is epoch **seconds** where mmx/zai use milliseconds. Unconverted,
  `compactDuration` renders a ~55-year countdown — wrong in a way that only
  shows up live.
- The Plus plan exposes **one window** (`primary_window` = weekly, 604 800 s;
  `secondary_window: null`). There is no 5-hour window on this plan. The
  two-window `Quota` shape does not fit and must generalize rather than be
  forced.

### Token lifetime

pi's `openai-codex` entry carries `{ access, refresh, expires, accountId }`.
The access token's JWT lifetime is **240 h (10 days)**; pi refreshes and
persists it whenever the provider is used. An expired token therefore needs
>10 idle days — a rare edge handled with a `fatal` label that self-heals on
the next codex turn (the 60 s poll then picks up the refreshed token).

## Architecture

One new branch in the existing seam; everything downstream reused:

```
"openai-codex" ─> readCodexToken ─> spawn curl ─> readCodexFetch ─> QuotaFetch ─> applyFetch ─> QuotaState ─> buildGroups
```

`applyFetch`, `makeGenerationGuard`, the 60 s poll, the 30 s liveness tick,
the `~` staleness marker, the degradation ladder, colors and separators are
all unchanged.

### 1. `Quota` generalizes to a windows list

```ts
export interface QuotaWindow {
	remainingPct: number;
	endMs: number | null; // null = reset time unknown, NOT expired
}
export interface Quota {
	windows: QuotaWindow[]; // 1–2 entries, soonest-reset first
}
```

- `parseMinimaxQuota` and `parseZaiQuota` return two-element lists
  `[interval, weekly]` — **rendering is byte-identical to today**, pinned by
  the existing render tests carried over.
- `parseCodexUsage` returns one element (or two, if `secondary_window` ever
  appears for this plan — handled for free, ordered `[secondary?, primary]`
  by soonest reset… in practice codex's `primary` is the only entry today).
- `buildGroups` renders `quota.windows` joined by the existing `" | "`
  separator; a single window is one gauge with no separator. Per-window
  rendering (percentage + optional countdown, null `endMs` drops only the
  countdown) is unchanged.
- The render-time stale downgrade generalizes from "interval reset passed" to
  "**any** non-null `endMs` is in the past" — same semantics, list-shaped.

### 2. `parseCodexUsage(json: string): Quota | null`

Reads `rate_limit.primary_window` and optional `rate_limit.secondary_window`.
Per window:

- `used_percent` **required** finite number → `remainingPct = 100 − used_percent`.
  A window without it says nothing; missing on `primary_window` fails the
  parse (`null`), missing on a present `secondary_window` drops that window.
- `reset_at` **optional** → `endMs = reset_at * 1000`, else `null`. This is
  the Z.ai `nextResetTime` lesson applied in advance: no captured payload
  covers a fresh/idle window, so a field the gauge can live without must not
  be able to fail the parse.
- `limit_window_seconds`, `reset_after_seconds`, `credits`, `spend_control`,
  `plan_type`, `allowed`, `limit_reached` — tolerated and ignored.

Returns `null` on malformed JSON, absent `rate_limit`/`primary_window`, or
non-numeric required fields — the same contract as the sibling parsers.

### 3. `readCodexToken(env, readFile, nowMs)`

Pure, injectable, same conventions as `readZaiKey`. Resolves
`$PI_AUTH_DIR ?? ~/.pi/agent/auth.json`, reads `openai-codex`:

| condition | result |
| --- | --- |
| entry present, `access` a non-empty string, `expires` absent or `> nowMs` | `{ access, accountId }` |
| `expires <= nowMs` | `fatal` — full `codex token expired`, compact `codex auth` |
| no entry / no file / bad JSON / non-string `access` / unset HOME / `access` or `accountId` containing `"`, `\`, or newline (malformed — real JWTs/UUIDs never do) | `fatal` — full `codex login missing`, compact `no login` |

The distinction matters because the fixes differ: "expired" self-heals on the
next codex turn; "missing" needs `pi /login`. `accountId` absent is tolerated
(header simply omitted) — the endpoint authenticated fine with it, and
requiring it would be another unsampled-state assumption.

### 4. The curl invocation — credential never touches disk, argv, or env

Inside the default export (runtime imports only there, per the module
constraint):

```ts
const { spawn } = await import("node:child_process");
const child = spawn("curl", [
	"-sS",
	"-K", "-",                        // read config (the auth headers) from stdin
	"--max-time", "8",
	"-w", "\n__CODEX_STATUS__:%{http_code}",
	CODEX_USAGE_URL,
], { stdio: ["pipe", "pipe", "pipe"] });
child.stdin.write(curlConfig(access, accountId)); child.stdin.end();
```

- The `Authorization`, `chatgpt-account-id`, `User-Agent`, and `Accept`
  headers travel as a curl config document over **stdin** (`-K -`). Nothing
  secret appears in the argument vector (`/proc/*/cmdline`), the child's
  environment, or any file. This is why `pi.exec` cannot be used — it has no
  stdin support — and why `node:child_process` (a Node built-in) is.
- `curlConfig` is a pure exported helper (`header = "…"` lines) so the
  quoting/escaping is unit-testable without spawning anything.
- Status is parsed off the `-w` trailer (`__CODEX_STATUS__:NNN` on the last
  line of stdout); the body is everything before it. A missing trailer means
  curl died mid-transfer → `transient`.
- A hard `setTimeout` kill (belt to `--max-time`'s suspenders) bounds a hung
  spawn; both are cleared on close. Every spawn-level fault (`error` event,
  non-zero exit, kill) resolves to a `QuotaFetch` — the fetcher never rejects,
  and `refreshQuota`'s existing single-fold-site `.catch` stays as the outer
  guard regardless.

### 5. `readCodexFetch` classification

| condition | `QuotaFetch` | renders full / compact |
| --- | --- | --- |
| 200, body parses | `ok` | `82.0% 6d4h` |
| 200, body unparseable | `transient` | `~`-marked cache, else `quota unavailable` / `quota ?` |
| 401 | `fatal` | `codex auth failed` / `codex auth` |
| 403, body is JSON | `fatal` | `codex auth failed` / `codex auth` |
| 403, body is not JSON (Cloudflare challenge page) | `transient` | as transient above |
| other non-200 (404, 5xx, 429) | `transient` | as above |
| curl spawn `ENOENT` | `fatal` | `curl missing` / `no curl` |
| curl non-zero exit / timeout / killed / no status trailer | `transient` | as above |
| token reader returned `fatal` (§3) | that `fatal`, no HTTP call | per §3 |

The 403 split is deliberate: a Cloudflare challenge (HTML) is not
user-actionable, so labeling it "auth failed" would send the user to
`pi /login` for nothing — a `~`-stale gauge is the honest rendering. The JSON
test is `JSON.parse` on the body, not a `Content-Type` sniff: it's the same
discriminator the parser applies anyway, and CF's challenge page is
`text/html` markup that cannot parse.

All labels are plain words, never color-coded (deuteranomaly constraint,
unchanged from the parent spec).

### 6. Provider dispatch

`refreshQuota`'s gate becomes `p !== "minimax" && p !== "zai" &&
p !== "openai-codex"` → `{kind:"none"}`; the codex branch composes
`readCodexToken` → curl fetcher → `readCodexFetch`. The `model_select`
provider-change reset and the generation guard apply unchanged — a slow codex
response landing after a provider switch is discarded exactly like a slow mmx
one.

### 7. `sumTokenStats` hit-rate fix

Today `hitRate` is assigned **inside** the per-message loop from that
message's own numbers, so the rendered `CH%` is the *last* message's hit rate
— and becomes `null` mid-session if the last message had zero prompt tokens.
Fixed to compute once after the loop from the accumulated totals:
`hitRate = totalPrompt > 0 ? (t.cacheRead / totalPrompt) * 100 : null` where
`totalPrompt = t.input + t.cacheRead + t.cacheWrite`. A regression test pins
the multi-message cumulative case and the trailing-zero-prompt-message case.

### Reviewed and kept (not bugs, documented judgment calls)

- A `transient` arriving after a `fatal` state downgrades the specific label
  ("mmx logged out") to generic "quota unavailable". Reaching it requires a
  fatal state followed by a differently-shaped failure; the next poll
  re-classifies. Not worth a state machine extension.
- `readZaiFetch` treats 404/400 as `transient`. A permanently moved endpoint
  would show as perpetual `~`-stale rather than a label — visible, recoverable
  by an extension update, acceptable.

## Testing

Extends `tests/statusline.test.mjs`, same dependency-free convention (Node TS
type-stripping, `check(name, cond)`, wired through `tests/run.sh`). TDD, red
first. The `Quota` generalization lands first so every existing quota test is
migrated (not deleted) to the windows-list shape in the same commit that
changes the type.

- `parseCodexUsage`: the real captured fixture → one window, `82` remaining,
  `endMs === 1785832022000` (pins the flip **and** the seconds→ms conversion
  as separate assertions); `secondary_window` present → two windows; missing
  `reset_at` → `endMs: null`, parse still succeeds; missing `used_percent` →
  `null`; `used_percent` boundary `0` → `100` remaining, `100` → `0`;
  string-typed numbers → `null` (no arithmetic on digit strings); malformed
  JSON / absent `rate_limit` / absent `primary_window` → `null`; credits and
  spend-control fields absent entirely → still parses.
- `readCodexToken`: valid entry; `PI_AUTH_DIR` honored; `expires` in the past
  → expired fatal; `expires` absent → treated as valid; missing entry / bad
  JSON / reader throws / non-string access → missing fatal; absent
  `accountId` tolerated.
- `curlConfig`: emits exactly the expected header lines; a token or accountId
  containing `"`, `\`, or a newline is rejected (`null` → missing-credential
  fatal) rather than escaped — legitimate JWTs and UUIDs are base64url/hex and
  never contain them, so such a value is malformed input, not a quoting
  problem.
- `readCodexFetch`: one case per classification row, including 403+JSON vs
  403+HTML (the real challenge page's first bytes as the non-JSON body), and
  the no-trailer case.
- `sumTokenStats`: cumulative hit rate across messages with differing rates;
  final message with zero prompt tokens no longer nulls the session rate.
- `buildGroups`: one-window quota renders a single gauge with no stray
  separator; two-window rendering byte-identical to the pre-change snapshot
  for mmx/zai shapes; stale downgrade fires when any window's `endMs` passed;
  null `endMs` still does not trigger it.
- Composed path: fixture JSON → `readCodexFetch` → `applyFetch` →
  `buildGroups` → `layout` at full/compact/wrapped widths — asserted on the
  painted output, not just the units.

### Fixtures (`tests/fixtures/codex/`, tracked in git — never `.superpowers/`)

- `usage-plus-midwindow.json` — the 2026-07-29 live capture, identity fields
  (`user_id`, `account_id`, `email`) replaced with placeholders. No
  credentials were ever part of the payload.
- `usage-plus-fresh-window.json` — synthetic: `used_percent: 0`, no
  `reset_at` (the state that broke Z.ai and could not be sampled live —
  constructed, and labeled as synthetic in a comment key).
- `cf-challenge.html` — first ~40 lines of the real challenge page body, for
  the 403-non-JSON classification test.

## Wiring (README)

`pi/README.md`, statusline bullet: the quota gauges cover a third provider —
`openai-codex` via `GET chatgpt.com/backend-api/codex/usage`, authenticated
with pi's own `openai-codex` token from `auth.json` (`pi /login`), fetched
through `curl` because Cloudflare challenges Node's TLS fingerprint. Notes
the single-window Plus rendering and the `curl` runtime dependency.

## Live verification checklist (user-run)

1. `pi` on an `openai-codex` model: right group shows one gauge — remaining %
   + countdown — within a second or two of session start (no turn needed);
   sanity-check the % against `codex` TUI `/status` or
   chatgpt.com/codex/settings/usage.
2. Countdown ticks down across the 30 s liveness tick; value refreshes on the
   60 s poll after making a turn (used % should move after a few turns).
3. `/model` to a `zai` model → GLM gauges; back to codex → codex gauge, no
   stale frame from the other provider.
4. `/model` to an OpenRouter model → right group empty, left group unpadded.
5. `PI_AUTH_DIR=$(mktemp -d) pi` on a codex model → `codex login missing`.
6. Corrupt copy of `auth.json` in a scratch `PI_AUTH_DIR` → footer still
   renders (label, no crash).
7. Narrow the terminal: full → compact (`82%`-style) → two-line wrap, gauge
   never silently dropped.
8. `sh tests/run.sh` green in the repo **and** in a fresh worktree.

## Follow-ups (explicitly out of scope)

- **MiniMax over HTTP:** investigate whether MiniMax's **documentation**
  exposes a usage/quota endpoint that accepts the API key pi already stores
  (`minimax.key` in `auth.json`) — the Z.ai pattern. Do **not** reverse mmx's
  own route (its "cookie is missing" error indicates a session-cookie web
  endpoint, a credential lifecycle not worth owning). If a documented
  key-authenticated endpoint exists, mmx drops out and all three providers
  become HTTP fetchers behind the same reader seam.
- **app-server fallback:** if Cloudflare ever challenges curl persistently,
  swap the codex fetcher to `codex app-server` JSON-RPC
  (`account/rateLimits/read`, verified working ~950 ms) behind the same
  `readCodexFetch` seam.
- Credits rendering, if the account ever holds credits.
