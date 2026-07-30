# Qwen Token Plan Model Ladder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a hand-curated `qwen-token-plan` catalog to the pi model-ladder extension so a session on the Alibaba Cloud Token Plan dispatches subagents onto concrete, entitled models.

**Architecture:** One new entry in the existing `CATALOGS` record in `pi/extensions/model-ladder.ts`. No new module, no new file, no signature change — `buildLadder(provider)` already renders the three-rung doctrine branch whenever a catalog carries a `mid` field, exactly as `openai-codex` does. Tests extend the existing `tests/model-ladder.test.mjs`. Documentation extends the existing `model-ladder.ts` bullet in `pi/README.md`.

**Tech Stack:** TypeScript (loaded via Node's native type-stripping — only `import type` is erased), Node's built-in test-free `check()` harness already in `tests/model-ladder.test.mjs`, POSIX `sh` for `tests/run.sh`.

## Global Constraints

- Branch: `feat/qwen-token-plan-model-ladder` (already created; the design spec is committed as `f4f1310`).
- Source spec: `docs/superpowers/specs/2026-07-30-qwen-token-plan-model-ladder-design.md`.
- `pi/extensions/model-ladder.ts` and `tests/model-ladder.test.mjs` are **tab**-indented. Match exactly.
- The three rung strings are **byte-pinned** by a test. Copy them verbatim wherever they appear in this plan; do not reword, re-wrap, or change punctuation. They use an em dash (`—`) and backticks.
- Ordering is `qwen3.8-max-preview` → `qwen3.7-max` → `qwen3.6-flash`. `cheapest` is `qwen-token-plan/qwen3.6-flash`; `mid` is `qwen-token-plan/qwen3.7-max`.
- **No credit-pricing claims in the rung text.** The console's "Limited-time 10x Boost" / "Night 20% Off" badges belong only in the module comment and README. A test enforces this.
- **No unsourced capability claims.** No `Sonnet` comparison, no `mid-tier model` phrase, no bare `Use for review,` on the top rung.
- Never name any of the nine models pi bundles but this plan does not grant: `qwen3.6-plus`, `glm-5.1`, `glm-5`, `deepseek-v4-flash`, `deepseek-v3.2`, `kimi-k2.7-code`, `kimi-k2.6`, `kimi-k2.5`, `MiniMax-M2.5`.
- `glm-5.2` and `deepseek-v4-pro` are entitled but deliberately excluded from the ladder.
- Do not modify `pi/agents/Explore.md`, `pi/extensions/statusline.ts`, or `pi/settings.example.json`.
- Existing `zai`, `minimax`, and `openai-codex` renders must stay byte-identical — their existing pins already assert this; do not edit them.
- Commit messages use Conventional Commits (`feat:`, `test:`, `docs:`) with a `(pi)` scope where the change is pi-specific.

---

### Task 1: Catalog entry and its driving tests

**Files:**
- Modify: `pi/extensions/model-ladder.ts` — header comment (after line 43, the paragraph ending `do not add one.`) and the `CATALOGS` record (insert after the `openai-codex` block ending at line 83)
- Test: `tests/model-ladder.test.mjs` — new assertions after the `minimax` block (line 51) and an updated keys assertion (lines 67–70)

**Interfaces:**
- Consumes: `CATALOGS` (exported `Record<string, Catalog>`) and `buildLadder(provider: string | undefined): string | null`, both already exported from `pi/extensions/model-ladder.ts`. The `Catalog` interface is `{ rungs: string; cheapest: string; mid?: string }`.
- Produces: a `CATALOGS["qwen-token-plan"]` entry with `rungs`, `cheapest`, and `mid` set. Task 2 asserts against this same entry; Task 3 documents it.

- [ ] **Step 1: Write the failing tests**

In `tests/model-ladder.test.mjs`, insert after the `minimax` block (immediately after the line `check("minimax ranks strongest before cheapest", mmx.indexOf("MiniMax-M3") < mmx.indexOf("MiniMax-M2.7"));`):

```js
// buildLadder — qwen-token-plan. Three rungs, so this render takes the same
// `mid` doctrine branch as openai-codex.
const qwen = buildLadder("qwen-token-plan");
check("qwen lists qwen3.8-max-preview", qwen.includes("`qwen-token-plan/qwen3.8-max-preview`"));
check("qwen lists qwen3.7-max", qwen.includes("`qwen-token-plan/qwen3.7-max`"));
check("qwen lists qwen3.6-flash", qwen.includes("`qwen-token-plan/qwen3.6-flash`"));
check("qwen doctrine names the cheap tier for Explore", qwen.includes("model: qwen-token-plan/qwen3.6-flash"));
check(
	"qwen ranks 3.8-max-preview, 3.7-max, 3.6-flash",
	qwen.indexOf("qwen3.8-max-preview") < qwen.indexOf("qwen3.7-max") &&
		qwen.indexOf("qwen3.7-max") < qwen.indexOf("qwen3.6-flash"),
);
check("qwen mid ref is qwen3.7-max", CATALOGS["qwen-token-plan"].mid === "qwen-token-plan/qwen3.7-max");
check("qwen cheapest ref is qwen3.6-flash", CATALOGS["qwen-token-plan"].cheapest === "qwen-token-plan/qwen3.6-flash");
check("qwen doctrine maps its mid-tier floor to qwen3.7-max", qwen.includes("mid-tier floor maps to `qwen-token-plan/qwen3.7-max`"));
check("qwen retains the three-rung doctrine", qwen.includes("This harness exposes three rungs"));
check("qwen doctrine qualifies escalation by real risk", qwen.includes("step up to the top rung when the diff or the decision carries real risk, not for every review"));
check("qwen doctrine reads the floor as not a ceiling", qwen.includes("not a ceiling"));
```

Then replace the existing keys assertion (lines 67–70) — the one reading `"CATALOGS is exactly {minimax, openai-codex, zai} — update deliberately when auth changes"` — with:

```js
check(
	"CATALOGS is exactly {minimax, openai-codex, qwen-token-plan, zai} — update deliberately when auth changes",
	Object.keys(CATALOGS).sort().join(",") === "minimax,openai-codex,qwen-token-plan,zai",
);
```

Finally, add composed-path coverage. Insert immediately after the existing `codexRun` block (after the line `check("composed codex appends no GLM catalog", !codexRun.result.systemPrompt.includes("glm-5.2"));`):

```js
const qwenRun = await runHandler("qwen-token-plan");
check("composed qwen appends the Qwen catalog", qwenRun.result.systemPrompt.includes("`qwen-token-plan/qwen3.8-max-preview`"));
check("composed qwen appends no GLM catalog", !qwenRun.result.systemPrompt.includes("glm-5.2"));
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node tests/model-ladder.test.mjs`

Expected: FAIL. `buildLadder("qwen-token-plan")` returns `null` because no catalog exists, so `qwen.includes(...)` throws `TypeError: Cannot read properties of null (reading 'includes')`. That crash *is* the red state — it aborts before printing the pass tally.

- [ ] **Step 3: Add the catalog entry**

In `pi/extensions/model-ladder.ts`, insert this entry into `CATALOGS` immediately after the closing `},` of the `"openai-codex"` block (line 83) and before the record's closing `};`:

```ts
	"qwen-token-plan": {
		rungs: [
			"1. `qwen-token-plan/qwen3.8-max-preview` — strongest: newest generation and the `max` tier. Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work. Thinking cannot be disabled on this model.",
			"2. `qwen-token-plan/qwen3.7-max` — the `max` tier of the previous generation. Use for ordinary review and prose-driven implementation.",
			"3. `qwen-token-plan/qwen3.6-flash` — the `flash` tier: cheap and fast. Use for bulk implementation and mechanical work.",
		].join("\n"),
		cheapest: "qwen-token-plan/qwen3.6-flash",
		mid: "qwen-token-plan/qwen3.7-max",
	},
```

- [ ] **Step 4: Extend the module header comment**

In `pi/extensions/model-ladder.ts`, insert this paragraph into the header block comment immediately after the paragraph that ends `there is no equivalent for MiniMax-M2.7, so do not add one.` (line 43) and before the closing ` */` (line 44):

```
 *
 * Qwen Token Plan is ordered on Qwen's own published naming — generation (3.8 >
 * 3.7 > 3.6) and tier (max > plus > flash) — because Alibaba publishes credit
 * deduction coefficients only on the console subscription page, and every
 * qwen-token-plan entry reports cost 0 (the Token Plan is a subscription, like
 * the GLM Coding Plan). qwen3.8-max-preview is a Preview model currently under a
 * limited-time 10x Boost and a night discount, which plausibly make the
 * strongest rung also the cheapest; that pricing is deliberately NOT encoded in
 * the rungs, because a limited-time credit claim injected into every system
 * prompt goes stale silently. While the boost lasts, an agent following the
 * doctrine sends bulk work to qwen3.6-flash rather than the discounted top rung
 * — a missed saving, never a wrong dispatch, and nothing to undo when the
 * promotion ends. The plan also grants glm-5.2 and deepseek-v4-pro, both
 * deliberately unlisted: glm-5.2 is the zai top rung and naming it here confuses
 * two separate quota pools, and deepseek-v4-pro cannot be ranked against the
 * Qwen rungs from any published source. The plan grants six text models while
 * pi's bundled catalog lists fifteen, so the "Dispatch only models from this
 * list" clause is what keeps dispatch inside the entitlement. Verified
 * 2026-07-30 against GET /compatible-mode/v1/models on the live key.
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `node tests/model-ladder.test.mjs`

Expected: PASS — every line prints `ok   - …` and the tally reads `N/N passed` with exit code 0.

- [ ] **Step 6: Commit**

```bash
git add pi/extensions/model-ladder.ts tests/model-ladder.test.mjs
git commit -m "feat(pi): add Qwen Token Plan model ladder"
```

---

### Task 2: Regression guards

These assertions pass against correct code, so each is proven by temporarily mutating the catalog to make it fail. That mutation step is not optional — a guard never observed failing is not known to guard anything.

**Files:**
- Modify: `tests/model-ladder.test.mjs` — new assertions appended near the existing sourced-claims and byte-identical-pin blocks
- Modify (temporarily, reverted within this task): `pi/extensions/model-ladder.ts`

**Interfaces:**
- Consumes: `CATALOGS["qwen-token-plan"]` and the `qwen` local (the `buildLadder("qwen-token-plan")` result) introduced in Task 1; the `zai`, `mmx`, and `codex` locals already present in the file.
- Produces: no new exports. Test-only.

- [ ] **Step 1: Write the guard assertions**

In `tests/model-ladder.test.mjs`, append immediately after the existing `"zai rungs stay byte-identical"` check — the `check(...)` call whose expected value is the two-element `CATALOGS.zai.rungs` array literal — and before the `const orRun = await runHandler("openrouter");` line. Locate it by content: Task 1 shifted the line numbers.

```js
check(
	"qwen-token-plan rungs stay byte-identical",
	CATALOGS["qwen-token-plan"].rungs === [
		"1. `qwen-token-plan/qwen3.8-max-preview` — strongest: newest generation and the `max` tier. Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work. Thinking cannot be disabled on this model.",
		"2. `qwen-token-plan/qwen3.7-max` — the `max` tier of the previous generation. Use for ordinary review and prose-driven implementation.",
		"3. `qwen-token-plan/qwen3.6-flash` — the `flash` tier: cheap and fast. Use for bulk implementation and mechanical work.",
	].join("\n"),
);

// Entitlement guard. `GET /compatible-mode/v1/models` on the live key (verified
// 2026-07-30) grants six text models; pi's bundled catalog lists fifteen. These
// nine are offered by pi's /model picker but are NOT on the plan and fail at the
// API, so the ladder must never name one. This is the assertion that catches a
// future edit that "helpfully" copies a rung from pi's catalog.
const UNENTITLED = [
	"qwen3.6-plus",
	"glm-5.1",
	"glm-5",
	"deepseek-v4-flash",
	"deepseek-v3.2",
	"kimi-k2.7-code",
	"kimi-k2.6",
	"kimi-k2.5",
	"MiniMax-M2.5",
];
for (const model of UNENTITLED) {
	check(`qwen names no unentitled model: ${model}`, !qwen.includes(model));
}

// Entitled but deliberately excluded: glm-5.2 is the zai top rung (two quota
// pools, one model name) and deepseek-v4-pro cannot be ranked from any source.
check("qwen omits glm-5.2 despite entitlement", !qwen.includes("glm-5.2"));
check("qwen omits deepseek-v4-pro despite entitlement", !qwen.includes("deepseek-v4-pro"));

// Cross-provider isolation, both directions.
check("qwen names no zai model", !qwen.includes("zai/"));
check("qwen names no minimax model", !qwen.includes("minimax/"));
check("qwen names no codex model", !qwen.includes("openai-codex/"));
for (const [provider, ladder] of [["zai", zai], ["minimax", mmx], ["openai-codex", codex]]) {
	check(`${provider}: names no qwen-token-plan model`, !ladder.includes("qwen-token-plan/"));
}

// Sourced claims only, mirroring the minimax rule. Qwen publishes generation and
// tier naming, not a capability class or a comparison to another vendor's model.
check("qwen claims no Sonnet-class capability", !qwen.includes("Sonnet"));
check("qwen claims no mid-tier capability class", !qwen.includes("mid-tier model"));
check("qwen top rung does not claim review categorically", !qwen.includes("Use for review,"));
check("qwen top rung qualifies review by risk", qwen.includes("high-risk review"));

// The console's promotional badges on qwen3.8-max-preview are explicitly
// limited-time. A credit-cost claim injected into every system prompt would go
// stale silently, so the rungs must carry none of it — the module comment and
// pi/README.md hold it instead, where a human reads it.
check(
	"qwen encodes no limited-time credit pricing",
	!qwen.includes("Boost") && !qwen.includes("10x") && !qwen.includes("20%") && !qwen.includes("discount"),
);
```

- [ ] **Step 2: Run tests to confirm the guards pass on correct code**

Run: `node tests/model-ladder.test.mjs`
Expected: PASS, `N/N passed`.

- [ ] **Step 3: Prove the entitlement guard fails**

Temporarily edit `pi/extensions/model-ladder.ts`, appending ` Also try \`qwen-token-plan/kimi-k2.7-code\`.` to the end of rung 3's string (the `"3. \`qwen-token-plan/qwen3.6-flash\` — …"` line).

Run: `node tests/model-ladder.test.mjs`
Expected: FAIL with `FAIL - qwen names no unentitled model: kimi-k2.7-code` and `FAIL - qwen-token-plan rungs stay byte-identical`, exit code 1.

- [ ] **Step 4: Prove the pricing guard fails**

Revert Step 3's edit. Now temporarily append ` Currently under a limited-time 10x Boost.` to the end of rung 1's string.

Run: `node tests/model-ladder.test.mjs`
Expected: FAIL with `FAIL - qwen encodes no limited-time credit pricing` and `FAIL - qwen-token-plan rungs stay byte-identical`, exit code 1.

- [ ] **Step 5: Revert the mutation and confirm green**

Revert Step 4's edit so `pi/extensions/model-ladder.ts` matches the Task 1 commit exactly.

Run: `git diff pi/extensions/model-ladder.ts`
Expected: empty output — no residual mutation.

Run: `node tests/model-ladder.test.mjs`
Expected: PASS, `N/N passed`.

- [ ] **Step 6: Commit**

```bash
git add tests/model-ladder.test.mjs
git commit -m "test(pi): guard the Qwen Token Plan entitlement and rung claims"
```

---

### Task 3: Documentation

**Files:**
- Modify: `pi/README.md` — the `extensions/model-ladder.ts` bullet (lines 31–51) and its trailing blockquote (lines 53–60)

**Interfaces:**
- Consumes: the rung ordering and `mid`/`cheapest` refs established in Task 1.
- Produces: no code. Prose only.

- [ ] **Step 1: Add the provider to the ladder bullet's catalog list**

In `pi/README.md`, replace:

```
  **Luna** (fastest, lowest-cost 5.6 mechanical-work floor); on any other
  provider it injects nothing at all, rather than naming models the session
  cannot spend on.
```

with:

```
  **Luna** (fastest, lowest-cost 5.6 mechanical-work floor); on a
  `qwen-token-plan` model, **qwen3.8-max-preview** (newest generation, `max`
  tier) → **qwen3.7-max** (the middle rung) → **qwen3.6-flash** (cheap
  mechanical-work floor); on any other provider it injects nothing at all,
  rather than naming models the session cannot spend on.
```

- [ ] **Step 2: Record the three-rung shape**

Replace:

```
  maps to Terra, while Luna sits below it; escalation to Sol is for real risk,
  not every review. Only `glm-4.7` has published positioning supporting a
  capability claim.
```

with:

```
  maps to Terra, while Luna sits below it; escalation to Sol is for real risk,
  not every review. Qwen Token Plan also has three rungs, with the floor at
  `qwen3.7-max`. Only `glm-4.7` has published positioning supporting a
  capability claim.
```

- [ ] **Step 3: Extend the ordering-provenance blockquote**

Replace:

```
  > consumption. The real currency is plan quota, which the registry does not
  > carry.
```

with:

```
  > consumption. Qwen Token Plan is ordered on Qwen's own naming — generation
  > (3.8 > 3.7 > 3.6) and tier (max > plus > flash) — because Alibaba publishes
  > credit deduction coefficients only on the console subscription page and
  > every `qwen-token-plan` entry reports `cost: 0`. Its `qwen3.8-max-preview`
  > badges ("Limited-time 10x Boost", "Night 20% Off") are recorded here and in
  > the module comment, never in the injected rungs, so a temporary credit claim
  > cannot go stale inside a system prompt. The real currency is plan quota,
  > which the registry does not carry.
```

- [ ] **Step 4: Add the provider-specifics note**

Immediately after the blockquote edited in Step 3, and before the line beginning `- **\`extensions/statusline.ts\`**`, insert:

```
  > **Qwen Token Plan specifics.** pi 0.83.0 ships the `qwen-token-plan`
  > provider natively — its bundled `baseUrl` already points at
  > `token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1` and its
  > auth prefers a stored credential over `$QWEN_TOKEN_PLAN_API_KEY` — so access
  > needs only `pi /login qwen-token-plan` and **no** custom-provider extension.
  > Two traps are documented rather than patched, because patching either means a
  > `pi.registerProvider` override that restates pi's whole model list and earns
  > a drift obligation. (1) The plan grants **six** text models
  > (`qwen3.8-max-preview`, `qwen3.7-max`, `qwen3.7-plus`, `qwen3.6-flash`,
  > `glm-5.2`, `deepseek-v4-pro`) while pi's bundled catalog lists **fifteen**;
  > the nine extras appear in `/model` but fail at the API, and the ladder's
  > "dispatch only models from this list" clause is what keeps subagents inside
  > the entitlement. (2) `qwen3.8-max-preview` rejects `enable_thinking: false`
  > outright, yet pi advertises thinking level `off` for it — its
  > `thinkingLevelMap` nulls `minimal`/`high`/`max` but leaves `off` absent, and
  > `getSupportedThinkingLevels` only filters nulls — so `/thinking off` on that
  > model is a hard `400 invalid_parameter_error`, while `high` is safe but
  > resolves *up* to `xhigh`. There is also **no usage gauge** on this provider:
  > every API-key-reachable quota path 404s, and the only endpoints serving the
  > 5-hour/7-day credit windows need console cookies or an account-level
  > AccessKey rather than the key `pi /login` stores.
```

- [ ] **Step 5: Verify the full suite still passes**

Run: `sh tests/run.sh`
Expected: every suite green, exit code 0. The README is not asserted by any test, so this step is confirming Tasks 1–2 remain green and nothing else regressed.

- [ ] **Step 6: Commit**

```bash
git add pi/README.md
git commit -m "docs(pi): document the Qwen Token Plan ladder and its traps"
```

---

## Manual verification

After Task 3, confirm the ladder reaches a live session — the statusline once shipped with green unit tests and a broken assembled path, which is why the composed-path test exists and why this check is still worth doing by hand:

1. Run `pi`, then `/model` and select a `qwen-token-plan` model (e.g. `qwen3.7-max`).
2. Ask the session a throwaway question and confirm it answers — this proves the provider resolves and the key works.
3. Ask: `What models are on this harness, and which would you dispatch Explore with?` Expect the three Qwen rungs and `qwen-token-plan/qwen3.6-flash` for `Explore`, with no GLM, MiniMax, or Codex model named.
4. Switch to a `zai` model with `/model` and repeat step 3. Expect the GLM rungs and **no** `qwen-token-plan` model — this confirms the per-turn `before_agent_start` swap still works.

Do **not** test `/thinking off` on `qwen3.8-max-preview` expecting success; per the spec it returns `400 invalid_parameter_error`. Trigger it only if you want to confirm the documented trap.
