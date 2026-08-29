// Assembled-path tests for pi/extensions/statusline.ts's DEFAULT EXPORT —
// the block that wires state, event handlers, and the footer factory.
// Every other extension (flow-skills, model-ladder) drives
// its default export through a fake `pi`; the statusline once shipped with
// green unit tests and a broken assembled path, so this file closes that
// gap for it too.
//
// Dependency-free: Node's native TS type-stripping loads the .ts directly
// (only `import type` is erased at module scope). The default export's
// dynamic `import("@earendil-works/pi-tui")` cannot resolve under bare node
// (no jiti, no node_modules in this repo), so a fake is injected through
// the `StatuslineDeps.tui` seam. No network: the harness model's provider
// is `openrouter`, which refreshQuota short-circuits to
// `{ kind: "none" }` before any fetch.
// Run: node tests/statusline-extension.test.mjs
// tier: pi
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

const assistantEntry = (usage) => ({
	type: "message",
	message: { role: "assistant", usage },
});

// One activated extension instance. Stubs exactly what the default export
// touches: pi.on / pi.getThinkingLevel / pi.exec; ctx.model /
// ctx.sessionManager.getEntries / ctx.sessionManager.getBranch /
// ctx.getContextUsage / ctx.ui.setFooter; and, inside the footer factory,
// tui.requestRender / theme.fg / footerData.getGitBranch /
// footerData.onBranchChange. Every started footer registers real
// setInterval timers, so callers MUST h.dispose() before finishing or the
// node process never exits.
//
// `entries` and `branch` model real pi's SessionManager semantics
// (verified against the installed @earendil-works/pi-coding-agent):
// getEntries() is the append-only FULL log — a rewind (branch()) never
// removes anything from it — while getBranch() is only the entries on the
// ACTIVE branch, which a rewind narrows by moving the leaf pointer. A fake
// that let setEntries() shrink BOTH would make getEntries() itself branch-
// scoped, which real pi's getEntries() is documented not to be; that
// mismatch is exactly what let an earlier version of this test pass
// against a production no-op.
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
	let branch = [];
	let factory = null;
	const ctx = {
		// NOT one of {openai-codex, deepseek}: refreshQuota must take its
		// no-network early return.
		model: {
			provider: "openrouter",
			id: "openrouter/test-model",
			name: "Test Model",
		},
		sessionManager: { getEntries: () => entries, getBranch: () => branch },
		getContextUsage: () => undefined,
		ui: {
			setFooter: (f) => {
				factory = f;
			},
		},
	};
	const theme = { fg: (_slot, text) => text }; // identity painter: painted == plain
	const footerData = {
		getGitBranch: () => "main",
		onBranchChange: () => () => {},
	};
	// pi's dock as the footer sees it through `tui.children` (verified against
	// @earendil-works/pi-coding-agent 0.84.1): a flat list whose last two
	// entries are the belowEditor widget container and the footer container.
	// startSession() mounts the footer INSIDE footerContainer, the same way
	// setExtensionFooter does, so the extension has to walk the tree to find
	// itself rather than being handed its own position.
	const widgetContainerBelow = { children: [] };
	const footerContainer = { children: [] };
	const tui = {
		requestRender: () => {},
		children: [widgetContainerBelow, footerContainer],
	};
	const footers = [];
	return {
		handlers,
		ctx,
		// Normal growth, no divergence yet: every existing caller of
		// setEntries() means "the session's on-branch history is exactly
		// this", so both the full log and the active branch move together.
		//
		// Throwing on a shrink is load-bearing, not defensive tidiness. Real
		// pi's getEntries() is append-only, so a test that simulated a rewind
		// by calling setEntries() with a shorter array would shrink the "full
		// log" too — and a getEntries()-based implementation would pass again,
		// silently reinstating the production no-op that reading getBranch()
		// exists to fix. Rewinds must go through rewindBranch().
		setEntries: (e) => {
			if (e.length < entries.length)
				throw new Error(
					`setEntries() cannot shrink the append-only log (${entries.length} -> ${e.length}); use rewindBranch() to model a rewind`,
				);
			entries = e;
			branch = e;
		},
		// A rewind: the append-only log is untouched (real pi never removes
		// entries), but the active branch narrows to a prefix/subset.
		rewindBranch: (b) => {
			branch = b;
		},
		// Emits session_start, then instantiates the footer the handler
		// registered via ctx.ui.setFooter — the assembled render path.
		startSession: async () => {
			await handlers.session_start({}, ctx);
			const footer = factory(tui, theme, footerData);
			footerContainer.children = [footer];
			footers.push(footer);
			return footer;
		},
		// Mount/unmount a fake belowEditor widget (pi-subagents' FleetView is
		// the live one) in the container directly above the footer.
		setWidgetAbove: (shown) => {
			widgetContainerBelow.children = shown
				? [{ render: () => ["fleet"] }]
				: [];
		},
		dispose: () => {
			for (const f of footers) f.dispose();
		},
	};
}

const EVENTS = [
	"thinking_level_select",
	"model_select",
	"message_start",
	"session_start",
	"turn_end",
	"session_tree",
];

check("default export is a function", typeof statusline === "function");
{
	const h = await makeHarness();
	check(
		"activation registers all six statusline handlers",
		EVENTS.every((e) => typeof h.handlers[e] === "function"),
	);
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
		typeof footer.render === "function" &&
			typeof footer.dispose === "function" &&
			typeof footer.invalidate === "function",
	);
	const before = footer.render(120);
	check(
		"footer renders branch, changes, model, and effort",
		before.some(
			(l) =>
				l.includes("⎇ main") &&
				l.includes("(+3,-1)") &&
				l.includes("Test Model, high"),
		),
	);
	check(
		"no stats row while the session has no token usage",
		!before.some((l) => l.includes("↑")),
	);

	h.setEntries([
		assistantEntry({ input: 300, output: 60, cacheRead: 900, cacheWrite: 50 }),
	]);
	await h.handlers.turn_end(
		{
			message: {
				usage: { input: 100, output: 10, cacheRead: 900, cacheWrite: 0 },
			},
		},
		h.ctx,
	);
	const after = footer.render(120);
	check(
		"turn_end shows session totals in the stats row",
		after.some((l) => l.includes("↑300 ↓60 R900 W50 CH72.0%")),
	);
	check(
		"turn_end shows the per-turn cache-hit rate",
		after.some((l) => l.includes("(turn 90.0%)")),
	);
	h.dispose();
}

// ---- Blank line above the bar when a widget sits directly above it ----
// pi renders widgetContainerBelow flush against the footer — no spacer, unlike
// widgetContainerAbove which gets a leading one. So whenever a belowEditor
// widget is mounted (pi-subagents' FleetView, pi-lens), the bar touches it.
// The footer opens a blank line of its own in exactly that case, and must
// leave the widget-less bar byte-identical to what it renders today.
{
	const h = await makeHarness();
	const footer = await h.startSession();
	h.setEntries([
		assistantEntry({ input: 300, output: 60, cacheRead: 900, cacheWrite: 50 }),
	]);
	await h.handlers.turn_end(
		{
			message: {
				usage: { input: 100, output: 10, cacheRead: 900, cacheWrite: 0 },
			},
		},
		h.ctx,
	);

	const bare = footer.render(120);
	check(
		"no widget above: the bar opens on its first content line",
		bare[0] !== "",
	);
	check(
		"no widget above: precondition, the bar has a main row and a stats row",
		bare.length === 2,
	);

	h.setWidgetAbove(true);
	const spaced = footer.render(120);
	check("a widget above opens a blank line over the bar", spaced[0] === "");
	check(
		"the blank line is added, not substituted for content",
		spaced.length === bare.length + 1,
	);
	check(
		"the bar's own content is untouched by the blank line",
		spaced.slice(1).join("\n") === bare.join("\n"),
	);
	check(
		"only one blank line is opened, not one per rendered row",
		spaced.filter((l) => l === "").length === 1,
	);
	check("the blank line carries no padding of its own", spaced[0].length === 0);

	// Live, without remounting: the FleetView clears itself the moment its last
	// agent finishes, and the bar has to close the gap on the very next frame.
	h.setWidgetAbove(false);
	check(
		"the blank line is dropped again when the widget clears",
		footer.render(120).join("\n") === bare.join("\n"),
	);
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
	h.setEntries([
		assistantEntry({ input: 300, output: 60, cacheRead: 900, cacheWrite: 50 }),
	]);
	await h.handlers.turn_end(
		{
			message: {
				usage: { input: 100, output: 10, cacheRead: 900, cacheWrite: 0 },
			},
		},
		h.ctx,
	);
	check(
		"precondition: turn CH visible after turn_end",
		footer.render(120).some((l) => l.includes("(turn 90.0%)")),
	);

	await h.handlers.message_start({ message: { role: "assistant" } });
	check(
		"an assistant message_start keeps the turn CH",
		footer.render(120).some((l) => l.includes("(turn 90.0%)")),
	);

	await h.handlers.message_start({ message: { role: "user" } });
	const afterUser = footer.render(120);
	check(
		"a user message_start clears the stale turn CH",
		!afterUser.some((l) => l.includes("(turn")),
	); // RED
	check(
		"session totals survive the per-turn reset",
		afterUser.some((l) => l.includes("↑300 ↓60 R900 W50 CH72.0%")),
	);

	await h.handlers.turn_end(
		{
			message: {
				usage: { input: 100, output: 10, cacheRead: 900, cacheWrite: 0 },
			},
		},
		h.ctx,
	);
	check(
		"the next turn_end restores a turn CH",
		footer.render(120).some((l) => l.includes("(turn 90.0%)")),
	);

	const restarted = await h.startSession();
	check(
		"a restarted session does not show the old session's turn CH",
		!restarted.render(120).some((l) => l.includes("(turn")),
	); // RED
	h.dispose();
}

// ---- Defect 2: stats-row visibility guard ignored cacheWrite ----
// A session whose only usage is cache-write tokens has a stats line
// buildStatsLine renders as "↑0 W500 CH0.0%" (prompt = 500 > 0, so the
// hit rate is a real 0), but the render() guard checked only
// input/cacheRead/output and hid the whole row.
{
	const h = await makeHarness();
	h.setEntries([
		assistantEntry({ input: 0, output: 0, cacheRead: 0, cacheWrite: 500 }),
	]);
	const footer = await h.startSession();
	const lines = footer.render(120);
	check(
		"cacheWrite-only usage still shows the stats row",
		lines.some((l) => l.includes("W500")),
	); // RED
	check(
		"cacheWrite-only stats row renders the full line",
		lines.some((l) => l.includes("↑0 W500 CH0.0%")),
	); // RED
	h.dispose();
}

// ---- Task 6: dispose() must only release the requestRender handle it owns ----
// A double session_start (footer B mounts while footer A is still alive) is
// the harness's own reminder that it makes no ordering promise about when a
// stale footer gets torn down. If A's dispose nulls the SHARED handle after
// B installed its own, model_select's `requestRender?.()` goes silent for
// the rest of the session — B never repaints again.
{
	const h = await makeHarness();

	// An independent footer mount: its own provider, its own tui (with a
	// render counter instead of the shared no-op), and its own factory
	// capture — but sharing `h.handlers`, i.e. the one extension instance
	// under test, which is where the shared requestRender handle lives.
	const mountFooter = (provider) => {
		let factory = null;
		const ctx = {
			model: { provider, id: `${provider}/m`, name: "M" },
			sessionManager: { getEntries: () => [], getBranch: () => [] },
			getContextUsage: () => undefined,
			ui: {
				setFooter: (f) => {
					factory = f;
				},
			},
		};
		const tui = { renders: 0, requestRender: null };
		tui.requestRender = () => {
			tui.renders++;
		};
		const theme = { fg: (_slot, text) => text };
		const footerData = {
			getGitBranch: () => null,
			onBranchChange: () => () => {},
		};
		return {
			tui,
			mount: async () => {
				await h.handlers.session_start({}, ctx);
				return factory(tui, theme, footerData);
			},
		};
	};

	const a = mountFooter("other");
	const b = mountFooter("another");
	const footerA = await a.mount(); // footer A mounts, installs the shared handle
	const footerB = await b.mount(); // footer B mounts while A is still alive (double session_start)
	footerA.dispose(); // the STALE dispose — must not touch B's handle

	const beforeStale = b.tui.renders;
	await h.handlers.model_select({ model: { provider: "yet-another" } });
	check(
		"stale dispose does not kill the fresh footer's render handle",
		b.tui.renders > beforeStale,
	);

	// The non-stale path: B's OWN dispose must still clear the handle it
	// owns, or the guard could be satisfied by simply never clearing at all.
	footerB.dispose();
	const beforeOwn = b.tui.renders;
	await h.handlers.model_select({ model: { provider: "one-more" } });
	check(
		"the current footer's own dispose still clears its render handle",
		b.tui.renders === beforeOwn,
	);
}

// ---- Task 7: session_tree must refresh both stats from current state ----
// pi fires session_tree only from /tree navigation — rewind, undo, and
// branch-summary; subagent dispatch does NOT fire it (verified against
// pi-coding-agent 0.83.0, contra pi/docs/FIELD-TEST-REPORT-I.md). Neither
// message_start nor session_start fires alongside it. Before this
// handler exists, both turnStats and tokenStats keep describing a turn/session
// that the rewind just discarded. Calling a handler that might not exist yet
// would throw a bare TypeError and abort the rest of this file (every check
// after it silently never runs) — checking `typeof` first turns a missing
// handler into one ordinary, informative FAIL instead, and the two behavioral
// checks below are short-circuited by that same `hasHandler` flag so they
// read as clean FAILs rather than crashing on a stale post-rewind render.
//
// The rewind is modeled with rewindBranch(), NOT setEntries(): real pi's
// getEntries() is append-only and a rewind never shrinks it (branch() only
// moves the leaf pointer), so the discarded message must stay in `entries`
// here too. Only `branch` — what getBranch() returns — narrows. A fix that
// still reads getEntries() must see the discarded message and fail this.
{
	const h = await makeHarness();
	// Session so far: two assistant messages. Sums to input=500 output=60
	// cacheRead=900 cacheWrite=50 -> CH 900/(500+900+50) = 62.1%.
	const firstMessage = assistantEntry({
		input: 200,
		output: 0,
		cacheRead: 0,
		cacheWrite: 0,
	});
	const secondMessage = assistantEntry({
		input: 300,
		output: 60,
		cacheRead: 900,
		cacheWrite: 50,
	});
	h.setEntries([firstMessage, secondMessage]);
	const footer = await h.startSession();
	// turn_end's own usage argument (independent of the entries above, same
	// as every other turn_end call in this file): 900/(100+900) = 90.0%.
	await h.handlers.turn_end(
		{
			message: {
				usage: { input: 100, output: 10, cacheRead: 900, cacheWrite: 0 },
			},
		},
		h.ctx,
	);

	const before = footer.render(120);
	check(
		"precondition: pre-rewind footer shows the full session total and turn CH",
		before.some((l) => l.includes("↑500 ↓60 R900 W50 CH62.1%")) &&
			before.some((l) => l.includes("(turn 90.0%)")),
	);

	// Simulate a rewind that discards the second (last) assistant message:
	// the append-only log (`entries`, i.e. getEntries()) is left untouched —
	// still both messages — while the active branch (getBranch()) narrows to
	// just the first. This is what a real pi rewind leaves behind.
	h.rewindBranch([firstMessage]);

	const hasHandler = typeof h.handlers.session_tree === "function";
	check("session_tree handler is registered", hasHandler);
	if (hasHandler) {
		await h.handlers.session_tree({}, h.ctx);
	} else {
		console.log(
			"note - session_tree handler missing; skipped behavioral drivers below to avoid an uninformative TypeError",
		);
	}

	const after = footer.render(120);
	// firstMessage alone sums to input=200, output=0, cacheRead=0, cacheWrite=0
	// -> buildStatsLine renders exactly "↑200" (no ↓/R/W/CH: all three are 0).
	check(
		"session_tree drops the discarded turn's session total (500 -> 200)",
		hasHandler &&
			after.some((l) => l.includes("↑200")) &&
			!after.some((l) => l.includes("↑500")),
	);
	check(
		"session_tree clears the discarded turn's cache-hit percentage",
		hasHandler && !after.some((l) => l.includes("(turn")),
	);
	h.dispose();
}

// ---- Task 3a: tick's requestRender throw must not escape the interval ----
// poll's callback is a promise chain ending in `.catch(() => {})`; tick's
// is a plain synchronous callback with no such guard, so a throwing
// tui.requestRender() would be an unhandled exception on the LIVE footer,
// not only a stale one. The real setInterval fires on a 30s clock (TICK_MS),
// far too slow to wait out here, so this intercepts global.setInterval during
// footer mount to capture the tick callback itself — identified by its own 30s
// clock, not by capture position (see below) — and invokes it directly and
// synchronously, proving the callback body swallows the throw without waiting
// on or depending on the real timer ever firing.
//
// The fake handles setInterval returns here are plain objects, not real
// Timeouts, so dispose()'s clearInterval() calls receive them. That is
// harmless: clearInterval ignores a value that is not a live timer. The two
// assertions below therefore pin BOTH that the throw is swallowed AND that
// requestRender was actually called — without the second, deleting the
// requestRender() call from tick entirely would leave this check green.
{
	const h = await makeHarness();
	const ctx = {
		model: { provider: "yet-another", id: "yet-another/m", name: "M" },
		sessionManager: { getEntries: () => [], getBranch: () => [] },
		getContextUsage: () => undefined,
		ui: {
			setFooter: (f) => {
				factory = f;
			},
		},
	};
	let factory = null;
	await h.handlers.session_start({}, ctx);

	let renderCalls = 0;
	const tui = {
		requestRender: () => {
			renderCalls++;
			throw new Error("render blew up");
		},
	};
	const theme = { fg: (_slot, text) => text };
	const footerData = {
		getGitBranch: () => null,
		onBranchChange: () => () => {},
	};

	const originalSetInterval = global.setInterval;
	const captured = [];
	global.setInterval = (fn, ms) => {
		captured.push({ fn, ms });
		return { fake: captured.length };
	};

	let footer;
	try {
		footer = factory(tui, theme, footerData);
	} finally {
		global.setInterval = originalSetInterval;
	}

	check(
		"footer mount captured exactly poll + tick intervals",
		captured.length === 2,
	);
	// Select tick by its OWN interval (TICK_MS = 30_000, vs poll's 120_000)
	// rather than by capture position: picking captured[1] would silently
	// start testing poll -- whose promise chain already .catch()es -- if the
	// two setInterval calls were ever reordered, and the check would then
	// pass no matter what tick does.
	const tickEntries = captured.filter((c) => c.ms === 30_000);
	check(
		"exactly one captured interval runs on the 30s tick clock",
		tickEntries.length === 1,
	);
	const tickCallback = tickEntries[0].fn;

	let threw = false;
	try {
		tickCallback();
	} catch {
		threw = true;
	}
	check(
		"tick's throwing requestRender does not propagate out of the interval callback",
		!threw,
	);
	check(
		"tick actually called requestRender (so the swallow is not vacuous)",
		renderCalls === 1,
	);

	footer.dispose();
	h.dispose();
}

// ---- ollama-cloud dispatch: the shared poll fetches /api/usage and the
// bar renders gauge + computed countdown. Fetch is stubbed and the
// credential store points at a fixture dir, so the test never touches the
// real auth.json or the network. The countdown is computed from the LIVE
// clock, so assert its SHAPE, not a fixed string.
{
	const h = await makeHarness();
	const footer = await h.startSession();
	const realFetch = globalThis.fetch;
	const realAuthDir = process.env.PI_AUTH_DIR;
	const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
	const { join } = await import("node:path");
	const { tmpdir } = await import("node:os");
	const dir = mkdtempSync(join(tmpdir(), "statusline-auth-"));
	writeFileSync(
		join(dir, "auth.json"),
		JSON.stringify({ "ollama-cloud": { type: "api_key", key: "test-key" } }),
	);
	process.env.PI_AUTH_DIR = dir;
	globalThis.fetch = async () => ({
		status: 200,
		text: async () =>
			JSON.stringify({
				limits: { session: { usage: 0.587 }, weekly: { usage: 0.362 } },
			}),
	});
	try {
		await h.handlers.model_select({
			model: {
				provider: "ollama-cloud",
				id: "ollama-cloud/glm-5.3-flash",
				name: "GLM",
			},
		});
		const lines = footer.render(160);
		check(
			"model_select to ollama-cloud renders both gauges with countdowns",
			lines.some((l) => /41\.3% \d+[dhm]/.test(l) && /63\.8% \d+[dhm]/.test(l)),
		);
		// A provider with no quota source clears the group instead of riding
		// ollama's numbers (existing behavior, now over the ollama branch).
		await h.handlers.model_select({
			model: { provider: "openrouter", id: "openrouter/x", name: "X" },
		});
		check(
			"model_select away from ollama clears the gauges",
			!footer.render(160).some((l) => l.includes("41.3%")),
		);
	} finally {
		globalThis.fetch = realFetch;
		if (realAuthDir === undefined) delete process.env.PI_AUTH_DIR;
		else process.env.PI_AUTH_DIR = realAuthDir;
		rmSync(dir, { recursive: true, force: true });
		h.dispose();
	}
}

console.log(`\n${n - fails}/${n} passed`);
if (fails > 0) process.exit(1);
