# Ollama Cloud model ladder — a two-model ladder with a thinking-effort axis

**Date:** 2026-09-01
**Status:** Draft, pending approval
**Location:** `pi/extensions/model-ladder.ts`, `tests/model-ladder.test.mjs`,
`pi/settings.example.json`, `pi/README.md`
**Branch:** `feat/ollama-cloud-model-ladder`

## Goal

Add a hand-curated `ollama-cloud` catalog to the pi model-ladder extension so a
session on Ollama Cloud can dispatch implementers, reviewers, and `Explore`
searches onto concrete targets instead of improvising a ladder.

The provider exposes only two models worth ranking, so this catalog also
introduces a second dispatch axis: **reasoning effort**. When the session sits
on the cheapest rung there is no model below it, and the single-model directive
substitutes an effort ladder on the same model. `openai-codex` renders stay
byte-identical.

## Verified entitlement

`GET https://ollama.com/v1/models` with the stored key returned HTTP 200 and
**nineteen** models (2026-09-01). This matches pi's `models-store.json`,
refreshed the same day, so the live catalog and the persisted one agree.

The package's baked-in `models.generated.ts` fallback is **stale**: generated
2026-08-08, it lists eighteen models and knows nothing of `glm-5.3`,
`glm-5.3-flash`, or `deepseek-v4-pro:0813`. It is a first-launch fallback only —
`refreshOllamaCatalog` overlays the live list on startup and on `/model` — so
this does not affect dispatch. It is recorded here so a future session does not
curate from the stale file.

All nineteen carry the `tools` capability. Full inventory, from
`POST /api/show` (parameter counts and context windows are vendor-served):

| model | params | context | vision |
| --- | --- | --- | --- |
| `kimi-k3` | 2.81 T | 1 M | yes |
| `deepseek-v4-pro:0813` | 1.65 T | 1 M | no |
| `kimi-k2.6`, `kimi-k2.7-code` | 1.04 T | 262 k | yes |
| `glm-5.1`, `glm-5.2` | 756 B | 203 k / 1 M | no |
| `glm-5.3` | 753 B | 1 M | no |
| `mistral-large-3:675b` | 675 B | 262 k | yes (no thinking) |
| `nemotron-3-ultra` | 550 B | 262 k | no |
| `qwen3.5:397b` | 397 B | 262 k | yes |
| `glm-5.3-flash` | 321 B | 1 M | yes |
| `deepseek-v4-flash:0731` | 304 B | 1 M | no |
| `minimax-m2.7`, `minimax-m3` | 229 B / — | 197 k / 524 k | m3 only |
| `nemotron-3-super` | 120 B (12 B active) | 262 k | no |
| `gpt-oss:120b` | 117 B | 131 k | no |
| `gemma4:31b`, `nemotron-3-nano:30b` | 32 B | 262 k | gemma only |
| `gpt-oss:20b` | 21 B | 131 k | no |

## The registry price table cannot rank these rungs

`GET /api/usage` reports the plan as two windows — `session` and `weekly` — each
a **0-1 fraction of a cap counted in request counts**, with per-model request
counts but no per-model weighting. Four-week `activity.cost` was `0.00000`
across 3,175 requests, 82 of them on `glm-5.2`, which the price table lists at
1.4 / 4.4 per million tokens.

So the per-token numbers in `pricing.generated.ts` are list pricing this
subscription does not pay. This is the same trap the module header already
records for Codex, and the same rule applies: **do not sort by registry cost.**

Two consequences that shape the whole design:

1. A cheaper rung saves no measurable quota. One request is one request. The
   ladder's value here is **role fit and latency**, not spend, and the rung
   prose must not imply a saving.
2. Because no weighting is observable, this spec claims only that none is
   *visible*. It does not claim none exists.

## Ordering: within the GLM family only

Strongest first:

| rung | model | basis |
| --- | --- | --- |
| 1 | `ollama-cloud/glm-5.3` | 753 B parameters, 1 M context. |
| 2 | `ollama-cloud/glm-5.3-flash` | Z.ai's `flash` tier of the same generation; 321 B parameters, 1 M context. |

The ordering rests on Z.ai's own tier naming (`flash` is the fast/light class of
a generation) plus parameter counts served by Ollama's `/api/show` — the same
sourcing standard the `qwen-token-plan` spec set on 2026-07-30.

### Deliberate exclusions

- **`kimi-k3`, `deepseek-v4-pro:0813`, `nemotron-3-ultra`, `qwen3.5:397b`** —
  entitled and larger, but ranking them against the GLM rungs needs benchmark
  claims no vendor page provides. Adding them from recall is exactly the
  unsourced capability claim the module header forbids.
- **A third, cheaper rung.** Tested and rejected — see below.
- **`glm-5.2`** — 82 requests this week, but the previous generation of the same
  family. A third GLM rung would add a name without adding a decision.

### `nemotron-3-super` was tested and rejected

NVIDIA's published description (Ollama model page, retrieved 2026-09-01) reads:
"a 120B open MoE model activating just 12B parameters ... for complex
multi-agent applications." It was the strongest candidate for a cheap rung: far
lighter than `glm-5.3-flash`, but with a 262 k context window, double
`gpt-oss:20b`'s 131 k.

A five-task harness — mechanical rewrite, edge-case correctness, grep-pattern
construction scored by running the emitted regex against this repo, extraction
with an exact-match answer, and strict JSON formatting — was run three times per
task per model:

| model | score | median output tokens (range) |
| --- | --- | --- |
| `glm-5.3` | 15/15 | 96–794 |
| `glm-5.3-flash` | 14/15 | 80–1729 |
| `nemotron-3-super` | 14/15 | 68–404 |

`nemotron-3-super` tied `glm-5.3-flash` exactly. It is not meaningfully weaker,
and on this provider it is not cheaper either. A rung that is neither cheaper
nor weaker adds a name to choose between, not a tier. Excluded.

This measurement lives here and in the module header, **not** in the injected
rung prose: it is a local observation, not a vendor claim.

## The second axis: reasoning effort

With two models there are two rungs, and `flow-executing-plans:65` asks for
three tiers — "cheapest capable = implementation, stronger = review, strongest =
top-risk work." On a session already sitting on the cheapest rung there is no
model axis left at all.

Reasoning effort supplies it. Both GLM models carry the identical
`thinkingLevelMap` `{off: "none", minimal: null, low: "low", medium: "medium",
high: "high", xhigh: "max"}` and `supportsReasoningEffort: true`.

A sweep of the same five-task harness across `glm-5.3-flash`, three reps per
task per level:

| effort | pass | total output tokens | median latency |
| --- | --- | --- | --- |
| `none` (pi `off`) | 3/15 | 6,268 | 1–14 s |
| **`low`** | **15/15** | **459** | ~3 s on every task |
| `medium` | 15/15 | 10,790 | 5–32 s |
| `high` | 14/15 | 995 | 3–6 s |

Three findings, each acted on below:

- **`low` is the working level for bulk work** — a perfect score on 459 tokens,
  23x leaner than `medium`, and fastest on every task.
- **`off` is not usable.** It does not make the model concise; it makes it
  ramble in the content instead (6,268 tokens) and fail formatting and
  extraction outright.
- **`medium` is skipped.** It costs 11x the tokens of `high` for no better
  score. The usable effort ladder on this model is two levels: `low` and `high`.

`max` is excluded by a standing user rule (2026-09-01): models hallucinate and
drift at max effort. This also makes `pi/settings.example.json`'s
`defaultThinkingLevel: "xhigh"` a rule violation, since `xhigh` maps to wire
`max` here. The live `~/.pi/agent/settings.json` already runs `high` and is
compliant.

### Effort cannot ride inside the model ref

`pi-subagents`' `resolveModel` (`src/model-resolver.ts:40`) does exact match
against available model ids, then fuzzy match. `ollama-cloud/glm-5.3-flash:low`
fails both and returns an error string. The `provider/model:thinking` suffix
noted at `src/agent-file-toggle.ts:208` works on the **agent-file frontmatter**
path, not on the Agent tool's `model:` parameter.

Per-dispatch effort therefore goes through the Agent tool's separate `thinking:`
parameter (`src/index.ts:1615`), whose precedence is
`options.thinkingLevel ?? agentConfig?.thinking` (`src/agent-runner.ts:836`).
When both are undefined the key is never set on the child session, so **a
subagent inherits the parent's level**. That inheritance is why the instruction
must be injected: without it, a bulk dispatch from a `high` session silently
runs at `high`.

## Architecture

### 1. The catalog (data only)

```ts
"ollama-cloud": {
  rungs: [
    {
      ref: "ollama-cloud/glm-5.3",
      text: "`ollama-cloud/glm-5.3` — the full GLM 5.3 (753B parameters, 1M-token context). Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work.",
    },
    {
      ref: "ollama-cloud/glm-5.3-flash",
      text: "`ollama-cloud/glm-5.3-flash` — the `flash` tier of the same generation (321B parameters, 1M-token context, vision). Use for bulk implementation, mechanical work, and `Explore` searches; dispatch it with `thinking: low`.",
    },
  ],
  mid: "ollama-cloud/glm-5.3",
  effortLadder: { bulk: "low", review: "high" },
},
```

`mid` maps to the **ceiling**, which is the module header's sanctioned
adaptation for a two-rung provider ("map the floor to the ceiling, or drop the
clause, not invent a `mid`"). Pointing `mid` at `glm-5.3-flash` instead renders
"that mid-tier floor maps to `glm-5.3-flash`. The cheap rung sits below it, so
it does not satisfy the floor" — a sentence in which the cheap rung sits below
itself, and a floor every rung satisfies. Verified by rendering both.

The cheap rung's `thinking: low` instruction lives in the rung **text**, so the
ladder path needs no code change.

### 2. `effortLadder` — a new optional `Catalog` field

```ts
/**
 * Optional. When the session's live model IS this catalog's cheapest rung there
 * is no model below it, so the single-model directive substitutes an effort
 * ladder on the same model: `bulk` for implementation, mechanical work, and
 * Explore; `review` for review and judgment-heavy work. Omit on a provider
 * where effort is not a usable axis — the directive then renders exactly as it
 * always did.
 */
effortLadder?: { bulk: DispatchEffort; review: DispatchEffort };
```

Optional by design: `openai-codex` does not set it, so its directive is
unchanged and the pinned Codex assertions keep passing.

### 3. `singleModelDirective` gains an optional third argument

Appended only when an effort ladder is supplied:

> No model sits below this one on this provider, so vary **reasoning effort**
> instead of model. Pass `thinking: low` for bulk implementation, mechanical
> edits, and `Explore` searches. Pass `thinking: high` for review and
> judgment-heavy work. Omitting `thinking:` makes the subagent inherit this
> session's level. When a skill maps intent onto tiers — cheapest capable,
> stronger, strongest — read those as effort levels here, not as models.

`buildLadder` has three directive call sites. Only one passes the effort ladder:

| call site | condition | passes `effortLadder`? |
| --- | --- | --- |
| `!catalog` | uncurated provider | no — there is no catalog |
| `idx === -1` | curated provider, non-rung model | no — the model's tier is unknown |
| `visible.length < 2` | curated provider, **cheapest rung** | **yes** |

### 4. A deliberate doctrine change

The module header currently states the directive text is "deliberately
identical" across its three cases. That stops being true for a catalog that
opts in, and the header must say so: the identity claim narrows to "identical
unless the catalog supplies an `effortLadder`, which only case 3 can trigger."
No existing test pins the identity — every directive assertion is
`openai-codex`-specific — so this is a documented change, not a breakage.

## Resulting behavior

| session model | injected | implementer | reviewer |
| --- | --- | --- | --- |
| `glm-5.3` | two-rung ladder | `glm-5.3-flash` + `thinking: low` | `glm-5.3` (inherits) |
| `glm-5.3-flash` | directive + effort ladder | `glm-5.3-flash` + `thinking: low` | `glm-5.3-flash` + `thinking: high` |
| any other ollama model | plain directive | session model | session model |

The second row is the case this spec exists for: a trivial task run on `flash`
dispatches mechanical work at `low` and reviews at `high`, on one model.

## `defaultModel` stays `glm-5.3-flash`

Earlier in design this was going to move to `glm-5.3`, because a two-rung
catalog alone renders no ladder on a flash session. The `effortLadder` removes
that reason: a flash session now receives real dispatch doctrine.

So `pi/settings.example.json` keeps `defaultModel: "glm-5.3-flash"`, matching
both the live config and the stated working pattern of choosing `flash` for
trivial tasks and `glm-5.3` for heavy ones.

One change is still required there: `defaultThinkingLevel` moves `"xhigh"` →
`"high"`, because `xhigh` maps to wire `max` on these models and violates the
standing no-max rule.

## Testing

Added to `tests/model-ladder.test.mjs`, following the established shape:

- Rung refs present and ordered; `cheapestOf` is `glm-5.3-flash`; `mid` is
  `glm-5.3`.
- The `glm-5.3` session renders a two-rung ladder whose cheap rung prose
  contains `thinking: low`.
- The `glm-5.3-flash` session renders the directive **and** both effort levels,
  and still names no rung above it.
- **Codex directive regression pin** — `buildLadder("openai-codex",
  "gpt-5.6-luna")` is byte-identical to its current output, proving the optional
  field changed nothing for a catalog that omits it.
- Uncurated-provider directive unchanged.
- `CATALOGS` exact-keys assertion updates to `ollama-cloud,openai-codex`.
- Cross-provider negative guards both ways.
- Sourced-claims guard: the ollama render carries no benchmark or cross-vendor
  comparison wording, and no `mid-tier model` capability class.
- Composed-path coverage via the existing `runHandler` fake, for both an
  `ollama-cloud` ladder session and an `ollama-cloud` floor session.

### Fixing the substring trap — in scope

`glm-5.3` is a **substring** of `glm-5.3-flash`, and the suite matches rung refs
with bare `String.includes`. That is wrong in both directions:

- **False failure.** `rung ${j} hidden under ceiling ${i}` asserts
  `!render.includes(bare)`. Add a third rung below `glm-5.3-flash` and this
  trips even though the ladder is correct and the top rung genuinely absent —
  verified by rendering it.
- **False pass.** `rung ${j} visible under ceiling ${i}` asserts
  `render.includes(ref)`. A render containing only `glm-5.3-flash` satisfies a
  check for `glm-5.3`, so a genuinely missing rung would pass unnoticed.

Two rungs never exercise the failing direction today, because the only
below-ceiling case takes the directive branch. It is fixed now anyway: the trap
is latent, silent, and would fire on exactly the third-rung change this spec
tells a future session to consider.

**Fix.** Add one test helper matching a ref as a complete token — the ref
followed by anything that cannot continue a model id. Ollama ids use letters,
digits, `.`, `-`, `:` and `_`, so the lookahead excludes that set:

```js
const idChar = /[A-Za-z0-9._:-]/;
const namesRef = (haystack, ref) =>
  new RegExp(`${ref.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9._:-])`)
    .test(haystack);
```

Both the visible and the hidden assertions route through it, as does
`directive contains no rung id`. Checked against the real render:
`ollama-cloud/glm-5.3-flash` no longer satisfies a query for
`ollama-cloud/glm-5.3`, while `` `ollama-cloud/glm-5.3` `` still does.

This touches `tests/model-ladder.test.mjs` only — no production code — so the
Codex assertions keep their current meaning. A test proving the helper rejects
the `glm-5.3` / `glm-5.3-flash` pair guards the fix itself.

## README changes

`pi/README.md` gains, in the `model-ladder.ts` bullet: the two `ollama-cloud`
rungs; that the effort axis carries the tiers on a floor session; that `max` is
never used and `medium` is skipped as pathologically verbose on `glm-5.3-flash`;
and that the provider's quota is a flat request count, so a cheaper rung buys
latency rather than spend.

## As built — divergences from this spec

Recorded after implementation and a follow-up audit, so this document describes
what shipped rather than what was first proposed.

1. **The top rung says `high-risk review`, not bare `review`.** A pre-existing
   generic guard requires it of every catalog: bare "review" on the strong rung
   contradicts the doctrine's own ceiling clause, which forbids escalating past
   the session's model. Caught by the suite on first green run.

2. **Effort levels are a union, not `string`.** `DispatchEffort = "off" | "low"
   | "medium" | "high"` types both fields. The spec's `string` left `max`
   representable — the exact level the standing rule bans — protected only by a
   comment. The union makes it fail to type-check, with a runtime loop over
   every catalog as backstop.

3. **The injected cost framing was removed, which this spec did not ask for.**
   The heading claimed "most capable / most expensive → cheapest" and the
   Explore clause warned of a tier "you did not want to spend on grep work".
   Both are false here — the quota is a flat request count — and the module
   header already recorded that Codex's price ladder is not its quota ladder
   either, so the claim was wrong for both providers, not just this one.
   `cheapest` stays as the module's positional name for the last rung.
   `pi/docs/LADDER-CHECK.md` pastes the heading verbatim, so it moved in the
   same commit and a test now pins the pair against drift.

4. **Extra test coverage beyond the plan.** Confinement of the effort paragraph
   to the cheapest-rung call site is pinned with a catalog that actually
   declares an `effortLadder` (the openai-codex non-rung test proved it
   vacuously), and the no-model-id render is covered for every catalog rather
   than for openai-codex alone.

The audit that produced items 2 to 4 is at
`docs/reports/2026-09-01-audit-model-ladder.md` (git-excluded, local only).

## Deliberate non-goals

- **Ranking the frontier models.** `kimi-k3`, `deepseek-v4-pro:0813`, and
  `nemotron-3-ultra` stay unlisted until a vendor-published basis exists.
  Revisit if one becomes a daily driver.
- **A third rung.** Rejected on measurement, not taste. Revisit only with
  evidence of a real capability gap.
- **Making `doctrine()` rung-count-aware.** The two-rung floor clause is already
  coherent with `mid` mapped to the ceiling. Editing shared `doctrine()` would
  change the Codex render that tests pin byte-for-byte, for no gain.
- **Touching `pi/agents/Explore.md`.** It carries no `model:` by design, which is
  what lets the ladder's cheapest ref and its `thinking: low` apply.
- **A statusline change.** The ollama usage gauge already exists and is
  unaffected.
