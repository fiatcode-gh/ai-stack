/**
 * ai-stack — statusline extension (pi adapter)
 *
 * A ccstatusline-faithful, responsive footer for the pi harness. Reproduces the
 * user's ccstatusline segments (git branch/changes, model, thinking effort,
 * context length), painted in pi's own theme slots so the bar shares one palette
 * with the widgets stacked above it (see COLORS), plus provider-aware
 * usage quotas that follow the active model: MiniMax Token Plan block + weekly
 * gauges via HTTP on a `minimax` model, Z.ai GLM Coding Plan gauges via HTTP on a
 * `zai` model, Codex Plus plan usage via a `curl` poll of the usage endpoint
 * on an `openai-codex` model, DeepSeek credit balance via HTTP on a `deepseek`
 * model, and no right-hand group on any other provider.
 * Single line, left/right justified; degrades full -> compact -> two lines as
 * the terminal narrows, never dropping a segment. The stats row shows session
 * token totals plus the cache-hit rate as a session average and per current
 * turn (CH … (turn …)).
 *
 * Pure formatters/layout are exported and unit-tested via Node TS type-stripping
 * (only `import type` at module scope). All runtime pi/pi-tui use lives inside
 * the default export.
 *
 * `@earendil-works/pi-tui` is imported dynamically (not as a static top-level
 * import) inside the default export. pi's real extension loader (jiti) aliases
 * this specifier to its own install regardless of the extension's location, so
 * either form works live — but a *static* import is part of the module's ESM
 * link graph and Node's bare `node <file>.ts` loader (used by the unit tests,
 * with no jiti/node_modules in this repo) would eagerly resolve and fail on it
 * even though the binding is only ever called from inside the default export.
 * The dynamic `import()` defers resolution until the default export actually
 * runs, which the pure-export unit tests never trigger. The assembled-path
 * tests DO run the default export, so they inject a fake through the
 * `StatuslineDeps.tui` seam and never resolve the specifier at all.
 */
import type { ExtensionAPI, ExtensionContext, SessionMessageEntry, ThemeColor } from "@earendil-works/pi-coding-agent";
import type { AssistantMessage, Usage } from "@earendil-works/pi-ai";

/** A footer segment's semantic role — what it means, not what colour it is. */
export type ColorRole =
	| "branch"
	| "changes"
	| "model"
	| "effort"
	| "context"
	| "usage"
	| "resetTimer"
	| "sep"
	| "stale"
	| "unavailable"
	| "stats";

/**
 * Role -> pi theme slot. Resolved against the ACTIVE theme at render, never hex.
 *
 * Two reasons this is not the old hardcoded Tango palette. First, the widgets
 * stacked directly above this bar (pi-lens, pi-subagents) paint through
 * `theme.fg`, so a private truecolor palette read as a second, unrelated colour
 * language in the same footer — self-consistent alone, clashing in place — and
 * could not follow a theme switch at all.
 *
 * Second, accessibility: the Tango values put branch (#8c8c8c), changes
 * (#ad7fa8), model (#729fcf) and the reset timer (#06989a) inside a 1.02:1 to
 * 1.27:1 greyscale contrast band. Segment identity rode almost entirely on hue,
 * the weakest channel. The slots below are picked to form a VALUE ramp —
 * gauges brightest, identity mid, separators and the secondary stats row
 * quietest — so the bar stays readable when hue does not survive.
 */
export const COLORS: Record<ColorRole, ThemeColor> = {
	// actionable: how close to compaction, how much quota is left
	context: "accent",
	usage: "accent",
	// identity: which model, which branch, how hard it is thinking
	model: "text",
	branch: "muted",
	effort: "muted",
	resetTimer: "muted", // secondary to the percentage it trails
	// state worth noticing
	changes: "warning", // uncommitted work in the tree
	unavailable: "warning", // a quota source that needs attention (logged out, missing CLI)
	// chrome: must never compete with the values it frames
	sep: "dim",
	stale: "dim",
	stats: "dim",
};

/**
 * Paints one token. Injected rather than imported because the live `Theme` only
 * exists inside the harness, while every function below stays pure and unit
 * testable under Node's bare type-stripping loader. A null role means no colour.
 */
export type Painter = (color: ThemeColor | null, text: string) => string;

/** Compact duration: 1h47m, 1d8h17m, 3m. Clamps <=0 to "0m". */
export function compactDuration(ms: number): string {
	const totalMin = Math.max(0, Math.floor(ms / 60_000));
	const days = Math.floor(totalMin / 1440);
	const hours = Math.floor((totalMin % 1440) / 60);
	const mins = totalMin % 60;
	if (days > 0) return `${days}d${hours}h${mins}m`;
	if (hours > 0) return `${hours}h${mins}m`;
	return `${mins}m`;
}

/** Token count: 950, 241.4k, 2.5M. compact drops the k decimal (241k). */
export function formatTokens(n: number, compact = false): string {
	if (n < 1000) return `${n}`;
	if (n < 1_000_000) {
		// Round to the mode's display precision FIRST: 999,500+ (compact) and
		// ~999,950+ (full) round up to 1000, which must render as 1.0M — a
		// "1000.0k"/"1000k" gauge is never a valid rendering.
		const k = compact ? Math.round(n / 1000) : Math.round(n / 100) / 10;
		if (k < 1000) return compact ? `${k}k` : `${k.toFixed(1)}k`;
	}
	return `${(n / 1_000_000).toFixed(1)}M`;
}

/** Usage percent REMAINING (MiniMax's convention). Full "66.0%", compact "66%". */
export function formatUsage(remainingPercent: number, compact = false): string {
	return compact ? `${Math.round(remainingPercent)}%` : `${remainingPercent.toFixed(1)}%`;
}

/** Currency symbol for the codes DeepSeek reports; anything else renders its raw code. */
const CURRENCY_SYMBOLS: Record<string, string> = { USD: "$", CNY: "¥", EUR: "€", GBP: "£" };

/** Dollar amount: $4.28, ¥30.00; unknown currencies render `JPY 500.00`. */
export function formatCredit(b: CreditBalance): string {
	const symbol = CURRENCY_SYMBOLS[b.currency] ?? `${b.currency} `;
	return `${symbol}${b.amount.toFixed(2)}`;
}

/** Display model name: name, else id without provider prefix, else "no model". */
export function prettyModel(model: { id?: string; name?: string } | undefined): string {
	if (model?.name) return model.name;
	if (model?.id) return model.id.split("/").pop() as string;
	return "no model";
}

/** Sum git diff --numstat output. Binary rows ("-") count as 0. */
export function parseNumstat(stdout: string): { added: number; removed: number } {
	let added = 0;
	let removed = 0;
	for (const line of stdout.split("\n")) {
		const [a, r] = line.split("\t");
		if (a === undefined || r === undefined) continue;
		added += a === "-" ? 0 : parseInt(a, 10) || 0;
		removed += r === "-" ? 0 : parseInt(r, 10) || 0;
	}
	return { added, removed };
}

/**
 * One provider usage window, normalized to percent REMAINING.
 *
 * `endMs` is nullable because Z.ai omits `nextResetTime` on a bucket whose
 * consumption is 0 — a window that rolled over unused has no reset scheduled.
 * A null means "reset time unknown", not "expired": the renderer drops that
 * countdown and keeps the percentage.
 */
export interface QuotaWindow {
	remainingPct: number;
	endMs: number | null;
}

/** One currency's remaining balance, as reported by the provider. */
export interface CreditBalance {
	currency: string;
	amount: number;
}

/**
 * A provider's usage/entitlement payload, provider-shaped:
 * - `windows` — percent-remaining gauges with optional reset countdowns
 *   (MiniMax, Z.ai, Codex).
 * - `credit` — one or more dollar-amount balances (DeepSeek).
 * The renderer switches on `kind`; `QuotaState`, `QuotaFetch` and
 * `applyFetch` carry it opaquely.
 */
export type Quota =
	| { kind: "windows"; windows: QuotaWindow[] }
	| { kind: "credit"; balances: CreditBalance[] };

/** Parse MiniMax Token Plan remains JSON; null on any fault. */
export function parseMinimaxQuota(json: string): Quota | null {
	try {
		const data = JSON.parse(json);
		const row = data?.model_remains?.find((m: { model_name?: string }) => m.model_name === "general");
		if (!row) return null;
		const fields = [
			row.current_interval_remaining_percent,
			row.end_time,
			row.current_weekly_remaining_percent,
			row.weekly_end_time,
		];
		if (fields.some((v) => typeof v !== "number")) return null;
		return {
			kind: "windows",
			windows: [
				{ remainingPct: row.current_interval_remaining_percent, endMs: row.end_time },
				{ remainingPct: row.current_weekly_remaining_percent, endMs: row.weekly_end_time },
			],
		};
	} catch {
		return null;
	}
}

/** One quota-refresh attempt, classified. `fatal` will not fix itself. */
export type QuotaFetch =
	| { kind: "ok"; quota: Quota }
	| { kind: "fatal"; full: string; compact: string }
	| { kind: "transient" };

export const MINIMAX_NO_KEY: QuotaFetch = { kind: "fatal", full: "minimax key missing", compact: "no key" };

/** pi's credential store directory: `$PI_AUTH_DIR`, else `~/.pi/agent`; null when neither exists. */
function authDir(env: NodeJS.ProcessEnv): string | null {
	return env.PI_AUTH_DIR ?? (env.HOME ? `${env.HOME}/.pi/agent` : null);
}

/**
 * A provider's API key from pi's own credential store — `auth.json` under
 * `authDir`. Composes with `pi /login` and keeps the secret out of the
 * process environment. `readFile` is injected so this stays pure. Null on
 * any fault: unset HOME, unreadable file, bad JSON, missing entry,
 * non-string or empty key.
 */
export function readAuthKey(env: NodeJS.ProcessEnv, readFile: (path: string) => string, provider: string): string | null {
	const dir = authDir(env);
	if (!dir) return null;
	try {
		const key = JSON.parse(readFile(`${dir}/auth.json`))?.[provider]?.key;
		return typeof key === "string" && key.length > 0 ? key : null;
	} catch {
		return null;
	}
}

/** MiniMax's Token Plan key from pi's auth store — see `readAuthKey`. */
export function readMinimaxKey(env: NodeJS.ProcessEnv, readFile: (path: string) => string): string | null {
	return readAuthKey(env, readFile, "minimax");
}

/**
 * Shared HTTP classification for the key-authed quota endpoints. A null
 * status means the request, timeout, or body read failed before a response
 * completed. Only 401/403 are permanent (wrong key) and carry the injected
 * provider label; every other non-200 — and a 200 the injected parser cannot
 * read — may recover on the next poll.
 */
export function classifyProviderFetch(
	status: number | null,
	body: string,
	parse: (json: string) => Quota | null,
	authFailed: { full: string; compact: string },
): QuotaFetch {
	if (status === 401 || status === 403) return { kind: "fatal", full: authFailed.full, compact: authFailed.compact };
	if (status !== 200) return { kind: "transient" };
	const quota = parse(body);
	return quota ? { kind: "ok", quota } : { kind: "transient" };
}

/** Classify a MiniMax Token Plan remains HTTP attempt — see `classifyProviderFetch`. */
export function readMinimaxFetch(status: number | null, body: string): QuotaFetch {
	return classifyProviderFetch(status, body, parseMinimaxQuota, { full: "minimax auth failed", compact: "minimax auth" });
}

/** No zai credential in auth.json — raised by the dispatcher before any HTTP call. */
export const ZAI_NO_KEY: QuotaFetch = { kind: "fatal", full: "zai key missing", compact: "no key" };

/** Classify a Z.ai quota HTTP attempt — see `classifyProviderFetch`. */
export function readZaiFetch(status: number | null, body: string): QuotaFetch {
	return classifyProviderFetch(status, body, parseZaiQuota, { full: "zai auth failed", compact: "zai auth" });
}

/** What the right-hand group currently knows. `none` = provider has no quota source. */
export type QuotaState =
	| { kind: "ok"; quota: Quota }
	| { kind: "stale"; quota: Quota }
	| { kind: "unavailable"; full: string; compact: string }
	| { kind: "none" };

/**
 * Fold one attempt into the running state.
 *
 * A `fatal` DISCARDS any cached quota: an HTTP auth failure must say so, not keep
 * rendering the numbers it returned ten minutes ago. A `transient` falls back
 * to the last known values, which the renderer marks with a leading "~".
 */
export function applyFetch(prev: QuotaState, next: QuotaFetch): QuotaState {
	if (next.kind === "ok") return { kind: "ok", quota: next.quota };
	if (next.kind === "fatal") return { kind: "unavailable", full: next.full, compact: next.compact };
	if (prev.kind === "ok" || prev.kind === "stale") return { kind: "stale", quota: prev.quota };
	return { kind: "unavailable", full: "quota unavailable", compact: "quota ?" };
}

/** Z.ai limit buckets: unit 3 = rolling 5-hour window, unit 6 = weekly. */
const ZAI_INTERVAL_UNIT = 3;
const ZAI_WEEKLY_UNIT = 6;

/** Finite number or null — string digits must NOT slip through arithmetic. */
function finiteNumber(v: unknown): number | null {
	return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/**
 * Parse `GET /api/monitor/usage/quota/limit`; null on any fault.
 *
 * Z.ai reports percent CONSUMED where MiniMax reports percent REMAINING, so each
 * bucket is converted with `100 - percentage`. Storing it raw would render
 * "30%" weekly as "30% left" when it means "70% left" — a silently inverted
 * gauge, worse than no gauge at all.
 *
 * `nextResetTime` is OPTIONAL: Z.ai omits it on a bucket whose `percentage` is
 * 0, because a window that rolled over unused has no reset scheduled. Treat an
 * absent one as unknown rather than failing the parse — requiring it threw away
 * the whole reading (both windows) the moment the 5-hour window went idle.
 * `percentage` itself stays mandatory; without it the bucket says nothing.
 */
export function parseZaiQuota(json: string): Quota | null {
	try {
		const limits = JSON.parse(json)?.data?.limits;
		if (!Array.isArray(limits)) return null;
		const bucket = (unit: number) =>
			limits.find((l: { type?: string; unit?: number }) => l?.type === "TOKENS_LIMIT" && l?.unit === unit);
		const interval = bucket(ZAI_INTERVAL_UNIT);
		const weekly = bucket(ZAI_WEEKLY_UNIT);
		if (!interval || !weekly) return null;
		const ip = finiteNumber(interval.percentage);
		const wp = finiteNumber(weekly.percentage);
		if (ip === null || wp === null) return null;
		// absent/garbage nextResetTime -> null (unknown), not a parse failure
		return {
			kind: "windows",
			windows: [
				{ remainingPct: 100 - ip, endMs: finiteNumber(interval.nextResetTime) },
				{ remainingPct: 100 - wp, endMs: finiteNumber(weekly.nextResetTime) },
			],
		};
	} catch {
		return null;
	}
}

/**
 * Parse `GET chatgpt.com/backend-api/codex/usage`; null on any fault.
 *
 * Codex reports percent CONSUMED (`used_percent`) where the gauge stores
 * REMAINING — flipped with `100 -`, like Z.ai. `reset_at` is epoch SECONDS
 * where MiniMax/Z.ai use milliseconds; unconverted it renders a ~55-year countdown.
 *
 * `reset_at` is OPTIONAL: no captured payload covers a fresh/idle window, and
 * requiring an ignorable field is exactly the mistake that broke the Z.ai
 * parser when its 5-hour window went idle. `used_percent` stays mandatory on
 * `primary_window` (a window without it says nothing); a malformed
 * `secondary_window` is dropped rather than failing the whole reading. The
 * Plus plan currently sends `secondary_window: null` — a single weekly window.
 * `credits`, `spend_control`, `plan_type` etc. are tolerated and ignored.
 */
export function parseCodexUsage(json: string): Quota | null {
	try {
		const rl = JSON.parse(json)?.rate_limit;
		if (!rl || typeof rl !== "object") return null;
		const window = (w: unknown): QuotaWindow | null => {
			if (!w || typeof w !== "object") return null;
			const used = finiteNumber((w as { used_percent?: unknown }).used_percent);
			if (used === null) return null;
			const resetSec = finiteNumber((w as { reset_at?: unknown }).reset_at);
			return { remainingPct: 100 - used, endMs: resetSec === null ? null : resetSec * 1000 };
		};
		const primary = window(rl.primary_window);
		if (!primary) return null;
		const secondary = window(rl.secondary_window);
		return { kind: "windows", windows: secondary ? [primary, secondary] : [primary] };
	} catch {
		return null;
	}
}

/**
 * Parse `GET /user/balance`; null on any fault.
 *
 * DeepSeek is credit-based: there is no percent window and no reset time —
 * just a remaining balance per currency, with `total_balance` as a STRING
 * (verified live 2026-08-04: `"4.28"`); a numeric `total_balance` is also
 * accepted so an API drift to JSON numbers cannot blind the gauge.
 * `is_available: false` is NOT a parse fault: it means the account is out
 * of credit, which renders as the parsed amount (typically `$0.00`) — a
 * real state, not a fetch failure.
 * Multiple `balance_infos` entries (multi-currency) are kept in order.
 */
export function parseDeepseekBalance(json: string): Quota | null {
	try {
		const infos = JSON.parse(json)?.balance_infos;
		if (!Array.isArray(infos) || infos.length === 0) return null;
		const balances: CreditBalance[] = [];
		for (const info of infos) {
			const currency = info?.currency;
			const raw = info?.total_balance;
			const amount =
				typeof raw === "number"
					? raw
					: typeof raw === "string" && raw.trim().length > 0
						? Number(raw)
						: NaN;
			if (typeof currency !== "string" || currency.length === 0 || !Number.isFinite(amount)) return null;
			balances.push({ currency, amount });
		}
		return { kind: "credit", balances };
	} catch {
		return null;
	}
}

/** The zai API key from pi's auth store — see `readAuthKey`. */
export function readZaiKey(env: NodeJS.ProcessEnv, readFile: (path: string) => string): string | null {
	return readAuthKey(env, readFile, "zai");
}

/** No deepseek credential in auth.json — raised by the dispatcher before any HTTP call. */
export const DEEPSEEK_NO_KEY: QuotaFetch = { kind: "fatal", full: "deepseek key missing", compact: "no key" };

/** The deepseek API key from pi's auth store — see `readAuthKey`. */
export function readDeepseekKey(env: NodeJS.ProcessEnv, readFile: (path: string) => string): string | null {
	return readAuthKey(env, readFile, "deepseek");
}

/** Classify a deepseek balance HTTP attempt — see `classifyProviderFetch`. */
export function readDeepseekFetch(status: number | null, body: string): QuotaFetch {
	return classifyProviderFetch(status, body, parseDeepseekBalance, { full: "deepseek auth failed", compact: "deepseek auth" });
}

/** No usable openai-codex credential in pi's auth store — fix: `pi /login`. */
export const CODEX_NO_LOGIN: QuotaFetch = { kind: "fatal", full: "codex login missing", compact: "no login" };

/**
 * The stored access token's `expires` stamp has passed. Distinct from
 * "missing" because the fix differs: pi refreshes and persists the token on
 * the next codex turn, and the 60s poll then picks it up — no /login needed.
 * (The token lives ~10 days, so this takes >10 idle days to reach.)
 */
export const CODEX_TOKEN_EXPIRED: QuotaFetch = { kind: "fatal", full: "codex token expired", compact: "codex auth" };

export type CodexCredential =
	| { kind: "ok"; access: string; accountId: string | null }
	| { kind: "fatal"; full: string; compact: string };

/**
 * The openai-codex oauth entry from pi's own credential store — same file and
 * conventions as `readZaiKey`, plus an expiry check against the entry's
 * `expires` epoch-ms stamp. `accountId` absent is tolerated (header omitted)
 * rather than fatal — requiring a field the endpoint may not need would be
 * another unsampled-state assumption.
 */
export function readCodexToken(
	env: NodeJS.ProcessEnv,
	readFile: (path: string) => string,
	nowMs: number,
): CodexCredential {
	const dir = authDir(env);
	if (!dir) return CODEX_NO_LOGIN;
	try {
		const entry = JSON.parse(readFile(`${dir}/auth.json`))?.["openai-codex"];
		const access = entry?.access;
		if (typeof access !== "string" || access.length === 0) return CODEX_NO_LOGIN;
		if (typeof entry.expires === "number" && entry.expires <= nowMs) return CODEX_TOKEN_EXPIRED;
		const accountId = typeof entry.accountId === "string" && entry.accountId.length > 0 ? entry.accountId : null;
		return { kind: "ok", access, accountId };
	} catch {
		return CODEX_NO_LOGIN;
	}
}

/**
 * Honest UA, live-verified 2026-07-29. Cloudflare's challenge decision
 * involves both the bearer token's shape and the UA: with a valid token,
 * curl's DEFAULT `curl/8.x` UA is 403-challenged while this UA (and codex's
 * own) passes; with a malformed non-JWT bearer, every UA is challenged.
 * The header is therefore mandatory, not decorative — but not the sole
 * trigger either.
 */
export const CODEX_UA = "pi-statusline/1.0";

/** The usage endpoint rejected pi's token — fix: `pi /login`. */
export const CODEX_AUTH_FAILED: QuotaFetch = { kind: "fatal", full: "codex auth failed", compact: "codex auth" };

/** curl is not on PATH — the codex quota fetcher cannot run without it. */
export const CURL_MISSING: QuotaFetch = { kind: "fatal", full: "curl missing", compact: "no curl" };

/**
 * curl config document (fed via `-K -` on stdin) carrying the auth headers,
 * so the credential never appears in argv, /proc environment, or a file on
 * disk. Null when a value could break out of curl's double-quoted config
 * syntax — legitimate JWTs and UUIDs are base64url/hex and never contain `"`,
 * `\`, or newlines, so such input is a malformed credential to refuse, not a
 * quoting problem to solve.
 */
export function curlConfig(access: string, accountId: string | null): string | null {
	const bad = /["\\\r\n]/;
	if (bad.test(access) || (accountId !== null && bad.test(accountId))) return null;
	const lines = [
		`header = "Authorization: Bearer ${access}"`,
		...(accountId !== null ? [`header = "chatgpt-account-id: ${accountId}"`] : []),
		`header = "User-Agent: ${CODEX_UA}"`,
		`header = "Accept: application/json"`,
	];
	return lines.join("\n") + "\n";
}

const CURL_STATUS_TRAILER = "\n__CODEX_STATUS__:";

/**
 * Split curl stdout into body + the `-w` status trailer. A missing or
 * unparseable trailer yields `status: null` (curl died mid-transfer) — the
 * caller classifies that as transient. `lastIndexOf` so a body that happens
 * to embed the marker text cannot spoof the status.
 */
export function splitCurlOutput(stdout: string): { status: number | null; body: string } {
	const idx = stdout.lastIndexOf(CURL_STATUS_TRAILER);
	if (idx === -1) return { status: null, body: stdout };
	const status = parseInt(stdout.slice(idx + CURL_STATUS_TRAILER.length), 10);
	return { status: Number.isFinite(status) ? status : null, body: stdout.slice(0, idx) };
}

/**
 * Classify a codex usage HTTP attempt. The 403 fork: a real API 403 carries a
 * JSON body ("auth failed" — actionable via `pi /login`); Cloudflare's
 * challenge page is HTML and NOT user-actionable, so it degrades to transient
 * (`~`-stale cache) rather than a false "logged out". The JSON test is
 * JSON.parse, the same discriminator the parser applies anyway.
 */
export function readCodexFetch(status: number | null, body: string): QuotaFetch {
	if (status === 401) return CODEX_AUTH_FAILED;
	if (status === 403) {
		try {
			JSON.parse(body);
			return CODEX_AUTH_FAILED;
		} catch {
			return { kind: "transient" };
		}
	}
	if (status !== 200) return { kind: "transient" };
	const quota = parseCodexUsage(body);
	return quota ? { kind: "ok", quota } : { kind: "transient" };
}

export interface TokenStats {
	input: number;
	output: number;
	cacheRead: number;
	cacheWrite: number;
	hitRate: number | null;
}

export function sumTokenStats(
	usages: { input: number; output: number; cacheRead: number; cacheWrite: number }[],
): TokenStats {
	const t: TokenStats = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, hitRate: null };
	for (const u of usages) {
		t.input += u.input;
		t.output += u.output;
		t.cacheRead += u.cacheRead;
		t.cacheWrite += u.cacheWrite;
	}
	// Cumulative over the whole session, not the last message's ratio — a
	// trailing zero-prompt message must not null out an established rate.
	const prompt = t.input + t.cacheRead + t.cacheWrite;
	t.hitRate = prompt > 0 ? (t.cacheRead / prompt) * 100 : null;
	return t;
}

export function buildStatsLine(s: TokenStats, turn: TokenStats | null = null, compact = false): string {
	const parts = [`↑${formatTokens(s.input, compact)}`];
	if (s.output) parts.push(`↓${formatTokens(s.output, compact)}`);
	if (s.cacheRead) parts.push(`R${formatTokens(s.cacheRead, compact)}`);
	if (s.cacheWrite) parts.push(`W${formatTokens(s.cacheWrite, compact)}`);
	if ((s.cacheRead > 0 || s.cacheWrite > 0) && s.hitRate !== null) {
		parts.push(`CH${compact ? Math.round(s.hitRate) : s.hitRate.toFixed(1)}%`);
	}
	if (turn && turn.hitRate !== null) {
		parts.push(compact ? `T${Math.round(turn.hitRate)}%` : `(turn ${turn.hitRate.toFixed(1)}%)`);
	}
	return parts.join(" ");
}

/** ccstatusline git-branch DEFAULT_SYMBOL (U+2387). */
export const BRANCH_SYMBOL = "⎇";

export interface Snapshot {
	branch: string | null;
	changes: { added: number; removed: number } | null;
	model: string;
	effort: string;
	contextTokens: number | null;
	contextWindow: number | null;
	quota: QuotaState;
	now: number;
}

export interface Token {
	text: string;
	color: ThemeColor | null;
}

const sep = (text: string): Token => ({ text, color: COLORS.sep });

export function buildGroups(s: Snapshot): {
	leftFull: Token[];
	leftCompact: Token[];
	rightFull: Token[];
	rightCompact: Token[];
} {
	const left = (compact: boolean): Token[] => {
		const out: Token[] = [];
		if (s.branch) out.push({ text: `${BRANCH_SYMBOL} ${s.branch}`, color: COLORS.branch });
		if (s.changes) {
			if (out.length) out.push(sep(" "));
			out.push({ text: `(+${s.changes.added},-${s.changes.removed})`, color: COLORS.changes });
		}
		// group boundary
		if (out.length) out.push(sep(compact ? "|" : " | "));
		out.push({ text: s.model, color: COLORS.model });
		out.push(sep(compact ? "," : ", "));
		out.push({ text: s.effort, color: COLORS.effort });
		if (s.contextTokens != null) {
			out.push(sep(compact ? "-" : " - "));
			const ctxText =
				s.contextWindow && s.contextWindow > 0
					? `${formatTokens(s.contextTokens, compact)}/${formatTokens(s.contextWindow, compact)}`
					: formatTokens(s.contextTokens, compact);
			out.push({ text: ctxText, color: COLORS.context });
		}
		return out;
	};
	const right = (compact: boolean): Token[] => {
		const st = s.quota;
		if (st.kind === "none") return [];
		if (st.kind === "unavailable") return [{ text: compact ? st.compact : st.full, color: COLORS.unavailable }];
		const q = st.quota;
		// A credit balance has no reset time, so it can never trip the
		// expiry downgrade — only windows can go stale by the clock.
		const stale =
			st.kind === "stale" ||
			(q.kind === "windows" && q.windows.some((w) => w.endMs !== null && s.now > w.endMs));
		if (q.kind === "credit") {
			const balances: Token[] = q.balances.flatMap((b, i) =>
				i > 0
					? [sep(compact ? "|" : " | "), { text: formatCredit(b), color: COLORS.usage }]
					: [{ text: formatCredit(b), color: COLORS.usage }],
			);
			return stale ? [{ text: "~", color: COLORS.stale }, ...balances] : balances;
		}
		// A window with no known reset renders its percentage and drops the
		// countdown — the gauge is still true, only the timer is unknown.
		const window = (w: QuotaWindow): Token[] =>
			w.endMs === null
				? [{ text: formatUsage(w.remainingPct, compact), color: COLORS.usage }]
				: [
						{ text: formatUsage(w.remainingPct, compact), color: COLORS.usage },
						sep(" "),
						{ text: compactDuration(w.endMs - s.now), color: COLORS.resetTimer },
					];
		const gauges: Token[] = q.windows.flatMap((w, i) => (i > 0 ? [sep(compact ? "|" : " | "), ...window(w)] : window(w)));
		return stale ? [{ text: "~", color: COLORS.stale }, ...gauges] : gauges;
	};
	return { leftFull: left(false), leftCompact: left(true), rightFull: right(false), rightCompact: right(true) };
}

const plainWidth = (toks: Token[], measure: (s: string) => number): number => measure(toks.map((t) => t.text).join(""));

export function layout(
	g: { leftFull: Token[]; leftCompact: Token[]; rightFull: Token[]; rightCompact: Token[] },
	width: number,
	measure: (s: string) => number,
	truncate: (s: string, w: number) => string,
	paint: Painter,
): string[] {
	const paintTokens = (toks: Token[]): string => toks.map((t) => paint(t.color, t.text)).join("");
	// One justified line if the groups + a >=1 space gap fit; null otherwise.
	// An empty group renders the other group with no padding.
	const oneLine = (l: Token[], r: Token[]): string | null => {
		if (r.length === 0) return plainWidth(l, measure) <= width ? paintTokens(l) : null;
		if (l.length === 0) return plainWidth(r, measure) <= width ? paintTokens(r) : null;
		const gap = width - plainWidth(l, measure) - plainWidth(r, measure);
		return gap < 1 ? null : paintTokens(l) + " ".repeat(gap) + paintTokens(r);
	};
	const full = oneLine(g.leftFull, g.rightFull);
	if (full !== null) return [full];
	const compact = oneLine(g.leftCompact, g.rightCompact);
	if (compact !== null) return [compact];
	// Wrap: each group on its own line — full form if it fits, else compact,
	// else truncate (only at widths narrower than a single group).
	const line = (fullToks: Token[], compactToks: Token[]): string => {
		if (plainWidth(fullToks, measure) <= width) return paintTokens(fullToks);
		if (plainWidth(compactToks, measure) <= width) return paintTokens(compactToks);
		return truncate(paintTokens(compactToks), width);
	};
	return [line(g.leftFull, g.leftCompact), line(g.rightFull, g.rightCompact)].filter((s) => s !== "");
}

/**
 * Monotonic generation guard for superseding in-flight async work.
 *
 * `begin()` starts a new generation and returns its token; `isCurrent(token)`
 * reports whether that generation is still the latest. A result whose token is
 * no longer current must be discarded — it belongs to a request that a newer
 * one has superseded. Used so a slow quota fetch from a provider the session
 * has since switched away from cannot overwrite the current provider's state.
 */
export function makeGenerationGuard(): { begin: () => number; isCurrent: (token: number) => boolean } {
	let generation = 0;
	return {
		begin: () => ++generation,
		isCurrent: (token: number) => token === generation,
	};
}

const POLL_MS = 60_000; // quota refresh
const TICK_MS = 30_000; // liveness re-render so timers count down while idle
const QUOTA_URL = "https://api.z.ai/api/monitor/usage/quota/limit";
const MINIMAX_QUOTA_URL = "https://www.minimax.io/v1/token_plan/remains";
const FETCH_TIMEOUT_MS = 8_000;
const CODEX_USAGE_URL = "https://chatgpt.com/backend-api/codex/usage";
const DEEPSEEK_BALANCE_URL = "https://api.deepseek.com/user/balance";
const CURL_MAX_TIME_S = 8; // curl-enforced transfer deadline
const CURL_KILL_MS = 10_000; // belt to --max-time's suspenders: hard kill a wedged child

/**
 * URL + auth-header shape per key-authed quota endpoint. Pure and exported so
 * the header contract is unit-testable; the default export's shared fetcher
 * consumes it. All three are GETs with no body — no Content-Type (the old
 * per-provider fetchers sent one out of cargo-culting, not need).
 */
export interface QuotaHttpSource {
	url: string;
	buildHeaders: (key: string) => Record<string, string>;
}

export const QUOTA_HTTP: Record<"minimax" | "zai" | "deepseek", QuotaHttpSource> = {
	minimax: { url: MINIMAX_QUOTA_URL, buildHeaders: (key) => ({ Authorization: `Bearer ${key}` }) },
	zai: { url: QUOTA_URL, buildHeaders: (key) => ({ Authorization: key, "Accept-Language": "en-US,en" }) },
	deepseek: { url: DEEPSEEK_BALANCE_URL, buildHeaders: (key) => ({ Authorization: `Bearer ${key}` }) },
};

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
	const { readFileSync } = await import("node:fs");
	const { spawn } = await import("node:child_process");
	let thinkingLevel = "";
	let quotaState: QuotaState = { kind: "none" };
	const quotaGuard = makeGenerationGuard();
	let provider: string | undefined;
	let requestRender: (() => void) | null = null;
	let changes: { added: number; removed: number } | null = null;
	let tokenStats: TokenStats = sumTokenStats([]);
	let turnUsages: Usage[] = [];
	let turnStats: TokenStats | null = null;

	pi.on("thinking_level_select", async (event) => {
		thinkingLevel = event.level;
	});

	pi.on("model_select", async (event) => {
		const next = event.model?.provider;
		if (next === provider) return; // same provider, keep the cached gauges
		provider = next;
		// Drop the previous provider's numbers immediately rather than letting
		// them ride until the next poll — and stop a first-fetch failure on the
		// new provider from falling back to the old provider's cache.
		quotaState = { kind: "none" };
		await refreshQuota();
		requestRender?.();
	});

	pi.on("message_start", async (event) => {
		if (event.message.role === "user") {
			turnUsages = [];
			turnStats = null;
		}
	});

	// Shared key-authed quota fetcher: read key -> GET -> classify. Every fault
	// (missing key, throw, timeout) resolves into a QuotaFetch variant; the
	// throw path classifies (null, "") exactly like the old per-provider copies.
	const fetchProviderQuota = async (
		source: QuotaHttpSource,
		readKey: (env: NodeJS.ProcessEnv, readFile: (p: string) => string) => string | null,
		noKey: QuotaFetch,
		classify: (status: number | null, body: string) => QuotaFetch,
	): Promise<QuotaFetch> => {
		const key = readKey(process.env, (p) => readFileSync(p, "utf8"));
		if (!key) return noKey;
		try {
			const res = await fetch(source.url, {
				headers: source.buildHeaders(key),
				signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
			});
			return classify(res.status, await res.text());
		} catch {
			return classify(null, "");
		}
	};

	const fetchMinimax = () => fetchProviderQuota(QUOTA_HTTP.minimax, readMinimaxKey, MINIMAX_NO_KEY, readMinimaxFetch);
	const fetchZai = () => fetchProviderQuota(QUOTA_HTTP.zai, readZaiKey, ZAI_NO_KEY, readZaiFetch);
	const fetchDeepseek = () => fetchProviderQuota(QUOTA_HTTP.deepseek, readDeepseekKey, DEEPSEEK_NO_KEY, readDeepseekFetch);

	// Codex usage rides a curl child process because Cloudflare accepts curl's
	// TLS fingerprint but hard-challenges Node fetch/undici (verified
	// 2026-07-29; see the design doc). The auth headers travel as a curl
	// config document over STDIN (-K -): never argv, never env, never disk.
	// Resolves a QuotaFetch on every path — a double resolve (error + close)
	// is harmless, the promise keeps the first.
	const fetchCodex = (): Promise<QuotaFetch> =>
		new Promise((resolve) => {
			const cred = readCodexToken(process.env, (p) => readFileSync(p, "utf8"), Date.now());
			if (cred.kind === "fatal") return resolve(cred);
			const cfg = curlConfig(cred.access, cred.accountId);
			if (cfg === null) return resolve(CODEX_NO_LOGIN);
			let child: ReturnType<typeof spawn>;
			try {
				child = spawn(
					"curl",
					["-sS", "-K", "-", "--max-time", String(CURL_MAX_TIME_S), "-w", `${CURL_STATUS_TRAILER}%{http_code}`, CODEX_USAGE_URL],
					{ stdio: ["pipe", "pipe", "ignore"] },
				);
			} catch {
				return resolve({ kind: "transient" });
			}
			let out = "";
			const timer = setTimeout(() => child.kill("SIGKILL"), CURL_KILL_MS);
			child.on("error", (err: NodeJS.ErrnoException) => {
				clearTimeout(timer);
				resolve(err?.code === "ENOENT" ? CURL_MISSING : { kind: "transient" });
			});
			child.stdout?.on("data", (d: Buffer) => (out += d.toString()));
			child.on("close", (code: number | null) => {
				clearTimeout(timer);
				if (code !== 0) return resolve({ kind: "transient" });
				const { status, body } = splitCurlOutput(out);
				resolve(readCodexFetch(status, body));
			});
			child.stdin?.on("error", () => {}); // EPIPE if curl exits early must not throw
			child.stdin?.write(cfg);
			child.stdin?.end();
		});

	// Never throws: every fault resolves into a QuotaFetch variant. `fetchMinimax`
	// and `fetchZai` are already guarded internally, but an unexpected rejection
	// from either is caught right here at the single fold site, rather than
	// duplicated into both fetchers, and folded in as `transient` exactly like a
	// timeout. This matters because `session_start` awaits this via
	// `Promise.all`: an uncaught rejection here would throw out of that handler
	// and `ctx.ui.setFooter` would never run, losing the whole footer for the
	// session — a strict downgrade from `main`, which merely left the gauges
	// blank on the same fault.
	//
	// Guarded by `quotaGuard` so a slow response from a provider that has since
	// been switched away from (or polled again) cannot land and clobber newer
	// state. A plain `provider` comparison would miss a rapid A -> B -> A
	// switch, where `provider` returns to its original value but the in-flight
	// A result is still stale — see `makeGenerationGuard`.
	const refreshQuota = async () => {
		const token = quotaGuard.begin();
		const p = provider;
		if (p !== "minimax" && p !== "zai" && p !== "openai-codex" && p !== "deepseek") {
			quotaState = { kind: "none" };
			return;
		}
		const fetched = await (p === "minimax" ? fetchMinimax() : p === "zai" ? fetchZai() : p === "deepseek" ? fetchDeepseek() : fetchCodex()).catch(
			(): QuotaFetch => ({ kind: "transient" }),
		);
		if (!quotaGuard.isCurrent(token)) return; // superseded while in flight
		quotaState = applyFetch(quotaState, fetched);
	};

	const refreshChanges = async () => {
		try {
			const res = await pi.exec("git", ["diff", "HEAD", "--numstat"], { timeout: 3_000 });
			changes = res.code === 0 ? parseNumstat(res.stdout) : null;
		} catch {
			changes = null;
		}
	};

	// Sums token usage from all assistant messages on the ACTIVE branch. No
	// exec/IO involved — reads the in-memory session tree — so no try/catch
	// needed; a missing/empty session simply yields an all-zero TokenStats.
	//
	// getBranch(), not getEntries(): getEntries() is the append-only full log
	// and never shrinks — a rewind only moves the leaf pointer via branch(),
	// so after a rewind getEntries() still includes the discarded branch's
	// assistant messages and would render a session total that is too high.
	// getBranch() walks from the current leaf to root, which is exactly the
	// active branch. Not buildContextEntries() either: that is compaction-
	// aware and would drop pre-compaction messages, undercounting a
	// cumulative token gauge whose tokens were genuinely spent.
	const refreshTokenStats = (ctx: ExtensionContext) => {
		const usages = ctx.sessionManager
			.getBranch()
			.filter((e): e is SessionMessageEntry & { message: AssistantMessage } => e.type === "message" && e.message.role === "assistant")
			.map((e) => e.message.usage);
		tokenStats = sumTokenStats(usages);
	};

	pi.on("session_start", async (_event, ctx) => {
		turnUsages = [];
		turnStats = null;
		thinkingLevel = pi.getThinkingLevel();
		provider = ctx.model?.provider;
		await Promise.all([refreshQuota(), refreshChanges()]);
		refreshTokenStats(ctx);

		ctx.ui.setFooter((tui, theme, footerData) => {
			// The one place the live theme is available. Every colour below is a
			// semantic slot resolved here, so a `/theme` switch repaints the bar.
			const paint: Painter = (color, text) => (color === null ? text : theme.fg(color, text));
			const mine = () => tui.requestRender();
			requestRender = mine;
			const unsubBranch = footerData.onBranchChange(() => {
				void refreshChanges();
				tui.requestRender();
			});
			const poll = setInterval(() => void refreshQuota().then(() => tui.requestRender()).catch(() => {}), POLL_MS);
			const tick = setInterval(() => {
				try {
					tui.requestRender();
				} catch {
					// Swallow the same way poll's promise chain does: a throw inside
					// a setInterval callback is an unhandled exception, and this
					// fires on the LIVE footer, not only a stale one.
				}
			}, TICK_MS);
			return {
				dispose() {
					unsubBranch();
					clearInterval(poll);
					clearInterval(tick);
					// Only release the handle THIS footer installed. On the
					// installed pi (verified against pi-coding-agent 0.84.0),
					// setExtensionFooter disposes the old footer BEFORE invoking
					// the new factory, so "old footer torn down after a new one
					// mounted" has no code path here — this guard is
					// defence-in-depth against a host that reorders, not a fix
					// for observed behaviour.
					if (requestRender === mine) requestRender = null;
				},
				invalidate() {},
				render(width: number): string[] {
					const usage = ctx.getContextUsage();
					const snap: Snapshot = {
						branch: footerData.getGitBranch(),
						changes,
						model: prettyModel(ctx.model),
						effort: thinkingLevel,
						contextTokens: usage?.tokens ?? null,
						contextWindow: usage?.contextWindow ?? null,
						quota: quotaState,
						now: Date.now(),
					};
					const inner = Math.max(0, width - 2);
					const mainLines = layout(buildGroups(snap), inner, visibleWidth, truncateToWidth, paint);
					const pad = (s: string) => ` ${s} `;
					if (tokenStats.input === 0 && tokenStats.cacheRead === 0 && tokenStats.output === 0 && tokenStats.cacheWrite === 0) {
						return mainLines.map(pad);
					}
					let statsText = buildStatsLine(tokenStats, turnStats);
					if (visibleWidth(statsText) > inner) statsText = buildStatsLine(tokenStats, turnStats, true);
					if (visibleWidth(statsText) > inner) statsText = truncateToWidth(statsText, inner);
					return [...mainLines, paint(COLORS.stats, statsText)].map(pad);
				},
			};
		});
	});

	pi.on("turn_end", async (event, ctx) => {
		await refreshChanges();
		refreshTokenStats(ctx);
		const usage = event.message?.usage;
		if (usage) turnUsages.push(usage);
		turnStats = sumTokenStats(turnUsages);
	});

	// pi fires session_tree only from /tree navigation — rewind, undo, and
	// branch-summary (verified against pi-coding-agent 0.83.0, re-verified on
	// the installed 0.84.0: one emission site, inside navigateTree). Subagent
	// dispatch does NOT fire it — pi/docs/FIELD-TEST-REPORT-I.md's I-1 bullet
	// once claimed otherwise and now carries the correction and its evidence.
	// That matters here: the unconditional reset below is only safe because
	// this event cannot arrive mid-turn and discard usage the current turn
	// legitimately accumulated. Neither message_start nor session_start fires
	// alongside it, so without this handler both stats variables keep
	// describing a turn/session state a rewind just discarded. A rewound turn
	// has no accumulated usage, exactly as session_start treats a fresh
	// session; the session total is re-derived from the CURRENT entries via
	// refreshTokenStats rather than duplicating its filtering logic here.
	pi.on("session_tree", async (_event, ctx) => {
		turnUsages = [];
		turnStats = null;
		refreshTokenStats(ctx);
	});
}
