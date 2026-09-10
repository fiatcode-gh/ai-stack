// Guard: shared skill content stays harness-neutral and free of retired-tool
// references. Scans every SKILL.md and references/*.md under shared/skills/,
// resolving symlinks so a reference shared into several skills is checked
// once, at its real path.
// Dependency-free. Run: node tests/skills-content-guard.test.mjs
// tier: shared
import { readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const skillsDir = path.resolve(here, "../shared/skills");

// Harness names, retired-tool paths, and Claude-only references that must
// never appear in shared skill content. shared/skills serves Claude Code and Pi
// alike; logseq/config.edn was deleted when the Logseq desktop
// app was retired. "Edit"/"Write" are matched in their backticked tool-name
// form ("`Edit`", "`Write`"), never bare — the bare words are common English
// verbs used in legitimate prose ("Write the failing test") and banning them
// bare would flag that prose, not a tool reference; a real tool-name
// reference in this content is written backticked. The "<Name> tool" phrases
// cover the other way a tool gets named — unbackticked prose like "use the Edit
// tool" — which the backticked patterns alone would miss; they are safe to ban
// outright because, unlike the bare verbs, the two-word phrase has no
// legitimate use here (zero hits repo-wide). "weft:" is banned because sibling
// skills must be referenced by their bare name, not a harness-scoped prefix.
//
// Known limits, so nobody mistakes this for complete enforcement: a tool
// reference phrased around the ban ("via the Edit/Write pair", a `weft`-then-
// colon split across markup) still passes. This is rot protection for the forms
// that actually occur, not a proof of absence.
// "## Provenance" is banned because attribution sections are context clutter
// with no reader.
const FORBIDDEN = [
	"Claude Code",
	"logseq/config.edn",
	"`Edit`",
	"`Write`",
	"Edit tool",
	"Write tool",
	"Skill tool",
	"weft:",
	"## Provenance",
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
	// Frontmatter YAML validity, cheap form: an unquoted scalar value carrying
	// ": " is a compact-mapping breaker (the parser reads the tail as a nested
	// key), which is exactly the shape a trimmed description can introduce. A
	// quoted value is fine — colons may appear freely inside it.
	const fm = text.match(/^---\n([\s\S]*?)\n---\n/);
	if (fm) {
		for (const line of fm[1].split("\n")) {
			const kv = line.match(/^(\w+):\s(.*)$/);
			if (!kv) continue;
			const [, key, raw] = kv;
			if (raw.startsWith('"') || raw.startsWith("'") || raw.startsWith("["))
				continue;
			check(
				`${rel}: ${key} value has no compact-mapping ": "`,
				!/:\s/.test(raw),
			);
		}
	}
}

// Cross-reference integrity: conventions.md delegates two structural migrations
// to retrofit by name ("retrofit's Cleanup treats stray tab/4-space nesting as a
// scan target", and `## See also` as a plain-text heading). A promise pointing at
// a rule that isn't there is worse than silence — the reader follows the pointer
// and finds nothing. These two pin the pointed-at rules, which is why they assert
// on retrofit's Structure section specifically rather than anywhere in the file.
const retrofit = readFileSync(
	path.join(skillsDir, "retrofit", "SKILL.md"),
	"utf8",
);
const structure = retrofit.slice(
	retrofit.indexOf("*Structure (Logseq outline"),
	retrofit.indexOf("This structural migration is"),
);
check(
	"retrofit Structure: carries the tab-indentation scan target conventions.md promises",
	/\btabs?\b/i.test(structure),
);
check(
	"retrofit Structure: carries the `See also` heading-split rule",
	structure.includes("See also"),
);

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
