# Srcery Pi Theme Fidelity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Align Pi's Srcery theme with the seven approved semantic and contrast corrections while preventing regression.

**Architecture:** Keep the theme as a declarative JSON file backed by the existing dependency-free Node contract test. Add one table-driven semantic contract that reports each incorrect Pi token independently, then change only the seven approved color references.

**Tech Stack:** Pi theme JSON; Node.js built-in modules; existing Bash test runner; Pi LSP and Pi Lens diagnostics.

## Global Constraints

- Preserve the existing curated Srcery palette; do not add omitted upstream colors.
- Change exactly the seven approved assignments in `pi/themes/srcery.json`.
- Do not change warning or Markdown mappings.
- Do not change terminal background configuration or Pi settings.
- Follow TDD: test failure first, minimal theme change second, focused and full verification last.
- Use commit message `fix(pi): align Srcery theme semantics`.

---

### Task 1: Lock and correct Srcery semantic assignments

**Files:**

- Modify: `tests/srcery-theme.test.mjs:47-52`
- Modify: `pi/themes/srcery.json:32,35`

**Interfaces:**

- Consumes: `themeObject.colors`, the parsed `Record<string, string>` of Pi theme token assignments.
- Produces: a contract for seven exact token-to-variable assignments and a theme satisfying that contract.

- [ ] **Step 1: Write the failing semantic contract**

Insert this block after the existing `thinkingMax` assertion and before the palette-variable assertion in `tests/srcery-theme.test.mjs`:

```js
const srcerySemanticColors = {
  selectedBg: "gray4",
  toolOutput: "brightWhite",
  syntaxKeyword: "red",
  syntaxFunction: "yellow",
  syntaxVariable: "brightWhite",
  syntaxType: "brightBlue",
  syntaxOperator: "white",
};

for (const [token, color] of Object.entries(srcerySemanticColors)) {
  check(`${token} follows Srcery semantics`, colors[token] === color);
}
```

Do not change the existing parsing, schema, token-coverage, palette, or reference-validity assertions.

- [ ] **Step 2: Run the focused test and verify the red state**

Run:

```bash
node tests/srcery-theme.test.mjs
```

Expected: exit code 1 with these seven failures:

```text
FAIL - selectedBg follows Srcery semantics
FAIL - toolOutput follows Srcery semantics
FAIL - syntaxKeyword follows Srcery semantics
FAIL - syntaxFunction follows Srcery semantics
FAIL - syntaxVariable follows Srcery semantics
FAIL - syntaxType follows Srcery semantics
FAIL - syntaxOperator follows Srcery semantics
```

The final summary must report `7/14 passed`.

- [ ] **Step 3: Apply the minimal theme correction**

In `pi/themes/srcery.json`, change only the affected assignments so the relevant lines contain:

```json
"selectedBg": "gray4", "userMessageBg": "gray1", "userMessageText": "brightWhite", "customMessageBg": "gray2", "customMessageText": "brightWhite", "customMessageLabel": "white", "toolPendingBg": "darkBlue", "toolSuccessBg": "darkGreen", "toolErrorBg": "darkRed", "toolTitle": "brightWhite", "toolOutput": "brightWhite"
```

```json
"syntaxComment": "brightBlack", "syntaxKeyword": "red", "syntaxFunction": "yellow", "syntaxVariable": "brightWhite", "syntaxString": "brightGreen", "syntaxNumber": "brightMagenta", "syntaxType": "brightBlue", "syntaxOperator": "white", "syntaxPunctuation": "brightBlack"
```

Do not reorder unrelated tokens or variables.

- [ ] **Step 4: Run the focused test and verify the green state**

Run:

```bash
node tests/srcery-theme.test.mjs
```

Expected: exit code 0, all seven semantic checks print `ok`, and the final summary reports `14/14 passed`.

- [ ] **Step 5: Run the complete repository test suite**

Run:

```bash
bash tests/run.sh
```

Expected: exit code 0 with no `FAIL` lines from any test suite.

- [ ] **Step 6: Run diagnostics on both changed files**

Run primary and auxiliary language-server diagnostics:

```text
lsp_diagnostics(paths=["pi/themes/srcery.json", "tests/srcery-theme.test.mjs"], severity="all", serverScope="all")
```

Expected: no JSON or JavaScript errors.

Then run session diagnostics:

```text
lens_diagnostics(mode="all", paths=["pi/themes/srcery.json", "tests/srcery-theme.test.mjs"])
```

Expected: no blocking errors or actionable warnings in either changed file.

- [ ] **Step 7: Inspect and commit the independently verified patch**

Run:

```bash
git diff --check
git diff -- pi/themes/srcery.json tests/srcery-theme.test.mjs
git status --short
```

Expected: only `pi/themes/srcery.json` and `tests/srcery-theme.test.mjs` are modified, with no whitespace errors or unrelated changes.

Commit:

```bash
git add pi/themes/srcery.json tests/srcery-theme.test.mjs
git commit -m "fix(pi): align Srcery theme semantics"
```
