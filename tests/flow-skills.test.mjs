// Structural tests for the slim flow-* skill set under shared/skills/.
// Dependency-free. Run: node tests/flow-skills.test.mjs
// tier: shared
import {
	existsSync,
	lstatSync,
	readFileSync,
	readdirSync,
	realpathSync,
} from "node:fs";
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
		"Every dispatch says where it routed and why.",
		"trivial, it is not - use the full flow",
		"prove the edit with fresh evidence",
		"never substitutes for native invocation",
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
		"flow-ldd",
	],
	"flow-ldd": [
		"never writes production code",
		"flow-mailbox",
		"flow-brainstorming",
		"flow-workspace",
		"flow-writing-plans",
		"flow-verification",
		"flow-handover",
		"references/ledger-skeleton.md",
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
		"Invoke flow-tdd natively",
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
		"Invoke flow-using-skills natively",
		"flow-mailbox",
	],
	"flow-mailbox": [
		"mailbox-protocol.md",
		"dispatcher.md",
		"REPORT.md",
		"single-writer",
		"user's explicit",
	],
	"flow-reviewing-prs": [
		"existing pull request",
		"Correctness lens (COR) always runs",
		"model ladder when one is injected",
		"never dispatch above this session's model",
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
	check(
		`${name}: <= ${cap} lines`,
		text.replace(/\n$/, "").split("\n").length <= cap,
	);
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

// Native invocation is the only loading path - no file-read fallback.
const usingSkills = readFileSync(
	path.join(skillsDir, "flow-using-skills/SKILL.md"),
	"utf8",
);
check(
	"flow-using-skills: no fallback wording survives",
	!/fallback/i.test(usingSkills),
);

// The dispatch-routing summary is prose that will be re-wrapped one day, so
// the whole sentence is matched against whitespace-collapsed text - a golden
// string spanning a line break would fail silently against raw includes().
check(
	"flow-using-skills: dispatch routing summary names format and reason",
	usingSkills
		.replace(/\s+/g, " ")
		.includes(
			"In the same turn as the dispatch, print one line per subagent: `<code or role> -> <model>`, then the load that earned it in one clause - scope, judgment or mechanics, risk. Name the load, never the tier rule behind it.",
		),
);
check(
	"flow-executing-plans: no <skills-dir> file-read gesture",
	!readFileSync(
		path.join(skillsDir, "flow-executing-plans/SKILL.md"),
		"utf8",
	).includes("<skills-dir>"),
);
check(
	"flow-handover: no <skills-dir> file-read gesture",
	!readFileSync(
		path.join(skillsDir, "flow-handover/SKILL.md"),
		"utf8",
	).includes("<skills-dir>"),
);

// Simplicity and clean-code guidance moved into the Code health lens in
// references/audit-lenses.md.
const auditLensesPath = path.join(
	skillsDir,
	"flow-auditing-codebases/references/audit-lenses.md",
);
const auditLenses = existsSync(auditLensesPath)
	? readFileSync(auditLensesPath, "utf8")
	: "";
check(
	"flow-auditing-codebases: Code health (CDH) lens in audit-lenses.md",
	auditLenses.includes("## Code health (CDH) — always"),
);
check(
	"flow-auditing-codebases: clean-code guidance in the Code health lens",
	auditLenses.includes("cohesion, precise names, duplication, deep nesting"),
);

// Claude Code delivery: the fiatcode marketplace exposes every flow-*
// skill through the flow plugin. Completeness both ways — a flow-*
// directory without a link never reaches Claude Code, and the plugin
// carries nothing else. (Hook wiring is pinned in
// tests/flow-bootstrap-parity.test.mjs.)
const marketDir = path.resolve(here, "../claude/marketplace");
const mkt = JSON.parse(
	readFileSync(path.join(marketDir, ".claude-plugin/marketplace.json"), "utf8"),
);
const listed = (mkt.plugins ?? []).find((p) => p.name === "flow");
check("marketplace.json lists the flow plugin", Boolean(listed));
check(
	"flow plugin source is ./plugins/flow",
	listed?.source === "./plugins/flow",
);

const pluginDir = path.join(marketDir, "plugins/flow");
const pluginSkills = path.join(pluginDir, "skills");
check(
	"flow plugin.json exists",
	existsSync(path.join(pluginDir, ".claude-plugin/plugin.json")),
);
check("flow plugin skills directory exists", existsSync(pluginSkills));

const flowDirs = readdirSync(skillsDir, { withFileTypes: true })
	.filter((d) => d.isDirectory() && d.name.startsWith("flow-"))
	.map((d) => d.name)
	.sort();
const linked = existsSync(pluginSkills) ? readdirSync(pluginSkills).sort() : [];
check(
	"flow plugin exposes exactly the flow-* skill dirs",
	JSON.stringify(linked) === JSON.stringify(flowDirs),
);
for (const name of flowDirs) {
	const link = path.join(pluginSkills, name);
	check(
		`flow plugin: ${name} is a symlink`,
		existsSync(link) && lstatSync(link).isSymbolicLink(),
	);
	check(
		`flow plugin: ${name} resolves into shared/skills`,
		existsSync(link) &&
			realpathSync(link) === realpathSync(path.join(skillsDir, name)),
	);
}

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
