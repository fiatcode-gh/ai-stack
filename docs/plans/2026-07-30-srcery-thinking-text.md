# Srcery Thinking Text Color Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Srcery thinking text and its collapsed label match Pi's `Working...` message color.

**Architecture:** Pi already routes `Working...` through `muted` and both thinking presentations through `thinkingText`. Pin both tokens to the existing Srcery `brightBlack` variable, then change only `thinkingText`.

**Tech Stack:** Pi JSON theme, Node.js contract test, Bash test runner

## Global Constraints

- Keep the curated Srcery palette unchanged.
- Change only `thinkingText`: `white` → `brightBlack` in production configuration.
- Keep thinking-level borders, normal assistant text, Markdown, syntax, message surfaces, and tool surfaces unchanged.
- Both visible thinking text and the collapsed *Thinking...* label must match `Working...` through Pi's existing `thinkingText` renderer.

---

### Task 1: Match Thinking Text to the Working Message

**Files:**
- Modify: `tests/srcery-theme.test.mjs:52-67`
- Modify: `pi/themes/srcery.json:30`

**Interfaces:**
- Consumes: Pi theme tokens `muted` and `thinkingText`, and Srcery variable `brightBlack`
- Produces: a semantic contract requiring both tokens to resolve from `brightBlack`

- [ ] **Step 1: Add the failing semantic checks**

Add these entries to `srcerySemanticColors` in `tests/srcery-theme.test.mjs`:

```js
const srcerySemanticColors = {
  muted: "brightBlack",
  thinkingText: "brightBlack",
  selectedBg: "gray4",
  userMessageBg: "gray3",
  toolPendingBg: "gray2",
  toolSuccessBg: "darkGreen",
  toolErrorBg: "darkRed",
  toolOutput: "brightWhite",
  syntaxKeyword: "red",
  syntaxFunction: "yellow",
  syntaxVariable: "brightWhite",
  syntaxType: "brightBlue",
  syntaxOperator: "white",
};
```

- [ ] **Step 2: Run the focused contract and verify RED**

Run:

```bash
node tests/srcery-theme.test.mjs
```

Expected: exit 1 with only `thinkingText follows Srcery semantics` failing; `muted follows Srcery semantics` passes; summary is `19/20 passed`.

- [ ] **Step 3: Apply the minimal theme change**

In `pi/themes/srcery.json`, change the core token assignment from:

```json
"thinkingText": "white"
```

to:

```json
"thinkingText": "brightBlack"
```

Do not change `muted` or any other theme assignment.

- [ ] **Step 4: Run the focused contract and verify GREEN**

Run:

```bash
node tests/srcery-theme.test.mjs
```

Expected: exit 0 with `20/20 passed`.

- [ ] **Step 5: Run repository verification**

Run:

```bash
bash tests/run.sh
git diff --check
```

Then run LSP diagnostics for:

- `pi/themes/srcery.json`
- `tests/srcery-theme.test.mjs`

Expected: all suites pass, `git diff --check` emits nothing, and LSP reports zero diagnostics.

- [ ] **Step 6: Review the scoped diff**

Run:

```bash
git diff -- pi/themes/srcery.json tests/srcery-theme.test.mjs
```

Expected: one production assignment changes and two semantic contract entries are added; no unrelated changes.

- [ ] **Step 7: Commit the implementation**

```bash
git add pi/themes/srcery.json tests/srcery-theme.test.mjs
git commit -m "fix(pi): match Srcery thinking text to working status"
```

- [ ] **Step 8: Manually validate after integration**

Hot-reload Srcery in Pi and confirm visible thinking text and the collapsed *Thinking...* label match `Working...`, while normal assistant text remains brighter.
