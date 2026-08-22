# Qwen Token Plan catalog — replacing pi's bundled model list with the live entitlement

**Date:** 2026-08-03
**Status:** Implemented (branch `feat/qwen-token-plan-catalog`)
**Location:** `pi/extensions/qwen-token-plan-catalog.ts`, `tests/qwen-token-plan-catalog.test.mjs`; plus machine-config edits outside the repo: `~/.pi/agent/settings.json`, `~/.pi/agent/models.json`

## Goal

Replace pi's bundled fifteen-model Team Edition catalog for the provider
`qwen-token-plan` with the exact eight-model Personal Edition entitlement, so
that `deepseek-v4-flash-0731` — granted by the plan but unknown to pi — becomes
selectable, and the nine bundled ids the key cannot call leave `/model`.

## Why this reverses the 2026-07-30 decision

The model-ladder spec (`2026-07-30-qwen-token-plan-model-ladder-design.md`)
rejected a `pi.registerProvider()` replacement because the entitlement was then
a strict subset of pi's bundled catalog: access needed nothing, and a
replacement would have created "upstream drift for no access benefit". The nine
unentitled bundled extras in `/model` were "documented rather than fixed".

The factual premise flipped by 2026-08-03. `GET /compatible-mode/v1/models` on
the live key returns eleven models, two of them absent from pi's bundled
catalog (`qwen3.8-max`, `deepseek-v4-flash-0731`). The entitlement is no
longer a subset: the bundled catalog is wrong in both directions — it hides two
models the plan grants and exposes nine models the plan does not grant. Access
to `deepseek-v4-flash-0731` now *requires* the replacement.

## Verified entitlement

Probe (the same pattern the model-ladder work verified on 2026-07-30):

```sh
curl -sS -H "Authorization: Bearer <key>" \
  https://token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/models
```

With the key stored in `~/.pi/agent/auth.json` under `qwen-token-plan`:
HTTP 200 with 11 model ids. The Beijing gateway
(`token-plan.cn-beijing.maas.aliyuncs.com`) rejects the same key with
`InvalidApiKey`, confirming the bundled Singapore provider is the correct
route.

| model | usable by pi |
| --- | --- |
| `qwen3.8-max`, `qwen3.8-max-preview`, `qwen3.7-max`, `qwen3.7-plus`, `qwen3.6-flash`, `glm-5.2`, `deepseek-v4-pro`, `deepseek-v4-flash-0731` | yes — the eight text models |
| `wan2.7-image`, `wan2.7-image-pro` | no — image generation |
| `qwen-audio-3.0-tts-plus` | no — speech synthesis |

The Token Plan is an exact-string allowlist, so the catalog must carry
`deepseek-v4-flash-0731` verbatim; the bare `deepseek-v4-flash` is not
entitled on this plan.

Documentation lag: the international Personal Edition page still lists six text
models, while the China Personal Edition page already lists
`deepseek-v4-flash-0731` with the note "(Responses API not yet supported)". The
live `/models` response is the authority, and this spec dates it.

## Design

### Extension

New file `pi/extensions/qwen-token-plan-catalog.ts`, registered in
`~/.pi/agent/settings.json`'s `extensions` array alongside the existing four
ai-stack extensions.

The default export calls:

```ts
pi.registerProvider("qwen-token-plan", { models: CATALOG });
```

Per pi's custom-provider docs, a `registerProvider` call with `models`
**replaces** all existing models for that provider. The config deliberately
omits `apiKey`, `baseUrl`, `api`, and `streamSimple`, so the bundled
provider's Singapore base URL, `openai-completions` API, and `envApiKeyAuth`
credential resolution (stored `auth.json` key preferred) all stay intact. The
`models.json` merge still composes above: the provider-level
`compat.sendSessionAffinityHeaders` kept there applies to the replacement
models.

The file header records provenance in the model-ladder style: the verification
date, the probe command, the metadata sources, and the curation rules
(exact-string entitlement ids; audio/image excluded because pi cannot use them;
no model listed that the probe did not return).

### Catalog entries

Eight entries. Common fields: `reasoning: true`, `input: ["text"]`, `cost` all
zeroes (subscription — the registry reports zero cost for every entry and
cannot rank them).

| id | metadata source |
| --- | --- |
| `qwen3.8-max-preview`, `qwen3.7-max`, `qwen3.7-plus`, `qwen3.6-flash`, `glm-5.2`, `deepseek-v4-pro` | copied verbatim from pi's bundled catalog entry for that id (pi 0.83.0; snapshot visible in `~/.pi/agent/models-store.json`) |
| `qwen3.8-max` | copy of the `qwen3.8-max-preview` entry with changed `id` and `name` — the GA sibling of the preview, no published delta pi cares about |
| `deepseek-v4-flash-0731` | copy of the bundled `deepseek-v4-flash` entry with changed `id` and `name`; `contextWindow: 1000000` and `maxTokens: 393216` (Alibaba's model page); compat extended with `thinkingFormat: "deepseek"`, `requiresReasoningContentOnAssistantMessages: true`, `supportsLongCacheRetention: true` — migrated from the `models.json` `modelOverrides["deepseek-v4-flash"]` block this change retires |

### Machine-config edits (outside the repo)

1. `~/.pi/agent/models.json`: delete
   `providers.qwen-token-plan.modelOverrides.deepseek-v4-flash` (its target id
   leaves the catalog; pi ignores overrides for unknown ids anyway). Keep the
   provider-level `compat`.
2. `~/.pi/agent/settings.json`: append the extension path.
3. `~/.pi/agent/models-store.json`: untouched — pi maintains it.

### Failure modes and drift policy

- Extension fails to load → pi visibly falls back to the bundled fifteen-model
  catalog; dispatch errors stay self-reporting as before.
- Entitlement drift (Alibaba adds or removes plan models — observed twice in
  four days: `qwen3.8-max` and `deepseek-v4-flash-0731` appeared after the
  2026-07-30 verification) → a model is simply absent from `/model`. The
  remedy lives in the extension header: re-run the probe, update `CATALOG`,
  update the date. The probe is free and read-only.
- Live `/models` discovery was rejected: pi startup would block on a network
  call, unknown ids would receive pi's 128k-context/16k-output default
  metadata (wrong for this plan's 1M-context models), and a gateway call with
  a subscription key would sit on every startup path.

## Testing

1. Red (captured 2026-08-03): `pi --list-models` shows fifteen
   `qwen-token-plan` entries including `deepseek-v4-flash` and without
   `deepseek-v4-flash-0731`.
2. Green: exactly eight entries; `deepseek-v4-flash-0731` present; the nine
   Team-only ids gone.
3. `tests/qwen-token-plan-catalog.test.mjs`, run through `tests/run.sh`:
   asserts eight entries, the exact id strings, required fields, zero costs,
   and the `deepseek-v4-flash-0731` compat flags.
4. Live smoke after registration: one minimal completion on
   `qwen-token-plan/deepseek-v4-flash-0731` (proves entitlement + thinking
   format) and one on `qwen-token-plan/qwen3.6-flash` (regression on copied
   metadata).

## Deliberate non-goals

- No dynamic `/models` discovery and no drift checker (see drift policy).
- No model-ladder rung change: `deepseek-v4-flash-0731` enters `CATALOGS` only
  with a published source for its placement; until then dispatch stays on the
  three Qwen rungs and `-0731` remains manually selectable.
- No `qwen-token-plan-cn` wiring (Beijing rejects the stored key).
- No audio/image model entries.

## Post-review divergence

Implementation matched this spec, with one addition found only by the
whole-branch review: pre-existing doctrine prose elsewhere in the repo
(`pi/README.md`, `pi/extensions/model-ladder.ts` header, `pi/docs/LADDER-CHECK.md`,
`pi/settings.example.json`) still described the pre-catalog world ("no
extension needed", six text models, nine unentitled extras in `/model`) and
was synced to the new reality in the same branch. Prose-only; no rung or
runtime change.
