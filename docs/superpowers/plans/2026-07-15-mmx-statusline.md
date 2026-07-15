# mmx-statusline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a pi extension that renders a ccstatusline-faithful, responsive, single-line footer for the pi harness, driven by pi session data plus MiniMax usage quotas from the `mmx` CLI.

**Architecture:** One extension file `pi/extensions/statusline.ts` exporting pure formatter/layout functions (unit-tested via Node TS type-stripping) plus a default `(pi) => void` that wires `ctx.ui.setFooter()`, an mmx quota poller, a git-changes refresher, and thinking-level tracking. Pure logic never imports the pi package at runtime (only `import type`), so tests load the `.ts` directly. The responsive engine measures rendered content width against the terminal width every render and degrades full → compact → wrapped-to-two-lines, never dropping a segment.

**Tech Stack:** TypeScript (pi extension, `@earendil-works/pi-coding-agent` types), Node.js built-ins, `@earendil-works/pi-tui` (`visibleWidth`, `truncateToWidth`) at runtime only. Tests: Node native `.mjs` with TS type-stripping, dependency-free.

## Global Constraints

- **No new dependencies.** Only `@earendil-works/pi-coding-agent` (type-only import), `@earendil-works/pi-tui` (runtime, already a pi peer), and Node built-ins.
- **Pure exports use `import type` only.** Any runtime pi/pi-tui import must live inside the default export function, never at module top level, or type-stripping tests break. (Mirrors `pi/extensions/ai-memory.ts`.)
- **Missing-tool = silent no-op.** If `mmx` is absent, errors, times out, or returns unparseable JSON, the statusline still renders without the usage segments. A missing tool must never break the session.
- **Colors are ccstatusline truecolor (Tango), emitted as raw SGR** `\x1b[38;2;r;g;bm…\x1b[0m` — independent of pi's theme (user config is `colorLevel: 3`). Exact hexes: brightMagenta `#ad7fa8`, brightBlue `#729fcf`, brightCyan `#34e2e2`, cyan `#06989a`. git-branch and thinking-effort are default fg (no color).
- **Test convention:** dependency-free `tests/statusline.test.mjs`, a `check(name, cond)` harness printing `ok`/`FAIL`, exit non-zero on any failure, wired into `tests/run.sh`. Run with `node tests/statusline.test.mjs`.
- **Deuteranomaly:** every segment is distinguished by glyph/label/number (`+`/`-`, `%`, `d`/`h`/`m`, branch text), never hue alone. Colors reproduce the user's own palette 1:1.
- **Commit convention:** Conventional Commits (`feat:`, `test:`, `docs:`, `chore:`).

---

### Task 1: Foundation — color palette, `paint()`, test harness

**Files:**
- Create: `pi/extensions/statusline.ts`
- Create: `tests/statusline.test.mjs`
- Modify: `tests/run.sh`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `export const COLORS: { magenta: string; blue: string; cyanBright: string; cyan: string }` — the four hex strings.
  - `export function paint(hex: string | null, text: string): string` — wraps `text` in a truecolor SGR sequence, or returns `text` unchanged when `hex` is `null`.

- [ ] **Step 1: Write the failing test**

Create `tests/statusline.test.mjs`:

```javascript
// Tests for pi/extensions/statusline.ts pure logic. Dependency-free: Node's
// native TS type-stripping loads the .ts directly (only import type is erased).
// Run: node tests/statusline.test.mjs
import { paint, COLORS } from "../pi/extensions/statusline.ts";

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
check("paint null = passthrough", paint(null, "z") === "z");

console.log(`\n${n - fails}/${n} passed`);
if (fails > 0) process.exit(1);
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/statusline.test.mjs`
Expected: FAIL — cannot resolve `../pi/extensions/statusline.ts` (file does not exist yet).

- [ ] **Step 3: Write minimal implementation**

Create `pi/extensions/statusline.ts`:

```typescript
/**
 * ai-stack — statusline extension (pi adapter)
 *
 * A ccstatusline-faithful, responsive footer for the pi harness. Reproduces the
 * user's ccstatusline segments (git branch/changes, model, thinking effort,
 * context length) and their exact Tango truecolor palette, plus MiniMax usage
 * quotas from the `mmx` CLI (block + weekly gauges). Single line, left/right
 * justified; degrades full -> compact -> two lines as the terminal narrows,
 * never dropping a segment.
 *
 * Pure formatters/layout are exported and unit-tested via Node TS type-stripping
 * (only `import type` at module scope). All runtime pi/pi-tui use lives inside
 * the default export.
 */

/** ccstatusline truecolor (Tango) palette, hex. */
export const COLORS = {
	magenta: "#ad7fa8", // brightMagenta — git-changes
	blue: "#729fcf", // brightBlue — model
	cyanBright: "#34e2e2", // brightCyan — context, session/weekly usage
	cyan: "#06989a", // cyan — reset timers
};

/** Wrap text in a truecolor SGR sequence; null hex = no color. */
export function paint(hex: string | null, text: string): string {
	if (!hex) return text;
	const r = parseInt(hex.slice(1, 3), 16);
	const g = parseInt(hex.slice(3, 5), 16);
	const b = parseInt(hex.slice(5, 7), 16);
	return `\x1b[38;2;${r};${g};${b}m${text}\x1b[0m`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/statusline.test.mjs`
Expected: PASS — `3/3 passed`.

- [ ] **Step 5: Wire into the suite**

Edit `tests/run.sh` — add after the `ai-memory.test.mjs` line:

```sh
printf '\n'
node "$HERE/statusline.test.mjs"
```

Run: `sh tests/run.sh`
Expected: all suites pass, exit 0.

- [ ] **Step 6: Commit**

```bash
git add pi/extensions/statusline.ts tests/statusline.test.mjs tests/run.sh
git commit -m "feat(pi): statusline foundation — truecolor palette + paint()"
```

---

### Task 2: `compactDuration`

**Files:**
- Modify: `pi/extensions/statusline.ts`
- Modify: `tests/statusline.test.mjs`

**Interfaces:**
- Produces: `export function compactDuration(ms: number): string` — `"1h47m"`, `"1d8h17m"`, `"3m"`; clamps ≤0 to `"0m"`. Format: `${d}d${h}h${m}m` dropping leading zero units (days shown only if ≥1 day, hours only if ≥1 hour or days present).

- [ ] **Step 1: Write the failing test**

Append to `tests/statusline.test.mjs` (before the summary block):

```javascript
import { compactDuration } from "../pi/extensions/statusline.ts";

const MIN = 60_000;
check("dur minutes only", compactDuration(3 * MIN) === "3m");
check("dur hours+minutes", compactDuration((60 + 47) * MIN) === "1h47m");
check("dur days+hours+minutes", compactDuration(((24 + 8) * 60 + 17) * MIN) === "1d8h17m");
check("dur exact hour", compactDuration(60 * MIN) === "1h0m");
check("dur zero", compactDuration(0) === "0m");
check("dur negative clamps", compactDuration(-5000) === "0m");
```

(Move all `import` lines to the top of the file with the existing import.)

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/statusline.test.mjs`
Expected: FAIL — `compactDuration` is not a function / not exported.

- [ ] **Step 3: Write minimal implementation**

Add to `pi/extensions/statusline.ts`:

```typescript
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/statusline.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add pi/extensions/statusline.ts tests/statusline.test.mjs
git commit -m "feat(pi): statusline compactDuration formatter"
```

---

### Task 3: Number formatters — `formatTokens`, `formatUsage`, `prettyModel`

**Files:**
- Modify: `pi/extensions/statusline.ts`
- Modify: `tests/statusline.test.mjs`

**Interfaces:**
- Produces:
  - `export function formatTokens(n: number, compact?: boolean): string` — `<1000` → integer string; `<1e6` → `(n/1000).toFixed(1)+"k"` (compact: `Math.round(n/1000)+"k"`); else `(n/1e6).toFixed(1)+"M"` (compact: `(n/1e6).toFixed(1)+"M"`). Matches ccstatusline's `241.4k`.
  - `export function formatUsage(remainingPercent: number, compact?: boolean): string` — shows **remaining** directly. Full: `remainingPercent.toFixed(1)+"%"` (`"66.0%"`); compact: `Math.round(remainingPercent)+"%"` (`"66%"`). ⚠ Verified used-vs-remaining against live `mmx` in Task 7.
  - `export function prettyModel(model: { id?: string; name?: string } | undefined): string` — `name` if present; else `id` with any `provider/` prefix stripped; else `"no model"`.

- [ ] **Step 1: Write the failing test**

Append tests:

```javascript
import { formatTokens, formatUsage, prettyModel } from "../pi/extensions/statusline.ts";

check("tokens below 1k", formatTokens(950) === "950");
check("tokens k one decimal", formatTokens(241_400) === "241.4k");
check("tokens k compact no decimal", formatTokens(241_400, true) === "241k");
check("tokens millions", formatTokens(2_500_000) === "2.5M");

check("usage full remaining, one decimal", formatUsage(66) === "66.0%");
check("usage compact remaining, no decimal", formatUsage(66, true) === "66%");
check("usage full remaining 100%", formatUsage(100) === "100.0%");

check("model prefers name", prettyModel({ name: "Opus 4.8", id: "x" }) === "Opus 4.8");
check("model strips provider prefix", prettyModel({ id: "minimax/MiniMax-M3" }) === "MiniMax-M3");
check("model undefined", prettyModel(undefined) === "no model");
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/statusline.test.mjs`
Expected: FAIL — functions not exported.

- [ ] **Step 3: Write minimal implementation**

```typescript
/** Token count: 950, 241.4k, 2.5M. compact drops the k decimal (241k). */
export function formatTokens(n: number, compact = false): string {
	if (n < 1000) return `${n}`;
	if (n < 1_000_000) return compact ? `${Math.round(n / 1000)}k` : `${(n / 1000).toFixed(1)}k`;
	return `${(n / 1_000_000).toFixed(1)}M`;
}

/** Usage percent REMAINING (mmx's own convention). Full "66.0%", compact "66%". */
export function formatUsage(remainingPercent: number, compact = false): string {
	return compact ? `${Math.round(remainingPercent)}%` : `${remainingPercent.toFixed(1)}%`;
}

/** Display model name: name, else id without provider prefix, else "no model". */
export function prettyModel(model: { id?: string; name?: string } | undefined): string {
	if (model?.name) return model.name;
	if (model?.id) return model.id.split("/").pop() as string;
	return "no model";
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/statusline.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add pi/extensions/statusline.ts tests/statusline.test.mjs
git commit -m "feat(pi): statusline number formatters (tokens, usage, model)"
```

---

### Task 4: `parseNumstat`

**Files:**
- Modify: `pi/extensions/statusline.ts`
- Modify: `tests/statusline.test.mjs`

**Interfaces:**
- Produces: `export function parseNumstat(stdout: string): { added: number; removed: number }` — sums tab-separated `added\tremoved\tpath` lines from `git diff HEAD --numstat`; binary rows (`-\t-\t…`) contribute 0; empty input → `{added:0, removed:0}`.

- [ ] **Step 1: Write the failing test**

```javascript
import { parseNumstat } from "../pi/extensions/statusline.ts";

check("numstat sums", JSON.stringify(parseNumstat("4\t5\tfile\n2\t0\tother\n")) === JSON.stringify({ added: 6, removed: 5 }));
check("numstat binary rows zero", JSON.stringify(parseNumstat("-\t-\timg.png\n")) === JSON.stringify({ added: 0, removed: 0 }));
check("numstat empty", JSON.stringify(parseNumstat("")) === JSON.stringify({ added: 0, removed: 0 }));
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/statusline.test.mjs`
Expected: FAIL — `parseNumstat` not exported.

- [ ] **Step 3: Write minimal implementation**

```typescript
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/statusline.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add pi/extensions/statusline.ts tests/statusline.test.mjs
git commit -m "feat(pi): statusline parseNumstat"
```

---

### Task 5: `parseQuota`

**Files:**
- Modify: `pi/extensions/statusline.ts`
- Modify: `tests/statusline.test.mjs`

**Interfaces:**
- Produces:
  - `export interface Quota { intervalRemainingPct: number; intervalEndMs: number; weeklyRemainingPct: number; weeklyEndMs: number }`
  - `export function parseQuota(json: string): Quota | null` — parses `mmx quota show --output json`, picks the `model_remains[]` row with `model_name === "general"`, maps its fields; returns `null` on malformed JSON, missing `general` row, or missing fields.

- [ ] **Step 1: Write the failing test**

```javascript
import { parseQuota } from "../pi/extensions/statusline.ts";

const QUOTA_JSON = JSON.stringify({
	model_remains: [
		{ model_name: "general", current_interval_remaining_percent: 66, end_time: 1784091600000, current_weekly_remaining_percent: 23, weekly_end_time: 1784505600000 },
		{ model_name: "video", current_interval_remaining_percent: 100, end_time: 1, current_weekly_remaining_percent: 100, weekly_end_time: 1 },
	],
});

let q = parseQuota(QUOTA_JSON);
check("quota picks general row", q && q.intervalRemainingPct === 66 && q.weeklyRemainingPct === 23);
check("quota end epochs", q && q.intervalEndMs === 1784091600000 && q.weeklyEndMs === 1784505600000);
check("quota malformed json -> null", parseQuota("{not json") === null);
check("quota no general row -> null", parseQuota(JSON.stringify({ model_remains: [{ model_name: "video" }] })) === null);
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/statusline.test.mjs`
Expected: FAIL — `parseQuota` not exported.

- [ ] **Step 3: Write minimal implementation**

```typescript
export interface Quota {
	intervalRemainingPct: number;
	intervalEndMs: number;
	weeklyRemainingPct: number;
	weeklyEndMs: number;
}

/** Parse `mmx quota show --output json`; null on any fault. */
export function parseQuota(json: string): Quota | null {
	try {
		const data = JSON.parse(json);
		const row = data?.model_remains?.find((m: { model_name?: string }) => m.model_name === "general");
		if (!row) return null;
		const q: Quota = {
			intervalRemainingPct: row.current_interval_remaining_percent,
			intervalEndMs: row.end_time,
			weeklyRemainingPct: row.current_weekly_remaining_percent,
			weeklyEndMs: row.weekly_end_time,
		};
		if (Object.values(q).some((v) => typeof v !== "number")) return null;
		return q;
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
git commit -m "feat(pi): statusline parseQuota"
```

---

### Task 6: Segment builder + responsive layout engine

**Files:**
- Modify: `pi/extensions/statusline.ts`
- Modify: `tests/statusline.test.mjs`

**Interfaces:**
- Consumes: `COLORS`, `paint`, `compactDuration`, `formatTokens`, `formatUsage` (Tasks 1–5).
- Produces:
  - `export const BRANCH_SYMBOL = "⎇"` — ccstatusline git-branch `DEFAULT_SYMBOL` (U+2387).
  - `export interface Snapshot { branch: string | null; changes: { added: number; removed: number } | null; model: string; effort: string; contextTokens: number | null; quota: Quota | null; now: number }`
  - `export interface Token { text: string; color: string | null }`
  - `export function buildGroups(s: Snapshot): { leftFull: Token[]; leftCompact: Token[]; rightFull: Token[]; rightCompact: Token[] }` — assembles the ordered token lists (segments + separators). Hidden segments (null branch/changes/contextTokens, null quota) and their separators are omitted. Compact lists use tight separators and no-decimal numbers.
  - `export function layout(g: { leftFull: Token[]; leftCompact: Token[]; rightFull: Token[]; rightCompact: Token[] }, width: number, measure: (s: string) => number, truncate: (s: string, w: number) => string): string[]` — the full → compact → wrap ladder. Returns 1 or 2 painted lines.

Separators reproduced from the user's config: git group `⎇ branch`, then `" "`, then `(+a,-b)`; group boundary `" | "`; model group `model` `","` `effort` `"-"` `tokens`; usage group `used%` `" "` `resetTimer` `" | "` `weekly%` `" "` `weeklyTimer`. Compact collapses `" | "`→`"|"` and drops number decimals.

- [ ] **Step 1: Write the failing test**

```javascript
import { buildGroups, layout, BRANCH_SYMBOL } from "../pi/extensions/statusline.ts";

// plain text of a token list (color stripped) — mirrors what layout measures
const plain = (toks) => toks.map((t) => t.text).join("");

const snap = {
	branch: "main",
	changes: { added: 4, removed: 5 },
	model: "Opus 4.8",
	effort: "high",
	contextTokens: 241_400,
	quota: { intervalRemainingPct: 66, intervalEndMs: 1_000_000, weeklyRemainingPct: 23, weeklyEndMs: 100_000_000 },
	now: 0,
};
let g = buildGroups(snap);
check("left full has branch+symbol", plain(g.leftFull).startsWith(`${BRANCH_SYMBOL} main`));
check("left full has changes", plain(g.leftFull).includes("(+4,-5)"));
check("left full has model+effort+tokens", plain(g.leftFull).includes("Opus 4.8,high-241.4k"));
check("right full has remaining% and timers", plain(g.rightFull).includes("66.0%") && plain(g.rightFull).includes("16m"));
check("left compact tightens tokens", plain(g.leftCompact).includes("241k"));
check("right compact tightens percent", plain(g.rightCompact).includes("66%"));

// hidden segments omitted
let g2 = buildGroups({ ...snap, changes: null, contextTokens: null, quota: null });
check("no changes segment when null", !plain(g2.leftFull).includes("(+"));
check("no tokens segment when null", !plain(g2.leftFull).includes("241"));
check("empty right group when quota null", g2.rightFull.length === 0);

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
check("layout compact one line", comp.length === 1 && comp[0].includes("br") && comp[0].includes("us"));

let wrap = layout({ leftFull: L, leftCompact: Lc, rightFull: R, rightCompact: Rc }, 3, meas, trunc);
check("layout wraps to two lines", wrap.length === 2 && wrap[0] === "br" && wrap[1] === "us");

let tr = layout({ leftFull: L, leftCompact: [{ text: "brnch", color: null }], rightFull: R, rightCompact: [{ text: "usg", color: null }] }, 3, meas, trunc);
check("layout truncates group past terminal", tr.length === 2 && tr[0] === "brn" && tr[1] === "usg");
```

Note: reset timer for `intervalEndMs:1_000_000, now:0` = 1,000,000 ms = 16m40s → `compactDuration` = `"16m"`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/statusline.test.mjs`
Expected: FAIL — `buildGroups`/`layout`/`BRANCH_SYMBOL` not exported.

- [ ] **Step 3: Write minimal implementation**

```typescript
/** ccstatusline git-branch DEFAULT_SYMBOL (U+2387). */
export const BRANCH_SYMBOL = "⎇";

export interface Snapshot {
	branch: string | null;
	changes: { added: number; removed: number } | null;
	model: string;
	effort: string;
	contextTokens: number | null;
	quota: Quota | null;
	now: number;
}

export interface Token {
	text: string;
	color: string | null;
}

const sep = (text: string): Token => ({ text, color: null });

export function buildGroups(s: Snapshot): {
	leftFull: Token[];
	leftCompact: Token[];
	rightFull: Token[];
	rightCompact: Token[];
} {
	const left = (compact: boolean): Token[] => {
		const out: Token[] = [];
		if (s.branch) out.push({ text: `${BRANCH_SYMBOL} ${s.branch}`, color: null });
		if (s.changes) {
			if (out.length) out.push(sep(" "));
			out.push({ text: `(+${s.changes.added},-${s.changes.removed})`, color: COLORS.magenta });
		}
		// group boundary
		if (out.length) out.push(sep(compact ? "|" : " | "));
		out.push({ text: s.model, color: COLORS.blue });
		out.push(sep(","));
		out.push({ text: s.effort, color: null });
		if (s.contextTokens != null) {
			out.push(sep("-"));
			out.push({ text: formatTokens(s.contextTokens, compact), color: COLORS.cyanBright });
		}
		return out;
	};
	const right = (compact: boolean): Token[] => {
		if (!s.quota) return [];
		return [
			{ text: formatUsage(s.quota.intervalRemainingPct, compact), color: COLORS.cyanBright },
			sep(" "),
			{ text: compactDuration(s.quota.intervalEndMs - s.now), color: COLORS.cyan },
			sep(compact ? "|" : " | "),
			{ text: formatUsage(s.quota.weeklyRemainingPct, compact), color: COLORS.cyanBright },
			sep(" "),
			{ text: compactDuration(s.quota.weeklyEndMs - s.now), color: COLORS.cyan },
		];
	};
	return { leftFull: left(false), leftCompact: left(true), rightFull: right(false), rightCompact: right(true) };
}

const plainWidth = (toks: Token[], measure: (s: string) => number): number => measure(toks.map((t) => t.text).join(""));
const paintTokens = (toks: Token[]): string => toks.map((t) => paint(t.color, t.text)).join("");

export function layout(
	g: { leftFull: Token[]; leftCompact: Token[]; rightFull: Token[]; rightCompact: Token[] },
	width: number,
	measure: (s: string) => number,
	truncate: (s: string, w: number) => string,
): string[] {
	// One justified line if the groups + a >=1 space gap fit; null otherwise.
	const oneLine = (l: Token[], r: Token[]): string | null => {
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
	return [line(g.leftFull, g.leftCompact), line(g.rightFull, g.rightCompact)];
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/statusline.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add pi/extensions/statusline.ts tests/statusline.test.mjs
git commit -m "feat(pi): statusline segment builder + responsive layout engine"
```

---

### Task 7: pi wiring — footer factory, mmx poller, refreshers, events

**Files:**
- Modify: `pi/extensions/statusline.ts`

**Interfaces:**
- Consumes: all pure exports (Tasks 1–6). Runtime imports (inside the default export scope only): `visibleWidth`, `truncateToWidth` from `@earendil-works/pi-tui`; `type ExtensionAPI` from `@earendil-works/pi-coding-agent`.
- Produces: `export default async function (pi: ExtensionAPI): Promise<void>`.

This task is verified live (Task 8), not by unit tests — it is thin glue, consistent with how `ai-memory.ts`'s handler is left to live verification. No new pure logic.

- [ ] **Step 1: Add the type-only import at module top**

At the very top of `pi/extensions/statusline.ts`, above `COLORS`:

```typescript
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
```

(`ctx` in the `session_start` and `turn_end` handlers is inferred from the handler signature — no explicit `ExtensionContext` annotation is needed.)

- [ ] **Step 2: Implement the default export**

Append to `pi/extensions/statusline.ts`:

```typescript
const POLL_MS = 60_000; // mmx quota refresh
const TICK_MS = 30_000; // liveness re-render so timers count down while idle
const MMX_TIMEOUT_MS = 8_000;

export default async function (pi: ExtensionAPI) {
	const { truncateToWidth, visibleWidth } = await import("@earendil-works/pi-tui");
	let thinkingLevel = "";
	let quota: Quota | null = null;
	let changes: { added: number; removed: number } | null = null;

	pi.on("thinking_level_select", async (event) => {
		thinkingLevel = event.level;
	});

	// exec lives on the ExtensionAPI (pi.exec), NOT on ctx. ExecResult fields
	// are { stdout, stderr, code, killed } — success is `code === 0`.
	const refreshQuota = async () => {
		try {
			const res = await pi.exec("mmx", ["quota", "show", "--output", "json", "--non-interactive"], { timeout: MMX_TIMEOUT_MS });
			if (res.code === 0) quota = parseQuota(res.stdout);
		} catch {
			/* missing tool / timeout: leave last known quota, never throw */
		}
	};

	const refreshChanges = async () => {
		try {
			const res = await pi.exec("git", ["diff", "HEAD", "--numstat"], { timeout: 3_000 });
			changes = res.code === 0 ? parseNumstat(res.stdout) : null;
		} catch {
			changes = null;
		}
	};

	pi.on("session_start", async (_event, ctx) => {
		thinkingLevel = pi.getThinkingLevel();
		await Promise.all([refreshQuota(), refreshChanges()]);

		ctx.ui.setFooter((tui, _theme, footerData) => {
			const unsubBranch = footerData.onBranchChange(() => {
				void refreshChanges();
				tui.requestRender();
			});
			const poll = setInterval(() => void refreshQuota().then(() => tui.requestRender()), POLL_MS);
			const tick = setInterval(() => tui.requestRender(), TICK_MS);
			return {
				dispose() {
					unsubBranch();
					clearInterval(poll);
					clearInterval(tick);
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
						quota,
						now: Date.now(),
					};
					return layout(buildGroups(snap), width, visibleWidth, truncateToWidth);
				},
			};
		});
	});

	pi.on("turn_end", async () => {
		await refreshChanges();
	});
}
```

The runtime value import must be **dynamic**, not a static top-level `import { … } from "@earendil-works/pi-tui"`. Node's ESM loader resolves a module's entire static import graph at link time — before any code runs — and this repo has no `node_modules`, so a static import of `@earendil-works/pi-tui` would make the bare `node tests/statusline.test.mjs` run fail at load time even though the binding is only ever used inside the default export. The `await import("@earendil-works/pi-tui")` above is the **first statement** of the (now `async`) default export, so resolution is deferred until the default export actually runs — which the pure-export unit tests never trigger. This is safe for pi's real extension loader too: pi awaits the factory before wiring events, so the dynamic import resolves before anything needs `truncateToWidth`/`visibleWidth`.

- [ ] **Step 3: Confirm unit tests still pass (no runtime import leak)**

Run: `node tests/statusline.test.mjs`
Expected: PASS — the pure-export tests still load the `.ts` fine. If this errors on the `pi-tui` import, the test is accidentally importing the default export; fix the test imports to name only pure functions.

- [ ] **Step 4: Typecheck the extension against pi types**

Run: `cd /var/home/user/Development/Projects/fiatcode/ai-stack && npx --yes tsc --noEmit --skipLibCheck --moduleResolution bundler --module esnext --target es2022 pi/extensions/statusline.ts 2>&1 | head -30`
Expected: no errors referencing `statusline.ts`. (Resolve any `ExecResult` field-name mismatches — e.g. `stdout`/`exitCode` — against `dist/core/exec.d.ts` if tsc flags them.)

- [ ] **Step 5: Commit**

```bash
git add pi/extensions/statusline.ts
git commit -m "feat(pi): statusline pi wiring — footer, mmx poller, refreshers"
```

---

### Task 8: Live verification, settings + README wiring

**Files:**
- Modify: `pi/settings.example.json`
- Modify: `pi/README.md`

**Interfaces:**
- Consumes: the finished extension.
- Produces: documented, installable extension.

- [ ] **Step 1: Register the extension in the example settings**

Read `pi/settings.example.json`; add `pi/extensions/statusline.ts` to the `extensions` array alongside `ai-memory.ts` and `model-ladder.ts` (use the same path style as the existing entries).

- [ ] **Step 2: Live-verify in pi**

Launch pi in this repo (`pi`) with the extension enabled and confirm:
- footer renders on a wide terminal: `⎇ <branch> (+a,-b) | <model>,<effort>-<ctx>   <used%> <timer> | <weekly%> <timer>`;
- narrowing the terminal switches to compact, then wraps to two lines — nothing truncated until absurdly narrow;
- checking out a long-named branch compacts and springs back on return;
- `mmx quota show --output json` values match the two gauges; the block timer counts down over ~1 min;
- **confirm used-vs-remaining:** compare the displayed `%` to `mmx quota show`. If the statusline shows the *remaining* figure instead of used, flip `formatUsage` to `return compact ? ... Math.round(remainingPercent) ... : remainingPercent.toFixed(1)` and re-run Task 3 tests (update expectations) — a one-line change;
- temporarily rename `mmx` on PATH (or run where it is absent) → statusline still renders without the usage segments, no crash.

- [ ] **Step 3: Document in the README**

Add a bullet to `pi/README.md` under the pi-specific glue list (near `ai-memory.ts`/`model-ladder.ts`), describing `extensions/statusline.ts`: a ccstatusline-faithful responsive footer (git branch/changes, model, thinking effort, context length, and MiniMax block+weekly usage gauges from `mmx quota`), pi/MiniMax-specific because of the `mmx` dependency, so it lives here rather than in shared doctrine.

- [ ] **Step 4: Run the full suite**

Run: `sh tests/run.sh`
Expected: all suites pass, exit 0.

- [ ] **Step 5: Commit**

```bash
git add pi/settings.example.json pi/README.md
git commit -m "docs(pi): register + document statusline extension"
```

---

## Self-Review

**Spec coverage:**
- Segment mapping (git branch/changes, model, effort, context, mmx gauges) → Tasks 3–7. ✓
- git-review dropped → resolved (GitHub-PR-specific, renders empty otherwise); documented in this plan, not built. ✓
- skills segment dropped → not built (no pi API). ✓
- Truecolor 1:1 palette → Task 1 `COLORS`/`paint`. ✓
- Responsive compact→wrap, content-aware → Task 6 `layout`. ✓
- mmx interval poll + live-ticking timers via `end_time` epochs → Task 7 poller + `now` in `render`. ✓
- Missing-tool no-op → Task 7 try/catch; Task 8 verification. ✓
- used-vs-remaining verify-live → Task 3 note + Task 8 Step 2. ✓
- Test convention (dependency-free, `run.sh`) → Task 1. ✓
- Settings + README wiring → Task 8. ✓

**Placeholder scan:** none. Every code step carries complete, runnable content.

**Type consistency:** `Quota` (Task 5) consumed by `Snapshot`/`buildGroups` (Task 6) and the poller (Task 7). `Snapshot`, `Token`, `buildGroups`, `layout`, `paint`, `COLORS`, `formatTokens`, `formatUsage`, `compactDuration`, `prettyModel`, `parseNumstat`, `parseQuota`, `BRANCH_SYMBOL` names are consistent across tasks. `exec` is `pi.exec` (on `ExtensionAPI`); `ExecResult` fields are `{ stdout, stderr, code, killed }`, success is `code === 0` — verified against `dist/core/exec.d.ts`.

---

## Increment A: token/cache stats line (folds into PR #8)

Restores pi's native token/cache readout as a dedicated second footer line.
See the spec's "Increment: token/cache stats line" section. Same conventions
and Global Constraints as above.

### Task 9: stats formatters — `sumTokenStats`, `buildStatsLine`

**Files:**
- Modify: `pi/extensions/statusline.ts`
- Modify: `tests/statusline.test.mjs`

**Interfaces:**
- Produces:
  - `export interface TokenStats { input: number; output: number; cacheRead: number; cacheWrite: number; hitRate: number | null }`
  - `export function sumTokenStats(usages: { input: number; output: number; cacheRead: number; cacheWrite: number }[]): TokenStats` — sums each field; `hitRate` = the LAST usage's `cacheRead/(input+cacheRead+cacheWrite)*100`, or `null` when there are no usages or the last usage's prompt-token total is 0.
  - `export function buildStatsLine(s: TokenStats, compact?: boolean): string` — plain text `↑<in> ↓<out> R<cr> W<cw> CH<hit>%`; omits output/R/W/CH parts whose value is 0; CH shown only when `(cacheRead>0||cacheWrite>0) && hitRate!==null`; uses `formatTokens(n, compact)`; hitRate is `hitRate.toFixed(1)` full, `Math.round(hitRate)` compact. Always emits at least `↑<input>`.

- [ ] **Step 1: Write the failing test**

Append to `tests/statusline.test.mjs` (before the summary block; move the new `import` to the top import line):

```javascript
import { sumTokenStats, buildStatsLine } from "../pi/extensions/statusline.ts";

const usages = [
	{ input: 100, output: 20, cacheRead: 300, cacheWrite: 50 },
	{ input: 200, output: 40, cacheRead: 600, cacheWrite: 0 },
];
const st = sumTokenStats(usages);
check("stats sums fields", st.input === 300 && st.output === 60 && st.cacheRead === 900 && st.cacheWrite === 50);
check("stats hitRate = latest msg", st.hitRate === 75); // 600/(200+600+0)*100
check("stats empty -> zero + null hit", (() => { const z = sumTokenStats([]); return z.input === 0 && z.hitRate === null; })());
check("stats zero prompt -> null hit", sumTokenStats([{ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }]).hitRate === null);

check("statsline full", buildStatsLine(st) === "↑300 ↓60 R900 W50 CH75.0%");
check("statsline compact hitrate no decimal", buildStatsLine(st, true) === "↑300 ↓60 R900 W50 CH75%");
check("statsline omits zero parts", buildStatsLine({ input: 100, output: 0, cacheRead: 0, cacheWrite: 0, hitRate: null }) === "↑100");
```

- [ ] **Step 2: Run to verify it fails** — `node tests/statusline.test.mjs` → FAIL (not exported).

- [ ] **Step 3: Implement**

```typescript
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
		const prompt = u.input + u.cacheRead + u.cacheWrite;
		t.hitRate = prompt > 0 ? (u.cacheRead / prompt) * 100 : null;
	}
	return t;
}

export function buildStatsLine(s: TokenStats, compact = false): string {
	const parts = [`↑${formatTokens(s.input, compact)}`];
	if (s.output) parts.push(`↓${formatTokens(s.output, compact)}`);
	if (s.cacheRead) parts.push(`R${formatTokens(s.cacheRead, compact)}`);
	if (s.cacheWrite) parts.push(`W${formatTokens(s.cacheWrite, compact)}`);
	if ((s.cacheRead > 0 || s.cacheWrite > 0) && s.hitRate !== null) {
		parts.push(`CH${compact ? Math.round(s.hitRate) : s.hitRate.toFixed(1)}%`);
	}
	return parts.join(" ");
}
```

- [ ] **Step 4: Run to verify pass** — `node tests/statusline.test.mjs`; then `sh tests/run.sh`.

- [ ] **Step 5: Commit** — `git commit -m "feat(pi): statusline token/cache stats formatters"`

### Task 10: wire the stats line into the footer

**Files:**
- Modify: `pi/extensions/statusline.ts`

**Interfaces:**
- Consumes: `sumTokenStats`, `buildStatsLine`, `paint`, `COLORS`, existing `layout`/`buildGroups`, runtime `visibleWidth`/`truncateToWidth`.

Verified live (not unit-tested), like the rest of the wiring.

- [ ] **Step 1: Add cached state + refresher**

In the default export, add `let tokenStats: TokenStats = sumTokenStats([]);` and a refresher that reads assistant-message usages from the session:

```typescript
const refreshTokenStats = () => {
	const usages = ctx.sessionManager
		.getEntries()
		.filter((e) => e.type === "message" && e.message.role === "assistant")
		.map((e) => (e as { message: { usage: TokenStats } }).message.usage);
	tokenStats = sumTokenStats(usages);
};
```
Call `refreshTokenStats()` in `session_start` (after seeding thinking level) and in the existing `turn_end` handler (alongside `refreshChanges()`). `ctx` is available in `session_start`; for `turn_end`, add `ctx` to that handler's signature.

- [ ] **Step 2: Append the stats line in `render()`**

After computing `const mainLines = layout(buildGroups(snap), width, visibleWidth, truncateToWidth);`:

```typescript
if (tokenStats.input === 0 && tokenStats.cacheRead === 0 && tokenStats.output === 0) {
	return mainLines; // no activity yet — no stats line
}
let statsText = buildStatsLine(tokenStats);
if (visibleWidth(statsText) > width) statsText = buildStatsLine(tokenStats, true);
if (visibleWidth(statsText) > width) statsText = truncateToWidth(statsText, width);
return [...mainLines, paint(COLORS.gray, statsText)];
```

- [ ] **Step 3: Typecheck** — `npx --yes --package typescript tsc --noEmit --skipLibCheck --moduleResolution bundler --module esnext --target es2022 pi/extensions/statusline.ts` (resolve any `statusline.ts` errors; the `getEntries` entry cast may need the real `SessionEntry` shape — narrow via `e.type === "message"`).

- [ ] **Step 4: Unit suite still green** — `node tests/statusline.test.mjs`.

- [ ] **Step 5: Commit** — `git commit -m "feat(pi): render token/cache stats as a dedicated footer line"`

- [ ] **Step 6: Live-verify** — stats line appears below the main line after a turn; shows `↑ ↓ R W CH%`; compacts/truncates on narrow width; hidden before any turn.
