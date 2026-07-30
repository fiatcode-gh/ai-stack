// Tests for pi/extensions/model-ladder.ts. Dependency-free: Node's native TS
// type-stripping loads the .ts directly (only import type is erased).
// Run: node tests/model-ladder.test.mjs
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import modelLadder, { CATALOGS, buildLadder } from "../pi/extensions/model-ladder.ts";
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

// buildLadder — zai
const zai = buildLadder("zai");
check("zai lists glm-5.2", zai.includes("`zai/glm-5.2`"));
check("zai lists glm-4.7", zai.includes("`zai/glm-4.7`"));
check("zai doctrine names the cheap tier for Explore", zai.includes("model: zai/glm-4.7"));
check("zai names no minimax model", !zai.includes("minimax/"));
check("zai ranks strongest before cheapest", zai.indexOf("zai/glm-5.2") < zai.indexOf("zai/glm-4.7"));

// buildLadder — openai-codex
const codex = buildLadder("openai-codex");
check("codex lists GPT-5.6 Sol", codex.includes("`openai-codex/gpt-5.6-sol`"));
check("codex lists GPT-5.6 Terra", codex.includes("`openai-codex/gpt-5.6-terra`"));
check("codex lists GPT-5.6 Luna", codex.includes("`openai-codex/gpt-5.6-luna`"));
check("codex doctrine names Luna for Explore", codex.includes("model: openai-codex/gpt-5.6-luna"));
check("codex ranks Sol, Terra, Luna", codex.indexOf("gpt-5.6-sol") < codex.indexOf("gpt-5.6-terra") && codex.indexOf("gpt-5.6-terra") < codex.indexOf("gpt-5.6-luna"));
check("codex mid ref is Terra", CATALOGS["openai-codex"].mid === "openai-codex/gpt-5.6-terra");
check("codex cheapest ref is Luna", CATALOGS["openai-codex"].cheapest === "openai-codex/gpt-5.6-luna");
check("codex doctrine maps its mid-tier floor to Terra", codex.includes("mid-tier floor maps to `openai-codex/gpt-5.6-terra`"));
check("codex doctrine qualifies escalation to Sol by real risk", codex.includes("step up to the top rung when the diff or the decision carries real risk, not for every review"));
check("codex names no GLM or MiniMax model", !codex.includes("zai/") && !codex.includes("minimax/"));
check("codex excludes legacy and Spark models", !codex.includes("gpt-5.3-codex-spark") && !codex.includes("gpt-5.4") && !codex.includes("gpt-5.5"));

// buildLadder — minimax
const mmx = buildLadder("minimax");
check("minimax lists M3", mmx.includes("`minimax/MiniMax-M3`"));
check("minimax lists M2.7", mmx.includes("`minimax/MiniMax-M2.7`"));
check("minimax doctrine names the cheap tier for Explore", mmx.includes("model: minimax/MiniMax-M2.7"));
check("minimax names no zai model", !mmx.includes("zai/"));
check("minimax ranks strongest before cheapest", mmx.indexOf("MiniMax-M3") < mmx.indexOf("MiniMax-M2.7"));

// buildLadder — qwen-token-plan. Three rungs, so this render takes the same
// `mid` doctrine branch as openai-codex.
const qwen = buildLadder("qwen-token-plan");
check("qwen lists qwen3.8-max-preview", qwen.includes("`qwen-token-plan/qwen3.8-max-preview`"));
check("qwen lists qwen3.7-max", qwen.includes("`qwen-token-plan/qwen3.7-max`"));
check("qwen lists qwen3.6-flash", qwen.includes("`qwen-token-plan/qwen3.6-flash`"));
check("qwen doctrine names the cheap tier for Explore", qwen.includes("model: qwen-token-plan/qwen3.6-flash"));
check(
	"qwen ranks 3.8-max-preview, 3.7-max, 3.6-flash",
	qwen.indexOf("qwen3.8-max-preview") < qwen.indexOf("qwen3.7-max") &&
		qwen.indexOf("qwen3.7-max") < qwen.indexOf("qwen3.6-flash"),
);
check("qwen mid ref is qwen3.7-max", CATALOGS["qwen-token-plan"].mid === "qwen-token-plan/qwen3.7-max");
check("qwen cheapest ref is qwen3.6-flash", CATALOGS["qwen-token-plan"].cheapest === "qwen-token-plan/qwen3.6-flash");
check("qwen doctrine maps its mid-tier floor to qwen3.7-max", qwen.includes("mid-tier floor maps to `qwen-token-plan/qwen3.7-max`"));
check("qwen retains the three-rung doctrine", qwen.includes("This harness exposes three rungs"));
check("qwen doctrine qualifies escalation by real risk", qwen.includes("step up to the top rung when the diff or the decision carries real risk, not for every review"));
check("qwen doctrine reads the floor as not a ceiling", qwen.includes("not a ceiling"));

// buildLadder — an uncurated provider must inject nothing rather than name
// models the session cannot spend on.
check("undefined provider -> null", buildLadder(undefined) === null);
check("empty provider -> null", buildLadder("") === null);
check("openrouter -> null", buildLadder("openrouter") === null);
check("anthropic -> null", buildLadder("anthropic") === null);

// CATALOGS internal consistency
for (const [provider, catalog] of Object.entries(CATALOGS)) {
	check(`${provider}: cheapest ref appears in its own rungs`, catalog.rungs.includes(catalog.cheapest));
	if (catalog.mid) {
		check(`${provider}: mid ref appears in its own rungs`, catalog.rungs.includes(catalog.mid));
	}
}
check(
	"CATALOGS is exactly {minimax, openai-codex, qwen-token-plan, zai} — update deliberately when auth changes",
	Object.keys(CATALOGS).sort().join(",") === "minimax,openai-codex,qwen-token-plan,zai",
);

// Composed path. The statusline once shipped with green unit tests and a
// broken assembled path, so the wiring is driven directly here: a fake `pi`
// captures the registered handler, which is then invoked with a synthetic
// event and ctx.
async function runHandler(provider) {
	let handler = null;
	let registeredEvent = null;
	modelLadder({
		on: (event, fn) => {
			registeredEvent = event;
			handler = fn;
		},
	});
	const event = { type: "before_agent_start", systemPrompt: "BASE PROMPT" };
	const ctx = { model: provider === undefined ? undefined : { provider } };
	return { registeredEvent, result: await handler(event, ctx) };
}

const zaiRun = await runHandler("zai");
check("handler registers on before_agent_start", zaiRun.registeredEvent === "before_agent_start");
check("composed zai preserves the original prompt", zaiRun.result.systemPrompt.startsWith("BASE PROMPT"));
check("composed zai appends the GLM catalog", zaiRun.result.systemPrompt.includes("`zai/glm-5.2`"));

const mmxRun = await runHandler("minimax");
check("composed minimax appends the MiniMax catalog", mmxRun.result.systemPrompt.includes("`minimax/MiniMax-M3`"));
check("composed minimax appends no GLM catalog", !mmxRun.result.systemPrompt.includes("glm-5.2"));

const codexRun = await runHandler("openai-codex");
check("composed codex appends the Sol catalog", codexRun.result.systemPrompt.includes("`openai-codex/gpt-5.6-sol`"));
check("composed codex appends no GLM catalog", !codexRun.result.systemPrompt.includes("glm-5.2"));

const qwenRun = await runHandler("qwen-token-plan");
check("composed qwen appends the Qwen catalog", qwenRun.result.systemPrompt.includes("`qwen-token-plan/qwen3.8-max-preview`"));
check("composed qwen appends no GLM catalog", !qwenRun.result.systemPrompt.includes("glm-5.2"));

check(
	"minimax rungs stay byte-identical",
	CATALOGS.minimax.rungs === [
		"1. `minimax/MiniMax-M3` — strongest reasoning. Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work.",
		"2. `minimax/MiniMax-M2.7` — cheap and fast. Use for bulk implementation and mechanical work.",
	].join("\n"),
);
check(
	"zai rungs stay byte-identical",
	CATALOGS.zai.rungs === [
		"1. `zai/glm-5.2` — strongest reasoning. Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work. Costs 2–3× the plan quota of `zai/glm-4.7` (3× during peak hours, 14:00–18:00 UTC+8; 2× off-peak).",
		"2. `zai/glm-4.7` — cheap and fast, 1× plan quota; comparable to Claude Sonnet and Z.ai's own recommendation for routine development. Use for bulk implementation and mechanical work.",
	].join("\n"),
);
check(
	"qwen-token-plan rungs stay byte-identical",
	CATALOGS["qwen-token-plan"].rungs === [
		"1. `qwen-token-plan/qwen3.8-max-preview` — strongest: newest generation and the `max` tier. Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work. Thinking cannot be disabled on this model.",
		"2. `qwen-token-plan/qwen3.7-max` — the `max` tier of the previous generation. Use for ordinary review and prose-driven implementation.",
		"3. `qwen-token-plan/qwen3.6-flash` — the `flash` tier: cheap and fast. Use for bulk implementation and mechanical work.",
	].join("\n"),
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

// Entitled but deliberately excluded: glm-5.2 is the zai top rung (two quota
// pools, one model name) and deepseek-v4-pro cannot be ranked from any source.
check("qwen omits glm-5.2 despite entitlement", !qwen.includes("glm-5.2"));
check("qwen omits deepseek-v4-pro despite entitlement", !qwen.includes("deepseek-v4-pro"));

// Cross-provider isolation, both directions.
check("qwen names no zai model", !qwen.includes("zai/"));
check("qwen names no minimax model", !qwen.includes("minimax/"));
check("qwen names no codex model", !qwen.includes("openai-codex/"));
for (const [provider, ladder] of [["zai", zai], ["minimax", mmx], ["openai-codex", codex]]) {
	check(`${provider}: names no qwen-token-plan model`, !ladder.includes("qwen-token-plan/"));
}

// Sourced claims only, mirroring the minimax rule. Qwen publishes generation and
// tier naming, not a capability class or a comparison to another vendor's model.
check("qwen claims no Sonnet-class capability", !qwen.includes("Sonnet"));
check("qwen claims no mid-tier capability class", !qwen.includes("mid-tier model"));
check("qwen top rung does not claim review categorically", !qwen.includes("Use for review,"));
check("qwen top rung qualifies review by risk", qwen.includes("high-risk review"));

// The console's promotional badges on qwen3.8-max-preview are explicitly
// limited-time. A credit-cost claim injected into every system prompt would go
// stale silently, so the rungs must carry none of it — the module comment and
// pi/README.md hold it instead, where a human reads it.
check(
	"qwen encodes no limited-time credit pricing",
	!qwen.includes("Boost") && !qwen.includes("10x") && !qwen.includes("20%") && !qwen.includes("discount"),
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
check("Explore.md keeps prompt_mode: replace", exploreKeys.some((l) => l === "prompt_mode: replace"));
check("Explore.md explains the missing model", exploreSrc.includes("No `model:` here, on purpose"));

// MiniMax and Z.ai have two rungs while superpowers has three tiers. SKILL.md
// floors reviewers and prose-driven implementers at "mid", which these ladders
// cannot name, so their rendered doctrine resolves it structurally — nothing
// sits below the cheap rung — with no capability claim about either cheap model.
for (const [provider, ladder] of [["zai", zai], ["minimax", mmx]]) {
	check(`${provider}: complete rendered ladder retains the two-rung doctrine`, buildLadder(provider).includes("This harness exposes two rungs, not three"));
	check(`${provider}: doctrine names the two-rung shape`, ladder.includes("two rungs, not three"));
	check(`${provider}: doctrine resolves a mid-tier floor`, ladder.includes("mid-tier floor"));
	check(
		`${provider}: doctrine says the cheap rung satisfies the floor`,
		ladder.includes("nothing on this list sits below it"),
	);
	check(`${provider}: doctrine reads the floor as not a ceiling`, ladder.includes("not a ceiling"));
	// Negative guard pinning the STRUCTURAL framing. Two earlier drafts of this
	// clause asserted the cheap rung "is a mid-tier model" and were rejected: on
	// the minimax render that is an unsourced capability claim about
	// MiniMax-M2.7. Every substring assertion above passed on those drafts too,
	// so only this one distinguishes them.
	check(`${provider}: doctrine claims no mid-tier capability class`, !ladder.includes("mid-tier model"));
}

// Sourced claims only. Z.ai publishes glm-4.7 as Sonnet-comparable; there is no
// published positioning for MiniMax-M2.7, so the minimax rungs must not assert
// a capability class. See the module header: do not "correct" this from recall.
check("zai cheap rung carries the sourced Sonnet comparison", zai.includes("comparable to Claude Sonnet"));
check("minimax claims no Sonnet-class capability", !mmx.includes("Sonnet"));
check("minimax rungs stay unchanged", mmx.includes("2. `minimax/MiniMax-M2.7` — cheap and fast. Use for bulk implementation and mechanical work."));

// No rung may pair review with the top rung categorically. The doctrine's floor
// clause says not to escalate every review, so a rung description that lists
// bare "review" among the strong rung's uses contradicts it — the last such
// pairing in this text, and the one a model reads first.
for (const [provider, ladder] of [["zai", zai], ["minimax", mmx]]) {
	check(`${provider}: top rung does not claim review categorically`, !ladder.includes("Use for review,"));
	check(`${provider}: top rung qualifies review by risk`, ladder.includes("high-risk review"));
}

console.log(`\n${n - fails}/${n} passed`);
if (fails > 0) process.exit(1);
