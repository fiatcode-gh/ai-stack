// Tests for pi/extensions/ai-memory.ts scope-aware slicing — mirrors the shell
// hook's contract. Dependency-free: Node's native TS type-stripping loads the
// .ts module directly (the only import is `import type`, which is erased).
// Run: node tests/ai-memory.test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sliceHubForProject, projectKey } from "../pi/extensions/ai-memory.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const hub = fs.readFileSync(path.join(here, "fixtures/graph/pages/AI Memory.md"), "utf8");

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

let s = sliceHubForProject(hub, "weft");
check("weft: global present", s.includes("GLOBAL_MARK"));
check("weft: weft section present", s.includes("WEFT_MARK"));
check("weft: fruit tracker absent", !s.includes("FRUIT_MARK"));
check("weft: Other never injected", !s.includes("OTHER_MARK"));

check("spaced override: fruit present", sliceHubForProject(hub, "Fruit Tracker").includes("FRUIT_MARK"));
check("kebab override: fruit present", sliceHubForProject(hub, "fruit-tracker").includes("FRUIT_MARK"));

s = sliceHubForProject(hub, "nonesuch");
check("unknown: global present", s.includes("GLOBAL_MARK"));
check("unknown: weft absent", !s.includes("WEFT_MARK"));
check("unknown: fruit absent", !s.includes("FRUIT_MARK"));

s = sliceHubForProject(hub, "");
check("empty key: global present", s.includes("GLOBAL_MARK"));
check("empty key: weft absent", !s.includes("WEFT_MARK"));

// backward compat: legacy bulleted "- ## " headings still slice
const bulleted =
	"- intro\n- ## Global\n- GLOBAL_MARK g\n- ## [[weft]]\n- WEFT_MARK w\n- ## [[Fruit Tracker]]\n- FRUIT_MARK f\n";
s = sliceHubForProject(bulleted, "weft");
check("bulleted headings: global present", s.includes("GLOBAL_MARK"));
check("bulleted headings: weft present", s.includes("WEFT_MARK"));
check("bulleted headings: fruit absent", !s.includes("FRUIT_MARK"));

check("projectKey: override wins", projectKey("/nowhere", { WEFT_PROJECT: "weft" }) === "weft");
check("projectKey: empty override falls through", projectKey("/", { WEFT_PROJECT: "" }) === "");
check("projectKey: git repo basename", projectKey(here, {}) === "ai-stack");

console.log("");
if (fails === 0) console.log(`PASS — ${n} checks green`);
else {
	console.log(`FAILED — ${fails} check(s) red`);
	process.exit(1);
}
