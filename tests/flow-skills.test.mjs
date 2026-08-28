// Structural tests for the slim flow-* skill set under shared/skills/.
// Dependency-free. Run: node tests/flow-skills.test.mjs
// tier: shared
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const skillsDir = path.resolve(here, "../shared/skills");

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
	"flow-using-skills": [
		"BEFORE any response or action",
		"trivial, it is not - use the full flow",
		"prove the edit with fresh evidence",
		"flow-brainstorming",
		"flow-writing-plans",
		"flow-workspace",
		"flow-executing-plans",
		"flow-handover",
		"flow-tdd",
		"flow-debugging",
		"flow-verification",
		"flow-reviewing-prs",
		"flow-auditing-codebases",
		"flow-receiving-pr-reviews",
		"flow-finishing",
	],
	"flow-brainstorming": [
		"HARD GATE",
		"ONE at a time",
		"docs/specs/",
		"flow-handover",
		"offer two ways forward",
		"Default to (1)",
	],
	"flow-writing-plans": [
		"No placeholders",
		"docs/plans/",
		"- [ ]",
		"flow-handover",
		"offer two ways forward",
		"Default to (1)",
	],
	"flow-workspace": [
		"Never pick silently",
		"git worktree add",
		"cd <abs path> && pwd",
		"--git-common-dir",
		"git worktree remove",
		"rmdir",
		"main or master",
	],
	"flow-tdd": [
		"NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST",
		"Watch it fail",
		"SAFETY NET",
	],
	"flow-debugging": [
		"NO FIX WITHOUT ROOT CAUSE FIRST",
		"3 failed fix attempts",
	],
	"flow-verification": ["NO CLAIM WITHOUT FRESH EVIDENCE", "git diff"],
	"flow-executing-plans": [
		"never write code yourself",
		"flow-workspace",
		"One dispatch at a time",
		"cheapest capable model",
		"fix round",
		"no test framework",
		"not all review",
		"dual review",
	],
	"flow-handover": [
		"EVIDENCE FIRST, REPORT SECOND",
		"flow-workspace",
		"--git-common-dir",
		"Never write it to a file",
		"docs/reports/",
		"Maximum 2 fix rounds",
		"git rev-parse HEAD",
		"clean tree",
		"Do NOT merge",
		"Never improvise",
	],
	"flow-reviewing-prs": [
		"existing pull request",
		"general lens always runs",
		"injected model ladder",
		"Agent reports are claims",
		"Future follow-ups",
		"request changes",
		"explicit approval",
		"journal-update",
	],
	"flow-auditing-codebases": [
		"codebase at rest",
		"flow-reviewing-prs",
		"flow-debugging",
		"one permitted write",
		"git rev-parse HEAD",
		"docs/reports/",
		"Agent reports are claims",
		"simplicity and clean code",
		"At risk",
		"Needs attention",
		"journal-update",
	],
	"flow-receiving-pr-reviews": [
		"pull request author",
		"factual claim",
		"judgment call",
		"needs clarification",
		"flow-tdd",
		"journal-update",
	],
	"flow-finishing": [
		"Merge back to",
		"discard",
		"full test suite",
		"400 changed lines",
		"flow-workspace teardown",
	],
};

const FORBIDDEN = ["TodoWrite", "Claude Code", "Skill tool", "superpowers:"];

// One concise ceiling for every current and future flow skill.
const DEFAULT_LINE_CAP = 120;
check("default flow skill line cap is 120", DEFAULT_LINE_CAP === 120);

for (const [name, mustContain] of Object.entries(EXPECTED)) {
	const file = path.join(skillsDir, name, "SKILL.md");
	const exists = existsSync(file);
	check(`${name}: SKILL.md exists`, exists);
	if (!exists) continue;
	const text = readFileSync(file, "utf8");
	const cap = DEFAULT_LINE_CAP;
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
