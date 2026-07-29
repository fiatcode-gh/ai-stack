# Codex model ladder — provider-correct subagent dispatch on OpenAI Codex

**Date:** 2026-07-29  
**Status:** Approved, pending implementation  
**Location:** `pi/extensions/model-ladder.ts`, `tests/model-ladder.test.mjs`, `pi/README.md`  
**Branch:** `feat/codex-model-ladder`

## Goal

Add a hand-curated `openai-codex` catalog to the pi model-ladder extension. On
an OpenAI Codex session, superpowers can select a concrete bulk implementer,
mid-tier reviewer, or top-tier reviewer/planner without crossing providers.
MiniMax and Z.ai renders remain byte-identical. `pi/agents/Explore.md` is
already provider-correct and is not changed.

## Researched model selection

The seven model IDs in pi's store are not a capability ordering and must not be
used as one. The supported Codex ladder uses the current three-model GPT-5.6
family, strongest first:

| rung | model | published positioning | dispatch role |
| --- | --- | --- | --- |
| 1 | `openai-codex/gpt-5.6-sol` | Flagship; strongest capability for complex coding, computer use, research, and cybersecurity. | Planning, design synthesis, high-risk review, judgment-heavy or stuck work. |
| 2 | `openai-codex/gpt-5.6-terra` | Balanced everyday model; competitive with GPT-5.5 at lower cost. | The explicit mid-tier floor for ordinary review and prose-driven implementation. |
| 3 | `openai-codex/gpt-5.6-luna` | Fastest and lowest-cost model in the GPT-5.6 family; intended for clear, repeatable work. | Bulk implementation, Explore, and mechanical work. |

Sources, retrieved 2026-07-29:

- [OpenAI Codex models](https://developers.openai.com/codex/models) — the
  recommended model descriptions, model-selection guidance, and previous-
  generation entries.
- [GPT-5.6 announcement](https://openai.com/index/gpt-5-6/) — Sol/Terra/Luna
  as durable capability tiers and their flagship/balanced/fastest positioning.
- [GPT-5.6 in ChatGPT](https://help.openai.com/en/articles/20001354-gpt-56-in-chatgpt)
  — Plus availability for Sol, Terra, and Luna in Codex.

### Deliberate exclusions

- `gpt-5.3-codex-spark` is a text-only ChatGPT Pro research preview. It has
  its own rate limit and does not consume the standard quota during the
  preview, so it cannot be the Plus plan's shared bulk tier.
- `gpt-5.4`, `gpt-5.4-mini`, and `gpt-5.5` are prior-generation options. The
  current Codex guide positions the GPT-5.6 family as the recommended lineup;
  adding legacy rungs would make the catalog longer without improving the
  three-tier dispatch decision. `gpt-5.4-mini` is described as responsive for
  subagents, but OpenAI's current guidance explicitly positions Luna as the
  fastest, lowest-cost 5.6 option for clear repeatable work.

## Quota policy

The live Plus response captured for the statusline exposes one aggregate weekly
`primary_window` (604,800 seconds; `secondary_window: null`). It does **not**
report model-specific weighting. Neither that aggregate window nor
`models-store.json` prices establish how much of the weekly allowance any model
uses.

Therefore the ladder's `cheapest` field means OpenAI's published
speed/affordability position for Luna, not a claim that Luna consumes a known
smaller percentage of the weekly Plus allowance. The source of truth for the
one-window shape is the identity-redacted fixture and parser introduced by the
Codex statusline work: `tests/fixtures/codex/usage-plus-midwindow.json` and
`parseCodexUsage`.

The module comment and README must preserve this distinction. Do not reorder
Codex, MiniMax, or Z.ai from `models-store.json` cost fields.

## Architecture

### Catalog table

Evolve the structural type by one optional field:

```ts
export interface Catalog {
	rungs: string;
	cheapest: string;
	mid?: string;
}
```

`minimax` and `zai` omit `mid`; their existing rungs and rendered doctrine are
unchanged. `openai-codex` supplies `mid: "openai-codex/gpt-5.6-terra"` and the
three `rungs` above.

The model refs stay in the catalog rather than being inferred from numbered
prose. This keeps `cheapest` and `mid` testable and makes a future rename fail
locally rather than silently leaving the doctrine stale.

### Doctrine rendering

Keep the common opening: dispatch at the cheapest tier that fits and pass
`model:` explicitly. Keep the current two-rung doctrine branch exactly for
MiniMax and Z.ai.

When `mid` is present, render a Codex-only three-rung branch:

- a superpowers mid-tier floor maps to the listed Terra ref;
- Luna is below that floor and remains the mechanical-work default;
- a floor is not a ceiling: escalate to Sol when risk or judgment warrants it,
  not for every review.

This is structural routing, not a new unsourced capability class. The only
vendor-positioning phrases in the Codex rungs are those listed in the researched
model table.

`buildLadder(ctx.model?.provider)` and the `before_agent_start` handler stay
otherwise unchanged. Providers absent from `CATALOGS` still inject nothing.

### Explore scope

`pi/agents/Explore.md` intentionally omits `model:`. pi-subagents then honors
the caller's `model:` parameter, and the common doctrine already injects the
catalog's `cheapest` ref into its Explore instruction. With the Codex catalog,
that becomes Luna automatically. The existing parsed-frontmatter test protects
this behavior, so no Explore edit is needed.

## Testing

Extend the dependency-free Node type-stripping harness in
`tests/model-ladder.test.mjs`; do not add dependencies.

TDD order:

1. Add Codex assertions first and run `node tests/model-ladder.test.mjs` to
   prove them red before the catalog implementation exists.
2. Add the smallest catalog/type/doctrine implementation to make them green.
3. Add README documentation only after behavior is covered.

Required assertions:

- the Codex render contains Sol, Terra, and Luna in that order; `cheapest` is
  Luna and `mid` is Terra;
- the Codex doctrine explicitly maps the mid-tier floor to Terra, names Luna
  for Explore, and preserves the risk-qualified escalation rule;
- the Codex render contains none of the MiniMax, Z.ai, Spark, GPT-5.4,
  GPT-5.4-mini, or GPT-5.5 refs;
- a fake `before_agent_start` handler appends the Codex catalog for
  `ctx.model.provider === "openai-codex"` and preserves the base prompt;
- exact rungs and the two-rung doctrine for MiniMax and Z.ai are unchanged;
- every catalog's `cheapest` appears in its rungs; every catalog with `mid`
  has that ref in its rungs; and the deliberate provider-key assertion changes
  only to include `openai-codex`.

Run `sh tests/run.sh` in the feature worktree after each implementation commit
and as the final gate. Repeat it in a newly created clean verification worktree
from the feature branch before declaring completion.

## Documentation

Update `pi/README.md` wherever it names the model-ladder providers:

- add OpenAI Codex and its three-rung Sol → Terra → Luna lineup;
- explain the Codex Plus single aggregate weekly window and the absence of
  published per-model plan weighting;
- retain the existing provider-aware/no-cross-provider and two-rung structural
  explanation for MiniMax/Z.ai;
- update the introduction if it still identifies only Z.ai and MiniMax as pi's
  fallback providers.

## Live verification

Pi does not provide a built-in slash command that prints the final prompt. Its
documented inspection API is `ctx.getSystemPrompt()`, which returns the
effective prompt including per-turn extension modifications; the bundled
`examples/extensions/system-prompt-header.ts` demonstrates that seam.

After implementation, use a **temporary untracked** extension passed after the
configured extensions with `pi -e <temporary-extension>`. On `agent_start`, it
uses `ctx.getSystemPrompt()` to assert or display the effective prompt. Then:

1. start pi and `/model` to an `openai-codex` GPT-5.6 model;
2. submit one harmless turn so `before_agent_start` runs;
3. confirm the inspected prompt contains Sol, Terra, and Luna, and no GLM or
   MiniMax refs;
4. `/model` to `zai` and confirm the next turn carries the unchanged GLM
   render; switch back to Codex and confirm the Codex render returns;
5. remove the temporary extension. It is a verification aid, not a committed
   runtime feature.

## Non-goals

- changing `pi/agents/Explore.md` or its upstream-drift guard;
- adding every stored Codex model as a rung;
- claiming a Plus quota multiplier for any Codex model;
- deriving capability order from registry prices;
- modifying statusline quota code or its fixtures.
