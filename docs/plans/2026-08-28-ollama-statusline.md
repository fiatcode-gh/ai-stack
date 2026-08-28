# Ollama Cloud usage windows in the statusline — Implementation Plan

> Execute with flow-executing-plans, task by task.

**Goal:** On an `ollama-cloud` model, the statusline's right group renders the
account's 5h session and 7d weekly usage as labeled percent-remaining windows
(`5h 90.0% | 7d 96.0%`), via the shared key-authed quota path; all quota
polling slows from 60s to 120s.
**Spec:** `docs/specs/2026-08-28-ollama-statusline-design.md`

## Global constraints

- TDD every task: failing test first, confirm red, minimal implementation, confirm green, commit.
- Test style: `tests/*.test.mjs`, dependency-free, `check(name, cond)` helper, run via `node tests/statusline.test.mjs` / `node tests/statusline-extension.test.mjs`, full gate `sh tests/run.sh pi`.
- The statusline stays dependency-free: only `import type` at module scope; pi/pi-tui imports stay inside the default export.
- Key source: `auth.json` only via `readAuthKey(env, readFile, "ollama-cloud")` — no `OLLAMA_API_KEY` env fallback.
- Usage fractions are CONSUMED 0–1 → store percent REMAINING, clamped 0–100.
- `endMs: null` for both ollama windows (the endpoint exposes no reset stamps); do not estimate countdowns.
- `POLL_MS` becomes `120_000` for ALL quota sources (codex, deepseek, ollama); `TICK_MS` stays 30_000.
- Formatter facts: `formatUsage(90)` → `"90.0%"` full / `"90%"` compact; separators ` | ` full / `|` compact; stale renders a leading `~`.
- Conventional Commits; repo uses biome formatting (tabs) — match surrounding style.

## Task 1: `QuotaWindow.label` + `parseOllamaUsage`

**Files:** `pi/extensions/statusline.ts`, `tests/statusline.test.mjs`

- [x] Failing tests — add to `tests/statusline.test.mjs`:
  - imports: add `parseOllamaUsage` to the import list from `../pi/extensions/statusline.ts`.
  - after the deepseek parser block:

    ```js
    // parseOllamaUsage — GET ollama.com/api/usage returns two windows as 0–1
    // fractions CONSUMED and NO reset timestamps (verified live 2026-08-28;
    // feature request ollama/ollama#15132). Labels state the window length.
    const OLLAMA_USAGE = JSON.stringify({
      activity: { cost: "0.00000", period: { type: "last_4_weeks", starting_at: "2026-08-03T00:00:00Z", ending_at: "2026-08-28T02:43:18.604731Z" } },
      limits: {
        session: { usage: 0.104, models: [{ name: "glm-5.3-flash", request_count: 120 }] },
        weekly: { usage: 0.04, models: [{ name: "glm-5.2", request_count: 82 }] },
      },
    });
    {
      const q = parseOllamaUsage(OLLAMA_USAGE);
      check(
        "ollama live payload -> two labeled windows, remaining flipped",
        q != null &&
          q.kind === "windows" &&
          q.windows.length === 2 &&
          q.windows[0].remainingPct === 90 &&
          q.windows[0].endMs === null &&
          q.windows[0].label === "5h" &&
          q.windows[1].remainingPct === 96 &&
          q.windows[1].endMs === null &&
          q.windows[1].label === "7d",
      );
      check("ollama usage 0 -> 100 remaining", parseOllamaUsage(JSON.stringify({ limits: { session: { usage: 0 }, weekly: { usage: 0 } } })).windows[0].remainingPct === 100);
      check("ollama usage 1 -> 0 remaining", parseOllamaUsage(JSON.stringify({ limits: { session: { usage: 1 }, weekly: { usage: 1 } } })).windows[1].remainingPct === 0);
      check("ollama usage past 1 clamps to 0 remaining", parseOllamaUsage(JSON.stringify({ limits: { session: { usage: 1.5 }, weekly: { usage: 0.2 } } })).windows[0].remainingPct === 0);
      check("ollama missing session window -> null", parseOllamaUsage(JSON.stringify({ limits: { weekly: { usage: 0.2 } } })) === null);
      check("ollama missing weekly window -> null", parseOllamaUsage(JSON.stringify({ limits: { session: { usage: 0.2 } } })) === null);
      check("ollama missing limits -> null", parseOllamaUsage(JSON.stringify({ activity: {} })) === null);
      check("ollama string fraction -> null", parseOllamaUsage(JSON.stringify({ limits: { session: { usage: "0.1" }, weekly: { usage: 0.2 } } })) === null);
      check("ollama malformed json -> null", parseOllamaUsage("{not json") === null);
      check("ollama tolerates absent models/activity", parseOllamaUsage(JSON.stringify({ limits: { session: { usage: 0.104 }, weekly: { usage: 0.04 } } }))?.windows[0].remainingPct === 90);
    }
    ```

  - run `node tests/statusline.test.mjs` — confirm the new checks FAIL (import is `undefined`, calling it throws).
- [x] Implementation — in `pi/extensions/statusline.ts`:
  - widen the `QuotaWindow` interface (doc comment keeps the endMs paragraph, adds):

    ```ts
    export interface QuotaWindow {
     remainingPct: number;
     endMs: number | null;
     /** Window length label ("5h" | "7d") for providers that expose no reset
      * timestamp — rendered beside the percentage so two unlabeled gauges
      * cannot be confused. Absent on codex, which renders as before. */
     label?: string;
    }
    ```

  - after `parseDeepseekBalance`'s block (before `DEEPSEEK_NO_KEY`):

    ```ts
    /**
     * Parse `GET ollama.com/api/usage`; null on any fault.
     *
     * Ollama reports two windows as 0–1 fractions CONSUMED (`usage`), flipped
     * to percent REMAINING with `100 -`, like every windows provider. Both
     * windows are required: the endpoint has always sent the pair, and a
     * payload missing one is shape drift better caught as transient than
     * half-rendered. Verified live 2026-08-28 — and the endpoint exposes NO
     * reset timestamps (open feature request ollama/ollama#15132), so `endMs`
     * is null and the renderer drops the countdown; the labels ("5h"/"7d")
     * state the window length instead. `models[]` request counts and the
     * 4-week `activity` block are tolerated and ignored: the gauge is the two
     * percentages, nothing else. `remainingPct` clamps to 0–100 so an API
     * drift past 1.0 cannot render a negative gauge.
     */
    export function parseOllamaUsage(json: string): Quota | null {
     try {
      const limits = JSON.parse(json)?.limits;
      if (!limits || typeof limits !== "object") return null;
      const window = (usage: unknown, label: string): QuotaWindow | null => {
       const used = finiteNumber(usage);
       if (used === null) return null;
       return {
        remainingPct: 100 - Math.min(Math.max(Math.round(used * 100), 0), 100),
        endMs: null,
        label,
       };
      };
      const session = window(limits.session?.usage, "5h");
      if (!session) return null;
      const weekly = window(limits.weekly?.usage, "7d");
      if (!weekly) return null;
      return { kind: "windows", windows: [session, weekly] };
     } catch {
      return null;
     }
    }
    ```

- [x] Run `node tests/statusline.test.mjs` — confirm all pass.
- [x] Commit: `git add -A && git commit -m "feat(pi): parse ollama cloud usage windows"`

## Task 2: `readOllamaKey` + `OLLAMA_NO_KEY`

**Files:** `pi/extensions/statusline.ts`, `tests/statusline.test.mjs`

- [x] Failing tests:
  - imports: add `readOllamaKey`, `OLLAMA_NO_KEY`.
  - extend the key-reader sweep loop's provider list (line ~661) from
    `[{ label: "deepseek", read: readDeepseekKey }]` to
    `[{ label: "deepseek", read: readDeepseekKey }, { label: "ollama-cloud", read: readOllamaKey }]`
    — the loop's `${label}`-keyed JSON and messages then cover ollama by construction.
  - beside the `DEEPSEEK_NO_KEY` shape check:

    ```js
    check(
     "OLLAMA_NO_KEY marker shape",
     OLLAMA_NO_KEY.kind === "fatal" &&
      OLLAMA_NO_KEY.full === "ollama key missing" &&
      OLLAMA_NO_KEY.compact === "no key",
    );
    ```

- [x] Implementation — in `pi/extensions/statusline.ts`, right after `parseOllamaUsage`:

    ```ts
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
    ```

- [x] Run the test — confirm red then green.
- [x] Commit: `git add -A && git commit -m "feat(pi): read the ollama-cloud key from the auth store"`

## Task 3: `readOllamaFetch` + `QUOTA_HTTP` entry

**Files:** `pi/extensions/statusline.ts`, `tests/statusline.test.mjs`

- [x] Failing tests:
  - imports: add `readOllamaFetch`.
  - extend the classifier sweep loop's provider list (the
    `for (const { label, read, valid, okCheck } of [...])` at line ~880) with
    `{ label: "ollama", read: readOllamaFetch, valid: OLLAMA_USAGE, okCheck: (q) => q.kind === "windows" && q.windows[0].remainingPct === 90 }`
    — display labels drop "-cloud" (`ollama auth failed` / `ollama auth`), so
    the sweep's `${label}` interpolation matches; note that in a comment.
  - extend the QUOTA_HTTP block:

    ```js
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
    ```

- [x] Implementation:
  - constants block (line ~836): add `const OLLAMA_USAGE_URL = "https://ollama.com/api/usage";` after `DEEPSEEK_BALANCE_URL`.
  - widen the table and add the entry:

    ```ts
    export const QUOTA_HTTP: Record<"deepseek" | "ollama-cloud", QuotaHttpSource> = {
     deepseek: {
      url: DEEPSEEK_BALANCE_URL,
      buildHeaders: (key) => ({ Authorization: `Bearer ${key}` }),
     },
     "ollama-cloud": {
      url: OLLAMA_USAGE_URL,
      buildHeaders: (key) => ({ Authorization: `Bearer ${key}` }),
     },
    };
    ```

  - after `readOllamaKey`:

    ```ts
    /** Classify an ollama usage HTTP attempt — see `classifyProviderFetch`. */
    export function readOllamaFetch(
     status: number | null,
     body: string,
    ): QuotaFetch {
     return classifyProviderFetch(status, body, parseOllamaUsage, {
      full: "ollama auth failed",
      compact: "ollama auth",
     });
    }
    ```

- [x] Run the test — confirm red then green.
- [x] Commit: `git add -A && git commit -m "feat(pi): classify ollama usage fetches"`

## Task 4: labeled rendering in `buildGroups`

**Files:** `pi/extensions/statusline.ts`, `tests/statusline.test.mjs`

- [x] Failing tests — in the buildGroups block (after the `g3` checks):

    ```js
    // Labeled windows (ollama): a muted label token beside the accent gauge,
    // per spec 2026-08-28. Unlabeled windows (codex) must render exactly as
    // before — the label is opt-in metadata, not a layout change.
    {
     const gl = buildGroups({
      ...snap,
      quota: {
       kind: "ok",
       quota: {
        kind: "windows",
        windows: [
         { remainingPct: 90, endMs: null, label: "5h" },
         { remainingPct: 96, endMs: null, label: "7d" },
        ],
       },
      },
     });
     check("labeled right full reads 5h then 7d", plain(gl.rightFull).includes("5h 90.0% | 7d 96.0%"));
     check("labeled right compact keeps labels", plain(gl.rightCompact).includes("5h 90%|7d 96%"));
     const labelTok = gl.rightFull[0];
     check(
      "label rides the resetTimer slot, gauge the usage slot",
      labelTok.text === "5h" && labelTok.color === COLORS.resetTimer && gl.rightFull[2].color === COLORS.usage,
     );
     const gStale = buildGroups({
      ...snap,
      quota: { kind: "stale", quota: { kind: "windows", windows: [{ remainingPct: 90, endMs: null, label: "5h" }, { remainingPct: 96, endMs: null, label: "7d" }] } },
     });
     check("stale marks labeled gauges with ~", plain(gStale.rightFull).startsWith("~"));
     // Future-proofing: a provider that ships reset stamps keeps label order
     // label -> percentage -> countdown.
     const gStamp = buildGroups({
      ...snap,
      quota: { kind: "ok", quota: { kind: "windows", windows: [{ remainingPct: 66, endMs: 1_000_000, label: "5h" }] } },
     });
     check("label with reset stamp orders label, gauge, countdown", plain(gStamp.rightFull).includes("5h 66.0%") && plain(gStamp.rightFull).includes("16m"));
    }
    ```

- [x] Implementation — replace the `window` helper inside `buildGroups`'s `right`:

    ```ts
     // A window renders as label (when present, quiet metadata) -> gauge ->
     // countdown. A label without a reset stamp is the ollama shape: the
     // label states the window LENGTH because no timestamp exists (the
     // renderer drops the countdown exactly as for any endMs-less window).
     const window = (w: QuotaWindow): Token[] => {
      const out: Token[] = w.label
       ? [{ text: w.label, color: COLORS.resetTimer }, sep(" ")]
       : [];
      out.push({
       text: formatUsage(w.remainingPct, compact),
       color: COLORS.usage,
      });
      if (w.endMs !== null)
       out.push(
        sep(" "),
        {
         text: compactDuration(w.endMs - s.now),
         color: COLORS.resetTimer,
        },
       );
      return out;
     };
    ```

- [x] Run the test — confirm red then green; the pre-existing unlabeled `g`/`g2`/`g3` checks are the codex regression guard and must stay green untouched.
- [x] Commit: `git add -A && git commit -m "feat(pi): render labeled quota windows"`

## Task 5: wiring — dispatch, POLL_MS 120s, assembled path

**Files:** `pi/extensions/statusline.ts`, `tests/statusline-extension.test.mjs`

- [x] Failing test — append to `tests/statusline-extension.test.mjs`:

    ```js
    // ---- ollama-cloud dispatch: the shared poll fetches /api/usage and the
    // bar renders labeled windows. Fetch is stubbed and the credential store
    // points at a fixture dir, so the test never touches the real auth.json
    // or the network.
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
       JSON.stringify({ limits: { session: { usage: 0.104 }, weekly: { usage: 0.04 } } }),
     });
     try {
      await h.handlers.model_select({
       model: { provider: "ollama-cloud", id: "ollama-cloud/glm-5.3-flash", name: "GLM" },
      });
      const lines = footer.render(160);
      check(
       "model_select to ollama-cloud renders labeled usage windows",
       lines.some((l) => l.includes("5h 90.0% | 7d 96.0%")),
      );
      // A provider with no quota source clears the group instead of riding
      // ollama's numbers (existing behavior, now over the ollama branch).
      await h.handlers.model_select({
       model: { provider: "openrouter", id: "openrouter/x", name: "X" },
      });
      check(
       "model_select away from ollama clears the gauges",
       !footer.render(160).some((l) => l.includes("5h")),
      );
     } finally {
      globalThis.fetch = realFetch;
      if (realAuthDir === undefined) delete process.env.PI_AUTH_DIR;
      else process.env.PI_AUTH_DIR = realAuthDir;
      rmSync(dir, { recursive: true, force: true });
      h.dispose();
     }
    }
    ```

- [x] Implementation — in `pi/extensions/statusline.ts`:
  - constants: `const POLL_MS = 120_000; // quota refresh — all sources (user-set 2026-08-28)` and export it (`export const POLL_MS = …`) with the comment; `TICK_MS` unchanged.
  - after `fetchDeepseek`:

    ```ts
    const fetchOllama = () =>
     fetchProviderQuota(
      QUOTA_HTTP["ollama-cloud"],
      readOllamaKey,
      OLLAMA_NO_KEY,
      readOllamaFetch,
     );
    ```

  - `refreshQuota` dispatch:

    ```ts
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
    ```

- [x] Run `node tests/statusline-extension.test.mjs` — confirm red then green; run `node tests/statusline.test.mjs` too.
- [x] Commit: `git add -A && git commit -m "feat(pi): wire ollama-cloud quota into the statusline, poll 120s"`

## Task 6: docs + full gate

**Files:** `pi/extensions/statusline.ts` (header comment), `pi/README.md`

- [x] Header comment of `statusline.ts`: extend the provider list sentence with
      "Ollama Cloud session/weekly usage via HTTP on an `ollama-cloud` model
      (period labels `5h`/`7d` — the endpoint exposes no reset timestamps), and
      poll every 120s".
- [x] `pi/README.md`: find the statusline section and add the ollama-cloud
      bullet (usage from `auth.json` / `pi /login`; labels give the window
      length; 120s poll).
- [x] `sh tests/run.sh pi` — full pi-tier gate green.
- [x] `npx biome check pi/extensions/statusline.ts tests/` — clean (or `npx biome check --write` then re-run tests).
- [x] Commit: `git add -A && git commit -m "docs(pi): statusline ollama-cloud quota and 120s poll"`

## Live verification (after Task 6, manual — on the installed pi)

- `/reload` with an `ollama-cloud` model active → right group shows live
  windows (`5h 90% | 7d 96%` at spec time; live session usage was 0.104).
- `/model` away and back → group swaps with no stale frame.
- Narrow the terminal → full → compact degrade keeps the labels.
- `/theme` switch → new tokens repaint through the same slots.
- On codex/deepseek models → previous renderings byte-identical; poll now
  fires every 120s (watch network or log).

## Execution record (2026-08-28)

All six tasks executed task-by-task under TDD on branch `ollama-statusline`
(base e2a51b9). Final gates: 255/255 `tests/statusline.test.mjs`, 35/35
`tests/statusline-extension.test.mjs`, `sh tests/run.sh pi` 17/17 suites,
biome clean on touched files.

Whole-branch review (subagent, `e2a51b9..HEAD`): **APPROVED** — spec walk
clean, no Critical/Important findings. Three Minor findings (stale comments
the diff made inaccurate: two sweep-loop headers claiming "only one wrapper
is left", one "poll's 60_000" cadence note) — fixed directly in d9b0f2a.
