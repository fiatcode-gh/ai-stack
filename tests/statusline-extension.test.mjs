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

console.log(`\n${n - fails}/${n} passed`);
if (fails > 0) process.exit(1);
