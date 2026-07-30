# Srcery Pi Theme Fidelity Patch Design

**Status:** Awaiting written-spec approval

**Date:** 2026-07-30

## Goal

Make Pi's Srcery theme follow the official Srcery semantic roles identified during review while preserving the existing curated palette and theme structure.

## Source Baseline

- Srcery palette commit: `1176afc74f23dc4ff7c4f3bb116ea327b006f4bb`
- Srcery Vim semantic mapping commit: `d4889a85c26702217838da941f921042c17b6397`

## Scope

Change seven assignments in `pi/themes/srcery.json`:

| Pi token | Current | Required |
| --- | --- | --- |
| `selectedBg` | `gray2` | `gray4` |
| `toolOutput` | `white` | `brightWhite` |
| `syntaxKeyword` | `magenta` | `red` |
| `syntaxFunction` | `brightBlue` | `yellow` |
| `syntaxVariable` | `white` | `brightWhite` |
| `syntaxType` | `cyan` | `brightBlue` |
| `syntaxOperator` | `blue` | `white` |

The syntax assignments follow the official Srcery Vim base groups. `selectedBg` follows Srcery's selected popup-menu surface. `toolOutput` uses Srcery's normal foreground, improving pending-tool contrast from 3.90:1 to 6.85:1 over `darkBlue`.

## Testing

Extend `tests/srcery-theme.test.mjs` before changing the theme. Add explicit assertions for all seven required assignments so the focused test fails against the current theme. Then update the theme and confirm the same test passes.

Keep the existing structural assertions for JSON parsing, Pi token coverage, variable references, and exact palette values.

## Validation

Run:

1. `node tests/srcery-theme.test.mjs`
2. `bash tests/run.sh`
3. JSON and JavaScript language-server diagnostics for the changed files
4. Pi Lens diagnostics for the changed files

## Out of Scope

- Adding the six unused Srcery palette colors
- Changing warning or Markdown mappings
- Controlling the terminal's global background
- Editing Pi settings
- Refactoring unrelated theme or test code
