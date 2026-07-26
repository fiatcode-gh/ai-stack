// Tests for opencode/plugin/ai-memory.ts — the OpenCode adapter's hook
// contract. Verifies the plugin registers on the system-prompt transform hook
// and injects the project-scoped block, degrading to a no-op when the graph is
// absent. Slicing itself is covered by ai-memory.test.mjs.
// Run: node tests/opencode-plugin.test.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AiMemoryPlugin } from "../opencode/plugin/ai-memory.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const graph = path.join(here, "fixtures/graph");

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

const HOOK = "experimental.chat.system.transform";

/**
 * Run the plugin's hook against a fresh system array, as OpenCode would, with
 * `env` applied to process.env for the duration (the plugin reads the ambient
 * environment, same as the pi extension and the shell hook).
 */
async function transform(env, directory = here) {
	const saved = { WEFT_GRAPH: process.env.WEFT_GRAPH, WEFT_PROJECT: process.env.WEFT_PROJECT };
	delete process.env.WEFT_GRAPH;
	delete process.env.WEFT_PROJECT;
	Object.assign(process.env, env);
	try {
		const hooks = await AiMemoryPlugin({ directory, worktree: directory });
		const output = { system: ["base prompt"] };
		await hooks[HOOK]({ sessionID: "ses_test", model: {} }, output);
		return output.system;
	} finally {
		for (const [k, v] of Object.entries(saved)) {
			if (v === undefined) delete process.env[k];
			else process.env[k] = v;
		}
	}
}

const hooks = await AiMemoryPlugin({ directory: here, worktree: here });
check("registers the system-transform hook", typeof hooks[HOOK] === "function");

let system = await transform({ WEFT_GRAPH: graph, WEFT_PROJECT: "weft" });
check("keeps the existing system prompt", system[0] === "base prompt");
check("appends exactly one block", system.length === 2);
check("injects the hub header", system[1].startsWith("# Stored AI memory"));
check("injects global memory", system[1].includes("GLOBAL_MARK"));
check("injects the scoped project", system[1].includes("WEFT_MARK"));
check("withholds other projects", !system[1].includes("FRUIT_MARK"));

system = await transform({ WEFT_GRAPH: graph, WEFT_PROJECT: "Fruit Tracker" });
check("honours the WEFT_PROJECT override", system[1].includes("FRUIT_MARK"));

system = await transform({});
check("no-op when WEFT_GRAPH unset", system.length === 1);

system = await transform({ WEFT_GRAPH: path.join(here, "fixtures/nonesuch") });
check("no-op when hub missing", system.length === 1);

console.log("");
if (fails === 0) console.log(`PASS — ${n} checks green`);
else {
	console.log(`FAILED — ${fails} check(s) red`);
	process.exit(1);
}
