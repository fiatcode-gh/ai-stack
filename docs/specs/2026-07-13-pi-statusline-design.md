# Add a pi statusline extension to ai-stack

**Date:** 2026-07-13
**Status:** approved (design)
**Repo:** `ai-stack` (`git.fiatcode.dev/fiatcode/ai-stack` → Forgejo)
**Branch:** `feat/pi-statusline` (orthogonal to the merged `feat/pi-adapter`)

## Why

The pi harness (`@earendil-works/pi-coding-agent`) ships a built-in footer
that shows model + token stats, but it's a single line and the layout is fixed.
Claude Code users coming from `ccstatusline` (which renders three themed
lines — git / model+context+skills / tokens+cost+usage-timers — configured
via `~/.config/ccstatusline/settings.json`) get a richer, customizable
statusline by default. Without an equivalent, pi users either accept the
default or hand-write a `custom-footer.ts` extension each time.

There is a pi example at
`examples/extensions/custom-footer.ts` that shows model + tokens + git
branch, and a `status-line.ts` that uses `ctx.ui.setStatus`. The gap is a
**single drop-in extension** that composes the ccstatusline vocabulary on
top of pi's surfaces (`setFooter`, `setStatus`, `theme.fg`, `footerData`),
following the project's existing extension conventions (`ai-memory.ts`,
`model-ladder.ts`).

## Decisions (settled)

- **Scope: hardcoded three-line layout, no JSON config layer.** A future
  v2 could read `~/.config/pi/statusline.json` and ship a segment
  vocabulary; for v1, the layout is fixed and lives in the file. Keeps
  the extension small (~150 LOC), avoids designing a schema we don't yet
  have field data for, and matches the project's "smallest useful piece
  first" pattern. (See "Ripple" for the v2 shape.)
- **Replaces the built-in footer via `ctx.ui.setFooter(factory)`, not
  `setStatus`.** `setStatus` appends to the default footer, which means
  the user still sees pi's default line + our extra bits. The ccstatusline
  shape is a *replacement*, not an augmentation. The footer factory
  returns `string[]` so multi-line is native — no special-casing needed.
- **Glyph-first color encoding.** Every state segment carries a glyph
  prefix (`● ▲ ■ ◆ ◇ + ~ !`) so the line parses in a greyscale terminal
  and stays legible for colorblind users. Theme colors are applied
  second, for emphasis — not as the primary signal.
- **Cost segment dropped, cache stats replace it.** Claude Code's
  `session-usage` / `weekly-usage` / `reset-timer` segments reflect
  Anthropic's rate-limit windows; pi has no analogous surface and
  surfacing a fake one would be misleading. `cacheRead` / cache-hit%
  (read from `usage.cacheRead` and computed against `input + cacheRead`)
  is the actually-useful metric for an LLM power-user — it directly
  translates to dollars and to whether a long session will be viable.
- **Thinking segment shows the level, not just on/off.** pi exposes
  `pi.getThinkingLevel()` returning `"off" | "minimal" | "low" |
  "medium" | "high" | "xhigh" | "max"`, and `pi.on("thinking_level_select", ...)`
  fires on every change. The segment shows the level (`◆high`,
  `◇off`) — the `◆` filled vs `◇` outline is shape-only encoding for
  the on/off axis, level text gives the value.
- **Git cache: 5s TTL, single-flight.** Matches ccstatusline's
  `gitCacheTtlSeconds: 5` exactly. Single-flight via a `Map<cwd, Promise>`
  so concurrent renders share the same in-flight `git status --porcelain`
  call. Cheap on small repos, safe on big ones.
- **Toggle command `/statusline on|off`.** Lets the user A/B between the
  custom footer and pi's default without uninstalling the extension.
  Implemented as a `pi.registerCommand("statusline", ...)` handler that
  swaps between calling `ctx.ui.setFooter(factory)` and `ctx.ui.setFooter(undefined)`.
- **Reactivity wiring:** `footerData.onBranchChange` (git),
  `pi.on("turn_end")` (tokens/cache changed), `pi.on("model_select")`
  (model/context/thinking changed), `pi.on("thinking_level_select")`
  (level changed). No setInterval — every segment that needs refresh
  has an event source. Cache-hit% recomputes on every turn, which is
  the right cadence anyway.

## Scope — what changes

### New file `pi/extensions/statusline.ts`

Single TypeScript file, ~150 LOC. Replaces the built-in footer via
`ctx.ui.setFooter(factory)`. The factory's `render(width)` returns three
lines:

```
●main  +2 ~3 !1                                  ← line 1: git branch + staged/modified/untracked
minimax/MiniMax-M3  42k ctx  ◆high                ← line 2: model + context + thinking level
↑12.4k ↓3.1k R632k CH87.3%                       ← line 3: tokens in/out + cache reads + hit%
```

(The `42k ctx` is the *current context window used* formatted with k-suffix,
read via `ctx.getContextUsage().tokens` — NOT the last `usage.input`, which
would miss prior turns. Shows `▲` prefix instead of the numeric value when
`ctx.getContextUsage().percent > 80`.)

### Segment vocabulary (v1, hardcoded)

| Glyph       | Meaning                                  | Source                                                            |
|-------------|------------------------------------------|-------------------------------------------------------------------|
| `●` / `▲` / `■` | git state: clean / dirty / detached  | `footerData.getGitBranch()` + cached `git status --porcelain`    |
| `+N ~N !N`  | staged / modified / untracked count      | parsed `git status --porcelain` output                           |
| `◆` / `◇`   | thinking on / off (shape encoding)        | `pi.getThinkingLevel()` — `◇` only when level === `"off"`        |
| `high` / `med` / `low` / ... | thinking level (text)    | `pi.getThinkingLevel()` formatted to 3-char abbreviation          |
| `▲`         | context pressure (>80% of window)        | `ctx.getContextUsage().percent > 80`                              |
| `↑N`        | tokens in (this session)                 | walk `ctx.sessionManager.getBranch()`, sum `usage.input`          |
| `↓N`        | tokens out (this session)                | sum `usage.output`                                                |
| `RN`        | cache-read tokens (this session)         | sum `usage.cacheRead`                                             |
| `CHN.N%`    | cache-hit ratio                          | `cacheRead / (input + cacheRead)` (0% when both are 0)            |

### Reactivity wiring

```ts
pi.on("turn_end",            () => tui.requestRender());   // tokens/cache changed
pi.on("model_select",        () => tui.requestRender());   // model/context/thinking changed
pi.on("thinking_level_select", () => tui.requestRender()); // level changed
// footerData.onBranchChange(...) is wired inside the factory's dispose()
// — git branch reactivity is built-in to footerData.
```

### Width policy

`truncateToWidth(...)` per line. On narrow terminals, drop line 3 first,
then line 2; line 1 (git) always survives — matches ccstatusline's
`flexMode: "full-until-compact"` spirit.

### Toggle command

```ts
pi.registerCommand("statusline", {
  description: "Toggle custom statusline footer (on|off)",
  handler: (args, ctx) => {
    enabled = args.trim() === "" ? !enabled : args.trim() === "on";
    ctx.ui.setFooter(enabled ? factory : undefined);
    ctx.ui.notify(`Statusline ${enabled ? "enabled" : "disabled"}`, "info");
  },
});
```

### Git cache (5s TTL, single-flight)

```ts
type GitInfo = { branch: string; staged: number; modified: number; untracked: number };
const cache = new Map<string, { ts: number; p: Promise<GitInfo> }>();

function gitInfo(cwd: string): Promise<GitInfo> {
  const now = Date.now();
  const hit = cache.get(cwd);
  if (hit && now - hit.ts < 5000) return hit.p;
  const p = runGit(cwd).finally(() => { /* keep cached; ttl re-checks on next call */ });
  cache.set(cwd, { ts: now, p });
  return p;
}
```

`runGit` spawns `git -c color.ui=never status --porcelain` via
`pi.exec("git", [...], { cwd, signal: ctx.signal })` (or `Bun.spawn` if
`pi.exec` isn't the right shape — verify during implementation), parses
the output for `??` (untracked), `M` / `M` (modified), `A` / `M` etc.
for staged.

### Theme integration

`theme.fg("dim", ...)` for muted parts (caches, branch glyph);
`theme.fg("accent", ...)` for the active/important segment;
`theme.fg("success", ...)` for clean git state;
`theme.fg("warning", ...)` for dirty git;
`theme.fg("error", ...)` for detached HEAD.

Foreground only — no bg colors, no powerline separators in v1.

### Settings wiring (zero new config)

The extension is auto-loaded by the existing
`~/.pi/agent/settings.json` entry that already points at
`~/Development/Projects/fiatcode/ai-stack/pi/extensions/*.ts` (the
`pi-adapter` branch set this up). No user-side change needed to enable.

## What stays (do not touch)

- `pi/extensions/ai-memory.ts` — independent; both extensions can run
  side by side. `setFooter` only conflicts with another `setFooter` call,
  not with `setStatus` or `before_agent_start`.
- `pi/extensions/model-ladder.ts` — same, independent.
- All SKILL.md files, `agents/GLOBAL.md`, `claude/marketplace/` —
  off the statusline path.
- The pi `docs/extensions.md` example `custom-footer.ts` — our
  statusline is a superset of that pattern; we don't replace the
  example.

## Ripple / follow-on (flagged, NOT in this change)

- **JSON config layer (`~/.config/pi/statusline.json`)** — v2 reads the
  config, walks `lines: Segment[][]`, and dispatches to a small segment
  vocabulary. Mirrors ccstatusline's shape so users with muscle memory
  port by copy-paste. The v1 hardcoded layout is the seed: every segment
  in v1 becomes a vocabulary entry in v2 with the same render function.
  Estimated v2 size: ~400 LOC + JSON schema + maybe a small CLI to
  validate the schema.
- **Powerline mode** — bg-color separators via theme introspection. Not
  v1 — pi's theme palette access is undocumented surface and we don't
  need it yet.
- **Per-provider usage segments** — when pi surfaces rate-limit / quota
  data per provider (it doesn't today), a `provider-usage` segment could
  replace the cache-hit segment for providers with no caching story
  (e.g. Ollama local models). Tracked as future-work.
- **Multi-cwd / monorepo awareness** — the git cache keys on cwd, so
  cd'ing between worktrees is already correct. But a `monorepo-packages`
  segment that counts dirty sub-packages is a follow-up if useful.
- **Custom glyph override** — let the user remap `●`/`▲`/`■` to their
  preferred shape set in the config. Trivial in v2 (config dict lookup),
  not worth a code path in v1.

## Execution & verification

- Branch `feat/pi-statusline` (off `main`), commit via the `forgejo` skill
  (`tea pr create` / `tea pr merge ... -s squash`), per `GLOBAL.md`.
- Spec doc committed first (`docs:`), then the implementation commit
  (`feat(pi): add statusline extension`). Conventional Commits per
  `GLOBAL.md`.
- **Verify before PR:**
  - `node --check pi/extensions/statusline.ts` parses (or `tsc --noEmit`
    against a type stub for `@earendil-works/pi-coding-agent`).
  - On a real pi session, confirm three footer lines render with the
    glyph grammar (`●`/`▲`/`◆`/`◇`/`▲`-for-context-pressure).
  - Toggle `/statusline off` → pi default footer restored.
  - Toggle `/statusline on` → custom footer back.
  - `cd` between git worktrees and confirm branch + state updates
    within ~5s without a `/statusline reload` or session restart.
  - Run a turn, then check the tokens/cache line updates
    (`↑` / `↓` / `R` / `CH%`).
  - Switch thinking level via Ctrl+T / `:thinking-level high` and
    confirm the line-2 thinking segment updates (`◆high` / `◆med` /
    `◇off`).
  - In a non-git cwd, confirm line 1 gracefully degrades (empty branch
    glyph + nothing else) — no crash, no noise.
  - Resize terminal narrow → confirm line 3 disappears first, then
    line 2; line 1 always survives.
  - Set `NO_COLOR=1` and confirm glyphs still convey the state (no
    hue dependency).
- **No tests / no TDD** — pure render-only extension, no business
  logic, no I/O the framework doesn't already mediate. The verification
  list above is the test surface; matches the precedent set by the
  pi-adapter branch (also no tests).
- **Estimated effort:** ~150 LOC + spec doc + manual verification on a
  real session. Single commit on top of `feat/pi-adapter`'s baseline.
