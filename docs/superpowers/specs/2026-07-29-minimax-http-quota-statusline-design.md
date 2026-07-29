# MiniMax HTTP quota in the pi statusline

**Date:** 2026-07-29
**Status:** Approved design; implementation pending
**Branch:** `feat/minimax-http-quota`
**Location:** `pi/extensions/statusline.ts`, `tests/statusline.test.mjs`,
`tests/fixtures/minimax/`, `pi/README.md`

## Decision

Replace the MiniMax `mmx quota show` child-process poll with the documented
MiniMax Token Plan HTTP endpoint. Keep the existing `QuotaFetch → applyFetch →
QuotaState → buildGroups` seam, the existing `parseMinimaxQuota` normalization,
and the successful MiniMax rendering byte-for-byte unchanged.

The retired CLI classifier (`readMinimaxFetch` with an exec-result argument) and
its `tests/fixtures/mmx/` stderr fixtures will be removed in the same change.
Their purpose and the reason for retirement are recorded here and in the prior
provider-aware statusline design, rather than retained as dead executable code.
The new HTTP classifier may retain the concise `readMinimaxFetch` name, but its
signature will be explicitly HTTP-shaped: `(status: number | null, body: string)
=> QuotaFetch`.

## Research findings

### Documented source

MiniMax's public [Token Plan FAQ](https://platform.minimax.io/docs/token-plan/faq),
under **How to check Token Plan usage?**, documents this request:

```sh
curl --location 'https://www.minimax.io/v1/token_plan/remains' \
  --header 'Authorization: Bearer <API Key>' \
  --header 'Content-Type: application/json'
```

`curl` defaults to `GET`, so the production request is:

- **method/URL:** `GET https://www.minimax.io/v1/token_plan/remains`
- **authentication:** `Authorization: Bearer <key>`; include the documented
  `Content-Type: application/json` header
- **credential source:** pi's `$PI_AUTH_DIR/auth.json`, otherwise
  `~/.pi/agent/auth.json`, entry `minimax.key`

The same documentation calls the Token Plan credential a **Subscription Key**
and distinguishes it from pay-as-you-go Open Platform API keys. The stored pi
entry's generic `type: "api_key"` label is therefore not used to infer credential
semantics: the live request with the actual `minimax.key` is the verification.

The Token Plan overview documents the same quota as rolling five-hour and weekly
windows, a shared pool across supported resources, and the console usage bar as
the primary display. This establishes that the route reports the plan bucket we
want, not a model inference rate-limit bucket.

### Live probe

A direct request using the stored pi credential returned `200 application/json`
on 2026-07-29. No credential or raw payload was logged or persisted during the
probe. The response was 989 bytes (SHA-256
`0f987a70244e0bc68c97e6cc8b3d116d86014fe9526cc70cf3db0636b53ca51d`) and had
this relevant, non-sensitive structure:

```json
{
  "base_resp": "…",
  "model_remains": [
    {
      "model_name": "general",
      "current_interval_remaining_percent": 98,
      "end_time": 1785319200000,
      "current_weekly_remaining_percent": 98,
      "weekly_end_time": 1785715200000
    }
  ]
}
```

There were two rows. Each carried the same known quota-field set, including
`model_name`, both `*_remaining_percent` fields, and `end_time` /
`weekly_end_time`. The values are **remaining percentages**; reset timestamps
are absolute **epoch milliseconds**. The `general` row is exactly the shape
already selected by `parseMinimaxQuota`, so neither a consumed-to-remaining
conversion nor a seconds-to-milliseconds conversion is needed.

This is one mid-window capture only (both values were 98%). Do not treat it as a
complete response contract. The implementation must track a redacted,
representative mid-window response in `tests/fixtures/minimax/`; a genuine
fresh-window capture is desirable but must not be fabricated. The user-run
verification checklist below asks for it when a window rolls over.

### Rejected approaches

1. **Use the documented direct endpoint (selected).** It measures pi's own
   credential, returns the same general Token Plan quota that the gauge needs,
   uses Node's built-in `fetch`, and removes the external `mmx` runtime
   dependency.
2. **Keep `mmx` indefinitely.** It is currently functional but depends on a
   parallel CLI credential/session. Its documented prior error classification is
   valuable history, not a reason to keep an unnecessary child process once a
   verified public API exists.
3. **Reverse-engineer an mmx cookie route.** Rejected. The existing bad-key
   error shows that route is cookie/session-authenticated; it is neither the
   credential pi spends nor an acceptable fallback.

## Design

### Data flow

```text
minimax provider
  → readMinimaxKey(env, readFile)
  → GET token_plan/remains via Node fetch
  → readMinimaxFetch(status, body)
  → applyFetch
  → QuotaState
  → buildGroups
```

The existing provider-generation guard, initial refresh, 60-second poll,
30-second liveness tick, stale `~` rendering, and layout degradation ladder are
unchanged.

### Credential and transport

Add a pure, injectable `readMinimaxKey(env, readFile): string | null` beside
`readZaiKey`. It resolves exactly the same auth-store path and returns only a
non-empty string `minimax.key`; unreadable files, malformed JSON, unset `HOME`,
missing entries, and malformed values return `null` without throwing.

`fetchMinimax` becomes a thin runtime adapter:

1. Read the key from pi's auth store using a runtime `node:fs` import.
2. Return a fatal `QuotaFetch` (`minimax key missing` / `no key`) without making
   a request when no key is available.
3. `GET` the documented URL with `Authorization: Bearer <key>` and
   `Content-Type: application/json`, bounded by the existing 8-second timeout.
4. Pass `response.status` and `await response.text()` to the pure reader.
5. Catch every fetch, timeout, body-read, filesystem, and JSON failure at the
   existing fold boundary or inside the reader so no quota-path fault throws.

The key must never appear in logs, command arguments, environment variables,
fixtures, or documentation examples beyond the `<key>` placeholder. No new
dependency or module-scope runtime import is introduced.

### Parser and classification

`parseMinimaxQuota` remains the source of truth. It already selects
`model_remains[].model_name === "general"`, preserves native remaining
percentages, and consumes epoch-ms resets into the existing one-to-two-window
`Quota` shape. This preserves the pinned rendering:

```text
66.0% 16m | 23.0% 1d3h46m
```

The replacement `readMinimaxFetch(status, body)` follows sibling HTTP readers:

| condition | result |
| --- | --- |
| `200` plus `parseMinimaxQuota(body)` | `ok` |
| `200` plus malformed/unsupported payload | `transient` |
| `401` or `403` | fatal `minimax auth failed` / `minimax auth` |
| network failure, timeout, 5xx, 429, or other non-200 | `transient` |
| credential absent/unreadable | fatal `minimax key missing` / `no key` |

All fault labels remain plain words, not color-only state. Successful MiniMax
labels and gauges have no visual change.

### CLI retirement

Delete:

- `MMX_TIMEOUT_MS` and the `pi.exec("mmx", …)` call;
- the exec-result parser and its JSON-error-envelope helper if unused;
- the `mmx not installed`, `mmx logged out`, and `mmx auth failed` markers and
  their unit tests;
- `tests/fixtures/mmx/quota-logged-out.stderr.txt` and
  `tests/fixtures/mmx/quota-bad-key.stderr.txt`.

The 2026-07-28 provider-aware statusline design remains the canonical historical
record of the stream-separated CLI behavior. This file records why it is safe to
retire: the replacement is a public, API-key-authenticated Token Plan endpoint,
not a cookie-route imitation.

### Test and fixture strategy

TDD starts with failing tests before production changes:

- `readMinimaxKey`: normal auth path; `PI_AUTH_DIR` override; no `HOME`;
  unreadable file; bad JSON; missing entry; non-string and empty key.
- `readMinimaxFetch`: captured HTTP `200` response → `ok` with the `general`
  row's remaining percentages and exact epoch-ms resets; 401 and 403 → fatal;
  200 malformed response, 429, 5xx, and null status → transient.
- Existing `parseMinimaxQuota` and `buildGroups` tests remain, specifically
  keeping the byte-exact two-window render assertion. This is the regression
  proof that native remaining percentages were not inverted.
- Replace CLI fixtures with a redacted real direct-response fixture under
  `tests/fixtures/minimax/token-plan-remains-mid-window.json`. Redaction must
  preserve parser-relevant structure and values, and no fixture belongs under
  `.superpowers/`.
- If a genuine fresh-window response can be captured before merge, add it as a
  second redacted fixture and assert its real field behavior. Do not claim a
  synthetic fixture is a live capture.

`sh tests/run.sh` must pass in this worktree and a fresh worktree.

### README

Change the `pi/README.md` statusline description from `mmx quota` to the
MiniMax Token Plan endpoint, state that it uses pi's `auth.json` MiniMax key,
and retain the existing provider-aware, remaining-percent, stale, and
accessibility descriptions. Remove `mmx` from the listed fault examples.

## User-run live verification checklist

Run these after the implementation is ready; do not print the key in shell
history or output.

1. With a MiniMax model active, compare the statusline's interval and weekly
   remaining percentages and reset times against `mmx quota show --output json
   --non-interactive` at the same moment. The `general` row must agree; the
   display remains `remaining% countdown | remaining% countdown`.
2. Confirm the direct endpoint is the source: temporarily remove `mmx` from
   `PATH`, start pi on a MiniMax model, and verify the normal gauges still load.
3. Capture a second, redacted response in a fresh/reset window if practical;
   compare field names, remaining-vs-consumed convention, and epoch precision
   against the mid-window fixture before adding it.
4. Start pi with an empty or corrupted scratch `PI_AUTH_DIR`; the footer must
   render `minimax key missing` / `no key`, never throw.
5. Switch MiniMax → Z.ai → Codex → MiniMax and verify no previous provider's
   gauge flashes. Verify a narrow terminal retains the existing full → compact
   → two-line degradation behavior.
6. Run `sh tests/run.sh` in this worktree and in a newly created fresh worktree.

## Scope boundaries

This work only replaces the MiniMax quota transport. It does not alter plan
pricing, model ladders, provider switching, `Quota`'s window-list type, Z.ai,
Codex, or any undocumented MiniMax route.
