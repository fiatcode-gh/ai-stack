/**
 * ai-stack — model-ladder extension (pi adapter)
 *
 * Injects a capability-ordered catalog of the models available on this
 * harness into the system prompt every turn, so the controller — and the
 * skills it runs (e.g. superpowers' subagent-driven-development, which
 * dispatches the `general-purpose` agent with a per-call `model:`) — can map
 * role intent ("cheap implementer, capable reviewer") onto the concrete
 * models available here, without being told each session.
 *
 * This is pi/MiniMax-specific knowledge, so it lives in a pi-only injector —
 * NOT in the shared agents/GLOBAL.md doctrine, which Claude Code and OpenCode
 * also read on different models.
 *
 * Mirrors ai-memory.ts's before_agent_start injection. Edit LADDER when the
 * available models change (or make it read pi's model registry if the set
 * grows — the registry lists models but does not rank them by capability,
 * so the ordering below is the part that must stay hand-curated).
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const LADDER = `# Models on this harness (most capable / most expensive → cheapest)

1. \`minimax/MiniMax-M3\` — strongest reasoning. Use for review, planning, design synthesis, and any judgment-heavy or stuck work.
2. \`minimax/MiniMax-M2.7\` — cheap and fast. Use for bulk implementation and mechanical work.

When you dispatch a subagent, default it to the **cheapest tier that fits the job** and step up a tier for review/reasoning or when a cheaper tier gets stuck. Subagents here inherit no per-role model, so pass the chosen model explicitly on the dispatch (\`model:\`).`;

export default function (pi: ExtensionAPI) {
	pi.on("before_agent_start", async (event) => ({
		systemPrompt: event.systemPrompt + `\n\n${LADDER}\n`,
	}));
}
