// Minimal reader for pi agent-definition .md files (frontmatter + body), shared
// by the tests that assert on pi/agents/*.md.
//
// Deliberately NOT a YAML parser: it returns raw value strings and leaves
// interpretation to the caller, so one file can assert "no `model:` key" while
// another compares values against upstream. pi itself parses these with the
// `yaml` package via parseFrontmatter (custom-agents.ts:56); this reader covers
// only the flat `key: value` + `#` comment subset our own files use. Callers
// that depend on a value's shape must assert that shape themselves.
import { readFileSync } from "node:fs";

export function readAgentMd(filePath) {
	const lines = readFileSync(filePath, "utf8").split("\n");
	if (lines[0] !== "---")
		throw new Error(`${filePath}: no opening frontmatter fence`);
	const end = lines.indexOf("---", 1);
	if (end < 0) throw new Error(`${filePath}: unterminated frontmatter`);

	// YAML comments are not keys; pi's parser drops them and so do we.
	const keys = lines
		.slice(1, end)
		.map((l) => l.trim())
		.filter((l) => l !== "" && !l.startsWith("#"));

	const frontmatter = {};
	for (const line of keys) {
		const i = line.indexOf(":");
		if (i > 0) frontmatter[line.slice(0, i).trim()] = line.slice(i + 1).trim();
	}

	return {
		frontmatter,
		keys,
		body: lines
			.slice(end + 1)
			.join("\n")
			.trim(),
	};
}
