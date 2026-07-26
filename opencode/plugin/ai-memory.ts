/**
 * ai-stack — ai-memory plugin (OpenCode adapter for the weft AI memory hub)
 *
 * Brings OpenCode to parity with the Claude Code SessionStart hook
 * (hooks/load-ai-memory.sh) and the pi extension (pi/extensions/ai-memory.ts):
 * appends ${WEFT_GRAPH}/pages/AI Memory.md to the system prompt, sliced to the
 * current project. Replaces the old static `instructions` entry in
 * opencode.json, which loaded the whole hub unscoped.
 *
 * Hook choice: `experimental.chat.system.transform` is the only hook that can
 * reach the system prompt (verified against @opencode-ai/plugin's Hooks
 * interface, OpenCode 1.18.5) — OpenCode has no session-start hook. It fires
 * per request against a freshly built `system` array, so appending every time
 * is correct, and matches pi's per-turn injection. Being `experimental.`, the
 * signature may churn upstream; `chat.message` is the stable fallback if it
 * disappears.
 *
 * Scope key comes from PluginInput.directory (the project cwd), so worktrees
 * and multi-repo sessions resolve the same way the shell hook does.
 * Degrades to a no-op whenever there is nothing to inject.
 */
import type { Plugin } from "@opencode-ai/plugin";
import { memoryBlock } from "../../lib/ai-memory.ts";

export const AiMemoryPlugin: Plugin = async ({ directory }) => ({
	"experimental.chat.system.transform": async (_input, output) => {
		const block = memoryBlock(process.env, directory);
		if (block) output.system.push(block);
	},
});
