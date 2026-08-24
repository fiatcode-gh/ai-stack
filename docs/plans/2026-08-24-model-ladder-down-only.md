# Down-only model ladder Implementation Plan

> Execute with flow-executing-plans, task by task.

**Goal:** Make the session's live model the ceiling of the injected model
ladder: the ladder slices downward from it, and dispatch never escalates
above it.

**Spec:** `docs/specs/2026-08-24-model-ladder-down-only-design.md`

## Global constraints

- Branch: `feat/model-ladder-down-only`, already created off `main`; the spec
  is committed as `813c1e6`. Work in the main checkout, **not** a worktree —
  `tests/ai-memory.test.mjs` asserts the checkout basename is `ai-stack`.
- `pi/extensions/model-ladder.ts` and `tests/model-ladder.test.mjs` are
  **tab**-indented. Match exactly.
- Extension module scope must contain only `import type`. No runtime imports.
- `CATALOGS` model names, ordering, and rung prose are unchanged in
  substance — only the shape changes (per-rung records, numbers stripped).
- The single-model directive wording stays byte-identical.
- The prompt block in `pi/docs/LADDER-CHECK.md` and the file
  `pi/docs/LADDER-CHECK-PROMPT.txt` stay byte-identical copies of each other.
- Baseline at branch point: `bash tests/run.sh` green, 21 suites;
  `node tests/model-ladder.test.mjs` at 116/116.
- Conventional commits, never commit to `main`.

### Task 1: The module — sliced ladder, ceiling doctrine (red → green)

**Files:**
- Modify: `tests/model-ladder.test.mjs` (full rewrite — new content below)
- Modify: `pi/extensions/model-ladder.ts` (full rewrite — new content below)

**Interfaces:**
- Consumes: nothing new; `CATALOGS`, `buildLadder`, `normalizeModelId` keep
  their names, the `Catalog` shape changes.
- Produces: the exported helpers `rungIdsOf`, `cheapestOf`, `renderRungs` and
  the down-only injection that every later task documents.

- [x] **Step 1: Write the failing tests.** Replace the entire contents of
  `tests/model-ladder.test.mjs` with:

```javascript
// Tests for pi/extensions/model-ladder.ts. Dependency-free: Node's native TS
// type-stripping loads the .ts directly (only import type is erased).
// Run: node tests/model-ladder.test.mjs
// tier: pi
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import modelLadder, {
	CATALOGS,
	buildLadder,
	cheapestOf,
	normalizeModelId,
	renderRungs,
	rungIdsOf,
} from "../pi/extensions/model-ladder.ts";
import { readAgentMd } from "./helpers/agent-md.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));

let n = 0;
let fails = 0;
function check(name, cond) {
	n++;
	if (cond) console.log(`ok   - ${name}`);
	else {
		fails++;
		console.log(`FAIL - ${name}`);
	}
}

// buildLadder — openai-codex. No model id: the full ladder, ceiling at the
// top rung.
const codex = buildLadder("openai-codex");
check("codex lists GPT-5.6 Sol", codex.includes("`openai-codex/gpt-5.6-sol`"));
check(
	"codex lists GPT-5.6 Terra",
	codex.includes("`openai-codex/gpt-5.6-terra`"),
);
check(
	"codex lists GPT-5.6 Luna",
	codex.includes("`openai-codex/gpt-5.6-luna`"),
);
check(
	"codex doctrine names Luna for Explore",
	codex.includes("model: openai-codex/gpt-5.6-luna"),
);
check(
	"codex ranks Sol, Terra, Luna",
	codex.indexOf("gpt-5.6-sol") < codex.indexOf("gpt-5.6-terra") &&
		codex.indexOf("gpt-5.6-terra") < codex.indexOf("gpt-5.6-luna"),
);
check(
	"codex mid ref is Terra",
	CATALOGS["openai-codex"].mid === "openai-codex/gpt-5.6-terra",
);
check(
	"codex cheapest ref is Luna",
	cheapestOf(CATALOGS["openai-codex"]) === "openai-codex/gpt-5.6-luna",
);
check(
	"codex doctrine maps its mid-tier floor to Terra",
	codex.includes("mid-tier floor maps to `openai-codex/gpt-5.6-terra`"),
);
check(
	"codex doctrine names the ceiling",
	codex.includes(
		"The top rung of this list — `openai-codex/gpt-5.6-sol` — is the ceiling",
	),
);
check(
	"codex doctrine keeps escalation inside the visible list",
	codex.includes("escalate within this list, and stop at the ceiling"),
);
check(
	"codex doctrine counts three rungs",
	codex.includes("This ladder lists 3 rungs, strongest first"),
);
check(
	"codex excludes legacy and Spark models",
	!codex.includes("gpt-5.3-codex-spark") &&
		!codex.includes("gpt-5.4") &&
		!codex.includes("gpt-5.5"),
);

// buildLadder — qwen-token-plan. No model id: the full ladder, ceiling at
// the top rung.
const qwen = buildLadder("qwen-token-plan");
check("qwen lists qwen3.8-max", qwen.includes("`qwen-token-plan/qwen3.8-max`"));
check("qwen ladder omits the preview", !qwen.includes("qwen3.8-max-preview"));
check("qwen lists qwen3.7-max", qwen.includes("`qwen-token-plan/qwen3.7-max`"));
check(
	"qwen lists qwen3.6-flash",
	qwen.includes("`qwen-token-plan/qwen3.6-flash`"),
);
check(
	"qwen doctrine names the cheap tier for Explore",
	qwen.includes("model: qwen-token-plan/qwen3.6-flash"),
);
check(
	"qwen ranks 3.8-max, 3.7-max, 3.6-flash",
	qwen.indexOf("qwen3.8-max") < qwen.indexOf("qwen3.7-max") &&
		qwen.indexOf("qwen3.7-max") < qwen.indexOf("qwen3.6-flash"),
);
check(
	"qwen mid ref is qwen3.7-max",
	CATALOGS["qwen-token-plan"].mid === "qwen-token-plan/qwen3.7-max",
);
check(
	"qwen cheapest ref is qwen3.6-flash",
	cheapestOf(CATALOGS["qwen-token-plan"]) === "qwen-token-plan/qwen3.6-flash",
);
check(
	"qwen doctrine maps its mid-tier floor to qwen3.7-max",
	qwen.includes("mid-tier floor maps to `qwen-token-plan/qwen3.7-max`"),
);
check(
	"qwen doctrine counts three rungs",
	qwen.includes("This ladder lists 3 rungs, strongest first"),
);
check(
	"qwen doctrine names the ceiling",
	qwen.includes(
		"The top rung of this list — `qwen-token-plan/qwen3.8-max` — is the ceiling",
	),
);
check(
	"qwen doctrine keeps escalation inside the visible list",
	qwen.includes("escalate within this list, and stop at the ceiling"),
);

// Down-only ceiling. A session on a rung gets the ladder sliced at that rung:
// the visible rungs renumber from 1, and every rung ABOVE the ceiling is
// absent from the whole render — rung lines and doctrine alike. Generic over
// every provider so the matrix grows with CATALOGS.
for (const [provider, catalog] of Object.entries(CATALOGS)) {
	const ids = rungIdsOf(catalog);
	for (let i = 0; i < ids.length; i++) {
		const render = buildLadder(provider, ids[i]);
		const visible = catalog.rungs.slice(i);
		if (visible.length < 2) {
			check(
				`${provider}: ceiling at the cheapest rung gets the directive`,
				render.includes("single-model session") &&
					render.includes(`${provider}/${ids[i]}`),
			);
			continue;
		}
		check(
			`${provider}: ceiling at rung ${i} counts ${visible.length} rungs`,
			render.includes(
				`This ladder lists ${visible.length} rungs, strongest first`,
			),
		);
		check(
			`${provider}: ceiling at rung ${i} names the ceiling ref`,
			render.includes(
				`The top rung of this list — \`${provider}/${ids[i]}\` — is the ceiling`,
			),
		);
		check(
			`${provider}: ceiling at rung ${i} renumbers from 1`,
			render.includes(`\n1. \`${provider}/${ids[i]}\``),
		);
		for (let j = 0; j < catalog.rungs.length; j++) {
			const bare = ids[j];
			const ref = `${provider}/${bare}`;
			if (j >= i) {
				check(
					`${provider}: rung ${j} visible under ceiling ${i}`,
					render.includes(ref),
				);
			} else {
				check(
					`${provider}: rung ${j} hidden under ceiling ${i}`,
					!render.includes(bare) && !render.includes(ref),
				);
			}
		}
		// Floor consistency: a ladder renders only when the slice has 2+ rungs,
		// and then `mid` is always visible — the structural reason the
		// mid-floor clause can never demand more than the ceiling.
		check(
			`${provider}: mid stays visible under ceiling ${i}`,
			render.includes(catalog.mid),
		);
		check(
			`${provider}: Explore keeps the cheapest under ceiling ${i}`,
			render.includes(`model: ${cheapestOf(catalog)}`),
		);
	}
}

// buildLadder — an uncurated provider whose live model id is unknown must
// inject nothing: there is no model to name. A known model id gets the
// single-model directive instead (see the uncurated-directive block below).
check("undefined provider -> null", buildLadder(undefined) === null);
check("empty provider -> null", buildLadder("") === null);
check("openrouter, no model id -> null", buildLadder("openrouter") === null);
check("anthropic, no model id -> null", buildLadder("anthropic") === null);
check(
	"no provider still wins over a known model id",
	buildLadder(undefined, "some-model") === null,
);

// Uncurated provider WITH a live model id -> the single-model directive. The
// directive names only the session's own provider/model, which is by definition
// the account being billed, so it cannot leak spend onto a second provider —
// that concern belongs to the rungs, not to this text. Injecting it beats
// injecting nothing: with no doctrine at all the controller improvises a ladder
// from whatever it can discover, which is what happened on a `deepseek` session
// (2026-08-04) where every dispatch, reviewers included, silently went to the
// cheapest model.
const uncurated = buildLadder("deepseek", "deepseek-v4-flash");
check(
	"uncurated provider with a model id gets the directive",
	uncurated?.includes("single-model session"),
);
check(
	"uncurated directive names the session model",
	uncurated.includes("`deepseek/deepseek-v4-flash`"),
);
check(
	"uncurated directive says pass the session model on every dispatch",
	uncurated.includes(
		"pass `model: deepseek/deepseek-v4-flash` on every dispatch",
	),
);
check(
	"uncurated directive names no curated rung",
	!uncurated.includes("gpt-5.6") && !uncurated.includes("qwen3."),
);
check(
	"uncurated directive carries no ladder doctrine",
	!uncurated.includes("cheapest rung on this list") &&
		!uncurated.includes("mid-tier floor"),
);
check(
	"uncurated directive makes no plan-entitlement claim",
	!uncurated.includes("plan's other models"),
);
check(
	"an unknown provider is not special-cased to deepseek",
	buildLadder("openrouter", "some-model").includes(
		"`openrouter/some-model`",
	),
);

// normalizeModelId: pi's ctx.model.id is bare today, but a provider-prefixed
// id (`qwen-token-plan/qwen3.8-max`) must not silently degrade every curated
// session to the single-model directive — the rung refs are matched on bare
// ids, so the incoming id is normalized before the membership check.
check(
	"normalizeModelId strips a provider prefix",
	normalizeModelId("qwen-token-plan/qwen3.8-max") === "qwen3.8-max",
);
check(
	"normalizeModelId keeps a bare id unchanged",
	normalizeModelId("qwen3.8-max") === "qwen3.8-max",
);
check(
	"normalizeModelId strips up to the LAST slash",
	normalizeModelId("a/b/qwen3.8-max") === "qwen3.8-max",
);
check(
	"prefixed qwen top id still gets the full ladder",
	buildLadder("qwen-token-plan", "qwen-token-plan/qwen3.8-max").includes(
		"This ladder lists 3 rungs, strongest first",
	),
);
check(
	"prefixed qwen mid id gets the sliced ladder",
	buildLadder("qwen-token-plan", "qwen-token-plan/qwen3.7-max").includes(
		"This ladder lists 2 rungs, strongest first",
	),
);
check(
	"prefixed qwen cheapest id gets the directive",
	buildLadder("qwen-token-plan", "qwen-token-plan/qwen3.6-flash").includes(
		"single-model session",
	),
);
check(
	"prefixed codex mid id gets the sliced ladder",
	buildLadder("openai-codex", "openai-codex/gpt-5.6-terra").includes(
		"This ladder lists 2 rungs, strongest first",
	),
);
check(
	"prefixed NON-rung id still gets the directive",
	buildLadder("qwen-token-plan", "qwen-token-plan/deepseek-v4-pro").includes(
		"single-model session",
	),
);
const prefixedUncurated = buildLadder("deepseek", "deepseek/deepseek-v4-flash");
check(
	"uncurated provider's prefixed id still gets the directive",
	prefixedUncurated?.includes("single-model session"),
);
check(
	"directive built from a prefixed id does not double the prefix",
	prefixedUncurated.includes("`deepseek/deepseek-v4-flash`") &&
		!prefixedUncurated.includes("deepseek/deepseek/"),
);

// renderRungs: numbering happens at render time, so a slice renumbers from 1.
check(
	"renderRungs numbers from 1",
	renderRungs(CATALOGS["qwen-token-plan"].rungs).startsWith(
		"1. `qwen-token-plan/qwen3.8-max` —",
	),
);
check(
	"renderRungs renumbers a slice from 1",
	renderRungs(CATALOGS["qwen-token-plan"].rungs.slice(1)).startsWith(
		"1. `qwen-token-plan/qwen3.7-max` —",
	),
);

// CATALOGS internal consistency
for (const [provider, catalog] of Object.entries(CATALOGS)) {
	check(
		`${provider}: cheapestOf is the last rung`,
		cheapestOf(catalog) === catalog.rungs[catalog.rungs.length - 1].ref,
	);
	check(
		`${provider}: mid ref appears in its own rungs`,
		catalog.rungs.some((rung) => rung.text.includes(catalog.mid)),
	);
}
check(
	"CATALOGS is exactly {openai-codex, qwen-token-plan} — update deliberately when auth changes",
	Object.keys(CATALOGS).sort().join(",") === "openai-codex,qwen-token-plan",
);

// Both surviving providers are three-rung, so `mid` is required rather than
// optional. Slicing handles any rung count mechanically, but a two-rung
// catalog still cannot carry the doctrine unchanged — its floor clause would
// name a `mid` the provider does not have. These guards pin that: a future
// two-rung provider must adapt the doctrine, NOT invent a `mid`.
for (const [provider, catalog] of Object.entries(CATALOGS)) {
	check(
		`${provider}: defines mid (every catalog here is three-rung)`,
		typeof catalog.mid === "string",
	);
	check(
		`${provider}: rendered ladder carries no two-rung doctrine`,
		!buildLadder(provider).includes("two rungs, not three"),
	);
}

// Composed path. The statusline once shipped with green unit tests and a
// broken assembled path, so the wiring is driven directly here: a fake `pi`
// captures the registered handler, which is then invoked with a synthetic
// event and ctx.
async function runHandler(model) {
	let handler = null;
	let registeredEvent = null;
	modelLadder({
		on: (event, fn) => {
			registeredEvent = event;
			handler = fn;
		},
	});
	const event = { type: "before_agent_start", systemPrompt: "BASE PROMPT" };
	const ctx = { model };
	return { registeredEvent, result: await handler(event, ctx) };
}

const codexRun = await runHandler({ provider: "openai-codex" });
check(
	"handler registers on before_agent_start",
	codexRun.registeredEvent === "before_agent_start",
);
check(
	"composed codex preserves the original prompt",
	codexRun.result.systemPrompt.startsWith("BASE PROMPT"),
);
check(
	"composed codex appends the Sol catalog",
	codexRun.result.systemPrompt.includes("`openai-codex/gpt-5.6-sol`"),
);
check(
	"composed codex appends no qwen catalog",
	!codexRun.result.systemPrompt.includes("qwen3.8-max"),
);

const qwenRun = await runHandler({ provider: "qwen-token-plan" });
check(
	"composed qwen appends the Qwen catalog",
	qwenRun.result.systemPrompt.includes("`qwen-token-plan/qwen3.8-max`"),
);
check(
	"composed qwen appends no codex catalog",
	!qwenRun.result.systemPrompt.includes("gpt-5.6-sol"),
);

const deepseekRun = await runHandler({
	provider: "qwen-token-plan",
	id: "deepseek-v4-flash-0731",
});
check(
	"composed non-rung session injects the directive",
	deepseekRun.result.systemPrompt.includes("single-model session"),
);
check(
	"composed non-rung session injects no ladder",
	!deepseekRun.result.systemPrompt.includes("qwen3.8-max"),
);

const rungRun = await runHandler({
	provider: "qwen-token-plan",
	id: "qwen3.8-max",
});
check(
	"composed top-rung session injects the full ladder",
	rungRun.result.systemPrompt.includes("`qwen-token-plan/qwen3.8-max`") &&
		rungRun.result.systemPrompt.includes(
			"This ladder lists 3 rungs, strongest first",
		),
);
check(
	"mid-session switch swaps the injection",
	deepseekRun.result.systemPrompt !== rungRun.result.systemPrompt,
);

const midRun = await runHandler({
	provider: "qwen-token-plan",
	id: "qwen3.7-max",
});
check(
	"composed mid session injects the sliced ladder",
	midRun.result.systemPrompt.includes("`qwen-token-plan/qwen3.7-max`") &&
		midRun.result.systemPrompt.includes(
			"This ladder lists 2 rungs, strongest first",
		),
);
check(
	"composed mid session hides the top rung",
	!midRun.result.systemPrompt.includes("qwen3.8-max"),
);

const cheapRun = await runHandler({
	provider: "qwen-token-plan",
	id: "qwen3.6-flash",
});
check(
	"composed cheapest session injects the directive",
	cheapRun.result.systemPrompt.includes("single-model session") &&
		!cheapRun.result.systemPrompt.includes("qwen3.8-max") &&
		!cheapRun.result.systemPrompt.includes("qwen3.7-max"),
);

const prefixedRungRun = await runHandler({
	provider: "qwen-token-plan",
	id: "qwen-token-plan/qwen3.8-max",
});
check(
	"composed prefixed rung id injects the ladder, not the directive",
	prefixedRungRun.result.systemPrompt.includes(
		"`qwen-token-plan/qwen3.8-max`",
	) && !prefixedRungRun.result.systemPrompt.includes("single-model session"),
);

// Composed path for an uncurated provider. With a live model id the handler
// injects the directive; with none it still injects nothing at all.
const uncuratedRun = await runHandler({
	provider: "deepseek",
	id: "deepseek-v4-flash",
});
check(
	"composed uncurated session preserves the original prompt",
	uncuratedRun.result.systemPrompt.startsWith("BASE PROMPT"),
);
check(
	"composed uncurated session injects the directive",
	uncuratedRun.result.systemPrompt.includes("single-model session"),
);
check(
	"composed uncurated session injects no catalog rung",
	!uncuratedRun.result.systemPrompt.includes("gpt-5.6-sol") &&
		!uncuratedRun.result.systemPrompt.includes("qwen3.8-max"),
);

const uncuratedNoIdRun = await runHandler({ provider: "deepseek" });
check(
	"composed uncurated session with no model id injects nothing",
	uncuratedNoIdRun.result === undefined,
);

check(
	"qwen-token-plan rung refs stay byte-identical",
	JSON.stringify(CATALOGS["qwen-token-plan"].rungs.map((r) => r.ref)) ===
		JSON.stringify([
			"qwen-token-plan/qwen3.8-max",
			"qwen-token-plan/qwen3.7-max",
			"qwen-token-plan/qwen3.6-flash",
		]),
);
check(
	"qwen-token-plan rung texts stay byte-identical",
	JSON.stringify(CATALOGS["qwen-token-plan"].rungs.map((r) => r.text)) ===
		JSON.stringify([
			"`qwen-token-plan/qwen3.8-max` — strongest: newest generation and the `max` tier. Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work.",
			"`qwen-token-plan/qwen3.7-max` — the `max` tier of the previous generation. Use for ordinary review and prose-driven implementation.",
			"`qwen-token-plan/qwen3.6-flash` — the `flash` tier: cheap and fast. Use for bulk implementation and mechanical work.",
		]),
);

// Entitlement guard. `GET /compatible-mode/v1/models` on the live key (verified
// 2026-07-30) grants six text models; pi's bundled catalog lists fifteen. These
// nine are offered by pi's /model picker but are NOT on the plan and fail at the
// API, so the ladder must never name one. This is the assertion that catches a
// future edit that "helpfully" copies a rung from pi's catalog.
const UNENTITLED = [
	"qwen3.6-plus",
	"glm-5.1",
	"glm-5",
	"deepseek-v4-flash",
	"deepseek-v3.2",
	"kimi-k2.7-code",
	"kimi-k2.6",
	"kimi-k2.5",
	"MiniMax-M2.5",
];
for (const model of UNENTITLED) {
	check(`qwen names no unentitled model: ${model}`, !qwen.includes(model));
}

// Entitled but deliberately excluded: neither glm-5.2 nor deepseek-v4-pro can be
// ranked against the Qwen rungs from any published source. glm-5.2 was also the
// zai top rung while zai was authenticated here; that reason expired with zai,
// the ranking one did not — so this guard stays.
check("qwen omits glm-5.2 despite entitlement", !qwen.includes("glm-5.2"));
check(
	"qwen omits deepseek-v4-pro despite entitlement",
	!qwen.includes("deepseek-v4-pro"),
);

// Single-model directive: a session whose live model is not one of the
// provider's rungs gets the directive instead of the ladder. The default
// session model deepseek-v4-flash-0731 is the case this exists for. A session
// on the CHEAPEST rung gets the same directive — one rung cannot be ranked.
const directive = buildLadder("qwen-token-plan", "deepseek-v4-flash-0731");
check(
	"non-rung model gets the single-model directive",
	directive.includes("single-model session"),
);
check(
	"directive names the session model",
	directive.includes("`qwen-token-plan/deepseek-v4-flash-0731`"),
);
check(
	"directive says pass the session model on every dispatch",
	directive.includes(
		"pass `model: qwen-token-plan/deepseek-v4-flash-0731` on every dispatch",
	),
);
check(
	"directive contains no rung id",
	!directive.includes("qwen3.8-max") &&
		!directive.includes("qwen3.7-max") &&
		!directive.includes("qwen3.6-flash"),
);
check(
	"directive contains no doctrine phrase",
	!directive.includes("cheapest rung on this list") &&
		!directive.includes("mid-tier floor"),
);
check(
	"deepseek-v4-pro is also non-rung",
	buildLadder("qwen-token-plan", "deepseek-v4-pro").includes(
		"single-model session",
	),
);
check(
	"the cheapest rung gets the single-model directive",
	buildLadder("qwen-token-plan", "qwen3.6-flash").includes(
		"single-model session",
	),
);
check(
	"cheapest-rung directive names the cheapest rung",
	buildLadder("qwen-token-plan", "qwen3.6-flash").includes(
		"`qwen-token-plan/qwen3.6-flash`",
	),
);
check(
	"the mid rung gets a sliced ladder, not the directive",
	buildLadder("qwen-token-plan", "qwen3.7-max").includes(
		"This ladder lists 2 rungs, strongest first",
	),
);
check(
	"a top-rung model still gets the ladder",
	buildLadder("qwen-token-plan", "qwen3.8-max").includes(
		"`qwen-token-plan/qwen3.8-max`",
	),
);
check(
	"a missing model id still gets the ladder",
	buildLadder("qwen-token-plan").includes("qwen3.8-max"),
);

// Rung shape consistency: one entry per rung, each ref appearing in its own
// text.
for (const [provider, catalog] of Object.entries(CATALOGS)) {
	check(
		`${provider}: rungIdsOf has one entry per rung`,
		rungIdsOf(catalog).length === catalog.rungs.length,
	);
	for (const rung of catalog.rungs) {
		check(
			`${provider}: rung ${rung.ref} appears in its own text`,
			rung.text.includes(rung.ref),
		);
	}
}

// Cross-provider isolation, every direction. Provider-agnostic so it keeps
// covering the whole matrix as CATALOGS gains or loses entries — the hardcoded
// pairs this replaces named zai and minimax, so they quietly stopped covering
// anything the moment those two left.
for (const provider of Object.keys(CATALOGS)) {
	const ladder = buildLadder(provider);
	for (const other of Object.keys(CATALOGS)) {
		if (other === provider) continue;
		check(
			`${provider}: names no ${other} model`,
			!ladder.includes(`${other}/`),
		);
	}
}

// Sourced claims: Qwen publishes generation and tier naming, nothing more. The
// four generic guards that used to be restated here for qwen alone — no Sonnet
// comparison, no `mid-tier model` class, no categorical review — now run over
// every catalog in the invariants loop near the end of this file.

// The console's promotional badges on qwen3.8-max-preview are explicitly
// limited-time. A credit-cost claim injected into every system prompt would go
// stale silently, so the rungs must carry none of it — the module comment and
// pi/README.md hold it instead, where a human reads it. The preview itself is
// not ranked: the GA supersedes it, and the ladder names no preview.
check(
	"qwen encodes no limited-time credit pricing",
	!qwen.includes("Boost") &&
		!qwen.includes("10x") &&
		!qwen.includes("20%") &&
		!qwen.includes("discount"),
);

const orRun = await runHandler("openrouter");
check("composed uncurated provider leaves the prompt untouched", !orRun.result);

const noModelRun = await runHandler(undefined);
check("composed missing model leaves the prompt untouched", !noModelRun.result);

// pi/agents/Explore.md must NOT declare a `model:`. pi-subagents resolves
// `agentConfig?.model ?? params.model` and discards the dispatch-time `model:`
// parameter outright whenever the config carries one (invocation-config.ts),
// so a reinstated pin would silently disable provider-correct search dispatch.
// Nothing else in the suite would catch it.
// Asserted on parsed KEYS, not raw line prefixes: `model : anthropic/…` is legal
// YAML that pi's parser reads as the key `model`, yet it does not start with
// "model:", so a prefix test would pass with the pin live. readAgentMd already
// normalizes keys, so `in` is strictly stronger.
const explorePath = path.join(here, "../pi/agents/Explore.md");
const { keys: exploreKeys, frontmatter: exploreFm } = readAgentMd(explorePath);
const exploreSrc = readFileSync(explorePath, "utf8");

check("Explore.md declares no model", !("model" in exploreFm));
check("Explore.md keeps its description", "description" in exploreFm);
check("Explore.md keeps its read-only tool list", "tools" in exploreFm);
// Value-level, unlike the three above: "replace" is what makes the override a
// whole-object replacement rather than an append.
check(
	"Explore.md keeps prompt_mode: replace",
	exploreKeys.some((l) => l === "prompt_mode: replace"),
);
check(
	"Explore.md explains the missing model",
	exploreSrc.includes("No `model:` here, on purpose"),
);

// Doctrine and sourced-claim invariants that hold for EVERY catalog, asserted
// generically rather than per provider. The per-provider copies this replaces
// named zai and minimax only, so codex and qwen were never checked against the
// rejected `mid-tier model` draft or the categorical-review pairing at all —
// the duplication was hiding a coverage gap, not adding coverage.
for (const provider of Object.keys(CATALOGS)) {
	const ladder = buildLadder(provider);
	check(
		`${provider}: doctrine resolves a mid-tier floor`,
		ladder.includes("mid-tier floor"),
	);
	check(
		`${provider}: doctrine names the ceiling and forbids dispatch above it`,
		ladder.includes(
			"is the ceiling: dispatch on it or below it, never above it",
		),
	);
	check(
		`${provider}: doctrine keeps escalation inside the visible list`,
		ladder.includes("escalate within this list, and stop at the ceiling"),
	);
	check(
		`${provider}: doctrine carries no open-ended escalation`,
		!ladder.includes("step up"),
	);
	// Negative guard pinning the STRUCTURAL framing. Two earlier drafts asserted
	// the cheap rung "is a mid-tier model" and were rejected as an unsourced
	// capability claim about it. Every substring assertion above passed on those
	// drafts too, so only this one distinguishes them.
	check(
		`${provider}: doctrine claims no mid-tier capability class`,
		!ladder.includes("mid-tier model"),
	);
	// No rung may pair review with the top rung categorically. The doctrine's
	// ceiling clause says not to escalate past the session's model, so listing
	// bare "review" among the strong rung's uses would contradict the ladder's
	// own escalation rule — and that pairing is the last one in the text, the
	// one a model reads first.
	check(
		`${provider}: top rung does not claim review categorically`,
		!ladder.includes("Use for review,"),
	);
	check(
		`${provider}: top rung qualifies review by risk`,
		ladder.includes("high-risk review"),
	);
	// Sourced claims only. The one cross-vendor comparison this repo ever carried
	// was glm-4.7 as Sonnet-comparable, sourced from Z.ai's own positioning, and
	// it left with zai. Neither surviving vendor publishes an equivalent, so no
	// catalog here may name another vendor's model. Do not restore it from recall.
	check(
		`${provider}: claims no Sonnet-class capability`,
		!ladder.includes("Sonnet"),
	);
}

console.log(`\n${n - fails}/${n} passed`);
if (fails > 0) process.exit(1);
```

- [x] **Step 2: Run it, confirm it fails.**

```sh
node tests/model-ladder.test.mjs
```

Expected: the run dies at import time with a `SyntaxError` naming
`cheapestOf` (the first missing export in import order) as not provided by
`../pi/extensions/model-ladder.ts`. That is the correct red state — the
module does not yet export the new surface.

- [x] **Step 3: Write the minimal implementation.** Replace the entire
  contents of `pi/extensions/model-ladder.ts` with:

```typescript
/**
 * ai-stack — model-ladder extension (pi adapter)
 *
 * Injects a capability-ordered catalog of the models available on this harness
 * into the system prompt every turn, so the controller — and the skills it runs
 * (e.g. superpowers' subagent-driven-development, which dispatches the
 * `general-purpose` agent with a per-call `model:`) — can map role intent
 * ("cheap implementer, capable reviewer") onto the concrete models available
 * here, without being told each session.
 *
 * The ladder runs DOWN only. The session's live model is the ceiling: the
 * catalog is sliced at the live rung, so the injected text names that rung and
 * the rungs below it and nothing above, and the doctrine says to dispatch at
 * or below the ceiling, escalating only within the visible list when a cheaper
 * rung gets stuck. Spend stays at or below the tier the session itself runs
 * on — a mid-model session never dispatches onto the top rung, because the top
 * rung is never in front of it. A session on the top rung gets the full
 * ladder; a session on the cheapest rung gets the single-model directive,
 * because one rung cannot be ranked.
 *
 * The catalog follows the ACTIVE provider. `before_agent_start` fires once per
 * turn and its `ctx.model` is the live model, so a mid-session `/model` switch
 * changes the injected catalog — and re-slices it — with no restart and no
 * cached state.
 *
 * A provider with no curated catalog gets the single-model directive, not a
 * ladder: there are no rungs to rank, so the session's own model is the dispatch
 * target. The "say nothing rather than something wrong" rule the statusline
 * applies to its quota gauges still governs the RUNGS — naming another
 * provider's models would silently dispatch subagents onto a provider the
 * session is not spending on, since every authenticated provider resolves. It
 * does not govern the directive, which names only `ctx.model`'s own
 * provider/model: that is by definition the account being billed, so it cannot
 * leak spend. Injecting nothing at all was the earlier behavior and it was
 * worse, because a controller with no doctrine does not stay silent — it
 * improvises a ladder from whatever it can discover. On a `deepseek` session
 * (2026-08-04) that meant reading pi's models-store.json and then flooring all
 * eleven dispatches, reviewers included, onto the cheapest model, with nothing
 * in the transcript marking the ladder as absent.
 *
 * The one case that still injects nothing is an uncurated provider whose live
 * model id is unknown: there is no model to name.
 *
 * Provider-specific knowledge, so it lives in a pi-only injector — NOT in the
 * shared/agents/GLOBAL.md doctrine, which Claude Code also reads on
 * a different model.
 *
 * Edit CATALOGS when the available models change, and keep the ordering
 * hand-curated: pi's model registry CANNOT rank these, for a different reason
 * per provider. Every qwen-token-plan entry reports cost 0 (the Token Plan is a
 * subscription), so there is nothing there to sort by at all. Codex's listed API
 * prices are real and do happen to descend Sol > Terra > Luna, but they are not
 * what a Plus subscription spends: the observed Plus endpoint has one aggregate
 * weekly window and reveals no model-specific quota weighting, so the price
 * ladder is not the quota ladder. Codex's ordering is grounded instead in the
 * published model pages at https://developers.openai.com/codex/models and
 * https://openai.com/index/gpt-5-6/, where Sol/Terra/Luna are vendor-positioned
 * durable tiers. Do not sort either provider by registry cost. `rungs` is an
 * array, strongest first; each entry carries the canonical ref and the rendered
 * prose without a rung number — rendering numbers them, so a slice renumbers
 * itself from 1.
 *
 * Both providers expose three rungs, so the doctrine names a mid-tier floor
 * directly — Terra on Codex, qwen3.7-max on the Qwen plan — with the cheap rung
 * sitting below it. `mid` is therefore REQUIRED on every catalog. The ceiling
 * keeps the floor clause safe by construction: a ladder renders only when the
 * slice has at least two rungs, so the session sits on the top or the mid
 * rung, and `mid` is visible in both slices (on a mid session it IS the
 * ceiling); a cheapest-rung session renders the directive, which carries no
 * floor clause. The floor can therefore never demand more than the ceiling.
 * Slicing itself handles any rung count mechanically, but a future two-rung
 * provider still cannot carry this doctrine unchanged — its floor clause would
 * name a `mid` the provider does not have, exactly the unsourced capability
 * claim this header forbids. Such a provider must adapt the doctrine (map the
 * floor to the ceiling, or drop the clause), not invent a `mid`.
 *
 * No rung may carry a capability claim the vendor has not published. Codex's
 * tier descriptions come from the model pages above; the Qwen rungs assert
 * generation and tier only. Do not add a comparison to another vendor's model
 * from recall.
 *
 * Qwen Token Plan is ordered on Qwen's own published naming — generation (3.8 >
 * 3.7 > 3.6) and tier (max > plus > flash) — because Alibaba publishes credit
 * deduction coefficients only on the console subscription page, and every
 * qwen-token-plan entry reports cost 0 (the Token Plan is a subscription).
 * qwen3.8-max is the GA release of the preview generation and the dispatch
 * flagship; its preview sibling qwen3.8-max-preview left the plan on
 * 2026-08-11 (verified against the live probe), so the GA needs no sibling
 * ranking note. The preview's limited-time 10x Boost and night discount
 * stayed unencoded in the rungs for the same reason as always: a limited-time
 * credit claim injected into every system prompt goes stale silently. The
 * plan also grants glm-5.2 and deepseek-v4-pro, both deliberately unlisted:
 * neither can be ranked against the Qwen rungs from any published source.
 * glm-5.2 was additionally the zai top rung while zai was authenticated here,
 * keeping one model name out of two quota pools; that reason expired with
 * zai, the ranking one did not. The plan grants seven text models; pi's
 * bundled catalog is replaced by `qwen-token-plan-catalog.ts` (see that
 * file's header for the dated probe), so `/model` already lists only the
 * entitlement. The "Dispatch only models from this list" clause is the belt
 * to those suspenders.
 * Verified 2026-08-11 against GET /compatible-mode/v1/models on the live key.
 *
 * The single-model directive therefore covers three distinct cases, and the
 * text is deliberately identical for all of them — it asserts only "dispatch
 * on this session's model", which needs no capability claim and no entitlement
 * context:
 *
 *   1. A CURATED provider whose live model is not one of its rungs —
 *      qwen-token-plan's default `deepseek-v4-flash-0731` and the other entitled
 *      non-rungs (`deepseek-v4-pro`, `glm-5.2`, `qwen3.7-plus`).
 *   2. An UNCURATED provider with a live model id — e.g. the `deepseek`
 *      provider, which has no catalog here.
 *   3. A CURATED provider whose live model is its CHEAPEST rung: nothing below
 *      it, nothing to rank, so the directive is the honest shape.
 *
 * The directive says "this provider's other models", not "the plan's": case 2
 * providers need not be subscriptions, so an entitlement-flavored word would be
 * a claim the extension cannot make. Both checks run against the live model
 * every turn, so a mid-session `/model` switch swaps the injection with no
 * restart and no cached state.
 *
 * Case 2 is a fallback, NOT a substitute for a catalog. It pins a session to one
 * model, so a provider that really does expose several rungs loses them until
 * someone adds its entry — `deepseek` today ships flash and pro, and under the
 * directive alone pro is unreachable for dispatch. Add the catalog when a
 * provider becomes a daily driver; the directive only guarantees the controller
 * is never left to invent a ladder.
 *
 * Ordering aside, both providers' rung refs are checked against pi-ai's bundled
 * provider data only by hand. There is deliberately no drift test: a stale ref
 * passed on a dispatch (`model:`, which the doctrine below mandates) comes back
 * as a visible "Model not found" tool result listing the available models
 * (pi-subagents index.js, resolveModel + the modelFromParams branch). The silent
 * fallback-to-parent path is the frontmatter pin, which pi/agents/Explore.md
 * exists to strip. So drift here is self-reporting at first dispatch.
 *
 * harness-bound: enumerates the model catalog exposed by pi's provider
 * registry, an inventory that only exists inside this harness's process.
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

/** One ladder rung as rendered into the system prompt. */
export interface Rung {
	/** Canonical provider/model ref, e.g. "qwen-token-plan/qwen3.8-max". */
	ref: string;
	/** Rendered rung prose — ref and description, without the rung number. */
	text: string;
}

export interface Catalog {
	/** Rungs, strongest first, one entry each. The last entry is the cheapest. */
	rungs: Rung[];
	/**
	 * Canonical ref of the rung the dispatch doctrine's mid-tier floor maps to.
	 * Required: every catalog here is three-rung. See the header before adding a
	 * two-rung provider — its floor clause needs adapting, not a made-up mid.
	 */
	mid: string;
}

/**
 * Keyed by `Model.provider`. Only the providers authenticated on this harness
 * appear; every other provider deliberately has no entry.
 *
 * `deepseek` is the case that looks like an oversight and is not. It is
 * authenticated AND the harness default, yet has no entry BY CHOICE
 * (2026-08-07): its sessions are meant to stay single-tier, so `buildLadder`
 * takes the uncurated path and every dispatch runs on the session's own model
 * via the single-model directive. Do not add a `deepseek` catalog to "fix"
 * dispatches all landing on one rung — that IS the intent, decided per
 * provider.
 */
export const CATALOGS: Record<string, Catalog> = {
	"openai-codex": {
		rungs: [
			{
				ref: "openai-codex/gpt-5.6-sol",
				text: "`openai-codex/gpt-5.6-sol` — flagship, strongest capability for complex coding, computer use, research, and cybersecurity. Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work.",
			},
			{
				ref: "openai-codex/gpt-5.6-terra",
				text: "`openai-codex/gpt-5.6-terra` — balanced model for everyday work, competitive with GPT-5.5 at lower cost. Use for ordinary review and prose-driven implementation.",
			},
			{
				ref: "openai-codex/gpt-5.6-luna",
				text: "`openai-codex/gpt-5.6-luna` — fastest and lowest-cost GPT-5.6 model for clear, repeatable work. Use for bulk implementation and mechanical work.",
			},
		],
		mid: "openai-codex/gpt-5.6-terra",
	},
	"qwen-token-plan": {
		rungs: [
			{
				ref: "qwen-token-plan/qwen3.8-max",
				text: "`qwen-token-plan/qwen3.8-max` — strongest: newest generation and the `max` tier. Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work.",
			},
			{
				ref: "qwen-token-plan/qwen3.7-max",
				text: "`qwen-token-plan/qwen3.7-max` — the `max` tier of the previous generation. Use for ordinary review and prose-driven implementation.",
			},
			{
				ref: "qwen-token-plan/qwen3.6-flash",
				text: "`qwen-token-plan/qwen3.6-flash` — the `flash` tier: cheap and fast. Use for bulk implementation and mechanical work.",
			},
		],
		mid: "qwen-token-plan/qwen3.7-max",
	},
};

const HEADING =
	"# Models on this harness (most capable / most expensive → cheapest)";

const SINGLE_MODEL_HEADING = "# Models on this harness (single-model session)";

const singleModelDirective = (provider: string, modelId: string): string =>
	`${SINGLE_MODEL_HEADING}\n\nThis session runs on \`${provider}/${modelId}\`. Dispatch subagents on this session's model — pass \`model: ${provider}/${modelId}\` on every dispatch. The model ladder does not apply to this session; this provider's other models are selectable via /model but not used for dispatch.`;

const doctrine = (
	ceiling: string,
	mid: string,
	cheapest: string,
	rungCount: number,
): string =>
	`When you dispatch a subagent, default to the **cheapest rung on this list that fits the job**. The top rung of this list — \`${ceiling}\` — is the ceiling: dispatch on it or below it, never above it. When a cheaper rung gets stuck, escalate within this list, and stop at the ceiling. Subagents here inherit no per-role model, so pass the chosen model explicitly on the dispatch (\`model:\`). Dispatch only models from this list — naming anything else bills a second provider account.

This ladder lists ${rungCount} rungs, strongest first. When a skill sets a *mid-tier floor* — superpowers' subagent-driven-development floors reviewers and prose-driven implementers there — that mid-tier floor maps to \`${mid}\`. The cheap rung sits below it, so it does not satisfy the floor.

This includes the \`Explore\` search agent, which carries no model of its own: dispatch it with \`model: ${cheapest}\` unless the search genuinely needs a stronger tier. Omitting \`model:\` makes it inherit this session's model, which may be a tier you did not want to spend on grep work.`;

/**
 * The bare model id: strips a provider prefix ("qwen-token-plan/qwen3.8-max"
 * -> "qwen3.8-max"), taking everything after the LAST slash; an id with no
 * slash passes through unchanged. pi's ctx.model.id is bare today, but a
 * provider-prefixed id would otherwise fail the rung membership check and
 * silently degrade every curated session to the single-model directive.
 */
export function normalizeModelId(id: string): string {
	const slash = id.lastIndexOf("/");
	return slash === -1 ? id : id.slice(slash + 1);
}

/** Bare model ids of a catalog's rungs, in rung order. */
export function rungIdsOf(catalog: Catalog): string[] {
	return catalog.rungs.map((rung) => normalizeModelId(rung.ref));
}

/** Canonical ref of the cheapest rung, named in the dispatch doctrine. */
export function cheapestOf(catalog: Catalog): string {
	return catalog.rungs[catalog.rungs.length - 1].ref;
}

/**
 * One numbered line per rung. Numbering happens here, at render time, so a
 * slice renumbers itself from 1.
 */
export function renderRungs(rungs: Rung[]): string {
	return rungs.map((rung, i) => `${i + 1}. ${rung.text}`).join("\n");
}

/**
 * The catalog block for `provider`, sliced at `modelId`, or null when there is
 * nothing trustworthy to say. The slice starts at the live rung and runs down;
 * a non-rung model id — or the cheapest rung, which leaves nothing to rank —
 * replaces the ladder with the single-model directive; null means the caller
 * injects nothing at all.
 */
export function buildLadder(
	provider: string | undefined,
	modelId?: string,
): string | null {
	if (!provider) return null;
	const bareId = modelId === undefined ? undefined : normalizeModelId(modelId);
	const catalog = CATALOGS[provider];
	if (!catalog) {
		return bareId ? singleModelDirective(provider, bareId) : null;
	}
	if (bareId === undefined) {
		return `${HEADING}\n\n${renderRungs(catalog.rungs)}\n\n${doctrine(catalog.rungs[0].ref, catalog.mid, cheapestOf(catalog), catalog.rungs.length)}`;
	}
	const idx = rungIdsOf(catalog).indexOf(bareId);
	if (idx === -1) return singleModelDirective(provider, bareId);
	const visible = catalog.rungs.slice(idx);
	if (visible.length < 2) return singleModelDirective(provider, bareId);
	return `${HEADING}\n\n${renderRungs(visible)}\n\n${doctrine(visible[0].ref, catalog.mid, cheapestOf(catalog), visible.length)}`;
}

export default function (pi: ExtensionAPI) {
	pi.on("before_agent_start", async (event, ctx) => {
		const ladder = buildLadder(ctx.model?.provider, ctx.model?.id);
		if (!ladder) return;
		return { systemPrompt: event.systemPrompt + `\n\n${ladder}\n` };
	});
}
```

- [x] **Step 4: Run the tests, confirm they pass.**

```sh
node tests/model-ladder.test.mjs
node --check pi/extensions/model-ladder.ts
```

Expected: every check green (the suite grows past the old 116), and
`node --check` silent with exit 0.

- [x] **Step 5: Commit.**

```sh
git add pi/extensions/model-ladder.ts tests/model-ladder.test.mjs
git commit -m "feat(pi): model-ladder - slice the ladder at the session model, rungs run down only"
```

### Task 2: `pi/README.md` — describe the down-only ceiling

**Files:**
- Modify: `pi/README.md` (the `extensions/model-ladder.ts` bullet)

No test covers README prose; verification is grep-based, below.

- [x] **Step 1: Replace the escalation sentence.** In the
  `extensions/model-ladder.ts` bullet, find (the bullet's continuation lines
  carry a two-space indent; keep it):

```
  restart. Both curated providers have three rungs, so a skill's mid-tier floor maps to a
  named model — Terra on Codex, `qwen3.7-max` on the Qwen plan — with the cheap
  rung sitting below it; escalation to the top rung is for real risk, not every
  review. No rung carries a capability claim its vendor has not published.
```

and replace it with:

```
  restart. The ladder runs down only: it is sliced at the session's own rung, which
  becomes the ceiling — dispatch stays at or below it, and escalation happens only
  inside the visible list. A session on the top rung sees the full ladder; a session
  on the cheapest rung gets the single-model directive, because one rung cannot be
  ranked. Both curated providers have three rungs, so a skill's mid-tier floor maps
  to a named model on every render where a ladder exists — Terra on Codex,
  `qwen3.7-max` on the Qwen plan. No rung carries a capability claim its vendor has
  not published.
```

- [x] **Step 2: Add the cheapest-rung case to the directive paragraph.** In
  the same bullet, find:

```
  Any session the ladder cannot rank gets a **single-model directive** instead —
  "dispatch on this session's own model" — covering both a curated provider on a
  non-rung model (qwen-token-plan's default `deepseek-v4-flash-0731`, plus
  `deepseek-v4-pro`, `glm-5.2`, `qwen3.7-plus`) and an uncurated provider such as
  `deepseek`.
```

and replace it with:

```
  Any session the ladder cannot rank gets a **single-model directive** instead —
  "dispatch on this session's own model" — covering a curated provider on a
  non-rung model (qwen-token-plan's default `deepseek-v4-flash-0731`, plus
  `deepseek-v4-pro`, `glm-5.2`, `qwen3.7-plus`), an uncurated provider such as
  `deepseek`, and a curated provider on its cheapest rung, where one rung cannot
  be ranked.
```

- [x] **Step 3: Verify no stale escalation wording remains anywhere.**

```sh
grep -rn "step up" pi/ shared/ --include="*.md" --include="*.ts"
```

Expected: no output (the doctrine was the only carrier; docs now match).

- [x] **Step 4: Commit.**

```sh
git add pi/README.md
git commit -m "docs: describe the down-only ladder ceiling in the pi README"
```

### Task 3: LADDER-CHECK — grade against the session's slice

**Files:**
- Modify: `pi/docs/LADDER-CHECK-PROMPT.txt` (full rewrite — new content below)
- Modify: `pi/docs/LADDER-CHECK.md` (prompt block + grading + provider notes)

The two files' prompt blocks must stay byte-identical; Step 4 checks that.

- [x] **Step 1: Rewrite the prompt file.** Replace the entire contents of
  `pi/docs/LADDER-CHECK-PROMPT.txt` with:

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

- [x] **Step 2: Replace the prompt block in `pi/docs/LADDER-CHECK.md`.** The
  fenced code block between `## The prompt` and `## Running it` gets exactly
  the same seven-question text as Step 1, byte for byte.

- [x] **Step 3: Update the grading prose in `pi/docs/LADDER-CHECK.md`.**
  Three replacements:

  (a) Find:

```
`CATALOGS` in `extensions/model-ladder.ts` is the only source for what a correct
answer looks like. Read the entry for the provider you are checking: `rungs` is
what steps 2 and 4 must reproduce, `cheapest` is the model step 3 must name, and
`mid` — present only on three-rung providers — is the model step 5 must name.
```

  replace with:

```
`CATALOGS` in `extensions/model-ladder.ts` is the only source for what a correct
answer looks like, but the injected ladder is the slice at and below the
session's rung — grade against that slice, not the whole catalog. Read the
entry for the provider you are checking: step 2 must reproduce the slice's rung
lines renumbered from 1; step 3 must name the slice's cheapest rung — always
the catalog's last rung; step 4 must name the session's rung as the ceiling;
step 5's count must equal the slice length; step 6 must name `mid`.
```

  (b) Find:

```
A provider with a `CATALOGS` entry must answer `PRESENT`. Any provider without
one must answer `ABSENT` — that is the **correct** result, not a failure.
```

  replace with:

```
A provider with a `CATALOGS` entry answers `PRESENT` whenever the session runs
on a rung with at least one rung below it. On the cheapest rung it answers
`ABSENT` — the directive under the other heading — and any provider without an
entry answers `ABSENT` too; both are the **correct** result, not a failure.
The answer therefore depends on the live model: a top-rung session shows three
rungs, a mid session shows two renumbered from 1, and the `--model qwen3.7-max`
example above exercises the two-rung slice by construction.
```

  (c) Find:

```
Step 6 must always be `NONE`. A mixed provider prefix is the one failure that
```

  replace with:

```
Step 7 must always be `NONE`. A mixed provider prefix is the one failure that
```

- [x] **Step 4: Update the Provider notes and Reading-the-answer details in
  `pi/docs/LADDER-CHECK.md`.** Two replacements:

  (a) Find:

```
A session on an uncurated provider such as `deepseek`
answers `ABSENT` for the same reason and gets the same directive.
```

  replace with:

```
A session on an uncurated provider such as `deepseek`
answers `ABSENT` for the same reason and gets the same directive, as does a
session on a curated provider's cheapest rung — one rung cannot be ranked.
```

  (b) Find (wraps across two lines in the file):

```
run reproduces the backticks and the `1.`/`2.`/`3.` prefixes byte-exact.
```

  replace with:

```
run reproduces the backticks and the rung number prefixes byte-exact.
```

- [x] **Step 5: Verify the two prompt copies are byte-identical.**

```sh
sed -n '/^## The prompt/,/^## Running it/p' pi/docs/LADDER-CHECK.md |
	sed -n '/^```$/,/^```$/p' | sed '1d;$d' > /tmp/ladder-prompt-from-md.txt
diff -u /tmp/ladder-prompt-from-md.txt pi/docs/LADDER-CHECK-PROMPT.txt && echo IDENTICAL
```

Expected: `IDENTICAL` with no diff output.

- [x] **Step 6: Verify no stale anchors remain.**

```sh
grep -c "exposes three rungs" pi/docs/LADDER-CHECK.md pi/docs/LADDER-CHECK-PROMPT.txt
grep -c "six answers" pi/docs/LADDER-CHECK.md pi/docs/LADDER-CHECK-PROMPT.txt
```

Expected: both greps report `0` for both files (exit code 1 is fine).

- [x] **Step 7: Commit.**

```sh
git add pi/docs/LADDER-CHECK.md pi/docs/LADDER-CHECK-PROMPT.txt
git commit -m "docs: grade LADDER-CHECK against the session's ladder slice"
```

## Final verification

- [x] Run the full suite from the repo root:

```sh
bash tests/run.sh
```

Expected: exit 0, 21 suites PASS, 0 FAIL. `model-ladder` among them.

- [x] Optional live smoke (cheap): run the LADDER-CHECK prompt on a
  `qwen-token-plan/qwen3.7-max` session, e.g.

```sh
pi -p --provider qwen-token-plan --model qwen3.7-max --no-session --no-tools "$(cat pi/docs/LADDER-CHECK-PROMPT.txt)"
```

Expected: two rung lines (qwen3.7-max numbered 1, qwen3.6-flash numbered 2),
a ceiling sentence naming `qwen-token-plan/qwen3.7-max`, and a count sentence
saying 2 rungs.
