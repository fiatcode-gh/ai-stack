// Structural tests for the slim pi-* skill set under pi/skills/.
// Dependency-free. Run: node tests/pi-skills.test.mjs
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const skillsDir = path.resolve(here, "../pi/skills");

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

// Skill name -> phrases its SKILL.md must contain. Tasks append entries here.
const EXPECTED = {
  "pi-using-skills": [
    "BEFORE any response or action",
    "trivial, it is not - use the full flow",
    "prove the edit with fresh evidence",
    "pi-brainstorming",
    "pi-writing-plans",
    "pi-executing-plans",
    "pi-tdd",
    "pi-debugging",
    "pi-verification",
    "pi-finishing",
  ],
  "pi-brainstorming": ["HARD GATE", "ONE at a time", "docs/superpowers/specs/"],
  "pi-writing-plans": ["No placeholders", "docs/superpowers/plans/", "- [ ]"],
  "pi-tdd": [
    "NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST",
    "Watch it fail",
    "SAFETY NET",
  ],
  "pi-debugging": ["NO FIX WITHOUT ROOT CAUSE FIRST", "3 failed fix attempts"],
  "pi-verification": ["NO CLAIM WITHOUT FRESH EVIDENCE", "git diff"],
  "pi-executing-plans": [
    "never write code yourself",
    "One dispatch at a time",
    "`Agent` tool",
    "fix round",
    "no test framework",
    "not all review",
    "dual review",
  ],
  "pi-finishing": ["Merge back to", "discard", "full test suite", "400 changed lines"],
};

const FORBIDDEN = ["TodoWrite", "Claude Code", "Skill tool", "superpowers:"];

// Default weight budget per skill. Named exceptions carry the reason.
// pi-executing-plans holds the dispatch protocol, direct mode, and the
// dual-review rules; they do not compress further without losing meaning.
const LINE_CAPS = { "pi-executing-plans": 85 };

for (const [name, mustContain] of Object.entries(EXPECTED)) {
  const file = path.join(skillsDir, name, "SKILL.md");
  const exists = existsSync(file);
  check(`${name}: SKILL.md exists`, exists);
  if (!exists) continue;
  const text = readFileSync(file, "utf8");
  const cap = LINE_CAPS[name] ?? 80;
  check(`${name}: <= ${cap} lines`, text.split("\n").length <= cap);
  const fm = text.match(/^---\n([\s\S]*?)\n---\n/);
  check(`${name}: has frontmatter`, Boolean(fm));
  check(
    `${name}: frontmatter name matches dir`,
    Boolean(fm) && fm[1].includes(`name: ${name}`),
  );
  check(
    `${name}: description starts with "Use when"`,
    Boolean(fm) && /description: Use when/.test(fm[1]),
  );
  for (const bad of FORBIDDEN)
    check(`${name}: no "${bad}"`, !text.includes(bad));
  for (const phrase of mustContain)
    check(`${name}: contains "${phrase.slice(0, 40)}"`, text.includes(phrase));
}

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
