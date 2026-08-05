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
