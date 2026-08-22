# Statusline Cleanups Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix three small behavior bugs in the pi statusline extension (a `formatTokens` rounding boundary, `parseDeepseekBalance` rejecting numeric balances, and a stale `dispose()` killing a fresh footer's render handle), then remove the file's three big duplication clusters (auth-store readers, fetch classifiers, quota fetchers) without changing behavior.

**Architecture:** Everything lives in one extension file, `pi/extensions/statusline.ts`. The file follows a strict idiom: **pure exported functions** at module scope (formatters, parsers, classifiers, reducers — all dependency-injected, all unit-tested), and **only the default export touches pi** (event handlers, HTTP fetchers, the footer factory). The unit tests in `tests/statusline.test.mjs` load the `.ts` file directly via Node's native TypeScript type-stripping — no build step, no test framework, no `node_modules` — so module scope may only contain `import type` imports and dependency-free code. Every new helper in this plan is either a pure exported function (testable) or a closure-local const inside the default export (covered indirectly by the wrappers' existing tests).

**Tech Stack:** TypeScript (tab indentation, loaded by pi's jiti loader in production and by bare `node` type-stripping in tests), dependency-free `.mjs` test files using a hand-rolled `check(name, cond)` runner, POSIX-sh `tests/run.sh` as the full suite.

## Global Constraints

- **Tab indentation** in `.ts` files. The test file also uses tabs. Match exactly.
- **Idiom:** pure exported functions at module scope; only the default export touches pi, the filesystem, or the network. Do not add a static value import at module scope — the bare-node test loader would fail to resolve it (see the header comment of `pi/extensions/statusline.ts`).
- **Behavior-preserving refactors (Tasks 3, 4, 5) keep every existing test green UNCHANGED first.** Only after the refactor is green do you dedupe the tests themselves, in a separate step of the same task.
- **No new dependencies.** No test framework, no npm installs.
- **Full suite before each commit:** `bash tests/run.sh` must exit 0. The statusline suite alone is `node tests/statusline.test.mjs`; it prints `N/N passed` and exits 1 on any `FAIL` line.
- **Conventional Commits:** `fix(pi): …` for the behavior fixes, `refactor(pi): …` for the dedups. One commit per task.
- **Line numbers drift — anchor by function name and verbatim quote.** All quotes in this plan are from commit `e157bc9`. Plan sweep-04 (`2026-08-05-sweep-04-…`, turn-stats staleness fix plus a fake-`pi` composed-path test harness) executes BEFORE this plan and touches the same two files, so lines WILL have shifted. Locate code by searching for the function name or the quoted line, never by line number.
- **Do not undo sweep-04's work.** Specifically: keep any `turnStats = null` resets it added to the default export's event handlers, and keep its fake-`pi` test harness intact. If a quote below no longer matches because sweep-04 changed the surrounding code, adapt to the current code — the invariants in each task's Background are what must hold.

## Task Order and Why

Order: **Task 1 (formatTokens fix), Task 2 (deepseek balance fix)** — small behavior fixes with red tests, landed while the touched functions are still in their current, well-tested shape — then **Tasks 3, 4, 5** — behavior-preserving dedup with the full existing test suite as the safety net — then **Task 6 (dispose ownership fix)**, which touches the default export's closure last, after the file has stopped moving.

Landing the fixes first means each red test targets a small, stable function; landing dedup after means the refactors simplify the already-fixed code instead of being rebased over fixes.

---

### Task 1: `formatTokens` — promote to M when rounding reaches 1000k

**Files:**
- `pi/extensions/statusline.ts` — `formatTokens`
- `tests/statusline.test.mjs` — the `// formatTokens` block

**Interfaces:** signature unchanged: `export function formatTokens(n: number, compact = false): string`

**Background.** `formatTokens` renders token counts as `950`, `241.4k`, `2.5M` (compact mode drops the k decimal: `241k`). The current k-branch is, verbatim:

```ts
	if (n < 1_000_000) return compact ? `${Math.round(n / 1000)}k` : `${(n / 1000).toFixed(1)}k`;
```

The `n < 1_000_000` guard tests the RAW value, but the rendered value is ROUNDED — so inputs just under a million round up past the k-range's ceiling. Verified behavior at commit `e157bc9` (checked by executing the function, 2026-08-05):

| input | full mode | compact mode |
|---|---|---|
| 999_400 | `999.4k` (correct) | `999k` (correct) |
| 999_600 | `999.6k` (correct) | **`1000k`** (bug — should be `1.0M`) |
| 999_960 | **`1000.0k`** (bug — should be `1.0M`) | **`1000k`** (bug) |

Note the two modes have different bug thresholds because they round to different precisions: compact breaks from 999,500 up; full breaks only from ~999,950 up. (An earlier draft of this sweep claimed full-mode `formatTokens(999_600)` renders `1000.0k`; that is wrong — it renders `999.6k`, and the red tests below encode the verified table.)

**Fix (chosen):** compute the rounded k-value first, per mode, and promote to the M branch when that rounded value hits 1000 — i.e. `Math.round(n / 100) / 10 >= 1000` for full mode, `Math.round(n / 1000) >= 1000` for compact.

**Steps:**

- [ ] In `tests/statusline.test.mjs`, find the `// formatTokens` block (it currently ends with `check("tokens millions", formatTokens(2_500_000) === "2.5M");`) and append directly after it:

```js
// Boundary: a k-value that ROUNDS to 1000 must promote to M — "1000.0k" /
// "1000k" is never a valid rendering. The two modes have different
// thresholds because they round to different precisions.
check("tokens compact 999,600 promotes to 1.0M (was 1000k)", formatTokens(999_600, true) === "1.0M");
check("tokens full 999,960 promotes to 1.0M (was 1000.0k)", formatTokens(999_960) === "1.0M");
check("tokens full 999,600 stays 999.6k (only compact rounding reaches 1000 here)", formatTokens(999_600) === "999.6k");
check("tokens full 999,400 stays k", formatTokens(999_400) === "999.4k");
check("tokens compact 999,400 stays k", formatTokens(999_400, true) === "999k");
check("tokens exactly 1,000,000 renders M", formatTokens(1_000_000) === "1.0M");
```

- [ ] Run `node tests/statusline.test.mjs` — expect FAIL on exactly the two "promotes to 1.0M" checks (the other four are pins and already pass).
- [ ] In `pi/extensions/statusline.ts`, replace the body of `formatTokens` with:

```ts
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
```

- [ ] Run `node tests/statusline.test.mjs` — expect PASS, all checks (the pre-existing `950`, `241.4k`, `241k`, `2.5M` checks and the buildGroups checks that render `241.4k/1.0M` must all still pass unchanged).
- [ ] Run `bash tests/run.sh` — expect exit 0.
- [ ] Commit: `fix(pi): promote formatTokens to M when rounding reaches 1000k`

---

### Task 2: `parseDeepseekBalance` — accept a numeric `total_balance`

**Files:**
- `pi/extensions/statusline.ts` — `parseDeepseekBalance`
- `tests/statusline.test.mjs` — the `// parseDeepseekBalance …` block

**Interfaces:** signature unchanged: `export function parseDeepseekBalance(json: string): Quota | null`

**Background.** DeepSeek's `GET /user/balance` currently returns `total_balance` as a STRING (verified live 2026-08-04: `"4.28"`). The parser hard-requires that, verbatim:

```ts
			const amount = typeof raw === "string" && raw.trim().length > 0 ? Number(raw) : NaN;
```

If DeepSeek ever changes `total_balance` to a JSON number — a plausible API drift, since a number is the more natural encoding — every parse returns null, `readDeepseekFetch` classifies each 200 as `transient`, and the bar sits in a permanent `quota unavailable` state even though the payload is perfectly readable. Fix: accept both encodings — a number is used directly, a string goes through the existing `Number()` path. The existing `Number.isFinite(amount)` guard on the next line already rejects `NaN` (absent/garbage) either way; keep it untouched.

**Steps:**

- [ ] In `tests/statusline.test.mjs`, find the deepseek parse block (it starts at the comment `// parseDeepseekBalance / readDeepseekFetch / readDeepseekKey`) and insert after the `check("deepseek is_available false still parses (renders $0.00)", …)` check:

```js
check("deepseek NUMERIC total_balance parses (API drift guard)", (() => {
	const q = parseDeepseekBalance(JSON.stringify({ balance_infos: [{ currency: "USD", total_balance: 4.28 }] }));
	return q !== null && q.kind === "credit" && q.balances[0].amount === 4.28;
})());
check("deepseek numeric zero balance parses", (() => {
	const q = parseDeepseekBalance(JSON.stringify({ balance_infos: [{ currency: "USD", total_balance: 0 }] }));
	return q !== null && q.kind === "credit" && q.balances[0].amount === 0;
})());
check("deepseek boolean total_balance -> null", parseDeepseekBalance(JSON.stringify({
	balance_infos: [{ currency: "USD", total_balance: true }],
})) === null);
```

- [ ] Run `node tests/statusline.test.mjs` — expect FAIL on the two "parses" checks (the boolean check is a pin and passes). The existing string-path checks (`"4.28"` parses, `"abc"` → null, missing → null) must be left in place untouched — they pin the path that must keep working.
- [ ] In `pi/extensions/statusline.ts`, inside `parseDeepseekBalance`, replace the quoted `const amount = …` line with:

```ts
			const amount =
				typeof raw === "number"
					? raw
					: typeof raw === "string" && raw.trim().length > 0
						? Number(raw)
						: NaN;
```

- [ ] Update the function's doc comment: the sentence `with \`total_balance\` as a STRING (verified live 2026-08-04: \`"4.28"\`)` becomes `with \`total_balance\` as a STRING (verified live 2026-08-04: \`"4.28"\`); a numeric \`total_balance\` is also accepted so an API drift to JSON numbers cannot blind the gauge`.
- [ ] Run `node tests/statusline.test.mjs` — expect PASS, all checks.
- [ ] Run `bash tests/run.sh` — expect exit 0.
- [ ] Commit: `fix(pi): accept numeric total_balance in deepseek balance parse`

---

### Task 3: Fold the three auth-store readers into `readAuthKey`

**Files:**
- `pi/extensions/statusline.ts` — `readMinimaxKey`, `readZaiKey`, `readDeepseekKey`, `readCodexToken`
- `tests/statusline.test.mjs` — the three key-reader blocks

**Interfaces:**

```ts
export function readAuthKey(env: NodeJS.ProcessEnv, readFile: (path: string) => string, provider: string): string | null
// existing exports KEPT, as thin wrappers with unchanged signatures:
export function readMinimaxKey(env: NodeJS.ProcessEnv, readFile: (path: string) => string): string | null
export function readZaiKey(env: NodeJS.ProcessEnv, readFile: (path: string) => string): string | null
export function readDeepseekKey(env: NodeJS.ProcessEnv, readFile: (path: string) => string): string | null
// module-private (not exported — tested through the readers):
function authDir(env: NodeJS.ProcessEnv): string | null
```

**Background.** `readMinimaxKey`, `readZaiKey`, and `readDeepseekKey` are byte-identical except for the JSON key they read (`?.minimax?.key` vs `?.zai?.key` vs `?.deepseek?.key`). Each begins with the same auth-directory resolution, verbatim:

```ts
	const dir = env.PI_AUTH_DIR ?? (env.HOME ? `${env.HOME}/.pi/agent` : null);
```

`readCodexToken` repeats that same resolution line a FOURTH time (it cannot become a `readAuthKey` wrapper — it returns a `CodexCredential` with expiry checking, not a plain key — but it can share the directory resolution). The chosen shape: one exported `readAuthKey(env, readFile, provider)` carrying all the logic, the three existing exported names kept as one-line wrappers **so every existing test keeps passing unchanged**, and a private `authDir(env)` helper shared by `readAuthKey` and `readCodexToken`. Only after that is green do the triplicated test blocks collapse into one parameterized loop.

**Steps:**

- [ ] In `tests/statusline.test.mjs`, add `readAuthKey` to the import list from `../pi/extensions/statusline.ts`, and insert this check directly before the `// readZaiKey` comment (the `authJson` helper is defined just under that comment — move the two lines `const authJson = …` and `const GOOD_AUTH = …` up, above the new check, so `authJson` is in scope):

```js
// readAuthKey — the one parameterized reader behind the per-provider wrappers.
check("readAuthKey reads an arbitrary provider's key", readAuthKey({ HOME: "/h" }, authJson({ moonshot: { type: "api_key", key: "msk-1" } }), "moonshot") === "msk-1");
check("readAuthKey missing provider entry -> null", readAuthKey({ HOME: "/h" }, authJson({ zai: { key: "zk" } }), "moonshot") === null);
```

- [ ] Run `node tests/statusline.test.mjs` — expect FAIL at module load (`does not provide an export named 'readAuthKey'`).
- [ ] In `pi/extensions/statusline.ts`, insert directly above `readMinimaxKey`:

```ts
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
```

- [ ] Replace the bodies of the three readers with one-line delegations, keeping each function's existing doc comment (trim any sentence that described the now-shared mechanics, keep the provider-specific first line):

```ts
/** MiniMax's Token Plan key from pi's auth store — see `readAuthKey`. */
export function readMinimaxKey(env: NodeJS.ProcessEnv, readFile: (path: string) => string): string | null {
	return readAuthKey(env, readFile, "minimax");
}
```

  and identically for `readZaiKey` → `"zai"` and `readDeepseekKey` → `"deepseek"`.
- [ ] In `readCodexToken`, replace its copy of the quoted `const dir = …` line with `const dir = authDir(env);` (the `if (!dir) return CODEX_NO_LOGIN;` line and everything else stays).
- [ ] Run `node tests/statusline.test.mjs` — expect PASS with **every pre-existing test unchanged** (the three readers' behavior is pinned by ~21 existing checks; they are the net for this refactor).
- [ ] Now dedupe the tests. The same reader contract is asserted three times: the `readMinimaxKey` checks (starting `check("minimax key reads auth.json under HOME", …)`), the `// readZaiKey` block (starting `check("zai key from HOME default path", …)`), and the `readDeepseekKey` block (starting `check("deepseek key from HOME default path", …)`). Delete those three blocks — including the now-unused helpers `minimaxAuth` (keep its OTHER use if any: it is also used by nothing else once the minimax key checks go; verify with a search), `GOOD_AUTH`, and `dsAuth` — but KEEP `authJson` (the `readCodexToken` tests and the `readAuthKey` checks use it) and KEEP every fetch-classifier and parse check. Replace the three deleted blocks with one loop, placed where the `// readZaiKey` block was:

```js
// One parameterized sweep replaces three byte-identical reader blocks: each
// wrapper must target its own JSON key and share readAuthKey's fault behavior.
for (const { label, read } of [
	{ label: "minimax", read: readMinimaxKey },
	{ label: "zai", read: readZaiKey },
	{ label: "deepseek", read: readDeepseekKey },
]) {
	const entry = (e) => () => JSON.stringify({ [label]: e, other: { type: "api_key", key: "nope" } });
	check(`${label} key from HOME default path`, read({ HOME: "/h" }, entry({ type: "api_key", key: "k-abc" })) === "k-abc");
	check(`${label} key reads auth.json under HOME/.pi/agent`, read({ HOME: "/h" }, (p) =>
		p === "/h/.pi/agent/auth.json" ? entry({ key: "k-abc" })() : throws(),
	) === "k-abc");
	check(`${label} key honors PI_AUTH_DIR override`, read({ HOME: "/h", PI_AUTH_DIR: "/custom" }, (p) =>
		p === "/custom/auth.json" ? entry({ key: "k-abc" })() : throws(),
	) === "k-abc");
	check(`${label} key unset HOME and no PI_AUTH_DIR -> null`, read({}, entry({ key: "k" })) === null);
	check(`${label} key unreadable file -> null`, read({ HOME: "/h" }, throws) === null);
	check(`${label} key bad json -> null`, read({ HOME: "/h" }, () => "{not json") === null);
	check(`${label} key no ${label} entry -> null`, read({ HOME: "/h" }, () => JSON.stringify({ other: { key: "nope" } })) === null);
	check(`${label} key non-string -> null`, read({ HOME: "/h" }, entry({ key: 42 })) === null);
	check(`${label} key empty string -> null`, read({ HOME: "/h" }, entry({ key: "" })) === null);
}
```

  Note: the loop's `read({ HOME: "/h" }, entry(...))` calls exercise the WRAPPERS, proving each still targets its own JSON key — do not loop over `readAuthKey` directly here. The total check count will change (3 + 9 + 9 deleted, 27 + 2 added); what matters is the suite prints no `FAIL` and exits 0.
- [ ] Run `node tests/statusline.test.mjs` — expect PASS.
- [ ] Run `bash tests/run.sh` — expect exit 0.
- [ ] Commit: `refactor(pi): fold auth-store readers into readAuthKey`

---

### Task 4: Fold the three fetch classifiers into `classifyProviderFetch`

**Files:**
- `pi/extensions/statusline.ts` — `readMinimaxFetch`, `readZaiFetch`, `readDeepseekFetch`
- `tests/statusline.test.mjs` — the three classifier blocks

**Interfaces:**

```ts
export function classifyProviderFetch(
	status: number | null,
	body: string,
	parse: (json: string) => Quota | null,
	authFailed: { full: string; compact: string },
): QuotaFetch
// existing exports KEPT, as thin wrappers with unchanged signatures:
export function readMinimaxFetch(status: number | null, body: string): QuotaFetch
export function readZaiFetch(status: number | null, body: string): QuotaFetch
export function readDeepseekFetch(status: number | null, body: string): QuotaFetch
```

**Background.** The three HTTP classifiers are structurally identical — 401/403 → provider-labelled `fatal`, any other non-200 (or `null` status, meaning the request threw or timed out) → `transient`, 200 → run the provider's parser, `ok` on success and `transient` on garbage. Verbatim, the zai one:

```ts
export function readZaiFetch(status: number | null, body: string): QuotaFetch {
	if (status === 401 || status === 403) return { kind: "fatal", full: "zai auth failed", compact: "zai auth" };
	if (status !== 200) return { kind: "transient" };
	const quota = parseZaiQuota(body);
	return quota ? { kind: "ok", quota } : { kind: "transient" };
}
```

Only the labels and the parser differ. **`readCodexFetch` stays as-is and must NOT be folded in:** its 403 handling forks on the body (a JSON 403 is a real auth failure; Cloudflare's HTML challenge page degrades to `transient`) — that fork is load-bearing, tested, and provider-specific.

**Steps:**

- [ ] In `tests/statusline.test.mjs`, add `classifyProviderFetch` to the import list, and insert directly before the existing `// readZaiFetch` comment:

```js
// classifyProviderFetch — the shared status ladder behind the per-provider
// classifiers. Labels and parser are injected.
check("classifyProviderFetch 401 -> fatal with the injected labels", (() => {
	const f = classifyProviderFetch(401, "", parseZaiQuota, { full: "x auth failed", compact: "x auth" });
	return f.kind === "fatal" && f.full === "x auth failed" && f.compact === "x auth";
})());
check("classifyProviderFetch 200 runs the injected parser", (() => {
	const f = classifyProviderFetch(200, ZAI_JSON, parseZaiQuota, { full: "x", compact: "x" });
	return f.kind === "ok" && f.quota.kind === "windows";
})());
```

- [ ] Run `node tests/statusline.test.mjs` — expect FAIL at module load (missing export `classifyProviderFetch`).
- [ ] In `pi/extensions/statusline.ts`, insert directly above `readMinimaxFetch` (function declarations hoist, so referencing parsers defined lower in the file is fine — `readZaiFetch` already calls `parseZaiQuota` from above its definition today):

```ts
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
```

- [ ] Replace the bodies of the three classifiers with delegations, keeping a one-line doc comment each:

```ts
/** Classify a MiniMax Token Plan remains HTTP attempt — see `classifyProviderFetch`. */
export function readMinimaxFetch(status: number | null, body: string): QuotaFetch {
	return classifyProviderFetch(status, body, parseMinimaxQuota, { full: "minimax auth failed", compact: "minimax auth" });
}
```

  and identically: `readZaiFetch` → `parseZaiQuota` + `{ full: "zai auth failed", compact: "zai auth" }`, `readDeepseekFetch` → `parseDeepseekBalance` + `{ full: "deepseek auth failed", compact: "deepseek auth" }`. Leave `readCodexFetch` untouched.
- [ ] Run `node tests/statusline.test.mjs` — expect PASS with **every pre-existing classifier test unchanged** (~20 checks pin the three wrappers' labels and status handling).
- [ ] Now dedupe the tests. Delete the per-provider classifier checks — the `readMinimaxFetch` checks (from `check("minimax HTTP 200 + captured payload -> ok"` through the transient batch), the `// readZaiFetch` checks (through `zai 200 unparseable`), and the `readDeepseekFetch` checks (from `deepseek 200 valid` through `deepseek 200 unparseable`) — but KEEP the marker-shape checks (`MINIMAX_NO_KEY`, `ZAI_NO_KEY`, `DEEPSEEK_NO_KEY`) and the `zai fresh window classifies ok, not transient` fixture check. Replace with one loop, placed AFTER the `DS_BALANCE` constant's definition (all three payloads must already be in scope):

```js
// One parameterized sweep replaces three structurally identical classifier
// blocks: labels and parser are per-provider, the status ladder is shared.
for (const { label, read, valid, okCheck } of [
	{ label: "minimax", read: readMinimaxFetch, valid: minimaxMid,
		okCheck: (q) => q.kind === "windows" && q.windows[0].remainingPct === 98 && q.windows[1].endMs === 1785715200000 },
	{ label: "zai", read: readZaiFetch, valid: ZAI_JSON,
		okCheck: (q) => q.kind === "windows" && q.windows[0].remainingPct === 97 },
	{ label: "deepseek", read: readDeepseekFetch, valid: DS_BALANCE,
		okCheck: (q) => q.kind === "credit" && q.balances[0].amount === 4.28 },
]) {
	check(`${label} HTTP 200 + captured payload -> ok`, (() => {
		const f = read(200, valid);
		return f.kind === "ok" && okCheck(f.quota);
	})());
	check(`${label} HTTP 401 -> fatal auth failed`, (() => {
		const f = read(401, "");
		return f.kind === "fatal" && f.full === `${label} auth failed` && f.compact === `${label} auth`;
	})());
	check(`${label} HTTP 403 -> fatal auth failed`, read(403, "").kind === "fatal");
	check(`${label} HTTP malformed 200, 402, 429, 500, and null status -> transient`, [
		read(200, "{not json"),
		read(402, ""),
		read(429, ""),
		read(500, ""),
		read(null, ""),
	].every((f) => f.kind === "transient"));
}
```

- [ ] Run `node tests/statusline.test.mjs` — expect PASS, no `FAIL` lines.
- [ ] Run `bash tests/run.sh` — expect exit 0.
- [ ] Commit: `refactor(pi): fold provider fetch classifiers into classifyProviderFetch`

---

### Task 5: One parameterized quota fetcher; drop the cargo-culted Content-Type

**Files:**
- `pi/extensions/statusline.ts` — the `QUOTA_URL`/`MINIMAX_QUOTA_URL`/`DEEPSEEK_BALANCE_URL` const block and the `fetchMinimax`/`fetchZai`/`fetchDeepseek` closures inside the default export
- `tests/statusline.test.mjs` — new `QUOTA_HTTP` checks

**Interfaces:**

```ts
export interface QuotaHttpSource {
	url: string;
	buildHeaders: (key: string) => Record<string, string>;
}
export const QUOTA_HTTP: Record<"minimax" | "zai" | "deepseek", QuotaHttpSource>
// inside the default export (closure-local, not exported):
const fetchProviderQuota: (
	source: QuotaHttpSource,
	readKey: (env: NodeJS.ProcessEnv, readFile: (p: string) => string) => string | null,
	noKey: QuotaFetch,
	classify: (status: number | null, body: string) => QuotaFetch,
) => Promise<QuotaFetch>
// closure-local wrappers KEEP their names (refreshQuota calls them by name):
const fetchMinimax: () => Promise<QuotaFetch>
const fetchZai: () => Promise<QuotaFetch>
const fetchDeepseek: () => Promise<QuotaFetch>
```

**Background.** Inside the default export, `fetchMinimax`, `fetchZai`, and `fetchDeepseek` are three copies of the same shape — read key (return the `*_NO_KEY` marker if absent), `fetch` the provider URL with an `AbortSignal.timeout(FETCH_TIMEOUT_MS)`, classify status+body, and classify `(null, "")` on any throw. Only the URL and the header shape differ. Verbatim, the deepseek headers today:

```ts
				headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
```

All three requests are GETs with no body, so the `Content-Type: application/json` header is cargo-culted and is dropped here (verified decision for this sweep: none of the three endpoints requires it). The real header differences: MiniMax and DeepSeek send `Authorization: Bearer <key>`; Z.ai sends the raw key as `Authorization` plus `"Accept-Language": "en-US,en"`. `fetchCodex` stays untouched — it rides a `curl` child process for TLS-fingerprint reasons and shares nothing with these three.

The URL+headers pair moves to a pure exported `QUOTA_HTTP` table so it becomes unit-testable (the closures themselves are unreachable from the bare-node tests). Place `QUOTA_HTTP` **after** the `const … _URL` block near the bottom of the module scope (those are `const`, not hoisted — defining the table above them is a TDZ crash at import time).

**Steps:**

- [ ] In `tests/statusline.test.mjs`, add `QUOTA_HTTP` to the import list and insert, after the classifier-loop block from Task 4:

```js
// QUOTA_HTTP — the pure URL+headers table the default export's shared quota
// fetcher consumes. GET requests carry no body, so no Content-Type.
check("QUOTA_HTTP minimax: Bearer auth, no Content-Type on a GET", (() => {
	const h = QUOTA_HTTP.minimax.buildHeaders("mk");
	return QUOTA_HTTP.minimax.url === "https://www.minimax.io/v1/token_plan/remains" &&
		h.Authorization === "Bearer mk" && !("Content-Type" in h);
})());
check("QUOTA_HTTP zai: raw key plus Accept-Language, no Content-Type", (() => {
	const h = QUOTA_HTTP.zai.buildHeaders("zk");
	return QUOTA_HTTP.zai.url === "https://api.z.ai/api/monitor/usage/quota/limit" &&
		h.Authorization === "zk" && h["Accept-Language"] === "en-US,en" && !("Content-Type" in h);
})());
check("QUOTA_HTTP deepseek: Bearer auth, no Content-Type", (() => {
	const h = QUOTA_HTTP.deepseek.buildHeaders("dk");
	return QUOTA_HTTP.deepseek.url === "https://api.deepseek.com/user/balance" &&
		h.Authorization === "Bearer dk" && !("Content-Type" in h);
})());
```

- [ ] Run `node tests/statusline.test.mjs` — expect FAIL at module load (missing export `QUOTA_HTTP`).
- [ ] In `pi/extensions/statusline.ts`, directly after the const block containing `DEEPSEEK_BALANCE_URL` (and before `export default`), add:

```ts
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
```

- [ ] Run `node tests/statusline.test.mjs` — expect PASS (green checkpoint before touching the closures).
- [ ] Inside the default export, replace the three fetcher closures (`fetchMinimax`, `fetchZai`, `fetchDeepseek` — locate by name; each is a `const … = async (): Promise<QuotaFetch> => { … }`) with:

```ts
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
```

  Keep the wrapper names exactly — `refreshQuota` dispatches on them (`p === "minimax" ? fetchMinimax() : …`) and must not change. Also add the `QuotaHttpSource` type to nothing else; `fetchCodex` and its comment block stay byte-identical.
- [ ] Run `node tests/statusline.test.mjs` — expect PASS. If sweep-04's fake-`pi` harness exercises `session_start`/`refreshQuota`, those tests must also stay green unchanged.
- [ ] Run `bash tests/run.sh` — expect exit 0.
- [ ] Commit: `refactor(pi): parameterize the key-authed quota fetchers` — body note: `Drops the Content-Type header the three GETs sent for no reason.`

---

### Task 6: `dispose()` must only null the `requestRender` handle it owns

**Files:**
- `pi/extensions/statusline.ts` — the `session_start` handler's `ctx.ui.setFooter` factory
- sweep-04's fake-`pi` harness test file (primary), or `tests/statusline.test.mjs` (fallback seam)

**Interfaces (fallback path only):**

```ts
export function makeOwnedSlot<T>(): { set: (value: T) => () => void; get: () => T | null }
```

**Background.** The default export keeps one shared closure variable, `let requestRender: (() => void) | null = null;`, which the `model_select` handler calls (`requestRender?.();`) to repaint after a provider switch. The footer factory installs it — verbatim:

```ts
				requestRender = () => tui.requestRender();
```

and the returned `dispose()` tears it down — verbatim:

```ts
					dispose() {
						unsubBranch();
						clearInterval(poll);
						clearInterval(tick);
						requestRender = null;
					},
```

The bug: `dispose` nulls the SHARED handle unconditionally. If a second `session_start` fires while the first footer is still mounted (double session_start — the harness makes no ordering promise that the old footer is disposed before the new factory runs), the sequence is: new factory installs its handle, THEN the old footer's `dispose` runs and nulls it. From then on `model_select` re-renders are dead for the whole session — `requestRender?.()` is a silent no-op. Fix: dispose only releases the handle it installed: capture the instance and guard with `if (requestRender === mine) requestRender = null;`.

**Testing strategy — two options, harness primary.** Plan sweep-04 (which runs before this plan) adds a fake-`pi` composed-path test harness that drives the default export with stubbed `pi`/`ctx`/`tui` objects. Detect it first: `grep -rln "setFooter" tests/`. If a test file stubs `ctx.ui.setFooter`, use **Option A**. If not (sweep-04 landed differently or its harness cannot run the default export), use **Option B**, a pure exported seam. Land exactly one option.

**Steps (Option A — harness exists, primary):**

- [ ] In the harness test file found by the grep, add a regression test. The ONLY thing to take from the harness is its way of loading the extension's default export (it must alias the `await import("@earendil-works/pi-tui")` inside the default export — reuse the exact mechanism its existing tests use, and if it already provides fake `pi`/`ctx`/`tui` builders, prefer those over the inline ones below). The test body, with self-contained fakes:

```js
// Double session_start: the OLD footer's dispose must not kill the NEW
// footer's requestRender handle, or model_select repaints go silent.
check("stale dispose does not kill the fresh footer's render handle", await (async () => {
	const handlers = {};
	const pi = {
		on: (name, fn) => { (handlers[name] ??= []).push(fn); },
		getThinkingLevel: () => "high",
		exec: async () => ({ code: 1, stdout: "", stderr: "" }),
	};
	await runStatuslineExtension(pi); // <- the harness's loader for the default export

	// Provider "other" on session_start and "another" on model_select keep
	// refreshQuota on its `none` path: no key read, no HTTP, resolves inline.
	const makeTui = () => { const t = { renders: 0, requestRender: null }; t.requestRender = () => { t.renders++; }; return t; };
	const footerData = { onBranchChange: () => () => {}, getGitBranch: () => null };
	const theme = { fg: (_slot, text) => text };
	const makeCtx = (tui, box) => ({
		model: { provider: "other", id: "other/m", name: "M" },
		sessionManager: { getEntries: () => [] },
		getContextUsage: () => null,
		ui: { setFooter: (factory) => { box.footer = factory(tui, theme, footerData); } },
	});

	const tuiA = makeTui(); const a = {};
	const tuiB = makeTui(); const b = {};
	for (const fire of handlers.session_start) await fire({}, makeCtx(tuiA, a)); // footer A mounts
	for (const fire of handlers.session_start) await fire({}, makeCtx(tuiB, b)); // footer B mounts
	a.footer.dispose(); // the STALE dispose — must not touch B's handle
	const before = tuiB.renders;
	for (const fire of handlers.model_select) await fire({ model: { provider: "another" } });
	const repainted = tuiB.renders > before;
	b.footer.dispose(); // clear B's poll/tick intervals so the test process can exit
	return repainted;
})());
```

  `runStatuslineExtension` stands for whatever the harness names its loader — substitute the real name; everything else above is literal. Before the fix, `a.footer.dispose()` nulls the shared handle installed by footer B, `model_select`'s `requestRender?.()` becomes a no-op, and `tuiB.renders` stays flat.
- [ ] Run that test file — expect FAIL (counter flat).
- [ ] In `pi/extensions/statusline.ts`, inside the `setFooter` factory, replace the quoted `requestRender = () => tui.requestRender();` line with:

```ts
				const mine = () => tui.requestRender();
				requestRender = mine;
```

  and in `dispose()`, replace the quoted `requestRender = null;` line with:

```ts
						// Only release the handle THIS footer installed: a stale
						// dispose (old footer torn down after a new one mounted)
						// must not kill the fresh footer's re-renders.
						if (requestRender === mine) requestRender = null;
```

  Everything else in `dispose()` (`unsubBranch()`, `clearInterval(poll)`, `clearInterval(tick)`) stays.
- [ ] Run the harness test file — expect PASS.
- [ ] Run `bash tests/run.sh` — expect exit 0.
- [ ] Commit: `fix(pi): scope footer dispose to its own requestRender handle`

**Steps (Option B — no harness, fallback seam):**

- [ ] In `tests/statusline.test.mjs`, add `makeOwnedSlot` to the import list and insert after the `makeGenerationGuard` checks:

```js
// makeOwnedSlot — ownership-checked shared handle. A stale owner's release
// (an old footer disposed AFTER a new footer installed its handle) must not
// null out the newer value.
check("owned slot: set installs and get returns it", (() => {
	const slot = makeOwnedSlot();
	slot.set("a");
	return slot.get() === "a";
})());
check("owned slot: release clears the value it owns", (() => {
	const slot = makeOwnedSlot();
	const release = slot.set("a");
	release();
	return slot.get() === null;
})());
check("owned slot: STALE release does not clear a newer value", (() => {
	const slot = makeOwnedSlot();
	const releaseOld = slot.set("old");
	slot.set("new");
	releaseOld();
	return slot.get() === "new";
})());
check("owned slot: the newer owner's release still clears", (() => {
	const slot = makeOwnedSlot();
	slot.set("old");
	const releaseNew = slot.set("new");
	releaseNew();
	return slot.get() === null;
})());
```

- [ ] Run `node tests/statusline.test.mjs` — expect FAIL at module load (missing export `makeOwnedSlot`).
- [ ] In `pi/extensions/statusline.ts`, insert after `makeGenerationGuard`:

```ts
/**
 * A shared mutable slot with ownership-checked release. `set` stores a value
 * and returns a `release` that clears the slot ONLY if that value is still
 * the occupant. Used for the footer's shared requestRender handle: a stale
 * footer's dispose (old footer torn down after a new one mounted on a double
 * session_start) must not null out the fresh footer's handle, or
 * model_select repaints go silent for the rest of the session.
 */
export function makeOwnedSlot<T>(): { set: (value: T) => () => void; get: () => T | null } {
	let current: T | null = null;
	return {
		set: (value: T) => {
			current = value;
			return () => {
				if (current === value) current = null;
			};
		},
		get: () => current,
	};
}
```

- [ ] Run `node tests/statusline.test.mjs` — expect PASS (helper green before wiring).
- [ ] Wire it into the default export: replace `let requestRender: (() => void) | null = null;` with `const renderSlot = makeOwnedSlot<() => void>();`; replace the `model_select` handler's `requestRender?.();` with `renderSlot.get()?.();`; in the factory replace the quoted `requestRender = () => tui.requestRender();` with `const releaseRender = renderSlot.set(() => tui.requestRender());`; in `dispose()` replace the quoted `requestRender = null;` with `releaseRender();`. If sweep-04 added other `requestRender` call sites, convert each read to `renderSlot.get()?.()` — searching the file for `requestRender` afterwards must show no survivors outside comments.
- [ ] Run `node tests/statusline.test.mjs` — expect PASS.
- [ ] Run `bash tests/run.sh` — expect exit 0.
- [ ] Commit: `fix(pi): scope footer dispose to its own requestRender handle`
