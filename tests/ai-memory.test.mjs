// Tests for lib/ai-memory.ts scope-aware slicing — mirrors the shell hook's
// contract, and shared by the pi extension and the OpenCode plugin.
// Dependency-free: Node's native TS type-stripping loads the .ts module
// directly (the only import is `import type`, which is erased).
// Run: node tests/ai-memory.test.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sliceHubForProject, projectKey, memoryBlock, MEMORY_HEADER } from "../lib/ai-memory.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const graph = path.join(here, "fixtures/graph");
const hub = fs.readFileSync(path.join(graph, "pages/AI Memory.md"), "utf8");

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
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ai-memory-"));
try {
	const project = path.join(tempRoot, "sample-project");
	const gitDir = path.join(project, ".git");
	fs.mkdirSync(project);
	fs.mkdirSync(gitDir);
	fs.mkdirSync(path.join(gitDir, "objects", "info"), { recursive: true });
	fs.mkdirSync(path.join(gitDir, "objects", "pack"), { recursive: true });
	fs.mkdirSync(path.join(gitDir, "refs", "heads"), { recursive: true });
	fs.mkdirSync(path.join(gitDir, "refs", "tags"), { recursive: true });
	fs.writeFileSync(path.join(gitDir, "HEAD"), "ref: refs/heads/main\n");
	fs.writeFileSync(
		path.join(gitDir, "config"),
		"[core]\n\trepositoryformatversion = 0\n\tbare = false\n",
	);
	check(
		"projectKey: fixture has git metadata",
		fs.existsSync(path.join(gitDir, "HEAD")) &&
			fs.existsSync(path.join(gitDir, "config")) &&
			fs.existsSync(path.join(gitDir, "objects")) &&
			fs.existsSync(path.join(gitDir, "refs", "heads")),
	);
	check("projectKey: git repo basename", projectKey(project, {}) === "sample-project");
} finally {
	fs.rmSync(tempRoot, { recursive: true, force: true });
}

// memoryBlock — the harness-neutral "read hub, slice, format or bail" step
const env = { WEFT_GRAPH: graph, WEFT_PROJECT: "weft" };
const block = memoryBlock(env, here);
check("memoryBlock: carries the shared header", block.startsWith(MEMORY_HEADER));
check("memoryBlock: global present", block.includes("GLOBAL_MARK"));
check("memoryBlock: scoped project present", block.includes("WEFT_MARK"));
check("memoryBlock: other project absent", !block.includes("FRUIT_MARK"));

check(
	"memoryBlock: null when WEFT_GRAPH unset",
	memoryBlock({}, here) === null,
);
check(
	"memoryBlock: null when hub missing",
	memoryBlock({ WEFT_GRAPH: path.join(here, "fixtures/nonesuch") }, here) === null,
);
check(
	"memoryBlock: falls back to git repo name when no override",
	memoryBlock({ WEFT_GRAPH: graph }, here).includes("GLOBAL_MARK"),
);

console.log("");
if (fails === 0) console.log(`PASS — ${n} checks green`);
else {
	console.log(`FAILED — ${fails} check(s) red`);
	process.exit(1);
}
