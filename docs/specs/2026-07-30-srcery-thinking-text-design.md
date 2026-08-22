# Srcery Thinking Text Color Design

**Status:** Awaiting written-spec approval

**Date:** 2026-07-30

## Goal

Make Pi's visible thinking blocks and collapsed *Thinking...* label use the same subdued text color as the `Working...` status message.

## Current Behavior

Pi renders `Working...` through the `muted` theme token. The Srcery theme maps `muted` to `brightBlack` (`#917E6B`). Visible thinking text and the collapsed label both use `thinkingText`, currently mapped to `white` (`#C5B088`).

## Design

Change `thinkingText` from `white` to `brightBlack`. This directly matches Srcery's existing `muted` assignment without adding a palette color or alias.

The result is one consistent secondary-text treatment:

- `Working...`: `muted` → `brightBlack`
- visible thinking blocks: `thinkingText` → `brightBlack`
- collapsed *Thinking...* label: `thinkingText` → `brightBlack`

## Scope

Change one assignment in `pi/themes/srcery.json`:

- `thinkingText`: `white` → `brightBlack`

Keep thinking-level border colors, normal assistant text, Markdown, syntax, message surfaces, tool surfaces, and the curated Srcery palette unchanged.

## Testing

Extend the existing table-driven semantic contract in `tests/srcery-theme.test.mjs` to pin both sides of the intended match:

- `muted: brightBlack`
- `thinkingText: brightBlack`

Write the checks first and confirm only `thinkingText` fails. Then apply the one-token theme change and run the focused and full suites.

## Manual Validation

Hot-reload Srcery in Pi and confirm:

1. Visible thinking text matches the `Working...` message color.
2. The collapsed *Thinking...* label matches the same color.
3. Thinking remains visually subordinate to normal assistant text.

## Out of Scope

- Changing the `Working...` status color
- Changing thinking-level border colors
- Adding or aliasing palette variables
- Changing Pi rendering behavior
