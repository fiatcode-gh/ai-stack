// Guard: journal-update stays slim and plain — word ceilings, no archive
// mandate, no severity emoji, and one home per rule across its four files.
// Files are added to FILES as their rewrites land; the anchor table is the
// spec's "every rule appears exactly once" criterion made mechanical.
// Dependency-free. Run: node tests/journal-update-slim.test.mjs
// tier: shared
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(here, "../shared/skills/journal-update");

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

// Collapse whitespace before phrase-matching so hard-wrapped prose cannot
// silently break a match — asserting the phrase, not the wrap.
const collapse = (s) => s.replace(/\s+/g, " ");

const FILES = {
	"references/voice.md": readFileSync(
		path.join(dir, "references/voice.md"),
		"utf8",
	),
	"references/conventions.md": readFileSync(
		path.join(dir, "references/conventions.md"),
		"utf8",
	),
	"references/page-archetypes.md": readFileSync(
		path.join(dir, "references/page-archetypes.md"),
		"utf8",
	),
	"SKILL.md": readFileSync(path.join(dir, "SKILL.md"), "utf8"),
};

const CEILING = 850;
for (const [name, text] of Object.entries(FILES)) {
	const words = text.split(/\s+/).filter(Boolean).length;
	check(`${name}: ${words} words <= ${CEILING}`, words <= CEILING);
	check(
		`${name}: no archive mandate`,
		!collapse(text).includes("without re-reading the diff"),
	);
	check(`${name}: no severity emoji`, !/[🔴🟡🟠🟢⚠🚩✅❌]/u.test(text));
}

// One home per rule: each anchor lives in exactly its home file.
const ANCHORS = [
	["No exceptions", "references/voice.md"],
	["never part of the finding", "references/voice.md"],
	["Generalize", "references/voice.md"],
	["2 spaces per", "references/conventions.md"],
	["tab/4-space nesting", "references/conventions.md"],
	["Title Case", "references/page-archetypes.md"],
	["Asia/Jakarta", "SKILL.md"],
];
for (const [phrase, home] of ANCHORS)
	for (const [name, text] of Object.entries(FILES))
		check(
			`anchor "${phrase}" ${name === home ? "present in" : "absent from"} ${name}`,
			collapse(text).includes(phrase) === (name === home),
		);

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
