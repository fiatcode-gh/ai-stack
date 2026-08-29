# Ollama Cloud reset countdowns — Implementation Plan

> Execute with flow-executing-plans, task by task.

**Goal:** On an `ollama-cloud` model the two usage windows render real reset
countdowns computed from fixed wall-clock boundaries, at the API's true
decimal precision, with the now-redundant `5h`/`7d` labels removed.
**Spec:** `docs/specs/2026-08-29-ollama-reset-countdowns-design.md`

## Global constraints

- TDD every task: failing test first, confirm red, minimal implementation, confirm green, commit.
- Tests are dependency-free `.mjs` run by Node TS type-stripping: `node tests/statusline.test.mjs`, `node tests/statusline-extension.test.mjs`, full gate `sh tests/run.sh pi`.
- The statusline stays dependency-free: only `import type` at module scope; pi/pi-tui imports stay inside the default export.
- `SESSION_WINDOW_MS = 18_000_000`, `WEEKLY_WINDOW_MS = 604_800_000`, `WEEKLY_ANCHOR_MS = 345_600_000`. Exact values, no arithmetic expressions in the source.
- Boundary helpers are pure and take `nowMs` as a parameter. `Date.now()` is read in exactly one place: `fetchOllama`.
- Usage fractions are CONSUMED 0–1 -> percent REMAINING, clamped 0–100, **not rounded**. Rounding is `formatUsage`'s job.
- **Float trap:** `100 - 0.587 * 100` is `41.300000000000004`, not `41.3`. Never assert `=== 41.3` on a parsed percentage — use the `near` helper or assert the rendered string.
- `QuotaWindow.label` is deleted, not deprecated. Ollama was its only consumer.
- `POLL_MS` stays `120_000`; `compactDuration` is not touched.
- Conventional Commits; biome formatting (tabs) — match surrounding style.
- **Lint/format with `npx @biomejs/biome@2.5.0`, never `npx biome`.** The bare
  `biome` name on npm is an unrelated package that resolves to v0.3.3 and exits
  0 without checking anything. `biome.json` pins 2.5.0 via its `$schema`.

## Task 1: boundary helpers

**Files:** `pi/extensions/statusline.ts`, `tests/statusline.test.mjs`

- [x] Failing test — add `nextSessionResetMs`, `nextWeeklyResetMs` to the import list in `tests/statusline.test.mjs`, then insert after the `parseCodexUsage` block:

    ```js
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
    				nextSessionResetMs(Date.parse(`${day}T00:00:00Z`)) ===
    				Date.parse(want),
    		),
    	);
    	check(
    		"weekly always lands on a Monday at 00:00 UTC",
    		[
    			"2026-08-29T08:48:54Z",
    			"2026-08-31T00:00:01Z",
    			"2026-09-02T13:37:00Z",
    			"2026-09-06T23:59:59Z",
    		].every((p) => {
    			const r = new Date(nextWeeklyResetMs(Date.parse(p)));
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
    ```

- [x] Run `node tests/statusline.test.mjs` — confirm the new checks FAIL (imports are `undefined`, calling them throws).
- [x] Implementation — in `pi/extensions/statusline.ts`, immediately before `parseOllamaUsage`:

    ```ts
    /** Ollama's session window: a fixed 5-hour grid counted from the Unix epoch. */
    const SESSION_WINDOW_MS = 18_000_000;
    /** Ollama's weekly window: 7 days anchored to Monday 00:00 UTC. */
    const WEEKLY_WINDOW_MS = 604_800_000;
    /**
     * The Unix epoch (1970-01-01) fell on a THURSDAY, so a bare
     * `now % WEEKLY_WINDOW_MS` anchors the week to Thursday. Shifting by four
     * days moves the anchor to Monday, which is where Ollama resets.
     */
    const WEEKLY_ANCHOR_MS = 345_600_000;

    /**
     * Next Ollama session reset, epoch ms.
     *
     * Ollama's session quota is a FIXED GLOBAL 5-hour bucket, identical for every
     * account — not a rolling window anchored at the account's first request.
     * That is what makes an honest countdown possible with no persisted state and
     * no API support: the boundary is a pure function of the clock, so a restart
     * cannot desynchronise it. Confirmed live 2026-08-29 by sampling
     * `/api/usage` across a predicted boundary (session usage 0.587 held for
     * eleven minutes, then read 0 in the first sample after 09:00 UTC).
     *
     * The grid is counted from the epoch, NOT from UTC midnight. 24h is not
     * divisible by 5h, so the boundaries drift four hours per UTC day and land on
     * 00:00/05:00/10:00/15:00/20:00 only once every five days. A reading of the
     * rule as fixed daily clock times is wrong on six days out of seven; the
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
     * drifts. Assumes `nowMs` is at or after the 1970-01-05 anchor: earlier
     * values make the shifted modulo negative and the result meaningless. Every
     * real clock satisfies that.
     */
    export function nextWeeklyResetMs(nowMs: number): number {
    	return (
    		nowMs +
    		(WEEKLY_WINDOW_MS - ((nowMs - WEEKLY_ANCHOR_MS) % WEEKLY_WINDOW_MS))
    	);
    }
    ```

- [x] Run `node tests/statusline.test.mjs` — confirm all pass.
- [x] Commit: `git add -A && git commit -m "feat(pi): compute ollama reset boundaries from the wall clock"`

## Task 2: `parseOllamaUsage` takes a clock, keeps full precision

**Files:** `pi/extensions/statusline.ts`, `tests/statusline.test.mjs`

- [x] Failing test — replace the whole `parseOllamaUsage` block (the `OLLAMA_USAGE` fixture and the `{ … }` block after it) with:

    ```js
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
    	// Precision regression guard: the API sends 3-decimal floats and the
    	// parser used to Math.round them away, so every full-mode reading ended
    	// in ".0". 41.3 must NOT collapse to 41.
    	check(
    		"ollama keeps the API's 0.1% resolution",
    		Math.round(q.windows[0].remainingPct) !== q.windows[0].remainingPct &&
    			formatUsage(q.windows[0].remainingPct) === "41.3%" &&
    			formatUsage(q.windows[1].remainingPct) === "63.8%",
    	);
    	// The label is gone: countdowns disambiguate the two windows now.
    	check(
    		"ollama windows carry no label",
    		q.windows[0].label === undefined && q.windows[1].label === undefined,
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
    ```

- [x] In the classifier sweep list, wrap the ollama reader so the shared 2-argument loop keeps working, and retarget its `okCheck`:

    ```js
    	// Display labels drop "-cloud": the bar renders "ollama auth failed".
    	// The clock is frozen here so the sweep stays deterministic.
    	{
    		label: "ollama",
    		read: (status, body) => readOllamaFetch(status, body, OLLAMA_NOW),
    		valid: OLLAMA_USAGE,
    		okCheck: (q) =>
    			q.kind === "windows" && near(q.windows[0].remainingPct, 41.3),
    	},
    ```

- [x] Run `node tests/statusline.test.mjs` — confirm the new checks FAIL.
- [x] Implementation — replace `parseOllamaUsage` and `readOllamaFetch` in `pi/extensions/statusline.ts`:

    ```ts
    /**
     * Parse `GET ollama.com/api/usage` as of `nowMs`; null on any fault.
     *
     * Ollama reports two windows as 0–1 fractions CONSUMED (`usage`), flipped to
     * percent REMAINING with `100 -`, like every windows provider. The fraction
     * carries three decimals (0.1 percentage-point resolution) and is stored
     * UNROUNDED — `formatUsage` decides the displayed precision, exactly as it
     * does for codex. Rounding here made every full-mode reading end in ".0".
     * The clamp stays: an API drift past 1.0 must not render a negative gauge.
     *
     * The endpoint exposes no reset timestamps (open feature request
     * ollama/ollama#15132), so `endMs` is COMPUTED from the fixed global
     * boundaries — see `nextSessionResetMs`. `nowMs` is a parameter rather than
     * a `Date.now()` call so this stays pure and testable under a frozen clock.
     *
     * Both windows are required: the endpoint has always sent the pair, and a
     * payload missing one is shape drift better caught as transient than
     * half-rendered. `models[]` request counts and the 4-week `activity` block
     * are tolerated and ignored — `activity.period` describes the billing
     * period, not either usage window.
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
    ```

    ```ts
    /**
     * Classify an ollama usage HTTP attempt as of `nowMs` — see
     * `classifyProviderFetch`. The clock is closed over rather than added to
     * that shared signature, which every other provider uses unchanged.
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
    		{ full: "ollama auth failed", compact: "ollama auth" },
    	);
    }
    ```

- [x] Wire the only real clock read — replace `fetchOllama`:

    ```ts
    	// Date.now() is read at classify time, i.e. when the reading was actually
    	// taken, which is what the countdown must be anchored to.
    	const fetchOllama = () =>
    		fetchProviderQuota(
    			QUOTA_HTTP["ollama-cloud"],
    			readOllamaKey,
    			OLLAMA_NO_KEY,
    			(status, body) => readOllamaFetch(status, body, Date.now()),
    		);
    ```

- [x] Run `node tests/statusline.test.mjs` — confirm all pass.
- [x] Commit: `git add -A && git commit -m "feat(pi): compute ollama reset stamps and keep the API's decimals"`

## Task 3: remove `QuotaWindow.label` and its renderer branch

**Files:** `pi/extensions/statusline.ts`, `tests/statusline.test.mjs`

- [x] Failing test — replace the whole labeled-windows block in `tests/statusline.test.mjs` (the one commented "Labeled windows (ollama)…", roughly lines 263–327) with:

    ```js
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
    	// Crossing a boundary before the next poll lands: the percentages really
    	// ARE from the expired window, so the leading "~" is correct, not a bug.
    	// It self-heals within POLL_MS. Do not "fix" this into silence.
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
    ```

- [x] Run `node tests/statusline.test.mjs` — confirm the new checks FAIL (a label token is still emitted, so the token indices and joined text differ).
- [x] Implementation — in `pi/extensions/statusline.ts`:
  - delete the `label` field and its doc comment from `QuotaWindow`, leaving:

    ```ts
    export interface QuotaWindow {
    	remainingPct: number;
    	endMs: number | null;
    }
    ```

  - replace the `window` helper inside `buildGroups`'s `right` with the label-free form:

    ```ts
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
    ```

- [x] Run `node tests/statusline.test.mjs` — confirm all pass, including the pre-existing codex `g`/`g2`/`g3` checks, which are unchanged.
- [x] Commit: `git add -A && git commit -m "refactor(pi): drop QuotaWindow.label now countdowns disambiguate"`

## Task 4: assembled-path dispatch renders countdowns

> **Folded into Task 2 during execution.** Task 2 changed the rendered
> output, so leaving this assertion for a later commit would have left the
> extension suite red across two commits. The edits below were applied
> verbatim inside Task 2's commit (b0d817f) instead of getting their own.

**Files:** `tests/statusline-extension.test.mjs`

- [x] Failing test — in the `ollama-cloud dispatch` block, update the comment, the stubbed payload, and both assertions:

    ```js
    // ---- ollama-cloud dispatch: the shared poll fetches /api/usage and the
    // bar renders gauge + computed countdown. Fetch is stubbed and the
    // credential store points at a fixture dir, so the test never touches the
    // real auth.json or the network. The countdown is computed from the live
    // clock, so assert its SHAPE, not a fixed string.
    ```

    Replace the stub body fractions with the live sample:

    ```js
    	globalThis.fetch = async () => ({
    		status: 200,
    		text: async () =>
    			JSON.stringify({
    				limits: { session: { usage: 0.587 }, weekly: { usage: 0.362 } },
    			}),
    	});
    ```

    Replace the two `check` calls:

    ```js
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
    ```

- [x] Run `node tests/statusline-extension.test.mjs` — confirm the updated checks FAIL before Tasks 1–3 land, and PASS after. (If Tasks 1–3 are already committed, confirm red by temporarily reverting the stub to `usage: 0.104`, seeing the mismatch, then restoring.)
- [x] Run `node tests/statusline.test.mjs` too — confirm still green.
- [x] Commit: `git add -A && git commit -m "test(pi): pin the ollama dispatch countdown rendering"`

## Task 5: docs and the full gate

**Files:** `pi/extensions/statusline.ts` (header comment), `pi/README.md`

- [x] Header comment: replace the ollama clause

    `Ollama Cloud session/weekly usage via HTTP on an \`ollama-cloud\` model (period labels \`5h\`/\`7d\` — the endpoint exposes no reset timestamps)`

    with

    `Ollama Cloud session/weekly usage via HTTP on an \`ollama-cloud\` model (the endpoint ships no reset stamps, so the countdowns are computed from Ollama's fixed global boundaries — a 5h grid from the epoch and Monday 00:00 UTC)`

- [x] `pi/README.md`: replace the ollama sentence (lines ~94–97) with

    ```
      session and weekly usage from `ollama.com/api/usage` — two windows with
      reset countdowns (`41.3% 10m | 63.8% 1d15h10m`), keyed from the same
      store. The endpoint ships no reset timestamps, so the countdowns are
      computed locally from Ollama's fixed global boundaries: the session
      window is a 5-hour grid counted from the Unix epoch (it drifts 4h per UTC
      day — it is not a fixed daily clock time), and the weekly window resets
      Monday 00:00 UTC. Confirmed live 2026-08-29; undocumented, so it can
      change without notice.
    ```

- [x] `sh tests/run.sh pi` — full pi-tier gate green.
- [x] `npx @biomejs/biome@2.5.0 format pi/extensions/statusline.ts tests/` — clean, or `format --write` then re-run both test files. Note the repo carries one pre-existing lint error and one warning in `tests/statusline.test.mjs` (a control character in an ANSI-stripping regex); both are on the baseline and are NOT to be fixed here.
- [x] Commit: `git add -A && git commit -m "docs(pi): statusline ollama reset countdowns"`

## Live verification (after Task 5, manual — on the installed pi)

- `/reload` on an `ollama-cloud` model: the right group shows two gauges each followed by a countdown, at one decimal (`41.3%`, not `41.0%`).
- The session countdown agrees with `date -u` against the next 5h epoch mark; the weekly one points at the coming Monday 07:00 local (GMT+7).
- Narrow the terminal: full -> compact degrades to `41% 10m|64% 1d15h10m`.
- `/theme` switch repaints both slots.
- On codex/deepseek models the rendering is byte-identical to before.

## Execution record (2026-08-29)

Executed task-by-task under flow-tdd on branch `ollama-reset-countdowns`
(base 8127bf0), in the worktree
`.worktrees/ollama-reset-countdowns`.

- Task 1 — `3fd8411`. Red confirmed as a missing-export SyntaxError, not a typo.
- Task 2 — `b0d817f`. Red was exactly five checks (computed resets, precision,
  absent label, the relabelled tolerance case, and the classifier sweep).
  Task 4's extension-test edits were folded in here; see the note above.
- Task 3 — `3ac77e9`. A refactor, not new behavior: once Task 2 stopped
  emitting labels nothing set the field, so no test could go red on its
  removal. Characterization tests for the ollama rendering shape and the
  boundary-crossing stale marker were added first and stayed green across the
  deletion.
- Task 5 — docs and the full gate.

Final gates: `tests/statusline.test.mjs` 263/263,
`tests/statusline-extension.test.mjs` 35/35, `sh tests/run.sh pi` exit 0 across
17 suites, and `@biomejs/biome@2.5.0 format` clean on every touched file.

Deviations from flow-executing-plans, disclosed at each round: no implementer
or reviewer subagents were dispatched (this session carries a standing
instruction not to use the Agent tool unless the user asks), so the skill's
direct-execution mode was used throughout. The whole-branch review it still
requires has NOT been run and is outstanding.

## Correction (2026-08-29, after whole-branch review)

The execution record above originally claimed "biome clean on every touched
file". That claim was false and the review caught it.

The gate had been run as `npx --yes biome check`, which resolves to an
unrelated npm package at version 0.3.3 — not Biome. It exited 0 without
inspecting anything, across all four implementation commits. Re-run properly as
`npx @biomejs/biome@2.5.0`, the branch had three formatter regressions, all in
code this branch added (the baseline formats clean). They are fixed.

Also corrected from the same review:

- `nextSessionResetMs`'s doc claimed the daily-clock misreading is wrong on
  "six days out of seven". The real figure is four days out of five —
  `lcm(24h, 5h)` is 120h, so the grid coincides with the daily marks one day in
  five. Verified by counting coincidences over 20 days.
- `nextWeeklyResetMs`'s doc called a pre-anchor `nowMs` "meaningless". It is
  not: `nextWeeklyResetMs(0)` returns 1970-01-12, a Monday one week late. The
  precondition stands, the description was wrong.
- Dropped a near-vacuous check asserting `window.label === undefined`. With the
  field gone from the interface and no type checking in `.mjs`, it would have
  passed even if the renderer branch had survived. The real guard is the
  token-index assertion in `buildGroups`, which a stray label token would break.
- Three pre-existing `pi/README.md` inaccuracies that the new ollama paragraph
  made conspicuous: Ollama also reports percent consumed, the fault-label list
  omitted both ollama labels, and "both quota sources" is now three.

One pre-existing lint error and one warning in `tests/statusline.test.mjs` were
left alone deliberately: they sit on the baseline and are not this branch's to
fix.
