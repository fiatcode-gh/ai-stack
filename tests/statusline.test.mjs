// Tests for pi/extensions/statusline.ts pure logic. Dependency-free: Node's
// native TS type-stripping loads the .ts directly (only import type is erased).
// Run: node tests/statusline.test.mjs
// tier: pi
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	COLORS,
	compactDuration,
	formatTokens,
	formatUsage,
	formatCredit,
	prettyModel,
	parseNumstat,
	classifyProviderFetch,
	QUOTA_HTTP,
	readAuthKey,
	DEEPSEEK_NO_KEY,
	parseDeepseekBalance,
	parseCodexUsage,
	readDeepseekKey,
	readOllamaKey,
	OLLAMA_NO_KEY,
	parseOllamaUsage,
	nextSessionResetMs,
	nextWeeklyResetMs,
	readOllamaFetch,
	readCodexToken,
	readDeepseekFetch,
	CODEX_NO_LOGIN,
	CODEX_TOKEN_EXPIRED,
	curlConfig,
	splitCurlOutput,
	readCodexFetch,
	CURL_MISSING,
	CODEX_UA,
	POLL_MS,
	applyFetch,
	makeGenerationGuard,
	buildGroups,
	layout,
	BRANCH_SYMBOL,
	sumTokenStats,
	buildStatsLine,
	hasWidgetAbove,
} from "../pi/extensions/statusline.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const throws = () => {
	throw new Error("ENOENT");
};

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

// COLORS — semantic pi theme slots, resolved by the harness at render. No hex:
// the bar must follow theme switches and share one palette with the pi-lens /
// pi-subagents widgets stacked above it, which paint via theme.fg().
const THEME_SLOTS = new Set([
	"accent",
	"border",
	"borderAccent",
	"borderMuted",
	"success",
	"error",
	"warning",
	"muted",
	"dim",
	"text",
]);
check(
	"COLORS holds no hex literals",
	Object.values(COLORS).every((v) => !String(v).startsWith("#")),
);
check(
	"COLORS values are all real pi ThemeColor slots",
	Object.values(COLORS).every((v) => THEME_SLOTS.has(v)),
);
check(
	"COLORS keys are roles, not colour names",
	"branch" in COLORS && "model" in COLORS && "context" in COLORS,
);
// Value ramp, not hue: separators and the secondary stats row sit below the
// mid-weight identity segments, which sit below the actionable gauges.
check(
	"separators and stats are the quietest slots",
	COLORS.sep === "dim" && COLORS.stats === "dim",
);
check(
	"branch and effort are mid-weight",
	COLORS.branch === "muted" && COLORS.effort === "muted",
);
check(
	"context and usage are the brightest",
	COLORS.context === "accent" && COLORS.usage === "accent",
);

// compactDuration
const MIN = 60_000;
check("dur minutes only", compactDuration(3 * MIN) === "3m");
check("dur hours+minutes", compactDuration((60 + 47) * MIN) === "1h47m");
check(
	"dur days+hours+minutes",
	compactDuration(((24 + 8) * 60 + 17) * MIN) === "1d8h17m",
);
check("dur exact hour", compactDuration(60 * MIN) === "1h0m");
check("dur zero", compactDuration(0) === "0m");
check("dur negative clamps", compactDuration(-5000) === "0m");

// formatTokens
check("tokens below 1k", formatTokens(950) === "950");
check("tokens k one decimal", formatTokens(241_400) === "241.4k");
check("tokens k compact no decimal", formatTokens(241_400, true) === "241k");
check("tokens millions", formatTokens(2_500_000) === "2.5M");

// Boundary: a k-value that ROUNDS to 1000 must promote to M — "1000.0k" /
// "1000k" is never a valid rendering. The two modes have different
// thresholds because they round to different precisions.
check(
	"tokens compact 999,600 promotes to 1.0M (was 1000k)",
	formatTokens(999_600, true) === "1.0M",
);
check(
	"tokens full 999,960 promotes to 1.0M (was 1000.0k)",
	formatTokens(999_960) === "1.0M",
);
check(
	"tokens full 999,600 stays 999.6k (only compact rounding reaches 1000 here)",
	formatTokens(999_600) === "999.6k",
);
check("tokens full 999,400 stays k", formatTokens(999_400) === "999.4k");
check("tokens compact 999,400 stays k", formatTokens(999_400, true) === "999k");
check("tokens exactly 1,000,000 renders M", formatTokens(1_000_000) === "1.0M");

// formatUsage
check("usage full remaining, one decimal", formatUsage(66) === "66.0%");
check("usage compact remaining, no decimal", formatUsage(66, true) === "66%");
check("usage full remaining 100%", formatUsage(100) === "100.0%");

// formatCredit — currency codes from the balance response to display symbols.
check(
	"formatCredit USD dollar",
	formatCredit({ currency: "USD", amount: 4.28 }) === "$4.28",
);
check(
	"formatCredit CNY yen",
	formatCredit({ currency: "CNY", amount: 30 }) === "¥30.00",
);
check(
	"formatCredit EUR euro",
	formatCredit({ currency: "EUR", amount: 9.99 }) === "€9.99",
);
check(
	"formatCredit GBP pound",
	formatCredit({ currency: "GBP", amount: 12.5 }) === "£12.50",
);
check(
	"formatCredit unknown code renders raw",
	formatCredit({ currency: "JPY", amount: 500 }) === "JPY 500.00",
);
check(
	"formatCredit zero",
	formatCredit({ currency: "USD", amount: 0 }) === "$0.00",
);

// prettyModel
check(
	"model prefers name",
	prettyModel({ name: "Opus 4.8", id: "x" }) === "Opus 4.8",
);
check(
	"model strips provider prefix",
	prettyModel({ id: "deepseek/deepseek-v3.2" }) === "deepseek-v3.2",
);
check("model undefined", prettyModel(undefined) === "no model");

// parseNumstat
check(
	"numstat sums",
	JSON.stringify(parseNumstat("4\t5\tfile\n2\t0\tother\n")) ===
		JSON.stringify({ added: 6, removed: 5 }),
);
check(
	"numstat binary rows zero",
	JSON.stringify(parseNumstat("-\t-\timg.png\n")) ===
		JSON.stringify({ added: 0, removed: 0 }),
);
check(
	"numstat empty",
	JSON.stringify(parseNumstat("")) === JSON.stringify({ added: 0, removed: 0 }),
);

// buildGroups / layout
const plain = (toks) => toks.map((t) => t.text).join("");

const snap = {
	branch: "main",
	changes: { added: 4, removed: 5 },
	model: "Opus 4.8",
	effort: "high",
	contextTokens: 241_400,
	contextWindow: 1_000_000,
	quota: {
		kind: "ok",
		quota: {
			kind: "windows",
			windows: [
				{ remainingPct: 66, endMs: 1_000_000 },
				{ remainingPct: 23, endMs: 100_000_000 },
			],
		},
	},
	now: 0,
};
const g = buildGroups(snap);
check(
	"left full has branch+symbol",
	plain(g.leftFull).startsWith(`${BRANCH_SYMBOL} main`),
);
check("left full has changes", plain(g.leftFull).includes("(+4,-5)"));
check(
	"left full has model+effort+tokens",
	plain(g.leftFull).includes("Opus 4.8, high - 241.4k/1.0M"),
);
check(
	"right full has remaining% and timers",
	plain(g.rightFull).includes("66.0%") && plain(g.rightFull).includes("16m"),
);
check(
	"left compact keeps separators tight",
	plain(g.leftCompact).includes("Opus 4.8,high-241k/1.0M"),
);
check("right compact tightens percent", plain(g.rightCompact).includes("66%"));

// hidden segments omitted
const g2 = buildGroups({
	...snap,
	changes: null,
	contextTokens: null,
	quota: { kind: "none" },
});
check("no changes segment when null", !plain(g2.leftFull).includes("(+"));
check("no tokens segment when null", !plain(g2.leftFull).includes("241"));
check(
	"no context separator when tokens null",
	!plain(g2.leftFull).includes("high-"),
);
check("empty right group when quota none", g2.rightFull.length === 0);

const g3 = buildGroups({ ...snap, branch: null, changes: null });
check(
	"no leading separator when git group empty",
	plain(g3.leftFull).startsWith("Opus 4.8"),
);

// Ollama windows render gauge -> countdown, exactly like codex: the 5h/7d
// labels are gone because the countdowns disambiguate the two windows.
// snap.now is 0, so endMs doubles as the remaining duration.
{
	const go = buildGroups({
		...snap,
		quota: {
			kind: "ok",
			quota: {
				kind: "windows",
				windows: [
					{ remainingPct: 41.3, endMs: 600_000 },
					{ remainingPct: 63.8, endMs: 141_000_000 },
				],
			},
		},
	});
	check(
		"ollama right full reads gauge then countdown",
		plain(go.rightFull).includes("41.3% 10m | 63.8% 1d15h10m"),
	);
	check(
		"ollama right compact rounds the gauge, keeps the countdown",
		plain(go.rightCompact).includes("41% 10m|64% 1d15h10m"),
	);
	check(
		"gauge rides the usage slot, countdown the resetTimer slot",
		go.rightFull[0].text === "41.3%" &&
			go.rightFull[0].color === COLORS.usage &&
			go.rightFull[2].color === COLORS.resetTimer,
	);
	// Crossing a boundary before the next poll lands: the percentages really ARE
	// from the expired window, so the leading "~" is correct, not a bug. It
	// self-heals within POLL_MS. Do not "fix" this into silence.
	const gCrossed = buildGroups({
		...snap,
		now: 700_000,
		quota: {
			kind: "ok",
			quota: {
				kind: "windows",
				windows: [{ remainingPct: 41.3, endMs: 600_000 }],
			},
		},
	});
	check(
		"a window past its reset marks the reading stale and clamps to 0m",
		plain(gCrossed.rightFull).startsWith("~") &&
			plain(gCrossed.rightFull).includes("0m"),
	);
}

// layout: colorless tokens + an identity painter so painted == plain; the theme
// is only available inside the harness, so layout takes the painter injected.
const L = [{ text: "BRANCH", color: null }];
const R = [{ text: "USAGE", color: null }];
const Lc = [{ text: "br", color: null }];
const Rc = [{ text: "us", color: null }];
const meas = (s) => s.length;
const trunc = (s, w) => s.slice(0, w);
const plainPaint = (_color, text) => text;
// Records the slots it was handed and wraps text in visible markers, so tests can
// assert both that layout routes through the painter and that per-token wrapping
// does not break joins across separators.
const markPaintCalls = [];
const markPaint = (color, text) => {
	markPaintCalls.push(color);
	return color === null ? text : `<${color}>${text}</${color}>`;
};

const full = layout(
	{ leftFull: L, leftCompact: Lc, rightFull: R, rightCompact: Rc },
	30,
	meas,
	trunc,
	plainPaint,
);
check(
	"layout full fits -> one line width 30",
	full.length === 1 && full[0].length === 30,
);
check(
	"layout full keeps full text",
	full[0].startsWith("BRANCH") && full[0].endsWith("USAGE"),
);

const comp = layout(
	{ leftFull: L, leftCompact: Lc, rightFull: R, rightCompact: Rc },
	8,
	meas,
	trunc,
	plainPaint,
);
check(
	"layout compact one line width 8",
	comp.length === 1 && comp[0].length === 8,
);
check(
	"layout compact left before right",
	comp[0].indexOf("br") < comp[0].indexOf("us"),
);

const wrap = layout(
	{ leftFull: L, leftCompact: Lc, rightFull: R, rightCompact: Rc },
	3,
	meas,
	trunc,
	plainPaint,
);
check(
	"layout wraps to two lines",
	wrap.length === 2 && wrap[0] === "br" && wrap[1] === "us",
);

const tr = layout(
	{
		leftFull: L,
		leftCompact: [{ text: "brnch", color: null }],
		rightFull: R,
		rightCompact: [{ text: "usg", color: null }],
	},
	3,
	meas,
	trunc,
	plainPaint,
);
check(
	"layout truncates group past terminal",
	tr.length === 2 && tr[0] === "brn" && tr[1] === "usg",
);

const empty = layout(
	{ leftFull: L, leftCompact: Lc, rightFull: [], rightCompact: [] },
	30,
	meas,
	trunc,
	plainPaint,
);
check(
	"layout empty right group: no trailing pad",
	empty.length === 1 && empty[0] === "BRANCH",
);

const gap1 = layout(
	{ leftFull: L, leftCompact: Lc, rightFull: R, rightCompact: Rc },
	12,
	meas,
	trunc,
	plainPaint,
);
check(
	"layout gap==1 boundary stays full one line",
	gap1.length === 1 && gap1[0] === "BRANCH USAGE",
);

// layout: an `unavailable` quota state's label goes through the actual full ->
// compact ladder, not just the raw rightFull/rightCompact token arrays — the
// design doc's testing list promises this explicitly.
const unavailLeft = [{ text: "left", color: null }];
const unavailFull = [{ text: "deepseek auth failed", color: null }];
const unavailCompact = [{ text: "deepseek auth", color: null }];
const unavailGroups = {
	leftFull: unavailLeft,
	leftCompact: unavailLeft,
	rightFull: unavailFull,
	rightCompact: unavailCompact,
};

const unavailWide = layout(unavailGroups, 26, meas, trunc, plainPaint);
check(
	"layout unavailable: full label rendered on a wide line",
	unavailWide.some((l) => l.includes("deepseek auth failed")),
);

const unavailNarrow = layout(unavailGroups, 15, meas, trunc, plainPaint);
check(
	"layout unavailable: compact label rendered on a narrow line",
	unavailNarrow.some((l) => l.includes("deepseek auth")) &&
		!unavailNarrow.some((l) => l.includes("deepseek auth failed")),
);

// sumTokenStats / buildStatsLine
const usages = [
	{ input: 100, output: 20, cacheRead: 300, cacheWrite: 50 },
	{ input: 200, output: 40, cacheRead: 600, cacheWrite: 0 },
];
const st = sumTokenStats(usages);
check(
	"stats sums fields",
	st.input === 300 &&
		st.output === 60 &&
		st.cacheRead === 900 &&
		st.cacheWrite === 50,
);
check("stats hitRate cumulative over all messages", st.hitRate === 72); // 900/(300+900+50)*100
check(
	"stats empty -> zero + null hit",
	(() => {
		const z = sumTokenStats([]);
		return z.input === 0 && z.hitRate === null;
	})(),
);
check(
	"stats zero prompt -> null hit",
	sumTokenStats([{ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }])
		.hitRate === null,
);
check(
	"stats trailing zero-prompt message does not null the session rate",
	sumTokenStats([
		{ input: 100, output: 0, cacheRead: 300, cacheWrite: 0 },
		{ input: 0, output: 5, cacheRead: 0, cacheWrite: 0 },
	]).hitRate === 75,
); // 300/(100+300)*100

check(
	"statsline full",
	buildStatsLine(st, null) === "↑300 ↓60 R900 W50 CH72.0%",
);
check(
	"statsline compact hitrate no decimal",
	buildStatsLine(st, null, true) === "↑300 ↓60 R900 W50 CH72%",
);
check(
	"statsline omits zero parts",
	buildStatsLine(
		{ input: 100, output: 0, cacheRead: 0, cacheWrite: 0, hitRate: null },
		null,
	) === "↑100",
);
check(
	"statsline suppresses CH when hitRate null despite cache",
	buildStatsLine(
		{ input: 100, output: 0, cacheRead: 50, cacheWrite: 0, hitRate: null },
		null,
	) === "↑100 R50",
);
check(
	"statsline compact scales tokens",
	buildStatsLine(
		{
			input: 48200,
			output: 6100,
			cacheRead: 112700,
			cacheWrite: 0,
			hitRate: 89,
		},
		null,
		true,
	) === "↑48k ↓6k R113k CH89%",
);

const turnSt = sumTokenStats([
	{ input: 100, output: 10, cacheRead: 900, cacheWrite: 0 },
]); // hitRate 90
check(
	"statsline full adds turn CH in parens",
	buildStatsLine(st, turnSt) === "↑300 ↓60 R900 W50 CH72.0% (turn 90.0%)",
);
check(
	"statsline compact adds terse turn CH",
	buildStatsLine(st, turnSt, true) === "↑300 ↓60 R900 W50 CH72% T90%",
);
check(
	"statsline turn with null hitRate adds no turn part",
	buildStatsLine(st, {
		input: 0,
		output: 5,
		cacheRead: 0,
		cacheWrite: 0,
		hitRate: null,
	}) === "↑300 ↓60 R900 W50 CH72.0%",
);
check(
	"statsline turn CH shows even when session CH is absent",
	buildStatsLine(
		{ input: 100, output: 0, cacheRead: 0, cacheWrite: 50, hitRate: null },
		turnSt,
	) === "↑100 W50 (turn 90.0%)",
);
// A provider that reports no cache fields at all (e.g. ollama-cloud) yields a
// 0.0 turn hitRate on real input — "no data", not "0% hit". The turn segment
// hides, mirroring the session CH gate on cache activity.
check(
	"statsline omits turn when turn has no cache data",
	buildStatsLine(st, {
		input: 500,
		output: 20,
		cacheRead: 0,
		cacheWrite: 0,
		hitRate: 0,
	}) === "↑300 ↓60 R900 W50 CH72.0%",
);
check(
	"statsline compact omits turn when turn has no cache data",
	buildStatsLine(
		st,
		{ input: 500, output: 20, cacheRead: 0, cacheWrite: 0, hitRate: 0 },
		true,
	) === "↑300 ↓60 R900 W50 CH72%",
);

// parseCodexUsage — codex reports percent CONSUMED (flip to remaining) and
// reset_at in epoch SECONDS (convert to ms). The Plus plan exposes a single
// weekly window: primary_window only, secondary_window null.
const codexFixtures = path.join(here, "fixtures/codex");
const codexMid = readFileSync(
	path.join(codexFixtures, "usage-plus-midwindow.json"),
	"utf8",
);
const codexFresh = readFileSync(
	path.join(codexFixtures, "usage-plus-fresh-window.json"),
	"utf8",
);

const c = parseCodexUsage(codexMid);
check(
	"codex real fixture parses to one window",
	c?.kind === "windows" && c.windows.length === 1,
);
check(
	"codex used 18 -> 82 remaining (consumed->remaining flip)",
	c && c.kind === "windows" && c.windows[0].remainingPct === 82,
);
check(
	"codex reset_at epoch seconds -> endMs milliseconds",
	c && c.kind === "windows" && c.windows[0].endMs === 1785832022000,
);

const cf = parseCodexUsage(codexFresh);
check(
	"codex fresh window parses",
	cf?.kind === "windows" && cf.windows.length === 1,
);
check(
	"codex fresh window: 0 used -> 100 remaining",
	cf && cf.kind === "windows" && cf.windows[0].remainingPct === 100,
);
check(
	"codex fresh window: missing reset_at -> endMs null",
	cf && cf.kind === "windows" && cf.windows[0].endMs === null,
);

const codexWith = (rate_limit) =>
	JSON.stringify({ plan_type: "plus", rate_limit });
check(
	"codex secondary window present -> two windows",
	(() => {
		const q = parseCodexUsage(
			codexWith({
				primary_window: { used_percent: 40, reset_at: 100 },
				secondary_window: { used_percent: 10, reset_at: 200 },
			}),
		);
		return (
			q &&
			q.kind === "windows" &&
			q.windows.length === 2 &&
			q.windows[0].remainingPct === 60 &&
			q.windows[0].endMs === 100_000 &&
			q.windows[1].remainingPct === 90 &&
			q.windows[1].endMs === 200_000
		);
	})(),
);
check(
	"codex malformed secondary dropped, primary kept",
	(() => {
		const q = parseCodexUsage(
			codexWith({
				primary_window: { used_percent: 40, reset_at: 100 },
				secondary_window: { reset_at: 200 },
			}),
		);
		return q && q.kind === "windows" && q.windows.length === 1;
	})(),
);
check(
	"codex missing used_percent -> null",
	parseCodexUsage(codexWith({ primary_window: { reset_at: 100 } })) === null,
);
check(
	"codex string used_percent -> null (no arithmetic on digit strings)",
	parseCodexUsage(
		codexWith({ primary_window: { used_percent: "18", reset_at: 100 } }),
	) === null,
);
check(
	"codex string reset_at -> endMs null, parse still ok",
	(() => {
		const q = parseCodexUsage(
			codexWith({ primary_window: { used_percent: 18, reset_at: "soon" } }),
		);
		return q && q.kind === "windows" && q.windows[0].endMs === null;
	})(),
);
check(
	"codex boundary 0 used -> 100 remaining, 100 used -> 0 remaining",
	(() => {
		const a = parseCodexUsage(
			codexWith({ primary_window: { used_percent: 0, reset_at: 1 } }),
		);
		const b = parseCodexUsage(
			codexWith({ primary_window: { used_percent: 100, reset_at: 1 } }),
		);
		return (
			a &&
			a.kind === "windows" &&
			a.windows[0].remainingPct === 100 &&
			b &&
			b.kind === "windows" &&
			b.windows[0].remainingPct === 0
		);
	})(),
);
check("codex malformed json -> null", parseCodexUsage("{not json") === null);
check(
	"codex missing rate_limit -> null",
	parseCodexUsage(JSON.stringify({ plan_type: "plus" })) === null,
);
check(
	"codex missing primary_window -> null",
	parseCodexUsage(
		JSON.stringify({ rate_limit: { secondary_window: { used_percent: 1 } } }),
	) === null,
);
check(
	"codex credits/spend_control absent entirely -> still parses",
	parseCodexUsage(
		codexWith({ primary_window: { used_percent: 5, reset_at: 9 } }),
	) !== null,
);

// readAuthKey — the one parameterized reader behind the per-provider wrappers.
const authJson = (obj) => () => JSON.stringify(obj);
check(
	"readAuthKey reads an arbitrary provider's key",
	readAuthKey(
		{ HOME: "/h" },
		authJson({ moonshot: { type: "api_key", key: "msk-1" } }),
		"moonshot",
	) === "msk-1",
);
check(
	"readAuthKey missing provider entry -> null",
	readAuthKey(
		{ HOME: "/h" },
		authJson({ deepseek: { key: "dk" } }),
		"moonshot",
	) === null,
);

// One parameterized sweep over the per-provider wrappers: each must target its
// own JSON key and share readAuthKey's fault behavior. The loop stays so a
// re-added provider is covered by construction.
for (const { label, read } of [
	{ label: "deepseek", read: readDeepseekKey },
	{ label: "ollama-cloud", read: readOllamaKey },
]) {
	const entry = (e) => () =>
		JSON.stringify({ [label]: e, other: { type: "api_key", key: "nope" } });
	check(
		`${label} key from HOME default path`,
		read({ HOME: "/h" }, entry({ type: "api_key", key: "k-abc" })) === "k-abc",
	);
	check(
		`${label} key reads auth.json under HOME/.pi/agent`,
		read({ HOME: "/h" }, (p) =>
			p === "/h/.pi/agent/auth.json" ? entry({ key: "k-abc" })() : throws(),
		) === "k-abc",
	);
	check(
		`${label} key honors PI_AUTH_DIR override`,
		read({ HOME: "/h", PI_AUTH_DIR: "/custom" }, (p) =>
			p === "/custom/auth.json" ? entry({ key: "k-abc" })() : throws(),
		) === "k-abc",
	);
	check(
		`${label} key unset HOME and no PI_AUTH_DIR -> null`,
		read({}, entry({ key: "k" })) === null,
	);
	check(
		`${label} key unreadable file -> null`,
		read({ HOME: "/h" }, throws) === null,
	);
	check(
		`${label} key bad json -> null`,
		read({ HOME: "/h" }, () => "{not json") === null,
	);
	check(
		`${label} key no ${label} entry -> null`,
		read({ HOME: "/h" }, () => JSON.stringify({ other: { key: "nope" } })) ===
			null,
	);
	check(
		`${label} key non-string -> null`,
		read({ HOME: "/h" }, entry({ key: 42 })) === null,
	);
	check(
		`${label} key empty string -> null`,
		read({ HOME: "/h" }, entry({ key: "" })) === null,
	);
}

// parseDeepseekBalance / readDeepseekFetch / readDeepseekKey — DeepSeek is
// credit-based: GET /user/balance returns one entry per currency, total as a
// STRING. Verified live 2026-08-04: {"is_available":true,"balance_infos":[
// {"currency":"USD","total_balance":"4.28",...}]}.
const DS_BALANCE = JSON.stringify({
	is_available: true,
	balance_infos: [
		{
			currency: "USD",
			total_balance: "4.28",
			granted_balance: "0.00",
			topped_up_balance: "4.28",
		},
	],
});

const ds = parseDeepseekBalance(DS_BALANCE);
check(
	"deepseek live-shaped payload parses",
	ds &&
		ds.kind === "credit" &&
		ds.balances.length === 1 &&
		ds.balances[0].currency === "USD" &&
		ds.balances[0].amount === 4.28,
);
check(
	"deepseek multi-currency keeps order",
	(() => {
		const q = parseDeepseekBalance(
			JSON.stringify({
				balance_infos: [
					{ currency: "USD", total_balance: "4.28" },
					{ currency: "CNY", total_balance: "30.00" },
				],
			}),
		);
		return (
			q &&
			q.kind === "credit" &&
			q.balances.length === 2 &&
			q.balances[0].amount === 4.28 &&
			q.balances[1].currency === "CNY"
		);
	})(),
);
check(
	"deepseek is_available false still parses (renders $0.00)",
	(() => {
		const q = parseDeepseekBalance(
			JSON.stringify({
				is_available: false,
				balance_infos: [{ currency: "USD", total_balance: "0.00" }],
			}),
		);
		return q !== null && q.kind === "credit" && q.balances[0].amount === 0;
	})(),
);
check(
	"deepseek NUMERIC total_balance parses (API drift guard)",
	(() => {
		const q = parseDeepseekBalance(
			JSON.stringify({
				balance_infos: [{ currency: "USD", total_balance: 4.28 }],
			}),
		);
		return q !== null && q.kind === "credit" && q.balances[0].amount === 4.28;
	})(),
);
check(
	"deepseek numeric zero balance parses",
	(() => {
		const q = parseDeepseekBalance(
			JSON.stringify({
				balance_infos: [{ currency: "USD", total_balance: 0 }],
			}),
		);
		return q !== null && q.kind === "credit" && q.balances[0].amount === 0;
	})(),
);
check(
	"deepseek boolean total_balance -> null",
	parseDeepseekBalance(
		JSON.stringify({
			balance_infos: [{ currency: "USD", total_balance: true }],
		}),
	) === null,
);
check(
	"deepseek non-numeric total_balance -> null",
	parseDeepseekBalance(
		JSON.stringify({
			balance_infos: [{ currency: "USD", total_balance: "abc" }],
		}),
	) === null,
);
check(
	"deepseek missing total_balance -> null",
	parseDeepseekBalance(
		JSON.stringify({
			balance_infos: [{ currency: "USD" }],
		}),
	) === null,
);
check(
	"deepseek non-string currency -> null",
	parseDeepseekBalance(
		JSON.stringify({
			balance_infos: [{ currency: 42, total_balance: "1" }],
		}),
	) === null,
);
check(
	"deepseek empty currency -> null",
	parseDeepseekBalance(
		JSON.stringify({
			balance_infos: [{ currency: "", total_balance: "1" }],
		}),
	) === null,
);
check(
	"deepseek empty balance_infos -> null",
	parseDeepseekBalance(
		JSON.stringify({
			is_available: true,
			balance_infos: [],
		}),
	) === null,
);
check(
	"deepseek missing balance_infos -> null",
	parseDeepseekBalance(JSON.stringify({ is_available: true })) === null,
);
check(
	"deepseek malformed json -> null",
	parseDeepseekBalance("{not json") === null,
);

// nextSessionResetMs / nextWeeklyResetMs — Ollama's quota windows are FIXED
// GLOBAL wall-clock boundaries, not rolling per-account windows, so the reset
// time is a pure function of `now` and nothing has to be persisted. Session is
// a 5h grid counted from the Unix epoch; weekly is anchored to Monday 00:00
// UTC. Confirmed live 2026-08-29 by sampling /api/usage across 09:00 UTC
// (session 0.587 -> 0); the sample is in the spec.
{
	const FROZEN = Date.parse("2026-08-29T08:48:54Z");
	check(
		"session reset from the probe moment is 09:00 UTC",
		nextSessionResetMs(FROZEN) === Date.parse("2026-08-29T09:00:00Z"),
	);
	check(
		"weekly reset from the probe moment is Monday 00:00 UTC",
		nextWeeklyResetMs(FROZEN) === Date.parse("2026-08-31T00:00:00Z"),
	);
	// Exactly on a boundary means the window JUST reset: a full window ahead,
	// never zero.
	check(
		"session on a boundary yields a full window ahead",
		nextSessionResetMs(Date.parse("2026-08-29T09:00:00Z")) ===
			Date.parse("2026-08-29T14:00:00Z"),
	);
	check(
		"weekly on a Monday boundary yields a full week ahead",
		nextWeeklyResetMs(Date.parse("2026-08-31T00:00:00Z")) ===
			Date.parse("2026-09-07T00:00:00Z"),
	);
	// REGRESSION GUARD against the misreading in the source note: the session
	// grid is NOT "00:00/05:00/10:00/15:00/20:00 UTC daily". 24h is not
	// divisible by 5h, so the grid drifts 4h per UTC day. Sunday reads 05:00
	// rather than 00:00 because midnight is itself a boundary (see the
	// on-boundary rule above) — correct, not an off-by-one.
	const DRIFT = [
		["2026-08-29", "2026-08-29T04:00:00Z"],
		["2026-08-30", "2026-08-30T05:00:00Z"],
		["2026-08-31", "2026-08-31T01:00:00Z"],
		["2026-09-01", "2026-09-01T02:00:00Z"],
		["2026-09-02", "2026-09-02T03:00:00Z"],
		["2026-09-03", "2026-09-03T04:00:00Z"],
		["2026-09-04", "2026-09-04T05:00:00Z"],
	];
	check(
		"session grid drifts 4h per UTC day, not fixed daily clock marks",
		DRIFT.every(
			([day, want]) =>
				nextSessionResetMs(Date.parse(`${day}T00:00:00Z`)) === Date.parse(want),
		),
	);
	check(
		"weekly always lands on a Monday at 00:00 UTC",
		[
			"2026-08-29T08:48:54Z",
			"2026-08-31T00:00:01Z",
			"2026-09-02T13:37:00Z",
			"2026-09-06T23:59:59Z",
		].every((probe) => {
			const r = new Date(nextWeeklyResetMs(Date.parse(probe)));
			return (
				r.getUTCDay() === 1 &&
				r.getUTCHours() === 0 &&
				r.getUTCMinutes() === 0 &&
				r.getUTCSeconds() === 0
			);
		}),
	);
	// A gap always sits inside its own window length. Weekly is probed only
	// with real timestamps: before the 1970-01-05 anchor the modulo goes
	// negative, which no real clock reaches (documented in the spec).
	check(
		"reset gaps stay within (0, window]",
		[0, 1, 12_345_678, FROZEN].every((n) => {
			const gap = nextSessionResetMs(n) - n;
			return gap > 0 && gap <= 18_000_000;
		}) &&
			[FROZEN, FROZEN + 1, Date.parse("2026-09-06T23:59:59Z")].every((n) => {
				const gap = nextWeeklyResetMs(n) - n;
				return gap > 0 && gap <= 604_800_000;
			}),
	);
}

// parseOllamaUsage — GET ollama.com/api/usage returns two windows as 0–1
// fractions CONSUMED. The endpoint ships NO reset stamps (feature request
// ollama/ollama#15132), so `endMs` is COMPUTED from the fixed global
// boundaries; see nextSessionResetMs. The payload below is the live
// 2026-08-29 response.
const OLLAMA_NOW = Date.parse("2026-08-29T08:48:54Z");
const OLLAMA_SESSION_RESET = Date.parse("2026-08-29T09:00:00Z");
const OLLAMA_WEEKLY_RESET = Date.parse("2026-08-31T00:00:00Z");
// Percent-remaining is a float: 100 - 0.587 * 100 is 41.300000000000004, so
// exact equality would fail. formatUsage does the rounding for display.
const near = (a, b) => Math.abs(a - b) < 1e-9;
const OLLAMA_USAGE = JSON.stringify({
	activity: {
		cost: "0.00000",
		period: {
			type: "last_4_weeks",
			starting_at: "2026-08-03T00:00:00Z",
			ending_at: "2026-08-29T08:48:50.278665Z",
		},
	},
	limits: {
		session: {
			usage: 0.587,
			models: [{ name: "glm-5.3-flash", request_count: 120 }],
		},
		weekly: { usage: 0.362, models: [{ name: "glm-5.2", request_count: 82 }] },
	},
});
{
	const q = parseOllamaUsage(OLLAMA_USAGE, OLLAMA_NOW);
	check(
		"ollama live payload -> two windows with computed resets",
		q != null &&
			q.kind === "windows" &&
			q.windows.length === 2 &&
			near(q.windows[0].remainingPct, 41.3) &&
			q.windows[0].endMs === OLLAMA_SESSION_RESET &&
			near(q.windows[1].remainingPct, 63.8) &&
			q.windows[1].endMs === OLLAMA_WEEKLY_RESET,
	);
	// Precision regression guard: the API sends 3-decimal floats and the parser
	// used to Math.round them away, so every full-mode reading ended in ".0".
	// 41.3 must NOT collapse to 41.
	check(
		"ollama keeps the API's 0.1% resolution",
		Math.round(q.windows[0].remainingPct) !== q.windows[0].remainingPct &&
			formatUsage(q.windows[0].remainingPct) === "41.3%" &&
			formatUsage(q.windows[1].remainingPct) === "63.8%",
	);
	check(
		"ollama usage 0 -> 100 remaining",
		parseOllamaUsage(
			JSON.stringify({
				limits: { session: { usage: 0 }, weekly: { usage: 0 } },
			}),
			OLLAMA_NOW,
		).windows[0].remainingPct === 100,
	);
	check(
		"ollama usage 1 -> 0 remaining",
		parseOllamaUsage(
			JSON.stringify({
				limits: { session: { usage: 1 }, weekly: { usage: 1 } },
			}),
			OLLAMA_NOW,
		).windows[1].remainingPct === 0,
	);
	check(
		"ollama usage past 1 clamps to 0 remaining",
		parseOllamaUsage(
			JSON.stringify({
				limits: { session: { usage: 1.5 }, weekly: { usage: 0.2 } },
			}),
			OLLAMA_NOW,
		).windows[0].remainingPct === 0,
	);
	check(
		"ollama missing session window -> null",
		parseOllamaUsage(
			JSON.stringify({ limits: { weekly: { usage: 0.2 } } }),
			OLLAMA_NOW,
		) === null,
	);
	check(
		"ollama missing weekly window -> null",
		parseOllamaUsage(
			JSON.stringify({ limits: { session: { usage: 0.2 } } }),
			OLLAMA_NOW,
		) === null,
	);
	check(
		"ollama missing limits -> null",
		parseOllamaUsage(JSON.stringify({ activity: {} }), OLLAMA_NOW) === null,
	);
	check(
		"ollama string fraction -> null",
		parseOllamaUsage(
			JSON.stringify({
				limits: { session: { usage: "0.1" }, weekly: { usage: 0.2 } },
			}),
			OLLAMA_NOW,
		) === null,
	);
	check(
		"ollama malformed json -> null",
		parseOllamaUsage("{not json", OLLAMA_NOW) === null,
	);
	check(
		"ollama tolerates absent models/activity",
		near(
			parseOllamaUsage(
				JSON.stringify({
					limits: { session: { usage: 0.587 }, weekly: { usage: 0.362 } },
				}),
				OLLAMA_NOW,
			)?.windows[0].remainingPct,
			41.3,
		),
	);
}

// classifyProviderFetch — the shared status ladder behind the per-provider
// classifiers. Labels and parser are injected, so this asserts the ladder
// itself, not any one provider's wrapper. Sequenced after DS_BALANCE because
// it feeds that payload to the injected parser.
check(
	"classifyProviderFetch 401 -> fatal with the injected labels",
	(() => {
		const f = classifyProviderFetch(401, "", parseDeepseekBalance, {
			full: "x auth failed",
			compact: "x auth",
		});
		return (
			f.kind === "fatal" && f.full === "x auth failed" && f.compact === "x auth"
		);
	})(),
);
check(
	"classifyProviderFetch 200 runs the injected parser",
	(() => {
		const f = classifyProviderFetch(200, DS_BALANCE, parseDeepseekBalance, {
			full: "x",
			compact: "x",
		});
		return (
			f.kind === "ok" &&
			f.quota.kind === "credit" &&
			f.quota.balances[0].amount === 4.28
		);
	})(),
);

// One parameterized sweep over the per-provider classifier wrappers: labels and
// parser are per-provider, the status ladder is shared. The loop stays so a
// re-added provider is covered by construction.
for (const { label, read, valid, okCheck } of [
	{
		label: "deepseek",
		read: readDeepseekFetch,
		valid: DS_BALANCE,
		okCheck: (q) => q.kind === "credit" && q.balances[0].amount === 4.28,
	},
	// Display labels drop "-cloud": the bar renders "ollama auth failed".
	// The clock is frozen here so the sweep stays deterministic.
	{
		label: "ollama",
		read: (status, body) => readOllamaFetch(status, body, OLLAMA_NOW),
		valid: OLLAMA_USAGE,
		okCheck: (q) =>
			q.kind === "windows" && near(q.windows[0].remainingPct, 41.3),
	},
]) {
	check(
		`${label} HTTP 200 + captured payload -> ok`,
		(() => {
			const f = read(200, valid);
			return f.kind === "ok" && okCheck(f.quota);
		})(),
	);
	check(
		`${label} HTTP 401 -> fatal auth failed`,
		(() => {
			const f = read(401, "");
			return (
				f.kind === "fatal" &&
				f.full === `${label} auth failed` &&
				f.compact === `${label} auth`
			);
		})(),
	);
	check(
		`${label} HTTP 403 -> fatal auth failed`,
		read(403, "").kind === "fatal",
	);
	// Named one-by-one rather than bundled through .every(): bundling would
	// surface a regression on any single status as one generic FAIL that does
	// not say WHICH status broke, and each of these is a distinct real failure
	// mode (bad payload, billing, rate limit, outage, timeout).
	for (const [what, fetched] of [
		["malformed 200", read(200, "{not json")],
		["402", read(402, "")],
		["429", read(429, "")],
		["500", read(500, "")],
		["null status (threw or timed out)", read(null, "")],
	])
		check(`${label} HTTP ${what} -> transient`, fetched.kind === "transient");
}

// QUOTA_HTTP — the pure URL+headers table the default export's shared quota
// fetcher consumes. GET requests carry no body, so no Content-Type.
check(
	"QUOTA_HTTP deepseek: Bearer auth, no Content-Type",
	(() => {
		const h = QUOTA_HTTP.deepseek.buildHeaders("dk");
		return (
			QUOTA_HTTP.deepseek.url === "https://api.deepseek.com/user/balance" &&
			h.Authorization === "Bearer dk" &&
			!("Content-Type" in h)
		);
	})(),
);

check(
	"QUOTA_HTTP ollama-cloud: Bearer auth, no Content-Type",
	(() => {
		const h = QUOTA_HTTP["ollama-cloud"].buildHeaders("ok");
		return (
			QUOTA_HTTP["ollama-cloud"].url === "https://ollama.com/api/usage" &&
			h.Authorization === "Bearer ok" &&
			!("Content-Type" in h)
		);
	})(),
);

// One poll loop drives every quota source at 120s — a user decision pinned
// here so a sweep cannot quietly revert the cadence. TICK_MS (re-render
// liveness) is a separate knob and stays 30s.
check("quota poll cadence is 120s", POLL_MS === 120_000);

check(
	"DEEPSEEK_NO_KEY marker shape",
	DEEPSEEK_NO_KEY.kind === "fatal" &&
		DEEPSEEK_NO_KEY.full === "deepseek key missing" &&
		DEEPSEEK_NO_KEY.compact === "no key",
);
check(
	"OLLAMA_NO_KEY marker shape",
	OLLAMA_NO_KEY.kind === "fatal" &&
		OLLAMA_NO_KEY.full === "ollama key missing" &&
		OLLAMA_NO_KEY.compact === "no key",
);

// applyFetch
const Q1 = {
	kind: "windows",
	windows: [
		{ remainingPct: 66, endMs: 1_000_000 },
		{ remainingPct: 23, endMs: 100_000_000 },
	],
};
const Q2 = {
	kind: "windows",
	windows: [
		{ remainingPct: 10, endMs: 2_000_000 },
		{ remainingPct: 5, endMs: 200_000_000 },
	],
};
const OK1 = { kind: "ok", quota: Q1 };
const TRANSIENT = { kind: "transient" };
const FATAL = {
	kind: "fatal",
	full: "deepseek auth failed",
	compact: "deepseek auth",
};

check(
	"applyFetch ok replaces none",
	(() => {
		const s = applyFetch({ kind: "none" }, OK1);
		return s.kind === "ok" && s.quota === Q1;
	})(),
);
check(
	"applyFetch ok replaces stale",
	(() => {
		const s = applyFetch(
			{ kind: "stale", quota: Q1 },
			{ kind: "ok", quota: Q2 },
		);
		return s.kind === "ok" && s.quota === Q2;
	})(),
);
check(
	"applyFetch fatal DISCARDS cached quota",
	(() => {
		const s = applyFetch({ kind: "ok", quota: Q1 }, FATAL);
		return (
			s.kind === "unavailable" &&
			s.full === "deepseek auth failed" &&
			!("quota" in s)
		);
	})(),
);
check(
	"applyFetch transient over ok -> stale keeps quota",
	(() => {
		const s = applyFetch({ kind: "ok", quota: Q1 }, TRANSIENT);
		return s.kind === "stale" && s.quota === Q1;
	})(),
);
check(
	"applyFetch transient over stale -> stays stale",
	(() => {
		const s = applyFetch({ kind: "stale", quota: Q1 }, TRANSIENT);
		return s.kind === "stale" && s.quota === Q1;
	})(),
);
check(
	"applyFetch transient over none -> unavailable",
	(() => {
		const s = applyFetch({ kind: "none" }, TRANSIENT);
		return (
			s.kind === "unavailable" &&
			s.full === "quota unavailable" &&
			s.compact === "quota ?"
		);
	})(),
);
check(
	"applyFetch transient over unavailable -> unavailable",
	applyFetch({ kind: "unavailable", full: "x", compact: "y" }, TRANSIENT)
		.full === "quota unavailable",
);

// right group renders QuotaState
const withQuota = (state, now = 0) =>
	plain(buildGroups({ ...snap, quota: state, now }).rightFull);
const withQuotaCompact = (state, now = 0) =>
	plain(buildGroups({ ...snap, quota: state, now }).rightCompact);
const OKQ = { kind: "ok", quota: Q1 };

check(
	"ok renders gauges unprefixed",
	withQuota(OKQ) === "66.0% 16m | 23.0% 1d3h46m",
);
check(
	"stale prefixes a tilde",
	withQuota({ kind: "stale", quota: Q1 }).startsWith("~66.0%"),
);
check(
	"stale compact also prefixed",
	withQuotaCompact({ kind: "stale", quota: Q1 }).startsWith("~66%"),
);
check(
	"unavailable renders full label",
	withQuota({
		kind: "unavailable",
		full: "deepseek auth failed",
		compact: "deepseek auth",
	}) === "deepseek auth failed",
);
check(
	"unavailable renders compact label",
	withQuotaCompact({
		kind: "unavailable",
		full: "deepseek auth failed",
		compact: "deepseek auth",
	}) === "deepseek auth",
);
check(
	"none renders empty right group",
	buildGroups({ ...snap, quota: { kind: "none" } }).rightFull.length === 0,
);
check(
	"ok past first-window reset downgrades to stale",
	withQuota(OKQ, Q1.windows[0].endMs + 1).startsWith("~"),
);
check(
	"ok exactly at first-window reset is not yet stale",
	withQuota(OKQ, Q1.windows[0].endMs).startsWith("66.0%"),
);
check(
	"ok past SECOND window reset also downgrades (any window)",
	withQuota(OKQ, Q1.windows[1].endMs + 1).startsWith("~"),
);

// A one-window quota (codex Plus shape) renders a single gauge, no separator.
const ONE_WINDOW = {
	kind: "ok",
	quota: { kind: "windows", windows: [{ remainingPct: 82, endMs: 1_000_000 }] },
};
check(
	"single-window quota renders one gauge, no separator",
	withQuota(ONE_WINDOW) === "82.0% 16m",
);
check("single-window compact", withQuotaCompact(ONE_WINDOW) === "82% 16m");
check(
	"single-window stale prefixes tilde",
	withQuota({ kind: "stale", quota: ONE_WINDOW.quota }).startsWith("~82.0%"),
);
check(
	"single-window with null reset renders bare percentage",
	withQuota({
		kind: "ok",
		quota: { kind: "windows", windows: [{ remainingPct: 82, endMs: null }] },
	}) === "82.0%",
);

// DeepSeek credit: a dollar balance, no reset time.
const CREDIT = {
	kind: "credit",
	balances: [{ currency: "USD", amount: 4.28 }],
};
check(
	"credit renders dollar amount",
	withQuota({ kind: "ok", quota: CREDIT }) === "$4.28",
);
check(
	"credit compact keeps the amount",
	withQuotaCompact({ kind: "ok", quota: CREDIT }) === "$4.28",
);
check(
	"credit stale prefixes tilde",
	withQuota({ kind: "stale", quota: CREDIT }).startsWith("~$4.28"),
);
check(
	"credit multi-balance joins with the window separator",
	withQuota({
		kind: "ok",
		quota: {
			kind: "credit",
			balances: [
				{ currency: "USD", amount: 4.28 },
				{ currency: "CNY", amount: 30 },
			],
		},
	}) === "$4.28 | ¥30.00",
);
check(
	"credit has no reset: never expires regardless of now",
	withQuota({ kind: "ok", quota: CREDIT }, 9_999_999_999) === "$4.28",
);

// makeGenerationGuard
check(
	"guard: a single generation is current immediately after begin()",
	(() => {
		const g = makeGenerationGuard();
		const t = g.begin();
		return g.isCurrent(t);
	})(),
);

check(
	"guard: an older token is not current after a newer begin() (basic supersede)",
	(() => {
		const g = makeGenerationGuard();
		const t1 = g.begin();
		const t2 = g.begin();
		return !g.isCurrent(t1) && g.isCurrent(t2);
	})(),
);

check(
	"guard: A->B->A — only the latest of three successive begin() calls is current",
	(() => {
		const g = makeGenerationGuard();
		const t1 = g.begin();
		const t2 = g.begin();
		const t3 = g.begin();
		return !g.isCurrent(t1) && !g.isCurrent(t2) && g.isCurrent(t3);
	})(),
);

check(
	"guard: tokens are distinct across calls",
	(() => {
		const g = makeGenerationGuard();
		const t1 = g.begin();
		const t2 = g.begin();
		const t3 = g.begin();
		return t1 !== t2 && t2 !== t3 && t1 !== t3;
	})(),
);

check(
	"guard: interleaved async — only the later-started operation's token is current when it lands",
	await (async () => {
		const g = makeGenerationGuard();
		// Hand-controlled deferreds: no timers, no sleeping. Op A starts first but
		// resolves second; op B starts second but resolves first — the classic
		// "slow old request lands after a newer one" shape this guard exists for.
		let resolveA, resolveB;
		const pendingA = new Promise((res) => {
			resolveA = res;
		});
		const pendingB = new Promise((res) => {
			resolveB = res;
		});

		const results = [];
		const opA = (async () => {
			const token = g.begin();
			await pendingA;
			results.push({ name: "A", current: g.isCurrent(token) });
		})();
		const opB = (async () => {
			const token = g.begin();
			await pendingB;
			results.push({ name: "B", current: g.isCurrent(token) });
		})();

		resolveB(); // B (started second) resolves first
		await opB;
		resolveA(); // A (started first) resolves last, after being superseded
		await opA;

		const a = results.find((r) => r.name === "A");
		const b = results.find((r) => r.name === "B");
		return a.current === false && b.current === true;
	})(),
);

// rendering with an unknown reset: percentage stays, the countdown drops out
const unknownReset = {
	kind: "windows",
	windows: [
		{ remainingPct: 100, endMs: null },
		{ remainingPct: 51, endMs: 200_000_000 },
	],
};
const rNull = plain(
	buildGroups({ ...snap, quota: { kind: "ok", quota: unknownReset }, now: 0 })
		.rightFull,
);
check(
	"unknown interval reset still renders the percentage",
	rNull.includes("100.0%"),
);
check(
	"unknown interval reset renders no interval timer",
	rNull === "100.0% | 51.0% 2d7h33m",
);
check("unknown interval reset does NOT force stale", !rNull.startsWith("~"));
check(
	"unknown weekly reset drops only the weekly timer",
	plain(
		buildGroups({
			...snap,
			quota: {
				kind: "ok",
				quota: {
					kind: "windows",
					windows: [
						{ remainingPct: 100, endMs: 1_000_000 },
						{ remainingPct: 51, endMs: null },
					],
				},
			},
			now: 0,
		}).rightFull,
	) === "100.0% 16m | 51.0%",
);
check(
	"both resets unknown renders percentages only",
	plain(
		buildGroups({
			...snap,
			quota: {
				kind: "ok",
				quota: {
					kind: "windows",
					windows: [
						{ remainingPct: 100, endMs: null },
						{ remainingPct: 51, endMs: null },
					],
				},
			},
			now: 0,
		}).rightFull,
	) === "100.0% | 51.0%",
);
check(
	"a null reset never triggers the expiry downgrade",
	!plain(
		buildGroups({
			...snap,
			quota: {
				kind: "ok",
				quota: {
					kind: "windows",
					windows: [
						{ remainingPct: 100, endMs: null },
						{ remainingPct: 51, endMs: null },
					],
				},
			},
			now: 9_999_999_999,
		}).rightFull,
	).startsWith("~"),
);
check(
	"stale still marks a null-reset quota when the fetch actually failed",
	plain(
		buildGroups({
			...snap,
			quota: { kind: "stale", quota: unknownReset },
			now: 0,
		}).rightFull,
	).startsWith("~"),
);

// readCodexToken — pi's own openai-codex oauth entry, expiry-aware. "expired"
// and "missing" are distinct fatals because the fixes differ: expired
// self-heals on the next codex turn (pi refreshes the store); missing needs
// pi /login.
const codexAuth = (entry) => () =>
	JSON.stringify({
		"openai-codex": entry,
		deepseek: { type: "api_key", key: "dk" },
	});
const T_NOW = 1_000_000;

check(
	"codex token ok",
	(() => {
		const c = readCodexToken(
			{ HOME: "/h" },
			codexAuth({
				type: "oauth",
				access: "tok-a",
				refresh: "r",
				expires: T_NOW + 1,
				accountId: "acc-1",
			}),
			T_NOW,
		);
		return c.kind === "ok" && c.access === "tok-a" && c.accountId === "acc-1";
	})(),
);
check(
	"codex token reads auth.json under HOME/.pi/agent",
	readCodexToken(
		{ HOME: "/h" },
		(p) =>
			p === "/h/.pi/agent/auth.json"
				? codexAuth({ access: "tok-a" })()
				: throws(),
		T_NOW,
	).kind === "ok",
);
check(
	"codex token honors PI_AUTH_DIR override",
	readCodexToken(
		{ HOME: "/h", PI_AUTH_DIR: "/custom" },
		(p) =>
			p === "/custom/auth.json" ? codexAuth({ access: "tok-a" })() : throws(),
		T_NOW,
	).kind === "ok",
);
check(
	"codex expires in the past -> token expired fatal",
	(() => {
		const c = readCodexToken(
			{ HOME: "/h" },
			codexAuth({ access: "tok-a", expires: T_NOW }),
			T_NOW,
		);
		return (
			c.kind === "fatal" &&
			c.full === "codex token expired" &&
			c.compact === "codex auth"
		);
	})(),
);
check(
	"codex expires absent -> treated as valid",
	readCodexToken({ HOME: "/h" }, codexAuth({ access: "tok-a" }), T_NOW).kind ===
		"ok",
);
check(
	"codex accountId absent -> tolerated as null",
	(() => {
		const c = readCodexToken(
			{ HOME: "/h" },
			codexAuth({ access: "tok-a" }),
			T_NOW,
		);
		return c.kind === "ok" && c.accountId === null;
	})(),
);
check(
	"codex no openai-codex entry -> login missing",
	(() => {
		const c = readCodexToken(
			{ HOME: "/h" },
			authJson({ deepseek: { key: "dk" } }),
			T_NOW,
		);
		return (
			c.kind === "fatal" &&
			c.full === "codex login missing" &&
			c.compact === "no login"
		);
	})(),
);
check(
	"codex non-string access -> login missing",
	readCodexToken({ HOME: "/h" }, codexAuth({ access: 42 }), T_NOW).kind ===
		"fatal",
);
check(
	"codex empty access -> login missing",
	readCodexToken({ HOME: "/h" }, codexAuth({ access: "" }), T_NOW).kind ===
		"fatal",
);
check(
	"codex unreadable file -> login missing",
	readCodexToken({ HOME: "/h" }, throws, T_NOW).kind === "fatal",
);
check(
	"codex bad json -> login missing",
	readCodexToken({ HOME: "/h" }, () => "{not json", T_NOW).kind === "fatal",
);
check(
	"codex unset HOME and no PI_AUTH_DIR -> login missing",
	readCodexToken({}, codexAuth({ access: "tok-a" }), T_NOW).kind === "fatal",
);
check(
	"CODEX_NO_LOGIN marker shape",
	CODEX_NO_LOGIN.kind === "fatal" &&
		CODEX_NO_LOGIN.full === "codex login missing" &&
		CODEX_NO_LOGIN.compact === "no login",
);
check(
	"CODEX_TOKEN_EXPIRED marker shape",
	CODEX_TOKEN_EXPIRED.kind === "fatal" &&
		CODEX_TOKEN_EXPIRED.full === "codex token expired" &&
		CODEX_TOKEN_EXPIRED.compact === "codex auth",
);

// curlConfig — the auth headers as a curl config document, fed via `-K -` on
// stdin so the credential never appears in argv, env, or a file. Values that
// could break out of curl's quoting are rejected: real JWTs/UUIDs are
// base64url/hex and never contain them, so that's a malformed credential.
check(
	"curlConfig emits all four header lines",
	(() => {
		const cfg = curlConfig("tok123", "acc-9");
		return (
			cfg !== null &&
			cfg.includes('header = "Authorization: Bearer tok123"') &&
			cfg.includes('header = "chatgpt-account-id: acc-9"') &&
			cfg.includes(`header = "User-Agent: ${CODEX_UA}"`) &&
			cfg.includes('header = "Accept: application/json"') &&
			cfg.endsWith("\n")
		);
	})(),
);
check(
	"curlConfig omits the account header when accountId null",
	(() => {
		const cfg = curlConfig("tok123", null);
		return cfg !== null && !cfg.includes("chatgpt-account-id");
	})(),
);
check(
	"curlConfig rejects a double quote in the token",
	curlConfig('to"k', null) === null,
);
check(
	"curlConfig rejects a backslash in the token",
	curlConfig("to\\k", null) === null,
);
check(
	"curlConfig rejects a newline in the token",
	curlConfig("to\nk", null) === null,
);
check("curlConfig rejects a bad accountId", curlConfig("tok", 'a"b') === null);

// splitCurlOutput — the `-w` status trailer on the last line of stdout.
check(
	"splitCurlOutput splits body and status",
	(() => {
		const r = splitCurlOutput('{"a":1}\n__CODEX_STATUS__:200');
		return r.status === 200 && r.body === '{"a":1}';
	})(),
);
check(
	"splitCurlOutput missing trailer -> null status (curl died mid-transfer)",
	splitCurlOutput('{"a":1}').status === null,
);
check(
	"splitCurlOutput garbage status -> null",
	splitCurlOutput("body\n__CODEX_STATUS__:xx").status === null,
);
check(
	"splitCurlOutput uses the LAST trailer when the body embeds one",
	(() => {
		const r = splitCurlOutput("x\n__CODEX_STATUS__:999\n__CODEX_STATUS__:200");
		return r.status === 200 && r.body === "x\n__CODEX_STATUS__:999";
	})(),
);
check(
	"splitCurlOutput empty stdout -> null status, empty body",
	(() => {
		const r = splitCurlOutput("");
		return r.status === null && r.body === "";
	})(),
);

// readCodexFetch — classification. The 403 split is deliberate: a real API
// 403 is JSON ("auth failed" names the fix); Cloudflare's challenge page is
// HTML and NOT user-actionable, so it degrades to transient (~-stale gauge)
// instead of sending the user to pi /login for nothing.
const cfChallenge = readFileSync(
	path.join(codexFixtures, "cf-challenge.html"),
	"utf8",
);
check(
	"codex 200 + real fixture -> ok",
	(() => {
		const f = readCodexFetch(200, codexMid);
		return (
			f.kind === "ok" &&
			f.quota.kind === "windows" &&
			f.quota.windows[0].remainingPct === 82
		);
	})(),
);
check(
	"codex 200 unparseable -> transient",
	readCodexFetch(200, "{not json").kind === "transient",
);
check(
	"codex 401 -> fatal auth failed",
	(() => {
		const f = readCodexFetch(401, "");
		return (
			f.kind === "fatal" &&
			f.full === "codex auth failed" &&
			f.compact === "codex auth"
		);
	})(),
);
check(
	"codex 403 with JSON body -> fatal auth failed",
	readCodexFetch(403, '{"detail":"unauthorized"}').kind === "fatal",
);
check(
	"codex 403 with the real challenge page -> transient",
	readCodexFetch(403, cfChallenge).kind === "transient",
);
check("codex 404 -> transient", readCodexFetch(404, "").kind === "transient");
check("codex 429 -> transient", readCodexFetch(429, "").kind === "transient");
check("codex 500 -> transient", readCodexFetch(500, "").kind === "transient");
check(
	"codex null status (curl-level fault) -> transient",
	readCodexFetch(null, "").kind === "transient",
);
check(
	"CURL_MISSING marker shape",
	CURL_MISSING.kind === "fatal" &&
		CURL_MISSING.full === "curl missing" &&
		CURL_MISSING.compact === "no curl",
);

// Composed path: real fixture -> readCodexFetch -> applyFetch -> buildGroups
// -> layout. now is set 1,000,000 ms before the fixture's reset epoch so the
// countdown is a stable "16m".
const composedState = applyFetch(
	{ kind: "none" },
	readCodexFetch(200, codexMid),
);
check("composed: fetch+reduce yields ok", composedState.kind === "ok");
const composedGroups = buildGroups({
	...snap,
	quota: composedState,
	now: 1785832022000 - 1_000_000,
});
check(
	"composed: right group renders 82.0% + countdown, single gauge",
	plain(composedGroups.rightFull) === "82.0% 16m",
);
check(
	"composed: compact form",
	plain(composedGroups.rightCompact) === "82% 16m",
);
const composedLines = layout(
	composedGroups,
	200,
	(s) => s.length,
	(s) => s,
	markPaint,
);
// Each token is painted individually, so "82.0%" and "16m" are joined by a
// separately-painted separator token — strip the per-token wrappers before
// substring matching, or the markup between tokens breaks a literal .includes.
const stripMarks = (s) =>
	s.replace(/\x1b\[[0-9;]*m/g, "").replace(/<\/?[a-zA-Z]+>/g, "");
check(
	"composed: layout emits one line containing the gauge",
	composedLines.length === 1 &&
		stripMarks(composedLines[0]).includes("82.0% 16m"),
);

// buildGroups emits theme slot NAMES on its tokens, never hex — the painter
// resolves them against the live theme at render.
const colorsOf = (toks) => toks.map((t) => t.color).filter((c) => c !== null);
const gTheme = buildGroups(snap);
check(
	"tokens carry theme slot names, not hex",
	[...colorsOf(gTheme.leftFull), ...colorsOf(gTheme.rightFull)].every((c) =>
		THEME_SLOTS.has(c),
	),
);
check(
	"branch token uses the branch slot",
	gTheme.leftFull[0].color === COLORS.branch,
);
check(
	"context token uses the context slot",
	gTheme.leftFull.some(
		(t) => t.text.includes("241.4k") && t.color === COLORS.context,
	),
);
check(
	"gauge token uses the usage slot",
	gTheme.rightFull.some((t) => t.text === "66.0%" && t.color === COLORS.usage),
);
check(
	"reset countdown is quieter than the gauge it follows",
	gTheme.rightFull.some(
		(t) => t.text === "16m" && t.color === COLORS.resetTimer,
	),
);
const gCredit = buildGroups({ ...snap, quota: { kind: "ok", quota: CREDIT } });
check(
	"credit token uses the usage slot",
	gCredit.rightFull.some((t) => t.text === "$4.28" && t.color === COLORS.usage),
);
const gUnavail = buildGroups({
	...snap,
	quota: {
		kind: "unavailable",
		full: "deepseek auth failed",
		compact: "deepseek auth",
	},
});
check(
	"unavailable label uses the unavailable slot",
	gUnavail.rightFull[0].color === COLORS.unavailable,
);
const gStale = buildGroups({
	...snap,
	quota: { kind: "stale", quota: snap.quota.quota },
});
check(
	"stale marker uses the stale slot",
	gStale.rightFull[0].text === "~" &&
		gStale.rightFull[0].color === COLORS.stale,
);

// layout routes every token through the injected painter
const painted = layout(
	{
		leftFull: [{ text: "M", color: "text" }],
		leftCompact: [],
		rightFull: [],
		rightCompact: [],
	},
	10,
	meas,
	trunc,
	markPaint,
);
check(
	"layout paints via the injected painter",
	painted[0] === "<text>M</text>",
);
check(
	"layout passes the token's slot to the painter",
	markPaintCalls.includes("text"),
);

// ---- hasWidgetAbove: is a belowEditor widget mounted directly above us? ----
// Models pi's dock as the footer sees it through `tui.children`: a flat list
// ending in [..., widgetContainerBelow, footerContainer], where the footer
// component itself lives INSIDE footerContainer. pi leaves
// widgetContainerBelow childless when no belowEditor widget is registered,
// which is exactly the signal read here.
const footerSelf = { render: () => [] };
const container = (...kids) => ({ children: kids });
const dock = (...nodes) => nodes;

check(
	"a childless container above the footer means no widget",
	hasWidgetAbove(dock(container(), container(footerSelf)), footerSelf) ===
		false,
);
check(
	"a container holding a widget above the footer means a widget",
	hasWidgetAbove(
		dock(container({ render: () => ["fleet"] }), container(footerSelf)),
		footerSelf,
	) === true,
);
// Every fallback below must read as "no widget", i.e. leave the bar exactly
// as it renders today — an unrecognised dock must never invent a blank line.
check(
	"no dock at all (tui without a children list) means no widget",
	hasWidgetAbove(undefined, footerSelf) === false,
);
check(
	"a footer that is not mounted in the dock means no widget",
	hasWidgetAbove(
		dock(container(), container({ render: () => [] })),
		footerSelf,
	) === false,
);
check(
	"a footer with nothing above it means no widget",
	hasWidgetAbove(dock(container(footerSelf)), footerSelf) === false,
);
check(
	"a footer mounted directly on the dock is found too",
	hasWidgetAbove(
		dock(container({ render: () => ["fleet"] }), footerSelf),
		footerSelf,
	) === true,
);
// A previous sibling that is a leaf component, not a container, says nothing
// about widgets — pi's editor/status rows would otherwise read as "always a
// widget" if the dock were ever restructured.
check(
	"a non-container above the footer means no widget",
	hasWidgetAbove(
		dock({ render: () => ["editor"] }, container(footerSelf)),
		footerSelf,
	) === false,
);
check(
	"a null entry in the dock is skipped, not thrown on",
	hasWidgetAbove(dock(null, container(footerSelf)), footerSelf) === false,
);

console.log(`\n${n - fails}/${n} passed`);
if (fails > 0) process.exit(1);
