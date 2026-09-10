// Guard: every harness-bound unit states WHY it is harness-bound.
//
// ai-stack's rule is "put it in shared/ unless a harness forces otherwise".
// skills-content-guard.test.mjs proves the shared/skills side of that rule
// (content there stays neutral); nothing proved the other side, so either
// tenant could silently accumulate content that belonged in shared/. This
// suite closes that direction: an in-scope unit under claude/, omp/ or pi/
// must
// carry a justification, and shared/ must carry none.
//
// Scope is units that could PLAUSIBLY have lived in shared/. Manifests,
// example settings, READMEs and symlinks are excluded: a manifest for harness
// X cannot be shared, so a justification there would be noise, not signal.
//
// Marker forms, by medium:
//   code (.ts, .sh, and the YAML frontmatter of pi/agents/*.md)
//       a comment line containing  harness-bound: <reason>
//   skill directories
//       a sibling HARNESS-BOUND file whose contents are the reason
// SKILL.md is prompt text fed to a model; metadata does not belong in it, and
// an unknown frontmatter key risks the harness rejecting the file.
//
// Dependency-free. Run: node tests/tier-boundary.test.mjs
// tier: cross
import { existsSync, lstatSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

const MARKER = "harness-bound:";
const MIN_REASON = 30;

let n = 0;
let fails = 0;
function check(name, cond, detail) {
	n++;
	if (cond) console.log(`ok   - ${name}`);
	else {
		fails++;
		console.log(`FAIL - ${name}`);
		if (detail) console.log(`       ${detail}`);
	}
}

// Directory entries, sorted, tolerating an absent directory.
function entries(rel) {
	const dir = path.join(root, rel);
	if (!existsSync(dir)) return [];
	return readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
		a.name.localeCompare(b.name),
	);
}

// In-scope code files: real files only. A symlink is a deployment artifact
// pointing at content justified at its real path, so justifying it twice would
// just invite the two copies to disagree.
function codeUnits() {
	const out = [];
	for (const e of entries("claude/hooks"))
		if (e.isFile() && e.name.endsWith(".sh"))
			out.push(`claude/hooks/${e.name}`);
	for (const e of entries("pi/extensions"))
		if (e.isFile() && e.name.endsWith(".ts"))
			out.push(`pi/extensions/${e.name}`);
	for (const e of entries("pi/agents"))
		if (e.isFile() && e.name.endsWith(".md")) out.push(`pi/agents/${e.name}`);
	for (const e of entries("omp/extensions"))
		if (e.isFile() && e.name.endsWith(".ts"))
			out.push(`omp/extensions/${e.name}`);
	return out;
}

// Skill directories in the Claude-only tier.
function skillUnits() {
	return entries("claude/skills")
		.filter((e) => e.isDirectory())
		.map((e) => `claude/skills/${e.name}`);
}

// The reason is everything after the marker on that line, trimmed. A comment
// prefix before the marker is irrelevant, so no per-language comment syntax is
// parsed — the marker itself is the anchor.
function reasonFrom(text) {
	for (const line of text.split("\n")) {
		const at = line.indexOf(MARKER);
		if (at !== -1) return line.slice(at + MARKER.length).trim();
	}
	return null;
}

const units = codeUnits();
check(
	"found in-scope code units under claude/, pi/ and omp/",
	units.length > 0,
);

for (const rel of units) {
	const reason = reasonFrom(readFileSync(path.join(root, rel), "utf8"));
	check(`${rel} carries a harness-bound marker`, reason !== null);
	if (reason !== null)
		check(
			`${rel} gives a substantive reason`,
			reason.length >= MIN_REASON,
			`reason was ${reason.length} chars, need ${MIN_REASON}: "${reason}"`,
		);
}

// claude/skills/ may legitimately be empty or absent: the last Claude-only
// skill tier (ledger-driven-development's harness-upgrades overlay) was
// retired when the skill merged into flow as flow-ldd (2026-09-01). The loop
// below still binds any tier that ever comes back.
const skills = skillUnits();

for (const rel of skills) {
	const file = path.join(root, rel, "HARNESS-BOUND");
	const has = existsSync(file);
	check(`${rel} has a HARNESS-BOUND file`, has);
	if (has) {
		const reason = readFileSync(file, "utf8").trim();
		check(
			`${rel} gives a substantive reason`,
			reason.length >= MIN_REASON,
			`reason was ${reason.length} chars, need ${MIN_REASON}`,
		);
	}
}

// Inverse direction. A marker under shared/ means something sits in the wrong
// tier — the guard's whole point is that the boundary is checked BOTH ways, not
// just that the tenants are documented.
function walk(rel, out = []) {
	for (const e of entries(rel)) {
		const child = `${rel}/${e.name}`;
		if (lstatSync(path.join(root, child)).isSymbolicLink()) continue;
		if (e.isDirectory()) walk(child, out);
		else if (e.isFile()) out.push(child);
	}
	return out;
}

const leaked = walk("shared").filter((rel) => {
	try {
		return readFileSync(path.join(root, rel), "utf8").includes(MARKER);
	} catch {
		return false;
	}
});
check(
	"no harness-bound marker under shared/",
	leaked.length === 0,
	leaked.length ? `found in: ${leaked.join(", ")}` : undefined,
);

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
