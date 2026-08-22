# Srcery Pi Theme Design

**Status:** Approved for specification review  
**Date:** 2026-07-29

## Goal

Provide a reusable Pi TUI theme based on the canonical Srcery palette. The theme must live in this repository so the user can register its path in Pi settings independently of the project.

## Scope

- Add one theme file at `pi/themes/srcery.json`.
- Give the theme the unique Pi name `srcery`.
- Include Pi's published theme JSON schema URL and all required Pi color tokens.
- Add a focused automated contract test for the theme file.

Out of scope: changing `~/.pi/agent/settings.json`, modifying terminal color settings, adding a light variant, or packaging the repository as a Pi package.

## Palette and Semantics

All theme variables are direct values from Srcery's canonical [`palette.json`](https://raw.githubusercontent.com/srcery-colors/srcery-palette/refs/heads/main/palette.json); the implementation does not invent derived colors.

| Role | Hex | Pi use |
| --- | --- | --- |
| Black | `#121110` | Base background |
| Gray 1 / 2 | `#1c1b19` / `#262522` | Tool and selected surfaces |
| Gray 3 / 4 / 5 / 6 | `#312f2c` / `#3b3935` / `#45433e` / `#504d47` | Borders and progressively muted content |
| Bright white | `#fce8c3` | Main text and bright content |
| White | `#c5b088` | Custom-message labels and secondary content |
| Bright black | `#917e6b` | Muted text and punctuation |
| Gold | `#fbb829` | Headings, warnings, bash mode |
| Blue / bright blue | `#2c78bf` / `#68a8e4` | Accent, functions, and medium thinking |
| Cyan / bright cyan | `#0aaeb3` / `#2be4d0` | Links, code, list bullets, and low thinking |
| Green / bright green | `#519f50` / `#98bc37` | Success, added diffs, strings, and minimal thinking |
| Red / bright red | `#ef2f27` / `#f75341` | Errors, removed diffs, and extra-high thinking |
| Magenta / bright magenta | `#e02c6d` / `#ff5c8f` | Numbers, high, and maximum thinking |
| Dark green / red / blue | `#294229` / `#4f2321` / `#1e5181` | Success, error, and pending tool backgrounds |

The selected and tool surfaces use the palette's explicit grayscale and dark semantic colors, retaining a recognizably Srcery hierarchy without custom color derivation.

## Accessibility

Parchment or bright colors are used over soot for primary readable content; warm gray is reserved for secondary content. The theme does not rely on hue alone for operational state: Pi already presents tool-state labels and diff `+`/`−` prefixes, which remain visible in greyscale. The manual check will cover tool status, diffs, selection, Markdown, syntax, and thinking borders.

## Validation

The test is written first and must fail before the theme exists. It validates that:

1. `pi/themes/srcery.json` exists and parses as JSON.
2. Its `name` is `srcery` and its `$schema` is Pi's theme schema URL.
3. Every required Pi color token is present.
4. Color values are defaults, valid `#rrggbb` values, or references declared in `vars`.
5. Every declared Srcery variable used by the theme has its exact canonical `palette.json` value.

After implementation, run the focused theme test, the repository test suite, and Pi diagnostics. The user activates the theme by adding the file path to their Pi settings and selecting `srcery`.
