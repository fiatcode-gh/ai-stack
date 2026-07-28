# provider-aware statusline — quota gauges that follow the active provider

**Date:** 2026-07-28
**Status:** Implemented on feat/provider-aware-statusline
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

…and make the gauges honest about their own failures: distinguish "this provider
has no quota source" from "the quota tool is missing", "you are logged out", and
"I could not reach it just now" (see Error handling).

Scope is the **right-hand group only** — its data sources and the state it can be
in. The layout engine, degradation ladder, colors, separators, left-hand group
and stats line are untouched; `buildGroups` changes only in how it derives the
right-hand group's tokens.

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

**Resolution:** normalize to *remaining* at the reader boundary. MiniMax passes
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

One new seam in front of otherwise-unchanged layout code:

```
ctx.model.provider ──> reader ──> QuotaFetch ──> applyFetch ──> QuotaState ──> buildGroups
```

`layout`, `formatUsage`, `compactDuration`, the left-hand group, the stats line
and the whole degradation ladder are unmodified. `buildGroups` changes only in
how it derives the right-hand group.

### 0. State model

The footer's right-hand group is driven by a discriminated state rather than
`Quota | null`, so it can distinguish "no quota source", "cannot reach the quota
source", and "the quota source says you are logged out":

```ts
type QuotaState =
  | { kind: "ok";          quota: Quota }
  | { kind: "stale";       quota: Quota }                    // transient fault, last-known values
  | { kind: "unavailable"; full: string; compact: string }   // permanent, actionable
  | { kind: "none" };                                        // provider has no quota source
```

Provider readers return a narrower per-attempt result, leaving the "do we have a
cached value to fall back on" decision to a single reducer:

```ts
type QuotaFetch =
  | { kind: "ok";        quota: Quota }
  | { kind: "fatal";     full: string; compact: string }  // will not fix itself
  | { kind: "transient" };                                // the next poll may succeed
```

### 1. Pure readers and parsers (`export`ed, unit-tested)

`parseQuota` is renamed `parseMinimaxQuota` (behavior unchanged) and gains a
sibling, plus a fault-classifying reader per provider:

- `parseZaiQuota(json: string): Quota | null` — parses the envelope, locates
  `data.limits[]` entries by `unit === 3` (interval) and `unit === 6` (weekly),
  converts each `percentage` to remaining via `100 − percentage`, and maps
  `nextResetTime` onto `intervalEndMs`/`weeklyEndMs`. Returns `null` if the
  envelope is malformed, `data.limits` is absent, either bucket is missing, or
  any resulting field is not a number — matching `parseMinimaxQuota`'s contract
  exactly.

- `readMinimaxFetch(res: { stdout: string; stderr: string; code: number;
  killed: boolean }): QuotaFetch` — classifies an `mmx` invocation (table
  below). Looks for the error envelope on stdout first, then stderr.

- `readZaiFetch(status: number | null, body: string): QuotaFetch` — classifies
  an HTTP attempt; `status === null` means the request threw or timed out.

- `applyFetch(prev: QuotaState, next: QuotaFetch): QuotaState` — the reducer.
  `ok` → `{kind:"ok"}`. `fatal` → `{kind:"unavailable"}`, **discarding any cached
  quota** (a logged-out CLI must not keep rendering the numbers it returned ten
  minutes ago). `transient` → `{kind:"stale", quota}` when `prev` carries a
  quota, else `{kind:"unavailable", full:"quota unavailable", compact:"quota ?"}`.

All stay pure and free of runtime pi imports, so Node's TS type-stripping can
load the module in tests with no network and no `mmx` on PATH.

A further pure helper keeps credential lookup testable:

- `readZaiKey(env: NodeJS.ProcessEnv, readFile: (p: string) => string): string |
  null` — resolves the auth dir as `env.PI_AUTH_DIR ?? \`${env.HOME}/.pi/agent\``
  (taking the home directory from `env` rather than `os.homedir()` keeps the
  function pure and injectable), parses `auth.json`, returns `data.zai.key`, or
  `null` on any fault (unset `HOME`, unreadable file, bad JSON, absent zai
  entry, non-string key).

### 2. Provider dispatch

A single async `refreshQuota()` switches on the tracked provider:

| provider | attempt | reader | convention |
| --- | --- | --- | --- |
| `minimax` | `pi.exec("mmx", ["quota","show","--output","json","--non-interactive"])`, 8s timeout | `readMinimaxFetch` | remaining — pass through |
| `zai` | `fetch(QUOTA_URL, { headers, signal })`, 8s timeout | `readZaiFetch` | consumed — `100 − percentage` |
| anything else / `undefined` | — | — | sets `state = {kind:"none"}` |

The result is folded in via `state = applyFetch(state, fetch)`.

### 3. Provider tracking

- `session_start` seeds `provider = ctx.model?.provider` before the initial
  `refreshQuota()`.
- A new `pi.on("model_select", …)` handler sets `provider = event.model.provider`
  and, **when the provider actually changed**, resets `state = {kind:"none"}`
  before awaiting a fresh `refreshQuota()`.

Resetting on switch matters: without it, a MiniMax→GLM switch would keep showing
the previous provider's gauges for up to the 60s poll interval — reintroducing
the exact wrong-numbers bug in miniature. It also prevents the new provider's
first transient failure from falling back to the *old* provider's cached numbers
via the `stale` branch. A model switch *within* the same provider leaves the
state intact (no flicker).

### Generation guard — closing the cross-provider race

The scheme above still races as first implemented: `refreshQuota` reads
`provider` at the top of the function, then awaits the fetch, then writes
`quotaState` only after the await resolves. If the provider changes *while a
fetch is in flight* — a `model_select` firing mid-poll, or a rapid A → B → A
model cycle — a slow response belonging to the *old* provider can land after
the new provider's own fetch and overwrite its state, for up to the 60s poll
interval. A plain "has `provider` changed" check at write-time can't catch
this: on an A → B → A cycle, `provider` is back to `A` by the time the stale
`A` result lands, so it looks current even though a newer `A` fetch already
superseded it.

The fix is `makeGenerationGuard()`. `begin()` issues a monotonically
increasing token at the *start* of every `refreshQuota()` call — the one from
`session_start`, every 60s poll, and every `model_select` — and `isCurrent(token)`
reports whether that token is still the latest one issued. `refreshQuota` calls
`isCurrent(token)` immediately after its `await`, before writing `quotaState`; a
superseded result is discarded instead of folded in. Because every call to
`begin()` bumps the generation regardless of provider, this also correctly
supersedes a same-provider poll that a newer poll or switch outraced — not only
the cross-provider case that motivated it.

### 4. Error handling

`pi.exec` **never rejects** — `execCommand` resolves a missing binary to
`{stdout:"", stderr:"", code:1, killed:false}`. The existing `try/catch` around
the mmx call is therefore dead code for the ENOENT case, and exit code alone
cannot separate "not installed" from "ran and failed". The discriminator is a
**parsed error envelope, in either stream**: a parseable `{"error":{…}}`
object found on stdout or stderr means mmx ran and reported a problem; both
streams truly blank on a non-zero exit means mmx never ran.

> **Correction (2026-07-28, post-implementation):** the first pass of this
> section asserted stdout was the discriminator, on the strength of a probe
> that ran `mmx quota show ... 2>&1` — merging stdout and stderr before
> capture. That merge hid where the envelope actually lands. With the streams
> captured separately, mmx writes its error envelope to **stderr**, not
> stdout; stdout is empty on every non-zero-exit path. The merged probe's
> fixtures all put the envelope on stdout, so all 115 tests of the day-one
> implementation passed while the real CLI's logged-out and bad-key cases
> both fell through to the "not installed" branch in production — a wrong,
> permanent label. The table and classification below are the corrected,
> stream-separated observations; `readMinimaxFetch` now checks stdout first,
> then stderr.

Observed `mmx quota show --output json --non-interactive` behavior (verified
live with the streams captured separately, including a scratch `HOME` to
simulate a fresh machine):

| state | exit | stdout | stderr |
| --- | --- | --- | --- |
| logged in | `0` | payload JSON (`{"model_remains":[…]}`) | *(empty)* |
| not logged in | `3` | *(empty)* | `{"error":{"code":3,"message":"No credentials found.","hint":"..."}}` |
| bad/expired key | `1` | *(empty)* | warning prose, then `{"error":{"code":1,"message":"API error: cookie is missing, log in again (HTTP 200)"}}` |
| not installed | `1` | *(empty)* | *(empty)* |

The bad-key case is the one wrinkle: stderr there is not pure JSON. mmx prints
several lines of human-readable region/validation warnings before the `{`.
The envelope is still the last thing in the stream, so slicing from the first
`{` to the end and parsing that tail is sufficient — no general JSON scanner
needed.

Full classification:

| condition | `QuotaFetch` | renders full / compact |
| --- | --- | --- |
| parsed OK | `ok` | `97.0% 2h14m \| 70.0% 3d11h` |
| mmx: `killed` (timeout) | `transient` | as above |
| mmx: error envelope found (stdout checked first, then stderr), envelope's `error.code === 3` | `fatal` | `mmx logged out` / `mmx auth` |
| mmx: error envelope found, any other `error.code` | `fatal` | `mmx auth failed` / `mmx auth` |
| mmx: no envelope, exit ≠ 0, both streams blank | `fatal` | `mmx not installed` / `no mmx` |
| mmx: no envelope, exit ≠ 0, some output present | `transient` | `~`-marked cache, else `quota unavailable` / `quota ?` |
| mmx: exit 0 but unparseable / no `general` row | `transient` | as above |
| zai: `readZaiKey` → `null` | `fatal` | `zai key missing` / `no key` |
| zai: HTTP 401 / 403 | `fatal` | `zai auth failed` / `zai auth` |
| zai: `status === null` (threw/timed out), 5xx, other non-200 | `transient` | as above |
| zai: 200 but `parseZaiQuota` → `null` | `transient` | as above |
| provider not `minimax`/`zai` | — | `{kind:"none"}` → nothing |

The discriminator is always the envelope's own `error.code`, never the
process exit code — mmx has been observed to disagree between the two (a
`code:3` envelope can still arrive under a non-`3` process exit), so the
classifier must not conflate them.

The `fatal` labels are permanent until the user acts, and each names its own
fix. Rendering nothing for a logged-out CLI would be the same class of silent
failure this change exists to remove — worse than the wrong-provider gauges,
which were at least visible. Every marker is plain words: no state is encoded by
hue, so the line stays legible in greyscale (consistent with the original
statusline's deuteranomaly note).

Nothing in this path throws. Network, exec, filesystem and JSON faults all
resolve into one of the three `QuotaFetch` variants.

### Throw-safety at the fold site

Two real throw sources sit underneath "nothing in this path throws" and were
missed in the first pass. First, `pi.exec` rejecting: it resolves a missing
binary to `{code:1}` rather than rejecting, but that is one observed case, not
a contract — `EMFILE`/`EACCES` on spawn in a long session would reject.
Second, `readMinimaxFetch` itself: it read `res.stdout.trim()` on the
non-zero-exit branch without checking that `res.stdout` is actually a string,
so a malformed `ExecResult` (e.g. `stdout: undefined`) threw a `TypeError`
straight out of an exported pure function.

Both are now guarded. `readMinimaxFetch` treats a non-string `stdout` **or
`stderr`** as absent, routing it through the same "not installed" logic as
truly-empty output instead of throwing. `refreshQuota` wraps the fetch-and-fold —
`await (fetchMinimax() | fetchZai()).catch(() => ({kind:"transient"}))` — so a
rejection from either provider's fetcher folds through `applyFetch` exactly
like a timeout, at the single fold site rather than duplicated into each
fetcher.

This matters because `session_start` awaits `refreshQuota()` via
`Promise.all`. An uncaught rejection there throws out of the handler before
`ctx.ui.setFooter` ever runs, losing the footer for the entire session — a
regression against `main`, whose `refreshQuota` wrapped the same `pi.exec` call
in a `try/catch` that left the gauges blank on the same fault. Guarding at the
fold site restores that behavior without reintroducing a duplicate
`try/catch` per provider.

### 5. Staleness

`stale` renders the cached gauges prefixed with a single `~`
(`~97.0% 2h14m | 70.0% 3d11h`) in both full and compact forms.

`buildGroups` additionally downgrades `ok` → `stale` when
`s.now > quota.intervalEndMs`. This is computed at render rather than in
`applyFetch`, because expiry happens *between* polls and `now` only advances at
render time.

This closes a latent bug in the current extension: a failed refresh keeps
rendering cached values as if fresh, and `compactDuration` clamps at `0m`, so
once the cached reset time passes the footer shows `0m` indefinitely — reading
as "quota exhausted right now" when it means "I have not been able to check".

Recovery is the existing 60s poll; a transient fault self-heals and the `~`
disappears. No backoff and no retry counter — YAGNI.

`buildGroups` already returns `[]` for an empty right group and `layout` already
renders a left-group-only line with no padding, so the `none` case needs no new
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
- `readMinimaxFetch`: one case per row of the classification table, using the
  literal streams captured above — valid stdout payload → `ok`; both streams
  empty + `code:1` → `fatal` "mmx not installed"; the real logged-out stderr
  fixture (`error.code:3`, `code:3`) → `fatal` "mmx logged out"; the real
  bad-key stderr fixture (prose + `error.code:1`, `code:1`) → `fatal` "mmx auth
  failed"; an envelope with `error.code:3` under a *mismatched* process
  `code:1` still → `fatal` "mmx logged out" (pins the envelope, not the exit
  code, as the discriminator); `code:0` with unparseable stdout → `transient`;
  `code:0` with a payload lacking the `general` row → `transient`;
  `killed:true` → `transient`; non-string `stdout` or `stderr` (malformed
  `ExecResult`) → classifies without throwing.
- `readZaiFetch`: 200 + valid body → `ok`; 401 and 403 → `fatal` "zai auth
  failed"; `status:null` → `transient`; 500 → `transient`; 200 + unparseable
  body → `transient`.
- `applyFetch`: `ok` replaces any prior state; `fatal` overwrites a cached
  quota rather than preserving it (asserts the discard explicitly); `transient`
  over an `ok`/`stale` prior → `stale` carrying the same quota; `transient` over
  `none`/`unavailable` → `unavailable` "quota unavailable".
- `buildGroups` right-group rendering: `ok` → unprefixed gauges; `stale` → the
  same gauges with a leading `~`; `unavailable` → the label, full form on a wide
  line and compact form on a narrow one; `none` → `[]`; and the expiry
  downgrade — an `ok` state with `now > intervalEndMs` renders `~`-prefixed
  without any fetch having failed.

The pi wiring (the `model_select` handler, `fetch`, poller, `setFooter`) stays
thin glue verified live, consistent with how the existing handlers are treated.

Live verification checklist: on `zai/glm-5.2` the gauges show GLM 5h + weekly
remaining and tick down; `/model` to a `minimax/*` model swaps to MiniMax gauges
without a stale frame; `/model` to an OpenRouter model drops the right-hand group
and leaves the left group correctly unpadded; renaming `mmx` off `PATH` shows
`mmx not installed`; running pi with a scratch `HOME` shows `mmx logged out`; a
`zai` entry removed from `auth.json` shows `zai key missing`; and a corrupted
`auth.json` leaves the footer rendering rather than crashing it.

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
