# Srcery Active and Tool States Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Pi's blue active accent and green completed-tool background with Srcery gold and a receding warm-gray surface.

**Architecture:** Keep the change entirely within the existing declarative theme and its semantic contract. Change the shared `accent` mapping so every intentional accent consumer stays coherent, and change only the completed-tool background while preserving pending and error states.

**Tech Stack:** JSON theme configuration, Node.js ESM contract test, Pi renderer ANSI probe

## Global Constraints

- Use only variables already present in the curated Srcery palette.
- Preserve `toolPendingBg: gray2`, `toolErrorBg: darkRed`, `success: green`, `userMessageBg: gray3`, and `selectedBg: gray4`.
- Do not add a spinner-only token, custom renderer, or Kitty configuration.
- Preserve warning, syntax, Markdown, thinking, and terminal-background mappings.

---

### Task 1: Warm Active and Completed Tool States

**Files:**

- Modify: `tests/srcery-theme.test.mjs`
- Modify: `pi/themes/srcery.json`

**Interfaces:**

- Consumes: Pi theme keys `accent` and `toolSuccessBg`; existing `srcerySemanticColors` contract table
- Produces: `accent: yellow` and `toolSuccessBg: gray1` for Pi and all shared accent consumers

- [ ] **Step 1: Write the failing semantic contract**

In `tests/srcery-theme.test.mjs`, add `accent: "yellow"` and change the completed-tool expectation to `toolSuccessBg: "gray1"`:

```js
const srcerySemanticColors = {
  accent: "yellow",
  muted: "brightBlack",
  thinkingText: "brightBlack",
  selectedBg: "gray4",
  userMessageBg: "gray3",
  toolPendingBg: "gray2",
  toolSuccessBg: "gray1",
  toolErrorBg: "darkRed",
  toolOutput: "brightWhite",
  syntaxKeyword: "red",
  syntaxFunction: "yellow",
  syntaxVariable: "brightWhite",
  syntaxType: "brightBlue",
  syntaxOperator: "white",
};
```

- [ ] **Step 2: Run the focused contract to verify RED**

Run:

```bash
node tests/srcery-theme.test.mjs
```

Expected: exit 1 with exactly these two failed checks and `19/21 passed`:

```text
FAIL - accent follows Srcery semantics
FAIL - toolSuccessBg follows Srcery semantics
```

- [ ] **Step 3: Apply the minimal theme mappings**

In `pi/themes/srcery.json`, change only the two approved assignments on their existing lines:

```json
"accent": "yellow"
```

```json
"toolSuccessBg": "gray1"
```

Do not change `vars` or any other `colors` mapping.

- [ ] **Step 4: Run the focused contract to verify GREEN**

Run:

```bash
node tests/srcery-theme.test.mjs
```

Expected: exit 0 with `21/21 passed`.

- [ ] **Step 5: Verify the rendered Working spinner emits Srcery yellow**

Run:

```bash
FORCE_COLOR=3 node --input-type=module - <<'NODE'
const root = "/var/home/user/.fnm/node-versions/v24.15.0/installation/lib/node_modules/@earendil-works/pi-coding-agent/dist/modes/interactive";
const { loadThemeFromPath, setThemeInstance } = await import(`${root}/theme/theme.js`);
const { WorkingStatusIndicator } = await import(`${root}/components/status-indicator.js`);
setThemeInstance(loadThemeFromPath(`${process.cwd()}/pi/themes/srcery.json`));
const indicator = new WorkingStatusIndicator({ requestRender() {} }, "Working...", { frames: ["⠋"] });
const line = indicator.render(50).find((entry) => entry.includes("Working...")) ?? "";
const sgr = [...line.matchAll(/\x1b\[([0-9;]*)m/g)].map((match) => match[1] || "0");
console.log(`SGR [${sgr.join(", ")}]`);
indicator.dispose();
if (!sgr.includes("38;2;251;184;41")) process.exit(1);
NODE
```

Expected: exit 0 and output containing `38;2;251;184;41`.

- [ ] **Step 6: Run repository-wide verification**

Run:

```bash
for test in tests/*.test.mjs; do node "$test"; done
```

Expected: every test file exits 0.

Run LSP diagnostics on:

```text
pi/themes/srcery.json
tests/srcery-theme.test.mjs
```

Expected: zero blocking diagnostics.

- [ ] **Step 7: Review the exact patch**

Run:

```bash
git diff --check
git diff -- pi/themes/srcery.json tests/srcery-theme.test.mjs
```

Expected: no whitespace errors and only the two theme mappings plus their two semantic expectations change.

- [ ] **Step 8: Commit the implementation**

```bash
git add pi/themes/srcery.json tests/srcery-theme.test.mjs
git commit -m "fix(pi): warm Srcery active tool states"
```
