# Ollama Cloud Model Ladder Implementation Plan

> Execute with flow-executing-plans, task by task.

**Goal:** Add a two-rung `ollama-cloud` catalog to the pi model-ladder extension, with a reasoning-effort axis that carries dispatch tiers when the session already sits on the cheapest rung.
**Spec:** `docs/specs/2026-09-01-ollama-cloud-model-ladder-design.md`

## Global constraints

- Never sort rungs by registry cost. This provider's quota is a flat request count (`/api/usage` returns 0-1 fractions of a request cap; four-week `activity.cost` is `0.00000`), so a cheaper rung saves no measurable quota.
- No rung may carry a capability claim the vendor has not published. Permitted sources: parameter counts and context windows from `POST /api/show`, and Z.ai's own `flash` tier naming. Locally measured scores go in the module header and the spec, never in injected rung prose.
- `openai-codex` renders must stay byte-identical. `effortLadder` is optional and Codex sets nothing.
- `max` thinking effort is banned by standing user rule. `xhigh` maps to wire `max` on these models, so it is banned too.
- The usable effort ladder on `glm-5.3-flash` is `low` (bulk) and `high` (review). `medium` is skipped; `off` is not usable.
- Test command per suite: `node tests/model-ladder.test.mjs`. Full tier: `tests/run.sh pi`.
- Rung refs in tests are matched as whole tokens, never bare substrings.

---

### Task 1: Match rung refs as whole tokens

**Files:** `tests/model-ladder.test.mjs`

- [ ] Write the failing test. Insert immediately after the `check` function definition (currently ends at line 29):

```js
// Rung refs are matched as WHOLE TOKENS, never bare substrings. `glm-5.3` is a
// substring of `glm-5.3-flash`, so a bare `includes` both false-FAILS a
// hidden-rung check (the ladder is correct, the check trips) and false-PASSES a
// visible-rung one (a missing rung looks present). A ref matches only when the
// next character cannot continue a model id: letters, digits, `.`, `-`, `:`.
function namesRef(haystack, ref) {
	const escaped = ref.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	return new RegExp(`${escaped}(?![A-Za-z0-9._:-])`).test(haystack);
}

check(
	"namesRef rejects a longer id that merely starts with the ref",
	!namesRef("`ollama-cloud/glm-5.3-flash` — cheap.", "ollama-cloud/glm-5.3"),
);
check(
	"namesRef matches the ref standing alone",
	namesRef("`ollama-cloud/glm-5.3` — top.", "ollama-cloud/glm-5.3"),
);
check(
	"namesRef matches a ref that itself holds a prefix",
	namesRef(
		"`ollama-cloud/glm-5.3-flash` — cheap.",
		"ollama-cloud/glm-5.3-flash",
	),
);
check(
	"namesRef does not leak through a `model:` sentence",
	!namesRef(
		"dispatch it with `model: ollama-cloud/glm-5.3-flash`",
		"ollama-cloud/glm-5.3",
	),
);
check(
	"namesRef respects colon-bearing ids",
	!namesRef("`ollama-cloud/gpt-oss:20b`", "ollama-cloud/gpt-oss:2"),
);
check(
	"namesRef matches a bare id but not its prefix use",
	namesRef("bare glm-5.3 text", "glm-5.3") &&
		!namesRef("bare glm-5.3-flash text", "glm-5.3"),
);
```

- [ ] Run it, confirm it fails: `node tests/model-ladder.test.mjs`. Expected before the helper exists — the six `namesRef` checks are the new ones; if the file throws `ReferenceError: namesRef is not defined`, the helper block was pasted below its first use. Move it above.
- [ ] Write the minimal implementation. Route the two existing rung assertions through the helper. Replace the inner loop in the down-only ceiling block (currently lines 117–133):

```js
		for (let j = 0; j < catalog.rungs.length; j++) {
			const bare = ids[j];
			const ref = `${provider}/${bare}`;
			if (j >= i) {
				check(
					`${provider}: rung ${j} visible under ceiling ${i}`,
					namesRef(render, ref),
				);
			} else {
				check(
					`${provider}: rung ${j} hidden under ceiling ${i}`,
					!namesRef(render, bare) && !namesRef(render, ref),
				);
			}
		}
```

And replace the `directive contains no rung id` check (currently lines 459–464):

```js
check(
	"directive contains no rung id",
	!namesRef(directive, "gpt-5.6-sol") &&
		!namesRef(directive, "gpt-5.6-terra") &&
		!namesRef(directive, "gpt-5.6-luna"),
);
```

- [ ] Run the tests, confirm they pass: `node tests/model-ladder.test.mjs`. Every previously passing check must still pass — Codex ids share no prefix relation, so routing them through `namesRef` changes no verdict.
- [ ] Commit:

```sh
git add tests/model-ladder.test.mjs
git commit -m "test(pi): match ladder rung refs as whole tokens, not substrings"
```

---

### Task 2: Add the ollama-cloud catalog

**Files:** `pi/extensions/model-ladder.ts`, `tests/model-ladder.test.mjs`

- [ ] Write the failing test. Append after the existing Codex ladder assertions, before the down-only ceiling block:

```js
// ollama-cloud: two rungs, GLM family only. `mid` maps to the CEILING — the
// header's sanctioned two-rung adaptation, since there is no middle model.
const ollama = buildLadder("ollama-cloud", "glm-5.3");
check("ollama lists GLM 5.3", ollama.includes("`ollama-cloud/glm-5.3`"));
check(
	"ollama lists GLM 5.3 Flash",
	ollama.includes("`ollama-cloud/glm-5.3-flash`"),
);
check(
	"ollama ladder counts two rungs",
	ollama.includes("This ladder lists 2 rungs, strongest first"),
);
check(
	"ollama orders glm-5.3 above flash",
	ollama.indexOf("1. `ollama-cloud/glm-5.3`") <
		ollama.indexOf("2. `ollama-cloud/glm-5.3-flash`"),
);
check(
	"ollama mid ref is the ceiling",
	CATALOGS["ollama-cloud"].mid === "ollama-cloud/glm-5.3",
);
check(
	"ollama cheapest is flash",
	cheapestOf(CATALOGS["ollama-cloud"]) === "ollama-cloud/glm-5.3-flash",
);
check(
	"ollama doctrine maps the floor to glm-5.3",
	ollama.includes("mid-tier floor maps to `ollama-cloud/glm-5.3`"),
);
check(
	"ollama cheap rung carries the low-effort instruction",
	ollama.includes("dispatch it with `thinking: low`"),
);
check(
	"ollama Explore targets the cheap rung",
	ollama.includes("model: ollama-cloud/glm-5.3-flash"),
);
check(
	"ollama rungs name no other vendor's model",
	!ollama.includes("kimi") &&
		!ollama.includes("nemotron") &&
		!ollama.includes("deepseek") &&
		!ollama.includes("qwen") &&
		!ollama.includes("gpt-oss") &&
		!ollama.includes("minimax"),
);

// A floor session has nothing below it, so it gets the directive. The hidden
// top rung is why Task 1's whole-token matching exists: `ollama-cloud/glm-5.3`
// is a prefix of the flash ref this directive necessarily names.
const ollamaFloor = buildLadder("ollama-cloud", "glm-5.3-flash");
check(
	"ollama floor session gets the directive",
	ollamaFloor.includes("single-model session"),
);
check(
	"ollama floor directive names flash",
	ollamaFloor.includes("`ollama-cloud/glm-5.3-flash`"),
);
check(
	"ollama floor directive hides the top rung",
	!namesRef(ollamaFloor, "ollama-cloud/glm-5.3"),
);
```

Also update the exact-keys assertion (currently lines 276–279):

```js
check(
	"CATALOGS is exactly {ollama-cloud, openai-codex} — update deliberately when auth changes",
	Object.keys(CATALOGS).sort().join(",") === "ollama-cloud,openai-codex",
);
```

- [ ] Run it, confirm it fails: `node tests/model-ladder.test.mjs`. Expect failures on every `ollama` check plus the exact-keys check, because `CATALOGS["ollama-cloud"]` does not exist yet (`buildLadder` returns the uncurated directive).
- [ ] Write the minimal implementation. Add to `CATALOGS` in `pi/extensions/model-ladder.ts`, before the `"openai-codex"` entry so the record reads in sorted order:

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
	},
```

- [ ] Run the tests, confirm they pass: `node tests/model-ladder.test.mjs`.
- [ ] Commit:

```sh
git add pi/extensions/model-ladder.ts tests/model-ladder.test.mjs
git commit -m "feat(pi): add the ollama-cloud model ladder catalog"
```

---

### Task 3: Make the single-model directive effort-aware

**Files:** `pi/extensions/model-ladder.ts`, `tests/model-ladder.test.mjs`

- [ ] Write the failing test. Append after the Task 2 ollama block:

```js
// The second dispatch axis. On the cheapest rung there is no model below, so
// the directive substitutes reasoning effort on the SAME model. This is the
// only case that renders it: an uncurated provider has no catalog, and a
// non-rung model has no known tier.
const floor = buildLadder("ollama-cloud", "glm-5.3-flash");
check(
	"floor directive carries the bulk effort level",
	floor.includes("Pass `thinking: low` for bulk implementation"),
);
check(
	"floor directive carries the review effort level",
	floor.includes("Pass `thinking: high` for review and judgment-heavy work"),
);
check(
	"floor directive explains inheritance",
	floor.includes(
		"Omitting `thinking:` makes the subagent inherit this session's level",
	),
);
check(
	"floor directive maps skill tiers onto effort",
	floor.includes("cheapest capable, stronger, strongest"),
);
check(
	"floor directive still names no model above it",
	!namesRef(floor, "ollama-cloud/glm-5.3"),
);

// The optional field must change nothing for a catalog that omits it. Shape is
// restated here on purpose — that is what makes this a pin.
const plainDirective = (p, m) =>
	`# Models on this harness (single-model session)\n\nThis session runs on \`${p}/${m}\`. Dispatch subagents on this session's model — pass \`model: ${p}/${m}\` on every dispatch. The model ladder does not apply to this session; this provider's other models are selectable via /model but not used for dispatch.`;

check(
	"codex declares no effort ladder",
	CATALOGS["openai-codex"].effortLadder === undefined,
);
check(
	"codex cheapest-rung directive stays byte-identical",
	buildLadder("openai-codex", "gpt-5.6-luna") ===
		plainDirective("openai-codex", "gpt-5.6-luna"),
);
check(
	"codex non-rung directive stays byte-identical",
	buildLadder("openai-codex", "gpt-5.6-spark") ===
		plainDirective("openai-codex", "gpt-5.6-spark"),
);
check(
	"uncurated directive stays byte-identical",
	buildLadder("deepseek", "deepseek-v4-pro") ===
		plainDirective("deepseek", "deepseek-v4-pro"),
);

// Composed path: the floor session must reach the effort ladder through the
// registered handler, not just through buildLadder.
const ollamaFloorRun = await runHandler({
	provider: "ollama-cloud",
	id: "glm-5.3-flash",
});
check(
	"composed ollama floor session injects the effort ladder",
	ollamaFloorRun.result.systemPrompt.includes("Pass `thinking: low`"),
);
const ollamaLadderRun = await runHandler({
	provider: "ollama-cloud",
	id: "glm-5.3",
});
check(
	"composed ollama ladder session injects two rungs",
	ollamaLadderRun.result.systemPrompt.includes(
		"This ladder lists 2 rungs, strongest first",
	),
);
```

Note: the two `runHandler` calls must be placed after `runHandler` is defined (currently line 300).

- [ ] Run it, confirm it fails: `node tests/model-ladder.test.mjs`. Expect the five `floor` effort checks and the composed effort check to fail; the byte-identical pins should already pass.
- [ ] Write the minimal implementation. Three edits in `pi/extensions/model-ladder.ts`.

Add to the `Catalog` interface, after `mid`:

```ts
	/**
	 * Optional. When the session's live model IS this catalog's cheapest rung
	 * there is no model below it, so the single-model directive substitutes an
	 * effort ladder on the SAME model: `bulk` for implementation, mechanical
	 * work, and Explore; `review` for review and judgment-heavy work. Omit it on
	 * a provider where effort is not a usable axis — the directive then renders
	 * exactly as it always did, which is why `openai-codex` sets nothing.
	 */
	effortLadder?: { bulk: string; review: string };
```

Replace `singleModelDirective`:

```ts
const singleModelDirective = (
	provider: string,
	modelId: string,
	effort?: { bulk: string; review: string },
): string => {
	const base = `${SINGLE_MODEL_HEADING}\n\nThis session runs on \`${provider}/${modelId}\`. Dispatch subagents on this session's model — pass \`model: ${provider}/${modelId}\` on every dispatch. The model ladder does not apply to this session; this provider's other models are selectable via /model but not used for dispatch.`;
	if (!effort) return base;
	return `${base}\n\nNo model sits below this one on this provider, so vary **reasoning effort** instead of model. Pass \`thinking: ${effort.bulk}\` for bulk implementation, mechanical edits, and \`Explore\` searches. Pass \`thinking: ${effort.review}\` for review and judgment-heavy work. Omitting \`thinking:\` makes the subagent inherit this session's level. When a skill maps intent onto tiers — cheapest capable, stronger, strongest — read those as effort levels here, not as models.`;
};
```

In `buildLadder`, pass the effort ladder at the cheapest-rung call site **only**. The `!catalog` and `idx === -1` sites stay unchanged:

```ts
	if (visible.length < 2)
		return singleModelDirective(provider, bareId, catalog.effortLadder);
```

Add the field to the ollama catalog, after `mid`:

```ts
		effortLadder: { bulk: "low", review: "high" },
```

- [ ] Run the tests, confirm they pass: `node tests/model-ladder.test.mjs`, then `tests/run.sh pi`.
- [ ] Commit:

```sh
git add pi/extensions/model-ladder.ts tests/model-ladder.test.mjs
git commit -m "feat(pi): make the single-model directive effort-aware"
```

---

### Task 4: Stop the example settings defaulting to max effort

**Files:** `pi/settings.example.json`, `tests/model-ladder.test.mjs`

- [ ] Write the failing test. Append near the end of `tests/model-ladder.test.mjs`, before the final `console.log` summary:

```js
// The example settings must not advertise a thinking level that resolves to the
// provider's maximum. `xhigh` maps to wire `max` on ollama-cloud's GLM models
// (thinkingLevelMap: {xhigh: "max"}), and max effort is banned by standing rule
// — models hallucinate and drift there. This lives in the ladder suite because
// the effort axis and the ladder are one feature.
const exampleSettings = JSON.parse(
	readFileSync(path.join(here, "..", "pi", "settings.example.json"), "utf8"),
);
check(
	"example settings do not default to a max-resolving thinking level",
	exampleSettings.defaultThinkingLevel !== "xhigh" &&
		exampleSettings.defaultThinkingLevel !== "max",
);
check(
	"example settings default to high thinking",
	exampleSettings.defaultThinkingLevel === "high",
);
```

- [ ] Run it, confirm it fails: `node tests/model-ladder.test.mjs`. Both checks fail — the file currently holds `"defaultThinkingLevel": "xhigh"`.
- [ ] Write the minimal implementation. In `pi/settings.example.json`, change line 4:

```json
	"defaultThinkingLevel": "high",
```

Leave `defaultModel` as `"glm-5.3-flash"` — the spec keeps it deliberately, because `effortLadder` now gives a floor session real dispatch doctrine.

- [ ] Run the tests, confirm they pass: `node tests/model-ladder.test.mjs`.
- [ ] Commit:

```sh
git add pi/settings.example.json tests/model-ladder.test.mjs
git commit -m "fix(pi): example settings must not default to max thinking effort"
```

---

### Task 5: Record the catalog and the effort axis in prose

**Files:** `pi/extensions/model-ladder.ts`, `pi/README.md`

- [ ] Write the failing test. Append before the final summary in `tests/model-ladder.test.mjs`:

```js
// Prose guards. The header must record WHY this provider cannot be sorted by
// cost and why a third rung was rejected, so the next session does not redo
// either. The README must name both rungs.
const ladderSrc = readFileSync(
	path.join(here, "..", "pi", "extensions", "model-ladder.ts"),
	"utf8",
);
check(
	"header records the request-count quota",
	ladderSrc.includes("request counts") || ladderSrc.includes("REQUEST COUNTS"),
);
check(
	"header records why a third rung was rejected",
	ladderSrc.includes("nemotron-3-super"),
);
check(
	"header records that max effort is banned",
	ladderSrc.includes("banned by standing user rule"),
);
check(
	"header warns the substring trap guards any future third rung",
	ladderSrc.includes("substring of glm-5.3-flash"),
);
const piReadme = readFileSync(path.join(here, "..", "pi", "README.md"), "utf8");
check(
	"README names both ollama rungs",
	piReadme.includes("glm-5.3-flash") && piReadme.includes("glm-5.3"),
);
```

- [ ] Run it, confirm it fails: `node tests/model-ladder.test.mjs`. The `nemotron-3-super` and README checks fail.
- [ ] Write the minimal implementation. Append to the module header in `pi/extensions/model-ladder.ts`, after the paragraph ending "not invent a `mid`." (currently line 72):

```
 *
 * `ollama-cloud` is the two-rung case, and the one that introduces the SECOND
 * dispatch axis. The provider serves nineteen models (verified live 2026-09-01
 * against GET https://ollama.com/v1/models; the package's baked-in
 * models.generated.ts is a stale 2026-08-08 fallback that pi overlays on
 * startup, so do not curate from it). Only two are ranked here, and the
 * ordering rests on Z.ai's own tier naming — `flash` is the fast/light class of
 * a generation — plus parameter counts served by POST /api/show: glm-5.3 is
 * 753B, glm-5.3-flash is 321B, both at a 1M-token context.
 *
 * Do not sort this provider by registry cost either, and for a sharper reason
 * than Codex's: GET /api/usage reports the plan as session and weekly windows,
 * each a 0-1 fraction of a cap counted in REQUEST COUNTS, with four-week
 * activity.cost at 0.00000 across 3,175 requests. A cheaper rung therefore
 * saves no measurable quota at all. The ladder here buys role fit and latency,
 * never spend, and no rung may imply otherwise.
 *
 * With two rungs `mid` maps to the CEILING, the adaptation prescribed above.
 * Pointing it at the cheap rung renders "the floor maps to glm-5.3-flash. The
 * cheap rung sits below it" — the cheap rung below itself, and a floor that
 * every rung satisfies.
 *
 * `effortLadder` exists because two rungs cannot carry the three tiers
 * flow-executing-plans asks for (cheapest capable / stronger / strongest), and
 * a session already ON the cheapest rung has no model axis left at all.
 * Reasoning effort supplies one. Effort cannot ride inside the model ref:
 * pi-subagents' resolveModel matches exact ids then fuzzy, so
 * "ollama-cloud/glm-5.3-flash:low" resolves to an error string. The
 * provider/model:thinking suffix works on the agent-file frontmatter path, not
 * on the Agent tool's model: parameter. Per-dispatch effort goes through the
 * separate thinking: parameter, and when it is omitted the subagent INHERITS
 * the parent's level — which is why the instruction has to be injected.
 *
 * Levels were measured, not assumed. A five-task scored sweep on glm-5.3-flash
 * put `low` at 15/15 for 459 output tokens, `medium` at 10,790 tokens for no
 * better score, `high` at 14/15 for 995, and thinking `off` at 3/15 because it
 * rambles in the content rather than shortening it. So the ladder is low and
 * high; medium is skipped, and max is banned by standing user rule (models
 * hallucinate and drift there). Note pi's `xhigh` maps to wire `max` here.
 *
 * A third rung was tested and rejected: nemotron-3-super (NVIDIA's published
 * "120B open MoE model activating just 12B parameters") scored 14/15 on the
 * same harness, exactly tying glm-5.3-flash. Neither cheaper nor weaker is not
 * a tier. Do not add it back without evidence of a real capability gap — and
 * note that adding any rung BELOW glm-5.3-flash needs the test suite's
 * whole-token ref matching, because glm-5.3 is a substring of glm-5.3-flash.
```

In `pi/README.md`, replace lines 46–51 of the `model-ladder.ts` bullet — starting at the word `automatically,` on line 46 and ending at `cannot spend on.` on line 51. Do **not** disturb the rest of line 51 (`Because \`before_agent_start\` fires once per turn, a`) or anything after it. Replacement:

```markdown
  automatically, without a per-session nudge. The catalog is **provider-aware**,
  keyed off `ctx.model.provider`: on an `openai-codex` model it lists GPT-5.6
  **Sol** (flagship/strongest) → **Terra** (the balanced everyday middle rung) →
  **Luna** (fastest, lowest-cost 5.6 mechanical-work floor); on an
  `ollama-cloud` model it lists **glm-5.3** (the judgment rung) → **glm-5.3-flash**
  (bulk, mechanical work, and `Explore`, dispatched with `thinking: low`); on any
  other provider it names no rungs at all, rather than naming models the session
  cannot spend on. Ollama Cloud has only two rungs, so a session already on
  `glm-5.3-flash` gets a **reasoning-effort ladder** instead of a model one —
  `thinking: low` for bulk, `thinking: high` for review — which is how the three
  tiers the flow skills ask for survive with two models. That provider's quota is
  a flat request count, so a cheaper rung buys latency, never spend. `max` effort
  is never used, and `medium` is skipped: on `glm-5.3-flash` it cost eleven times
  the tokens of `high` for no better score.
```

- [ ] Run the tests, confirm they pass: `node tests/model-ladder.test.mjs`, then the full tier `tests/run.sh pi`.
- [ ] Commit:

```sh
git add pi/extensions/model-ladder.ts pi/README.md tests/model-ladder.test.mjs
git commit -m "docs(pi): record the ollama-cloud ladder and its effort axis"
```

---

## Spec coverage check

| Spec requirement | Task |
| --- | --- |
| Two GLM rungs, ordered by tier naming and parameter count | 2 |
| `mid` maps to the ceiling | 2 |
| Cheap rung prose carries `thinking: low` | 2 |
| `CATALOGS` exact-keys assertion updated | 2 |
| Cross-provider and sourced-claims guards | 2 |
| `effortLadder` optional field | 3 |
| Effort-aware directive at the cheapest-rung call site only | 3 |
| Codex + uncurated directives byte-identical | 3 |
| Composed-path coverage, both ollama session shapes | 3 |
| `defaultThinkingLevel` `xhigh` → `high` | 4 |
| `defaultModel` stays `glm-5.3-flash` | 4 (explicit no-op) |
| Substring trap fixed in both directions | 1 |
| Module header records quota, sourcing, effort measurements, rejected rung | 5 |
| README records both rungs and the effort axis | 5 |
