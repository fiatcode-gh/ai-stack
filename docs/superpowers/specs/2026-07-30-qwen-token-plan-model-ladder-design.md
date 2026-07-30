# Qwen Token Plan model ladder — provider-correct subagent dispatch on Alibaba Cloud

**Date:** 2026-07-30
**Status:** Approved, pending implementation
**Location:** `pi/extensions/model-ladder.ts`, `tests/model-ladder.test.mjs`, `pi/README.md`
**Branch:** `feat/qwen-token-plan-model-ladder`

## Goal

Add a hand-curated `qwen-token-plan` catalog to the pi model-ladder extension so
that a session on the Alibaba Cloud Token Plan can select a concrete bulk
implementer, mid-tier reviewer, or top-tier reviewer/planner without crossing
providers or naming a model the plan does not grant. MiniMax, Z.ai, and Codex
renders stay byte-identical. `pi/agents/Explore.md` is already provider-correct
and is not changed.

## No custom provider is needed

The originating request assumed a `pi.registerProvider()` extension per
[pi.dev/docs/latest/custom-provider](https://pi.dev/docs/latest/custom-provider).
That is unnecessary on pi 0.83.0, which ships the provider natively —
`@earendil-works/pi-ai/dist/providers/qwen-token-plan.js`, registered at
`providers/all.js:93`:

```js
id: "qwen-token-plan",
name: "Qwen Token Plan",
baseUrl: "https://token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1",
auth: { apiKey: envApiKeyAuth("Qwen Token Plan API key", ["QWEN_TOKEN_PLAN_API_KEY"]) },
api: openAICompletionsApi(),
```

The bundled `baseUrl` matches the subscription endpoint exactly. `envApiKeyAuth`
prefers a stored credential and falls back to `QWEN_TOKEN_PLAN_API_KEY`, so
`pi /login qwen-token-plan` persists the key to `auth.json` under the
`qwen-token-plan` entry, exactly like the existing `zai` and `minimax` entries.
Access therefore needs no repo change at all — only the ladder does.

Writing a `registerProvider` extension anyway would replace pi's bundled catalog
with a hand-maintained copy and create upstream drift for no access benefit. It
is explicitly rejected here; see "Deliberate non-goals".

## Verified entitlement

`GET /compatible-mode/v1/models` with the stored key returned HTTP 200 and nine
models. Six are text/chat models usable by a coding harness:

| model | usable by pi |
| --- | --- |
| `qwen3.8-max-preview` | yes |
| `qwen3.7-max` | yes |
| `qwen3.7-plus` | yes |
| `qwen3.6-flash` | yes |
| `glm-5.2` | yes |
| `deepseek-v4-pro` | yes |
| `wan2.7-image`, `wan2.7-image-pro` | no — image generation |
| `qwen-audio-3.0-tts-plus` | no — speech synthesis |

This matches the console's "Available Models" panel for the plan. It is the
authoritative entitlement and supersedes both the console screenshot and pi's
bundled catalog, which lists **fifteen** `qwen-token-plan` models — nine of them
outside this plan: `qwen3.6-plus`, `glm-5.1`, `glm-5`, `deepseek-v4-flash`,
`deepseek-v3.2`, `kimi-k2.7-code`, `kimi-k2.6`, `kimi-k2.5`, `MiniMax-M2.5`.

Pi's `/model` picker will offer all fifteen. The ladder's existing "Dispatch only
models from this list" clause is what keeps subagent dispatch inside the
entitlement; the nine extras remain reachable by manual selection and will fail
at the API. That is documented rather than fixed — see "Deliberate non-goals".

## Researched model selection

Alibaba publishes credit **deduction coefficients** only on the console
subscription page, not in reachable documentation, and every bundled
`qwen-token-plan` entry reports `cost: 0` because the Token Plan is a
subscription — the same situation as the `zai` entries. The registry therefore
cannot rank these models and must not be used to.

The ordering rests on Qwen's own published naming: generation (`3.8` > `3.7` >
`3.6`) and tier (`max` > `plus` > `flash`). Strongest first:

| rung | model | basis | dispatch role |
| --- | --- | --- | --- |
| 1 | `qwen-token-plan/qwen3.8-max-preview` | Newest generation, `max` tier. | Planning, design synthesis, high-risk review, judgment-heavy or stuck work. |
| 2 | `qwen-token-plan/qwen3.7-max` | `max` tier, previous generation. | The explicit mid-tier floor for ordinary review and prose-driven implementation. |
| 3 | `qwen-token-plan/qwen3.6-flash` | `flash` tier — Qwen's fast/cheap class. | Bulk implementation, Explore, and mechanical work. |

Three rungs means the catalog carries a `mid` field and renders the existing
three-rung branch of `doctrine()`, identical in shape to `openai-codex`.

Each rung was verified to accept a live completion against
`POST /compatible-mode/v1/chat/completions` (2026-07-30): `qwen3.7-max` and
`qwen3.6-flash` returned content at `enable_thinking: false`;
`qwen3.8-max-preview` returned content at `enable_thinking: true`.

Sources, retrieved 2026-07-30:

- [Token Plan (Personal Edition)](https://help.aliyun.com/en/model-studio/token-plan-personal-overview)
  — the supported-model table and the 3,000-credit 5-hour / 10,000-credit 7-day
  windows.
- The plan's own console "Available Models" panel — per-model capability
  columns and the `qwen3.8-max-preview` promotional badges.
- `GET /compatible-mode/v1/models` on the live key — the entitlement above.

### Deliberate exclusions

- **`qwen3.7-plus`** — sits between rungs 2 and 3 by tier, but a fourth rung
  does not improve a three-tier dispatch decision, and superpowers' vocabulary
  has exactly three tiers to map. Excluded for the same reason the Codex catalog
  excludes prior-generation entries.
- **`glm-5.2`** — entitled here, and the current `zai` top rung, but listing it
  under `qwen-token-plan` invites confusion between two separate quota pools for
  one model name. The catalog is keyed on `ctx.model.provider`, so there is no
  technical collision; the exclusion is for legibility.
- **`deepseek-v4-pro`** — 1M context and a 384k max output make it attractive,
  but ranking it against the Qwen rungs would need the credit coefficients,
  which are not published. Adding it on recall would be exactly the unsourced
  capability claim the module header forbids.

## Quota policy: no statusline gauge

The plan exposes a 3,000-credit 5-hour window and a 10,000-credit 7-day window —
structurally the same shape the statusline already renders for the GLM Coding
Plan. It is nonetheless **not** implemented, because no API-key-authenticated
endpoint serves it.

Probed on 2026-07-30 against `token-plan.ap-southeast-1.maas.aliyuncs.com` with
the stored key: `/compatible-mode/v1/models` returned 200, and **all seventeen
further paths** returned 404 — including `/compatible-mode/v1/usage`,
`/compatible-mode/v1/credits`, `/compatible-mode/v1/quota`,
`/compatible-mode/v1/subscription`, the OpenAI-style
`/compatible-mode/v1/dashboard/billing/{usage,subscription}`, bare `/usage` and
`/quota`, and CodexBar's console shape `/tokenplan/personal/api/v2/usage`.

The three credential paths that do reach quota data all fail the constraint that
a gauge read the credential `pi /login` already stored:

| path | host | auth | returns |
| --- | --- | --- | --- |
| Console gateway | `bailian-singapore-cs.alibabacloud.com` | `Authorization: Bearer <cliAccessToken>` | free-tier quota, usage stats — not the plan windows |
| ModelStudio OpenAPI | `modelstudio.ap-southeast-1.aliyuncs.com` | ACS signature v3 (AccessKey ID/Secret) | Token Plan seat admin; mints the console token |
| CodexBar's route | `bailian-singapore-cs.alibabacloud.com/tokenplan/personal/api/v2/usage` | browser cookies | the 5-hour / 7-day windows |

A headless path does exist — `POST /modelstudio/cli/generateAccessToken`
(`GenerateCLIAccessToken`, version `2026-02-10`) mints a console Bearer token
non-interactively — but it requires an account-level AccessKey ID/Secret plus a
hand-rolled ACS v3 canonical-request signer inside `statusline.ts`, and the
console API name that returns the plan windows is still unknown. That is a
disproportionate credential and code surface for a status gauge.

Therefore, on a `qwen-token-plan` model the statusline renders its normal
segments (git, model, thinking, context) and **no usage segments at all** — the
same "say nothing rather than something wrong" rule already applied to every
uncurated provider. `statusline.ts` needs no change to achieve this; its
provider dispatch already yields no segments for an unknown provider. This
decision is recorded so a future session does not re-derive it.

## The `off` thinking-level trap

`qwen3.8-max-preview` cannot run with thinking disabled. The API is explicit:

```
400 invalid_parameter_error: The value of the enable_thinking parameter is
restricted to True.
```

Pi's bundled `thinkingLevelMap` for the model is
`{minimal: null, low: "low", medium: "medium", high: null, xhigh: "xhigh", max: null}`.
Because `getSupportedThinkingLevels` (`models.js:392`) filters only levels
mapped to `null`, and `off` is absent from the map rather than nulled, the
supported set computes to `["off", "low", "medium", "xhigh"]` — it **advertises
`off`**. At level `off`, `openai-completions.js:572` sends
`params.enable_thinking = !!options?.reasoningEffort` → `false`, and the request
fails with the 400 above.

Two consequences worth recording:

- Selecting `off` on `qwen3.8-max-preview` is a hard failure, not a degradation.
- `defaultThinkingLevel: "high"` is safe but not literal: `high` maps to `null`,
  so `clampThinkingLevel` walks *up* and resolves it to `xhigh`.

This is an upstream catalog bug — the map should carry `off: null`. It is
documented in `pi/README.md` rather than patched; patching means a
`registerProvider` override, rejected below.

## Architecture

One new entry in the existing `CATALOGS` record in
`pi/extensions/model-ladder.ts`. No new file, no new module, no signature
change: `buildLadder(provider)` already returns the three-rung render whenever a
catalog carries `mid`.

```ts
"qwen-token-plan": {
  rungs: [
    "1. `qwen-token-plan/qwen3.8-max-preview` — strongest: newest generation and the `max` tier. Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work. Thinking cannot be disabled on this model.",
    "2. `qwen-token-plan/qwen3.7-max` — the `max` tier of the previous generation. Use for ordinary review and prose-driven implementation.",
    "3. `qwen-token-plan/qwen3.6-flash` — the `flash` tier: cheap and fast. Use for bulk implementation and mechanical work.",
  ].join("\n"),
  cheapest: "qwen-token-plan/qwen3.6-flash",
  mid: "qwen-token-plan/qwen3.7-max",
},
```

### Promotional pricing stays out of the injected text

`qwen3.8-max-preview` currently carries console badges "Limited-time 10x Boost"
and "Limited-time Night 20% Off", which plausibly make the strongest rung also
the cheapest in credit terms — inverting the catalog heading's "most capable /
most expensive → cheapest" premise.

The badges are deliberately **not** rendered into the rung text. They are
explicitly limited-time, and a stale credit-cost claim injected into every
system prompt is worse than no claim. They belong in the module comment and
`pi/README.md`, where a human reads them and can act.

The consequence is accepted: while the boost lasts, an agent following the
doctrine's "cheapest tier that fits" will send bulk work to `qwen3.6-flash`
rather than exploiting the discounted top rung. That is a missed saving, never a
wrong dispatch, and it needs no correction when the promotion ends.

### Module comment additions

The header comment gains, in the existing voice: that the Qwen ordering is
naming-based because coefficients are unpublished and every entry reports
`cost: 0`; that `qwen3.8-max-preview` is a `Preview` model under a limited-time
boost whose pricing is not encoded in the rungs; that `glm-5.2` and
`deepseek-v4-pro` are entitled but deliberately unlisted; and that the plan
grants six text models while pi's bundled catalog lists fifteen.

## Testing

Added to `tests/model-ladder.test.mjs`, following the established shape:

- Presence of all three rung refs, ordering (`3.8-max-preview` before
  `3.7-max` before `3.6-flash`).
- `cheapest` is `qwen3.6-flash`; `mid` is `qwen3.7-max`.
- Doctrine maps the mid-tier floor to `qwen3.7-max` and qualifies escalation by
  real risk.
- Cross-provider negative guards: the render names no `zai/`, `minimax/`, or
  `openai-codex/` model; and the `zai`, `minimax`, and `openai-codex` renders
  name no `qwen-token-plan/` model.
- Byte-identical rung pinning, matching the existing `minimax` and `zai` pins.
- **Entitlement guard** — the render must not name any of the nine models pi
  bundles but this plan does not grant. This is the assertion that would catch a
  future well-meaning edit adding `kimi-k2.7-code` or `glm-5.1` from pi's
  catalog.
- Sourced-claims guards, mirroring the `minimax` rule: the render asserts no
  Sonnet-class comparison and no `mid-tier model` capability class, and the top
  rung says `high-risk review` rather than bare review.
- The `CATALOGS` exact-keys assertion updates to
  `minimax,openai-codex,qwen-token-plan,zai`.
- Composed-path coverage via the existing `runHandler` fake: a
  `qwen-token-plan` provider appends the Qwen catalog and no GLM catalog.

Run with `node tests/model-ladder.test.mjs` and the full suite via
`tests/run.sh`.

## README changes

`pi/README.md` gains, in the `model-ladder.ts` bullet, the `qwen-token-plan`
rungs alongside the existing provider descriptions, plus a short note recording:

- the provider is built into pi 0.83.0 and needs only `pi /login
  qwen-token-plan` — no extension;
- the plan grants six text models while pi lists fifteen, so manual `/model`
  selection can pick an unentitled model that fails at the API;
- `off` thinking on `qwen3.8-max-preview` is a hard 400, and `high` resolves to
  `xhigh`;
- no usage gauge exists on this provider, and why.

## Deliberate non-goals

- **A `registerProvider` override.** It could prune the catalog to the six
  entitled models and patch `off: null` into the thinking map, fixing both
  footguns structurally. Rejected: `models:` replaces the provider's entire
  model list, so the extension would restate all six full `ProviderModelConfig`
  entries — context windows, token caps, compat flags — duplicating upstream
  data that pi already ships correctly. That buys a drift test and a maintenance
  obligation to prevent two failure modes that a README line prevents well
  enough. Revisit only if an unentitled model is selected by accident in
  practice.
- **A statusline usage gauge.** No API-key endpoint exists; see "Quota policy".
- **Changing `defaultProvider` / `defaultModel`** in `pi/settings.example.json`.
  Z.ai remains the default; this provider is selected per session with `/model`.
- **Touching `pi/agents/Explore.md`.** It carries no `model:` by design, which is
  precisely what lets the ladder's `cheapest` ref work here.
