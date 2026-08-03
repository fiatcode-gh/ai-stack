// Tests for pi/extensions/qwen-token-plan-catalog.ts. Dependency-free: Node's
// native TS type-stripping loads the .ts directly (only import type is erased).
// Run: node tests/qwen-token-plan-catalog.test.mjs
import catalogExtension, { CATALOG } from "../pi/extensions/qwen-token-plan-catalog.ts";

let n = 0;
let fails = 0;
function check(name, cond) {
	n++;
	if (cond) console.log(`ok   - ${name}`);
	else {
		fails++;
		console.log(`FAIL - ${name}`);
	}
}

// The entitlement snapshot, verified 2026-08-03 against GET
// /compatible-mode/v1/models on the live key. Exact-string allowlist: any
// drift here must be deliberate, with the probe re-run and the extension
// header re-dated.
const ENTITLED_TEXT_MODELS = [
	"qwen3.8-max",
	"qwen3.8-max-preview",
	"qwen3.7-max",
	"qwen3.7-plus",
	"qwen3.6-flash",
	"glm-5.2",
	"deepseek-v4-pro",
	"deepseek-v4-flash-0731",
];

check(
	"catalog has exactly the eight entitled text models",
	CATALOG.map((m) => m.id).sort().join(",") === [...ENTITLED_TEXT_MODELS].sort().join(","),
);

// No id outside the entitlement may appear. The bundled catalog's Team extras
// and the bare flash id are exactly what this extension removes from /model.
const FORBIDDEN = [
	"deepseek-v4-flash",
	"deepseek-v3.2",
	"qwen3.6-plus",
	"glm-5",
	"glm-5.1",
	"kimi-k2.5",
	"kimi-k2.6",
	"kimi-k2.7-code",
	"MiniMax-M2.5",
	"wan2.7-image",
	"wan2.7-image-pro",
	"qwen-audio-3.0-tts-plus",
];
const ids = CATALOG.map((m) => m.id);
for (const id of FORBIDDEN) {
	check(`catalog excludes ${id}`, !ids.includes(id));
}

// Common shape: subscription pricing, reasoning on, completions API, the
// Singapore gateway, 1M context.
for (const m of CATALOG) {
	check(`${m.id}: zero cost (subscription)`, m.cost.input === 0 && m.cost.output === 0 && m.cost.cacheRead === 0 && m.cost.cacheWrite === 0);
	check(`${m.id}: reasoning enabled`, m.reasoning === true);
	check(`${m.id}: openai-completions`, m.api === "openai-completions");
	check(`${m.id}: Singapore token-plan gateway`, m.baseUrl === "https://token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1");
	check(`${m.id}: 1M context`, m.contextWindow === 1000000);
}

// deepseek-v4-flash-0731: the model this extension exists for. Alibaba model
// page: 1M input / 393216 max output. Compat migrated from the retired
// models.json override.
const flash = CATALOG.find((m) => m.id === "deepseek-v4-flash-0731");
check("flash-0731: maxTokens 393216", flash.maxTokens === 393216);
check("flash-0731: text-only input", flash.input.join(",") === "text");
check("flash-0731: thinkingFormat deepseek", flash.compat.thinkingFormat === "deepseek");
check("flash-0731: reasoning content replayed on assistant messages", flash.compat.requiresReasoningContentOnAssistantMessages === true);
check("flash-0731: long cache retention", flash.compat.supportsLongCacheRetention === true);
check("flash-0731: reasoning_effort supported", flash.compat.supportsReasoningEffort === true);
check(
	"flash-0731: thinking levels high/max only",
	flash.thinkingLevelMap.high === "high" &&
		flash.thinkingLevelMap.max === "max" &&
		flash.thinkingLevelMap.minimal === null &&
		flash.thinkingLevelMap.low === null &&
		flash.thinkingLevelMap.medium === null &&
		flash.thinkingLevelMap.xhigh === null,
);

// qwen3.8-max mirrors its preview sibling (GA release, no published delta pi
// cares about).
const ga = CATALOG.find((m) => m.id === "qwen3.8-max");
const preview = CATALOG.find((m) => m.id === "qwen3.8-max-preview");
check(
	"qwen3.8-max mirrors qwen3.8-max-preview",
	JSON.stringify({ ...ga, id: null, name: null }) === JSON.stringify({ ...preview, id: null, name: null }),
);
check("qwen3.8-max named Qwen3.8 Max", ga.name === "Qwen3.8 Max");

// Composed path: the default export registers the catalog on the bundled
// provider id and overrides nothing else.
let registered = null;
catalogExtension({ registerProvider: (name, config) => { registered = { name, config }; } });
check("registers on qwen-token-plan", registered?.name === "qwen-token-plan");
check("registers exactly the catalog", registered?.config?.models === CATALOG);
check("registers no apiKey override", !("apiKey" in (registered?.config ?? {})));
check("registers no baseUrl override", !("baseUrl" in (registered?.config ?? {})));

console.log(`\n${n - fails}/${n} passed`);
if (fails > 0) process.exit(1);
