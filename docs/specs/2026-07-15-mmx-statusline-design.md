# mmx-statusline — a ccstatusline-faithful footer for pi

**Date:** 2026-07-15
**Status:** Design approved, pending spec review
**Location:** `pi/extensions/statusline.ts` (new), `tests/statusline.test.mjs` (new)

## Goal

Give the pi harness a render engine that reproduces the user's existing
[ccstatusline](https://github.com/sirmalloc/ccstatusline) statusline — same
segments, same colors — as a single, left/right-justified footer line, plus a
data source ccstatusline doesn't have: MiniMax usage quotas via the `mmx` CLI.

Scope is the **render engine only**. Explicitly *not* building ccstatusline's
interactive TUI configurator, theme picker, or drag-and-drop segment editor.
Configuration is a plain declarative segment list at the top of the extension.

Non-goals: cost segment (user is on a token plan, not pay-as-you-go — omitted);
powerline separators (disabled in the user's config); the `skills` segment (no
pi API exposes the active skill — see Open Decisions, resolved).

## Background

### How pi exposes a statusline

pi extensions are TypeScript modules with a single default export
`(pi: ExtensionAPI) => void`, loaded via the `extensions` setting. They live
beside the existing `pi/extensions/ai-memory.ts` and `model-ladder.ts`, share
their conventions (no new dependencies, silent no-op on missing inputs), and are
tested the same way (see Testing).

The footer is owned via `ctx.ui.setFooter(factory)`. The factory receives
`(tui, theme, footerData)` and returns a component with:

- `render(width: number): string[]` — returns an **array of lines** (multi-line
  is native), given the current terminal column count.
- `invalidate()` and an optional `dispose()`.

`footerData` (a `ReadonlyFooterDataProvider`) exposes data not otherwise
reachable: `getGitBranch(): string | null` and `onBranchChange(cb): () => void`
(reactive — fires on checkout). Everything else comes from `ctx` and `pi`.

### Source of each datum

| Datum | Source | Sync in `render()`? |
| --- | --- | --- |
| git branch | `footerData.getGitBranch()` | yes (reactive) |
| git changes `(+N,-N)` | `git diff --numstat` via `ctx.exec` | no — cached, refreshed |
| model name | `ctx.model?.name ?? ctx.model?.id` | yes |
| thinking effort | `pi.getThinkingLevel()` + `thinking_level_select` event | yes (from stored state) |
| context length | `ctx.getContextUsage()?.tokens` | yes |
| mmx quotas | `mmx quota show --output json` via `ctx.exec` | no — polled, cached |

`ctx.getContextUsage()` returns `{ tokens: number | null, contextWindow,
percent }`. `tokens` is `null` right after compaction until the next response;
the context segment renders nothing in that window.

### mmx quota shape

`mmx quota show --output json` returns `model_remains[]`; the row with
`model_name === "general"` is the text-generation window. Relevant fields:

- `current_interval_remaining_percent` (0–100) + `end_time` (epoch ms) — the
  rolling block window.
- `current_weekly_remaining_percent` + `weekly_end_time` (epoch ms) — the weekly
  window.

Because mmx gives absolute `end_time` epochs, the reset-timer segments can tick
down live between polls: remaining = `end_time − Date.now()`, computed each
render. (Extensions are ordinary Node — `Date.now()` is available.)

## The user's ccstatusline config → pi mapping

Decoded from `~/.config/ccstatusline/settings.json` (version 3, `colorLevel: 3`
truecolor, powerline disabled). Three ccstatusline lines flatten onto one pi
line: identity (lines 1–2) goes **left**, usage (line 3) goes **right**.

Colors are the ccstatusline truecolor (Tango) values, emitted as raw SGR
`\x1b[38;2;r;g;bm … \x1b[0m` — independent of pi's theme, so they match 1:1.
`visibleWidth`/`truncateToWidth` from `@earendil-works/pi-tui` are ANSI-aware, so
the escape codes never corrupt layout math.

| Order | Segment | Color | truecolor | Notes |
| --- | --- | --- | --- | --- |
| L1 | git-review | brightGreen | `#8ae234` | metadata hides title/status/no-git → renders minimally; match ccstatusline source |
| L2 | git-branch | gray | `#8c8c8c` | config color `""` → rendered gray (matched live against ccstatusline) |
| L3 | git-changes | brightMagenta | `#ad7fa8` | `(+insertions,-deletions)` |
| L4 | model | brightBlue | `#729fcf` | `rawValue: true` (no label) |
| L5 | thinking-effort | gray | `#8c8c8c` | `rawValue: true` |
| L6 | context-length | brightCyan | `#34e2e2` | `rawValue: true`; shows used/window, e.g. `36.8k/1.0M` (`getContextUsage().tokens`/`.contextWindow`) |
| R1 | session-usage | brightCyan | `#34e2e2` | block % remaining (see Open Decisions) |
| R2 | reset-timer | cyan | `#06989a` | compact `1h47m` |
| R3 | weekly-usage | brightCyan | `#34e2e2` | week % remaining |
| R4 | weekly-reset-timer | cyan | `#06989a` | compact `1d8h17m` |

Separators reproduced from config: within git `" | "` then `" "`; within model
`","`, `"-"`, and default `" | "`; within usage `" "` and default `" | "`. The
left/right group boundary uses the default `" | "`. Separators render in gray
`#8c8c8c` (like git-branch/thinking-effort).

**Deuteranomaly note (user has red-green color blindness):** every segment
carries a glyph/label/number that distinguishes it independent of hue (`+`/`-`
signs, `%`, `h`/`m`/`d` in timers, branch text). No state is encoded by color
alone, so the line stays legible in greyscale. The colors reproduce the user's
own chosen ccstatusline palette 1:1 as requested.

## Architecture

Four units, boundaried so the pure logic is testable without loading pi.

### 1. Pure formatters (`export`ed, unit-tested, `import type` only)

No runtime import of the pi package, so Node's TS type-stripping can load the
module directly in tests (mirrors `ai-memory.ts`). Functions:

- `compactDuration(ms: number): string` → `"1h47m"`, `"1d8h17m"`, `"3m"`.
- `formatTokens(n: number): string` → `"241.4k"` (match ccstatusline's format).
- `parseNumstat(stdout: string): { added: number; removed: number }` — sums the
  numstat columns; binary rows (`-`) contribute 0.
- `parseQuota(json: string): { intervalPct, intervalEndMs, weeklyPct,
  weeklyEndMs } | null` — picks the `general` row; returns `null` on any parse
  failure or missing row.
- `prettyModel(model): string` — display name.
- `paint(hex: string | null, text: string): string` — SGR wrap; `null` = no
  color.
- `assemble(segments, width): string[]` — the responsive layout engine (below).

### 2. State store

Holds values not synchronously available in `render()`:

- `thinkingLevel` — seeded from `pi.getThinkingLevel()` at
  `session_start`, updated on `thinking_level_select`.
- `quota` — latest `parseQuota` snapshot (or `null`).
- `gitChanges` — latest `parseNumstat` result (or `null` when not a repo).

### 3. Async refreshers

- **mmx poller**: `setInterval(~60_000ms)` → `ctx.exec("mmx", ["quota", "show",
  "--output", "json"], { timeout })` → `parseQuota` → store → `tui.requestRender()`.
  Runs once immediately on start. Silent no-op on non-zero exit, timeout, or
  unparseable output (matches the "a missing tool must not break the session,
  only forgo the baseline" contract from `ai-memory.ts`).
- **git-changes refresher**: `git diff --numstat` via `ctx.exec`, refreshed on
  `turn_end` and on `footerData.onBranchChange`. Cheap and local.
- **liveness tick**: a `setInterval(~30_000ms)` calling `tui.requestRender()` so
  the reset timers keep counting down while the session is idle.

All intervals and subscriptions are torn down in the component's `dispose()` and
on `session_shutdown`.

### 4. Footer factory + responsive layout engine

`assemble(segments, width)` implements the approved **compact → wrap** ladder.
Each segment is a record `{ id, color, priority, full(): string | null,
compact(): string | null, group: "left" | "right" }`. A segment returning `null`
is hidden (e.g. context length during the post-compaction window, git-changes
outside a repo).

Ladder, re-evaluated every render:

1. **Full, one line.** Build left and right strings from `full()`, join each
   group with its separators, place them left/right-justified with an expanding
   space gap. If `visibleWidth(line) ≤ width`, done.
2. **Compact, one line.** Rebuild using `compact()` forms and tightened
   separators (`" | "` → `"|"`). If it now fits, done.
3. **Wrap to two lines.** Line 1 = left group, line 2 = right group, each laid
   out independently (and each may itself use compact forms if that group alone
   overflows). This is the graceful degradation back toward the original stacked
   ccstatusline look.
4. **Last resort.** If a single group still exceeds `width` even compact
   (pathological narrowness), `truncateToWidth` that group with an ellipsis.
   This is the only path that ever hides characters, and only at widths too
   small to show one group.

The trigger is always content-vs-width: `visibleWidth(assembled)` is measured
live against the `width` pi passes in, so a long branch name on a wide terminal
compacts just as a short branch on a narrow one stays full, and it springs back
when content shrinks.

Compact forms (initial; tuned during implementation against real widths):

- separators collapse to single chars;
- `formatTokens` drops the decimal (`241k`);
- percentages drop the decimal (`34%`);
- `compactDuration` already compact.

## Testing

Follows the repo convention (`tests/ai-memory.test.mjs`): dependency-free,
Node native TS type-stripping importing the pure exports directly, a tiny
`check(name, cond)` harness printing `ok`/`FAIL`, wired into `tests/run.sh`.

TDD, red first, per unit:

- `compactDuration`: sub-hour, hours+minutes, days+hours+minutes, zero/negative
  (clamp to `0m`).
- `formatTokens`: below 1k, thousands with one decimal, the compact no-decimal
  form, rounding boundaries.
- `parseNumstat`: multiple files, added-only, removed-only, binary (`-`) rows,
  empty output.
- `parseQuota`: valid `general` row, missing `general` row, malformed JSON,
  used-vs-remaining conversion — all return the documented shape or `null`.
- `assemble`: fits-full stays full; too-wide-for-full goes compact; too-wide-for
  -compact wraps to two lines; a hidden (`null`) segment drops with its
  separator; pathological narrowness truncates only the overflowing group.
  Widths are asserted with `visibleWidth` so color codes are excluded.

The pi wiring (poller, event handlers, `setFooter` registration, `ctx.exec`
calls) is thin glue and is verified by running pi live, not unit-tested —
consistent with how `ai-memory.ts`'s `before_agent_start` handler is left to
live verification while its `sliceHubForProject`/`projectKey` logic is unit
tested.

Live verification checklist: footer renders on a wide terminal; shrinking the
terminal triggers compact then wrap; checking out a long-named branch
compacts/springs back; `mmx quota` values appear and the block timer ticks down;
`mmx` absent → statusline still renders without the usage segments.

## Open decisions (resolved)

1. **`skills` segment** — dropped. No pi API exposes the currently-active skill;
   it is `hideWhenEmpty` in ccstatusline so usually invisible anyway.
2. **used vs. remaining %** — initial idea was to convert to *used* (`100 −
   remaining`) to match ccstatusline's session/weekly-usage convention. A live
   `mmx quota show` reading during implementation showed the gauges should
   instead display *remaining* percent — mmx's own convention — so the
   statusline renders `remainingPercent` directly, superseding the used-%
   plan.
3. **git-review exact render** — metadata hides title/status/no-git; match
   ccstatusline's source rendering exactly rather than guess. Resolve by reading
   the ccstatusline bundle during implementation.
4. **Responsive degradation** — compact → wrap, content-aware (measures real
   rendered width against terminal width every render), never drops a segment,
   truncates only at pathological narrowness.

## Wiring (README + settings)

After the extension lands, add it to `pi/extensions` in `settings.example.json`
alongside `ai-memory.ts` and `model-ladder.ts`, and document it in `pi/README.md`
under the pi-specific glue list (it is pi/MiniMax-specific because of the `mmx`
dependency, so it belongs here, not in shared doctrine).

## Increment: token/cache stats line (folded into PR #8)

Because our `setFooter` replaces pi's built-in footer, it displaces pi's native
token/cache readout. This increment restores it as a **dedicated second footer
line** (the main line is unchanged; stats never render inline with it).

**Cluster (pi-exact glyphs, ANSI bright-black / SGR 90 — dimmer than the main
`#8c8c8c` segments):**
`↑<input> ↓<output> R<cacheRead> W<cacheWrite> CH<hitRate>%`, parts joined by a
single space. Each of output/R/W/CH is omitted when its total is 0 (matches
pi). **Cache hit rate is the LATEST assistant message's** `cacheRead /
(input + cacheRead + cacheWrite) * 100` — not a cumulative average (matches
pi's footer).

**Data:** summed over `sessionManager.getEntries()` assistant messages'
`usage.{input,output,cacheRead,cacheWrite}`, cached in state and recomputed on
`session_start` + `turn_end` (never per-render). The whole stats line is hidden
until there is token activity (avoids a lonely `↑0`).

**Layout:** independent of the main line. `render()` returns
`[...layout(mainGroups), statsLine]`. The stats line picks full form if it fits
`width`, else compact (decimals dropped), else `truncateToWidth`. No change to
the existing `layout` engine or the L/G groups. The footer applies a 1-space
gutter (leading+trailing) to every line, main and stats alike.
