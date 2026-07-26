/**
 * ai-stack — ai-memory extension (pi adapter for the weft AI memory hub)
 *
 * Mirrors the Claude Code SessionStart hook (hooks/load-ai-memory.sh): reads
 * ${WEFT_GRAPH}/pages/AI Memory.md and appends it to the system prompt on every
 * turn — but sliced to the current project. The slicing contract itself lives in
 * lib/ai-memory.ts, shared with the OpenCode plugin.
 *
 * Idempotent: no-op when $WEFT_GRAPH is unset, the hub is missing, unreadable,
 * or empty (matches the shell hook's "a missing tool must not break the session,
 * only forgo the baseline" contract — applied to any I/O fault, not just absent
 * files).
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { memoryBlock } from "../../lib/ai-memory.ts";

export default function (pi: ExtensionAPI) {
	pi.on("before_agent_start", async (event) => {
		const block = memoryBlock(process.env, process.cwd());
		if (!block) return;
		return { systemPrompt: `${event.systemPrompt}\n\n${block}\n` };
	});
}
