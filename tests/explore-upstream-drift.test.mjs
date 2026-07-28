// Guards pi/agents/Explore.md against drift from the built-in it replaces.
//
// registerAgents does whole-object replacement with no field merge
// (agent-types.ts:40-54), so our override freezes upstream's description, tools
// and prompt at the version they were copied from. This compares them against
// the installed package and fails on any difference.
//
// It also asserts upstream STILL PINS a model. That is the assertion that earns
// this file: if upstream drops or repoints the pin, our override stops being a
// fix and becomes pure liability, and every comment justifying it becomes wrong.
//
// Dependency-free, and skips cleanly when the package is not on disk so a fresh
// clone on another machine still passes.
// Run: node tests/explore-upstream-drift.test.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readAgentMd } from "./helpers/agent-md.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const agentDir = process.env.PI_CODING_AGENT_DIR || path.join(os.homedir(), ".pi", "agent");
const upstreamPath = path.join(
	agentDir, "npm", "node_modules", "@tintinweb", "pi-subagents", "dist", "default-agents.js",
);

if (!fs.existsSync(upstreamPath)) {
	console.log("SKIP - @tintinweb/pi-subagents not installed; nothing to diff against");
	console.log(`       looked for ${upstreamPath}`);
	console.log("       (set PI_CODING_AGENT_DIR to point at a pi agent dir)");
	process.exit(0);
}

let n = 0;
let fails = 0;
function check(name, cond, detail) {
	n++;
	if (cond) console.log(`ok   - ${name}`);
	else {
		fails++;
		console.log(`FAIL - ${name}`);
		if (detail) console.log(detail);
	}
}

const { DEFAULT_AGENTS } = await import(upstreamPath);
const up = DEFAULT_AGENTS.get("Explore");
const { frontmatter: fm, body } = readAgentMd(path.join(here, "../pi/agents/Explore.md"));

check("upstream still defines an Explore agent", up !== undefined);
if (!up) {
	console.log("\nupstream dropped Explore entirely — our override is now unanchored");
	process.exit(1);
}

// The reader hands back raw values, so the JSON-quoted shape this file relies on
// is asserted here rather than assumed. A reformat to a YAML block scalar would
// otherwise compare a mangled string and could pass or fail for the wrong reason.
check(
	"our description is still a JSON-quoted scalar",
	fm.description?.startsWith('"'),
	"  reformatted away from a quoted scalar — teach this guard the new shape",
);

const ourDescription = fm.description?.startsWith('"') ? JSON.parse(fm.description) : fm.description;
check(
	"description matches upstream",
	ourDescription === up.description,
	`  ours:     ${JSON.stringify(ourDescription)}\n  upstream: ${JSON.stringify(up.description)}`,
);

const ourTools = (fm.tools ?? "").split(",").map((t) => t.trim()).filter(Boolean);
check(
	"tools match upstream builtinToolNames, in order",
	JSON.stringify(ourTools) === JSON.stringify(up.builtinToolNames),
	`  ours:     ${JSON.stringify(ourTools)}\n  upstream: ${JSON.stringify(up.builtinToolNames)}`,
);

check(
	"display_name matches upstream",
	fm.display_name === up.displayName,
	`  ours: ${fm.display_name} / upstream: ${up.displayName}`,
);

// custom-agents.ts:77 — "append" only when literally "append", else "replace".
const ourPromptMode = fm.prompt_mode === "append" ? "append" : "replace";
check(
	"prompt_mode matches upstream promptMode",
	ourPromptMode === up.promptMode,
	`  ours: ${ourPromptMode} / upstream: ${up.promptMode}`,
);

check(
	"prompt body matches upstream systemPrompt",
	body === up.systemPrompt,
	`  ours ${body.length} chars, upstream ${up.systemPrompt.length} chars — re-copy the built-in body`,
);

// The load-bearing one. Our override exists ONLY to strip this pin.
check(
	"upstream still pins anthropic/claude-haiku-4-5",
	up.model === "anthropic/claude-haiku-4-5",
	`  upstream model is now ${JSON.stringify(up.model)}.\n` +
		"  If the pin is gone, pi/agents/Explore.md no longer strips anything and is\n" +
		"  pure liability — every comment in it and in the ladder spec justifying it is\n" +
		"  now wrong. Re-read invocation-config.ts before changing this assertion.",
);

console.log(`\n${n - fails}/${n} passed`);
if (fails > 0) process.exit(1);
