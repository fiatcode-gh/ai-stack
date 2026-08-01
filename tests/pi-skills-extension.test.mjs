// Tests for pi/extensions/pi-skills.ts. Dependency-free: Node's native TS
// type-stripping loads the .ts directly (only import type is erased).
// Run: node tests/pi-skills-extension.test.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import piSkills, {
  getBootstrapContent,
  sharedSkillsDir,
  skillsDir,
  stripFrontmatter,
} from "../pi/extensions/pi-skills.ts";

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

check("default export is a function", typeof piSkills === "function");
check(
  "skillsDir points at pi/skills",
  skillsDir === path.resolve(here, "../pi/skills"),
);
check(
  "stripFrontmatter drops frontmatter",
  stripFrontmatter("---\na: b\n---\nbody") === "body",
);
check(
  "stripFrontmatter passes plain text through",
  stripFrontmatter("body only") === "body only",
);

const bootstrap = getBootstrapContent();
check("bootstrap loads", typeof bootstrap === "string");
check("bootstrap has marker", bootstrap.includes("pi-using-skills bootstrap"));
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
  !bootstrap.includes("name: pi-using-skills"),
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
piSkills({ on: (event, fn) => (handlers[event] = fn) });
check(
  "registers resources_discover",
  typeof handlers.resources_discover === "function",
);
const resources = await handlers.resources_discover();
check(
  "resources_discover registers pi/skills",
  Array.isArray(resources.skillPaths) && resources.skillPaths[0] === skillsDir,
);
check(
  "sharedSkillsDir points at shared/skills",
  sharedSkillsDir === path.resolve(here, "../shared/skills"),
);
check(
  "resources_discover also registers shared/skills",
  resources.skillPaths.includes(sharedSkillsDir),
);
check(
  "resources_discover registers exactly the two trees",
  resources.skillPaths.length === 2,
);

const fresh = [{ role: "user", content: "hi" }];
const injected = await handlers.context({ messages: fresh });
check(
  "context injects the bootstrap",
  injected.messages.length === 2 &&
    injected.messages[0].content[0].text.includes("pi-using-skills bootstrap"),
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

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
