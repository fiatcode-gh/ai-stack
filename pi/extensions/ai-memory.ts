/**
 * ai-stack — ai-memory extension (pi adapter for the weft AI memory hub)
 *
 * Mirrors the Claude Code SessionStart hook (hooks/load-ai-memory.sh).
 * Reads ${WEFT_GRAPH}/pages/AI Memory.md and appends it to the system prompt
 * on every turn. The recall-memory skill provides on-demand depth; this is
 * the cheap always-loaded baseline.
 *
 * Idempotent: no-op when $WEFT_GRAPH is unset, the hub is missing,
 * unreadable, or empty
 * (matches the shell hook's "a missing tool must not break the session,
 * only forgo the baseline" contract — applied to any I/O fault, not just
 * absent files).
 */
import * as fs from "node:fs";
import * as path from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const HUB = process.env.WEFT_GRAPH
  ? path.join(process.env.WEFT_GRAPH, "pages", "AI Memory.md")
  : null;

export default function (pi: ExtensionAPI) {
	pi.on("before_agent_start", async (event) => {
		let content: string;
		try {
			content = fs.readFileSync(HUB, "utf8").trim();
		} catch {
			return;
		}
		if (!content) return;
		return {
			systemPrompt:
				event.systemPrompt +
				`\n\n# Stored AI memory (from the weft AI memory hub — recall-memory skill for depth)\n\n${content}\n`,
		};
	});
}
