# Two-provider ladder collapse

**Date:** 2026-07-30
**Trigger:** `minimax` and `zai` dropped from this harness. Two providers
remain: `openai-codex` and `qwen-token-plan`.

## Why now

`CATALOGS` carried four providers because three of them were on trial. Two are
gone, so their entries, their ~53 pinned assertions, and the doctrine branch
that existed only for them are all dead weight. Nothing here is a bug fix —
`buildLadder` renders only the live provider's entry, so the dead catalogs never
reached a prompt. This is scaffolding removal.

One genuine defect rides along: `pi/settings.example.json` pointed
`defaultProvider`/`defaultModel` at the dropped `zai`/`glm-5.2`.

## The structural consequence

Both survivors are **three-rung** (`mid` set to Terra and `qwen3.7-max`). So:

- `doctrine()`'s two-rung else-branch is unreachable → delete.
- `Catalog.mid` is now always present → make it required, not optional.

This is a deliberate narrowing. Re-adding a two-rung provider means restoring
the two-rung branch from git history, **not** inventing a `mid` for it — a `mid`
that names a rung the provider does not have is an unsourced capability claim,
which is the failure the module header exists to prevent.

## Deferred — statusline

`statusline.ts` has quota gauges for exactly `minimax`, `zai`, `openai-codex`;
`qwen-token-plan` has no reachable quota endpoint (deliberate, see
`docs/superpowers/specs/2026-07-30-qwen-token-plan-model-ladder-design.md`). So
two of three integrations are now dead: `fetchMinimax`, `fetchZai`, both key
readers, both `*_NO_KEY` constants, `MINIMAX_QUOTA_URL`, and the three-way
dispatcher branch. The "1–2 windows, soonest-reset first" abstraction also loses
its reason to exist, since Codex alone has one aggregate weekly window.

**Not done in this pass.** The dead code is unreachable at runtime (the
dispatcher early-returns on any unmatched provider), it is the larger diff
(~76 of 103 assertions in `tests/statusline.test.mjs`), and the provider set may
narrow again to one within the month. One deletion pass when the choice is final
beats two.

## Steps

1. **RED** — in `tests/model-ladder.test.mjs`, assert the three new invariants:
   key set is exactly `{openai-codex, qwen-token-plan}`; every catalog defines
   `mid`; no rendered ladder carries the two-rung clause. All three must fail
   against the current four-provider `CATALOGS`.
2. **GREEN** — drop both entries from `CATALOGS`, delete the two-rung branch,
   make `mid` required. The dead `zai`/`mmx` assertions are removed in the same
   step: with those entries gone `buildLadder` returns `null`, so they throw
   rather than fail, and cannot be left standing to watch go red.
3. Prune the obsolete MiniMax/Z.ai sourcing prose from the module header, and
   restate the surviving reason `glm-5.2` stays off the Qwen rungs.
4. Fix `pi/settings.example.json` — provider, model, and thinking level.
5. Update the ladder-related prose in `pi/README.md`. Leave its statusline
   section alone: it accurately describes code this pass does not touch.
6. `sh tests/run.sh` must exit 0.

## Not touched

- `pi/LADDER-CHECK.md` — the preceding trim removed its provider-specific data,
  so it is already correct at two providers.
- `docs/superpowers/{specs,plans}/` — dated records. This file is the new entry.
- `pi/extensions/statusline.ts` and its suite — see Deferred above.
