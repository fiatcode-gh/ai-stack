// Tests for pi/extensions/model-ladder.ts. Dependency-free: Node's native TS
// type-stripping loads the .ts directly (only import type is erased).
// Run: node tests/model-ladder.test.mjs
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import modelLadder, { CATALOGS, buildLadder } from "../pi/extensions/model-ladder.ts";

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
const exploreSrc = readFileSync(path.join(here, "../pi/agents/Explore.md"), "utf8");
const exploreLines = exploreSrc.split("\n");
const fmEnd = exploreLines.indexOf("---", 1);
check("Explore.md opens with frontmatter", exploreLines[0] === "---");
check("Explore.md frontmatter is terminated", fmEnd > 0);
// Comment lines are real YAML comments (pi parses frontmatter with the `yaml`
// package), so they are not keys and are filtered out here.
const exploreKeys = exploreLines
	.slice(1, fmEnd)
	.map((l) => l.trim())
	.filter((l) => l !== "" && !l.startsWith("#"));

check("Explore.md declares no model", !exploreKeys.some((l) => l.startsWith("model:")));
check("Explore.md keeps its description", exploreKeys.some((l) => l.startsWith("description:")));
check("Explore.md keeps its read-only tool list", exploreKeys.some((l) => l.startsWith("tools:")));
check("Explore.md keeps prompt_mode: replace", exploreKeys.some((l) => l === "prompt_mode: replace"));
check("Explore.md explains the missing model", exploreSrc.includes("No `model:` here, on purpose"));

console.log(`\n${n - fails}/${n} passed`);
if (fails > 0) process.exit(1);
