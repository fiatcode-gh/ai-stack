# provider-aware statusline — quota gauges that follow the active provider

**Date:** 2026-07-28
**Status:** Design approved, pending spec review
**Location:** `pi/extensions/statusline.ts`, `tests/statusline.test.mjs`,
`pi/settings.example.json`, `pi/README.md`

## Goal

The statusline's right-hand group currently hardcodes MiniMax: it shells out to
`mmx quota show` unconditionally and renders block + weekly gauges from it. Since
the user began driving Z.ai GLM (`defaultProvider: "zai"`, `defaultModel:
"glm-5.2"`), those gauges report a provider the session is not spending on —
silently wrong numbers rather than a visible failure.

Make the gauges follow the active provider:

- on a `minimax` model → MiniMax block + weekly quota, exactly as today;
- on a `zai` model → GLM Coding Plan 5-hour + weekly quota;
- on any other provider → no right-hand group at all.

Scope is the **quota data source only**. The layout engine, degradation ladder,
colors, separators, left-hand group, and stats line are untouched.

Non-goals: the GLM plan level (`"lite"`/`"pro"`/`"max"`) and the MCP tool quota
(`TIME_LIMIT`, covering `search-prime`/`web-reader`/`zread`) — both omitted as
YAGNI; the tool quota in particular is not coding spend. Also out of scope:
`model-ladder.ts` and `agents/Explore.md`, which still hardcode MiniMax models
for subagent dispatch — tracked as a follow-up, deliberately not folded in here.

## Background

### Provider is a first-class field

`ctx.model` is a `Model<Api>` carrying `provider: ProviderId` alongside
`id`/`name`. No prefix-parsing of the model id is needed — `ctx.model?.provider`
yields `"minimax"` / `"zai"` directly.

pi fires a `model_select` event (`{ model, previousModel, source }`, where
`source` is `"set" | "cycle" | "restore"`) whenever the active model changes, so
provider changes are observable mid-session rather than only at `session_start`.

### The two quota sources

**MiniMax** — `mmx quota show --output json --non-interactive`, already wired.
`model_remains[]`, row `model_name === "general"`:
`current_interval_remaining_percent` + `end_time`,
`current_weekly_remaining_percent` + `weekly_end_time` (epoch ms).

**Z.ai** — `GET https://api.z.ai/api/monitor/usage/quota/limit`. Authenticated
with the raw API key in the `Authorization` header — **no `Bearer` prefix**.
Verified live against the user's own key; response shape:

```json
{"code":200,"success":true,"data":{
  "level":"lite",
  "limits":[
    {"type":"TIME_LIMIT",  "unit":5,"percentage":0, "nextResetTime":1787592784986,"usageDetails":[…]},
    {"type":"TOKENS_LIMIT","unit":3,"percentage":3, "nextResetTime":1785218214275},
    {"type":"TOKENS_LIMIT","unit":6,"percentage":30,"nextResetTime":1785519184998}]}}
```

`unit: 3` is the rolling 5-hour window, `unit: 6` the weekly window; both carry
`nextResetTime` as an epoch-ms absolute, structurally parallel to mmx's
`end_time`/`weekly_end_time`. The live reset timers therefore keep working
unchanged (`resetMs − Date.now()`, computed each render).

### The convention flip — the load-bearing detail

mmx reports percent **remaining**. Z.ai's `percentage` is percent **consumed**.

Piping Z.ai's number straight into the existing `formatUsage` (documented as
"Usage percent REMAINING") would render `30%` weekly as "30% left" when it means
"70% left" — a silently inverted gauge, a worse failure than the wrong-provider
gauge being fixed.

**Resolution:** normalize to *remaining* at the adapter boundary. MiniMax passes
through; Z.ai converts `100 − percentage`. This keeps the MiniMax display
byte-identical, and pairs coherently with the adjacent countdown ("97% left,
resets in 2h14m").

### Credential source

The zai key is read from `~/.pi/agent/auth.json` (`{"zai":{"type":"api_key",
"key":"…"}}`), honoring `PI_AUTH_DIR` when set — the same path `pi-glm-usage`
uses. This composes with `pi /login` and creates no second copy of the secret.

Considered and rejected: sourcing the key from an environment variable
(`~/.config/environment.d/`). Env vars are injected into every process in the
user session and leak through `/proc/*/environ`, crash reports, and verbose
logs, and that file is mode `644` where `auth.json` is `600`. The usual
consolidation argument does not apply — `mmx` already keeps its own credential
store at `~/.mmx/config.json`, so an env var would add a third plaintext copy
rather than replace two.

## Architecture

One new seam in front of otherwise-unchanged code:

```
ctx.model.provider ──> adapter ──> Quota | null ──> buildGroups (unchanged)
```

The `Quota` interface, `buildGroups`, `layout`, `formatUsage`, `compactDuration`
and the whole degradation ladder are unmodified. Adapters are the only new unit.

### 1. Pure parsers (`export`ed, unit-tested)

`parseQuota` is renamed `parseMinimaxQuota` (behavior unchanged) and gains a
sibling:

- `parseZaiQuota(json: string): Quota | null` — parses the envelope, locates
  `data.limits[]` entries by `unit === 3` (interval) and `unit === 6` (weekly),
  converts each `percentage` to remaining via `100 − percentage`, and maps
  `nextResetTime` onto `intervalEndMs`/`weeklyEndMs`. Returns `null` if the
  envelope is malformed, `data.limits` is absent, either bucket is missing, or
  any resulting field is not a number — matching `parseMinimaxQuota`'s contract
  exactly.

Both stay pure and free of runtime pi imports, so Node's TS type-stripping can
load the module in tests with no network and no `mmx` on PATH.

A third pure helper keeps credential lookup testable:

- `readZaiKey(env: NodeJS.ProcessEnv, readFile: (p: string) => string): string |
  null` — resolves the auth dir as `env.PI_AUTH_DIR ?? \`${env.HOME}/.pi/agent\``
  (taking the home directory from `env` rather than `os.homedir()` keeps the
  function pure and injectable), parses `auth.json`, returns `data.zai.key`, or
  `null` on any fault (unset `HOME`, unreadable file, bad JSON, absent zai
  entry, non-string key).

### 2. Provider dispatch

A single async `refreshQuota()` switches on the tracked provider:

| provider | fetch | parser | convention |
| --- | --- | --- | --- |
| `minimax` | `pi.exec("mmx", …)`, 8s timeout | `parseMinimaxQuota` | remaining — pass through |
| `zai` | `fetch(QUOTA_URL, { headers, signal })`, 8s timeout | `parseZaiQuota` | consumed — `100 − percentage` |
| anything else / `undefined` | — | — | sets `quota = null` |

The zai branch no-ops (leaving quota untouched) when `readZaiKey` returns `null`
or the response status is not 200.

### 3. Provider tracking

- `session_start` seeds `provider = ctx.model?.provider` before the initial
  `refreshQuota()`.
- A new `pi.on("model_select", …)` handler sets `provider = event.model.provider`
  and, **when the provider actually changed**, clears `quota = null` before
  awaiting a fresh `refreshQuota()`.

Clearing on switch matters: without it, a MiniMax→GLM switch would keep showing
the previous provider's gauges for up to the 60s poll interval — reintroducing
the exact wrong-numbers bug in miniature. A model switch *within* the same
provider leaves the cached quota in place (no flicker).

### 4. Error handling

Unchanged contract, extended to the new failure modes: any fault — `mmx` absent,
non-zero exit, HTTP error or non-200, malformed JSON, timeout/abort, missing or
unreadable `auth.json`, no zai key — leaves the last known quota in place and
never throws. Only an unrecognized provider deliberately sets `quota = null`.

`buildGroups` already returns `[]` for a null quota, and `layout` already renders
a left-group-only line with no padding, so "displays nothing" needs no new
layout code — that path exists and is covered by the current tests.

## Testing

Extends `tests/statusline.test.mjs`, same dependency-free convention (Node native
TS type-stripping, `check(name, cond)` harness, wired through `tests/run.sh`).
TDD, red first:

- `parseZaiQuota`: the real captured payload above → interval `97`/weekly `70`
  remaining with the correct reset epochs (asserts the consumed→remaining flip
  explicitly, not just "parses"); missing `unit:3` bucket → `null`; missing
  `unit:6` bucket → `null`; `TIME_LIMIT`-only payload → `null`; malformed JSON →
  `null`; non-numeric `percentage` → `null`; boundary values `0` → `100`
  remaining and `100` → `0` remaining.
- `parseMinimaxQuota`: existing cases carry over verbatim under the new name.
- `readZaiKey`: key present; `PI_AUTH_DIR` override honored; missing file
  (reader throws) → `null`; bad JSON → `null`; no `zai` entry → `null`;
  non-string key → `null`.

The pi wiring (the `model_select` handler, `fetch`, poller, `setFooter`) stays
thin glue verified live, consistent with how the existing handlers are treated.

Live verification checklist: on `zai/glm-5.2` the gauges show GLM 5h + weekly
remaining and tick down; `/model` to a `minimax/*` model swaps to MiniMax gauges
without a stale frame; `/model` to an OpenRouter model drops the right-hand group
and leaves the left group correctly unpadded; a deliberately corrupted `auth.json`
leaves the last-known gauges rather than crashing the footer.

## Wiring (settings + README)

- `pi/settings.example.json`: add `"npm:@ayulab/pi-rewind"` to `packages`
  (installed in the live config but missing from the example), and refresh the
  stale `defaultProvider`/`defaultModel` so the example reflects the current
  setup.
- `pi/README.md`: note under the `statusline.ts` bullet that the quota gauges are
  provider-aware (MiniMax via `mmx`, Z.ai via the monitor endpoint, nothing
  otherwise) and that the zai key comes from `auth.json`/`pi /login`. The
  extension stays pi-specific — it now depends on two provider-specific sources
  rather than one, which reinforces rather than weakens that placement.
