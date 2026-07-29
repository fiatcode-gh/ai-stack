# Srcery Pi Theme Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a reusable, canonical Srcery color theme for Pi at `pi/themes/srcery.json`.

**Architecture:** The theme is a declarative JSON file containing Pi’s schema URL, a curated set of direct variables from Srcery’s canonical `palette.json`, and every Pi color slot. A dependency-free Node contract test validates the JSON structure, token coverage, variable references, and exact palette values; `tests/run.sh` invokes it with the existing suite.

**Tech Stack:** Pi JSON theme format; Node.js built-in `fs`, `path`, and `url` modules; existing shell test runner.

## Global Constraints

- Work in an isolated feature worktree created from the current `main` with `superpowers:using-git-worktrees`; do not edit `~/.pi/agent/settings.json`.
- Create only `pi/themes/srcery.json` and `tests/srcery-theme.test.mjs`; modify only `tests/run.sh`.
- Theme name is exactly `srcery`; include Pi’s `$schema` URL from the approved spec.
- Every theme variable must be a literal, exact value from `https://raw.githubusercontent.com/srcery-colors/srcery-palette/refs/heads/main/palette.json`; do not derive colors.
- The theme must define all 51 required Pi color tokens and explicitly define optional `thinkingMax`.
- Retain Pi’s non-color state cues: tool labels and diff `+`/`−` prefixes are not replaced or hidden.
- Use conventional commits: `feat(pi): add Srcery theme`.

---

### Task 1: Create and verify the Srcery Pi theme

**Files:**

- Create: `tests/srcery-theme.test.mjs`
- Create: `pi/themes/srcery.json`
- Modify: `tests/run.sh:25` (append one Node test invocation)

**Interfaces:**

- Consumes: Pi’s required theme token names and Srcery’s canonical `palette.json` values.
- Produces: `pi/themes/srcery.json`, a Pi-discoverable theme that the user can register by path in their Pi settings.

- [ ] **Step 1: Write the failing contract test**

Create `tests/srcery-theme.test.mjs`. Follow the repository’s dependency-free test convention: resolve the repo root with `fileURLToPath(import.meta.url)`, read `../pi/themes/srcery.json`, use a `check(name, condition)` counter, print `ok   -` / `FAIL -`, and exit nonzero when any assertion fails.

Use this file setup, which reports a missing or invalid theme as the planned red state instead of crashing while evaluating later assertions:

```js
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const themePath = path.join(here, "../pi/themes/srcery.json");
let checks = 0;
let failures = 0;
function check(name, condition) {
  checks++;
  if (condition) console.log(`ok   - ${name}`);
  else {
    failures++;
    console.log(`FAIL - ${name}`);
  }
}

let theme;
try {
  theme = JSON.parse(readFileSync(themePath, "utf8"));
} catch (error) {
  check("theme file parses", false);
  console.error(error.message);
  process.exit(1);
}
check("theme file parses", true);
const themeObject = theme && typeof theme === "object" ? theme : {};
const colors = themeObject.colors && typeof themeObject.colors === "object" ? themeObject.colors : {};
const vars = themeObject.vars && typeof themeObject.vars === "object" ? themeObject.vars : {};
```

Use these exact required-token and palette assertions:

```js
const requiredTokens = [
  "accent", "border", "borderAccent", "borderMuted", "success", "error", "warning", "muted", "dim", "text", "thinkingText",
  "selectedBg", "userMessageBg", "userMessageText", "customMessageBg", "customMessageText", "customMessageLabel", "toolPendingBg", "toolSuccessBg", "toolErrorBg", "toolTitle", "toolOutput",
  "mdHeading", "mdLink", "mdLinkUrl", "mdCode", "mdCodeBlock", "mdCodeBlockBorder", "mdQuote", "mdQuoteBorder", "mdHr", "mdListBullet",
  "toolDiffAdded", "toolDiffRemoved", "toolDiffContext",
  "syntaxComment", "syntaxKeyword", "syntaxFunction", "syntaxVariable", "syntaxString", "syntaxNumber", "syntaxType", "syntaxOperator", "syntaxPunctuation",
  "thinkingOff", "thinkingMinimal", "thinkingLow", "thinkingMedium", "thinkingHigh", "thinkingXhigh", "bashMode",
];

const srceryVars = {
  black: "#121110", red: "#EF2F27", green: "#519F50", yellow: "#FBB829", blue: "#2C78BF", magenta: "#E02C6D", cyan: "#0AAEB3", white: "#C5B088",
  brightBlack: "#917E6B", brightRed: "#F75341", brightGreen: "#98BC37", brightBlue: "#68A8E4", brightMagenta: "#FF5C8F", brightCyan: "#2BE4D0", brightWhite: "#FCE8C3",
  darkGreen: "#294229", darkRed: "#4F2321", darkBlue: "#1E5181",
  gray1: "#1C1B19", gray2: "#262522", gray3: "#312F2C", gray4: "#3B3935", gray5: "#45433E", gray6: "#504D47",
};
```

Assert all of the following:

```js
check("theme name is srcery", themeObject.name === "srcery");
check("theme declares Pi schema", themeObject.$schema === "https://raw.githubusercontent.com/earendil-works/pi/main/packages/coding-agent/src/modes/interactive/theme/theme-schema.json");
check("theme includes every required color token", requiredTokens.every((token) => Object.hasOwn(colors, token)));
check("theme explicitly maps thinkingMax", colors.thinkingMax === "brightMagenta");
check("theme variables exactly match Srcery", JSON.stringify(vars) === JSON.stringify(srceryVars));
check("every color is a declared variable, hex, or default", Object.values(colors).every((color) => color === "" || /^#[0-9A-F]{6}$/.test(color) || Object.hasOwn(vars, color)));

console.log(`\n${checks - failures}/${checks} passed`);
if (failures > 0) process.exit(1);
```

This makes the initial red test reliable while keeping malformed object shapes as readable contract failures.

- [ ] **Step 2: Run the focused test to demonstrate it fails**

Run:

```bash
node tests/srcery-theme.test.mjs
```

Expected: nonzero exit because `pi/themes/srcery.json` does not yet exist.

- [ ] **Step 3: Create the minimal canonical theme**

Create `pi/themes/srcery.json` with this exact content:

```json
{
  "$schema": "https://raw.githubusercontent.com/earendil-works/pi/main/packages/coding-agent/src/modes/interactive/theme/theme-schema.json",
  "name": "srcery",
  "vars": {
    "black": "#121110",
    "red": "#EF2F27",
    "green": "#519F50",
    "yellow": "#FBB829",
    "blue": "#2C78BF",
    "magenta": "#E02C6D",
    "cyan": "#0AAEB3",
    "white": "#C5B088",
    "brightBlack": "#917E6B",
    "brightRed": "#F75341",
    "brightGreen": "#98BC37",
    "brightBlue": "#68A8E4",
    "brightMagenta": "#FF5C8F",
    "brightCyan": "#2BE4D0",
    "brightWhite": "#FCE8C3",
    "darkGreen": "#294229",
    "darkRed": "#4F2321",
    "darkBlue": "#1E5181",
    "gray1": "#1C1B19",
    "gray2": "#262522",
    "gray3": "#312F2C",
    "gray4": "#3B3935",
    "gray5": "#45433E",
    "gray6": "#504D47"
  },
  "colors": {
    "accent": "brightBlue", "border": "gray5", "borderAccent": "blue", "borderMuted": "gray3", "success": "green", "error": "red", "warning": "yellow", "muted": "brightBlack", "dim": "gray6", "text": "brightWhite", "thinkingText": "white",
    "selectedBg": "gray2", "userMessageBg": "gray1", "userMessageText": "brightWhite", "customMessageBg": "gray2", "customMessageText": "brightWhite", "customMessageLabel": "white", "toolPendingBg": "darkBlue", "toolSuccessBg": "darkGreen", "toolErrorBg": "darkRed", "toolTitle": "brightWhite", "toolOutput": "white",
    "mdHeading": "yellow", "mdLink": "cyan", "mdLinkUrl": "brightBlack", "mdCode": "brightCyan", "mdCodeBlock": "white", "mdCodeBlockBorder": "gray4", "mdQuote": "white", "mdQuoteBorder": "gray5", "mdHr": "gray3", "mdListBullet": "brightCyan",
    "toolDiffAdded": "green", "toolDiffRemoved": "red", "toolDiffContext": "brightBlack",
    "syntaxComment": "brightBlack", "syntaxKeyword": "magenta", "syntaxFunction": "brightBlue", "syntaxVariable": "white", "syntaxString": "brightGreen", "syntaxNumber": "brightMagenta", "syntaxType": "cyan", "syntaxOperator": "blue", "syntaxPunctuation": "brightBlack",
    "thinkingOff": "gray4", "thinkingMinimal": "green", "thinkingLow": "brightCyan", "thinkingMedium": "brightBlue", "thinkingHigh": "magenta", "thinkingXhigh": "brightRed", "thinkingMax": "brightMagenta", "bashMode": "yellow"
  }
}
```

- [ ] **Step 4: Add the test to the full suite**

Append exactly these lines after the existing `model-ladder` invocation in `tests/run.sh`:

```sh
printf '\n'
node "$HERE/srcery-theme.test.mjs"
```

- [ ] **Step 5: Run focused validation and confirm green**

Run:

```bash
node tests/srcery-theme.test.mjs
```

Expected: every contract assertion prints `ok   -` and the command exits 0.

- [ ] **Step 6: Run repository and static validation**

Run:

```bash
./tests/run.sh
git diff --check
```

Expected: all suites exit 0 and `git diff --check` prints no output.

Then validate only the changed JavaScript with Pi’s language server:

```text
lsp_diagnostics(path="tests/srcery-theme.test.mjs", severity="error", serverScope="primary")
```

Expected: no errors. JSON schema validation is already covered by the contract test’s token/reference checks; open Pi with the theme enabled to verify its hot-reload rendering manually.

- [ ] **Step 7: Commit the independently verified feature**

```bash
git add pi/themes/srcery.json tests/srcery-theme.test.mjs tests/run.sh
git commit -m "feat(pi): add Srcery theme"
```

Expected: one commit containing exactly the theme, its contract test, and test-runner registration.

## Final manual smoke check

After the commit, add the file path to the user’s Pi settings and select `srcery`. Open or reload Pi, then inspect: a selected line, a pending/success/error tool, Markdown heading/link/inline-code/block, added and removed diff lines, syntax-highlighted code, and every thinking border. Confirm the labels and `+`/`−` prefixes remain legible without using hue as the sole cue.
