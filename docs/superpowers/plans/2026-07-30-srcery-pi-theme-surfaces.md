# Srcery Pi Theme Surface Hierarchy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give submitted user messages a visible warm-gray surface and make pending command blocks neutral while preserving Srcery's success, error, and selection hierarchy.

**Architecture:** Extend the existing table-driven theme contract with the five surface assignments that define the hierarchy. Prove the current two mismatches red, change only those two JSON references, then run focused, repository-wide, and diagnostic verification.

**Tech Stack:** Pi theme JSON; Node.js built-in modules; existing Bash test runner; Pi LSP and Pi Lens diagnostics.

## Global Constraints

- Change only `userMessageBg` and `toolPendingBg` in `pi/themes/srcery.json`.
- Keep `selectedBg: gray4`, `toolSuccessBg: darkGreen`, and `toolErrorBg: darkRed` unchanged.
- Do not change syntax, Markdown, warning, thinking, palette, terminal, or Pi-settings behavior.
- Follow TDD: failing contract first, minimal theme change second, focused and full verification last.
- Use commit message `fix(pi): restore Srcery surface hierarchy`.

---

### Task 1: Lock and correct the Srcery surface hierarchy

**Files:**

- Modify: `tests/srcery-theme.test.mjs:52-64`
- Modify: `pi/themes/srcery.json:32`

**Interfaces:**

- Consumes: `themeObject.colors`, the parsed `Record<string, string>` of Pi theme assignments.
- Produces: an exact contract for the user-message, selection, and three tool-state backgrounds; a theme satisfying that contract.

- [ ] **Step 1: Extend the semantic contract**

Add these entries to `srcerySemanticColors` in `tests/srcery-theme.test.mjs`, keeping `selectedBg: "gray4"` in the same object:

```js
  userMessageBg: "gray3",
  toolPendingBg: "gray2",
  toolSuccessBg: "darkGreen",
  toolErrorBg: "darkRed",
```

Do not alter the loop or any existing contract entry.

- [ ] **Step 2: Run the focused test and verify the red state**

Run:

```bash
node tests/srcery-theme.test.mjs
```

Expected: exit code 1 with exactly these new failures:

```text
FAIL - userMessageBg follows Srcery semantics
FAIL - toolPendingBg follows Srcery semantics
```

`toolSuccessBg`, `toolErrorBg`, and every pre-existing check remain green; the final summary reports `16/18 passed`.

- [ ] **Step 3: Apply the minimal theme correction**

In `pi/themes/srcery.json`, change only:

```json
"userMessageBg": "gray3"
```

```json
"toolPendingBg": "gray2"
```

Keep the rest of the line byte-for-byte unchanged.

- [ ] **Step 4: Run the focused test and verify the green state**

Run:

```bash
node tests/srcery-theme.test.mjs
```

Expected: exit code 0; all surface checks print `ok`; final summary reports `18/18 passed`.

- [ ] **Step 5: Run the complete repository suite**

Run:

```bash
bash tests/run.sh
```

Expected: exit code 0 with no `FAIL` lines.

- [ ] **Step 6: Run diagnostics**

Run:

```text
lsp_diagnostics(paths=["pi/themes/srcery.json", "tests/srcery-theme.test.mjs"], severity="all", serverScope="all")
```

Expected: no JSON or JavaScript diagnostics.

Then run:

```text
lens_diagnostics(mode="all", paths=["pi/themes/srcery.json", "tests/srcery-theme.test.mjs"])
```

Expected: no blocking errors or actionable warnings.

- [ ] **Step 7: Inspect and commit**

Run:

```bash
git diff --check
git diff -- pi/themes/srcery.json tests/srcery-theme.test.mjs
git status --short
```

Expected: only the two planned files are modified, with no whitespace errors or unrelated changes.

Commit:

```bash
git add pi/themes/srcery.json tests/srcery-theme.test.mjs
git commit -m "fix(pi): restore Srcery surface hierarchy"
```

- [ ] **Step 8: Perform the manual visual check**

Hot-reload or select the Srcery theme in Pi and confirm:

- submitted user messages have a visible `gray3` block;
- pending commands use neutral `gray2`;
- completed and failed commands retain green/red surfaces;
- selected rows remain more prominent at `gray4`;
- the hierarchy remains distinguishable in greyscale.
