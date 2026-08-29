# Ollama Cloud reset countdowns from the wall clock

**Date:** 2026-08-29
**Status:** Approved
**Location:** `pi/extensions/statusline.ts`, `tests/statusline.test.mjs`, `pi/README.md`
**Supersedes:** the period-label decision in
`docs/specs/2026-08-28-ollama-statusline-design.md`

## Goal

On an `ollama-cloud` model the two usage windows show real reset countdowns,
computed locally from fixed global clock boundaries — no API support needed:

```
… | glm-5.3-flash, high - 41k/128k    41.3% 10m | 63.8% 1d15h10m
```

Two changes ride along, both of which the countdown work makes unavoidable:
the parser stops rounding away the precision the API sends, and the `5h`/`7d`
labels are removed.

## Background

### Why this reverses a decision made yesterday

`2026-08-28-ollama-statusline-design.md` rejected countdowns and shipped `5h`
/ `7d` window-LENGTH labels instead. Its reasoning was that an honest
countdown needs a reset timestamp, `/api/usage` has none, and a locally
anchored estimate "can be wrong by up to a full window after a restart" and
"needs persisted state the statusline does not have".

That reasoning assumed the windows are ROLLING — anchored per account at the
first request. They are not. They are fixed global boundaries on the wall
clock, identical for every account, so the reset time is a pure function of
`now`. Both objections dissolve: there is nothing to persist and nothing to
anchor, so a restart cannot desynchronise anything.

### The boundary rules

Reverse-engineered from a comment on ollama/ollama#12532 and confirmed
independently here (see "Live verification" below). Still undocumented, and
Ollama can change it without notice.

- **Session** — a pure 5-hour grid counted from the Unix epoch:
  `next = now + (18_000_000 - (now % 18_000_000))` in milliseconds.
- **Weekly** — every 7 days anchored to **Monday 00:00 UTC**:
  `next = now + (604_800_000 - ((now - 345_600_000) % 604_800_000))`.
  The 345_600_000ms (4 day) offset corrects for the epoch falling on a
  Thursday; 604800s is exactly 7 days, so the anchor never drifts.

The source note also glossed the session rule as "00:00, 05:00, 10:00, 15:00,
20:00 UTC daily". **That gloss is wrong and must not be implemented.** 24 is
not divisible by 5, so the epoch grid drifts 4 hours per UTC day and coincides
with those clock times only once every 5 days:

| date | epoch-grid boundaries (UTC) |
| --- | --- |
| Sat 2026-08-29 | 04:00 09:00 14:00 19:00 |
| Sun 2026-08-30 | 00:00 05:00 10:00 15:00 20:00 |
| Mon 2026-08-31 | 01:00 06:00 11:00 16:00 21:00 |

The daily-clock reading would also require a ragged 4-hour window every day
(20:00 to 00:00 UTC), which is not how a bucketed rate limiter is built.

### Live verification

The session rule was confirmed on this account 2026-08-29 by sampling
`/api/usage` once a minute across the predicted boundary. Session usage held
flat at `0.587` for eleven consecutive samples and dropped to `0` in the first
sample after 09:00 UTC:

```
08:59:01 UTC  session=0.587  weekly=0.362
09:00:02 UTC  session=0       weekly=0.362
```

That discriminates the two readings outright: 2026-08-29 is a day where the
epoch grid sits on 04/09/14/19 UTC, so the grid predicted this drop and the
daily-clock gloss predicted nothing until 10:00 UTC. Weekly correctly did not
move — the probe ran on a Saturday.

The weekly rule is NOT yet confirmed by observation; no Monday boundary has
been sampled. It rests on the arithmetic (604800s is exactly 7 days, and the
4-day offset lands the anchor on Monday 00:00 UTC from every probe tested) plus
the dashboard comparison in the source note. Worth one confirming sample on a
Monday; nothing in the design changes if it holds.

### Usage precision — the API sends decimals, the parser discards them

Verified live 2026-08-29: `/api/usage` returns `usage` as a 3-decimal float
(`0.587`, `0.362`), i.e. 0.1 percentage-point resolution. `parseOllamaUsage`
applies `Math.round(used * 100)` and throws that away, so the bar renders
`41.0%` where the truth is `41.3%` — every full-mode ollama reading ends in
`.0`, which is what surfaced the defect.

The `Math.round` serves no purpose. The clamp beside it is the load-bearing
part (an API drift past 1.0 must not render a negative gauge); rounding is
`formatUsage`'s job and it already does it — `toFixed(1)` full, `Math.round`
compact. `parseCodexUsage` stores `100 - used` unrounded, so removing the
round makes the two parsers consistent rather than introducing a new style.

### `activity.period` is not a quota window

`activity.period` carries `starting_at` / `ending_at`, but its `type` is
`last_4_weeks` and `ending_at` is simply the request timestamp. It describes
the billing period, not either usage window, and is ignored as before.

## Architecture

### 1. Boundary helpers (exported, pure, unit-tested)

```ts
const SESSION_WINDOW_MS = 18_000_000;    // 5h
const WEEKLY_WINDOW_MS = 604_800_000;    // 7d
const WEEKLY_ANCHOR_MS = 345_600_000;    // epoch was a Thursday; +4d = Monday

export function nextSessionResetMs(nowMs: number): number;
export function nextWeeklyResetMs(nowMs: number): number;
```

Total functions over any `nowMs` at or after the 1970-01-05 anchor, which every
real clock satisfies; no I/O, no state. A `nowMs` sitting exactly on a boundary
yields a full window ahead, not zero — the window just reset.

### 2. `parseOllamaUsage` gains a clock parameter

```ts
export function parseOllamaUsage(json: string, nowMs: number): Quota | null;
```

`now` is a parameter, never `Date.now()` inside, so the parser stays pure and
testable under a frozen clock. Session maps to `nextSessionResetMs(nowMs)`,
weekly to `nextWeeklyResetMs(nowMs)`. The `Math.round` is dropped; the clamp
stays:

```ts
remainingPct: 100 - Math.min(Math.max(used * 100, 0), 100)
```

Every existing fault case is unchanged: both windows required, non-finite or
string fraction, missing `limits`, malformed JSON — all still `null`.

### 3. `readOllamaFetch` threads the clock

`classifyProviderFetch` takes a `(json) => Quota | null`, so the clock is
closed over rather than added to that shared signature:

```ts
export function readOllamaFetch(status, body, nowMs): QuotaFetch {
    return classifyProviderFetch(status, body, (j) => parseOllamaUsage(j, nowMs), {
        full: "ollama auth failed",
        compact: "ollama auth",
    });
}
```

`fetchOllama` passes `Date.now()`. That default-export wiring is the single
impure edge and stays live-verified rather than unit-tested, as before.

### 4. `QuotaWindow.label` is removed

Ollama was its only consumer. The field, the label branch in `buildGroups`,
and its tests are deleted; a window renders gauge then countdown, exactly as
codex has all along. Removing it restores `buildGroups` to one rendering path
for every provider.

## Error handling

Unchanged from the 2026-08-28 table. The boundary helpers introduce no new
failure mode: they are total over any finite `nowMs` and cannot throw. Only
the `ok` row's rendering differs — labeled percentages become percentages with
countdowns.

## Staleness across a boundary

`buildGroups` already downgrades a reading to stale when
`w.endMs !== null && s.now > w.endMs`. Ollama windows never tripped this while
`endMs` was null; now they will. Between a boundary crossing and the next poll
(at most `POLL_MS`, 120s) the bar renders a leading `~` and a `0m` countdown.

This is correct, not a defect: the percentages really are from the window that
just expired, and `~` is the established "these numbers are old" marker. It
self-heals on the next poll. It is pinned by a test so a later reader does not
"fix" it into silence.

## Testing (TDD, red first)

Extends `tests/statusline.test.mjs`:

- `nextSessionResetMs`: a known epoch to a known reset; one probe per day
  across a full week asserting the 4-hour daily drift (the regression guard
  against the daily-UTC misreading); a `now` exactly on a boundary yields
  `now + 18_000_000`; the gap is always in `(0, 18_000_000]`.
- `nextWeeklyResetMs`: probes from several weekdays all land on Monday 00:00
  UTC; a `now` exactly on a Monday boundary yields a full 7 days; the gap is
  always in `(0, 604_800_000]`.
- `parseOllamaUsage` under a frozen clock: the live payload yields both
  computed `endMs` values; `usage: 0.587` yields `remainingPct` 41.3 (the
  precision regression guard, and it must NOT be 41); `usage: 0` yields 100;
  `usage: 1` yields 0; `usage: 1.5` clamps to 0; no `label` on either window;
  all existing null-fault cases carry over.
- `readOllamaFetch`: the classifier sweep carries over with the clock argument.
- `buildGroups`: two ollama windows render `41.3% 10m | 63.8% 1d15h10m` full
  and `41% 10m|64% 1d15h10m` compact; a `now` past `endMs` renders the leading
  `~`; the codex unlabeled cases stay byte-identical.

`tests/statusline-extension.test.mjs`: the existing ollama dispatch case is
updated to assert a countdown instead of labels.

Manual check after implementation: on an `ollama-cloud` model the right group shows both
countdowns; the session countdown reaches `0m` and the numbers refresh within
120s of a real boundary; narrowing the terminal degrades full to compact.

## Accepted trade-off

Without labels, the two gauges read ambiguously whenever the weekly countdown
falls below the session countdown — late Sunday UTC, Monday morning at GMT+7.
`88.0% 4h20m | 12.0% 10m` does not say which window is which. Accepted by user
decision 2026-08-29 in exchange for the narrower bar; recorded here so it is
not rediscovered later as a bug.

## Non-goals (YAGNI)

- No persisted state and no observed-reset anchoring — the boundaries are a
  pure function of the clock.
- No cookie-scraping of ollama.com/settings.
- No speculative parsing of a future `resets_at` field — the name and shape
  are unknown until ollama/ollama#15132 ships. When it does, the parser
  prefers the server value and the helpers become the fallback.
- No change to `compactDuration`; day-scale durations keep their trailing
  minutes, as codex already renders them.
- No change to `POLL_MS`, which stays at 120s.
