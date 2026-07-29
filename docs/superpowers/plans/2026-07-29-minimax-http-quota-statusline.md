# MiniMax HTTP Quota Statusline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the MiniMax `mmx` CLI quota poll with the documented MiniMax Token Plan HTTP endpoint authenticated by pi's stored MiniMax key, without changing successful MiniMax gauge output.

**Architecture:** Keep the existing `QuotaFetch → applyFetch → QuotaState → buildGroups` seam and the existing `parseMinimaxQuota` parser. Replace the CLI-specific `readMinimaxFetch(ExecResult)` with a pure HTTP classifier, add a pure `readMinimaxKey` credential reader, and make the runtime MiniMax fetcher call `GET https://www.minimax.io/v1/token_plan/remains`. The existing parser already consumes the `general` row's native remaining percentages and epoch-millisecond resets.

**Tech Stack:** TypeScript pi extension, Node built-ins (`fetch`, `node:fs` runtime import), Node native TypeScript stripping, dependency-free Node test harness.

**Spec:** `docs/superpowers/specs/2026-07-29-minimax-http-quota-statusline-design.md` — read it before starting any task.

## Global Constraints

- No new dependencies; Node built-ins only.
- `pi/extensions/statusline.ts` may have only `import type` at module scope; runtime imports remain inside the default export.
- Nothing in the quota path may throw; every fault becomes a `QuotaFetch` variant and exported pure functions are total.
- Read only `$PI_AUTH_DIR/auth.json` or `~/.pi/agent/auth.json`; never log, echo, persist, put in argv, or put the MiniMax key in fixtures.
- Use documented `GET https://www.minimax.io/v1/token_plan/remains` with `Authorization: Bearer <key>` and `Content-Type: application/json`.
- Successful MiniMax rendering stays remaining-percent based and byte-identical: `66.0% 16m | 23.0% 1d3h46m`.
- Keep reset values as epoch milliseconds; do not invert MiniMax percentages or multiply reset values by 1000.
- Fault labels are plain words, never color-only state.
- Remove the obsolete CLI reader and `tests/fixtures/mmx/` in the same feature change; the 2026-07-28 design remains the historical record.
- Track the redacted direct-response fixture under `tests/fixtures/minimax/`, never `.superpowers/`.
- Work only on `feat/minimax-http-quota`, never `main`; use Conventional Commits.
- Run `sh tests/run.sh` before every commit and in a fresh worktree before completion.
- Preserve the repository's tab indentation in TypeScript and test files.

## File Structure

- **Modify** `pi/extensions/statusline.ts` — retain `parseMinimaxQuota`; replace the CLI reader and runtime `pi.exec` transport with `readMinimaxKey`, an HTTP `readMinimaxFetch`, and Node `fetch` glue.
- **Modify** `tests/statusline.test.mjs` — replace CLI stderr classification tests with auth-store and HTTP-response classification tests while preserving parser and byte-exact render tests.
- **Create** `tests/fixtures/minimax/token-plan-remains-mid-window.json` — redacted projection of the successful documented endpoint capture.
- **Delete** `tests/fixtures/mmx/quota-logged-out.stderr.txt` and `tests/fixtures/mmx/quota-bad-key.stderr.txt` — retired CLI-only evidence.
- **Modify** `pi/README.md` — describe the direct endpoint and replace obsolete `mmx` fault labels.

---

### Task 1: Replace the CLI reader with a tested MiniMax HTTP reader

**Files:**
- Create: `tests/fixtures/minimax/token-plan-remains-mid-window.json`
- Modify: `tests/statusline.test.mjs:1-190`
- Modify: `pi/extensions/statusline.ts:117-202, 322-337`
- Delete: `tests/fixtures/mmx/quota-logged-out.stderr.txt`
- Delete: `tests/fixtures/mmx/quota-bad-key.stderr.txt`

**Interfaces:**
- Consumes: `QuotaFetch`, `parseMinimaxQuota(json): Quota | null`, and the existing injectable auth-reader convention from `readZaiKey`.
- Produces: `MINIMAX_NO_KEY: QuotaFetch`, `readMinimaxKey(env, readFile): string | null`, and `readMinimaxFetch(status: number | null, body: string): QuotaFetch`.
- Preserves: `parseMinimaxQuota` returns the two-element native-remaining quota shape and `buildGroups` keeps its existing exact gauge output.

- [ ] **Step 1: Add the redacted direct-response fixture and replace CLI tests with failing HTTP-reader tests**

Create `tests/fixtures/minimax/token-plan-remains-mid-window.json` as the parser-relevant projection of the successful 2026-07-29 direct capture. It contains no credential or account identity:

```json
{
  "base_resp": {},
  "model_remains": [
    {
      "model_name": "general",
      "current_interval_remaining_percent": 98,
      "end_time": 1785319200000,
      "current_weekly_remaining_percent": 98,
      "weekly_end_time": 1785715200000
    },
    {
      "model_name": "non-general",
      "current_interval_remaining_percent": 100,
      "end_time": 1785319200000,
      "current_weekly_remaining_percent": 100,
      "weekly_end_time": 1785715200000
    }
  ]
}
```

In `tests/statusline.test.mjs`:

1. Import `readMinimaxKey` and `MINIMAX_NO_KEY` alongside `readMinimaxFetch`.
2. Replace `mmxFixtures` with:

```js
const minimaxFixtures = path.join(here, "fixtures/minimax");
const minimaxMid = readFileSync(path.join(minimaxFixtures, "token-plan-remains-mid-window.json"), "utf8");
```

3. Delete the entire old `readMinimaxFetch` CLI block: `mmxOk`, `mmxLoggedOut`, `mmxBadKey`, malformed-`ExecResult` checks, and the real stderr-fixture checks.
4. After the existing `parseMinimaxQuota` checks, add these helpers and checks:

```js
const minimaxAuth = (entry) => () => JSON.stringify({ minimax: entry, zai: { type: "api_key", key: "zk" } });
const throws = () => { throw new Error("ENOENT"); };

check("minimax direct fixture parses to two windows", (() => {
	const q = parseMinimaxQuota(minimaxMid);
	return q && q.windows.length === 2;
})());
check("minimax direct fixture keeps remaining percentages and epoch-ms resets", (() => {
	const q = parseMinimaxQuota(minimaxMid);
	return q && q.windows[0].remainingPct === 98 && q.windows[0].endMs === 1785319200000 &&
		q.windows[1].remainingPct === 98 && q.windows[1].endMs === 1785715200000;
})());

check("minimax key reads auth.json under HOME", readMinimaxKey({ HOME: "/h" }, (p) =>
	p === "/h/.pi/agent/auth.json" ? minimaxAuth({ type: "api_key", key: "mk-abc" })() : throws(),
) === "mk-abc");
check("minimax key honors PI_AUTH_DIR", readMinimaxKey({ HOME: "/h", PI_AUTH_DIR: "/custom" }, (p) =>
	p === "/custom/auth.json" ? minimaxAuth({ key: "mk-abc" })() : throws(),
) === "mk-abc");
check("minimax key rejects unset HOME, unreadable JSON, missing, non-string, and empty values", [
	readMinimaxKey({}, minimaxAuth({ key: "mk" })),
	readMinimaxKey({ HOME: "/h" }, throws),
	readMinimaxKey({ HOME: "/h" }, () => "{not json"),
	readMinimaxKey({ HOME: "/h" }, minimaxAuth({})),
	readMinimaxKey({ HOME: "/h" }, minimaxAuth({ key: 42 })),
	readMinimaxKey({ HOME: "/h" }, minimaxAuth({ key: "" })),
].every((value) => value === null));

check("minimax HTTP 200 + captured payload -> ok", (() => {
	const f = readMinimaxFetch(200, minimaxMid);
	return f.kind === "ok" && f.quota.windows[0].remainingPct === 98 && f.quota.windows[1].endMs === 1785715200000;
})());
check("minimax HTTP 401 -> fatal auth failed", (() => {
	const f = readMinimaxFetch(401, "");
	return f.kind === "fatal" && f.full === "minimax auth failed" && f.compact === "minimax auth";
})());
check("minimax HTTP 403 -> fatal auth failed", readMinimaxFetch(403, "").kind === "fatal");
check("minimax HTTP malformed 200, 429, 500, and null status -> transient", [
	readMinimaxFetch(200, "{not json"),
	readMinimaxFetch(429, ""),
	readMinimaxFetch(500, ""),
	readMinimaxFetch(null, ""),
].every((f) => f.kind === "transient"));
check("MINIMAX_NO_KEY has a plain missing-key label", MINIMAX_NO_KEY.kind === "fatal" &&
	MINIMAX_NO_KEY.full === "minimax key missing" && MINIMAX_NO_KEY.compact === "no key");
```

Keep the existing `throws` helper only once: if the old later `readZaiKey` block declares it, move that declaration upward and reuse it rather than duplicating the constant.

- [ ] **Step 2: Run the focused test file and confirm the red state**

Run:

```sh
node tests/statusline.test.mjs
```

Expected: non-zero exit because `readMinimaxKey` and `MINIMAX_NO_KEY` are not exported yet; after those imports are temporarily removed, the new 200 classifier check would also fail because the old reader accepts an exec-result object rather than `(status, body)`.

- [ ] **Step 3: Implement the pure credential reader and HTTP classifier**

In `pi/extensions/statusline.ts`:

1. Delete `findErrorEnvelope` and the old exec-result `readMinimaxFetch` implementation.
2. Leave `parseMinimaxQuota` unchanged except for its comment, which should say `Parse MiniMax Token Plan remains JSON; null on any fault.`
3. Add the missing-credential marker and pure key reader next to `readZaiKey`:

```ts
export const MINIMAX_NO_KEY: QuotaFetch = {
	kind: "fatal",
	full: "minimax key missing",
	compact: "no key",
};

/**
 * MiniMax's Token Plan key from pi's auth store. `readFile` is injected so
 * this remains pure and every filesystem/JSON fault becomes null.
 */
export function readMinimaxKey(env: NodeJS.ProcessEnv, readFile: (path: string) => string): string | null {
	const dir = env.PI_AUTH_DIR ?? (env.HOME ? `${env.HOME}/.pi/agent` : null);
	if (!dir) return null;
	try {
		const key = JSON.parse(readFile(`${dir}/auth.json`))?.minimax?.key;
		return typeof key === "string" && key.length > 0 ? key : null;
	} catch {
		return null;
	}
}
```

4. Add the replacement classifier beside `readZaiFetch`:

```ts
/**
 * Classify the documented MiniMax Token Plan remains response. A null status
 * means the request, timeout, or body read failed before a response completed.
 */
export function readMinimaxFetch(status: number | null, body: string): QuotaFetch {
	if (status === 401 || status === 403) {
		return { kind: "fatal", full: "minimax auth failed", compact: "minimax auth" };
	}
	if (status !== 200) return { kind: "transient" };
	const quota = parseMinimaxQuota(body);
	return quota ? { kind: "ok", quota } : { kind: "transient" };
}
```

This keeps malformed responses, 429s, 5xxs, and absent responses transient; only credentials and authorization failures are permanent labels.

- [ ] **Step 4: Run the focused tests and confirm green**

Run:

```sh
node tests/statusline.test.mjs
```

Expected: all checks pass. Confirm the existing exact MiniMax rendering check still prints `ok` and no check name or fixture path retains `mmx`.

- [ ] **Step 5: Delete retired CLI fixtures and run the repository gate**

Run:

```sh
rm tests/fixtures/mmx/quota-logged-out.stderr.txt tests/fixtures/mmx/quota-bad-key.stderr.txt
rmdir tests/fixtures/mmx
sh tests/run.sh
git diff --check
git grep -n -i 'mmx' -- pi/extensions/statusline.ts tests/statusline.test.mjs tests/fixtures || true
```

Expected: the suite is green, whitespace check is silent, and the final grep has no output. The prior design document is intentionally outside the grep scope because it is the preserved historical CLI record.

- [ ] **Step 6: Commit the pure reader and test migration**

```sh
git add -A pi/extensions/statusline.ts tests/statusline.test.mjs tests/fixtures
git commit -m "feat(pi): read MiniMax quota over HTTP"
```

Expected: Git records the new redacted fixture and deletions of both mmx stderr fixtures in the same commit as the reader replacement.

---

### Task 2: Wire the documented HTTP poll and update the statusline documentation

**Files:**
- Modify: `pi/extensions/statusline.ts:611-740`
- Modify: `pi/README.md:61-81`
- Test: `tests/statusline.test.mjs` (existing pure-reader and render regression checks)

**Interfaces:**
- Consumes: `readMinimaxKey(process.env, readFile)`, `MINIMAX_NO_KEY`, `readMinimaxFetch(status, body)`, `FETCH_TIMEOUT_MS`, `QuotaFetch`, and the existing generation-guard fold.
- Produces: `fetchMinimax(): Promise<QuotaFetch>` that uses only the direct documented endpoint; no `pi.exec("mmx", ...)` remains in the MiniMax quota path.
- Preserves: Z.ai, Codex, provider dispatch, generation handling, 60-second polling, stale gauges, and layout behavior.

- [ ] **Step 1: Verify the runtime call site is red against the changed reader contract**

Run Pi's TypeScript diagnostics for the extension:

```text
lsp_diagnostics({ path: "pi/extensions/statusline.ts", severity: "error", serverScope: "primary" })
```

Expected: a type error at the old `readMinimaxFetch(await pi.exec(...))` call because the reader now accepts `(number | null, string)` rather than an exec-result object.

- [ ] **Step 2: Replace the MiniMax CLI transport with Node fetch**

In `pi/extensions/statusline.ts`:

1. Replace `const POLL_MS = 60_000; // mmx quota refresh` with `const POLL_MS = 60_000; // quota refresh`.
2. Delete `MMX_TIMEOUT_MS`.
3. Add this endpoint constant next to `QUOTA_URL`:

```ts
const MINIMAX_QUOTA_URL = "https://www.minimax.io/v1/token_plan/remains";
```

4. Replace the old `fetchMinimax` callback and its CLI comment with:

```ts
	const fetchMinimax = async (): Promise<QuotaFetch> => {
		const key = readMinimaxKey(process.env, (p) => readFileSync(p, "utf8"));
		if (!key) return MINIMAX_NO_KEY;
		try {
			const res = await fetch(MINIMAX_QUOTA_URL, {
				headers: {
					Authorization: `Bearer ${key}`,
					"Content-Type": "application/json",
				},
				signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
			});
			return readMinimaxFetch(res.status, await res.text());
		} catch {
			return readMinimaxFetch(null, "");
		}
	};
```

Do not move a runtime import to module scope, use `pi.exec`, include the key in an error, or alter the `refreshQuota` dispatch/fold. The existing fold-level `.catch` remains the final safety net even though this fetcher is internally total.

- [ ] **Step 3: Update the README source and fault descriptions**

In the statusline bullet of `pi/README.md`, replace the MiniMax clause and fault examples with wording that names the endpoint and credential source:

```md
On a `minimax` model it shows MiniMax Token Plan block + weekly quota from
`www.minimax.io/v1/token_plan/remains`, authenticated with pi's stored MiniMax
key; on a `zai` model, GLM Coding Plan 5-hour + weekly quota from
```

Keep the existing Z.ai and Codex wording. Replace the obsolete examples
`` `mmx not installed`, `mmx logged out` `` with
`` `minimax key missing`, `minimax auth failed` `` while keeping all other
existing plain-word examples and the stale `~` explanation.

- [ ] **Step 4: Run type diagnostics and the full test gate**

Run Pi's primary TypeScript diagnostics, then the repository suite:

```text
lsp_diagnostics({ path: "pi/extensions/statusline.ts", severity: "error", serverScope: "primary" })
```

```sh
sh tests/run.sh
git diff --check
git grep -n -i 'mmx' -- pi/extensions/statusline.ts tests/statusline.test.mjs tests/fixtures pi/README.md || true
```

Expected: no LSP errors, all test suites pass, no whitespace errors, and no remaining runtime/test/fixture/README MiniMax CLI reference. The two prior design documents may still mention `mmx` as intended history.

- [ ] **Step 5: Commit the runtime and documentation change**

```sh
git add pi/extensions/statusline.ts pi/README.md
git commit -m "feat(pi): wire MiniMax HTTP quota polling"
```

Expected: this commit contains only the direct runtime wiring and README update; Task 1 already committed the pure reader, fixture, tests, and CLI-fixture retirement.

---

### Task 3: Verify in an independent worktree and prepare the live comparison

**Files:**
- Verify only: `pi/extensions/statusline.ts`, `tests/statusline.test.mjs`, `tests/fixtures/minimax/token-plan-remains-mid-window.json`, `pi/README.md`

**Interfaces:**
- Consumes: both feature commits at `HEAD` on `feat/minimax-http-quota`.
- Produces: reproducible clean-worktree test evidence and the exact user-run direct-vs-CLI comparison checklist from the approved design.

- [ ] **Step 1: Re-run diagnostics and the full suite in the feature worktree**

Run:

```text
lsp_diagnostics({ path: "pi/extensions/statusline.ts", severity: "error", serverScope: "primary" })
```

```sh
sh tests/run.sh
git status --short
git log --oneline main..HEAD
```

Expected: no diagnostic errors, all tests pass, the worktree is clean, and the log shows the design commit plus both feature commits.

- [ ] **Step 2: Run the suite from a detached fresh worktree**

Run from the repository root:

```sh
VERIFY=.worktrees/minimax-http-quota-verify
git worktree add --detach "$VERIFY" HEAD
(
	cd "$VERIFY"
	sh tests/run.sh
)
git worktree remove "$VERIFY"
```

Expected: `sh tests/run.sh` passes in the clean detached worktree and `git worktree list` no longer includes `minimax-http-quota-verify` after removal.

- [ ] **Step 3: Give the user the live verification checklist without exposing a credential**

Ask the user to perform these checks:

1. Start pi on a MiniMax model and compare its two displayed remaining percentages and reset countdowns with the `general` row from `mmx quota show --output json --non-interactive` run at the same moment.
2. Temporarily remove `mmx` from `PATH`, restart pi on MiniMax, and confirm ordinary gauges still load from the direct endpoint.
3. Use an empty and then malformed scratch `PI_AUTH_DIR`; confirm `minimax key missing` / `no key` renders without a footer crash.
4. Switch MiniMax → Z.ai → Codex → MiniMax and narrow the terminal; confirm no stale cross-provider gauge and preserve full → compact → two-line layout.
5. At a future quota rollover, capture a second redacted direct endpoint response, compare its fields and units with `token-plan-remains-mid-window.json`, and add it in a follow-up only when it is a real capture.

Do not run or provide a command that prints the MiniMax key.
