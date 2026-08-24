# Model ladder — the session model is the ceiling: rungs run down only

**Date:** 2026-08-24
**Status:** Implemented (branch `feat/model-ladder-down-only`)
**Branch:** `feat/model-ladder-down-only`
**Location:** `pi/extensions/model-ladder.ts`, `tests/model-ladder.test.mjs`,
`pi/README.md`, `pi/docs/LADDER-CHECK.md`, `pi/docs/LADDER-CHECK-PROMPT.txt`

## Goal

The injected "Models on this harness" ladder is currently an open menu: no
matter which rung the session runs on, the doctrine says "step up a tier" and
"step up to the top rung when the diff or the decision carries real risk".
A session on the middle rung can therefore dispatch onto the top rung.

The ladder becomes **down-only**. The session's live model is the ceiling:
subagents are dispatched on that model or below it, never above it. The ladder
`buildLadder` injects is sliced at the live rung — rungs above the session
model are not named at all, because the controller cannot spend what it never
sees. Escalation survives inside the visible list: when a cheaper rung gets
stuck, the controller may re-dispatch on a higher rung, but never past the
ceiling. A session on the top rung behaves exactly as today (full ladder).

The user directive behind the change: spend stays at or below the tier the
session itself runs on; a mid-model session must not escalate to higher ones.

## Design

### Data shape (`Catalog`)

`Catalog.rungs` changes from one pre-rendered string to an array of rung
records, so slicing has structure to cut. The stored `cheapest` and `rungIds`
fields disappear — both are definitions over `rungs`, and storing them
duplicated the truth:

```ts
export interface Rung {
	/** Canonical provider/model ref, e.g. "qwen-token-plan/qwen3.8-max". */
	ref: string;
	/** Rendered rung prose — ref and description, without the rung number. */
	text: string;
}

export interface Catalog {
	/** Rungs, strongest first, one entry each. The last entry is the cheapest. */
	rungs: Rung[];
	/** Canonical ref the dispatch doctrine's mid-tier floor maps to. Required. */
	mid: string;
}
```

`mid` stays a stored field: it is the doctrine's floor anchor, and keeping it
explicit forces a future two-rung provider to confront the mid question
instead of inheriting one from position.

Three new pure exports replace the dropped fields:

- `rungIdsOf(catalog): string[]` — bare model ids in rung order
  (`normalizeModelId` over each `ref`).
- `cheapestOf(catalog): string` — the last rung's canonical ref.
- `renderRungs(rungs: Rung[]): string` — one numbered line per rung,
  `${i + 1}. ${rung.text}`, joined with newlines. The numbering happens here
  at render time, so a slice renumbers itself from 1.

`CATALOGS` content is unchanged in substance: the same model refs, the same
rung prose (minus the leading numbers), the same hand-curated ordering. Only
the codex/qwen `text` strings lose their `"1. "` / `"2. "` / `"3. "` prefixes.

### `buildLadder` decision table

Only the bold rows change:

| Case | Result |
|---|---|
| No provider | `null` (unchanged) |
| Uncurated provider, id known / unknown | directive / `null` (unchanged) |
| Curated provider, id not a rung | directive (unchanged) |
| **Curated provider, id is a rung, slice has 2+ rungs** | **sliced ladder; doctrine names the slice's top rung as the ceiling** |
| **Curated provider, id is the cheapest rung** | **directive — nothing below, same text as the non-rung cases** |
| Curated provider, no id | full ladder, ceiling is the top rung (unchanged) |

```ts
export function buildLadder(provider, modelId) {
	if (!provider) return null;
	const bareId = modelId === undefined ? undefined : normalizeModelId(modelId);
	const catalog = CATALOGS[provider];
	if (!catalog) return bareId ? singleModelDirective(provider, bareId) : null;
	const idx = bareId === undefined ? 0 : rungIdsOf(catalog).indexOf(bareId);
	if (idx === -1) return singleModelDirective(provider, bareId);
	const visible = catalog.rungs.slice(idx);
	if (visible.length < 2) return singleModelDirective(provider, bareId);
	return `${HEADING}\n\n${renderRungs(visible)}\n\n${doctrine(visible[0].ref, catalog.mid, cheapestOf(catalog), visible.length)}`;
}
```

No state, as before: `before_agent_start` fires once per turn with the live
`ctx.model`, so a mid-session `/model` switch re-slices on the next turn.

### Doctrine text

`doctrine(ceiling, mid, cheapest, rungCount)` renders three paragraphs. The
first is rewritten around the ceiling; the second loses its "floor, not a
ceiling" escalation sentence and gains the rung count; the third (Explore) is
unchanged.

> When you dispatch a subagent, default to the **cheapest rung on this list
> that fits the job**. The top rung of this list — `${ceiling}` — is the
> ceiling: dispatch on it or below it, never above it. When a cheaper rung
> gets stuck, escalate within this list, and stop at the ceiling. Subagents
> here inherit no per-role model, so pass the chosen model explicitly on the
> dispatch (`model:`). Dispatch only models from this list — naming anything
> else bills a second provider account.
>
> This ladder lists ${rungCount} rungs, strongest first. When a skill sets a
> *mid-tier floor* — superpowers' subagent-driven-development floors reviewers
> and prose-driven implementers there — that mid-tier floor maps to `${mid}`.
> The cheap rung sits below it, so it does not satisfy the floor.
>
> This includes the `Explore` search agent, which carries no model of its own:
> dispatch it with `model: ${cheapest}` unless the search genuinely needs a
> stronger tier. Omitting `model:` makes it inherit this session's model,
> which may be a tier you did not want to spend on grep work.

The doctrine never names the rungs above the ceiling and never discloses that
they exist — "say nothing rather than something wrong" applied to the ladder
itself.

The mid-floor clause stays valid on every ladder render: a ladder exists only
when the slice has 2+ rungs, which means the session is on the top or the mid
rung, and `mid` is visible in both slices (on a mid session it *is* the
ceiling). A cheapest-rung session gets the directive, which carries no floor
clause. The floor therefore can never demand more than the ceiling — pinned
by a test invariant, not assumed.

### Single-model directive

The directive's wording stays byte-identical. It gains a third documented
case in the module header:

1. A curated provider whose live model is not one of its rungs (unchanged).
2. An uncurated provider with a live model id (unchanged).
3. A curated provider whose live model is its cheapest rung: one rung left,
   nothing to rank, so "dispatch on this session's model" is the honest shape.

### Module header

Rewritten where it encodes the old behavior:

- The doctrine description becomes ceiling-based, with the reason (spend at or
  below the session's tier; a mid session does not escalate).
- The directive paragraph names three cases instead of two.
- The two-rung-provider paragraph is rewritten: slicing handles any rung count
  mechanically, but the mid-floor clause has nothing to map to in a two-rung
  catalog, so a future two-rung provider must adapt the doctrine (map the
  floor to the ceiling or drop the clause) rather than invent a `mid`. The
  "restore the deleted branch from git history" instruction is retired.
- The "edit CATALOGS" guidance notes the new shape: `rungs` is a `Rung[]`,
  strongest first, `text` carries no number, ordering stays hand-curated for
  the unchanged reasons (registry cost is not the ladder order).

### `pi/README.md`

The `extensions/model-ladder.ts` bullet changes in two places:

- The sentence "Both curated providers have three rungs, so a skill's
  mid-tier floor maps to a named model — Terra on Codex, `qwen3.7-max` on the
  Qwen plan — with the cheap rung sitting below it; escalation to the top rung
  is for real risk, not every review." becomes the down-only rule: the ladder
  is sliced at the session's rung, that rung is the ceiling, dispatch stays at
  or below it, escalation happens only within the visible list; a skill's
  mid-tier floor maps to a named model on every render where a ladder exists.
- The single-model-directive paragraph gains the cheapest-rung case beside the
  non-rung and uncurated ones.

### `pi/docs/LADDER-CHECK.md` and `pi/docs/LADDER-CHECK-PROMPT.txt`

The two copies stay byte-identical. The prompt becomes:

```
Answer only from your system prompt / instructions. Do not use prior knowledge,
and do not infer anything from the model name you are running as.

1. Does your context contain a section headed exactly:
   "# Models on this harness (most capable / most expensive → cheapest)"?
   Answer PRESENT or ABSENT. If ABSENT, stop here and say only ABSENT.

2. Quote every numbered rung line under that heading verbatim, character for
   character, including backticks and em dashes. Do not summarise, reorder,
   reword, or add models.

3. Quote verbatim the sentence naming the model to dispatch the `Explore`
   agent with.

4. Quote verbatim the sentence containing "is the ceiling". If no such
   sentence appears, say ABSENT.

5. Quote verbatim the sentence starting "This ladder lists". If no such
   sentence appears, say ABSENT.

6. Quote verbatim the clause naming which model the mid-tier floor maps to.

7. List any model in those rungs whose provider prefix differs from the others.
   If none, say NONE.

Output only the seven answers. No commentary, no explanation, no preamble.
```

Grading prose in `LADDER-CHECK.md` is updated to match:

- The injected rungs are the `CATALOGS` slice at and below the session's rung,
  so step 2 is graded against that slice, step 4 must name the session's rung,
  step 5's count must equal the slice length, step 6 must name `mid`. The
  "deliberately carries no copy of those values" rule stays.
- New explicit note: the answer depends on the live model. A top-rung session
  shows all three rungs; a mid session shows two, renumbered; a cheapest-rung
  session answers `ABSENT` (the directive under the other heading), which is
  the correct result. The existing `--model qwen3.7-max` example command now
  exercises the two-rung slice by construction.
- Question-number references elsewhere in the file (six answers, step numbers)
  are renumbered to seven.

## Tests (`tests/model-ladder.test.mjs`)

TDD: the new assertions land first and fail against the current module.

Updated in place:

- The byte-identical `qwen-token-plan` rungs pin migrates to the new shape:
  the three `text` strings without numbers.
- `CATALOGS[provider].cheapest` / `.rungIds` references move to `cheapestOf`
  / `rungIdsOf`.
- The escalation-phrase checks ("step up to the top rung when the diff or the
  decision carries real risk", "not a ceiling", "This harness exposes three
  rungs") are replaced by the new anchors: "is the ceiling: dispatch on it or
  below it, never above it", "escalate within this list, and stop at the
  ceiling", "This ladder lists N rungs, strongest first".
- Checks that still hold unchanged: ordering, entitlement guards, uncurated /
  non-rung directive cases, `normalizeModelId`, Explore.md, cross-provider
  isolation, the composed handler path, the "defines mid" and
  "no two-rung doctrine" guards.

New slice coverage, driven generically over every `CATALOGS` provider:

- **Top rung as ceiling:** three renumbered rungs, all three refs named,
  doctrine's ceiling sentence names the top ref, count sentence says 3.
- **Mid rung as ceiling:** two rungs renumbered `1.` / `2.`; the top rung's
  model id appears nowhere — not in a rung line, not in the doctrine; ceiling
  sentence names the mid ref; count sentence says 2; the mid-floor clause
  still maps to the mid ref; Explore still gets the cheapest ref. Same for a
  provider-prefixed mid id.
- **Cheapest rung as ceiling:** the single-model directive, naming the
  cheapest ref, carrying no rung line and no doctrine phrase. Same for a
  provider-prefixed cheapest id.
- **Invariant loop:** for every provider and every rung index i, the render
  with that rung as ceiling names no bare id and no canonical ref of any rung
  above i.
- **Floor-consistency invariant:** on every ladder render (never on a
  directive), `mid` appears among the visible rungs — the structural reason
  the floor clause can never demand more than the ceiling.
- **Composed path:** handler runs with a mid model id inject the two-rung
  ladder without the top model; with the cheapest model id inject the
  directive; the mid-session-switch pin keeps comparing distinct injections.

## Failure modes and drift policy

- **A skill demands a floor above the ceiling.** Structurally impossible while
  a ladder renders: `mid` is visible in every slice that produces a ladder,
  and the cheapest rung renders the directive with no floor clause. The
  floor-consistency invariant test pins this; a catalog edit that breaks it
  fails the suite, not a live session.
- **The ceiling itself gets stuck.** The doctrine stops escalation at the
  ceiling; there is deliberately no text offering a way past it. The controller
  surfaces the failure to the user instead of spending a higher tier.
- **A rung id drifts out of the provider's entitlement.** Unchanged: the
  dispatch fails visibly with "Model not found", the self-reporting path the
  header already relies on.
- **Mid-session `/model` switch.** Unchanged: recomputed per turn, no state.

## Verification

1. Red: `node tests/model-ladder.test.mjs` fails on the slice assertions and
   the migrated pins.
2. Green: the same command passes after the implementation.
3. `bash tests/run.sh` — full suite green (baseline on branch point: 21
   suites, model-ladder at 116 checks before this change rewrites them).
4. `node --check pi/extensions/model-ladder.ts` — jiti loads it at runtime;
   there is no compile step.
5. Live smoke (optional, cheap): the LADDER-CHECK prompt on a
   `qwen-token-plan/qwen3.7-max` session must answer two renumbered rungs and
   a ceiling naming `qwen3.7-max`.

## Deliberate non-goals

- No `CATALOGS` content change: same models, same ordering, same rung prose
  (minus numbering).
- No change to `qwen-token-plan-catalog.ts`, `pi/agents/Explore.md`,
  `statusline.ts`, or the shared doctrine — the escalate wording lived only in
  this extension (verified by grep; the only other hit is a historical weft
  page quote of the 2026-08-04 incident).
- No directive-text change: the cheapest-rung case reuses the existing wording.
- No cache and no state: the per-turn recompute is the mechanism.
- No per-provider escalation exceptions: the ceiling applies to judgment-heavy
  work and stuck work alike.
