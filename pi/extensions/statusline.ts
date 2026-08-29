/**
 * ai-stack — statusline extension (pi adapter)
 *
 * A ccstatusline-faithful, responsive footer for the pi harness. Reproduces the
 * user's ccstatusline segments (git branch/changes, model, thinking effort,
 * context length), painted in pi's own theme slots so the bar shares one palette
 * with the widgets stacked above it (see COLORS), plus provider-aware
 * usage quotas that follow the active model: Codex Plus plan usage via a
 * `curl` poll of the usage endpoint on an `openai-codex` model, DeepSeek
 * credit balance via HTTP on a `deepseek` model, Ollama Cloud session/weekly
 * usage via HTTP on an `ollama-cloud` model (that endpoint ships no reset
 * stamps, so the countdowns are computed from Ollama's fixed global
 * boundaries — a 5h grid counted from the epoch, and Monday 00:00 UTC),
 * and no right-hand group on any other provider. All quota sources share
 * one 120s poll (POLL_MS).
 * Single line, left/right justified; degrades full -> compact -> two lines as
 * the terminal narrows, never dropping a segment. The stats row shows session
 * token totals plus the cache-hit rate as a session average and per current
 * turn (CH … (turn …)). When a `belowEditor` widget is mounted directly above
 * the bar — pi gives that container no spacer of its own — the bar opens a
 * blank line over itself so the two do not touch (see `hasWidgetAbove`).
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
 *
 * harness-bound: paints pi's footer through its statusline extension point
 * and theme slots, so the bar shares one palette with the rest of the harness.
 */
import type {
	ExtensionAPI,
	ExtensionContext,
	SessionMessageEntry,
	ThemeColor,
} from "@earendil-works/pi-coding-agent";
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

/**
 * Usage percent REMAINING. A provider that reports percent CONSUMED is
 * inverted at the reader boundary — its parser applies the `100 -` before the
 * value ever reaches a `QuotaWindow` (see `parseCodexUsage`) — so this only
 * ever formats a remaining figure. Full "66.0%", compact "66%".
 */
export function formatUsage(remainingPercent: number, compact = false): string {
	return compact
		? `${Math.round(remainingPercent)}%`
		: `${remainingPercent.toFixed(1)}%`;
}

/** Currency symbol for the codes DeepSeek reports; anything else renders its raw code. */
const CURRENCY_SYMBOLS: Record<string, string> = {
	USD: "$",
	CNY: "¥",
	EUR: "€",
	GBP: "£",
};

/** Dollar amount: $4.28, ¥30.00; unknown currencies render `JPY 500.00`. */
export function formatCredit(b: CreditBalance): string {
	const symbol = CURRENCY_SYMBOLS[b.currency] ?? `${b.currency} `;
	return `${symbol}${b.amount.toFixed(2)}`;
}

/** Display model name: name, else id without provider prefix, else "no model". */
export function prettyModel(
	model: { id?: string; name?: string } | undefined,
): string {
	if (model?.name) return model.name;
	if (model?.id) return model.id.split("/").pop() as string;
	return "no model";
}

/** Sum git diff --numstat output. Binary rows ("-") count as 0. */
export function parseNumstat(stdout: string): {
	added: number;
	removed: number;
} {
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
 * `endMs` is nullable because the provider payload may carry no reset stamp:
 * `parseCodexUsage` treats `reset_at` as OPTIONAL and yields `endMs: null`
 * when it is absent or non-numeric. A null means "reset time unknown", not
 * "expired": the renderer drops that countdown and keeps the percentage.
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
 *   (Codex).
 * - `credit` — one or more dollar-amount balances (DeepSeek).
 * The renderer switches on `kind`; `QuotaState`, `QuotaFetch` and
 * `applyFetch` carry it opaquely.
 */
export type Quota =
	| { kind: "windows"; windows: QuotaWindow[] }
	| { kind: "credit"; balances: CreditBalance[] };

/** One quota-refresh attempt, classified. `fatal` will not fix itself. */
export type QuotaFetch =
	| { kind: "ok"; quota: Quota }
	| { kind: "fatal"; full: string; compact: string }
	| { kind: "transient" };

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
export function readAuthKey(
	env: NodeJS.ProcessEnv,
	readFile: (path: string) => string,
	provider: string,
): string | null {
	const dir = authDir(env);
	if (!dir) return null;
	try {
		const key = JSON.parse(readFile(`${dir}/auth.json`))?.[provider]?.key;
		return typeof key === "string" && key.length > 0 ? key : null;
	} catch {
		return null;
	}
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
	if (status === 401 || status === 403)
		return {
			kind: "fatal",
			full: authFailed.full,
			compact: authFailed.compact,
		};
	if (status !== 200) return { kind: "transient" };
	const quota = parse(body);
	return quota ? { kind: "ok", quota } : { kind: "transient" };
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
	if (next.kind === "fatal")
		return { kind: "unavailable", full: next.full, compact: next.compact };
	if (prev.kind === "ok" || prev.kind === "stale")
		return { kind: "stale", quota: prev.quota };
	return { kind: "unavailable", full: "quota unavailable", compact: "quota ?" };
}

/** Finite number or null — string digits must NOT slip through arithmetic. */
function finiteNumber(v: unknown): number | null {
	return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/**
 * Parse `GET chatgpt.com/backend-api/codex/usage`; null on any fault.
 *
 * Codex reports percent CONSUMED (`used_percent`) where the gauge stores
 * REMAINING — flipped with `100 -`. `reset_at` is epoch SECONDS where
 * `QuotaWindow.endMs` is epoch MILLISECONDS; left unconverted the stamp is
 * short by a factor of 1000 — a ~55-year error — which lands every reset far
 * in the past, so `buildGroups` marks the window permanently stale and
 * `compactDuration` clamps its countdown to "0m". The `* 1000` below is
 * load-bearing.
 *
 * `reset_at` is OPTIONAL: no captured payload covers a fresh/idle window, and
 * a field the provider may legitimately omit must never be required — doing so
 * throws away an otherwise-valid reading the moment that state occurs.
 * `used_percent` stays mandatory on `primary_window` (a window without it
 * says nothing); a malformed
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
			return {
				remainingPct: 100 - used,
				endMs: resetSec === null ? null : resetSec * 1000,
			};
		};
		const primary = window(rl.primary_window);
		if (!primary) return null;
		const secondary = window(rl.secondary_window);
		return {
			kind: "windows",
			windows: secondary ? [primary, secondary] : [primary],
		};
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
			if (
				typeof currency !== "string" ||
				currency.length === 0 ||
				!Number.isFinite(amount)
			)
				return null;
			balances.push({ currency, amount });
		}
		return { kind: "credit", balances };
	} catch {
		return null;
	}
}

/** Ollama's session window: a fixed 5-hour grid counted from the Unix epoch. */
const SESSION_WINDOW_MS = 18_000_000;
/** Ollama's weekly window: 7 days anchored to Monday 00:00 UTC. */
const WEEKLY_WINDOW_MS = 604_800_000;
/**
 * The Unix epoch (1970-01-01) fell on a THURSDAY, so a bare
 * `now % WEEKLY_WINDOW_MS` anchors the week to Thursday. Shifting by four days
 * moves the anchor to Monday, which is where Ollama resets.
 */
const WEEKLY_ANCHOR_MS = 345_600_000;

/**
 * Next Ollama session reset, epoch ms.
 *
 * Ollama's session quota is a FIXED GLOBAL 5-hour bucket, identical for every
 * account — not a rolling window anchored at the account's first request. That
 * is what makes an honest countdown possible with no persisted state and no API
 * support: the boundary is a pure function of the clock, so a restart cannot
 * desynchronise it. Confirmed live 2026-08-29 by sampling `/api/usage` across a
 * predicted boundary (session usage 0.587 held for eleven minutes, then read 0
 * in the first sample after 09:00 UTC).
 *
 * The grid is counted from the EPOCH, not from UTC midnight. 24h is not
 * divisible by 5h, so the boundaries drift four hours per UTC day and land on
 * 00:00/05:00/10:00/15:00/20:00 only once every five days — so reading the rule
 * as fixed daily clock times is wrong on four days out of every five. The
 * `DRIFT` table in the tests pins this.
 *
 * A `nowMs` sitting exactly on a boundary yields a FULL window ahead rather
 * than zero — the window has just reset.
 */
export function nextSessionResetMs(nowMs: number): number {
	return nowMs + (SESSION_WINDOW_MS - (nowMs % SESSION_WINDOW_MS));
}

/**
 * Next Ollama weekly reset, epoch ms — every 7 days at Monday 00:00 UTC.
 *
 * 604800s is exactly seven days, so once the anchor is on a Monday it never
 * drifts. Assumes `nowMs` is at or after the 1970-01-05 anchor: below it the
 * shifted modulo goes negative and the answer lands a week late (still a Monday,
 * just the wrong one — `nextWeeklyResetMs(0)` gives 1970-01-12). Every real
 * clock is past the anchor, so this is a precondition, not a guard.
 */
export function nextWeeklyResetMs(nowMs: number): number {
	return (
		nowMs + (WEEKLY_WINDOW_MS - ((nowMs - WEEKLY_ANCHOR_MS) % WEEKLY_WINDOW_MS))
	);
}

/**
 * Parse `GET ollama.com/api/usage` as of `nowMs`; null on any fault.
 *
 * Ollama reports two windows as 0–1 fractions CONSUMED (`usage`), flipped to
 * percent REMAINING with `100 -`, like every windows provider. The fraction
 * carries three decimals (0.1 percentage-point resolution) and is stored
 * UNROUNDED — `formatUsage` decides the displayed precision, exactly as it does
 * for codex. Rounding here made every full-mode reading end in ".0". The clamp
 * stays: an API drift past 1.0 must not render a negative gauge.
 *
 * The endpoint exposes no reset timestamps (open feature request
 * ollama/ollama#15132), so `endMs` is COMPUTED from the fixed global boundaries
 * — see `nextSessionResetMs`. `nowMs` is a parameter rather than a `Date.now()`
 * call so this stays pure and testable under a frozen clock.
 *
 * Both windows are required: the endpoint has always sent the pair, and a
 * payload missing one is shape drift better caught as transient than
 * half-rendered. `models[]` request counts and the 4-week `activity` block are
 * tolerated and ignored — `activity.period` describes the billing period, not
 * either usage window.
 */
export function parseOllamaUsage(json: string, nowMs: number): Quota | null {
	try {
		const limits = JSON.parse(json)?.limits;
		if (!limits || typeof limits !== "object") return null;
		const window = (usage: unknown, endMs: number): QuotaWindow | null => {
			const used = finiteNumber(usage);
			if (used === null) return null;
			return {
				remainingPct: 100 - Math.min(Math.max(used * 100, 0), 100),
				endMs,
			};
		};
		const session = window(limits.session?.usage, nextSessionResetMs(nowMs));
		if (!session) return null;
		const weekly = window(limits.weekly?.usage, nextWeeklyResetMs(nowMs));
		if (!weekly) return null;
		return { kind: "windows", windows: [session, weekly] };
	} catch {
		return null;
	}
}

/** No ollama-cloud credential in auth.json — raised by the dispatcher before any HTTP call. */
export const OLLAMA_NO_KEY: QuotaFetch = {
	kind: "fatal",
	full: "ollama key missing",
	compact: "no key",
};

/** The ollama-cloud API key from pi's auth store — see `readAuthKey`. */
export function readOllamaKey(
	env: NodeJS.ProcessEnv,
	readFile: (path: string) => string,
): string | null {
	return readAuthKey(env, readFile, "ollama-cloud");
}

/**
 * Classify an ollama usage HTTP attempt as of `nowMs` — see
 * `classifyProviderFetch`. The clock is closed over rather than added to that
 * shared signature, which every other provider uses unchanged.
 */
export function readOllamaFetch(
	status: number | null,
	body: string,
	nowMs: number,
): QuotaFetch {
	return classifyProviderFetch(
		status,
		body,
		(j) => parseOllamaUsage(j, nowMs),
		{
			full: "ollama auth failed",
			compact: "ollama auth",
		},
	);
}

/** No deepseek credential in auth.json — raised by the dispatcher before any HTTP call. */
export const DEEPSEEK_NO_KEY: QuotaFetch = {
	kind: "fatal",
	full: "deepseek key missing",
	compact: "no key",
};

/** The deepseek API key from pi's auth store — see `readAuthKey`. */
export function readDeepseekKey(
	env: NodeJS.ProcessEnv,
	readFile: (path: string) => string,
): string | null {
	return readAuthKey(env, readFile, "deepseek");
}

/** Classify a deepseek balance HTTP attempt — see `classifyProviderFetch`. */
export function readDeepseekFetch(
	status: number | null,
	body: string,
): QuotaFetch {
	return classifyProviderFetch(status, body, parseDeepseekBalance, {
		full: "deepseek auth failed",
		compact: "deepseek auth",
	});
}

/** No usable openai-codex credential in pi's auth store — fix: `pi /login`. */
export const CODEX_NO_LOGIN: QuotaFetch = {
	kind: "fatal",
	full: "codex login missing",
	compact: "no login",
};

/**
 * The stored access token's `expires` stamp has passed. Distinct from
 * "missing" because the fix differs: pi refreshes and persists the token on
 * the next codex turn, and the 60s poll then picks it up — no /login needed.
 * (The token lives ~10 days, so this takes >10 idle days to reach.)
 */
export const CODEX_TOKEN_EXPIRED: QuotaFetch = {
	kind: "fatal",
	full: "codex token expired",
	compact: "codex auth",
};

export type CodexCredential =
	| { kind: "ok"; access: string; accountId: string | null }
	| { kind: "fatal"; full: string; compact: string };

/**
 * The openai-codex oauth entry from pi's own credential store — same file and
 * conventions as `readDeepseekKey`, plus an expiry check against the entry's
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
		if (typeof access !== "string" || access.length === 0)
			return CODEX_NO_LOGIN;
		if (typeof entry.expires === "number" && entry.expires <= nowMs)
			return CODEX_TOKEN_EXPIRED;
		const accountId =
			typeof entry.accountId === "string" && entry.accountId.length > 0
				? entry.accountId
				: null;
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
export const CODEX_AUTH_FAILED: QuotaFetch = {
	kind: "fatal",
	full: "codex auth failed",
	compact: "codex auth",
};

/** curl is not on PATH — the codex quota fetcher cannot run without it. */
export const CURL_MISSING: QuotaFetch = {
	kind: "fatal",
	full: "curl missing",
	compact: "no curl",
};

/**
 * curl config document (fed via `-K -` on stdin) carrying the auth headers,
 * so the credential never appears in argv, /proc environment, or a file on
 * disk. Null when a value could break out of curl's double-quoted config
 * syntax — legitimate JWTs and UUIDs are base64url/hex and never contain `"`,
 * `\`, or newlines, so such input is a malformed credential to refuse, not a
 * quoting problem to solve.
 */
export function curlConfig(
	access: string,
	accountId: string | null,
): string | null {
	const bad = /["\\\r\n]/;
	if (bad.test(access) || (accountId !== null && bad.test(accountId)))
		return null;
	const lines = [
		`header = "Authorization: Bearer ${access}"`,
		...(accountId !== null
			? [`header = "chatgpt-account-id: ${accountId}"`]
			: []),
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
export function splitCurlOutput(stdout: string): {
	status: number | null;
	body: string;
} {
	const idx = stdout.lastIndexOf(CURL_STATUS_TRAILER);
	if (idx === -1) return { status: null, body: stdout };
	const status = parseInt(stdout.slice(idx + CURL_STATUS_TRAILER.length), 10);
	return {
		status: Number.isFinite(status) ? status : null,
		body: stdout.slice(0, idx),
	};
}

/**
 * Classify a codex usage HTTP attempt. The 403 fork: a real API 403 carries a
 * JSON body ("auth failed" — actionable via `pi /login`); Cloudflare's
 * challenge page is HTML and NOT user-actionable, so it degrades to transient
 * (`~`-stale cache) rather than a false "logged out". The JSON test is
 * JSON.parse, the same discriminator the parser applies anyway.
 */
export function readCodexFetch(
	status: number | null,
	body: string,
): QuotaFetch {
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
	usages: {
		input: number;
		output: number;
		cacheRead: number;
		cacheWrite: number;
	}[],
): TokenStats {
	const t: TokenStats = {
		input: 0,
		output: 0,
		cacheRead: 0,
		cacheWrite: 0,
		hitRate: null,
	};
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

export function buildStatsLine(
	s: TokenStats,
	turn: TokenStats | null = null,
	compact = false,
): string {
	const parts = [`↑${formatTokens(s.input, compact)}`];
	if (s.output) parts.push(`↓${formatTokens(s.output, compact)}`);
	if (s.cacheRead) parts.push(`R${formatTokens(s.cacheRead, compact)}`);
	if (s.cacheWrite) parts.push(`W${formatTokens(s.cacheWrite, compact)}`);
	if ((s.cacheRead > 0 || s.cacheWrite > 0) && s.hitRate !== null) {
		parts.push(`CH${compact ? Math.round(s.hitRate) : s.hitRate.toFixed(1)}%`);
	}
	// Same gate as the session CH segment above: a provider that reports no
	// cache fields at all (e.g. ollama-cloud) yields hitRate 0.0 on real input —
	// "no data", not "0% hit" — so the turn segment hides instead of reading
	// as a genuine miss.
	if (
		turn &&
		(turn.cacheRead > 0 || turn.cacheWrite > 0) &&
		turn.hitRate !== null
	) {
		parts.push(
			compact
				? `T${Math.round(turn.hitRate)}%`
				: `(turn ${turn.hitRate.toFixed(1)}%)`,
		);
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
		if (s.branch)
			out.push({ text: `${BRANCH_SYMBOL} ${s.branch}`, color: COLORS.branch });
		if (s.changes) {
			if (out.length) out.push(sep(" "));
			out.push({
				text: `(+${s.changes.added},-${s.changes.removed})`,
				color: COLORS.changes,
			});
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
		if (st.kind === "unavailable")
			return [
				{ text: compact ? st.compact : st.full, color: COLORS.unavailable },
			];
		const q = st.quota;
		// A credit balance has no reset time, so it can never trip the
		// expiry downgrade — only windows can go stale by the clock.
		const stale =
			st.kind === "stale" ||
			(q.kind === "windows" &&
				q.windows.some((w) => w.endMs !== null && s.now > w.endMs));
		if (q.kind === "credit") {
			const balances: Token[] = q.balances.flatMap((b, i) =>
				i > 0
					? [
							sep(compact ? "|" : " | "),
							{ text: formatCredit(b), color: COLORS.usage },
						]
					: [{ text: formatCredit(b), color: COLORS.usage }],
			);
			return stale
				? [{ text: "~", color: COLORS.stale }, ...balances]
				: balances;
		}
		// A window renders gauge -> countdown. `endMs` is null only when a
		// provider omits the stamp (codex may); ollama always computes one.
		const window = (w: QuotaWindow): Token[] => {
			const out: Token[] = [
				{ text: formatUsage(w.remainingPct, compact), color: COLORS.usage },
			];
			if (w.endMs !== null)
				out.push(sep(" "), {
					text: compactDuration(w.endMs - s.now),
					color: COLORS.resetTimer,
				});
			return out;
		};
		const gauges: Token[] = q.windows.flatMap((w, i) =>
			i > 0 ? [sep(compact ? "|" : " | "), ...window(w)] : window(w),
		);
		return stale ? [{ text: "~", color: COLORS.stale }, ...gauges] : gauges;
	};
	return {
		leftFull: left(false),
		leftCompact: left(true),
		rightFull: right(false),
		rightCompact: right(true),
	};
}

const plainWidth = (toks: Token[], measure: (s: string) => number): number =>
	measure(toks.map((t) => t.text).join(""));

export function layout(
	g: {
		leftFull: Token[];
		leftCompact: Token[];
		rightFull: Token[];
		rightCompact: Token[];
	},
	width: number,
	measure: (s: string) => number,
	truncate: (s: string, w: number) => string,
	paint: Painter,
): string[] {
	const paintTokens = (toks: Token[]): string =>
		toks.map((t) => paint(t.color, t.text)).join("");
	// One justified line if the groups + a >=1 space gap fit; null otherwise.
	// An empty group renders the other group with no padding.
	const oneLine = (l: Token[], r: Token[]): string | null => {
		if (r.length === 0)
			return plainWidth(l, measure) <= width ? paintTokens(l) : null;
		if (l.length === 0)
			return plainWidth(r, measure) <= width ? paintTokens(r) : null;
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
		if (plainWidth(compactToks, measure) <= width)
			return paintTokens(compactToks);
		return truncate(paintTokens(compactToks), width);
	};
	return [
		line(g.leftFull, g.leftCompact),
		line(g.rightFull, g.rightCompact),
	].filter((s) => s !== "");
}

/**
 * Is a `belowEditor` widget mounted directly above the footer?
 *
 * pi stacks its dock as status -> widgetsAbove -> editor -> widgetsBelow ->
 * footer, and gives only widgetsAbove a spacer of its own (verified against
 * @earendil-works/pi-coding-agent 0.84.1, `renderWidgetContainer`:
 * `spacerWhenEmpty`/`leadingSpacer` are true for the above container and false
 * for the below one). So a `belowEditor` widget — pi-subagents' FleetView,
 * pi-lens — renders flush against this bar with nothing between them, and the
 * bar has to open that line itself.
 *
 * Nothing in `ReadonlyFooterDataProvider` reports widgets, and each extension
 * gets its OWN `ctx.ui` object, so intercepting `setWidget` would only ever see
 * this extension's own calls. What the footer factory does get is the live
 * `tui`, whose `children` is the flat dock list in BOTH regular and fullscreen
 * mode (fullscreen additionally sets a layout root over the same instances, but
 * `mountInteractiveTui` adds every component as a child either way). So the bar
 * locates itself in that list — it is mounted inside `footerContainer`, not
 * directly on the dock — and asks whether the node before it holds anything.
 * A childless container is pi's own representation of "no widget registered".
 *
 * `children` is read structurally rather than against a `Container` type
 * because `Component` does not declare it. Every unrecognised shape answers
 * false, so an unfamiliar dock leaves the bar exactly as it renders today
 * instead of inventing a blank line: no child list on the tui, footer not found
 * in it, footer first with nothing above, or a previous sibling that is a leaf
 * component rather than a container.
 */
export function hasWidgetAbove(children: unknown, self: unknown): boolean {
	if (!Array.isArray(children)) return false;
	const childrenOf = (node: unknown): unknown[] | null => {
		if (typeof node !== "object" || node === null) return null;
		const kids = (node as { children?: unknown }).children;
		return Array.isArray(kids) ? kids : null;
	};
	const index = children.findIndex(
		(node) => node === self || (childrenOf(node)?.includes(self) ?? false),
	);
	if (index <= 0) return false;
	return (childrenOf(children[index - 1])?.length ?? 0) > 0;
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
export function makeGenerationGuard(): {
	begin: () => number;
	isCurrent: (token: number) => boolean;
} {
	let generation = 0;
	return {
		begin: () => ++generation,
		isCurrent: (token: number) => token === generation,
	};
}

export const POLL_MS = 120_000; // quota refresh — all sources (user-set 2026-08-28)
const TICK_MS = 30_000; // liveness re-render so timers count down while idle
const FETCH_TIMEOUT_MS = 8_000;
const CODEX_USAGE_URL = "https://chatgpt.com/backend-api/codex/usage";
const DEEPSEEK_BALANCE_URL = "https://api.deepseek.com/user/balance";
const OLLAMA_USAGE_URL = "https://ollama.com/api/usage";
const CURL_MAX_TIME_S = 8; // curl-enforced transfer deadline
const CURL_KILL_MS = 10_000; // belt to --max-time's suspenders: hard kill a wedged child

/**
 * URL + auth-header shape per key-authed quota endpoint. Pure and exported so
 * the header contract is unit-testable; the default export's shared fetcher
 * consumes it. The single remaining entry is a GET with no body, so it carries
 * no Content-Type; a further provider would widen the key union below and
 * should follow the same shape.
 */
export interface QuotaHttpSource {
	url: string;
	buildHeaders: (key: string) => Record<string, string>;
}

export const QUOTA_HTTP: Record<"deepseek" | "ollama-cloud", QuotaHttpSource> =
	{
		deepseek: {
			url: DEEPSEEK_BALANCE_URL,
			buildHeaders: (key) => ({ Authorization: `Bearer ${key}` }),
		},
		"ollama-cloud": {
			url: OLLAMA_USAGE_URL,
			buildHeaders: (key) => ({ Authorization: `Bearer ${key}` }),
		},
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
	const { truncateToWidth, visibleWidth } =
		deps?.tui ?? (await import("@earendil-works/pi-tui"));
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
		readKey: (
			env: NodeJS.ProcessEnv,
			readFile: (p: string) => string,
		) => string | null,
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

	const fetchDeepseek = () =>
		fetchProviderQuota(
			QUOTA_HTTP.deepseek,
			readDeepseekKey,
			DEEPSEEK_NO_KEY,
			readDeepseekFetch,
		);

	// Date.now() is read at classify time, i.e. when the reading was actually
	// taken, which is what the countdown must be anchored to.
	const fetchOllama = () =>
		fetchProviderQuota(
			QUOTA_HTTP["ollama-cloud"],
			readOllamaKey,
			OLLAMA_NO_KEY,
			(status, body) => readOllamaFetch(status, body, Date.now()),
		);

	// Codex usage rides a curl child process because Cloudflare accepts curl's
	// TLS fingerprint but hard-challenges Node fetch/undici (verified
	// 2026-07-29; see the design doc). The auth headers travel as a curl
	// config document over STDIN (-K -): never argv, never env, never disk.
	// Resolves a QuotaFetch on every path — a double resolve (error + close)
	// is harmless, the promise keeps the first.
	const fetchCodex = (): Promise<QuotaFetch> =>
		new Promise((resolve) => {
			const cred = readCodexToken(
				process.env,
				(p) => readFileSync(p, "utf8"),
				Date.now(),
			);
			if (cred.kind === "fatal") return resolve(cred);
			const cfg = curlConfig(cred.access, cred.accountId);
			if (cfg === null) return resolve(CODEX_NO_LOGIN);
			let child: ReturnType<typeof spawn>;
			try {
				child = spawn(
					"curl",
					[
						"-sS",
						"-K",
						"-",
						"--max-time",
						String(CURL_MAX_TIME_S),
						"-w",
						`${CURL_STATUS_TRAILER}%{http_code}`,
						CODEX_USAGE_URL,
					],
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

	// Never throws: every fault resolves into a QuotaFetch variant. `fetchDeepseek`
	// and `fetchCodex` are already guarded internally, but an unexpected rejection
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
		if (p !== "openai-codex" && p !== "deepseek" && p !== "ollama-cloud") {
			quotaState = { kind: "none" };
			return;
		}
		const fetched = await (p === "deepseek"
			? fetchDeepseek()
			: p === "ollama-cloud"
				? fetchOllama()
				: fetchCodex()
		).catch((): QuotaFetch => ({ kind: "transient" }));
		if (!quotaGuard.isCurrent(token)) return; // superseded while in flight
		quotaState = applyFetch(quotaState, fetched);
	};

	const refreshChanges = async () => {
		try {
			const res = await pi.exec("git", ["diff", "HEAD", "--numstat"], {
				timeout: 3_000,
			});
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
			.filter(
				(e): e is SessionMessageEntry & { message: AssistantMessage } =>
					e.type === "message" && e.message.role === "assistant",
			)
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
			const paint: Painter = (color, text) =>
				color === null ? text : theme.fg(color, text);
			const mine = () => tui.requestRender();
			requestRender = mine;
			const unsubBranch = footerData.onBranchChange(() => {
				void refreshChanges();
				tui.requestRender();
			});
			const poll = setInterval(
				() =>
					void refreshQuota()
						.then(() => tui.requestRender())
						.catch(() => {}),
				POLL_MS,
			);
			const tick = setInterval(() => {
				try {
					tui.requestRender();
				} catch {
					// Swallow the same way poll's promise chain does: a throw inside
					// a setInterval callback is an unhandled exception, and this
					// fires on the LIVE footer, not only a stale one.
				}
			}, TICK_MS);
			const self = {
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
					const mainLines = layout(
						buildGroups(snap),
						inner,
						visibleWidth,
						truncateToWidth,
						paint,
					);
					const pad = (s: string) => ` ${s} `;
					const rows = [...mainLines];
					if (
						tokenStats.input > 0 ||
						tokenStats.cacheRead > 0 ||
						tokenStats.output > 0 ||
						tokenStats.cacheWrite > 0
					) {
						let statsText = buildStatsLine(tokenStats, turnStats);
						if (visibleWidth(statsText) > inner)
							statsText = buildStatsLine(tokenStats, turnStats, true);
						if (visibleWidth(statsText) > inner)
							statsText = truncateToWidth(statsText, inner);
						rows.push(paint(COLORS.stats, statsText));
					}
					const lines = rows.map(pad);
					// pi puts no spacer between a belowEditor widget and this bar,
					// so open one here — unpadded, since a blank line has nothing to
					// frame. Re-checked every frame: the FleetView unmounts itself as
					// soon as its last agent finishes, and the gap has to close with it.
					return hasWidgetAbove(tui.children, self) ? ["", ...lines] : lines;
				},
			};
			return self;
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
