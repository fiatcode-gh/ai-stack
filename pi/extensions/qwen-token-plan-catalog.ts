/**
 * ai-stack — qwen-token-plan-catalog extension (pi adapter)
 *
 * Replaces pi's bundled `qwen-token-plan` catalog — the fifteen-model Team
 * Edition list — with this subscription's Personal Edition entitlement.
 * `pi.registerProvider(name, { models })` replaces ALL existing models for
 * the provider; unregistering restores the bundled ones.
 *
 * Why this exists: the 2026-07-30 model-ladder spec rejected exactly this
 * extension because the entitlement was then a strict subset of pi's bundled
 * catalog, so access needed nothing. By 2026-08-03 the entitlement had grown
 * two models pi does not know (`qwen3.8-max`, `deepseek-v4-flash-0731`)
 * while nine of the bundled fifteen left the plan. The bundled catalog became
 * wrong in both directions, and access to `deepseek-v4-flash-0731` required
 * the replacement. See
 * docs/superpowers/specs/2026-08-03-qwen-token-plan-catalog-design.md.
 *
 * Curation rules:
 * - Exact-string entitlement ids only. The Token Plan is a strict allowlist:
 *   `deepseek-v4-flash-0731` is the granted DeepSeek Flash; the bare
 *   `deepseek-v4-flash` is NOT on this plan.
 * - Audio and image models are excluded because pi cannot use them
 *   (qwen-audio-3.0-tts-plus, wan2.7-image, wan2.7-image-pro).
 * - Metadata for ids pi bundles is copied verbatim from pi's bundled catalog
 *   (pi 0.83.0); new ids carry their published parameters.
 *
 * Verified 2026-08-03 against `GET /compatible-mode/v1/models` on the live
 * key: HTTP 200, eleven ids. When /model looks wrong after a plan change,
 * re-run the probe, update CATALOG, and update this date:
 *
 *   curl -sS -H "Authorization: Bearer <key>" \
 *     https://token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/models
 *
 * The registration deliberately omits apiKey, baseUrl, api, and streamSimple
 * so the bundled provider's Singapore endpoint, openai-completions API, and
 * the stored auth.json credential stay intact. Cost is zero everywhere: this
 * is a subscription, and the registry's cost data cannot rank it.
 */
import type { ExtensionAPI, ProviderModelConfig } from "@earendil-works/pi-coding-agent";

const BASE_URL =
	"https://token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1";

export const CATALOG: ProviderModelConfig[] = [
	{
		id: "qwen3.8-max-preview",
		name: "Qwen3.8 Max Preview",
		api: "openai-completions",
		baseUrl: BASE_URL,
		compat: {
			thinkingFormat: "qwen",
			supportsDeveloperRole: false,
			supportsStore: false,
			supportsReasoningEffort: true,
		},
		thinkingLevelMap: { minimal: null, low: "low", medium: "medium", high: null, xhigh: "xhigh", max: null },
		reasoning: true,
		input: ["text", "image"],
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		contextWindow: 1000000,
		maxTokens: 131072,
	},
	{
		// GA sibling of qwen3.8-max-preview; same shape, no published delta
		// pi cares about.
		id: "qwen3.8-max",
		name: "Qwen3.8 Max",
		api: "openai-completions",
		baseUrl: BASE_URL,
		compat: {
			thinkingFormat: "qwen",
			supportsDeveloperRole: false,
			supportsStore: false,
			supportsReasoningEffort: true,
		},
		thinkingLevelMap: { minimal: null, low: "low", medium: "medium", high: null, xhigh: "xhigh", max: null },
		reasoning: true,
		input: ["text", "image"],
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		contextWindow: 1000000,
		maxTokens: 131072,
	},
	{
		id: "qwen3.7-max",
		name: "Qwen3.7 Max",
		api: "openai-completions",
		baseUrl: BASE_URL,
		compat: {
			thinkingFormat: "qwen",
			supportsDeveloperRole: false,
			supportsStore: false,
			supportsReasoningEffort: false,
		},
		reasoning: true,
		input: ["text"],
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		contextWindow: 1000000,
		maxTokens: 131072,
	},
	{
		id: "qwen3.7-plus",
		name: "Qwen3.7 Plus",
		api: "openai-completions",
		baseUrl: BASE_URL,
		compat: {
			thinkingFormat: "qwen",
			supportsDeveloperRole: false,
			supportsStore: false,
			supportsReasoningEffort: false,
		},
		reasoning: true,
		input: ["text", "image"],
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		contextWindow: 1000000,
		maxTokens: 65536,
	},
	{
		id: "qwen3.6-flash",
		name: "Qwen3.6 Flash",
		api: "openai-completions",
		baseUrl: BASE_URL,
		compat: {
			thinkingFormat: "qwen",
			supportsDeveloperRole: false,
			supportsStore: false,
			supportsReasoningEffort: false,
		},
		reasoning: true,
		input: ["text", "image"],
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		contextWindow: 1000000,
		maxTokens: 65536,
	},
	{
		id: "glm-5.2",
		name: "GLM-5.2",
		api: "openai-completions",
		baseUrl: BASE_URL,
		compat: {
			thinkingFormat: "qwen",
			supportsDeveloperRole: false,
			supportsStore: false,
			supportsReasoningEffort: true,
		},
		thinkingLevelMap: { minimal: null, low: null, medium: null, high: "high", xhigh: null, max: "max" },
		reasoning: true,
		input: ["text"],
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		contextWindow: 1000000,
		maxTokens: 131072,
	},
	{
		id: "deepseek-v4-pro",
		name: "DeepSeek V4 Pro",
		api: "openai-completions",
		baseUrl: BASE_URL,
		compat: {
			thinkingFormat: "qwen",
			supportsDeveloperRole: false,
			supportsStore: false,
			supportsReasoningEffort: true,
		},
		thinkingLevelMap: { minimal: null, low: null, medium: null, high: "high", xhigh: null, max: "max" },
		reasoning: true,
		input: ["text"],
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		contextWindow: 1000000,
		maxTokens: 384000,
	},
	{
		// Based on the bundled deepseek-v4-flash entry (the bare id is NOT
		// entitled on this plan), with the Alibaba model page limits and the
		// compat migrated from the retired models.json override.
		id: "deepseek-v4-flash-0731",
		name: "DeepSeek V4 Flash 0731",
		api: "openai-completions",
		baseUrl: BASE_URL,
		compat: {
			thinkingFormat: "deepseek",
			supportsDeveloperRole: false,
			supportsStore: false,
			supportsReasoningEffort: true,
			requiresReasoningContentOnAssistantMessages: true,
			supportsLongCacheRetention: true,
		},
		thinkingLevelMap: { minimal: null, low: null, medium: null, high: "high", xhigh: null, max: "max" },
		reasoning: true,
		input: ["text"],
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		contextWindow: 1000000,
		maxTokens: 393216,
	},
];

export default function (pi: ExtensionAPI) {
	pi.registerProvider("qwen-token-plan", { models: CATALOG });
}
