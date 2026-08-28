// Tests for pi/extensions/flow-skills.ts. Dependency-free: Node's native TS
// type-stripping loads the .ts directly (only import type is erased).
// Run: node tests/flow-skills-extension.test.mjs
// tier: pi
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import flowSkills, {
	getBootstrapContent,
	resetBootstrapCache,
	skillsDir,
	stripFrontmatter,
} from "../pi/extensions/flow-skills.ts";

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

check("default export is a function", typeof flowSkills === "function");
check(
	"skillsDir points at shared/skills",
	skillsDir === path.resolve(here, "../shared/skills"),
);
check(
	"stripFrontmatter drops frontmatter",
	stripFrontmatter("---\na: b\n---\nbody") === "body",
);
check(
	"stripFrontmatter passes plain text through",
	stripFrontmatter("body only") === "body only",
);
check(
	"stripFrontmatter drops CRLF frontmatter",
	stripFrontmatter("---\r\na: b\r\n---\r\nbody") === "body",
);

// A transient SKILL.md read failure (e.g. mid-`git checkout`) must not be
// cached: null is returned for THIS event only, one warning is logged, and
// the next context event retries.
const tmpSkillDir = mkdtempSync(path.join(tmpdir(), "flow-skills-test-"));
const tmpSkill = path.join(tmpSkillDir, "SKILL.md");
resetBootstrapCache();
const readWarnings = [];
const realConsoleError = console.error;
console.error = (...args) => readWarnings.push(args.join(" "));
const whileMissing = getBootstrapContent(tmpSkill);
getBootstrapContent(tmpSkill); // second failure: no second warning
console.error = realConsoleError;
check("unreadable SKILL.md -> null for this event", whileMissing === null);
check("read failure warns exactly once", readWarnings.length === 1);
writeFileSync(tmpSkill, "---\nname: x\n---\nrecovered body");
const recovered = getBootstrapContent(tmpSkill);
check(
	"read failure is not cached: next event retries and loads",
	typeof recovered === "string" && recovered.includes("recovered body"),
);
rmSync(tmpSkillDir, { recursive: true, force: true });
resetBootstrapCache();

const bootstrap = getBootstrapContent();
check("bootstrap loads", typeof bootstrap === "string");
check(
	"bootstrap has marker",
	bootstrap.includes("flow-using-skills bootstrap"),
);
check(
	"bootstrap names the skills directory",
	bootstrap.includes(`Skills directory: ${skillsDir}`),
);
check(
	"bootstrap carries the skill body",
	bootstrap.includes("BEFORE any response or action"),
);
check(
	"bootstrap has no frontmatter",
	!bootstrap.includes("name: flow-using-skills"),
);
check(
	"bootstrap resolves the <skills-dir> placeholder",
	!bootstrap.includes("<skills-dir>"),
);
check(
	"bootstrap carries the absolute skill read path",
	bootstrap.includes(`${skillsDir}/<skill-name>/SKILL.md`),
);

const handlers = {};
flowSkills({ on: (event, fn) => (handlers[event] = fn) });
check(
	"registers no skill tree (settings.json owns shared/skills)",
	typeof handlers.resources_discover === "undefined",
);

const fresh = [{ role: "user", content: "hi" }];
const injected = await handlers.context({ messages: fresh });
check(
	"context injects the bootstrap",
	injected.messages.length === 2 &&
		injected.messages[0].content[0].text.includes(
			"flow-using-skills bootstrap",
		),
);
check("original message preserved", injected.messages[1] === fresh[0]);
const again = await handlers.context({ messages: injected.messages });
check("no duplicate injection", again === undefined);

await handlers.agent_end();
check(
	"disarmed after agent_end",
	(await handlers.context({
		messages: [{ role: "user", content: "next" }],
	})) === undefined,
);
await handlers.session_compact();
check(
	"re-arms after compaction",
	(await handlers.context({
		messages: [{ role: "user", content: "post-compact" }],
	})) !== undefined,
);
await handlers.agent_end();
await handlers.session_start();
check(
	"re-arms after session_start",
	(await handlers.context({
		messages: [{ role: "user", content: "resume" }],
	})) !== undefined,
);

// A null transcript entry must not crash the bootstrap scan.
const nullSafeHandlers = {};
flowSkills({ on: (event, fn) => (nullSafeHandlers[event] = fn) });
let nullMsgResult = null;
let nullMsgThrew = false;
try {
	nullMsgResult = await nullSafeHandlers.context({
		messages: [null, { role: "user", content: "hi" }],
	});
} catch {
	nullMsgThrew = true;
}
check("null message entry does not throw", !nullMsgThrew);
check(
	"bootstrap still injected past the null entry",
	nullMsgResult != null &&
		nullMsgResult.messages.length === 3 &&
		nullMsgResult.messages[0].content[0].text.includes(
			"flow-using-skills bootstrap",
		),
);

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
