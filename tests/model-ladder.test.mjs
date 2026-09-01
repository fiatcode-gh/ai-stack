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
check(
	"ollama mid ref is the ceiling",
	CATALOGS["ollama-cloud"]?.mid === "ollama-cloud/glm-5.3",
);
check(
	"ollama cheapest is flash",
	CATALOGS["ollama-cloud"] &&
		cheapestOf(CATALOGS["ollama-cloud"]) === "ollama-cloud/glm-5.3-flash",
);

// A floor session has nothing below it, so it gets the directive. The hidden
// top rung is why the whole-token matching above exists: `ollama-cloud/glm-5.3`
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
					namesRef(render, ref),
				);
			} else {
				check(
					`${provider}: rung ${j} hidden under ceiling ${i}`,
					!namesRef(render, bare) && !namesRef(render, ref),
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
	!uncurated.includes("gpt-5.6"),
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
// id (`openai-codex/gpt-5.6-sol`) must not silently degrade every curated
// session to the single-model directive — the rung refs are matched on bare
// ids, so the incoming id is normalized before the membership check.
check(
	"normalizeModelId strips a provider prefix",
	normalizeModelId("openai-codex/gpt-5.6-sol") === "gpt-5.6-sol",
);
check(
	"normalizeModelId keeps a bare id unchanged",
	normalizeModelId("gpt-5.6-sol") === "gpt-5.6-sol",
);
check(
	"normalizeModelId strips up to the LAST slash",
	normalizeModelId("a/b/gpt-5.6-sol") === "gpt-5.6-sol",
);
check(
	"prefixed codex top id still gets the full ladder",
	buildLadder("openai-codex", "openai-codex/gpt-5.6-sol").includes(
		"This ladder lists 3 rungs, strongest first",
	),
);
check(
	"prefixed codex mid id gets the sliced ladder",
	buildLadder("openai-codex", "openai-codex/gpt-5.6-terra").includes(
		"This ladder lists 2 rungs, strongest first",
	),
);
check(
	"prefixed codex cheapest id gets the directive",
	buildLadder("openai-codex", "openai-codex/gpt-5.6-luna").includes(
		"single-model session",
	),
);
check(
	"prefixed NON-rung id still gets the directive",
	buildLadder("openai-codex", "openai-codex/gpt-5.6-spark").includes(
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
	renderRungs(CATALOGS["openai-codex"].rungs).startsWith(
		"1. `openai-codex/gpt-5.6-sol` —",
	),
);
check(
	"renderRungs renumbers a slice from 1",
	renderRungs(CATALOGS["openai-codex"].rungs.slice(1)).startsWith(
		"1. `openai-codex/gpt-5.6-terra` —",
	),
);

// TTC-2. The no-model-id path renders the FULL ladder, ceiling at the top rung.
// Previously asserted for openai-codex alone; generic over CATALOGS here, so a
// new catalog inherits the coverage instead of needing its own test.
for (const [provider, catalog] of Object.entries(CATALOGS)) {
	const full = buildLadder(provider);
	// Pin the numbered LINE, not just the ref: the doctrine's Explore sentence
	// names the cheapest ref too, so a bare ref search passes even when the rung
	// line is gone. Verified — that weaker form was a no-op.
	check(
		`${provider}: undefined model id renders every rung line`,
		catalog.rungs.every((rung, i) => full.includes(`\n${i + 1}. ${rung.text}`)),
	);
	check(
		`${provider}: undefined model id counts every rung`,
		full.includes(
			`This ladder lists ${catalog.rungs.length} rungs, strongest first`,
		),
	);
	check(
		`${provider}: undefined model id names the top rung as ceiling`,
		full.includes(
			`The top rung of this list — \`${catalog.rungs[0].ref}\` — is the ceiling`,
		),
	);
}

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
// CDH-1. Max effort is banned by standing rule — models hallucinate and drift
// there — and pi's `xhigh` resolves to wire `max`. The union type makes both
// unrepresentable; this loop is the runtime backstop for any future catalog.
for (const [provider, catalog] of Object.entries(CATALOGS)) {
	if (!catalog.effortLadder) continue;
	check(
		`${provider}: effort ladder names no banned level`,
		!["xhigh", "max"].includes(catalog.effortLadder.bulk) &&
			!["xhigh", "max"].includes(catalog.effortLadder.review),
	);
}

check(
	"CATALOGS is exactly {ollama-cloud, openai-codex} — update deliberately when auth changes",
	Object.keys(CATALOGS).sort().join(",") === "ollama-cloud,openai-codex",
);

// `mid` is required on every catalog. A three-rung catalog points it at the
// middle rung; a two-rung one points it at the CEILING — the adaptation the
// module header prescribes, and what `ollama-cloud` does. What stays forbidden
// is inventing a middle model the provider does not have. These guards pin that
// every catalog declares a `mid`, and that no render claims a rung count it
// does not have.
for (const [provider, catalog] of Object.entries(CATALOGS)) {
	check(
		`${provider}: defines mid`,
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

const nonRungRun = await runHandler({
	provider: "openai-codex",
	id: "gpt-5.6-spark",
});
check(
	"composed non-rung session injects the directive",
	nonRungRun.result.systemPrompt.includes("single-model session"),
);
check(
	"composed non-rung session injects no ladder",
	!nonRungRun.result.systemPrompt.includes("gpt-5.6-sol"),
);

const rungRun = await runHandler({
	provider: "openai-codex",
	id: "gpt-5.6-sol",
});
check(
	"composed top-rung session injects the full ladder",
	rungRun.result.systemPrompt.includes("`openai-codex/gpt-5.6-sol`") &&
		rungRun.result.systemPrompt.includes(
			"This ladder lists 3 rungs, strongest first",
		),
);
check(
	"mid-session switch swaps the injection",
	nonRungRun.result.systemPrompt !== rungRun.result.systemPrompt,
);

const midRun = await runHandler({
	provider: "openai-codex",
	id: "gpt-5.6-terra",
});
check(
	"composed mid session injects the sliced ladder",
	midRun.result.systemPrompt.includes("`openai-codex/gpt-5.6-terra`") &&
		midRun.result.systemPrompt.includes(
			"This ladder lists 2 rungs, strongest first",
		),
);
check(
	"composed mid session hides the top rung",
	!midRun.result.systemPrompt.includes("gpt-5.6-sol"),
);

const cheapRun = await runHandler({
	provider: "openai-codex",
	id: "gpt-5.6-luna",
});
check(
	"composed cheapest session injects the directive",
	cheapRun.result.systemPrompt.includes("single-model session") &&
		!cheapRun.result.systemPrompt.includes("gpt-5.6-sol") &&
		!cheapRun.result.systemPrompt.includes("gpt-5.6-terra"),
);

const prefixedRungRun = await runHandler({
	provider: "openai-codex",
	id: "openai-codex/gpt-5.6-sol",
});
check(
	"composed prefixed rung id injects the ladder, not the directive",
	prefixedRungRun.result.systemPrompt.includes("`openai-codex/gpt-5.6-sol`") &&
		!prefixedRungRun.result.systemPrompt.includes("single-model session"),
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
	!uncuratedRun.result.systemPrompt.includes("gpt-5.6-sol"),
);

const uncuratedNoIdRun = await runHandler({ provider: "deepseek" });
check(
	"composed uncurated session with no model id injects nothing",
	uncuratedNoIdRun.result === undefined,
);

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

// The optional field must change nothing for a catalog that omits it. The
// shape is restated here on purpose — that is what makes this a pin.
const plainDirective = (p, m) =>
	`# Models on this harness (single-model session)\n\nThis session runs on \`${p}/${m}\`. Dispatch subagents on this session's model — pass \`model: ${p}/${m}\` on every dispatch. The model ladder does not apply to this session; this provider's other models are selectable via /model but not used for dispatch.`;

// TTC-1. The confinement contract: effort renders at the cheapest-rung call
// site ONLY. `kimi-k3` is entitled on this provider but unranked here, so its
// tier is unknown and the directive must stay plain. The openai-codex non-rung
// test cannot prove this — that catalog declares no effortLadder at all.
const ollamaNonRung = buildLadder("ollama-cloud", "kimi-k3");
check(
	"ollama non-rung model gets the plain directive",
	ollamaNonRung.includes("single-model session"),
);
check(
	"ollama non-rung model gets no effort ladder",
	!ollamaNonRung.includes("reasoning effort"),
);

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

check(
	"openai-codex rung refs stay byte-identical",
	JSON.stringify(CATALOGS["openai-codex"].rungs.map((r) => r.ref)) ===
		JSON.stringify([
			"openai-codex/gpt-5.6-sol",
			"openai-codex/gpt-5.6-terra",
			"openai-codex/gpt-5.6-luna",
		]),
);
check(
	"openai-codex rung texts stay byte-identical",
	JSON.stringify(CATALOGS["openai-codex"].rungs.map((r) => r.text)) ===
		JSON.stringify([
			"`openai-codex/gpt-5.6-sol` — flagship, strongest capability for complex coding, computer use, research, and cybersecurity. Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work.",
			"`openai-codex/gpt-5.6-terra` — balanced model for everyday work, competitive with GPT-5.5 at lower cost. Use for ordinary review and prose-driven implementation.",
			"`openai-codex/gpt-5.6-luna` — fastest and lowest-cost GPT-5.6 model for clear, repeatable work. Use for bulk implementation and mechanical work.",
		]),
);

// Single-model directive: a session whose live model is not one of the
// provider's rungs gets the directive instead of the ladder. A session on the
// CHEAPEST rung gets the same directive — one rung cannot be ranked.
const directive = buildLadder("openai-codex", "gpt-5.6-spark");
check(
	"non-rung model gets the single-model directive",
	directive.includes("single-model session"),
);
check(
	"directive names the session model",
	directive.includes("`openai-codex/gpt-5.6-spark`"),
);
check(
	"directive says pass the session model on every dispatch",
	directive.includes(
		"pass `model: openai-codex/gpt-5.6-spark` on every dispatch",
	),
);
check(
	"directive contains no rung id",
	!namesRef(directive, "gpt-5.6-sol") &&
		!namesRef(directive, "gpt-5.6-terra") &&
		!namesRef(directive, "gpt-5.6-luna"),
);
check(
	"directive contains no doctrine phrase",
	!directive.includes("cheapest rung on this list") &&
		!directive.includes("mid-tier floor"),
);
check(
	"the cheapest rung gets the single-model directive",
	buildLadder("openai-codex", "gpt-5.6-luna").includes("single-model session"),
);
check(
	"cheapest-rung directive names the cheapest rung",
	buildLadder("openai-codex", "gpt-5.6-luna").includes(
		"`openai-codex/gpt-5.6-luna`",
	),
);
check(
	"the mid rung gets a sliced ladder, not the directive",
	buildLadder("openai-codex", "gpt-5.6-terra").includes(
		"This ladder lists 2 rungs, strongest first",
	),
);
check(
	"a top-rung model still gets the ladder",
	buildLadder("openai-codex", "gpt-5.6-sol").includes(
		"`openai-codex/gpt-5.6-sol`",
	),
);
check(
	"a missing model id still gets the ladder",
	buildLadder("openai-codex").includes("gpt-5.6-sol"),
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
// named zai and minimax only, so codex was never checked against the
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
	// it left with zai. No catalog here may name another vendor's model. Do not
	// restore it from recall.
	check(
		`${provider}: claims no Sonnet-class capability`,
		!ladder.includes("Sonnet"),
	);
}

// The example settings must not advertise a thinking level that resolves to the
// provider's maximum. `xhigh` maps to wire `max` on ollama-cloud's GLM models
// (their thinkingLevelMap carries {xhigh: "max"}), and max effort is banned by
// standing rule — models hallucinate and drift there. This lives in the ladder
// suite because the effort axis and the ladder are one feature.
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

// Prose guards. The header must record WHY this provider cannot be sorted by
// cost and why a third rung was rejected, so the next session does not redo
// either piece of work. The README must name both rungs.
const ladderSrc = readFileSync(
	path.join(here, "..", "pi", "extensions", "model-ladder.ts"),
	"utf8",
);
check(
	"header records the request-count quota",
	ladderSrc.includes("REQUEST COUNTS"),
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
check(
	"header no longer claims the directive is identical in every case",
	ladderSrc.includes(
		"identical unless the catalog supplies an `effortLadder`",
	),
);
check(
	"effort levels are a union type, not a bare string",
	ladderSrc.includes("bulk: DispatchEffort; review: DispatchEffort"),
);
// CDH-2. The shared heading and the Explore clause both framed the ladder as a
// COST ordering. That is false on ollama-cloud, whose quota is a flat request
// count, and the header records it is not the quota ladder on openai-codex
// either. The ordering is capability; "cheapest" survives only as this module's
// positional word for the last rung, which the doctrine defines by position.
const anyLadder = buildLadder("ollama-cloud");
check(
	"ladder heading makes no cost claim",
	!anyLadder.includes("most expensive"),
);
check(
	"Explore clause makes no spend claim",
	!anyLadder.includes("spend on grep work"),
);
// LADDER-CHECK.md pastes the heading into a live-injection prompt, so a heading
// change that skips the doc turns that check into a permanent false ABSENT.
const liveHeading = buildLadder("openai-codex").split("\n")[0];
const ladderCheckDoc = readFileSync(
	path.join(here, "..", "pi", "docs", "LADDER-CHECK.md"),
	"utf8",
);
check(
	"LADDER-CHECK quotes the live ladder heading verbatim",
	ladderCheckDoc.includes(liveHeading),
);
const piReadme = readFileSync(path.join(here, "..", "pi", "README.md"), "utf8");
check(
	"README names both ollama rungs",
	piReadme.includes("glm-5.3-flash") && piReadme.includes("glm-5.3"),
);
check(
	"README records the effort axis",
	piReadme.includes("reasoning-effort ladder"),
);

console.log(`\n${n - fails}/${n} passed`);
if (fails > 0) process.exit(1);
