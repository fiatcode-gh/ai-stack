/**
 * ai-stack — ai-memory extension (omp adapter for the weft AI memory hub)
 *
 * Appends the session's slice of the weft AI memory hub to the system prompt on
 * every turn. The slicing logic and the contract it implements live in
 * shared/lib/ai-memory.ts — read its header for the full picture; this adapter
 * is a consumer, not a peer.
 *
 * HARNESS is "omp" (the CLI name, same convention as pi's "pi") because this
 * file is only ever loaded by omp; hub sections that apply only to oh-my-pi
 * go under "## Harness: [[omp]]" and reach nothing else.
 *
 * The subscription is omp-shaped where it differs from pi's: omp's
 * before_agent_start carries systemPrompt as a string array, and the handler
 * returns the replacement as an array (multiple extensions' results are
 * chained). Everything else is identical to the pi adapter.
 *
 * harness-bound: subscribes to omp's before_agent_start event and mutates the
 * system prompt through omp's extension object; the prompt-array shape is why
 * this is a real file beside the pi adapter instead of a symlink.
 */
import type { ExtensionAPI } from "@oh-my-pi/pi-coding-agent";
import { memoryBlock } from "../../shared/lib/ai-memory.ts";

/** This extension is only ever loaded by omp, so it names itself. */
export const HARNESS = "omp";

export default function (pi: ExtensionAPI) {
	pi.on("before_agent_start", async (event) => {
		const block = memoryBlock(process.env, process.cwd(), HARNESS);
		if (!block) return;
		return { systemPrompt: [...event.systemPrompt, `${block}\n`] };
	});
}