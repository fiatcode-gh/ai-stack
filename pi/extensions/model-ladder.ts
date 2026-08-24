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
 * The ladder runs DOWN only. The session's live model is the ceiling: the
 * catalog is sliced at the live rung, so the injected text names that rung and
 * the rungs below it and nothing above, and the doctrine says to dispatch at
 * or below the ceiling, escalating only within the visible list when a cheaper
 * rung gets stuck. Spend stays at or below the tier the session itself runs
 * on — a mid-model session never dispatches onto the top rung, because the top
 * rung is never in front of it. A session on the top rung gets the full
 * ladder; a session on the cheapest rung gets the single-model directive,
 * because one rung cannot be ranked.
 *
 * The catalog follows the ACTIVE provider. `before_agent_start` fires once per
 * turn and its `ctx.model` is the live model, so a mid-session `/model` switch
 * changes the injected catalog — and re-slices it — with no restart and no
 * cached state.
 *
 * A provider with no curated catalog gets the single-model directive, not a
 * ladder: there are no rungs to rank, so the session's own model is the dispatch
 * target. The "say nothing rather than something wrong" rule the statusline
 * applies to its quota gauges still governs the RUNGS — naming another
 * provider's models would silently dispatch subagents onto a provider the
 * session is not spending on, since every authenticated provider resolves. It
 * does not govern the directive, which names only `ctx.model`'s own
 * provider/model: that is by definition the account being billed, so it cannot
 * leak spend. Injecting nothing at all was the earlier behavior and it was
 * worse, because a controller with no doctrine does not stay silent — it
 * improvises a ladder from whatever it can discover. On a `deepseek` session
 * (2026-08-04) that meant reading pi's models-store.json and then flooring all
 * eleven dispatches, reviewers included, onto the cheapest model, with nothing
 * in the transcript marking the ladder as absent.
 *
 * The one case that still injects nothing is an uncurated provider whose live
 * model id is unknown: there is no model to name.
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
 * durable tiers. Do not sort either provider by registry cost. `rungs` is an
 * array, strongest first; each entry carries the canonical ref and the rendered
 * prose without a rung number — rendering numbers them, so a slice renumbers
 * itself from 1.
 *
 * Both providers expose three rungs, so the doctrine names a mid-tier floor
 * directly — Terra on Codex, qwen3.7-max on the Qwen plan — with the cheap rung
 * sitting below it. `mid` is therefore REQUIRED on every catalog. The ceiling
 * keeps the floor clause safe by construction: a ladder renders only when the
 * slice has at least two rungs, so the session sits on the top or the mid
 * rung, and `mid` is visible in both slices (on a mid session it IS the
 * ceiling); a cheapest-rung session renders the directive, which carries no
 * floor clause. The floor can therefore never demand more than the ceiling.
 * Slicing itself handles any rung count mechanically, but a future two-rung
 * provider still cannot carry this doctrine unchanged — its floor clause would
 * name a `mid` the provider does not have, exactly the unsourced capability
 * claim this header forbids. Such a provider must adapt the doctrine (map the
 * floor to the ceiling, or drop the clause), not invent a `mid`.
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
 * qwen3.8-max is the GA release of the preview generation and the dispatch
 * flagship; its preview sibling qwen3.8-max-preview left the plan on
 * 2026-08-11 (verified against the live probe), so the GA needs no sibling
 * ranking note. The preview's limited-time 10x Boost and night discount
 * stayed unencoded in the rungs for the same reason as always: a limited-time
 * credit claim injected into every system prompt goes stale silently. The
 * plan also grants glm-5.2 and deepseek-v4-pro, both deliberately unlisted:
 * neither can be ranked against the Qwen rungs from any published source.
 * glm-5.2 was additionally the zai top rung while zai was authenticated here,
 * keeping one model name out of two quota pools; that reason expired with
 * zai, the ranking one did not. The plan grants seven text models; pi's
 * bundled catalog is replaced by `qwen-token-plan-catalog.ts` (see that
 * file's header for the dated probe), so `/model` already lists only the
 * entitlement. The "Dispatch only models from this list" clause is the belt
 * to those suspenders.
 * Verified 2026-08-11 against GET /compatible-mode/v1/models on the live key.
 *
 * The single-model directive therefore covers three distinct cases, and the
 * text is deliberately identical for all of them — it asserts only "dispatch
 * on this session's model", which needs no capability claim and no entitlement
 * context:
 *
 *   1. A CURATED provider whose live model is not one of its rungs —
 *      qwen-token-plan's default `deepseek-v4-flash-0731` and the other entitled
 *      non-rungs (`deepseek-v4-pro`, `glm-5.2`, `qwen3.7-plus`).
 *   2. An UNCURATED provider with a live model id — e.g. the `deepseek`
 *      provider, which has no catalog here.
 *   3. A CURATED provider whose live model is its CHEAPEST rung: nothing below
 *      it, nothing to rank, so the directive is the honest shape.
 *
 * The directive says "this provider's other models", not "the plan's": case 2
 * providers need not be subscriptions, so an entitlement-flavored word would be
 * a claim the extension cannot make. Both checks run against the live model
 * every turn, so a mid-session `/model` switch swaps the injection with no
 * restart and no cached state.
 *
 * Case 2 is a fallback, NOT a substitute for a catalog. It pins a session to one
 * model, so a provider that really does expose several rungs loses them until
 * someone adds its entry — `deepseek` today ships flash and pro, and under the
 * directive alone pro is unreachable for dispatch. Add the catalog when a
 * provider becomes a daily driver; the directive only guarantees the controller
 * is never left to invent a ladder.
 *
 * Ordering aside, both providers' rung refs are checked against pi-ai's bundled
 * provider data only by hand. There is deliberately no drift test: a stale ref
 * passed on a dispatch (`model:`, which the doctrine below mandates) comes back
 * as a visible "Model not found" tool result listing the available models
 * (pi-subagents index.js, resolveModel + the modelFromParams branch). The silent
 * fallback-to-parent path is the frontmatter pin, which pi/agents/Explore.md
 * exists to strip. So drift here is self-reporting at first dispatch.
 *
 * harness-bound: enumerates the model catalog exposed by pi's provider
 * registry, an inventory that only exists inside this harness's process.
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

/** One ladder rung as rendered into the system prompt. */
export interface Rung {
	/** Canonical provider/model ref, e.g. "qwen-token-plan/qwen3.8-max". */
	ref: string;
	/** Rendered rung prose — ref and description, without the rung number. */
	text: string;
}

export interface Catalog {
	/** Rungs, strongest first, one entry each. The last entry is the cheapest. */
	rungs: Rung[];
	/**
	 * Canonical ref of the rung the dispatch doctrine's mid-tier floor maps to.
	 * Required: every catalog here is three-rung. See the header before adding a
	 * two-rung provider — its floor clause needs adapting, not a made-up mid.
	 */
	mid: string;
}

/**
 * Keyed by `Model.provider`. Only the providers authenticated on this harness
 * appear; every other provider deliberately has no entry.
 *
 * `deepseek` is the case that looks like an oversight and is not. It is
 * authenticated AND the harness default, yet has no entry BY CHOICE
 * (2026-08-07): its sessions are meant to stay single-tier, so `buildLadder`
 * takes the uncurated path and every dispatch runs on the session's own model
 * via the single-model directive. Do not add a `deepseek` catalog to "fix"
 * dispatches all landing on one rung — that IS the intent, decided per
 * provider.
 */
export const CATALOGS: Record<string, Catalog> = {
	"openai-codex": {
		rungs: [
			{
				ref: "openai-codex/gpt-5.6-sol",
				text: "`openai-codex/gpt-5.6-sol` — flagship, strongest capability for complex coding, computer use, research, and cybersecurity. Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work.",
			},
			{
				ref: "openai-codex/gpt-5.6-terra",
				text: "`openai-codex/gpt-5.6-terra` — balanced model for everyday work, competitive with GPT-5.5 at lower cost. Use for ordinary review and prose-driven implementation.",
			},
			{
				ref: "openai-codex/gpt-5.6-luna",
				text: "`openai-codex/gpt-5.6-luna` — fastest and lowest-cost GPT-5.6 model for clear, repeatable work. Use for bulk implementation and mechanical work.",
			},
		],
		mid: "openai-codex/gpt-5.6-terra",
	},
	"qwen-token-plan": {
		rungs: [
			{
				ref: "qwen-token-plan/qwen3.8-max",
				text: "`qwen-token-plan/qwen3.8-max` — strongest: newest generation and the `max` tier. Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work.",
			},
			{
				ref: "qwen-token-plan/qwen3.7-max",
				text: "`qwen-token-plan/qwen3.7-max` — the `max` tier of the previous generation. Use for ordinary review and prose-driven implementation.",
			},
			{
				ref: "qwen-token-plan/qwen3.6-flash",
				text: "`qwen-token-plan/qwen3.6-flash` — the `flash` tier: cheap and fast. Use for bulk implementation and mechanical work.",
			},
		],
		mid: "qwen-token-plan/qwen3.7-max",
	},
};

const HEADING =
	"# Models on this harness (most capable / most expensive → cheapest)";

const SINGLE_MODEL_HEADING = "# Models on this harness (single-model session)";

const singleModelDirective = (provider: string, modelId: string): string =>
	`${SINGLE_MODEL_HEADING}\n\nThis session runs on \`${provider}/${modelId}\`. Dispatch subagents on this session's model — pass \`model: ${provider}/${modelId}\` on every dispatch. The model ladder does not apply to this session; this provider's other models are selectable via /model but not used for dispatch.`;

const doctrine = (
	ceiling: string,
	mid: string,
	cheapest: string,
	rungCount: number,
): string =>
	`When you dispatch a subagent, default to the **cheapest rung on this list that fits the job**. The top rung of this list — \`${ceiling}\` — is the ceiling: dispatch on it or below it, never above it. When a cheaper rung gets stuck, escalate within this list, and stop at the ceiling. Subagents here inherit no per-role model, so pass the chosen model explicitly on the dispatch (\`model:\`). Dispatch only models from this list — naming anything else bills a second provider account.

This ladder lists ${rungCount} rungs, strongest first. When a skill sets a *mid-tier floor* — superpowers' subagent-driven-development floors reviewers and prose-driven implementers there — that mid-tier floor maps to \`${mid}\`. The cheap rung sits below it, so it does not satisfy the floor.

This includes the \`Explore\` search agent, which carries no model of its own: dispatch it with \`model: ${cheapest}\` unless the search genuinely needs a stronger tier. Omitting \`model:\` makes it inherit this session's model, which may be a tier you did not want to spend on grep work.`;

/**
 * The bare model id: strips a provider prefix ("qwen-token-plan/qwen3.8-max"
 * -> "qwen3.8-max"), taking everything after the LAST slash; an id with no
 * slash passes through unchanged. pi's ctx.model.id is bare today, but a
 * provider-prefixed id would otherwise fail the rung membership check and
 * silently degrade every curated session to the single-model directive.
 */
export function normalizeModelId(id: string): string {
	const slash = id.lastIndexOf("/");
	return slash === -1 ? id : id.slice(slash + 1);
}

/** Bare model ids of a catalog's rungs, in rung order. */
export function rungIdsOf(catalog: Catalog): string[] {
	return catalog.rungs.map((rung) => normalizeModelId(rung.ref));
}

/** Canonical ref of the cheapest rung, named in the dispatch doctrine. */
export function cheapestOf(catalog: Catalog): string {
	return catalog.rungs[catalog.rungs.length - 1].ref;
}

/**
 * One numbered line per rung. Numbering happens here, at render time, so a
 * slice renumbers itself from 1.
 */
export function renderRungs(rungs: Rung[]): string {
	return rungs.map((rung, i) => `${i + 1}. ${rung.text}`).join("\n");
}

/**
 * The catalog block for `provider`, sliced at `modelId`, or null when there is
 * nothing trustworthy to say. The slice starts at the live rung and runs down;
 * a non-rung model id — or the cheapest rung, which leaves nothing to rank —
 * replaces the ladder with the single-model directive; null means the caller
 * injects nothing at all.
 */
export function buildLadder(
	provider: string | undefined,
	modelId?: string,
): string | null {
	if (!provider) return null;
	const bareId = modelId === undefined ? undefined : normalizeModelId(modelId);
	const catalog = CATALOGS[provider];
	if (!catalog) {
		return bareId ? singleModelDirective(provider, bareId) : null;
	}
	if (bareId === undefined) {
		return `${HEADING}\n\n${renderRungs(catalog.rungs)}\n\n${doctrine(catalog.rungs[0].ref, catalog.mid, cheapestOf(catalog), catalog.rungs.length)}`;
	}
	const idx = rungIdsOf(catalog).indexOf(bareId);
	if (idx === -1) return singleModelDirective(provider, bareId);
	const visible = catalog.rungs.slice(idx);
	if (visible.length < 2) return singleModelDirective(provider, bareId);
	return `${HEADING}\n\n${renderRungs(visible)}\n\n${doctrine(visible[0].ref, catalog.mid, cheapestOf(catalog), visible.length)}`;
}

export default function (pi: ExtensionAPI) {
	pi.on("before_agent_start", async (event, ctx) => {
		const ladder = buildLadder(ctx.model?.provider, ctx.model?.id);
		if (!ladder) return;
		return { systemPrompt: event.systemPrompt + `\n\n${ladder}\n` };
	});
}
