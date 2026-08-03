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
 * shared/agents/GLOBAL.md doctrine, which Claude Code also reads on
 * a different model.
 *
 * Edit CATALOGS when the available models change, and keep the ordering
 * hand-curated: pi's model registry CANNOT rank these, for a different reason
 * per provider. Every qwen-token-plan entry reports cost 0 (the Token Plan is a
 * subscription), so there is nothing there to sort by at all. Codex's listed API
 * prices are real and do happen to descend Sol > Terra > Luna, but they are not
 * what a Plus subscription spends: the observed Plus endpoint has one aggregate
 * weekly window and reveals no model-specific quota weighting, so the price
 * ladder is not the quota ladder. Codex's ordering is grounded instead in the
 * published model pages at https://developers.openai.com/codex/models and
 * https://openai.com/index/gpt-5-6/, where Sol/Terra/Luna are vendor-positioned
 * durable tiers. Do not sort either provider by registry cost.
 *
 * Both providers expose three rungs, so the doctrine names a mid-tier floor
 * directly — Terra on Codex, qwen3.7-max on the Qwen plan — with the cheap rung
 * sitting below it. `mid` is therefore REQUIRED on every catalog, and the
 * two-rung doctrine branch that MiniMax and Z.ai needed is deleted. A future
 * two-rung provider must restore that branch from git history rather than have a
 * `mid` invented for it: a `mid` naming a rung the provider does not have is
 * exactly the unsourced capability claim this header forbids.
 *
 * No rung may carry a capability claim the vendor has not published. Codex's
 * tier descriptions come from the model pages above; the Qwen rungs assert
 * generation and tier only. Do not add a comparison to another vendor's model
 * from recall.
 *
 * Qwen Token Plan is ordered on Qwen's own published naming — generation (3.8 >
 * 3.7 > 3.6) and tier (max > plus > flash) — because Alibaba publishes credit
 * deduction coefficients only on the console subscription page, and every
 * qwen-token-plan entry reports cost 0 (the Token Plan is a subscription).
 * qwen3.8-max is the GA release of the preview generation; its preview sibling
 * qwen3.8-max-preview is still entitled (verified 2026-08-03) and selectable
 * via /model, but deliberately not ranked — the GA supersedes it as the
 * dispatch flagship. The preview's limited-time 10x Boost and night discount
 * stay unencoded in the rungs for the same reason as before: a limited-time
 * credit claim injected into every system prompt goes stale silently. The plan
 * also grants glm-5.2 and deepseek-v4-pro, both deliberately unlisted: neither
 * can be ranked against the Qwen rungs from any published source. glm-5.2 was
 * additionally the zai top rung while zai was authenticated here, keeping one
 * model name out of two quota pools; that reason expired with zai, the ranking
 * one did not. The plan grants eight text models; pi's bundled catalog is
 * replaced by `qwen-token-plan-catalog.ts` (see that file's header for the
 * dated probe), so `/model` already lists only the entitlement. The "Dispatch
 * only models from this list" clause is the belt to those suspenders.
 * Verified 2026-08-03 against GET /compatible-mode/v1/models on the live key.
 *
 * A session whose live model is not one of its provider's rungs gets a
 * single-model directive instead of the ladder: the session model is the
 * dispatch target, and the ladder does not apply. This covers
 * qwen-token-plan's default `deepseek-v4-flash-0731` and the other entitled
 * non-rungs (`deepseek-v4-pro`, `glm-5.2`, `qwen3.7-plus`). The check runs
 * against the live model every turn, so a mid-session `/model` switch swaps
 * the injection with no restart and no cached state.
 *
 * Ordering aside, both providers' rung IDs are checked against pi-ai's bundled
 * provider data only by hand. There is deliberately no drift test: a stale ref
 * passed on a dispatch (`model:`, which the doctrine below mandates) comes back
 * as a visible "Model not found" tool result listing the available models
 * (pi-subagents index.js, resolveModel + the modelFromParams branch). The silent
 * fallback-to-parent path is the frontmatter pin, which pi/agents/Explore.md
 * exists to strip. So drift here is self-reporting at first dispatch.
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export interface Catalog {
	/** Rendered rungs, strongest first, one numbered line each. */
	rungs: string;
	/** Canonical ref of the cheapest rung, named in the dispatch doctrine. */
	cheapest: string;
	/**
	 * Canonical model ref the dispatch doctrine's mid-tier floor maps to.
	 * Required: every catalog here is three-rung. See the header before adding a
	 * two-rung provider — it needs the deleted doctrine branch, not a made-up mid.
	 */
	mid: string;
	/**
	 * Bare model ids the rungs name, one per rung. A session whose live model is
	 * not in this list gets the single-model directive instead of the ladder.
	 */
	rungIds: string[];
}

/**
 * Keyed by `Model.provider`. Only the providers authenticated on this harness
 * appear; every other provider deliberately has no entry.
 */
export const CATALOGS: Record<string, Catalog> = {
	"openai-codex": {
		rungs: [
			"1. `openai-codex/gpt-5.6-sol` — flagship, strongest capability for complex coding, computer use, research, and cybersecurity. Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work.",
			"2. `openai-codex/gpt-5.6-terra` — balanced model for everyday work, competitive with GPT-5.5 at lower cost. Use for ordinary review and prose-driven implementation.",
			"3. `openai-codex/gpt-5.6-luna` — fastest and lowest-cost GPT-5.6 model for clear, repeatable work. Use for bulk implementation and mechanical work.",
		].join("\n"),
		cheapest: "openai-codex/gpt-5.6-luna",
		mid: "openai-codex/gpt-5.6-terra",
		rungIds: ["gpt-5.6-sol", "gpt-5.6-terra", "gpt-5.6-luna"],
	},
	"qwen-token-plan": {
		rungs: [
			"1. `qwen-token-plan/qwen3.8-max` — strongest: newest generation and the `max` tier. Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work.",
			"2. `qwen-token-plan/qwen3.7-max` — the `max` tier of the previous generation. Use for ordinary review and prose-driven implementation.",
			"3. `qwen-token-plan/qwen3.6-flash` — the `flash` tier: cheap and fast. Use for bulk implementation and mechanical work.",
		].join("\n"),
		cheapest: "qwen-token-plan/qwen3.6-flash",
		mid: "qwen-token-plan/qwen3.7-max",
		rungIds: ["qwen3.8-max", "qwen3.7-max", "qwen3.6-flash"],
	},
};

const HEADING =
	"# Models on this harness (most capable / most expensive → cheapest)";

const SINGLE_MODEL_HEADING =
	"# Models on this harness (single-model session)";

const singleModelDirective = (provider: string, modelId: string): string =>
	`${SINGLE_MODEL_HEADING}\n\nThis session runs on \`${provider}/${modelId}\`. Dispatch subagents on this session's model — pass \`model: ${provider}/${modelId}\` on every dispatch. The model ladder does not apply to this session; the plan's other models are selectable via /model but not used for dispatch.`;

const doctrine = (cheapest: string, mid: string): string =>
	`When you dispatch a subagent, default it to the **cheapest tier that fits the job** and step up a tier for judgment-heavy work or when a cheaper tier gets stuck. Subagents here inherit no per-role model, so pass the chosen model explicitly on the dispatch (\`model:\`). Dispatch only models from this list — naming anything else bills a second provider account.

This harness exposes three rungs. When a skill sets a *mid-tier floor* — superpowers' subagent-driven-development floors reviewers and prose-driven implementers there — that mid-tier floor maps to \`${mid}\`. The cheap rung sits below it, so it does not satisfy that floor. Treat it as a floor and not a ceiling — step up to the top rung when the diff or the decision carries real risk, not for every review.

This includes the \`Explore\` search agent, which carries no model of its own: dispatch it with \`model: ${cheapest}\` unless the search genuinely needs a stronger tier. Omitting \`model:\` makes it inherit this session's model, which may be a tier you did not want to spend on grep work.`;

/**
 * The catalog block for `provider`, or null when there is nothing trustworthy
 * to say. A non-rung model id replaces the ladder with the single-model
 * directive; null means the caller injects nothing at all.
 */
export function buildLadder(
	provider: string | undefined,
	modelId?: string,
): string | null {
	if (!provider) return null;
	const catalog = CATALOGS[provider];
	if (!catalog) return null;
	if (modelId && !catalog.rungIds.includes(modelId)) {
		return singleModelDirective(provider, modelId);
	}
	return `${HEADING}\n\n${catalog.rungs}\n\n${doctrine(catalog.cheapest, catalog.mid)}`;
}

export default function (pi: ExtensionAPI) {
	pi.on("before_agent_start", async (event, ctx) => {
		const ladder = buildLadder(ctx.model?.provider, ctx.model?.id);
		if (!ladder) return;
		return { systemPrompt: event.systemPrompt + `\n\n${ladder}\n` };
	});
}
