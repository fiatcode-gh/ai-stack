# Provider-Aware Statusline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the pi statusline's right-hand quota gauges follow the active provider — MiniMax via the `mmx` CLI, Z.ai GLM via its monitor endpoint, nothing on any other provider — and make them report their own faults instead of silently rendering an empty gap.

**Architecture:** A reader/reducer seam in front of the existing layout code. Per-provider readers classify one attempt into a `QuotaFetch` (`ok` / `fatal` / `transient`); a pure `applyFetch` reducer folds that into a `QuotaState` (`ok` / `stale` / `unavailable` / `none`) that `buildGroups` renders. All classification, parsing, and reduction is pure and unit-tested; only the fetch calls and provider tracking are live-verified glue.

**Tech Stack:** TypeScript (pi extension, `@earendil-works/pi-coding-agent` types), Node built-ins (`node:fs`, global `fetch`, `AbortSignal.timeout`), `@earendil-works/pi-tui` at runtime only. Tests: Node native `.mjs` with TS type-stripping, dependency-free.

**Spec:** `docs/superpowers/specs/2026-07-28-provider-aware-statusline-design.md`

## Global Constraints

- **No new dependencies.** Only `@earendil-works/pi-coding-agent` (type-only), `@earendil-works/pi-tui` (runtime, inside the default export), and Node built-ins.
- **Module scope stays free of runtime imports.** `pi/extensions/statusline.ts` currently has only `import type` at module scope, so Node's TS type-stripping can load it in tests with no `node_modules`. Any runtime import — including `node:fs` — must live inside the default export (`await import("node:fs")`), never at top level.
- **Nothing in the quota path throws.** Exec, network, filesystem and JSON faults all resolve into one of the three `QuotaFetch` variants. `pi.exec` never rejects: `execCommand` resolves a missing binary to `{stdout:"", stderr:"", code:1, killed:false}`.
- **Percentages are normalized to REMAINING.** MiniMax reports remaining and passes through; Z.ai's `percentage` is *consumed* and must be converted with `100 − percentage`.
- **Fault labels are plain words, never hue-encoded.** The user has deuteranomaly; the line must stay legible in greyscale. Exact strings, full / compact: `mmx not installed` / `no mmx`; `mmx logged out` / `mmx auth`; `mmx auth failed` / `mmx auth`; `zai key missing` / `no key`; `zai auth failed` / `zai auth`; `quota unavailable` / `quota ?`.
- **Z.ai auth header carries the raw key with NO `Bearer` prefix.** Endpoint: `https://api.z.ai/api/monitor/usage/quota/limit`.
- **Test convention:** append to `tests/statusline.test.mjs`, the existing `check(name, cond)` harness printing `ok`/`FAIL`, exit non-zero on any failure. Run with `node tests/statusline.test.mjs`; full suite `sh tests/run.sh`.
- **Commit convention:** Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`).
- **Branch:** work continues on `feat/provider-aware-statusline` (already created; the spec commits are on it).

---

### Task 1: `parseZaiQuota` — parse the Z.ai payload, flip consumed → remaining

**Files:**
- Modify: `pi/extensions/statusline.ts` (add after the existing `parseQuota`, ~line 115)
- Test: `tests/statusline.test.mjs`

**Interfaces:**
- Consumes: the existing `export interface Quota { intervalRemainingPct: number; intervalEndMs: number; weeklyRemainingPct: number; weeklyEndMs: number }`.
- Produces: `export function parseZaiQuota(json: string): Quota | null`.

- [ ] **Step 1: Write the failing test**

Append to `tests/statusline.test.mjs`, and add `parseZaiQuota` to the import list at the top of the file:

```javascript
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
check("zai interval consumed 3 -> 97 remaining", z && z.intervalRemainingPct === 97);
check("zai weekly consumed 30 -> 70 remaining", z && z.weeklyRemainingPct === 70);
check("zai reset epochs", z && z.intervalEndMs === 1785218214275 && z.weeklyEndMs === 1785519184998);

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
		return b && b.intervalRemainingPct === 100 && b.weeklyRemainingPct === 0;
	})(),
);
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/statusline.test.mjs`
Expected: FAIL — `SyntaxError: The requested module '../pi/extensions/statusline.ts' does not provide an export named 'parseZaiQuota'`

- [ ] **Step 3: Write minimal implementation**

Add to `pi/extensions/statusline.ts`, immediately after the existing `parseQuota` function:

```typescript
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
 * Z.ai reports percent CONSUMED where mmx reports percent REMAINING, so each
 * bucket is converted with `100 - percentage`. Storing it raw would render
 * "30%" weekly as "30% left" when it means "70% left" — a silently inverted
 * gauge, worse than no gauge at all.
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
		const ie = finiteNumber(interval.nextResetTime);
		const wp = finiteNumber(weekly.percentage);
		const we = finiteNumber(weekly.nextResetTime);
		if (ip === null || ie === null || wp === null || we === null) return null;
		return { intervalRemainingPct: 100 - ip, intervalEndMs: ie, weeklyRemainingPct: 100 - wp, weeklyEndMs: we };
	} catch {
		return null;
	}
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/statusline.test.mjs`
Expected: PASS — all checks `ok`, final line reports 0 failures.

- [ ] **Step 5: Commit**

```bash
git add pi/extensions/statusline.ts tests/statusline.test.mjs
git commit -m "feat(pi): parseZaiQuota — GLM coding-plan quota, consumed to remaining"
```

---

### Task 2: `readZaiKey` — resolve the Z.ai API key from `auth.json`

**Files:**
- Modify: `pi/extensions/statusline.ts` (add after `parseZaiQuota`)
- Test: `tests/statusline.test.mjs`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `export function readZaiKey(env: NodeJS.ProcessEnv, readFile: (path: string) => string): string | null`.

The `readFile` parameter is injected rather than calling `node:fs` directly, so the function stays pure, testable without fixtures, and free of a module-scope runtime import (see Global Constraints).

- [ ] **Step 1: Write the failing test**

Append to `tests/statusline.test.mjs`, adding `readZaiKey` to the import list:

```javascript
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/statusline.test.mjs`
Expected: FAIL — module does not provide an export named `readZaiKey`.

- [ ] **Step 3: Write minimal implementation**

Add to `pi/extensions/statusline.ts` after `parseZaiQuota`:

```typescript
/**
 * The zai API key from pi's own credential store — `$PI_AUTH_DIR/auth.json`,
 * else `~/.pi/agent/auth.json`. Composes with `pi /login` and keeps the secret
 * out of the process environment. `readFile` is injected so this stays pure.
 * Null on any fault: unset HOME, unreadable file, bad JSON, no zai entry.
 */
export function readZaiKey(env: NodeJS.ProcessEnv, readFile: (path: string) => string): string | null {
	const dir = env.PI_AUTH_DIR ?? (env.HOME ? `${env.HOME}/.pi/agent` : null);
	if (!dir) return null;
	try {
		const key = JSON.parse(readFile(`${dir}/auth.json`))?.zai?.key;
		return typeof key === "string" && key.length > 0 ? key : null;
	} catch {
		return null;
	}
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/statusline.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add pi/extensions/statusline.ts tests/statusline.test.mjs
git commit -m "feat(pi): readZaiKey — resolve zai credential from pi auth.json"
```

---

### Task 3: `QuotaFetch` + `readMinimaxFetch` — classify an mmx invocation

**Files:**
- Modify: `pi/extensions/statusline.ts` (rename `parseQuota`; add types and reader)
- Test: `tests/statusline.test.mjs` (rename existing `parseQuota` checks)

**Interfaces:**
- Consumes: `Quota`, the existing `parseQuota` body.
- Produces:
  - `export type QuotaFetch = { kind: "ok"; quota: Quota } | { kind: "fatal"; full: string; compact: string } | { kind: "transient" }`
  - `export function parseMinimaxQuota(json: string): Quota | null` (renamed from `parseQuota`, body unchanged)
  - `export function readMinimaxFetch(res: { stdout: string; code: number; killed: boolean }): QuotaFetch`

> ⚠️ **The paragraph below is WRONG and was corrected after implementation.**
> `mmx` writes its error envelope to **stderr**, not stdout — the probe behind
> this claim used `2>&1`, which merged the streams. Shipped behavior, the
> corrected table, and the reasoning are in the design doc's §4 (Error
> handling). `readMinimaxFetch`'s real signature also takes `stderr`. Left here
> unedited as the record of what the plan actually said when it was executed.

Observed `mmx quota show --output json --non-interactive` behavior, verified live: logged in → exit `0` + `{"model_remains":[…]}`; not logged in → exit `3` + `{"error":{"code":3,"message":"No credentials found."}}`; bad key → exit `1` + `{"error":{"code":1,…}}`; not installed → exit `1` + empty stdout. Exit code alone cannot separate "not installed" from "ran and failed" — **stdout is the discriminator**.

- [ ] **Step 1: Write the failing test**

In `tests/statusline.test.mjs`, rename the import `parseQuota` → `parseMinimaxQuota`, add `readMinimaxFetch`, and rename the four existing calls in the `// parseQuota` block (`parseQuota(` → `parseMinimaxQuota(`, and the `q` assignment). Then append:

```javascript
// readMinimaxFetch — stdout is the discriminator, not the exit code.
const mmxOk = { stdout: QUOTA_JSON, code: 0, killed: false };
const mmxLoggedOut = {
	stdout: JSON.stringify({ error: { code: 3, message: "No credentials found.", hint: "Log in: mmx auth login" } }),
	code: 3,
	killed: false,
};
const mmxBadKey = {
	stdout: JSON.stringify({ error: { code: 1, message: "API error: cookie is missing, log in again (HTTP 200)" } }),
	code: 1,
	killed: false,
};
const mmxMissing = { stdout: "", code: 1, killed: false };

check("mmx ok -> ok with quota", (() => { const f = readMinimaxFetch(mmxOk); return f.kind === "ok" && f.quota.intervalRemainingPct === 66; })());
check("mmx empty stdout + nonzero -> fatal not installed", (() => { const f = readMinimaxFetch(mmxMissing); return f.kind === "fatal" && f.full === "mmx not installed" && f.compact === "no mmx"; })());
check("mmx error.code 3 -> fatal logged out", (() => { const f = readMinimaxFetch(mmxLoggedOut); return f.kind === "fatal" && f.full === "mmx logged out" && f.compact === "mmx auth"; })());
check("mmx other error envelope -> fatal auth failed", (() => { const f = readMinimaxFetch(mmxBadKey); return f.kind === "fatal" && f.full === "mmx auth failed" && f.compact === "mmx auth"; })());
check("mmx exit 0 unparseable -> transient", readMinimaxFetch({ stdout: "{not json", code: 0, killed: false }).kind === "transient");
check("mmx exit 0 no general row -> transient", readMinimaxFetch({ stdout: JSON.stringify({ model_remains: [{ model_name: "video" }] }), code: 0, killed: false }).kind === "transient");
check("mmx killed (timeout) -> transient", readMinimaxFetch({ stdout: QUOTA_JSON, code: 0, killed: true }).kind === "transient");
check("mmx nonzero with non-error stdout -> transient", readMinimaxFetch({ stdout: "some warning text", code: 1, killed: false }).kind === "transient");
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/statusline.test.mjs`
Expected: FAIL — no export named `parseMinimaxQuota` (and `readMinimaxFetch`).

- [ ] **Step 3: Write minimal implementation**

In `pi/extensions/statusline.ts`: rename `export function parseQuota` to `export function parseMinimaxQuota` (body unchanged; update its docstring to say `mmx quota show --output json`), then add after it:

```typescript
/** One quota-refresh attempt, classified. `fatal` will not fix itself. */
export type QuotaFetch =
	| { kind: "ok"; quota: Quota }
	| { kind: "fatal"; full: string; compact: string }
	| { kind: "transient" };

/**
 * Classify an `mmx quota show` invocation.
 *
 * pi.exec never rejects — a missing binary resolves to {stdout:"", code:1}, so
 * the exit code alone cannot tell "not installed" from "ran and failed". A
 * parseable {"error":{…}} envelope means mmx ran and reported a problem; empty
 * stdout with a non-zero exit means it never ran at all.
 */
export function readMinimaxFetch(res: { stdout: string; code: number; killed: boolean }): QuotaFetch {
	if (res.killed) return { kind: "transient" };
	let parsed: { error?: { code?: unknown } } | null = null;
	try {
		parsed = JSON.parse(res.stdout);
	} catch {
		parsed = null;
	}
	const err = parsed?.error;
	if (err && typeof err === "object") {
		return err.code === 3
			? { kind: "fatal", full: "mmx logged out", compact: "mmx auth" }
			: { kind: "fatal", full: "mmx auth failed", compact: "mmx auth" };
	}
	if (res.code !== 0) {
		return res.stdout.trim() === ""
			? { kind: "fatal", full: "mmx not installed", compact: "no mmx" }
			: { kind: "transient" };
	}
	const quota = parseMinimaxQuota(res.stdout);
	return quota ? { kind: "ok", quota } : { kind: "transient" };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/statusline.test.mjs`
Expected: PASS. (The `refreshQuota` call site still references `parseQuota` — fix it now to `parseMinimaxQuota` so the file stays coherent; it is replaced wholesale in Task 7.)

- [ ] **Step 5: Commit**

```bash
git add pi/extensions/statusline.ts tests/statusline.test.mjs
git commit -m "feat(pi): classify mmx quota faults into QuotaFetch"
```

---

### Task 4: `readZaiFetch` — classify a Z.ai HTTP attempt

**Files:**
- Modify: `pi/extensions/statusline.ts` (add after `readMinimaxFetch`)
- Test: `tests/statusline.test.mjs`

**Interfaces:**
- Consumes: `QuotaFetch`, `parseZaiQuota`.
- Produces:
  - `export const ZAI_NO_KEY: QuotaFetch` — the fatal returned when no credential exists (the dispatcher raises this before any HTTP call).
  - `export function readZaiFetch(status: number | null, body: string): QuotaFetch` — `status === null` means the request threw or timed out.

- [ ] **Step 1: Write the failing test**

Append to `tests/statusline.test.mjs`, adding `readZaiFetch` and `ZAI_NO_KEY` to the import list:

```javascript
// readZaiFetch
check("zai 200 valid -> ok with quota", (() => { const f = readZaiFetch(200, ZAI_JSON); return f.kind === "ok" && f.quota.intervalRemainingPct === 97; })());
check("zai 401 -> fatal auth failed", (() => { const f = readZaiFetch(401, ""); return f.kind === "fatal" && f.full === "zai auth failed" && f.compact === "zai auth"; })());
check("zai 403 -> fatal auth failed", readZaiFetch(403, "").kind === "fatal");
check("zai null status (threw/timeout) -> transient", readZaiFetch(null, "").kind === "transient");
check("zai 500 -> transient", readZaiFetch(500, "").kind === "transient");
check("zai 200 unparseable -> transient", readZaiFetch(200, "{not json").kind === "transient");
check("ZAI_NO_KEY is the fatal missing-credential marker", ZAI_NO_KEY.kind === "fatal" && ZAI_NO_KEY.full === "zai key missing" && ZAI_NO_KEY.compact === "no key");
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/statusline.test.mjs`
Expected: FAIL — no export named `readZaiFetch`.

- [ ] **Step 3: Write minimal implementation**

Add to `pi/extensions/statusline.ts` after `readMinimaxFetch`:

```typescript
/** No zai credential in auth.json — raised by the dispatcher before any HTTP call. */
export const ZAI_NO_KEY: QuotaFetch = { kind: "fatal", full: "zai key missing", compact: "no key" };

/**
 * Classify a Z.ai quota HTTP attempt. `status === null` means the request threw
 * or timed out. Only 401/403 are permanent; every other non-200 may recover on
 * the next poll.
 */
export function readZaiFetch(status: number | null, body: string): QuotaFetch {
	if (status === 401 || status === 403) return { kind: "fatal", full: "zai auth failed", compact: "zai auth" };
	if (status !== 200) return { kind: "transient" };
	const quota = parseZaiQuota(body);
	return quota ? { kind: "ok", quota } : { kind: "transient" };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/statusline.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add pi/extensions/statusline.ts tests/statusline.test.mjs
git commit -m "feat(pi): classify zai quota faults into QuotaFetch"
```

---

### Task 5: `QuotaState` + `applyFetch` — the reducer

**Files:**
- Modify: `pi/extensions/statusline.ts` (add after `readZaiFetch`)
- Test: `tests/statusline.test.mjs`

**Interfaces:**
- Consumes: `Quota`, `QuotaFetch`.
- Produces:
  - `export type QuotaState = { kind: "ok"; quota: Quota } | { kind: "stale"; quota: Quota } | { kind: "unavailable"; full: string; compact: string } | { kind: "none" }`
  - `export function applyFetch(prev: QuotaState, next: QuotaFetch): QuotaState`

- [ ] **Step 1: Write the failing test**

Append to `tests/statusline.test.mjs`, adding `applyFetch` to the import list:

```javascript
// applyFetch
const Q1 = { intervalRemainingPct: 66, intervalEndMs: 1_000_000, weeklyRemainingPct: 23, weeklyEndMs: 100_000_000 };
const Q2 = { intervalRemainingPct: 10, intervalEndMs: 2_000_000, weeklyRemainingPct: 5, weeklyEndMs: 200_000_000 };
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/statusline.test.mjs`
Expected: FAIL — no export named `applyFetch`.

- [ ] **Step 3: Write minimal implementation**

Add to `pi/extensions/statusline.ts` after `readZaiFetch`:

```typescript
/** What the right-hand group currently knows. `none` = provider has no quota source. */
export type QuotaState =
	| { kind: "ok"; quota: Quota }
	| { kind: "stale"; quota: Quota }
	| { kind: "unavailable"; full: string; compact: string }
	| { kind: "none" };

/**
 * Fold one attempt into the running state.
 *
 * A `fatal` DISCARDS any cached quota: a logged-out CLI must say so, not keep
 * rendering the numbers it returned ten minutes ago. A `transient` falls back
 * to the last known values, which the renderer marks with a leading "~".
 */
export function applyFetch(prev: QuotaState, next: QuotaFetch): QuotaState {
	if (next.kind === "ok") return { kind: "ok", quota: next.quota };
	if (next.kind === "fatal") return { kind: "unavailable", full: next.full, compact: next.compact };
	if (prev.kind === "ok" || prev.kind === "stale") return { kind: "stale", quota: prev.quota };
	return { kind: "unavailable", full: "quota unavailable", compact: "quota ?" };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/statusline.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add pi/extensions/statusline.ts tests/statusline.test.mjs
git commit -m "feat(pi): applyFetch reducer — ok/stale/unavailable/none quota state"
```

---

### Task 6: Render `QuotaState` in `buildGroups`

**Files:**
- Modify: `pi/extensions/statusline.ts` — `Snapshot` interface (~line 154) and the `right()` closure inside `buildGroups` (~lines 200–211)
- Test: `tests/statusline.test.mjs` — update the existing `snap` fixture and the two `quota: null` checks

**Interfaces:**
- Consumes: `QuotaState`, `formatUsage`, `compactDuration`, `COLORS`, `sep`.
- Produces: `Snapshot.quota` changes type from `Quota | null` to `QuotaState`. `buildGroups` is otherwise unchanged.

This is the only breaking change to an existing signature — the runtime call site is fixed in Task 7.

- [ ] **Step 1: Write the failing test**

In `tests/statusline.test.mjs`, change the `snap` fixture's quota line from

```javascript
	quota: { intervalRemainingPct: 66, intervalEndMs: 1_000_000, weeklyRemainingPct: 23, weeklyEndMs: 100_000_000 },
```

to

```javascript
	quota: { kind: "ok", quota: { intervalRemainingPct: 66, intervalEndMs: 1_000_000, weeklyRemainingPct: 23, weeklyEndMs: 100_000_000 } },
```

Change the hidden-segments line `buildGroups({ ...snap, changes: null, contextTokens: null, quota: null })` to use `quota: { kind: "none" }`, and rename that check to `"empty right group when quota none"`. Then append:

```javascript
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
check("ok past interval reset downgrades to stale", withQuota(OKQ, Q1.intervalEndMs + 1).startsWith("~"));
check("ok exactly at interval reset is not yet stale", withQuota(OKQ, Q1.intervalEndMs).startsWith("66.0%"));
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/statusline.test.mjs`
Expected: FAIL — `stale prefixes a tilde` and the label/expiry checks fail; `right full has remaining% and timers` may also fail because `s.quota` no longer has `.intervalRemainingPct` directly.

- [ ] **Step 3: Write minimal implementation**

In `pi/extensions/statusline.ts`, change the `Snapshot` field:

```typescript
	quota: QuotaState;
```

and replace the `right` closure inside `buildGroups`:

```typescript
	const right = (compact: boolean): Token[] => {
		const st = s.quota;
		if (st.kind === "none") return [];
		if (st.kind === "unavailable") return [{ text: compact ? st.compact : st.full, color: COLORS.cyanBright }];
		// An "ok" whose interval reset has already passed is provably out of
		// date — mark it stale even though no fetch failed. Expiry happens
		// between polls, so it can only be detected here, at render.
		const stale = st.kind === "stale" || s.now > st.quota.intervalEndMs;
		const q = st.quota;
		const gauges: Token[] = [
			{ text: formatUsage(q.intervalRemainingPct, compact), color: COLORS.cyanBright },
			sep(" "),
			{ text: compactDuration(q.intervalEndMs - s.now), color: COLORS.cyan },
			sep(compact ? "|" : " | "),
			{ text: formatUsage(q.weeklyRemainingPct, compact), color: COLORS.cyanBright },
			sep(" "),
			{ text: compactDuration(q.weeklyEndMs - s.now), color: COLORS.cyan },
		];
		return stale ? [{ text: "~", color: COLORS.gray }, ...gauges] : gauges;
	};
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/statusline.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add pi/extensions/statusline.ts tests/statusline.test.mjs
git commit -m "feat(pi): render quota state — stale tilde, fault labels, expiry downgrade"
```

---

### Task 7: Wire the runtime — provider tracking and dispatch

**Files:**
- Modify: `pi/extensions/statusline.ts` — the default export (~lines 250–342)

**Interfaces:**
- Consumes: `QuotaState`, `QuotaFetch`, `readMinimaxFetch`, `readZaiFetch`, `readZaiKey`, `ZAI_NO_KEY`, `applyFetch`.
- Produces: nothing consumed by later tasks.

This is thin glue, verified live rather than unit-tested — consistent with how `refreshChanges` and the existing event handlers are treated.

- [ ] **Step 1: Replace the constants and state**

In `pi/extensions/statusline.ts`, alongside the existing `POLL_MS` / `TICK_MS` / `MMX_TIMEOUT_MS` constants:

```typescript
const QUOTA_URL = "https://api.z.ai/api/monitor/usage/quota/limit";
const FETCH_TIMEOUT_MS = 8_000;
```

Inside the default export, replace `let quota: Quota | null = null;` with:

```typescript
	const { readFileSync } = await import("node:fs");
	let quotaState: QuotaState = { kind: "none" };
	let provider: string | undefined;
	let requestRender: (() => void) | null = null;
```

- [ ] **Step 2: Replace `refreshQuota`**

Replace the existing `refreshQuota` with a provider dispatcher:

```typescript
	const fetchMinimax = async (): Promise<QuotaFetch> =>
		readMinimaxFetch(
			await pi.exec("mmx", ["quota", "show", "--output", "json", "--non-interactive"], { timeout: MMX_TIMEOUT_MS }),
		);

	const fetchZai = async (): Promise<QuotaFetch> => {
		const key = readZaiKey(process.env, (p) => readFileSync(p, "utf8"));
		if (!key) return ZAI_NO_KEY;
		try {
			const res = await fetch(QUOTA_URL, {
				headers: { Authorization: key, "Accept-Language": "en-US,en", "Content-Type": "application/json" },
				signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
			});
			return readZaiFetch(res.status, await res.text());
		} catch {
			return readZaiFetch(null, "");
		}
	};

	// Never throws: every fault resolves into a QuotaFetch variant.
	const refreshQuota = async () => {
		if (provider === "minimax") quotaState = applyFetch(quotaState, await fetchMinimax());
		else if (provider === "zai") quotaState = applyFetch(quotaState, await fetchZai());
		else quotaState = { kind: "none" };
	};
```

Note the Z.ai `Authorization` header carries the raw key with **no `Bearer` prefix** — the endpoint rejects the prefixed form.

- [ ] **Step 3: Track the provider**

Add a handler beside the existing `thinking_level_select` one:

```typescript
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
```

In the `session_start` handler, seed the provider **before** the initial refresh:

```typescript
		thinkingLevel = pi.getThinkingLevel();
		provider = ctx.model?.provider;
		await Promise.all([refreshQuota(), refreshChanges()]);
```

- [ ] **Step 4: Update the footer factory**

Inside the `setFooter` factory, capture the render callback and pass the new state into the snapshot:

```typescript
			requestRender = () => tui.requestRender();
```

In `render()`, change `quota,` to `quota: quotaState,`. In `dispose()`, add `requestRender = null;`.

- [ ] **Step 5: Verify the whole suite passes**

Run: `sh tests/run.sh`
Expected: every suite passes, statusline reports 0 failures.

- [ ] **Step 6: Live-verify in pi**

Start pi and confirm each of these, which cannot be unit-tested:

1. On `zai/glm-5.2`: gauges show GLM 5h + weekly **remaining** (roughly `97.0%` / `70.0%` today) and the timers tick down.
2. `/model` to a `minimax/*` model: gauges swap to MiniMax values with no stale frame in between.
3. `/model` to an OpenRouter model: right-hand group disappears, left group renders unpadded.
4. `PATH= pi` (or temporarily rename `mmx`) on a minimax model: shows `mmx not installed`.
5. `env HOME=$(mktemp -d) pi` on a minimax model: shows `mmx logged out`.
6. Remove the `zai` entry from a **copy** of `auth.json` and point `PI_AUTH_DIR` at it: shows `zai key missing`.
7. Narrow the terminal: fault labels degrade to their compact forms (`no mmx`, `mmx auth`, `no key`).

- [ ] **Step 7: Commit**

```bash
git add pi/extensions/statusline.ts
git commit -m "feat(pi): provider-aware quota dispatch with live model_select tracking"
```

---

### Task 8: Settings example and README

**Files:**
- Modify: `pi/settings.example.json`
- Modify: `pi/README.md` (the `extensions/statusline.ts` bullet)

**Interfaces:**
- Consumes: nothing.
- Produces: nothing.

- [ ] **Step 1: Update `pi/settings.example.json`**

Add `"npm:@ayulab/pi-rewind"` to `packages` (installed in the live config but missing from the example), and refresh the stale defaults to match the current setup:

```json
{
  "defaultProvider": "zai",
  "defaultModel": "glm-5.2",
  "skills": [
    "~/Development/Projects/fiatcode/ai-stack/skills"
  ],
  "extensions": [
    "~/Development/Projects/fiatcode/ai-stack/pi/extensions/ai-memory.ts",
    "~/Development/Projects/fiatcode/ai-stack/pi/extensions/model-ladder.ts",
    "~/Development/Projects/fiatcode/ai-stack/pi/extensions/statusline.ts"
  ],
  "packages": [
    "git:github.com/obra/superpowers",
    "npm:@tintinweb/pi-subagents",
    "npm:@juicesharp/rpiv-todo",
    "npm:@juicesharp/rpiv-ask-user-question",
    "npm:pi-web-access",
    "npm:pi-lens",
    "npm:@hypabolic/pi-hypa",
    "npm:@ayulab/pi-rewind"
  ]
}
```

- [ ] **Step 2: Update the `statusline.ts` bullet in `pi/README.md`**

Replace the existing bullet with:

```markdown
- **`extensions/statusline.ts`** — a ccstatusline-faithful, responsive
  single-line footer: git branch/changes, model, thinking effort, context
  length, and **provider-aware** usage gauges. On a `minimax` model it shows
  MiniMax block + weekly quota from `mmx quota`; on a `zai` model, GLM Coding
  Plan 5-hour + weekly quota from `api.z.ai/api/monitor/usage/quota/limit`
  (credential read from `~/.pi/agent/auth.json`, i.e. whatever `pi /login`
  stored — never an environment variable); on any other provider, no usage
  segments at all. Percentages are always **remaining**, normalized across both
  providers. Faults name their own fix rather than rendering an empty gap —
  `mmx not installed`, `mmx logged out`, `zai key missing` — and a transient
  failure keeps the last known values behind a `~`. Degrades full → compact →
  two lines as the terminal narrows, never dropping a segment. pi-specific
  because both quota sources are, so it lives here, not in shared doctrine.
```

- [ ] **Step 3: Verify the JSON is valid**

Run: `python3 -m json.tool pi/settings.example.json > /dev/null && echo valid`
Expected: `valid`

- [ ] **Step 4: Commit**

```bash
git add pi/settings.example.json pi/README.md
git commit -m "docs(pi): document provider-aware statusline; sync settings example"
```

---

## Notes for the implementer

- **Tasks are strictly ordered — the test file accumulates shared fixtures.**
  `QUOTA_JSON` already exists in the file; Task 1 adds `ZAI_JSON` (reused by
  Task 4); Task 5 adds `Q1` (reused by Task 6). Do not redeclare them — a second
  `const Q1` is a `SyntaxError`, not a duplicate-but-harmless definition. If you
  implement a task out of order, hoist the fixture rather than copying it.
- **Do not add `import * as fs` at module scope** of `statusline.ts`. The file's header comment explains why: the pure exports must load under `node <file>.ts` type-stripping with no `node_modules` present. Task 7 uses `await import("node:fs")` inside the default export for exactly this reason.
- **`model-ladder.ts` and `agents/Explore.md` still hardcode MiniMax models** for subagent dispatch. That is deliberate and out of scope — the user is deferring it until the GLM experiment settles. Do not "fix" it here.
- **Do not add the GLM plan level or the MCP tool quota** (`TIME_LIMIT`, unit 5). Both were explicitly cut as YAGNI; the tool quota is not coding spend.
