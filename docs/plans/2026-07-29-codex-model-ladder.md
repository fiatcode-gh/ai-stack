# Codex Model Ladder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a sourced three-rung OpenAI Codex model catalog so pi subagent dispatch follows an `openai-codex` session onto Sol, Terra, or Luna.

**Architecture:** Add optional structural `mid` metadata to `Catalog`; the existing two-rung doctrine is rendered unchanged when it is absent, while a Codex-only three-rung branch maps superpowers' mid-tier floor to Terra. A dependency-free test suite pins the new catalog and the exact absence of behavioral drift for MiniMax and Z.ai; the README records the one-window quota caveat.

**Tech Stack:** TypeScript pi extension loaded through Node native type-stripping; dependency-free Node ESM test harness; Markdown documentation; git worktrees.

## Global Constraints

- Work only on `feat/codex-model-ladder`, never directly on `main`.
- No new dependencies. `pi/extensions/model-ladder.ts` remains module-scope `import type` only.
- Keep the MiniMax and Z.ai catalog rungs and rendered two-rung doctrine byte-identical.
- Do not modify `pi/agents/Explore.md`; its absent `model:` is already the provider-correct design.
- Keep ordering hand-curated. Never infer order or plan-quota weighting from `models-store.json` costs.
- Only use vendor-published capability claims. Cite the Codex model guide and GPT-5.6 positioning in the extension rationale.
- State that Codex Plus exposes one aggregate weekly window but no per-model quota weighting; `cheapest` means OpenAI's published Luna speed/affordability position, not a known weekly-quota multiplier.
- Use tabs in TypeScript and the existing test style. Use Conventional Commits.
- Gate every implementation commit with `sh tests/run.sh`; run that same command again in a fresh detached worktree before completion.

---

## File structure

- `pi/extensions/model-ladder.ts` — provider catalog metadata and the pure prompt-rendering doctrine.
- `tests/model-ladder.test.mjs` — dependency-free regression coverage for catalog contents, output ordering, no-op behavior, handler composition, and doctrine shape.
- `pi/README.md` — user-facing explanation of provider-aware ladders and their quota-ordering rationale.

### Task 1: Add the Codex catalog and its regression tests

**Files:**
- Modify: `tests/model-ladder.test.mjs`
- Modify: `pi/extensions/model-ladder.ts`

**Interfaces:**
- Consumes: `buildLadder(provider: string | undefined): string | null`, `CATALOGS`, and the default extension handler.
- Produces: `Catalog` with optional `mid?: string`; a `CATALOGS["openai-codex"]` entry with `cheapest: "openai-codex/gpt-5.6-luna"` and `mid: "openai-codex/gpt-5.6-terra"`; a Codex-specific three-rung doctrine render.

- [ ] **Step 1: Add failing Codex catalog and preservation assertions**

  In `tests/model-ladder.test.mjs`, directly after the Z.ai ladder checks, add this red-first block:

  ```js
  // buildLadder — openai-codex
  const codex = buildLadder("openai-codex");
  check("codex lists GPT-5.6 Sol", codex.includes("`openai-codex/gpt-5.6-sol`"));
  check("codex lists GPT-5.6 Terra", codex.includes("`openai-codex/gpt-5.6-terra`"));
  check("codex lists GPT-5.6 Luna", codex.includes("`openai-codex/gpt-5.6-luna`"));
  check("codex doctrine names Luna for Explore", codex.includes("model: openai-codex/gpt-5.6-luna"));
  check("codex ranks Sol, Terra, Luna", codex.indexOf("gpt-5.6-sol") < codex.indexOf("gpt-5.6-terra") && codex.indexOf("gpt-5.6-terra") < codex.indexOf("gpt-5.6-luna"));
  check("codex mid ref is Terra", CATALOGS["openai-codex"].mid === "openai-codex/gpt-5.6-terra");
  check("codex cheapest ref is Luna", CATALOGS["openai-codex"].cheapest === "openai-codex/gpt-5.6-luna");
  check("codex doctrine maps its mid-tier floor to Terra", codex.includes("mid-tier floor maps to `openai-codex/gpt-5.6-terra`"));
  check("codex names no GLM or MiniMax model", !codex.includes("zai/") && !codex.includes("minimax/"));
  check("codex excludes legacy and Spark models", !codex.includes("gpt-5.3-codex-spark") && !codex.includes("gpt-5.4") && !codex.includes("gpt-5.5"));
  ```

  Change the deliberate provider-key assertion to:

  ```js
  check(
    "CATALOGS is exactly {minimax, openai-codex, zai} — update deliberately when auth changes",
    Object.keys(CATALOGS).sort().join(",") === "minimax,openai-codex,zai",
  );
  ```

  Extend the catalog consistency loop with this assertion:

  ```js
  if (catalog.mid) {
    check(`${provider}: mid ref appears in its own rungs`, catalog.rungs.includes(catalog.mid));
  }
  ```

  Add composed-path checks after the existing MiniMax composition assertions:

  ```js
  const codexRun = await runHandler("openai-codex");
  check("composed codex appends the Sol catalog", codexRun.result.systemPrompt.includes("`openai-codex/gpt-5.6-sol`"));
  check("composed codex appends no GLM catalog", !codexRun.result.systemPrompt.includes("glm-5.2"));
  ```

  Finally, pin the current MiniMax and Z.ai rungs to their complete existing
  arrays and assert equality. Use these exact values:

  ```js
  check(
    "minimax rungs stay byte-identical",
    CATALOGS.minimax.rungs === [
      "1. `minimax/MiniMax-M3` — strongest reasoning. Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work.",
      "2. `minimax/MiniMax-M2.7` — cheap and fast. Use for bulk implementation and mechanical work.",
    ].join("\n"),
  );
  check(
    "zai rungs stay byte-identical",
    CATALOGS.zai.rungs === [
      "1. `zai/glm-5.2` — strongest reasoning. Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work. Costs 2–3× the plan quota of `zai/glm-4.7` (3× during peak hours, 14:00–18:00 UTC+8; 2× off-peak).",
      "2. `zai/glm-4.7` — cheap and fast, 1× plan quota; comparable to Claude Sonnet and Z.ai's own recommendation for routine development. Use for bulk implementation and mechanical work.",
    ].join("\n"),
  );
  ```

- [ ] **Step 2: Run the focused test and confirm it is red**

  Run:

  ```sh
  cd /var/home/user/Development/Projects/fiatcode/ai-stack/.worktrees/feat-codex-model-ladder
  node tests/model-ladder.test.mjs
  ```

  Expected: FAIL because `buildLadder("openai-codex")` returns `null` and
  `CATALOGS["openai-codex"]` does not exist. Record the failing result in the
  task report before changing the extension.

- [ ] **Step 3: Implement the smallest structured catalog change**

  In `pi/extensions/model-ladder.ts`:

  1. Add `mid?: string` to `Catalog`, documented as the canonical model ref
     used when the dispatch doctrine has a mid-tier floor.
  2. Add this `openai-codex` entry after `zai`:

     ```ts
     "openai-codex": {
     	rungs: [
     		"1. `openai-codex/gpt-5.6-sol` — flagship, strongest capability for complex coding, computer use, research, and cybersecurity. Use for planning, design synthesis, high-risk review, and any judgment-heavy or stuck work.",
     		"2. `openai-codex/gpt-5.6-terra` — balanced model for everyday work, competitive with GPT-5.5 at lower cost. Use for ordinary review and prose-driven implementation.",
     		"3. `openai-codex/gpt-5.6-luna` — fastest and lowest-cost GPT-5.6 model for clear, repeatable work. Use for bulk implementation and mechanical work.",
     	].join("\n"),
     	cheapest: "openai-codex/gpt-5.6-luna",
     	mid: "openai-codex/gpt-5.6-terra",
     },
     ```

  3. Change `doctrine` to accept `mid?: string`. Preserve its current output
     exactly when `mid` is absent. When `mid` is present, substitute only its
     two-rung explanatory paragraph with this three-rung paragraph:

     ```ts
     `This harness exposes three rungs. When a skill sets a *mid-tier floor* — superpowers' subagent-driven-development floors reviewers and prose-driven implementers there — that mid-tier floor maps to \`${mid}\`. The cheap rung sits below it, so it does not satisfy that floor. Treat it as a floor and not a ceiling — step up to the top rung when the diff or the decision carries real risk, not for every review.`
     ```

     Retain the common explicit-model and Explore paragraphs unchanged. Call it
     as `doctrine(catalog.cheapest, catalog.mid)` from `buildLadder`.
  4. Expand the module doc comment with the two published sources:
     `https://developers.openai.com/codex/models` and
     `https://openai.com/index/gpt-5-6/`. State that Sol/Terra/Luna are
     vendor-positioned durable tiers, while the observed Plus endpoint has one
     aggregate weekly window and reveals no model-specific quota weighting.
     Explicitly prohibit registry-cost sorting for Codex as well as MiniMax and
     Z.ai.

- [ ] **Step 4: Run the focused test and confirm it is green**

  Run:

  ```sh
  cd /var/home/user/Development/Projects/fiatcode/ai-stack/.worktrees/feat-codex-model-ladder
  node tests/model-ladder.test.mjs
  ```

  Expected: every assertion passes, including Codex composition and the exact
  MiniMax/Z.ai preservation checks.

- [ ] **Step 5: Run the project gate and inspect diagnostics**

  Run:

  ```sh
  cd /var/home/user/Development/Projects/fiatcode/ai-stack/.worktrees/feat-codex-model-ladder
  sh tests/run.sh
  ```

  Then run primary LSP diagnostics on the two changed source files. Expected:
  the test gate passes and diagnostics report no errors.

- [ ] **Step 6: Commit the tested behavior**

  ```sh
  cd /var/home/user/Development/Projects/fiatcode/ai-stack/.worktrees/feat-codex-model-ladder
  git add pi/extensions/model-ladder.ts tests/model-ladder.test.mjs
  git commit -m "feat(pi): add Codex model ladder"
  ```

### Task 2: Document the Codex ladder and perform final verification

**Files:**
- Modify: `pi/README.md`

**Interfaces:**
- Consumes: the tested `openai-codex` ladder from Task 1.
- Produces: documentation that names all three supported provider catalogs and accurately distinguishes model positioning from unknown Plus quota weighting.

- [ ] **Step 1: Update the README model-ladder description**

  In `pi/README.md`, change the opening fallback description from “Z.ai GLM or
  MiniMax” to name Codex as a third active-provider option.

  In the `extensions/model-ladder.ts` bullet, retain the existing MiniMax/Z.ai
  sentences and add a Codex sentence equivalent to:

  ```markdown
  on an `openai-codex` model it lists GPT-5.6 **Sol** (flagship/strongest) →
  **Terra** (the balanced everyday middle rung) → **Luna** (fastest, lowest-cost
  5.6 mechanical-work floor).
  ```

  Update the following hand-curation callout so it says that Codex Plus exposes
  one aggregate weekly usage window rather than a published per-model plan
  multiplier. State that its order follows OpenAI's published Sol/Terra/Luna
  positioning, and that neither this window nor models-store prices can rank
  plan consumption. Keep the MiniMax and Z.ai rationale intact.

- [ ] **Step 2: Run the full test gate**

  Run:

  ```sh
  cd /var/home/user/Development/Projects/fiatcode/ai-stack/.worktrees/feat-codex-model-ladder
  sh tests/run.sh
  ```

  Expected: all suites pass. If a README-oriented shared-skill test fails,
  update only the documentation wording required by that failure, then rerun
  the full gate.

- [ ] **Step 3: Commit the documentation**

  ```sh
  cd /var/home/user/Development/Projects/fiatcode/ai-stack/.worktrees/feat-codex-model-ladder
  git add pi/README.md
  git commit -m "docs(pi): document Codex model ladder"
  ```

- [ ] **Step 4: Repeat the full gate in a fresh detached worktree**

  Run:

  ```sh
  cd /var/home/user/Development/Projects/fiatcode/ai-stack/.worktrees/feat-codex-model-ladder
  VERIFY=/tmp/ai-stack-codex-model-ladder-verify-$$
  git worktree add --detach "$VERIFY" HEAD
  cd "$VERIFY"
  pwd
  sh tests/run.sh
  cd /var/home/user/Development/Projects/fiatcode/ai-stack/.worktrees/feat-codex-model-ladder
  git worktree remove "$VERIFY"
  ```

  Expected: the complete gate is green in both the feature and fresh detached
  worktrees. The explicit `cd`/`pwd` confirms the test did not accidentally
  run in the feature worktree.

- [ ] **Step 5: Perform the live assembled-prompt check without committing a debug extension**

  Create `/tmp/check-codex-ladder-prompt.ts` with this temporary extension:

  ```ts
  import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

  const refs = [
  	"`openai-codex/gpt-5.6-sol`",
  	"`openai-codex/gpt-5.6-terra`",
  	"`openai-codex/gpt-5.6-luna`",
  ];

  export default function (pi: ExtensionAPI) {
  	pi.on("agent_start", (_event, ctx) => {
  		const prompt = ctx.getSystemPrompt();
  		const missing = refs.filter((ref) => !prompt.includes(ref));
  		ctx.ui.notify(
  			missing.length === 0
  				? "Codex Sol/Terra/Luna ladder is in the effective system prompt"
  				: `Codex ladder missing: ${missing.join(", ")}`,
  			missing.length === 0 ? "info" : "error",
  		);
  	});
  }
  ```

  Start pi with that explicit extension loaded after its configured extensions:

  ```sh
  cd /var/home/user/Development/Projects/fiatcode/ai-stack/.worktrees/feat-codex-model-ladder
  pi -e /tmp/check-codex-ladder-prompt.ts
  ```

  In pi, use `/model` to select an `openai-codex` GPT-5.6 model and send a
  harmless prompt. Confirm the information notification. Switch `/model` to
  `zai`, send another harmless prompt, and confirm the notification reports
  the Codex refs missing; switch back to Codex and confirm it reports them
  present again. Delete `/tmp/check-codex-ladder-prompt.ts` after the check.

- [ ] **Step 6: Verify the final branch state**

  Run:

  ```sh
  cd /var/home/user/Development/Projects/fiatcode/ai-stack/.worktrees/feat-codex-model-ladder
  git status --short --branch
  git log --oneline main..HEAD
  ```

  Expected: a clean `feat/codex-model-ladder` worktree with the spec, plan,
  behavior, and README commits ahead of `main`.
