# pi tool-argument carriage-return normalizer — design

**Date:** 2026-08-29
**Status:** approved (user-requested after two field incidents the same day).

## Problem

`glm-5.3-flash` (ollama-cloud) intermittently emits carriage-return bytes
inside tool-call string arguments. pi passes tool arguments through
unnormalized. Two observed failures on 2026-08-29 in the residuum epic:

- `\r` interleaved into prose written through edit/bash arguments corrupted
  ledger files (`\n\r\r\n` sequences rendered as stray blank lines; a later
  session spent a work unit repairing them).
- An `ask_user_question` call whose options carried command-flag strings was
  saturated with `\r` (`"m\r3\r-quests"`, `"claude\r \r-\r-bg\r"`); the widget
  rendered but could not be answered ("(no input)").

## Fix

A pi extension that strips every carriage return from every string in every
tool call's arguments before the tool executes.

- **Hook:** pi's `tool_call` extension event. Verified against the installed
  package's `docs/extensions.md`: the event fires before execution,
  `event.input` is mutable, and "mutations to `event.input` affect the actual
  tool execution".
- **Policy:** remove ALL `\r` bytes from string values — CRLF becomes LF, a
  lone CR is deleted. Rationale: a CRLF-preserving rule was considered and
  rejected — the observed glitch includes `\r\r\n`, which such a rule turns
  into `\n\r\n` (exactly the blank-line damage seen in the field). Trade-off,
  accepted and documented in the file header: a deliberately CRLF-encoded
  file written through the `write` tool loses its CRs. This environment is
  POSIX-only; a `printf '\r'` escape in a bash command is two characters
  (backslash, r) and is unaffected.
- **Walk:** recursive over objects and arrays, strings only, mutating in
  place. Tool arguments are JSON-decoded values, so cycles cannot occur.
- **Shape (house pattern):** one file, `pi/extensions/normalize-tool-args.ts`
  — a pure exported function plus a default export that registers the
  handler; the pure function is what tests drive. The pure function returns
  the number of strings it changed, so the handler and tests can observe
  whether it fired. No UI, no logging.
- **Registration:** add the path to `pi/settings.example.json`'s
  `extensions` array.
- **Tier:** `pi/extensions/` code needs a `harness-bound:` comment of 30+
  characters (enforced by `tests/tier-boundary.test.mjs`).

## Testing

`tests/normalize-tool-args.test.mjs`, dependency-free, house pattern (load
the `.ts` directly). Cases, using the field fixtures verbatim:

- `"m\r3\r-quests"` → `"m3-quests"`; `"a\n\r\r\nb"` → `"a\n\nb"`.
- Nested objects and arrays are walked; non-string leaves (numbers, booleans,
  null) pass through untouched; clean input reports zero changes.
- Idempotence: a second pass reports zero changes.
- The default export registers a `tool_call` handler on a fake `pi` object,
  and driving that handler with a polluted `event.input` mutates it in place.

## Cut

- Per-model or per-provider gating — stripping is unconditional; CR in tool
  arguments has no legitimate use here.
- Any UI surface (footer counters, warnings).
- Normalizing tool *results* or assistant text — arguments only.
