// Tests for pi/extensions/statusline.ts pure logic. Dependency-free: Node's
// native TS type-stripping loads the .ts directly (only import type is erased).
// Run: node tests/statusline.test.mjs
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	paint,
	COLORS,
	compactDuration,
	formatTokens,
	formatUsage,
	prettyModel,
	parseNumstat,
	parseMinimaxQuota,
	readMinimaxFetch,
	parseZaiQuota,
	parseCodexUsage,
	readZaiKey,
	readCodexToken,
	readZaiFetch,
	ZAI_NO_KEY,
	CODEX_NO_LOGIN,
	CODEX_TOKEN_EXPIRED,
	curlConfig,
	splitCurlOutput,
	readCodexFetch,
	CODEX_AUTH_FAILED,
	CURL_MISSING,
	CODEX_UA,
	applyFetch,
	makeGenerationGuard,
	buildGroups,
	layout,
	BRANCH_SYMBOL,
	sumTokenStats,
	buildStatsLine,
} from "../pi/extensions/statusline.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
// Real `mmx quota show` stderr, captured with the streams separated. mmx writes
// its error envelope to stderr, not stdout — an earlier probe merged them with
// 2>&1 and the mistake reached the implementation, so these stay verbatim.
const mmxFixtures = path.join(here, "fixtures/mmx");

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

// paint
check("paint wraps truecolor SGR", paint("#8ae234", "x") === "\x1b[38;2;138;226;52mx\x1b[0m");
check("paint magenta", paint(COLORS.magenta, "y") === "\x1b[38;2;173;127;168my\x1b[0m");
check("paint gray truecolor", paint(COLORS.gray, "x") === "\x1b[38;2;140;140;140mx\x1b[0m");
check("paint dim = ANSI bright-black", paint(COLORS.dim, "x") === "\x1b[90mx\x1b[0m");
check("paint null = passthrough", paint(null, "z") === "z");

// compactDuration
const MIN = 60_000;
check("dur minutes only", compactDuration(3 * MIN) === "3m");
check("dur hours+minutes", compactDuration((60 + 47) * MIN) === "1h47m");
check("dur days+hours+minutes", compactDuration(((24 + 8) * 60 + 17) * MIN) === "1d8h17m");
check("dur exact hour", compactDuration(60 * MIN) === "1h0m");
check("dur zero", compactDuration(0) === "0m");
check("dur negative clamps", compactDuration(-5000) === "0m");

// formatTokens
check("tokens below 1k", formatTokens(950) === "950");
check("tokens k one decimal", formatTokens(241_400) === "241.4k");
check("tokens k compact no decimal", formatTokens(241_400, true) === "241k");
check("tokens millions", formatTokens(2_500_000) === "2.5M");

// formatUsage
check("usage full remaining, one decimal", formatUsage(66) === "66.0%");
check("usage compact remaining, no decimal", formatUsage(66, true) === "66%");
check("usage full remaining 100%", formatUsage(100) === "100.0%");

// prettyModel
check("model prefers name", prettyModel({ name: "Opus 4.8", id: "x" }) === "Opus 4.8");
check("model strips provider prefix", prettyModel({ id: "minimax/MiniMax-M3" }) === "MiniMax-M3");
check("model undefined", prettyModel(undefined) === "no model");

// parseNumstat
check("numstat sums", JSON.stringify(parseNumstat("4\t5\tfile\n2\t0\tother\n")) === JSON.stringify({ added: 6, removed: 5 }));
check("numstat binary rows zero", JSON.stringify(parseNumstat("-\t-\timg.png\n")) === JSON.stringify({ added: 0, removed: 0 }));
check("numstat empty", JSON.stringify(parseNumstat("")) === JSON.stringify({ added: 0, removed: 0 }));

// parseMinimaxQuota
const QUOTA_JSON = JSON.stringify({
	model_remains: [
		{ model_name: "general", current_interval_remaining_percent: 66, end_time: 1784091600000, current_weekly_remaining_percent: 23, weekly_end_time: 1784505600000 },
		{ model_name: "video", current_interval_remaining_percent: 100, end_time: 1, current_weekly_remaining_percent: 100, weekly_end_time: 1 },
	],
});

let q = parseMinimaxQuota(QUOTA_JSON);
check("quota picks general row", q && q.windows.length === 2 && q.windows[0].remainingPct === 66 && q.windows[1].remainingPct === 23);
check("quota end epochs", q && q.windows[0].endMs === 1784091600000 && q.windows[1].endMs === 1784505600000);
check("quota malformed json -> null", parseMinimaxQuota("{not json") === null);
check("quota no general row -> null", parseMinimaxQuota(JSON.stringify({ model_remains: [{ model_name: "video" }] })) === null);

// readMinimaxFetch — the envelope's own error.code is the discriminator, not
// the process exit code. In production the envelope lands on stderr (see the
// real-fixture block below); these synthetic fixtures put it on stdout to
// pin backward compatibility with that shape.
const mmxOk = { stdout: QUOTA_JSON, stderr: "", code: 0, killed: false };
const mmxLoggedOut = {
	stdout: JSON.stringify({ error: { code: 3, message: "No credentials found.", hint: "Log in: mmx auth login" } }),
	stderr: "",
	code: 3,
	killed: false,
};
const mmxBadKey = {
	stdout: JSON.stringify({ error: { code: 1, message: "API error: cookie is missing, log in again (HTTP 200)" } }),
	stderr: "",
	code: 1,
	killed: false,
};
const mmxMissing = { stdout: "", stderr: "", code: 1, killed: false };
// Envelope says code:3 (logged out) but the exit code disagrees — pins the
// discriminator to the parsed envelope, not `res.code`. Without this fixture,
// swapping `err.code === 3` for `res.code === 3` in readMinimaxFetch would
// still pass every other check.
const mmxLoggedOutMismatchedExit = {
	stdout: JSON.stringify({ error: { code: 3, message: "No credentials found.", hint: "Log in: mmx auth login" } }),
	stderr: "",
	code: 1,
	killed: false,
};

check("mmx ok -> ok with quota", (() => { const f = readMinimaxFetch(mmxOk); return f.kind === "ok" && f.quota.windows[0].remainingPct === 66; })());
check("mmx empty stdout + nonzero -> fatal not installed", (() => { const f = readMinimaxFetch(mmxMissing); return f.kind === "fatal" && f.full === "mmx not installed" && f.compact === "no mmx"; })());
check("mmx error.code 3 -> fatal logged out", (() => { const f = readMinimaxFetch(mmxLoggedOut); return f.kind === "fatal" && f.full === "mmx logged out" && f.compact === "mmx auth"; })());
check("mmx error.code 3 in envelope with mismatched exit code -> still fatal logged out", (() => { const f = readMinimaxFetch(mmxLoggedOutMismatchedExit); return f.kind === "fatal" && f.full === "mmx logged out" && f.compact === "mmx auth"; })());
check("mmx other error envelope -> fatal auth failed", (() => { const f = readMinimaxFetch(mmxBadKey); return f.kind === "fatal" && f.full === "mmx auth failed" && f.compact === "mmx auth"; })());
check("mmx exit 0 unparseable -> transient", readMinimaxFetch({ stdout: "{not json", stderr: "", code: 0, killed: false }).kind === "transient");
check("mmx exit 0 no general row -> transient", readMinimaxFetch({ stdout: JSON.stringify({ model_remains: [{ model_name: "video" }] }), stderr: "", code: 0, killed: false }).kind === "transient");
check("mmx killed (timeout) -> transient", readMinimaxFetch({ stdout: QUOTA_JSON, stderr: "", code: 0, killed: true }).kind === "transient");
check("mmx nonzero with non-error stdout -> transient", readMinimaxFetch({ stdout: "some warning text", stderr: "", code: 1, killed: false }).kind === "transient");

// readMinimaxFetch must be total: a malformed ExecResult (non-string stdout
// or stderr) must classify, not throw — this is an exported pure function in
// a file whose stated invariant is "nothing in the quota path throws".
check("mmx stdout undefined (malformed ExecResult) -> fatal not installed, no throw", (() => {
	const f = readMinimaxFetch({ stdout: undefined, stderr: "", code: 1, killed: false });
	return f.kind === "fatal" && f.full === "mmx not installed" && f.compact === "no mmx";
})());
check("mmx stdout non-string (malformed ExecResult) -> fatal not installed, no throw", (() => {
	const f = readMinimaxFetch({ stdout: 42, stderr: "", code: 1, killed: false });
	return f.kind === "fatal" && f.full === "mmx not installed" && f.compact === "no mmx";
})());
check("mmx stderr undefined (malformed ExecResult) -> returns a QuotaFetch, no throw", (() => {
	const f = readMinimaxFetch({ stdout: "", stderr: undefined, code: 1, killed: false });
	return f.kind === "fatal" && f.full === "mmx not installed" && f.compact === "no mmx";
})());
check("mmx stderr non-string (malformed ExecResult) -> returns a QuotaFetch, no throw", (() => {
	const f = readMinimaxFetch({ stdout: "", stderr: 42, code: 1, killed: false });
	return f.kind === "fatal" && f.full === "mmx not installed" && f.compact === "no mmx";
})());

// --- Real captured stderr fixtures (2026-07-28) ---------------------------
// mmx writes its {"error":{…}} envelope to STDERR, not stdout — the original
// probe merged the streams with 2>&1 and mistook stderr content for stdout.
// These are the two real payloads, read verbatim rather than retyped.
const realLoggedOutStderr = readFileSync(path.join(mmxFixtures, "quota-logged-out.stderr.txt"), "utf8");
const realBadKeyStderr = readFileSync(path.join(mmxFixtures, "quota-bad-key.stderr.txt"), "utf8");

check("real logged-out stderr, empty stdout, exit 3 -> fatal mmx logged out", (() => {
	const f = readMinimaxFetch({ stdout: "", stderr: realLoggedOutStderr, code: 3, killed: false });
	return f.kind === "fatal" && f.full === "mmx logged out" && f.compact === "mmx auth";
})());
check("real bad-key stderr (prose + JSON), empty stdout, exit 1 -> fatal mmx auth failed", (() => {
	const f = readMinimaxFetch({ stdout: "", stderr: realBadKeyStderr, code: 1, killed: false });
	return f.kind === "fatal" && f.full === "mmx auth failed" && f.compact === "mmx auth";
})());
check("both streams truly empty, exit 1 -> fatal mmx not installed (genuinely missing binary)", (() => {
	const f = readMinimaxFetch({ stdout: "", stderr: "", code: 1, killed: false });
	return f.kind === "fatal" && f.full === "mmx not installed" && f.compact === "no mmx";
})());
check("exit 0, valid payload on stdout, empty stderr -> ok", (() => {
	const f = readMinimaxFetch({ stdout: QUOTA_JSON, stderr: "", code: 0, killed: false });
	return f.kind === "ok" && f.quota.windows[0].remainingPct === 66;
})());

// buildGroups / layout
const plain = (toks) => toks.map((t) => t.text).join("");

const snap = {
	branch: "main",
	changes: { added: 4, removed: 5 },
	model: "Opus 4.8",
	effort: "high",
	contextTokens: 241_400,
	contextWindow: 1_000_000,
	quota: { kind: "ok", quota: { windows: [{ remainingPct: 66, endMs: 1_000_000 }, { remainingPct: 23, endMs: 100_000_000 }] } },
	now: 0,
};
let g = buildGroups(snap);
check("left full has branch+symbol", plain(g.leftFull).startsWith(`${BRANCH_SYMBOL} main`));
check("left full has changes", plain(g.leftFull).includes("(+4,-5)"));
check("left full has model+effort+tokens", plain(g.leftFull).includes("Opus 4.8, high - 241.4k/1.0M"));
check("right full has remaining% and timers", plain(g.rightFull).includes("66.0%") && plain(g.rightFull).includes("16m"));
check("left compact keeps separators tight", plain(g.leftCompact).includes("Opus 4.8,high-241k/1.0M"));
check("right compact tightens percent", plain(g.rightCompact).includes("66%"));

// hidden segments omitted
let g2 = buildGroups({ ...snap, changes: null, contextTokens: null, quota: { kind: "none" } });
check("no changes segment when null", !plain(g2.leftFull).includes("(+"));
check("no tokens segment when null", !plain(g2.leftFull).includes("241"));
check("no context separator when tokens null", !plain(g2.leftFull).includes("high-"));
check("empty right group when quota none", g2.rightFull.length === 0);

let g3 = buildGroups({ ...snap, branch: null, changes: null });
check("no leading separator when git group empty", plain(g3.leftFull).startsWith("Opus 4.8"));

// layout: colorless tokens so painted == plain; measure = length
const L = [{ text: "BRANCH", color: null }];
const R = [{ text: "USAGE", color: null }];
const Lc = [{ text: "br", color: null }];
const Rc = [{ text: "us", color: null }];
const meas = (s) => s.length;
const trunc = (s, w) => s.slice(0, w);

let full = layout({ leftFull: L, leftCompact: Lc, rightFull: R, rightCompact: Rc }, 30, meas, trunc);
check("layout full fits -> one line width 30", full.length === 1 && full[0].length === 30);
check("layout full keeps full text", full[0].startsWith("BRANCH") && full[0].endsWith("USAGE"));

let comp = layout({ leftFull: L, leftCompact: Lc, rightFull: R, rightCompact: Rc }, 8, meas, trunc);
check("layout compact one line width 8", comp.length === 1 && comp[0].length === 8);
check("layout compact left before right", comp[0].indexOf("br") < comp[0].indexOf("us"));

let wrap = layout({ leftFull: L, leftCompact: Lc, rightFull: R, rightCompact: Rc }, 3, meas, trunc);
check("layout wraps to two lines", wrap.length === 2 && wrap[0] === "br" && wrap[1] === "us");

let tr = layout({ leftFull: L, leftCompact: [{ text: "brnch", color: null }], rightFull: R, rightCompact: [{ text: "usg", color: null }] }, 3, meas, trunc);
check("layout truncates group past terminal", tr.length === 2 && tr[0] === "brn" && tr[1] === "usg");

let empty = layout({ leftFull: L, leftCompact: Lc, rightFull: [], rightCompact: [] }, 30, meas, trunc);
check("layout empty right group: no trailing pad", empty.length === 1 && empty[0] === "BRANCH");

let gap1 = layout({ leftFull: L, leftCompact: Lc, rightFull: R, rightCompact: Rc }, 12, meas, trunc);
check("layout gap==1 boundary stays full one line", gap1.length === 1 && gap1[0] === "BRANCH USAGE");

// layout: an `unavailable` quota state's label goes through the actual full ->
// compact ladder, not just the raw rightFull/rightCompact token arrays — the
// design doc's testing list promises this explicitly.
const unavailLeft = [{ text: "left", color: null }];
const unavailFull = [{ text: "mmx logged out", color: null }];
const unavailCompact = [{ text: "mmx auth", color: null }];
const unavailGroups = { leftFull: unavailLeft, leftCompact: unavailLeft, rightFull: unavailFull, rightCompact: unavailCompact };

let unavailWide = layout(unavailGroups, 25, meas, trunc);
check("layout unavailable: full label rendered on a wide line", unavailWide.some((l) => l.includes("mmx logged out")));

let unavailNarrow = layout(unavailGroups, 14, meas, trunc);
check(
	"layout unavailable: compact label rendered on a narrow line",
	unavailNarrow.some((l) => l.includes("mmx auth")) && !unavailNarrow.some((l) => l.includes("mmx logged out")),
);

// sumTokenStats / buildStatsLine
const usages = [
	{ input: 100, output: 20, cacheRead: 300, cacheWrite: 50 },
	{ input: 200, output: 40, cacheRead: 600, cacheWrite: 0 },
];
const st = sumTokenStats(usages);
check("stats sums fields", st.input === 300 && st.output === 60 && st.cacheRead === 900 && st.cacheWrite === 50);
check("stats hitRate cumulative over all messages", st.hitRate === 72); // 900/(300+900+50)*100
check("stats empty -> zero + null hit", (() => { const z = sumTokenStats([]); return z.input === 0 && z.hitRate === null; })());
check("stats zero prompt -> null hit", sumTokenStats([{ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }]).hitRate === null);
check("stats trailing zero-prompt message does not null the session rate", sumTokenStats([
	{ input: 100, output: 0, cacheRead: 300, cacheWrite: 0 },
	{ input: 0, output: 5, cacheRead: 0, cacheWrite: 0 },
]).hitRate === 75); // 300/(100+300)*100

check("statsline full", buildStatsLine(st) === "↑300 ↓60 R900 W50 CH72.0%");
check("statsline compact hitrate no decimal", buildStatsLine(st, true) === "↑300 ↓60 R900 W50 CH72%");
check("statsline omits zero parts", buildStatsLine({ input: 100, output: 0, cacheRead: 0, cacheWrite: 0, hitRate: null }) === "↑100");
check("statsline suppresses CH when hitRate null despite cache", buildStatsLine({ input: 100, output: 0, cacheRead: 50, cacheWrite: 0, hitRate: null }) === "↑100 R50");
check("statsline compact scales tokens", buildStatsLine({ input: 48200, output: 6100, cacheRead: 112700, cacheWrite: 0, hitRate: 89 }, true) === "↑48k ↓6k R113k CH89%");

// parseZaiQuota — note Z.ai reports percent CONSUMED; we store REMAINING.
const ZAI_JSON = JSON.stringify({
	code: 200,
	success: true,
	data: {
		level: "lite",
		limits: [
			{ type: "TIME_LIMIT", unit: 5, number: 1, usage: 100, remaining: 100, percentage: 0, nextResetTime: 1787592784986 },
			{ type: "TOKENS_LIMIT", unit: 3, number: 5, percentage: 3, nextResetTime: 1785218214275 },
			{ type: "TOKENS_LIMIT", unit: 6, number: 1, percentage: 30, nextResetTime: 1785519184998 },
		],
	},
});

let z = parseZaiQuota(ZAI_JSON);
check("zai interval consumed 3 -> 97 remaining", z && z.windows[0].remainingPct === 97);
check("zai weekly consumed 30 -> 70 remaining", z && z.windows[1].remainingPct === 70);
check("zai reset epochs", z && z.windows[0].endMs === 1785218214275 && z.windows[1].endMs === 1785519184998);

const zaiWith = (limits) => JSON.stringify({ data: { limits } });
check(
	"zai missing interval bucket -> null",
	parseZaiQuota(zaiWith([{ type: "TOKENS_LIMIT", unit: 6, percentage: 30, nextResetTime: 1 }])) === null,
);
check(
	"zai missing weekly bucket -> null",
	parseZaiQuota(zaiWith([{ type: "TOKENS_LIMIT", unit: 3, percentage: 3, nextResetTime: 1 }])) === null,
);
check(
	"zai TIME_LIMIT only -> null",
	parseZaiQuota(zaiWith([{ type: "TIME_LIMIT", unit: 5, percentage: 0, nextResetTime: 1 }])) === null,
);
check("zai malformed json -> null", parseZaiQuota("{not json") === null);
check("zai no limits array -> null", parseZaiQuota(JSON.stringify({ data: {} })) === null);
check(
	"zai non-numeric percentage -> null",
	parseZaiQuota(
		zaiWith([
			{ type: "TOKENS_LIMIT", unit: 3, percentage: "3", nextResetTime: 1 },
			{ type: "TOKENS_LIMIT", unit: 6, percentage: 30, nextResetTime: 2 },
		]),
	) === null,
);
check(
	"zai boundary 0 consumed -> 100 remaining, 100 consumed -> 0 remaining",
	(() => {
		const b = parseZaiQuota(
			zaiWith([
				{ type: "TOKENS_LIMIT", unit: 3, percentage: 0, nextResetTime: 1 },
				{ type: "TOKENS_LIMIT", unit: 6, percentage: 100, nextResetTime: 2 },
			]),
		);
		return b && b.windows[0].remainingPct === 100 && b.windows[1].remainingPct === 0;
	})(),
);

// parseCodexUsage — codex reports percent CONSUMED (flip to remaining) and
// reset_at in epoch SECONDS (convert to ms). The Plus plan exposes a single
// weekly window: primary_window only, secondary_window null.
const codexFixtures = path.join(here, "fixtures/codex");
const codexMid = readFileSync(path.join(codexFixtures, "usage-plus-midwindow.json"), "utf8");
const codexFresh = readFileSync(path.join(codexFixtures, "usage-plus-fresh-window.json"), "utf8");

let c = parseCodexUsage(codexMid);
check("codex real fixture parses to one window", c !== null && c.windows.length === 1);
check("codex used 18 -> 82 remaining (consumed->remaining flip)", c && c.windows[0].remainingPct === 82);
check("codex reset_at epoch seconds -> endMs milliseconds", c && c.windows[0].endMs === 1785832022000);

let cf = parseCodexUsage(codexFresh);
check("codex fresh window parses", cf !== null && cf.windows.length === 1);
check("codex fresh window: 0 used -> 100 remaining", cf && cf.windows[0].remainingPct === 100);
check("codex fresh window: missing reset_at -> endMs null", cf && cf.windows[0].endMs === null);

const codexWith = (rate_limit) => JSON.stringify({ plan_type: "plus", rate_limit });
check("codex secondary window present -> two windows", (() => {
	const q = parseCodexUsage(codexWith({
		primary_window: { used_percent: 40, reset_at: 100 },
		secondary_window: { used_percent: 10, reset_at: 200 },
	}));
	return q && q.windows.length === 2 && q.windows[0].remainingPct === 60 && q.windows[0].endMs === 100_000 && q.windows[1].remainingPct === 90 && q.windows[1].endMs === 200_000;
})());
check("codex malformed secondary dropped, primary kept", (() => {
	const q = parseCodexUsage(codexWith({ primary_window: { used_percent: 40, reset_at: 100 }, secondary_window: { reset_at: 200 } }));
	return q && q.windows.length === 1;
})());
check("codex missing used_percent -> null", parseCodexUsage(codexWith({ primary_window: { reset_at: 100 } })) === null);
check("codex string used_percent -> null (no arithmetic on digit strings)", parseCodexUsage(codexWith({ primary_window: { used_percent: "18", reset_at: 100 } })) === null);
check("codex string reset_at -> endMs null, parse still ok", (() => {
	const q = parseCodexUsage(codexWith({ primary_window: { used_percent: 18, reset_at: "soon" } }));
	return q && q.windows[0].endMs === null;
})());
check("codex boundary 0 used -> 100 remaining, 100 used -> 0 remaining", (() => {
	const a = parseCodexUsage(codexWith({ primary_window: { used_percent: 0, reset_at: 1 } }));
	const b = parseCodexUsage(codexWith({ primary_window: { used_percent: 100, reset_at: 1 } }));
	return a && a.windows[0].remainingPct === 100 && b && b.windows[0].remainingPct === 0;
})());
check("codex malformed json -> null", parseCodexUsage("{not json") === null);
check("codex missing rate_limit -> null", parseCodexUsage(JSON.stringify({ plan_type: "plus" })) === null);
check("codex missing primary_window -> null", parseCodexUsage(JSON.stringify({ rate_limit: { secondary_window: { used_percent: 1 } } })) === null);
check("codex credits/spend_control absent entirely -> still parses", parseCodexUsage(codexWith({ primary_window: { used_percent: 5, reset_at: 9 } })) !== null);

// readZaiKey
const authJson = (obj) => () => JSON.stringify(obj);
const GOOD_AUTH = authJson({ minimax: { type: "api_key", key: "mm-1" }, zai: { type: "api_key", key: "zk-abc" } });
const throws = () => {
	throw new Error("ENOENT");
};

check("zai key from HOME default path", readZaiKey({ HOME: "/h" }, GOOD_AUTH) === "zk-abc");
check(
	"zai key reads auth.json under HOME/.pi/agent",
	readZaiKey({ HOME: "/h" }, (p) => (p === "/h/.pi/agent/auth.json" ? GOOD_AUTH() : throws())) === "zk-abc",
);
check(
	"zai key honors PI_AUTH_DIR override",
	readZaiKey({ HOME: "/h", PI_AUTH_DIR: "/custom" }, (p) => (p === "/custom/auth.json" ? GOOD_AUTH() : throws())) === "zk-abc",
);
check("zai key unset HOME and no PI_AUTH_DIR -> null", readZaiKey({}, GOOD_AUTH) === null);
check("zai key unreadable file -> null", readZaiKey({ HOME: "/h" }, throws) === null);
check("zai key bad json -> null", readZaiKey({ HOME: "/h" }, () => "{not json") === null);
check("zai key no zai entry -> null", readZaiKey({ HOME: "/h" }, authJson({ minimax: { key: "mm-1" } })) === null);
check("zai key non-string -> null", readZaiKey({ HOME: "/h" }, authJson({ zai: { key: 42 } })) === null);
check("zai key empty string -> null", readZaiKey({ HOME: "/h" }, authJson({ zai: { key: "" } })) === null);

// readZaiFetch
check("zai 200 valid -> ok with quota", (() => { const f = readZaiFetch(200, ZAI_JSON); return f.kind === "ok" && f.quota.windows[0].remainingPct === 97; })());
check("zai 401 -> fatal auth failed", (() => { const f = readZaiFetch(401, ""); return f.kind === "fatal" && f.full === "zai auth failed" && f.compact === "zai auth"; })());
check("zai 403 -> fatal auth failed", readZaiFetch(403, "").kind === "fatal");
check("zai null status (threw/timeout) -> transient", readZaiFetch(null, "").kind === "transient");
check("zai 500 -> transient", readZaiFetch(500, "").kind === "transient");
check("zai 200 unparseable -> transient", readZaiFetch(200, "{not json").kind === "transient");
check("ZAI_NO_KEY is the fatal missing-credential marker", ZAI_NO_KEY.kind === "fatal" && ZAI_NO_KEY.full === "zai key missing" && ZAI_NO_KEY.compact === "no key");

// applyFetch
const Q1 = { windows: [{ remainingPct: 66, endMs: 1_000_000 }, { remainingPct: 23, endMs: 100_000_000 }] };
const Q2 = { windows: [{ remainingPct: 10, endMs: 2_000_000 }, { remainingPct: 5, endMs: 200_000_000 }] };
const OK1 = { kind: "ok", quota: Q1 };
const TRANSIENT = { kind: "transient" };
const FATAL = { kind: "fatal", full: "mmx logged out", compact: "mmx auth" };

check("applyFetch ok replaces none", (() => { const s = applyFetch({ kind: "none" }, OK1); return s.kind === "ok" && s.quota === Q1; })());
check("applyFetch ok replaces stale", (() => { const s = applyFetch({ kind: "stale", quota: Q1 }, { kind: "ok", quota: Q2 }); return s.kind === "ok" && s.quota === Q2; })());
check("applyFetch fatal DISCARDS cached quota", (() => { const s = applyFetch({ kind: "ok", quota: Q1 }, FATAL); return s.kind === "unavailable" && s.full === "mmx logged out" && !("quota" in s); })());
check("applyFetch transient over ok -> stale keeps quota", (() => { const s = applyFetch({ kind: "ok", quota: Q1 }, TRANSIENT); return s.kind === "stale" && s.quota === Q1; })());
check("applyFetch transient over stale -> stays stale", (() => { const s = applyFetch({ kind: "stale", quota: Q1 }, TRANSIENT); return s.kind === "stale" && s.quota === Q1; })());
check("applyFetch transient over none -> unavailable", (() => { const s = applyFetch({ kind: "none" }, TRANSIENT); return s.kind === "unavailable" && s.full === "quota unavailable" && s.compact === "quota ?"; })());
check("applyFetch transient over unavailable -> unavailable", applyFetch({ kind: "unavailable", full: "x", compact: "y" }, TRANSIENT).full === "quota unavailable");

// right group renders QuotaState
const withQuota = (state, now = 0) => plain(buildGroups({ ...snap, quota: state, now }).rightFull);
const withQuotaCompact = (state, now = 0) => plain(buildGroups({ ...snap, quota: state, now }).rightCompact);
const OKQ = { kind: "ok", quota: Q1 };

check("ok renders gauges unprefixed", withQuota(OKQ) === "66.0% 16m | 23.0% 1d3h46m");
check("stale prefixes a tilde", withQuota({ kind: "stale", quota: Q1 }).startsWith("~66.0%"));
check("stale compact also prefixed", withQuotaCompact({ kind: "stale", quota: Q1 }).startsWith("~66%"));
check("unavailable renders full label", withQuota({ kind: "unavailable", full: "mmx logged out", compact: "mmx auth" }) === "mmx logged out");
check("unavailable renders compact label", withQuotaCompact({ kind: "unavailable", full: "mmx logged out", compact: "mmx auth" }) === "mmx auth");
check("none renders empty right group", buildGroups({ ...snap, quota: { kind: "none" } }).rightFull.length === 0);
check("ok past first-window reset downgrades to stale", withQuota(OKQ, Q1.windows[0].endMs + 1).startsWith("~"));
check("ok exactly at first-window reset is not yet stale", withQuota(OKQ, Q1.windows[0].endMs).startsWith("66.0%"));
check("ok past SECOND window reset also downgrades (any window)", withQuota(OKQ, Q1.windows[1].endMs + 1).startsWith("~"));

// A one-window quota (codex Plus shape) renders a single gauge, no separator.
const ONE_WINDOW = { kind: "ok", quota: { windows: [{ remainingPct: 82, endMs: 1_000_000 }] } };
check("single-window quota renders one gauge, no separator", withQuota(ONE_WINDOW) === "82.0% 16m");
check("single-window compact", withQuotaCompact(ONE_WINDOW) === "82% 16m");
check("single-window stale prefixes tilde", withQuota({ kind: "stale", quota: ONE_WINDOW.quota }).startsWith("~82.0%"));
check("single-window with null reset renders bare percentage", withQuota({ kind: "ok", quota: { windows: [{ remainingPct: 82, endMs: null }] } }) === "82.0%");

// makeGenerationGuard
check("guard: a single generation is current immediately after begin()", (() => {
	const g = makeGenerationGuard();
	const t = g.begin();
	return g.isCurrent(t);
})());

check("guard: an older token is not current after a newer begin() (basic supersede)", (() => {
	const g = makeGenerationGuard();
	const t1 = g.begin();
	const t2 = g.begin();
	return !g.isCurrent(t1) && g.isCurrent(t2);
})());

check("guard: A->B->A — only the latest of three successive begin() calls is current", (() => {
	const g = makeGenerationGuard();
	const t1 = g.begin();
	const t2 = g.begin();
	const t3 = g.begin();
	return !g.isCurrent(t1) && !g.isCurrent(t2) && g.isCurrent(t3);
})());

check("guard: tokens are distinct across calls", (() => {
	const g = makeGenerationGuard();
	const t1 = g.begin();
	const t2 = g.begin();
	const t3 = g.begin();
	return t1 !== t2 && t2 !== t3 && t1 !== t3;
})());

check("guard: interleaved async — only the later-started operation's token is current when it lands", await (async () => {
	const g = makeGenerationGuard();
	// Hand-controlled deferreds: no timers, no sleeping. Op A starts first but
	// resolves second; op B starts second but resolves first — the classic
	// "slow old request lands after a newer one" shape this guard exists for.
	let resolveA, resolveB;
	const pendingA = new Promise((res) => { resolveA = res; });
	const pendingB = new Promise((res) => { resolveB = res; });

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
})());

// Z.ai omits nextResetTime on a TOKENS_LIMIT bucket whose percentage is 0 — a
// window that has rolled over unused has no reset scheduled. Every capture taken
// while building this extension was mid-window, so the field looked mandatory and
// its absence threw away an otherwise-valid reading. Real payload, verbatim.
const zaiFreshWindow = readFileSync(path.join(here, "fixtures/zai/quota-fresh-window.json"), "utf8");

const zf = parseZaiQuota(zaiFreshWindow);
check("zai fresh window parses despite the missing nextResetTime", zf !== null);
check("zai fresh window: 0 consumed -> 100 remaining", zf && zf.windows[0].remainingPct === 100);
check("zai fresh window: interval reset unknown -> null", zf && zf.windows[0].endMs === null);
check("zai fresh window: weekly still fully populated", zf && zf.windows[1].remainingPct === 51 && zf.windows[1].endMs === 1785519184998);
check("zai fresh window classifies ok, not transient", readZaiFetch(200, zaiFreshWindow).kind === "ok");

// a bucket missing `percentage` is genuinely unusable — still null
check(
	"zai missing percentage (not just the reset) -> null",
	parseZaiQuota(JSON.stringify({ data: { limits: [
		{ type: "TOKENS_LIMIT", unit: 3, nextResetTime: 1 },
		{ type: "TOKENS_LIMIT", unit: 6, percentage: 30, nextResetTime: 2 },
	] } })) === null,
);

// rendering with an unknown reset: percentage stays, the countdown drops out
const unknownReset = { windows: [{ remainingPct: 100, endMs: null }, { remainingPct: 51, endMs: 200_000_000 }] };
const rNull = plain(buildGroups({ ...snap, quota: { kind: "ok", quota: unknownReset }, now: 0 }).rightFull);
check("unknown interval reset still renders the percentage", rNull.includes("100.0%"));
check("unknown interval reset renders no interval timer", rNull === "100.0% | 51.0% 2d7h33m");
check("unknown interval reset does NOT force stale", !rNull.startsWith("~"));
check(
	"unknown weekly reset drops only the weekly timer",
	plain(buildGroups({ ...snap, quota: { kind: "ok", quota: { windows: [{ remainingPct: 100, endMs: 1_000_000 }, { remainingPct: 51, endMs: null }] } }, now: 0 }).rightFull) === "100.0% 16m | 51.0%",
);
check(
	"both resets unknown renders percentages only",
	plain(buildGroups({ ...snap, quota: { kind: "ok", quota: { windows: [{ remainingPct: 100, endMs: null }, { remainingPct: 51, endMs: null }] } }, now: 0 }).rightFull) === "100.0% | 51.0%",
);
check(
	"a null reset never triggers the expiry downgrade",
	!plain(buildGroups({ ...snap, quota: { kind: "ok", quota: { windows: [{ remainingPct: 100, endMs: null }, { remainingPct: 51, endMs: null }] } }, now: 9_999_999_999 }).rightFull).startsWith("~"),
);
check(
	"stale still marks a null-reset quota when the fetch actually failed",
	plain(buildGroups({ ...snap, quota: { kind: "stale", quota: unknownReset }, now: 0 }).rightFull).startsWith("~"),
);

// readCodexToken — pi's own openai-codex oauth entry, expiry-aware. "expired"
// and "missing" are distinct fatals because the fixes differ: expired
// self-heals on the next codex turn (pi refreshes the store); missing needs
// pi /login.
const codexAuth = (entry) => () => JSON.stringify({ "openai-codex": entry, zai: { type: "api_key", key: "zk" } });
const T_NOW = 1_000_000;

check("codex token ok", (() => {
	const c = readCodexToken({ HOME: "/h" }, codexAuth({ type: "oauth", access: "tok-a", refresh: "r", expires: T_NOW + 1, accountId: "acc-1" }), T_NOW);
	return c.kind === "ok" && c.access === "tok-a" && c.accountId === "acc-1";
})());
check(
	"codex token reads auth.json under HOME/.pi/agent",
	readCodexToken({ HOME: "/h" }, (p) => (p === "/h/.pi/agent/auth.json" ? codexAuth({ access: "tok-a" })() : throws()), T_NOW).kind === "ok",
);
check(
	"codex token honors PI_AUTH_DIR override",
	readCodexToken({ HOME: "/h", PI_AUTH_DIR: "/custom" }, (p) => (p === "/custom/auth.json" ? codexAuth({ access: "tok-a" })() : throws()), T_NOW).kind === "ok",
);
check("codex expires in the past -> token expired fatal", (() => {
	const c = readCodexToken({ HOME: "/h" }, codexAuth({ access: "tok-a", expires: T_NOW }), T_NOW);
	return c.kind === "fatal" && c.full === "codex token expired" && c.compact === "codex auth";
})());
check("codex expires absent -> treated as valid", readCodexToken({ HOME: "/h" }, codexAuth({ access: "tok-a" }), T_NOW).kind === "ok");
check("codex accountId absent -> tolerated as null", (() => {
	const c = readCodexToken({ HOME: "/h" }, codexAuth({ access: "tok-a" }), T_NOW);
	return c.kind === "ok" && c.accountId === null;
})());
check("codex no openai-codex entry -> login missing", (() => {
	const c = readCodexToken({ HOME: "/h" }, authJson({ zai: { key: "zk" } }), T_NOW);
	return c.kind === "fatal" && c.full === "codex login missing" && c.compact === "no login";
})());
check("codex non-string access -> login missing", readCodexToken({ HOME: "/h" }, codexAuth({ access: 42 }), T_NOW).kind === "fatal");
check("codex empty access -> login missing", readCodexToken({ HOME: "/h" }, codexAuth({ access: "" }), T_NOW).kind === "fatal");
check("codex unreadable file -> login missing", readCodexToken({ HOME: "/h" }, throws, T_NOW).kind === "fatal");
check("codex bad json -> login missing", readCodexToken({ HOME: "/h" }, () => "{not json", T_NOW).kind === "fatal");
check("codex unset HOME and no PI_AUTH_DIR -> login missing", readCodexToken({}, codexAuth({ access: "tok-a" }), T_NOW).kind === "fatal");
check("CODEX_NO_LOGIN marker shape", CODEX_NO_LOGIN.kind === "fatal" && CODEX_NO_LOGIN.full === "codex login missing" && CODEX_NO_LOGIN.compact === "no login");
check("CODEX_TOKEN_EXPIRED marker shape", CODEX_TOKEN_EXPIRED.kind === "fatal" && CODEX_TOKEN_EXPIRED.full === "codex token expired" && CODEX_TOKEN_EXPIRED.compact === "codex auth");

// curlConfig — the auth headers as a curl config document, fed via `-K -` on
// stdin so the credential never appears in argv, env, or a file. Values that
// could break out of curl's quoting are rejected: real JWTs/UUIDs are
// base64url/hex and never contain them, so that's a malformed credential.
check("curlConfig emits all four header lines", (() => {
	const cfg = curlConfig("tok123", "acc-9");
	return cfg !== null &&
		cfg.includes('header = "Authorization: Bearer tok123"') &&
		cfg.includes('header = "chatgpt-account-id: acc-9"') &&
		cfg.includes(`header = "User-Agent: ${CODEX_UA}"`) &&
		cfg.includes('header = "Accept: application/json"') &&
		cfg.endsWith("\n");
})());
check("curlConfig omits the account header when accountId null", (() => {
	const cfg = curlConfig("tok123", null);
	return cfg !== null && !cfg.includes("chatgpt-account-id");
})());
check("curlConfig rejects a double quote in the token", curlConfig('to"k', null) === null);
check("curlConfig rejects a backslash in the token", curlConfig("to\\k", null) === null);
check("curlConfig rejects a newline in the token", curlConfig("to\nk", null) === null);
check("curlConfig rejects a bad accountId", curlConfig("tok", 'a"b') === null);

// splitCurlOutput — the `-w` status trailer on the last line of stdout.
check("splitCurlOutput splits body and status", (() => {
	const r = splitCurlOutput('{"a":1}\n__CODEX_STATUS__:200');
	return r.status === 200 && r.body === '{"a":1}';
})());
check("splitCurlOutput missing trailer -> null status (curl died mid-transfer)", splitCurlOutput('{"a":1}').status === null);
check("splitCurlOutput garbage status -> null", splitCurlOutput("body\n__CODEX_STATUS__:xx").status === null);
check("splitCurlOutput uses the LAST trailer when the body embeds one", (() => {
	const r = splitCurlOutput("x\n__CODEX_STATUS__:999\n__CODEX_STATUS__:200");
	return r.status === 200 && r.body === "x\n__CODEX_STATUS__:999";
})());
check("splitCurlOutput empty stdout -> null status, empty body", (() => {
	const r = splitCurlOutput("");
	return r.status === null && r.body === "";
})());

// readCodexFetch — classification. The 403 split is deliberate: a real API
// 403 is JSON ("auth failed" names the fix); Cloudflare's challenge page is
// HTML and NOT user-actionable, so it degrades to transient (~-stale gauge)
// instead of sending the user to pi /login for nothing.
const cfChallenge = readFileSync(path.join(codexFixtures, "cf-challenge.html"), "utf8");
check("codex 200 + real fixture -> ok", (() => {
	const f = readCodexFetch(200, codexMid);
	return f.kind === "ok" && f.quota.windows[0].remainingPct === 82;
})());
check("codex 200 unparseable -> transient", readCodexFetch(200, "{not json").kind === "transient");
check("codex 401 -> fatal auth failed", (() => {
	const f = readCodexFetch(401, "");
	return f.kind === "fatal" && f.full === "codex auth failed" && f.compact === "codex auth";
})());
check("codex 403 with JSON body -> fatal auth failed", readCodexFetch(403, '{"detail":"unauthorized"}').kind === "fatal");
check("codex 403 with the real challenge page -> transient", readCodexFetch(403, cfChallenge).kind === "transient");
check("codex 404 -> transient", readCodexFetch(404, "").kind === "transient");
check("codex 429 -> transient", readCodexFetch(429, "").kind === "transient");
check("codex 500 -> transient", readCodexFetch(500, "").kind === "transient");
check("codex null status (curl-level fault) -> transient", readCodexFetch(null, "").kind === "transient");
check("CURL_MISSING marker shape", CURL_MISSING.kind === "fatal" && CURL_MISSING.full === "curl missing" && CURL_MISSING.compact === "no curl");

// Composed path: real fixture -> readCodexFetch -> applyFetch -> buildGroups
// -> layout. now is set 1,000,000 ms before the fixture's reset epoch so the
// countdown is a stable "16m".
const composedState = applyFetch({ kind: "none" }, readCodexFetch(200, codexMid));
check("composed: fetch+reduce yields ok", composedState.kind === "ok");
const composedGroups = buildGroups({ ...snap, quota: composedState, now: 1785832022000 - 1_000_000 });
check("composed: right group renders 82.0% + countdown, single gauge", plain(composedGroups.rightFull) === "82.0% 16m");
check("composed: compact form", plain(composedGroups.rightCompact) === "82% 16m");
const composedLines = layout(composedGroups, 200, (s) => s.length, (s) => s);
// Each token is individually SGR-wrapped, so "82.0%" and "16m" are joined by a
// separately-painted separator token — strip the escapes before substring
// matching, or the reset/color codes between tokens break a literal .includes.
const stripSgr = (s) => s.replace(/\x1b\[[0-9;]*m/g, "");
check(
	"composed: layout emits one line containing the gauge",
	composedLines.length === 1 && stripSgr(composedLines[0]).includes("82.0% 16m"),
);

console.log(`\n${n - fails}/${n} passed`);
if (fails > 0) process.exit(1);
