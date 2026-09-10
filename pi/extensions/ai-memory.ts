/**
 * ai-stack — ai-memory extension (pi adapter for the weft AI memory hub)
 *
 * Appends the session's slice of the weft AI memory hub to the system prompt on
 * every turn. The slicing logic and the contract it implements live in
 * shared/lib/ai-memory.ts — read its header for the full picture (the awk in
 * shared/hooks/load-ai-memory.sh is the shell peer; this adapter is a consumer,
 * not a peer).
 *
 * This file is the pi adapter of that shared logic: HARNESS is "pi" because
 * this file is only ever loaded by pi, and the subscription is pi-shaped —
 * before_agent_start carries a single-string systemPrompt, and the handler
 * returns the replacement as one string.
 *
 * The re-exports below keep the module surface the tests import
 * (tests/ai-memory.test.mjs, tests/memory-injector-parity.test.mjs) intact:
 * the shared lib is the one directly-tested file.
 *
 * harness-bound: subscribes to pi's before_agent_start event and mutates the
 * system prompt through pi's extension object. The omp adapter is
 * omp/extensions/ai-memory.ts; the shell peer is shared/hooks/load-ai-memory.sh.
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { memoryBlock } from "../../shared/lib/ai-memory.ts";

export { MEMORY_HEADER, memoryBlock, projectKey, sliceHub } from "../../shared/lib/ai-memory.ts";

/** This extension is only ever loaded by pi, so it names itself. */
export const HARNESS = "pi";

export default function (pi: ExtensionAPI) {
	pi.on("before_agent_start", async (event) => {
		const block = memoryBlock(process.env, process.cwd(), HARNESS);
		if (!block) return;
		return { systemPrompt: `${event.systemPrompt}\n\n${block}\n` };
	});
}