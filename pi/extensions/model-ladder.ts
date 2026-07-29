/**
 * ai-stack — model-ladder extension (pi adapter)
 *
 * Injects a capability-ordered catalog of the models available on this harness
 * into the system prompt every turn, so the controller — and the skills it runs
 * (e.g. superpowers' subagent-driven-development, which dispatches the
 * `general-purpose` agent with a per-call `model:`) — can map role intent
 * ("cheap implementer, capable reviewer") onto the concrete models available
 * here, without being told each session.
 *
 * The catalog follows the ACTIVE provider. `before_agent_start` fires once per
 * turn and its `ctx.model` is the live model, so a mid-session `/model` switch
 * changes the injected catalog with no restart and no cached state. A provider
 * with no curated catalog gets nothing injected at all — the same "say nothing
 * rather than something wrong" rule the statusline applies to its quota gauges.
 * Naming another provider's models here would silently dispatch subagents onto
 * a provider the session is not spending on, since every authenticated provider
 * resolves.
 *
 * Provider-specific knowledge, so it lives in a pi-only injector — NOT in the
 * shared agents/GLOBAL.md doctrine, which Claude Code and OpenCode also read on
 * different models.
 *
 * Edit CATALOGS when the available models change, and keep the ordering
 * hand-curated: pi's model registry CANNOT rank these. Every `zai` entry in
 * models-store.json reports cost 0 (the GLM Coding Plan is a subscription), and
 * MiniMax lists M3 and M2.7 at identical token cost with M3 cheaper on
 * cacheWrite. The real currency is plan quota, which the registry does not
 * carry — MiniMax's M2.7-under-M3 ordering is verified against the user's own
 * MiniMax token plan, and GLM's against Z.ai's published deduction rates. Do
 * not "correct" either from models-store.json. Codex's ordering is grounded in
 * the published model pages at https://developers.openai.com/codex/models and
 * https://openai.com/index/gpt-5-6/: Sol/Terra/Luna are vendor-positioned
 * durable tiers, while the observed Plus endpoint has one aggregate weekly
 * window and reveals no model-specific quota weighting. Do not sort Codex,
 * MiniMax, or Z.ai by registry cost.
 *
 * MiniMax and Z.ai expose two rungs, so their dispatch doctrine resolves
 * superpowers' three-tier vocabulary structurally: nothing sits below the cheap
 * rung, and it satisfies a mid-tier floor without a capability claim. Codex has
 * three rungs: Terra maps that floor, while Luna sits below it. Only the zai
 * cheap rung carries a capability claim, sourced from Z.ai's published
 * positioning; there is no equivalent for MiniMax-M2.7, so do not add one.
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export interface Catalog {
	/** Rendered rungs, strongest first, one numbered line each. */
	rungs: string;
	/** Canonical ref of the cheapest rung, named in the dispatch doctrine. */
	cheapest: string;
	/** Canonical model ref used when the dispatch doctrine has a mid-tier floor. */
	mid?: string;
}

/**
 * Keyed by `Model.provider`. Only the providers authenticated on this harness
 * appear; every other provider deliberately has no entry.
 */
export const CATALOGS: Record<string, Catalog> = {
	minimax: {
		rungs: [
			"1. `minimax/MiniMax-M3` — strongest reasoning. Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work.",
			"2. `minimax/MiniMax-M2.7` — cheap and fast. Use for bulk implementation and mechanical work.",
		].join("\n"),
		cheapest: "minimax/MiniMax-M2.7",
	},
	zai: {
		rungs: [
			"1. `zai/glm-5.2` — strongest reasoning. Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work. Costs 2–3× the plan quota of `zai/glm-4.7` (3× during peak hours, 14:00–18:00 UTC+8; 2× off-peak).",
			"2. `zai/glm-4.7` — cheap and fast, 1× plan quota; comparable to Claude Sonnet and Z.ai's own recommendation for routine development. Use for bulk implementation and mechanical work.",
		].join("\n"),
		cheapest: "zai/glm-4.7",
	},
	"openai-codex": {
		rungs: [
			"1. `openai-codex/gpt-5.6-sol` — flagship, strongest capability for complex coding, computer use, research, and cybersecurity. Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work.",
			"2. `openai-codex/gpt-5.6-terra` — balanced model for everyday work, competitive with GPT-5.5 at lower cost. Use for ordinary review and prose-driven implementation.",
			"3. `openai-codex/gpt-5.6-luna` — fastest and lowest-cost GPT-5.6 model for clear, repeatable work. Use for bulk implementation and mechanical work.",
		].join("\n"),
		cheapest: "openai-codex/gpt-5.6-luna",
		mid: "openai-codex/gpt-5.6-terra",
	},
};

const HEADING = "# Models on this harness (most capable / most expensive → cheapest)";

const doctrine = (cheapest: string, mid?: string): string =>
	`When you dispatch a subagent, default it to the **cheapest tier that fits the job** and step up a tier for judgment-heavy work or when a cheaper tier gets stuck. Subagents here inherit no per-role model, so pass the chosen model explicitly on the dispatch (\`model:\`). Dispatch only models from this list — naming anything else bills a second provider account.

${mid ? `This harness exposes three rungs. When a skill sets a *mid-tier floor* — superpowers' subagent-driven-development floors reviewers and prose-driven implementers there — that mid-tier floor maps to \`${mid}\`. The cheap rung sits below it, so it does not satisfy that floor. Treat it as a floor and not a ceiling — step up to the top rung when the diff or the decision carries real risk, not for every review.` : "This harness exposes two rungs, not three. When a skill sets a *mid-tier floor* — superpowers' subagent-driven-development floors reviewers and prose-driven implementers there — the cheap rung satisfies it: nothing on this list sits below it, so the floor cannot push you up to the top rung. Treat it as a floor and not a ceiling — step up when the diff or the decision carries real risk, not for every review."}

This includes the \`Explore\` search agent, which carries no model of its own: dispatch it with \`model: ${cheapest}\` unless the search genuinely needs a stronger tier. Omitting \`model:\` makes it inherit this session's model, which may be a tier you did not want to spend on grep work.`;

/**
 * The catalog block for `provider`, or null when there is nothing trustworthy
 * to say. Null means the caller injects nothing at all.
 */
export function buildLadder(provider: string | undefined): string | null {
	const catalog = provider ? CATALOGS[provider] : undefined;
	if (!catalog) return null;
	return `${HEADING}\n\n${catalog.rungs}\n\n${doctrine(catalog.cheapest, catalog.mid)}`;
}

export default function (pi: ExtensionAPI) {
	pi.on("before_agent_start", async (event, ctx) => {
		const ladder = buildLadder(ctx.model?.provider);
		if (!ladder) return;
		return { systemPrompt: event.systemPrompt + `\n\n${ladder}\n` };
	});
}
