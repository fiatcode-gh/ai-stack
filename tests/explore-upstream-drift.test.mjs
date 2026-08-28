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
// tier: pi
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readAgentMd } from "./helpers/agent-md.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const agentDir =
	process.env.PI_CODING_AGENT_DIR || path.join(os.homedir(), ".pi", "agent");
const upstreamPath = path.join(
	agentDir,
	"npm",
	"node_modules",
	"@tintinweb",
	"pi-subagents",
	"dist",
	"default-agents.js",
);

if (!fs.existsSync(upstreamPath)) {
	console.log(
		"SKIP - @tintinweb/pi-subagents not installed; nothing to diff against",
	);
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
const { frontmatter: fm, body } = readAgentMd(
	path.join(here, "../pi/agents/Explore.md"),
);

check("upstream still defines an Explore agent", up !== undefined);
if (!up) {
	console.log(
		"\nupstream dropped Explore entirely — our override is now unanchored",
	);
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

const ourDescription = fm.description?.startsWith('"')
	? JSON.parse(fm.description)
	: fm.description;
check(
	"description matches upstream",
	ourDescription === up.description,
	`  ours:     ${JSON.stringify(ourDescription)}\n  upstream: ${JSON.stringify(up.description)}`,
);

const ourTools = (fm.tools ?? "")
	.split(",")
	.map((t) => t.trim())
	.filter(Boolean);
check(
	"tools match upstream builtinToolNames, in order",
	JSON.stringify(ourTools) === JSON.stringify(up.builtinToolNames),
	`  ours:     ${JSON.stringify(ourTools)}\n  upstream: ${JSON.stringify(up.builtinToolNames)}`,
);

// Our override declares neither `extensions:` nor `skills:`, so both resolve
// through inheritField(undefined) -> true (custom-agents.ts:67,69) and only
// coincide with upstream's explicit `true` by luck. If upstream ever narrows
// either to a scoped list (or `false`), our override keeps the permissive
// `true` silently — the same failure shape as the model pin, but for tool and
// skill scoping instead of the model tier.
check(
	"upstream still grants extensions: true (unscoped)",
	up.extensions === true,
	`  upstream extensions is now ${JSON.stringify(up.extensions)}.\n` +
		"  Our override declares no `extensions:` key, so it inherits `true`\n" +
		"  (inheritField(undefined), custom-agents.ts:67) regardless of what upstream\n" +
		"  says. If upstream has narrowed this, our override is now silently\n" +
		"  over-permissive. Re-read inheritField in custom-agents.ts before changing\n" +
		"  this assertion.",
);

check(
	"upstream still grants skills: true (unscoped)",
	up.skills === true,
	`  upstream skills is now ${JSON.stringify(up.skills)}.\n` +
		"  Our override declares no `skills:` key, so it inherits `true`\n" +
		"  (inheritField(undefined), custom-agents.ts:69) regardless of what upstream\n" +
		"  says. If upstream has narrowed this, our override is now silently\n" +
		"  over-permissive. Re-read inheritField in custom-agents.ts before changing\n" +
		"  this assertion.",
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

// Everything above compares a NAMED field, so none of it can notice a field
// upstream ADDS. That is the same defect twice over: the `extensions`/`skills`
// checks above were this bug found one instance at a time. registerAgents does
// whole-object replacement, so any key upstream gains that our override does not
// declare resolves to `undefined` and is silently dropped — with every named
// comparison still green. This closes the class by pinning the key set itself.
const COMPARED = [
	"builtinToolNames",
	"description",
	"displayName",
	"extensions",
	"model",
	"promptMode",
	"skills",
	"systemPrompt",
];
// Cannot drift meaningfully: `name` is the Map key we look Explore up by, and
// `isDefault` is upstream's own bookkeeping for "ships with the package".
const IGNORED = ["name", "isDefault"];
const seen = Object.keys(up)
	.filter((k) => up[k] !== undefined)
	.sort();
const expected = [...COMPARED, ...IGNORED].sort();
check(
	"upstream Explore defines no field this guard ignores",
	JSON.stringify(seen) === JSON.stringify(expected),
	`  upstream keys: ${JSON.stringify(seen)}\n` +
		`  accounted for: ${JSON.stringify(expected)}\n` +
		"  A new upstream key is UNDETECTED DRIFT: our override does not declare it,\n" +
		"  so whole-object replacement resolves it to `undefined` and drops it\n" +
		"  silently while every comparison above stays green. Fix by comparing the\n" +
		"  new key here, or by adding it to IGNORED with a reason it cannot drift.",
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
