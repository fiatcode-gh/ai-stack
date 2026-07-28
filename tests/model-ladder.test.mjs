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

// buildLadder — minimax
const mmx = buildLadder("minimax");
check("minimax lists M3", mmx.includes("`minimax/MiniMax-M3`"));
check("minimax lists M2.7", mmx.includes("`minimax/MiniMax-M2.7`"));
check("minimax doctrine names the cheap tier for Explore", mmx.includes("model: minimax/MiniMax-M2.7"));
check("minimax names no zai model", !mmx.includes("zai/"));
check("minimax ranks strongest before cheapest", mmx.indexOf("MiniMax-M3") < mmx.indexOf("MiniMax-M2.7"));

// buildLadder — an uncurated provider must inject nothing rather than name
// models the session cannot spend on.
check("undefined provider -> null", buildLadder(undefined) === null);
check("empty provider -> null", buildLadder("") === null);
check("openrouter -> null", buildLadder("openrouter") === null);
check("anthropic -> null", buildLadder("anthropic") === null);

// CATALOGS internal consistency
for (const [provider, catalog] of Object.entries(CATALOGS)) {
	check(`${provider}: cheapest ref appears in its own rungs`, catalog.rungs.includes(catalog.cheapest));
}
check(
	"CATALOGS is exactly {minimax, zai} — update deliberately when auth changes",
	Object.keys(CATALOGS).sort().join(",") === "minimax,zai",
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

// The ladder's two rungs vs. superpowers' three tiers. SKILL.md floors
// reviewers and prose-driven implementers at "mid", which a two-rung ladder
// cannot name, so the doctrine resolves it explicitly. The resolution is
// STRUCTURAL — nothing sits below the cheap rung — precisely so it needs no
// capability claim about either provider's cheap model.
for (const [provider, ladder] of [["zai", zai], ["minimax", mmx]]) {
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
