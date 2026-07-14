/**
 * ai-stack — ai-memory extension (pi adapter for the weft AI memory hub)
 *
 * Mirrors the Claude Code SessionStart hook (hooks/load-ai-memory.sh): reads
 * ${WEFT_GRAPH}/pages/AI Memory.md and appends it to the system prompt on every
 * turn — but sliced to the current project. Always emits the page intro + the
 * "## Global" section, plus the one "## [[Project]]" section matching the
 * current project ($WEFT_PROJECT, else the git repo directory name). Other
 * projects load on demand via the recall-memory skill.
 *
 * Idempotent: no-op when $WEFT_GRAPH is unset, the hub is missing, unreadable,
 * or empty (matches the shell hook's "a missing tool must not break the session,
 * only forgo the baseline" contract — applied to any I/O fault, not just absent
 * files).
 */
import * as fs from "node:fs";
import * as path from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const HUB = process.env.WEFT_GRAPH
	? path.join(process.env.WEFT_GRAPH, "pages", "AI Memory.md")
	: null;

/** Lowercase, alphanumerics only — so "fruit-tracker" ⇔ "Fruit Tracker". */
function norm(s: string): string {
	return s.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
}

/** Directory name of the nearest ancestor containing `.git`, or "". */
function gitRepoName(startDir: string): string {
	let dir = startDir;
	for (;;) {
		if (fs.existsSync(path.join(dir, ".git"))) return path.basename(dir);
		const parent = path.dirname(dir);
		if (parent === dir) return "";
		dir = parent;
	}
}

/** Project key: $WEFT_PROJECT wins, else the git repo dir name, else "". */
export function projectKey(cwd: string, env: NodeJS.ProcessEnv): string {
	return env.WEFT_PROJECT?.trim() || gitRepoName(cwd);
}

/**
 * Slice the hub to the intro + "## Global" section, plus the one
 * "## [[Project]]" section matching `key`. Section headers are bare markdown
 * headings ("## "), with legacy Logseq bulleted headings ("- ## ") still
 * accepted for backward compatibility. The "## Global" section always emits;
 * everything else only on a name match. Mirrors the awk in
 * hooks/load-ai-memory.sh.
 */
export function sliceHubForProject(content: string, key: string): string {
	const nkey = norm(key);
	let emit = true; // page intro (before the first header) always emits
	const out: string[] = [];
	for (const line of content.split("\n")) {
		if (/^(- )?## /.test(line)) {
			const name = line.replace(/^(- )?## /, "").replace(/\[\[|\]\]/g, "");
			emit = /^Global/.test(name) || (nkey !== "" && norm(name) === nkey);
		}
		if (emit) out.push(line);
	}
	return out.join("\n").trim();
}

export default function (pi: ExtensionAPI) {
	pi.on("before_agent_start", async (event) => {
		if (!HUB) return;
		let content: string;
		try {
			content = fs.readFileSync(HUB, "utf8");
		} catch {
			return;
		}
		const sliced = sliceHubForProject(content, projectKey(process.cwd(), process.env));
		if (!sliced) return;
		return {
			systemPrompt:
				event.systemPrompt +
				`\n\n# Stored AI memory (from the weft AI memory hub — recall-memory skill for depth)\n\n${sliced}\n`,
		};
	});
}
