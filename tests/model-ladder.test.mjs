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
	buildLadder("openrouter", "some-model").includes("`openrouter/some-model`"),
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
		check(`${provider}: names no ${other} model`, !ladder.includes(`${other}/`));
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
		ladder.includes("is the ceiling: dispatch on it or below it, never above it"),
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
