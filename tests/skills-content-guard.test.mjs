// Guard: shared skill content stays harness-neutral and free of retired-tool
// references. Scans every SKILL.md and references/*.md under shared/skills/,
// resolving symlinks so a reference shared into several skills is checked
// once, at its real path.
// Dependency-free. Run: node tests/skills-content-guard.test.mjs
import { readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const skillsDir = path.resolve(here, "../shared/skills");

// Harness names, retired-tool paths, and Claude-only references that must
// never appear in shared skill content. shared/skills serves Claude Code, Pi,
// and Reasonix alike; logseq/config.edn was deleted when the Logseq desktop
// app was retired. "Edit"/"Write" are matched in their backticked tool-name
// form ("`Edit`", "`Write`"), never bare — the bare words are common English
// verbs used in legitimate prose ("Write the failing test") and banning them
// bare would flag that prose, not a tool reference; a real tool-name
// reference in this content is written backticked. "weft:" is banned because
// sibling skills must be referenced by their bare name, not a harness-scoped
// prefix.
const FORBIDDEN = [
	"Claude Code",
	"logseq/config.edn",
	"`Edit`",
	"`Write`",
	"Skill tool",
	"weft:",
];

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

// Collect every SKILL.md and references/*.md, deduplicated by real path.
const seen = new Set();
const files = [];
for (const skill of readdirSync(skillsDir).sort()) {
	const dir = path.join(skillsDir, skill);
	if (!statSync(dir).isDirectory()) continue;
	const candidates = [path.join(dir, "SKILL.md")];
	const refs = path.join(dir, "references");
	try {
		for (const f of readdirSync(refs).sort())
			if (f.endsWith(".md")) candidates.push(path.join(refs, f));
	} catch {
		// no references/ dir — fine
	}
	for (const c of candidates) {
		let real;
		try {
			real = realpathSync(c);
		} catch {
			continue; // missing SKILL.md — structure is other suites' concern
		}
		if (seen.has(real)) continue;
		seen.add(real);
		files.push(real);
	}
}

check("found shared skill markdown files", files.length > 0);
for (const file of files) {
	const rel = path.relative(skillsDir, file);
	const text = readFileSync(file, "utf8");
	for (const bad of FORBIDDEN)
		check(`${rel}: no "${bad}"`, !text.includes(bad));
}

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
