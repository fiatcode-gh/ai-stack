# Statusline Turn-Stats Staleness Fix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix two per-turn/stats defects in the pi statusline extension — the stale `(turn …%)` cache-hit display that survives into the next request, and the stats-row visibility guard that ignores `cacheWrite` — and close the test gap that let them ship: the extension's default export (the assembled path) currently has zero tests.

**Architecture:** `pi/extensions/statusline.ts` follows the repo's extension idiom: pure exported functions (formatters, parsers, `buildGroups`, `layout`, `buildStatsLine`) that are unit-tested directly, plus a default export that is the only place runtime `pi` / `pi-tui` objects are touched. The fix adds a new dependency-free test file, `tests/statusline-extension.test.mjs`, that drives the default export through a fake `pi` object — the same composed-path pattern `tests/flow-skills-extension.test.mjs` and the `runHandler` helper in `tests/model-ladder.test.mjs` already use. One tiny injectable seam (`StatuslineDeps.tui`) is added to the default export so bare `node` can run it without resolving `@earendil-works/pi-tui`. No network is involved: the harness pins the model provider to `qwen-token-plan`, which the quota dispatcher short-circuits before any fetch.

**Tech Stack:** TypeScript (loaded by Node's native type-stripping — only `import type` at module scope), dependency-free `.mjs` test scripts with a hand-rolled `check(name, cond)` runner, `tests/run.sh` (POSIX sh, hardcoded suite list), git with Conventional Commits.

## Background

**Where you are.** The repo is `ai-stack` at commit `e157bc9`. The file under repair is `/…/ai-stack/pi/extensions/statusline.ts` (~950 lines): a ccstatusline-style footer for the pi coding harness. Its pure exports are thoroughly tested by `tests/statusline.test.mjs` (200+ checks). Its default export — roughly lines 724–952 at `e157bc9`, but treat all line numbers in this plan as approximate; anchor every edit on the quoted code — wires event handlers (`thinking_level_select`, `model_select`, `message_start`, `session_start`, `turn_end`), quota fetchers, and a footer factory registered via `ctx.ui.setFooter`. A comment in `tests/model-ladder.test.mjs` (near its `runHandler` helper, ~line 203) records why assembled paths get driven through fake `pi` objects in this repo: "The statusline once shipped with green unit tests and a broken assembled path." Ironically, the statusline is now the only extension whose assembled path is still untested — flow-skills, model-ladder, and qwen-catalog all drive their default export.

**Defect 1 — stale per-turn cache-hit display.** The footer's stats row shows the session cache-hit rate plus the current turn's: `↑300 ↓60 R900 W50 CH72.0% (turn 90.0%)`. Turn state lives in two variables inside the default export: `turnUsages` (the accumulating usage list) and `turnStats` (the computed `TokenStats` the renderer reads). The `message_start` handler resets only the first:

```ts
pi.on("message_start", async (event) => {
	if (event.message.role === "user") turnUsages = [];
});
```

`turnStats` is only ever recomputed in the `turn_end` handler (`turnStats = sumTokenStats(turnUsages);`). So for the entire duration of request B — from the user's message until B's `turn_end` — the footer keeps rendering request A's `(turn …%)` value. The `session_start` handler has the same asymmetry: it opens with `turnUsages = [];` but leaves `turnStats` alone, so a session restarted inside the same process shows the old session's turn cache-hit until its first `turn_end`. The chosen fix is minimal and symmetric: set `turnStats = null` alongside **both** `turnUsages = []` resets. The render path already handles a null cleanly — `buildStatsLine(s, turn)` appends the turn segment only when `turn && turn.hitRate !== null`, so a null `turnStats` renders the stats row without any `(turn …)` segment. The tests pin exactly that.

**Defect 2 — stats-row visibility guard ignores `cacheWrite`.** Inside the footer factory's `render(width)`, the guard that decides whether to render the stats row at all checks three of the four token counters:

```ts
if (tokenStats.input === 0 && tokenStats.cacheRead === 0 && tokenStats.output === 0) {
	return mainLines.map(pad);
}
```

A session whose only recorded usage is cache-write tokens (e.g. `{ input: 0, output: 0, cacheRead: 0, cacheWrite: 500 }`) passes this guard's "nothing to show" test and the row is hidden — inconsistent with `buildStatsLine`, which renders `W500` (and `CH0.0%`, since prompt tokens are nonzero) for the same stats. The chosen fix adds `&& tokenStats.cacheWrite === 0` to the guard.

**Defect 3 — the assembled path is untested.** Both bugs above live entirely inside the default export, which no test executes. This plan builds a minimal fake-`pi` harness in a new file, `tests/statusline-extension.test.mjs`, wired into `tests/run.sh` (a hardcoded list — new suites must be added by hand). Scope is deliberately narrow: **no network-fetch testing.** The harness picks a provider (`qwen-token-plan`) outside the quota dispatcher's set `{minimax, zai, openai-codex, deepseek}`, so `refreshQuota` takes its early return (`quotaState = { kind: "none" }; return;`) and never fetches. The only seam that must be added to `statusline.ts` is for the dynamic `import("@earendil-works/pi-tui")` at the top of the default export: pi's real loader (jiti) aliases that specifier, but bare `node` running the tests has no node_modules and cannot resolve it, so the tests inject a two-function fake through a new optional `deps` parameter.

**Collision warning.** A later cleanup plan (sweep-07) will refactor `statusline.ts`'s duplicated per-provider readers (`readMinimaxKey` / `readZaiKey` / `readDeepseekKey` / …). Keep this plan's edits minimal and anchored on handler/function names — do not touch the reader functions, and do not reorganize the default export beyond the quoted edits — so the two plans do not collide.

## Global Constraints

- `.ts` files use **tab indentation** and the repo idiom: pure exported functions at module scope, all runtime `pi`/`pi-tui` use inside the default export, only `import type` at module scope (Node type-stripping must load the file bare).
- Tests are **dependency-free `.mjs`** scripts run by `tests/run.sh` — no test framework, no npm installs; mirror the existing `check(name, cond)` / `ok - ` / `FAIL - ` style.
- `tests/run.sh` is a **hardcoded list**; a new test file must be appended there explicitly.
- **No new dependencies** anywhere.
- **No network in tests**: the harness's provider must stay outside `{minimax, zai, openai-codex, deepseek}` so `refreshQuota` never fetches.
- Every started footer registers real `setInterval` timers — tests **must** call its `dispose()` or the node process never exits.
- **Conventional Commits** (`test:`, `refactor:`, `fix:` with the `(pi)` scope used by this repo's history).
- Full suite (`bash tests/run.sh`) green **before every commit**.
- Anchor all edits on names + quoted code, never on line numbers (they drift from `e157bc9`).

---

### Task 1: Inject a `pi-tui` seam and bootstrap the assembled-path harness

**Files:**
- `tests/statusline-extension.test.mjs` (new)
- `pi/extensions/statusline.ts` (seam)
- `tests/run.sh` (register the new suite)

**Interfaces:**
- New export in `pi/extensions/statusline.ts`:

  ```ts
  export interface StatuslineDeps {
  	tui?: {
  		truncateToWidth: (text: string, width: number) => string;
  		visibleWidth: (text: string) => number;
  	};
  }
  ```

- Default export signature changes from `async function (pi: ExtensionAPI)` to `async function (pi: ExtensionAPI, deps?: StatuslineDeps)`. pi's real loader passes one argument, so `deps` is `undefined` live and the dynamic import runs exactly as before.

**Steps:**

- [ ] Create `tests/statusline-extension.test.mjs` with this exact content (the failing test — it exercises the seam that does not exist yet):

  ```js
  // Assembled-path tests for pi/extensions/statusline.ts's DEFAULT EXPORT —
  // the block that wires state, event handlers, and the footer factory.
  // Every other extension (flow-skills, model-ladder, qwen-catalog) drives
  // its default export through a fake `pi`; the statusline once shipped with
  // green unit tests and a broken assembled path, so this file closes that
  // gap for it too.
  //
  // Dependency-free: Node's native TS type-stripping loads the .ts directly
  // (only `import type` is erased at module scope). The default export's
  // dynamic `import("@earendil-works/pi-tui")` cannot resolve under bare node
  // (no jiti, no node_modules in this repo), so a fake is injected through
  // the `StatuslineDeps.tui` seam. No network: the harness model's provider
  // is `qwen-token-plan`, which refreshQuota short-circuits to
  // `{ kind: "none" }` before any fetch.
  // Run: node tests/statusline-extension.test.mjs
  import statusline from "../pi/extensions/statusline.ts";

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

  // Same measurement/truncation semantics the pure-layout tests use: length
  // as width, slice as truncate. The real pi-tui is ANSI-aware; these tests
  // render identity-painted plain text, where length IS the width.
  const fakeTui = {
  	visibleWidth: (s) => s.length,
  	truncateToWidth: (s, w) => s.slice(0, w),
  };

  const assistantEntry = (usage) => ({ type: "message", message: { role: "assistant", usage } });

  // One activated extension instance. Stubs exactly what the default export
  // touches: pi.on / pi.getThinkingLevel / pi.exec; ctx.model /
  // ctx.sessionManager.getEntries / ctx.getContextUsage / ctx.ui.setFooter;
  // and, inside the footer factory, tui.requestRender / theme.fg /
  // footerData.getGitBranch / footerData.onBranchChange. Every started
  // footer registers real setInterval timers, so callers MUST h.dispose()
  // before finishing or the node process never exits.
  async function makeHarness() {
  	const handlers = {};
  	const pi = {
  		on: (event, fn) => {
  			handlers[event] = fn;
  		},
  		getThinkingLevel: () => "high",
  		// refreshChanges runs `git diff HEAD --numstat` through pi.exec; a
  		// canned numstat keeps the changes segment deterministic: (+3,-1).
  		exec: async () => ({ code: 0, stdout: "3\t1\tfile.ts\n" }),
  	};
  	await statusline(pi, { tui: fakeTui });

  	let entries = [];
  	let factory = null;
  	const ctx = {
  		// NOT one of {minimax, zai, openai-codex, deepseek}: refreshQuota
  		// must take its no-network early return.
  		model: { provider: "qwen-token-plan", id: "qwen-token-plan/qwen3.8-max", name: "Qwen3.8 Max" },
  		sessionManager: { getEntries: () => entries },
  		getContextUsage: () => undefined,
  		ui: { setFooter: (f) => { factory = f; } },
  	};
  	const theme = { fg: (_slot, text) => text }; // identity painter: painted == plain
  	const footerData = { getGitBranch: () => "main", onBranchChange: () => () => {} };
  	const tui = { requestRender: () => {} };
  	const footers = [];
  	return {
  		handlers,
  		ctx,
  		setEntries: (e) => { entries = e; },
  		// Emits session_start, then instantiates the footer the handler
  		// registered via ctx.ui.setFooter — the assembled render path.
  		startSession: async () => {
  			await handlers.session_start({}, ctx);
  			const footer = factory(tui, theme, footerData);
  			footers.push(footer);
  			return footer;
  		},
  		dispose: () => { for (const f of footers) f.dispose(); },
  	};
  }

  const EVENTS = ["thinking_level_select", "model_select", "message_start", "session_start", "turn_end"];

  check("default export is a function", typeof statusline === "function");
  {
  	const h = await makeHarness();
  	check("activation registers all five statusline handlers", EVENTS.every((e) => typeof h.handlers[e] === "function"));
  	h.dispose(); // no footer started — a no-op, kept for symmetry
  }

  console.log(`\n${n - fails}/${n} passed`);
  if (fails > 0) process.exit(1);
  ```

  (`assistantEntry` is unused in this task; Tasks 2–4 use it.)

- [ ] Run `node tests/statusline-extension.test.mjs` — expect **FAIL**: the process crashes before printing any `ok` lines with

  ```
  Error [ERR_MODULE_NOT_FOUND]: Cannot find package '@earendil-works/pi-tui' imported from …/pi/extensions/statusline.ts
  ```

  (non-zero exit). The default export's first line is the dynamic pi-tui import; without the seam, bare node cannot resolve it. Confirm red.

- [ ] Implement the seam in `pi/extensions/statusline.ts`. Find the default export's opening — verbatim current code:

  ```ts
  export default async function (pi: ExtensionAPI) {
  	const { truncateToWidth, visibleWidth } = await import("@earendil-works/pi-tui");
  ```

  Replace with (tabs, not spaces):

  ```ts
  /**
   * Test seam for the assembled path. Bare `node` (no jiti, no node_modules
   * in this repo) cannot resolve `@earendil-works/pi-tui`, so the extension
   * tests inject a fake here; pi's real loader passes no second argument and
   * the dynamic import runs exactly as before.
   */
  export interface StatuslineDeps {
  	tui?: {
  		truncateToWidth: (text: string, width: number) => string;
  		visibleWidth: (text: string) => number;
  	};
  }

  export default async function (pi: ExtensionAPI, deps?: StatuslineDeps) {
  	const { truncateToWidth, visibleWidth } = deps?.tui ?? (await import("@earendil-works/pi-tui"));
  ```

- [ ] Update the module header comment so it stays true. Its dynamic-import paragraph currently ends with this verbatim sentence:

  ```
   * The dynamic `import()` defers resolution until the default export actually
   * runs, which the pure-export unit tests never trigger.
  ```

  Append one sentence so the paragraph ends:

  ```
   * The dynamic `import()` defers resolution until the default export actually
   * runs, which the pure-export unit tests never trigger. The assembled-path
   * tests DO run the default export, so they inject a fake through the
   * `StatuslineDeps.tui` seam and never resolve the specifier at all.
  ```

- [ ] Run `node tests/statusline-extension.test.mjs` — expect **PASS**: `2/2 passed`, exit 0, and the process exits promptly (no live timers — no footer was started).

- [ ] Register the suite in `tests/run.sh`. The file is a hardcoded list ending with (verbatim):

  ```sh
  printf '\n'
  node "$HERE/flow-skills-extension.test.mjs"
  ```

  Append after it:

  ```sh

  printf '\n'
  node "$HERE/statusline-extension.test.mjs"
  ```

- [ ] Run `bash tests/run.sh` — expect every suite green, including the old `tests/statusline.test.mjs` (the seam must not disturb the pure exports) and the new file as the last suite.

- [ ] Commit:

  ```sh
  git add pi/extensions/statusline.ts tests/statusline-extension.test.mjs tests/run.sh
  git commit -m "test(pi): drive statusline default export through a fake pi harness"
  ```

---

### Task 2: Pin the footer assembly and the turn-stats baseline (characterization)

**Files:**
- `tests/statusline-extension.test.mjs`

**Interfaces:** none — test-only task.

These checks pin **current, correct** behavior of the assembled path, so there is no red phase: they must pass on first run. If any fails, stop and investigate the harness before proceeding — the fix tasks build on these pins.

**Steps:**

- [ ] In `tests/statusline-extension.test.mjs`, insert this block immediately **above** the final two lines (`console.log(...)` / `if (fails > 0) ...`):

  ```js
  // ---- Footer assembly + turn-stats baseline (characterization pins) ----
  // Green on current behavior: session_start installs the footer; the stats
  // row appears once the session has usage; turn_end computes "(turn …%)".
  // Session totals: 900/(300+900+50) = 72.0% CH. Turn: 900/(100+900) = 90%.
  {
  	const h = await makeHarness();
  	const footer = await h.startSession();
  	check(
  		"session_start installs a footer with render/dispose/invalidate",
  		typeof footer.render === "function" && typeof footer.dispose === "function" && typeof footer.invalidate === "function",
  	);
  	const before = footer.render(120);
  	check(
  		"footer renders branch, changes, model, and effort",
  		before.some((l) => l.includes("⎇ main") && l.includes("(+3,-1)") && l.includes("Qwen3.8 Max, high")),
  	);
  	check("no stats row while the session has no token usage", !before.some((l) => l.includes("↑")));

  	h.setEntries([assistantEntry({ input: 300, output: 60, cacheRead: 900, cacheWrite: 50 })]);
  	await h.handlers.turn_end({ message: { usage: { input: 100, output: 10, cacheRead: 900, cacheWrite: 0 } } }, h.ctx);
  	const after = footer.render(120);
  	check("turn_end shows session totals in the stats row", after.some((l) => l.includes("↑300 ↓60 R900 W50 CH72.0%")));
  	check("turn_end shows the per-turn cache-hit rate", after.some((l) => l.includes("(turn 90.0%)")));
  	h.dispose();
  }
  ```

- [ ] Run `node tests/statusline-extension.test.mjs` — expect **PASS**: `7/7 passed`, exit 0, prompt process exit (the block disposes its footer).

- [ ] Run `bash tests/run.sh` — expect all suites green.

- [ ] Commit:

  ```sh
  git add tests/statusline-extension.test.mjs
  git commit -m "test(pi): pin statusline footer assembly and turn-stats baseline"
  ```

---

### Task 3: Clear stale per-turn cache-hit stats on user message and session start (defect 1)

**Files:**
- `tests/statusline-extension.test.mjs`
- `pi/extensions/statusline.ts`

**Interfaces:** none — two internal state resets inside the default export.

**Steps:**

- [ ] In `tests/statusline-extension.test.mjs`, insert this block immediately above the final two summary lines (the two checks marked RED fail on current code; the rest are pins):

  ```js
  // ---- Defect 1: stale per-turn cache-hit display ----
  // message_start (user) reset turnUsages but left turnStats holding the
  // finished request's value, so the whole NEXT turn rendered the previous
  // turn's "(turn …%)". session_start had the same asymmetry: a session
  // restarted in the same process showed the old session's turn CH until
  // its first turn_end. A null turnStats renders the stats row WITHOUT the
  // turn segment (buildStatsLine appends it only when turn.hitRate is
  // non-null) — pinned below.
  {
  	const h = await makeHarness();
  	const footer = await h.startSession();
  	h.setEntries([assistantEntry({ input: 300, output: 60, cacheRead: 900, cacheWrite: 50 })]);
  	await h.handlers.turn_end({ message: { usage: { input: 100, output: 10, cacheRead: 900, cacheWrite: 0 } } }, h.ctx);
  	check("precondition: turn CH visible after turn_end", footer.render(120).some((l) => l.includes("(turn 90.0%)")));

  	await h.handlers.message_start({ message: { role: "assistant" } });
  	check("an assistant message_start keeps the turn CH", footer.render(120).some((l) => l.includes("(turn 90.0%)")));

  	await h.handlers.message_start({ message: { role: "user" } });
  	const afterUser = footer.render(120);
  	check("a user message_start clears the stale turn CH", !afterUser.some((l) => l.includes("(turn"))); // RED
  	check("session totals survive the per-turn reset", afterUser.some((l) => l.includes("↑300 ↓60 R900 W50 CH72.0%")));

  	await h.handlers.turn_end({ message: { usage: { input: 100, output: 10, cacheRead: 900, cacheWrite: 0 } } }, h.ctx);
  	check("the next turn_end restores a turn CH", footer.render(120).some((l) => l.includes("(turn 90.0%)")));

  	const restarted = await h.startSession();
  	check("a restarted session does not show the old session's turn CH", !restarted.render(120).some((l) => l.includes("(turn"))); // RED
  	h.dispose();
  }
  ```

- [ ] Run `node tests/statusline-extension.test.mjs` — expect **FAIL** with exit 1 and exactly these two failures:

  ```
  FAIL - a user message_start clears the stale turn CH
  FAIL - a restarted session does not show the old session's turn CH
  ```

  (`11/13 passed`.) Confirm red.

- [ ] Implement in `pi/extensions/statusline.ts`. Edit 1 — the `message_start` handler; verbatim current code:

  ```ts
  	pi.on("message_start", async (event) => {
  		if (event.message.role === "user") turnUsages = [];
  	});
  ```

  Replace with:

  ```ts
  	pi.on("message_start", async (event) => {
  		if (event.message.role === "user") {
  			turnUsages = [];
  			turnStats = null;
  		}
  	});
  ```

- [ ] Edit 2 — the `session_start` handler's opening; verbatim current code:

  ```ts
  	pi.on("session_start", async (_event, ctx) => {
  		turnUsages = [];
  		thinkingLevel = pi.getThinkingLevel();
  ```

  Replace with:

  ```ts
  	pi.on("session_start", async (_event, ctx) => {
  		turnUsages = [];
  		turnStats = null;
  		thinkingLevel = pi.getThinkingLevel();
  ```

- [ ] Run `node tests/statusline-extension.test.mjs` — expect **PASS**: `13/13 passed`, exit 0.

- [ ] Run `bash tests/run.sh` — expect all suites green (in particular `tests/statusline.test.mjs`: the pure `buildStatsLine`/`sumTokenStats` exports are untouched).

- [ ] Commit:

  ```sh
  git add pi/extensions/statusline.ts tests/statusline-extension.test.mjs
  git commit -m "fix(pi): clear stale per-turn cache-hit display on user message and session start"
  ```

---

### Task 4: Count cacheWrite in the stats-row visibility guard (defect 2)

**Files:**
- `tests/statusline-extension.test.mjs`
- `pi/extensions/statusline.ts`

**Interfaces:** none — one condition inside the footer factory's `render`.

**Steps:**

- [ ] In `tests/statusline-extension.test.mjs`, insert this block immediately above the final two summary lines:

  ```js
  // ---- Defect 2: stats-row visibility guard ignored cacheWrite ----
  // A session whose only usage is cache-write tokens has a stats line
  // buildStatsLine renders as "↑0 W500 CH0.0%" (prompt = 500 > 0, so the
  // hit rate is a real 0), but the render() guard checked only
  // input/cacheRead/output and hid the whole row.
  {
  	const h = await makeHarness();
  	h.setEntries([assistantEntry({ input: 0, output: 0, cacheRead: 0, cacheWrite: 500 })]);
  	const footer = await h.startSession();
  	const lines = footer.render(120);
  	check("cacheWrite-only usage still shows the stats row", lines.some((l) => l.includes("W500"))); // RED
  	check("cacheWrite-only stats row renders the full line", lines.some((l) => l.includes("↑0 W500 CH0.0%"))); // RED
  	h.dispose();
  }
  ```

- [ ] Run `node tests/statusline-extension.test.mjs` — expect **FAIL** with exit 1 and exactly these two failures:

  ```
  FAIL - cacheWrite-only usage still shows the stats row
  FAIL - cacheWrite-only stats row renders the full line
  ```

  (`13/15 passed`.) Confirm red.

- [ ] Implement in `pi/extensions/statusline.ts`, inside the footer factory's `render(width)`; verbatim current code:

  ```ts
  					if (tokenStats.input === 0 && tokenStats.cacheRead === 0 && tokenStats.output === 0) {
  						return mainLines.map(pad);
  					}
  ```

  Replace with:

  ```ts
  					if (tokenStats.input === 0 && tokenStats.cacheRead === 0 && tokenStats.output === 0 && tokenStats.cacheWrite === 0) {
  						return mainLines.map(pad);
  					}
  ```

- [ ] Run `node tests/statusline-extension.test.mjs` — expect **PASS**: `15/15 passed`, exit 0. Also confirm Task 2's `"no stats row while the session has no token usage"` pin still passes — the all-zero case must stay hidden.

- [ ] Run `bash tests/run.sh` — expect all suites green.

- [ ] Commit:

  ```sh
  git add pi/extensions/statusline.ts tests/statusline-extension.test.mjs
  git commit -m "fix(pi): count cacheWrite in statusline stats-row visibility guard"
  ```

---

## Coverage check

- Defect 1 (stale `(turn …%)` across `message_start` and `session_start` resets) → Task 3, red-first through the assembled path.
- Defect 2 (`cacheWrite`-blind visibility guard) → Task 4, red-first through the assembled path.
- Defect 3 (untested default export) → Tasks 1–2: seam + harness + characterization pins; every fix test in Tasks 3–4 runs through the same harness.
- Deliberately out of scope: quota-fetch testing (harness never enters the fetch dispatch), per-provider reader dedup (reserved for sweep-07), any change to the pure exports or `tests/statusline.test.mjs`.
