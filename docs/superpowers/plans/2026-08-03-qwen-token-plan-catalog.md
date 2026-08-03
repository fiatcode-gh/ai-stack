# Qwen Token Plan Catalog Implementation Plan

> Execute with pi-executing-plans, task by task.

**Goal:** Replace pi's bundled fifteen-model Team Edition catalog for the provider `qwen-token-plan` with the verified eight-model Personal Edition entitlement, so `deepseek-v4-flash-0731` becomes selectable and unentitled ids leave `/model`.

**Spec:** `docs/superpowers/specs/2026-08-03-qwen-token-plan-catalog-design.md`

## Global constraints

- Entitlement is an exact-string allowlist (verified 2026-08-03 via `GET https://token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/models` on the live key, HTTP 200, 11 ids; Beijing gateway rejects the key). Text models granted: `qwen3.8-max`, `qwen3.8-max-preview`, `qwen3.7-max`, `qwen3.7-plus`, `qwen3.6-flash`, `glm-5.2`, `deepseek-v4-pro`, `deepseek-v4-flash-0731`. The bare `deepseek-v4-flash` is NOT granted.
- Excluded from the catalog although entitled: `qwen-audio-3.0-tts-plus`, `wan2.7-image`, `wan2.7-image-pro` (pi cannot use them).
- Every entry: `cost` all zeroes (subscription), `reasoning: true`, `api: "openai-completions"`, `baseUrl` the Singapore gateway, `contextWindow: 1000000`.
- Provider registration omits `apiKey`, `baseUrl`, `api`, `streamSimple` — the bundled provider's endpoint, API, and stored `auth.json` credential must stay intact.
- `deepseek-v4-flash-0731` carries `maxTokens: 393216` (Alibaba model page) and the compat migrated from the retired `models.json` override: `thinkingFormat: "deepseek"`, `requiresReasoningContentOnAssistantMessages: true`, `supportsLongCacheRetention: true`.
- Tests are dependency-free Node using native TS type-stripping (house style of `tests/model-ladder.test.mjs`), registered in `tests/run.sh`.
- Do not touch `~/.pi/agent/models-store.json` (pi maintains it). Do not touch model-ladder's `CATALOGS` (`-0731` stays out of the rungs; dispatch doctrine unchanged).
- The working tree carries unrelated uncommitted WIP (pi-skills, srcery theme). Stage ONLY this plan's files in every commit.

### Task 1: Catalog extension + shape test (red → green)

**Files:** `pi/extensions/qwen-token-plan-catalog.ts` (create), `tests/qwen-token-plan-catalog.test.mjs` (create), `tests/run.sh` (modify).

- [x] Write the failing test — `tests/qwen-token-plan-catalog.test.mjs`:

```mjs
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
```

- [x] Register the suite in `tests/run.sh` — insert after the model-ladder block (`node "$HERE/model-ladder.test.mjs"`):

```sh
printf '\n'
node "$HERE/qwen-token-plan-catalog.test.mjs"
```

- [x] Run it, confirm it fails: `node tests/qwen-token-plan-catalog.test.mjs` → `ERR_MODULE_NOT_FOUND` (the extension does not exist yet).

- [x] Write the minimal implementation — `pi/extensions/qwen-token-plan-catalog.ts`:

```ts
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
```

- [x] Run the tests, confirm they pass: `node tests/qwen-token-plan-catalog.test.mjs` (all checks pass) and `node tests/model-ladder.test.mjs` (unchanged, still green). The repo working tree carries unrelated WIP in other suites, so do not gate on a full `tests/run.sh` run; note any pre-existing failures with `git status` context.
- [x] Commit: `git add pi/extensions/qwen-token-plan-catalog.ts tests/qwen-token-plan-catalog.test.mjs tests/run.sh && git commit -m "feat(pi): qwen-token-plan-catalog - entitlement snapshot replaces the bundled catalog"`

### Task 2: Wire into pi, retire the models.json override, live verification, docs

**Files:** `~/.pi/agent/settings.json` (modify, machine config), `~/.pi/agent/models.json` (modify, machine config), `pi/README.md` (modify).

Machine config lives outside the repo; the committable artifact of this task is the README update.

- [x] Add the extension to `~/.pi/agent/settings.json` — append to the `extensions` array, after the `pi-skills.ts` entry:

```json
"~/Development/Projects/fiatcode/ai-stack/pi/extensions/qwen-token-plan-catalog.ts"
```

- [x] Retire the dead override in `~/.pi/agent/models.json` — remove `providers.qwen-token-plan.modelOverrides` entirely. The file becomes:

```json
{
  "providers": {
    "zai": {
      "compat": {
        "sendSessionAffinityHeaders": true
      }
    },
    "qwen-token-plan": {
      "compat": {
        "sendSessionAffinityHeaders": true
      }
    }
  }
}
```

- [x] Verify the catalog replacement: `pi --list-models | grep '^qwen-token-plan'` shows EXACTLY eight lines — `qwen3.8-max`, `qwen3.8-max-preview`, `qwen3.7-max`, `qwen3.7-plus`, `qwen3.6-flash`, `glm-5.2`, `deepseek-v4-pro`, `deepseek-v4-flash-0731` — and none of `deepseek-v4-flash`, `deepseek-v3.2`, `qwen3.6-plus`, `glm-5`, `glm-5.1`, `kimi-k2.5`, `kimi-k2.6`, `kimi-k2.7-code`, `MiniMax-M2.5`. Models listing at all also proves the stored `auth.json` credential still resolves (pi hides models without auth).
- [x] Live smoke on the new model (consumes a few plan credits; `--thinking high` maps to the `high` level in the entry's `thinkingLevelMap`): `pi --no-session --no-tools --thinking high -p --model 'qwen-token-plan/deepseek-v4-flash-0731' 'Reply with exactly: OK'` → output contains `OK`, no error. This proves entitlement plus the migrated `deepseek` thinking format end to end.
- [x] Live smoke on copied metadata: `pi --no-session --no-tools --thinking high -p --model 'qwen-token-plan/qwen3.6-flash' 'Reply with exactly: OK'` → output contains `OK`, no error.
- [x] Update `pi/README.md`: (a) add a bullet after the `extensions/model-ladder.ts` bullet:

```md
- **`extensions/qwen-token-plan-catalog.ts`** — replaces pi's bundled
  fifteen-model Team Edition catalog for `qwen-token-plan` with the
  subscription's verified Personal Edition entitlement (eight text models),
  so `/model` offers exactly what the plan grants — including
  `deepseek-v4-flash-0731`, which pi does not bundle — and nothing it does
  not. Hand-curated and dated in the file header; re-verify with the probe
  command there when the plan changes.
```

(b) update the settings description line that reads ``**`extensions`** — `ai-memory.ts` + `model-ladder.ts` + `statusline.ts` + `pi-skills.ts` `` to include `qwen-token-plan-catalog.ts`:

```md
- **`extensions`** — `ai-memory.ts` + `model-ladder.ts` + `statusline.ts` +
  `pi-skills.ts` + `qwen-token-plan-catalog.ts` (the workflow layer: `pi-*`
  skill discovery **and** the bootstrap injection, plus the provider catalog
  replacement).
```

- [x] Commit: `git add pi/README.md && git commit -m "feat(pi): wire qwen-token-plan-catalog into pi settings and docs"`
