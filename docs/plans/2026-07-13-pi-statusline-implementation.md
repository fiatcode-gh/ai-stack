# Pi Statusline Extension Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a pi extension that replaces the built-in footer with a three-line, themed, glyph-first statusline modelled after the Claude Code ccstatusline vocabulary — git / model+context+thinking / tokens+cache.

**Architecture:** Single TypeScript extension at `pi/extensions/statusline.ts` that captures the `ExtensionContext` from `session_start`, calls `ctx.ui.setFooter(factory)` with a multi-line render, and wires reactivity via `pi.on(...)` event hooks plus `footerData.onBranchChange`. Toggle command `/statusline on|off` swaps between the custom footer and pi's default.

**Tech Stack:** TypeScript, `@earendil-works/pi-coding-agent` (ExtensionAPI, ExtensionContext, Theme, AssistantMessage, ThinkingLevel), `@earendil-works/pi-tui` (truncateToWidth), `node:child_process` (execSync for git).

## Global Constraints

- ~150 LOC total — render-only extension, no business logic
- No automated tests (matches `feat/pi-adapter` precedent; the spec calls this a render-only extension with verification done manually on a real pi session — see Task 2)
- Glyph-first color encoding — every state segment has a shape prefix (`● ▲ ■ ◆ ◇ + ~ !`) so the line parses in greyscale and stays legible for colorblind users
- Theme integration via `theme.fg(name, text)` only — no bg colors, no powerline separators in v1
- Conventional Commits per `GLOBAL.md`: `feat(pi):` for the implementation commit, `docs(pi):` for the README bump
- Branch: `feat/pi-statusline` (already created; commit target)
- All work happens in `~/Development/Projects/fiatcode/ai-stack`

---

## File Structure

**New files:**

- `pi/extensions/statusline.ts` — the extension (~150 LOC)

**Modified files:**

- `pi/README.md` — add statusline to the "What runs the workflow" extension list (one new bullet + a one-line addition to the `extensions` line in the Install section)

**Untouched:**

- `pi/extensions/ai-memory.ts`, `pi/extensions/model-ladder.ts`, `pi/settings.example.json`, all SKILL files

---

### Task 1: Implement `pi/extensions/statusline.ts`

**Files:**

- Create: `pi/extensions/statusline.ts`
- Modify: `pi/README.md` (one bullet in the extension list, one line in the Install snippet)

**Interfaces (consumed):**

- `ExtensionAPI` (from `@earendil-works/pi-coding-agent`)
- `ExtensionContext`, `AssistantMessage`, `ThinkingLevel` (same package)
- `Theme`, `FooterData` (passed by pi to the footer factory)
- `truncateToWidth` (from `@earendil-works/pi-tui`)

**Interfaces (produced):**

- A `pi.registerCommand("statusline", ...)` handler accepting `on|off|toggle` (default: toggle)
- A `ctx.ui.setFooter(factory)` factory with `render(width: number): string[]`

**Test:** none — render-only, manual verification in Task 2

- [ ] **Step 1: Create the file with header, imports, and skeleton**

Create `pi/extensions/statusline.ts` with this exact content (the JSDoc header follows the conventions of `ai-memory.ts` and `model-ladder.ts`):

```ts
/**
 * ai-stack — statusline extension
 *
 * Replaces pi's default footer with a three-line, themed, glyph-first
 * statusline modelled after the Claude Code ccstatusline vocabulary.
 * No JSON config layer in v1 — the layout is fixed and lives in this file.
 *
 * Lines:
 *   1: git branch + staged/modified/untracked counts
 *   2: model + context window usage + thinking level
 *   3: tokens in/out + cache reads + cache hit %
 *
 * Glyph grammar (colorblind-safe / greyscale-safe):
 *   ● clean / ▲ dirty / ■ detached       (git state)
 *   +N ~N !N                             (staged/modified/untracked)
 *   ◆ on / ◇ off                         (thinking on/off — shape encoding)
 *   ▲                                    (context pressure > 80%)
 *   ↑ ↓ R CH                             (tokens in/out/cacheRead/hit%)
 *
 * Reactivity: pi.on("turn_end"), pi.on("model_select"),
 *   pi.on("thinking_level_select"), plus footerData.onBranchChange.
 *
 * Toggle: /statusline on|off swaps between this footer and pi's default.
 */
import type {
 AssistantMessage,
 ExtensionAPI,
 ExtensionContext,
 ThinkingLevel,
} from "@earendil-works/pi-coding-agent";
import { truncateToWidth } from "@earendil-works/pi-tui";
import { execSync } from "node:child_process";

// ─── Pure helpers (segment math) ────────────────────────────────────────────

function formatTokens(n: number): string {
 if (n < 1000) return `${n}`;
 return `${(n / 1000).toFixed(1)}k`;
}

function abbreviateLevel(level: ThinkingLevel): string {
 switch (level) {
  case "off":
   return "off";
  case "minimal":
   return "min";
  case "low":
   return "low";
  case "medium":
   return "med";
  case "high":
   return "high";
  case "xhigh":
   return "xhi";
  case "max":
   return "max";
 }
}

function cacheHitPercent(input: number, cacheRead: number): number {
 const denom = input + cacheRead;
 return denom === 0 ? 0 : (cacheRead / denom) * 100;
}

type PorcelainSummary = { staged: number; modified: number; untracked: number };

function parsePorcelain(out: string): PorcelainSummary {
 let staged = 0;
 let modified = 0;
 let untracked = 0;
 for (const line of out.split("\n")) {
  if (!line) continue;
  if (line.startsWith("??")) {
   untracked++;
  } else if (/^[MADRCU]/.test(line) || /^M\s/.test(line)) {
   // First column non-space = staged change to index; trailing M/A/etc. in second column = unstaged modification.
   if (line[1] === " " || line[1] === "M" || line[1] === "A" || line[1] === "D") {
    if (line[0] !== " " && line[0] !== "?") staged++;
    if (line[1] === "M" || line[1] === "D") modified++;
   }
  }
 }
 return { staged, modified, untracked };
}

// ─── Git cache (5s TTL, single-flight + sync snapshot for render) ──────────

type GitInfo = { branch: string | null } & PorcelainSummary;

const GIT_CACHE = new Map<string, { ts: number; p: Promise<GitInfo> }>();
const GIT_SNAPSHOT = new Map<string, GitInfo>();
const GIT_TTL_MS = 5000;

function gitInfo(cwd: string): Promise<GitInfo> {
 const now = Date.now();
 const hit = GIT_CACHE.get(cwd);
 if (hit && now - hit.ts < GIT_TTL_MS) return hit.p;
 const p = (async (): Promise<GitInfo> => {
  let branch: string | null = null;
  let summary: PorcelainSummary = { staged: 0, modified: 0, untracked: 0 };
  try {
   const branchOut = execSync("git -c color.ui=never rev-parse --abbrev-ref HEAD", {
    cwd,
    encoding: "utf8",
    timeout: 1000,
   }).trim();
   if (branchOut && branchOut !== "HEAD") branch = branchOut;
   const statusOut = execSync("git -c color.ui=never status --porcelain", {
    cwd,
    encoding: "utf8",
    timeout: 2000,
   });
   summary = parsePorcelain(statusOut);
  } catch {
   // Not a git repo, or git unavailable — return empty.
  }
  const result: GitInfo = { branch, ...summary };
  GIT_SNAPSHOT.set(cwd, result);
  return result;
 })();
 GIT_CACHE.set(cwd, { ts: now, p });
 return p;
}

// ─── Render (pure-ish: pulls from ctx + git cache, returns themed strings) ──

function renderLines(
 ctx: ExtensionContext,
 pi: ExtensionAPI,
 theme: any,
 footerData: any,
 width: number,
): string[] {
 const lines: string[] = [];

// ── Line 1: git ──────────────────────────────────────────────────────────
 // Branch comes from footerData (sync, reactively maintained by pi).
 // Counts come from GIT_SNAPSHOT, which is populated by the async tick wired
 // in pi.on("turn_end") — so we read a synchronously-available snapshot.
 const cached = footerData.getGitBranch();
 if (cached) {
  const snap = GIT_SNAPSHOT.get(ctx.cwd);
  const { staged = 0, modified = 0, untracked = 0 } = snap ?? {};
  const dirty = staged + modified + untracked > 0;
  const stateGlyph = dirty ? theme.fg("warning", "▲") : theme.fg("success", "●");
  const parts = [stateGlyph, theme.fg("accent", cached)];
  if (staged) parts.push(theme.fg("dim", `+${staged}`));
  if (modified) parts.push(theme.fg("dim", `~${modified}`));
  if (untracked) parts.push(theme.fg("dim", `!${untracked}`));
  lines.push(truncateToWidth(parts.join("  "), width));
 }

 // ── Line 2: model + context + thinking ──────────────────────────────────
 const modelId = ctx.model?.id ?? "no-model";
 const usage = ctx.getContextUsage();
 let ctxStr: string;
 if (usage?.percent != null && usage.percent > 80) {
  ctxStr = theme.fg("warning", "▲ ctx");
 } else if (usage?.tokens != null) {
  ctxStr = theme.fg("dim", `${formatTokens(usage.tokens)} ctx`);
 } else {
  ctxStr = "";
 }
 const level = pi.getThinkingLevel();
 const thinkingGlyph = level === "off" ? theme.fg("dim", "◇") : theme.fg("accent", "◆");
 const thinkingText =
  level === "off" ? theme.fg("dim", "off") : theme.fg("dim", abbreviateLevel(level));
 lines.push(
  truncateToWidth(`${theme.fg("dim", modelId)}  ${ctxStr}  ${thinkingGlyph}${thinkingText}`, width),
 );

 // ── Line 3: tokens + cache ──────────────────────────────────────────────
 let input = 0;
 let output = 0;
 let cacheRead = 0;
 for (const e of ctx.sessionManager.getBranch()) {
  if (e.type === "message" && e.message.role === "assistant") {
   const m = e.message as AssistantMessage;
   input += m.usage.input;
   output += m.usage.output;
   cacheRead += m.usage.cacheRead;
  }
 }
 const hitPct = cacheHitPercent(input, cacheRead);
 lines.push(
  truncateToWidth(
   `${theme.fg("dim", `↑${formatTokens(input)}`)}  ${theme.fg("dim", `↓${formatTokens(output)}`)}  ${theme.fg("dim", `R${formatTokens(cacheRead)}`)}  ${theme.fg("accent", `CH${hitPct.toFixed(1)}%`)}`,
   width,
  ),
 );

 return lines;
}

// ─── Extension entrypoint ───────────────────────────────────────────────────

export default function (pi: ExtensionAPI) {
 let enabled = true;
 let tuiRef: any = undefined;
 let ctxRef: ExtensionContext | undefined = undefined;

 const factory = (tui: any, theme: any, footerData: any) => {
  tuiRef = tui;
  return {
   dispose: footerData.onBranchChange(() => tui.requestRender()),
   invalidate() {},
   render(width: number): string[] {
    if (!ctxRef) return [];
    return renderLines(ctxRef, pi, theme, footerData, width);
   },
  };
 };

 pi.on("session_start", async (_event, ctx) => {
  if (!ctx.hasUI) return;
  ctxRef = ctx;
  if (enabled) ctx.ui.setFooter(factory);
 });

const onChange = () => {
  tuiRef?.requestRender();
 };
 pi.on("turn_end", async () => {
  // Refresh the git snapshot so line-1 counts reflect the latest working tree.
  if (ctxRef) await gitInfo(ctxRef.cwd);
  tuiRef?.requestRender();
 });
 pi.on("model_select", onChange);
 pi.on("thinking_level_select", onChange);

 pi.registerCommand("statusline", {
  description: "Toggle custom statusline footer (on|off)",
  handler: (args, ctx) => {
   const arg = args.trim();
   enabled = arg === "" ? !enabled : arg === "on";
   ctx.ui.setFooter(enabled ? factory : undefined);
   ctx.ui.notify(`Statusline ${enabled ? "enabled" : "disabled"}`, "info");
  },
 });
}
```

- [ ] **Step 2: Verify the file parses**

Run: `cd ~/Development/Projects/fiatcode/ai-stack && node --check pi/extensions/statusline.ts`
Expected: no output (exit code 0). If errors, fix and re-run.

- [ ] **Step 3: Update `pi/README.md` to mention the statusline extension**

Open `pi/README.md` and make these two edits:

Edit 1 — in the "What runs the workflow" bullet list, add a third bullet right after the `model-ladder.ts` bullet:

```diff
 - **`extensions/model-ladder.ts`** — injects a capability-ranked catalog of the
   harness's models (MiniMax **M3** strongest → **M2.7** cheapest) so the
   controller and superpowers' subagent dispatch map role intent ("cheap
   implementer / capable reviewer") onto the concrete models automatically,
   without a per-session nudge. This is pi/MiniMax-specific knowledge, so it
   lives here — **not** in the shared `agents/GLOBAL.md`, which Claude Code and
   OpenCode also read on different models.
+- **`extensions/statusline.ts`** — replaces pi's default footer with a
+  three-line, themed, glyph-first statusline modelled after the Claude Code
+  ccstatusline vocabulary (git branch + state / model + context + thinking /
+  tokens + cache reads + hit %). Glyph-first colors so it survives greyscale
+  terminals and colorblind viewing. Toggle with `/statusline on|off`. Layout
+  is fixed (no JSON config in v1 — tracked in the spec's "Ripple" section).
 - **`agents/Explore.md`** — overrides tintinweb's built-in `Explore` search
```

Edit 2 — in the Install section, update the `extensions` line to include statusline:

```diff
-- **`extensions`** — `ai-memory.ts` + `model-ladder.ts`.
+- **`extensions`** — `ai-memory.ts` + `model-ladder.ts` + `statusline.ts`.
```

- [ ] **Step 4: Verify the README changes**

Run: `cd ~/Development/Projects/fiatcode/ai-stack && git diff pi/README.md`
Expected: two hunks, one adding the bullet and one extending the install line. Verify the wording matches the spec's intent (glyph-first, three lines, toggle command).

- [ ] **Step 5: Commit**

Run:

```bash
cd ~/Development/Projects/fiatcode/ai-stack && git add pi/extensions/statusline.ts pi/README.md && git -c user.name=fiatcode -c user.email=103254895+fiatcode-gh@users.noreply.github.com commit -m "feat(pi): add statusline extension — three-line glyph-first footer (git / model+ctx+thinking / tokens+cache)" && git log --oneline -3
```

Expected: new commit on `feat/pi-statusline`, parent is `23460c4` (the spec doc).

---

### Task 2: End-to-end manual verification on a real pi session

**Files:** none (manual verification only)

This task walks through the 8 verification checks from the spec. Each check is a step. Run pi in a real terminal session to execute.

- [ ] **Step 1: Start a pi session in a git repo and confirm three footer lines render**

Run from any git repo (e.g. `cd ~/Development/Projects/fiatcode/ai-stack && pi`):

- Confirm line 1 shows the branch with `●` (clean) or `▲` (dirty).
- Confirm line 2 shows the model id + `◆high` (or current thinking level).
- Confirm line 3 shows `↑N ↓N RN CHN.N%`.
Expected: three themed lines render with the glyph grammar. If any line is missing, check `~/.pi/agent/settings.json` to confirm `pi/extensions/statusline.ts` is in the `extensions` array.

- [ ] **Step 2: Toggle the footer off and back on**

In the pi session, run `/statusline off`.
Expected: pi's default footer returns (single line with model + tokens).
Run `/statusline on`.
Expected: custom three-line footer returns.

- [ ] **Step 3: Confirm git reactivity on worktree cd**

In the pi session, type a turn that uses bash to `cd` into another git worktree (e.g. `cd /tmp && cd ~/Development/Projects/fiatcode/ai-stack && pwd`).
Expected: line 1 updates to the new branch within ~5 seconds (the git cache TTL).

- [ ] **Step 4: Confirm tokens/cache line updates after a turn**

Send any message that triggers an assistant turn (e.g. "hello").
Expected: line 3 numbers increase (↑/↓/R all go up by some non-zero amount for the new turn).

- [ ] **Step 5: Confirm thinking-level reactivity**

Press `Ctrl+T` or run `:thinking-level low` (or whichever keybinding pi uses for the thinking-level menu — verify the binding in pi's docs/keybindings.md if unsure).
Expected: line 2 thinking segment updates from `◆high` to `◆low` (or to `◇off` if you disable thinking). The transition should be near-instant since `thinking_level_select` fires synchronously.

- [ ] **Step 6: Confirm graceful degradation in non-git cwd**

In the pi session, run a bash command to `cd /tmp`.
Expected: line 1 disappears or shows empty (no `●`/`▲`, no branch text); lines 2 and 3 still render. No crash, no error notification.

- [ ] **Step 7: Confirm narrow-terminal handling**

Resize the terminal to ~40 columns wide.
Expected: lines 2 and 3 visibly truncate via `truncateToWidth` (the `↑12.4k ↓3.1k ...` may become `↑12 ↓3.1 R632 CH87.3`). No layout breakage; no pi crash.

- [ ] **Step 8: Confirm glyph-first colors with `NO_COLOR=1`**

Run: `NO_COLOR=1 pi` from a git repo.
Expected: footer lines render with the glyphs (`●`/`▲`/`◆`/`◇`) conveying state, but no ANSI color codes surround them. The terminal shows monochrome text plus the shape grammar.

- [ ] **Step 9: Mark verification complete**

If all 8 checks pass, the implementation is verified. Open the PR via the `forgejo` skill (`tea pr create -t "feat(pi): statusline extension" -b "..."`), targeting `main` on `git.fiatcode.dev/fiatcode/ai-stack`. Use the `forgejo` skill's merge flow (`tea pr merge ... -s squash`) once CI / review pass.

If any check fails, fix in `pi/extensions/statusline.ts`, commit, and re-run the failing step.

---

## Self-Review

- **Spec coverage:**
  - "Scope — what changes / New file `pi/extensions/statusline.ts`" → Task 1, Step 1.
  - "Segment vocabulary table" → Task 1, Step 1, `renderLines()`.
  - "Reactivity wiring" → Task 1, Step 1 (`pi.on("turn_end"/"model_select"/"thinking_level_select", onChange)` + `footerData.onBranchChange` in factory dispose).
  - "Width policy" → Task 1, Step 1 (`truncateToWidth` per line).
  - "Toggle command" → Task 1, Step 1 (`pi.registerCommand("statusline", ...)`).
  - "Git cache (5s TTL, single-flight)" → Task 1, Step 1 (`GIT_CACHE` + `GIT_TTL_MS`).
  - "Theme integration" → Task 1, Step 1 (`theme.fg` calls).
  - "Settings wiring (zero new config)" → Task 2, Step 1 (verification covers this implicitly — if it's not auto-loaded, the lines don't render).
  - "What stays" → Task 1 doesn't touch those files.
  - "Execution & verification" → Task 2 covers all 8 verification checks.

- **Placeholder scan:** No "TBD" / "TODO" / "implement later" / "fill in details" / "similar to Task N" markers. All step code is inline and complete. The only "verify" references are to the manual verification task (Task 2) which is its own deliverable.

- **Type consistency:** Function names match across tasks: `formatTokens`, `abbreviateLevel`, `cacheHitPercent`, `parsePorcelain`, `gitInfo`, `renderLines`, `factory`. The factory's `render(width): string[]` signature matches pi's `FooterFactory` contract (per `examples/extensions/custom-footer.ts`).

- **One residual concern (flagged for the implementer, not a plan defect):** ~~the `renderLines` line-1 git-counts section uses a placeholder...~~ Resolved: the plan now uses a sync `GIT_SNAPSHOT` populated by `gitInfo()`'s async tail, refreshed on `pi.on("turn_end")`. Line 1 renders the branch glyph + branch text + `+N ~N !N` counts from the snapshot on every render.
