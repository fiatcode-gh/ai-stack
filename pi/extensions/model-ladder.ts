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
 * hand-curated: pi's model registry CANNOT rank these. Codex's listed API
 * prices are real and do happen to descend Sol > Terra > Luna, but they are not
 * what a Plus subscription spends: the observed Plus endpoint has one aggregate
 * weekly window and reveals no model-specific quota weighting, so the price
 * ladder is not the quota ladder. Codex's ordering is grounded instead in the
 * published model pages at https://developers.openai.com/codex/models and
 * https://openai.com/index/gpt-5-6/, where Sol/Terra/Luna are vendor-positioned
 * durable tiers. Do not sort by registry cost. `rungs` is an array, strongest
 * first; each entry carries the canonical ref and the rendered prose without a
 * rung number — rendering numbers them, so a slice renumbers itself from 1.
 *
 * Codex exposes three rungs, so the doctrine names a mid-tier floor directly —
 * Terra on Codex — with the cheap rung sitting below it. `mid` is therefore
 * REQUIRED on every catalog. The ceiling keeps the floor clause safe by
 * construction: a ladder renders only when the slice has at least two rungs, so
 * the session sits on the top or the mid rung, and `mid` is visible in both
 * slices (on a mid session it IS the ceiling); a cheapest-rung session renders
 * the directive, which carries no floor clause. The floor can therefore never
 * demand more than the ceiling. Slicing itself handles any rung count
 * mechanically, but a future two-rung provider still cannot carry this
 * doctrine unchanged — its floor clause would name a `mid` the provider does
 * not have, exactly the unsourced capability claim this header forbids. Such a
 * provider must adapt the doctrine (map the floor to the ceiling, or drop the
 * clause), not invent a `mid`.
 *
 *
 * `ollama-cloud` is the two-rung case, and the one that introduces the SECOND
 * dispatch axis. The provider serves nineteen models (verified live 2026-09-01
 * against GET https://ollama.com/v1/models; the package's baked-in
 * models.generated.ts is a stale 2026-08-08 fallback that pi overlays on
 * startup, so do not curate from it). Only two are ranked here, and the
 * ordering rests on Z.ai's own tier naming — `flash` is the fast/light class of
 * a generation — plus parameter counts served by POST /api/show: glm-5.3 is
 * 753B, glm-5.3-flash is 321B, both at a 1M-token context.
 *
 * Do not sort this provider by registry cost either, and for a sharper reason
 * than Codex's: GET /api/usage reports the plan as session and weekly windows,
 * each a 0-1 fraction of a cap counted in REQUEST COUNTS, with four-week
 * activity.cost at 0.00000 across 3,175 requests. A cheaper rung therefore
 * saves no measurable quota at all. The ladder here buys role fit and latency,
 * never spend, and no rung may imply otherwise.
 *
 * The rendered HEADING and the Explore clause were stripped of cost wording for
 * the same reason (2026-09-01). Neither provider's ladder is a spend ordering —
 * this header says as much about Codex two paragraphs up — so claiming one in
 * the injected text contradicted the module's own findings. `cheapest` survives
 * only as this module's POSITIONAL name for the last rung (see `cheapestOf` and
 * "the cheapest rung on this list"), which the doctrine defines by position and
 * never by price. pi/docs/LADDER-CHECK.md pastes the heading verbatim into its
 * live-injection prompt, so changing the heading means changing that doc in the
 * same commit; a test pins the pair.
 *
 * With two rungs `mid` maps to the CEILING, the adaptation prescribed above.
 * Pointing it at the cheap rung renders "the floor maps to glm-5.3-flash. The
 * cheap rung sits below it" — the cheap rung below itself, and a floor that
 * every rung satisfies.
 *
 * `effortLadder` exists because two rungs cannot carry the three tiers
 * flow-executing-plans asks for (cheapest capable / stronger / strongest), and
 * a session already ON the cheapest rung has no model axis left at all.
 * Reasoning effort supplies one. Effort cannot ride inside the model ref:
 * pi-subagents' resolveModel matches exact ids then fuzzy, so
 * "ollama-cloud/glm-5.3-flash:low" resolves to an error string. The
 * provider/model:thinking suffix works on the agent-file frontmatter path, not
 * on the Agent tool's model: parameter. Per-dispatch effort goes through the
 * separate thinking: parameter, and when it is omitted the subagent INHERITS
 * the parent's level — which is why the instruction has to be injected at all.
 *
 * Levels were measured, not assumed. A five-task scored sweep on glm-5.3-flash
 * put `low` at 15/15 for 459 output tokens, `medium` at 10,790 tokens for no
 * better score, `high` at 14/15 for 995, and thinking `off` at 3/15 because it
 * rambles in the content rather than shortening it. So the ladder is low and
 * high; medium is skipped, and max is banned by standing user rule (models
 * hallucinate and drift there). Note pi's `xhigh` maps to wire `max` here, so
 * settings must not default to it.
 *
 * A third rung was tested and rejected: nemotron-3-super (NVIDIA's published
 * "120B open MoE model activating just 12B parameters") scored 14/15 on the
 * same harness, exactly tying glm-5.3-flash. Neither cheaper nor weaker is not
 * a tier. Do not add it back without evidence of a real capability gap — and
 * note that adding any rung BELOW glm-5.3-flash relies on the test suite's
 * whole-token ref matching, because glm-5.3 is a substring of glm-5.3-flash.
 *
 * No rung may carry a capability claim the vendor has not published. Codex's
 * tier descriptions come from the model pages above. Do not add a comparison
 * to another vendor's model from recall.
 *
 * The single-model directive therefore covers three distinct cases, and the
 * text is identical unless the catalog supplies an `effortLadder` — it asserts
 * only "dispatch on this session's model", which needs no capability claim and
 * no entitlement context:
 *
 *   1. A CURATED provider whose live model is not one of its rungs.
 *   2. An UNCURATED provider with a live model id — e.g. the `deepseek`
 *      provider, which has no catalog here.
 *   3. A CURATED provider whose live model is its CHEAPEST rung: nothing below
 *      it, nothing to rank, so the directive is the honest shape.
 *
 * Case 3 is the ONLY case that may carry the effort paragraph, and the
 * restriction is structural, not stylistic. Case 2 has no catalog, so there is
 * no field to read. Case 1 has a catalog, but the live model is not one of its
 * rungs, so its tier is unknown — naming a bulk and a review level for an
 * unranked model would be exactly the unsourced claim this header forbids
 * everywhere else. Only on the cheapest rung is the model both ranked AND out
 * of cheaper alternatives, which is precisely when effort has to carry the
 * tiers that models no longer can. Do not widen the call site: a test pins the
 * behavior of all three.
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
 * Ordering aside, rung refs are checked against pi-ai's bundled provider data
 * only by hand. There is deliberately no drift test: a stale ref passed on a
 * dispatch (`model:`, which the doctrine below mandates) comes back as a
 * visible "Model not found" tool result listing the available models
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
	/** Canonical provider/model ref, e.g. "openai-codex/gpt-5.6-sol". */
	ref: string;
	/** Rendered rung prose — ref and description, without the rung number. */
	text: string;
}

/**
 * Thinking levels a rung may be dispatched at. `xhigh` and `max` are absent by
 * standing rule (2026-09-01): models hallucinate and drift at maximum effort,
 * and pi's `xhigh` resolves to wire `max` on ollama-cloud's GLM models. Leaving
 * them out means a banned level fails to type-check rather than merely being
 * discouraged in a comment. `off` does type-check, but measured badly on
 * glm-5.3-flash (3/15) — it rambles in the content instead of shortening it.
 */
export type DispatchEffort = "off" | "low" | "medium" | "high";

export interface Catalog {
	/** Rungs, strongest first, one entry each. The last entry is the cheapest. */
	rungs: Rung[];
	/**
	 * Canonical ref of the rung the dispatch doctrine's mid-tier floor maps to.
	 * Required. On a three-rung catalog it is the middle rung; on a two-rung one
	 * it maps to the CEILING — the adaptation the header prescribes — never a
	 * made-up middle model. See the header before adding a provider.
	 */
	mid: string;
	/**
	 * Optional. When the session's live model IS this catalog's cheapest rung
	 * there is no model below it, so the single-model directive substitutes an
	 * effort ladder on the SAME model: `bulk` for implementation, mechanical
	 * work, and Explore; `review` for review and judgment-heavy work. Omit it on
	 * a provider where effort is not a usable axis — the directive then renders
	 * exactly as it always did, which is why `openai-codex` sets nothing.
	 */
	effortLadder?: { bulk: DispatchEffort; review: DispatchEffort };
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
	"ollama-cloud": {
		rungs: [
			{
				ref: "ollama-cloud/glm-5.3",
				text: "`ollama-cloud/glm-5.3` — the full GLM 5.3 (753B parameters, 1M-token context). Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work.",
			},
			{
				ref: "ollama-cloud/glm-5.3-flash",
				text: "`ollama-cloud/glm-5.3-flash` — the `flash` tier of the same generation (321B parameters, 1M-token context, vision). Use for bulk implementation, mechanical work, and `Explore` searches; dispatch it with `thinking: low`.",
			},
		],
		mid: "ollama-cloud/glm-5.3",
		effortLadder: { bulk: "low", review: "high" },
	},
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
};

const HEADING =
	"# Models on this harness (most capable → cheapest)";

const SINGLE_MODEL_HEADING = "# Models on this harness (single-model session)";

const singleModelDirective = (
	provider: string,
	modelId: string,
	effort?: { bulk: DispatchEffort; review: DispatchEffort },
): string => {
	const base = `${SINGLE_MODEL_HEADING}\n\nThis session runs on \`${provider}/${modelId}\`. Dispatch subagents on this session's model — pass \`model: ${provider}/${modelId}\` on every dispatch. The model ladder does not apply to this session; this provider's other models are selectable via /model but not used for dispatch.`;
	if (!effort) return base;
	return `${base}\n\nNo model sits below this one on this provider, so vary **reasoning effort** instead of model. Pass \`thinking: ${effort.bulk}\` for bulk implementation, mechanical edits, and \`Explore\` searches. Pass \`thinking: ${effort.review}\` for review and judgment-heavy work. Omitting \`thinking:\` makes the subagent inherit this session's level. When a skill maps intent onto tiers — cheapest capable, stronger, strongest — read those as effort levels here, not as models.`;
};

const doctrine = (
	ceiling: string,
	mid: string,
	cheapest: string,
	rungCount: number,
): string =>
	`When you dispatch a subagent, default to the **cheapest rung on this list that fits the job**. The top rung of this list — \`${ceiling}\` — is the ceiling: dispatch on it or below it, never above it. When a cheaper rung gets stuck, escalate within this list, and stop at the ceiling. Subagents here inherit no per-role model, so pass the chosen model explicitly on the dispatch (\`model:\`). Dispatch only models from this list — naming anything else bills a second provider account.

This ladder lists ${rungCount} rungs, strongest first. When a skill sets a *mid-tier floor* — superpowers' subagent-driven-development floors reviewers and prose-driven implementers there — that mid-tier floor maps to \`${mid}\`. The cheap rung sits below it, so it does not satisfy the floor.

This includes the \`Explore\` search agent, which carries no model of its own: dispatch it with \`model: ${cheapest}\` unless the search genuinely needs a stronger tier. Omitting \`model:\` makes it inherit this session's model, which may be a stronger tier than grep work needs.`;

/**
 * The bare model id: strips a provider prefix ("openai-codex/gpt-5.6-sol"
 * -> "gpt-5.6-sol"), taking everything after the LAST slash; an id with no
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
	if (visible.length < 2)
		return singleModelDirective(provider, bareId, catalog.effortLadder);
	return `${HEADING}\n\n${renderRungs(visible)}\n\n${doctrine(visible[0].ref, catalog.mid, cheapestOf(catalog), visible.length)}`;
}

export default function (pi: ExtensionAPI) {
	pi.on("before_agent_start", async (event, ctx) => {
		const ladder = buildLadder(ctx.model?.provider, ctx.model?.id);
		if (!ladder) return;
		return { systemPrompt: event.systemPrompt + `\n\n${ladder}\n` };
	});
}
