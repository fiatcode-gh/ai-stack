# Provider-Aware Model Ladder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make pi subagent dispatch follow the active provider — a GLM catalog on `zai`, the MiniMax catalog on `minimax`, nothing on anything else — and remove the last path by which a subagent can silently land on a provider the session is not running on.

**Architecture:** `pi/extensions/model-ladder.ts` becomes a pure `buildLadder(provider) → string | null` in front of a three-line `before_agent_start` handler that reads `ctx.model?.provider` and appends the result (or nothing). `pi/agents/Explore.md` **drops** its `model:` line, because pi-subagents discards the dispatch-time `model:` parameter whenever the agent config carries one — stripping it is what lets the ladder's per-dispatch choice take effect.

**Tech Stack:** TypeScript loaded by Node 24's native type-stripping (no build step, no bundler), dependency-free `.mjs` test files, POSIX `sh` test runner.

**Spec:** `docs/superpowers/specs/2026-07-28-provider-aware-model-ladder-design.md`

## Global Constraints

- **No new dependencies.** Node built-ins only. There is no `package.json`, no `node_modules`, and no typecheck step in this repo.
- **Extension module scope must contain only `import type`.** The tests load `.ts` files directly via Node type-stripping with no `node_modules` present; any top-level runtime import breaks the entire suite. `model-ladder.ts` performs no IO, so it needs no dynamic `import()` (unlike `statusline.ts`).
- **Indentation is tabs**, in both `.ts` and `.mjs` files. Match the surrounding files.
- **Commit style:** Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`).
- **Branch:** `feat/provider-aware-model-ladder`, already created off `main`. Work in the main checkout, **not** a git worktree — `tests/ai-memory.test.mjs` asserts the checkout basename is `ai-stack` and `tests/run.sh` is `set -eu`, so the suite aborts early inside any worktree. That failure predates this work and is **out of scope**.
- **Do not modify** `pi/extensions/statusline.ts`, `pi/extensions/ai-memory.ts`, or `tests/ai-memory.test.mjs`.
- Full suite command: `sh tests/run.sh` from the repo root.

---

## File Structure

| File | Action | Responsibility |
| --- | --- | --- |
| `pi/extensions/model-ladder.ts` | Modify (full rewrite of body) | Provider-keyed catalog table + pure `buildLadder` + thin handler |
| `pi/agents/Explore.md` | Modify (frontmatter only) | Strip the built-in's unresolvable `model:` pin; document why |
| `tests/model-ladder.test.mjs` | Create | Unit + composed-path coverage for the ladder; `Explore.md` regression guard |
| `tests/run.sh` | Modify (append) | Wire the new test file into the suite |
| `pi/settings.example.json` | Modify | Sync `defaultThinkingLevel` with live config |
| `pi/README.md` | Modify | Remove the "Known mismatch" note; rewrite the ladder + Explore bullets |
| `~/.pi/agent/agents/Explore.md` | Re-link (outside repo) | Restore the documented symlink so repo edits reach the live harness — **⚠️ voided, see Step 9: this path is already the repo file via a directory symlink** |

---

### Task 1: Provider-aware ladder

**Files:**
- Modify: `pi/extensions/model-ladder.ts` (entire file, currently 33 lines)
- Create: `tests/model-ladder.test.mjs`
- Modify: `tests/run.sh:13` (append a block after the `statusline.test.mjs` invocation)

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces:
  - `export interface Catalog { rungs: string; cheapest: string }`
  - `export const CATALOGS: Record<string, Catalog>` — keys `"minimax"`, `"zai"`
  - `export function buildLadder(provider: string | undefined): string | null`
  - `export default function (pi: ExtensionAPI)` — registers one `before_agent_start` handler
  - Task 2 appends assertions to `tests/model-ladder.test.mjs` and edits the `doctrine()` template.

**Note for the implementer:** the ladder text written here instructs the controller to pass `model:` when dispatching the `Explore` agent. That instruction is not yet *true* — `pi/agents/Explore.md` still carries a `model:` pin that would cause the parameter to be discarded. Task 2 removes it. This transient inconsistency lives only between two commits on a feature branch; do not "fix" it by weakening the ladder text.

- [ ] **Step 1: Write the failing test**

Create `tests/model-ladder.test.mjs` with exactly this content:

```javascript
// Tests for pi/extensions/model-ladder.ts. Dependency-free: Node's native TS
// type-stripping loads the .ts directly (only import type is erased).
// Run: node tests/model-ladder.test.mjs
import modelLadder, { CATALOGS, buildLadder } from "../pi/extensions/model-ladder.ts";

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

// buildLadder — zai
const zai = buildLadder("zai");
check("zai lists glm-5.2", zai.includes("`zai/glm-5.2`"));
check("zai lists glm-4.7", zai.includes("`zai/glm-4.7`"));
check("zai doctrine names the cheap tier for Explore", zai.includes("model: zai/glm-4.7"));
check("zai names no minimax model", !zai.includes("minimax/"));
check("zai ranks strongest before cheapest", zai.indexOf("zai/glm-5.2") < zai.indexOf("zai/glm-4.7"));

// buildLadder — minimax
const mmx = buildLadder("minimax");
check("minimax lists M3", mmx.includes("`minimax/MiniMax-M3`"));
check("minimax lists M2.7", mmx.includes("`minimax/MiniMax-M2.7`"));
check("minimax doctrine names the cheap tier for Explore", mmx.includes("model: minimax/MiniMax-M2.7"));
check("minimax names no zai model", !mmx.includes("zai/"));
check("minimax ranks strongest before cheapest", mmx.indexOf("MiniMax-M3") < mmx.indexOf("MiniMax-M2.7"));

// buildLadder — an uncurated provider must inject nothing rather than name
// models the session cannot spend on.
check("undefined provider -> null", buildLadder(undefined) === null);
check("empty provider -> null", buildLadder("") === null);
check("openrouter -> null", buildLadder("openrouter") === null);
check("anthropic -> null", buildLadder("anthropic") === null);

// CATALOGS internal consistency
for (const [provider, catalog] of Object.entries(CATALOGS)) {
	check(`${provider}: cheapest ref appears in its own rungs`, catalog.rungs.includes(catalog.cheapest));
}
check(
	"CATALOGS covers exactly the providers authed in auth.json",
	Object.keys(CATALOGS).sort().join(",") === "minimax,zai",
);

// Composed path. The statusline once shipped with green unit tests and a
// broken assembled path, so the wiring is driven directly here: a fake `pi`
// captures the registered handler, which is then invoked with a synthetic
// event and ctx.
async function runHandler(provider) {
	let handler = null;
	let registeredEvent = null;
	modelLadder({
		on: (event, fn) => {
			registeredEvent = event;
			handler = fn;
		},
	});
	const event = { type: "before_agent_start", systemPrompt: "BASE PROMPT" };
	const ctx = { model: provider === undefined ? undefined : { provider } };
	return { registeredEvent, result: await handler(event, ctx) };
}

const zaiRun = await runHandler("zai");
check("handler registers on before_agent_start", zaiRun.registeredEvent === "before_agent_start");
check("composed zai preserves the original prompt", zaiRun.result.systemPrompt.startsWith("BASE PROMPT"));
check("composed zai appends the GLM catalog", zaiRun.result.systemPrompt.includes("`zai/glm-5.2`"));

const mmxRun = await runHandler("minimax");
check("composed minimax appends the MiniMax catalog", mmxRun.result.systemPrompt.includes("`minimax/MiniMax-M3`"));
check("composed minimax appends no GLM catalog", !mmxRun.result.systemPrompt.includes("glm-5.2"));

const orRun = await runHandler("openrouter");
check("composed uncurated provider leaves the prompt untouched", !orRun.result);

const noModelRun = await runHandler(undefined);
check("composed missing model leaves the prompt untouched", !noModelRun.result);

console.log(`\n${n - fails}/${n} passed`);
if (fails > 0) process.exit(1);
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node tests/model-ladder.test.mjs`

Expected: a `SyntaxError` naming `buildLadder` / `CATALOGS` as missing exports from `../pi/extensions/model-ladder.ts` (the current module exports only a default). This is the correct red state — the module does not yet have the surface under test.

- [ ] **Step 3: Write the implementation**

Replace the **entire contents** of `pi/extensions/model-ladder.ts` with:

```typescript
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
 * not "correct" either from models-store.json.
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export interface Catalog {
	/** Rendered rungs, strongest first, one numbered line each. */
	rungs: string;
	/** Canonical ref of the cheapest rung, named in the dispatch doctrine. */
	cheapest: string;
}

/**
 * Keyed by `Model.provider`. Only the providers authenticated on this harness
 * appear; every other provider deliberately has no entry.
 */
export const CATALOGS: Record<string, Catalog> = {
	minimax: {
		rungs: [
			"1. `minimax/MiniMax-M3` — strongest reasoning. Use for review, planning, design synthesis, and any judgment-heavy or stuck work.",
			"2. `minimax/MiniMax-M2.7` — cheap and fast. Use for bulk implementation and mechanical work.",
		].join("\n"),
		cheapest: "minimax/MiniMax-M2.7",
	},
	zai: {
		rungs: [
			"1. `zai/glm-5.2` — strongest reasoning. Use for review, planning, design synthesis, and any judgment-heavy or stuck work. Costs 2–3× the plan quota of `zai/glm-4.7` (3× during peak hours, 14:00–18:00 UTC+8; 2× off-peak).",
			"2. `zai/glm-4.7` — cheap and fast, 1× plan quota; Z.ai's own recommendation for routine development. Use for bulk implementation and mechanical work.",
		].join("\n"),
		cheapest: "zai/glm-4.7",
	},
};

const HEADING = "# Models on this harness (most capable / most expensive → cheapest)";

const doctrine = (cheapest: string): string =>
	`When you dispatch a subagent, default it to the **cheapest tier that fits the job** and step up a tier for review/reasoning or when a cheaper tier gets stuck. Subagents here inherit no per-role model, so pass the chosen model explicitly on the dispatch (\`model:\`).

This includes the \`Explore\` search agent, which carries no model of its own: dispatch it with \`model: ${cheapest}\` unless the search genuinely needs a stronger tier. Omitting \`model:\` makes it inherit this session's model and spend the top tier on grep work.`;

/**
 * The catalog block for `provider`, or null when there is nothing trustworthy
 * to say. Null means the caller injects nothing at all.
 */
export function buildLadder(provider: string | undefined): string | null {
	const catalog = provider ? CATALOGS[provider] : undefined;
	if (!catalog) return null;
	return `${HEADING}\n\n${catalog.rungs}\n\n${doctrine(catalog.cheapest)}`;
}

export default function (pi: ExtensionAPI) {
	pi.on("before_agent_start", async (event, ctx) => {
		const ladder = buildLadder(ctx.model?.provider);
		if (!ladder) return;
		return { systemPrompt: event.systemPrompt + `\n\n${ladder}\n` };
	});
}
```

Returning `void` when `buildLadder` yields null is a valid `ExtensionHandler`
result and leaves `systemPrompt` untouched — that is the "inject nothing" path.

- [ ] **Step 4: Run the test to verify it passes**

Run: `node tests/model-ladder.test.mjs`
Expected: `24/24 passed`, exit code 0.

If `zai names no minimax model` or `minimax names no zai model` fails, a rung or the doctrine has leaked a cross-provider reference — fix the string, do not relax the assertion.

- [ ] **Step 5: Wire the new file into the suite**

Append to `tests/run.sh` (after the existing `statusline.test.mjs` block, at the end of the file):

```sh

printf '\n'
node "$HERE/model-ladder.test.mjs"
```

- [ ] **Step 6: Run the whole suite**

Run: `sh tests/run.sh`
Expected: every suite passes, including the new `model-ladder` block at the end. Exit code 0.

- [ ] **Step 7: Commit**

```bash
git add pi/extensions/model-ladder.ts tests/model-ladder.test.mjs tests/run.sh
git commit -m "feat(pi): make the model ladder follow the active provider"
```

---

### Task 2: Unpin the Explore agent

**Files:**
- Modify: `pi/agents/Explore.md:5` (delete the `model:` line; add a frontmatter comment block)
- Modify: `tests/model-ladder.test.mjs` (insert assertions before the final summary block)

**Interfaces:**
- Consumes: `tests/model-ladder.test.mjs` and its `check(name, cond)` harness from Task 1.
- Produces: nothing consumed by later tasks. Task 3 documents this change in `pi/README.md`.

**Why this is a whole task and not a one-line edit:** removing the `model:` line is what makes the ladder's per-dispatch choice take effect at all. pi-subagents resolves `agentConfig?.model ?? params.model` and sets `modelFromParams` only when the config has no model (`invocation-config.ts`) — so with any config-level `model:`, the dispatch-time parameter is discarded outright. Reinstating the line would silently disable the whole feature, and nothing else in the suite would notice. Hence the regression guard.

- [ ] **Step 1: Write the failing test**

Insert this block into `tests/model-ladder.test.mjs` **immediately before** the final `console.log(...)` / `process.exit` summary lines:

```javascript
// pi/agents/Explore.md must NOT declare a `model:`. pi-subagents resolves
// `agentConfig?.model ?? params.model` and discards the dispatch-time `model:`
// parameter outright whenever the config carries one (invocation-config.ts),
// so a reinstated pin would silently disable provider-correct search dispatch.
// Nothing else in the suite would catch it.
const exploreSrc = readFileSync(path.join(here, "../pi/agents/Explore.md"), "utf8");
const exploreLines = exploreSrc.split("\n");
const fmEnd = exploreLines.indexOf("---", 1);
check("Explore.md opens with frontmatter", exploreLines[0] === "---");
check("Explore.md frontmatter is terminated", fmEnd > 0);
// Comment lines are real YAML comments (pi parses frontmatter with the `yaml`
// package), so they are not keys and are filtered out here.
const exploreKeys = exploreLines
	.slice(1, fmEnd)
	.map((l) => l.trim())
	.filter((l) => l !== "" && !l.startsWith("#"));

check("Explore.md declares no model", !exploreKeys.some((l) => l.startsWith("model:")));
check("Explore.md keeps its description", exploreKeys.some((l) => l.startsWith("description:")));
check("Explore.md keeps its read-only tool list", exploreKeys.some((l) => l.startsWith("tools:")));
check("Explore.md keeps prompt_mode: replace", exploreKeys.some((l) => l === "prompt_mode: replace"));
check("Explore.md explains the missing model", exploreSrc.includes("No `model:` here, on purpose"));
```

This block needs three new imports and a `here` binding. Replace the file's existing single import line with exactly this header, so the top of the file reads:

```javascript
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import modelLadder, { CATALOGS, buildLadder } from "../pi/extensions/model-ladder.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
```

`let n = 0;` and the rest of the file follow unchanged.

- [ ] **Step 2: Run the test to verify it fails**

Run: `node tests/model-ladder.test.mjs`
Expected: two failures — `FAIL - Explore.md declares no model` and `FAIL - Explore.md explains the missing model` — and a non-zero exit. The other new checks should already pass.

- [ ] **Step 3: Write the implementation**

In `pi/agents/Explore.md`, delete line 5 (`model: minimax/MiniMax-M2.7`) and insert the comment block directly after the opening `---`. The frontmatter becomes exactly:

```yaml
---
# No `model:` here, on purpose — and do not add one back.
#
# The built-in Explore agent pins `anthropic/claude-haiku-4-5`, which resolves
# on no provider authenticated on this harness. pi-subagents then falls back
# *silently* to the parent model, spending the top tier on grep work. That is
# the reason this override file exists.
#
# It must stay ABSENT rather than be repointed at a cheap model: pi-subagents
# resolves `agentConfig.model ?? params.model` and discards the dispatch-time
# `model:` parameter outright whenever the config carries one
# (invocation-config.ts). Omitting it is what lets the caller pass the
# provider-correct cheap tier named by the model-ladder extension.
#
# See docs/superpowers/specs/2026-07-28-provider-aware-model-ladder-design.md
description: "Fast read-only search agent for locating code. Use it to find files by pattern (eg. \"src/components/**/*.tsx\"), grep for symbols or keywords (eg. \"API endpoints\"), or answer \"where is X defined / which files reference Y.\" Do NOT use it for code review, design-doc auditing, cross-file consistency checks, or open-ended analysis — it reads excerpts rather than whole files and will miss content past its read window. When calling, specify search breadth: \"quick\" for a single targeted lookup, \"medium\" for moderate exploration, or \"very thorough\" to search across multiple locations and naming conventions."
display_name: Explore
tools: read, bash, grep, find, ls
prompt_mode: replace
---
```

Leave the entire body (everything after the closing `---`) untouched.

- [ ] **Step 4: Run the test to verify it passes**

Run: `node tests/model-ladder.test.mjs`
Expected: `31/31 passed`, exit code 0 (Task 1's 24 checks plus the 7 added here).

- [ ] **Step 5: Verify the frontmatter still parses as YAML**

The comment block must not break pi's parser. `parseFrontmatter` slices to the first `\n---` and hands the result to the `yaml` package, so confirm no line inside the block begins with `---` and that the file still has exactly two `---` delimiter lines:

Run: `grep -c '^---$' pi/agents/Explore.md`
Expected: `2`

- [ ] **Step 6: Run the whole suite**

Run: `sh tests/run.sh`
Expected: all suites pass, exit code 0.

- [ ] **Step 7: Commit**

```bash
git add pi/agents/Explore.md tests/model-ladder.test.mjs
git commit -m "feat(pi): unpin the Explore agent so dispatch picks its model"
```

---

### Task 3: Docs, config sync, and the live symlink

**Files:**
- Modify: `pi/README.md:3-5` (intro framing), `:28-41` (ladder bullet + "Known mismatch" blockquote), `:58-61` (Explore bullet), `:70-73` (packages bullet), `:82-88` (Subagents paragraph)
- Modify: `pi/settings.example.json:3` (insert `defaultThinkingLevel`)
- Re-link: `~/.pi/agent/agents/Explore.md` → the repo file (outside the repo; user-approved) — **⚠️ voided, see Step 9: no re-link was needed or performed**

**Interfaces:**
- Consumes: the behavior delivered by Tasks 1 and 2. Nothing new is exported.
- Produces: nothing consumed by later tasks. This is the final task.

- [ ] **Step 1: Sync the settings example**

In `pi/settings.example.json`, insert one line after `"defaultModel": "glm-5.2",` so the head of the file reads:

```json
{
  "defaultProvider": "zai",
  "defaultModel": "glm-5.2",
  "defaultThinkingLevel": "high",
  "skills": [
```

Do not add `theme`, `editorPaddingX`, `hideThinkingBlock`, `enableInstallTelemetry`, `terminal`, or `lastChangelogVersion` from the live settings — those are personal UI preferences, and this file documents ai-stack wiring. The `packages` array already matches the live config; leave it alone.

- [ ] **Step 2: Verify the example matches live on the keys it claims**

Run:

```bash
python3 -c "
import json
ex = json.load(open('pi/settings.example.json'))
live = json.load(open('$HOME/.pi/agent/settings.json'))
for k in ('defaultProvider','defaultModel','defaultThinkingLevel'):
    print(k, ex.get(k) == live.get(k), ex.get(k), live.get(k))
print('packages', sorted(ex['packages']) == sorted(live['packages']))
print('extensions', sorted(ex['extensions']) == sorted(live['extensions']))
"
```

Expected: `True` on every line.

- [ ] **Step 3: Fix the README intro framing**

Replace lines 3-5:

```markdown
Thin adapter for [ai-stack](../README.md) on the [pi](https://pi.dev) terminal
harness. pi is ai-stack's **cheap/local fallback** (MiniMax models); the daily
driver is superpowers on Claude Code.
```

with:

```markdown
Thin adapter for [ai-stack](../README.md) on the [pi](https://pi.dev) terminal
harness. pi is ai-stack's **cheap/local fallback** — Z.ai GLM or MiniMax,
whichever provider the session is on; the daily driver is superpowers on
Claude Code.
```

- [ ] **Step 4: Rewrite the model-ladder bullet**

Replace the whole `extensions/model-ladder.ts` bullet **including the "Known mismatch" blockquote** (lines 28-41) with:

```markdown
- **`extensions/model-ladder.ts`** — injects a capability-ranked catalog of the
  harness's models so the controller and superpowers' subagent dispatch map role
  intent ("cheap implementer / capable reviewer") onto concrete models
  automatically, without a per-session nudge. The catalog is **provider-aware**,
  keyed off `ctx.model.provider`: on a `zai` model it lists GLM **5.2**
  (strongest; 2–3× plan quota) → **4.7** (1×, Z.ai's own recommendation for
  routine development); on a `minimax` model, **M3** (strongest) → **M2.7**
  (cheapest); on any other provider it injects nothing at all, rather than
  naming models the session cannot spend on. Because `before_agent_start` fires
  once per turn, a mid-session `/model` switch changes the catalog with no
  restart. Provider-specific knowledge, so it lives here — **not** in the shared
  `agents/GLOBAL.md`, which Claude Code and OpenCode also read on different
  models.

  > The ordering is hand-curated and has to stay that way: pi's model registry
  > cannot rank these. Every `zai` entry reports `cost: 0` (the Coding Plan is a
  > subscription), and MiniMax lists M3 and M2.7 at *identical* token cost. The
  > real currency is plan quota, which the registry does not carry.
```

- [ ] **Step 5: Rewrite the Explore bullet**

Replace the `agents/Explore.md` bullet (lines 58-61) with:

```markdown
- **`agents/Explore.md`** — overrides tintinweb's built-in `Explore` search
  agent in order to **remove** its `model:`, not to set one. The built-in pins
  `anthropic/claude-haiku-4-5`, which resolves on no provider authenticated here
  and so falls back *silently* to the parent model — spending the top tier on
  grep work. A config-level `model:` additionally makes pi-subagents discard the
  dispatch-time `model:` parameter outright, so stripping it is what lets the
  caller pick the provider-correct cheap tier named by the model ladder above.
  Symlinked into `~/.pi/agent/agents/`.

  > pi-subagents registers custom agents as whole-object replacements — no
  > field-level merge — so this file carries a full copy of the built-in's
  > description, tools and prompt. Diff it against upstream whenever
  > `@tintinweb/pi-subagents` is bumped.
```

- [ ] **Step 6: Add the missing package to the install list**

In the `packages` bullet (lines 70-73), append `@ayulab/pi-rewind` to the parenthesised list so it reads:

```markdown
- **`packages`** — `git:github.com/obra/superpowers` (the workflow layer), plus
  the subagent/todo/support packages (`@tintinweb/pi-subagents`,
  `@juicesharp/rpiv-todo`, `@juicesharp/rpiv-ask-user-question`, `pi-web-access`,
  `pi-lens`, `@hypabolic/pi-hypa`, `@ayulab/pi-rewind`).
```

- [ ] **Step 7: Rewrite the Subagents paragraph**

Replace lines 82-88 with:

```markdown
**Subagents:** superpowers dispatches the built-in `general-purpose` agent with a
per-call `model:`; the `model-ladder` extension is what makes it pick the cheap
tier for implementation and the strong tier for review, on whichever provider
the session is running. The only custom agent def kept is `agents/Explore.md`,
which strips the built-in's unresolvable `haiku` pin so that same per-call
`model:` works for search (above). Named `worker`/`reviewer` agent files were
*not* kept: superpowers never dispatches those names, so pinning models there
did nothing (Report I, §5).
```

- [ ] **Step 8: Confirm no stale MiniMax-only claims survive**

Run: `grep -n "MiniMax\|Known mismatch\|M2.7\|M3" pi/README.md`

Expected: every remaining hit is either inside the provider-aware ladder bullet (where MiniMax is one of two listed providers), the statusline bullet (which legitimately describes `mmx`), or the History section. There must be **no** occurrence of "Known mismatch", and no sentence asserting that the harness runs MiniMax models unconditionally.

- [ ] **Step 9: Re-link the live agent file**

> **⚠️ This step's premise is WRONG and it was voided, never executed.**
> `~/.pi/agent/agents` is a **directory** symlink to `<repo>/pi/agents/`, not a
> stale regular-file copy sitting one level down — `ls -la ~/.pi/agent/` shows
> the `agents` entry itself is the symlink, and `stat -c '%d %i'` on
> `~/.pi/agent/agents/Explore.md` and `<repo>/pi/agents/Explore.md` reports the
> same device and inode. There was never any drift to fix.
>
> The guard chain below does not actually gate the `ln`: `git show … && diff …
> && echo "safe"` is one line, and `ln -sf …` is the *next* line — pasting the
> block runs `ln` unconditionally regardless of what the `diff` finds.
>
> Blast radius, verified by reproduction, not assumed: because source and
> destination are the same file, GNU coreutils `ln` (this machine) detects the
> case, prints `ln: '…' and '…' are the same file`, exits 1, and leaves the
> target intact — a wasted cycle and a confusing error, **not** data loss. On
> BSD/macOS, where `ln -sf` unlinks the destination before relinking, this
> command would have been genuinely destructive: it would have replaced the
> git-tracked `pi/agents/Explore.md` with a symlink pointing at itself.
>
> The correct command, now documented in `pi/README.md`, links the whole
> directory rather than the one file:
> `ln -sfn <repo>/pi/agents ~/.pi/agent/agents`.
>
> Left below unedited as the record of what the plan actually said when it was
> (not) executed.

The live `~/.pi/agent/agents/Explore.md` is currently a regular file copy, so repo edits do not reach the harness. Confirm it is still byte-identical to the pre-Task-2 repo version before replacing it, then link:

```bash
git show main:pi/agents/Explore.md > /dev/null && \
  diff ~/.pi/agent/agents/Explore.md <(git show main:pi/agents/Explore.md) && \
  echo "safe to replace: live copy matches the pre-change repo file"
ln -sf ~/Development/Projects/fiatcode/ai-stack/pi/agents/Explore.md ~/.pi/agent/agents/Explore.md
ls -l ~/.pi/agent/agents/Explore.md
```

(`main` is the pre-change baseline, which is stable regardless of how many
commits this branch has accumulated.)

Expected: the `diff` prints the confirmation (no unique local edits are being discarded), and `ls -l` shows a symlink arrow to the repo path. If the `diff` reports differences, **stop** and report them — the live copy has diverged and the user must decide what to keep.

- [ ] **Step 10: Run the whole suite**

Run: `sh tests/run.sh`
Expected: all suites pass, exit code 0.

- [ ] **Step 11: Verify the new test is checkout-location-independent**

`tests/run.sh` cannot be run in a worktree (the pre-existing `ai-memory.test.mjs` basename failure aborts it under `set -eu`), so run the new file directly:

```bash
git worktree add ../ai-stack-ladder-check HEAD
node ../ai-stack-ladder-check/tests/model-ladder.test.mjs
git worktree remove ../ai-stack-ladder-check
```

Expected: the same `31/31 passed`, proving the test resolves `pi/agents/Explore.md` and the extension relative to itself rather than to a fixed path. The worktree directory is deliberately named something other than `ai-stack`, which is what makes it a real check.

- [ ] **Step 12: Commit**

```bash
git add pi/README.md pi/settings.example.json
git commit -m "docs(pi): document the provider-aware ladder; sync settings example"
```

---

## Out of scope — report, do not fix

`tests/ai-memory.test.mjs` asserts `projectKey` equals the git checkout's basename, hardcoded to `ai-stack`, so it fails inside any git worktree. Because `tests/run.sh` is `set -eu`, that single failure aborts the suite before it reaches the later files. This predates this work. Mention it in the final report as a follow-up; do not fold a fix into this branch.

## Live verification checklist (user-run)

Not unit-testable. Hand these to the user after Task 3:

1. In a `zai/glm-5.2` session, dump the system prompt and confirm the catalog lists `zai/glm-5.2` and `zai/glm-4.7`, and no MiniMax model.
2. `/model` to a `minimax/*` model **mid-session**, re-check — the catalog must switch to MiniMax without a restart.
3. `/model` to a model on any other provider — no ladder block at all.
4. Dispatch `Explore` with an explicit `model:` and confirm it runs on the named model.
5. Dispatch `Explore` with **no** `model:` and confirm it inherits the session model (expensive but same-provider) rather than resolving haiku or crossing to MiniMax.
6. Dispatch `Explore` with a deliberately bogus `model:` and confirm the tool result is the `"Model not found: … Available models: …"` string rather than a silent fallback.
7. Run a superpowers subagent-driven-development task end to end and confirm no dispatch lands on a provider other than the session's.
