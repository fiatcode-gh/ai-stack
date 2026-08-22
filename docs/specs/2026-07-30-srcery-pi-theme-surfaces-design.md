# Srcery Pi Theme Surface Hierarchy Design

**Status:** Awaiting written-spec approval

**Date:** 2026-07-30

## Goal

Make Pi's user-message and command blocks visibly distinct while preserving Srcery's warm UI hierarchy and state meaning.

## Problem

The current theme is palette-correct but visually weak in Pi:

- `userMessageBg: gray1` (`#1C1B19`) sits too close to Srcery black (`#121110`), so submitted user messages appear to have no background.
- `toolPendingBg: darkBlue` (`#1E5181`) makes ordinary command execution read as a strong blue status panel rather than a neutral Srcery surface.

## Surface Hierarchy

Use progressively lighter warm grays for neutral structure and reserve tinted backgrounds for completed state:

| Role | Required variable | Hex |
| --- | --- | --- |
| Terminal background | `black` | `#121110` |
| Pending tool | `gray2` | `#262522` |
| User message | `gray3` | `#312F2C` |
| Selection | `gray4` | `#3B3935` |
| Successful tool | `darkGreen` | `#294229` |
| Failed tool | `darkRed` | `#4F2321` |

This removes the generic blue command block while retaining green and red state cues. Pi's tool labels and command content remain present, so state is not communicated by hue alone.

## Scope

Change two assignments in `pi/themes/srcery.json`:

- `userMessageBg`: `gray1` → `gray3`
- `toolPendingBg`: `darkBlue` → `gray2`

Keep `selectedBg: gray4`, `toolSuccessBg: darkGreen`, and `toolErrorBg: darkRed` unchanged.

## Testing

Extend the existing table-driven semantic contract in `tests/srcery-theme.test.mjs` to pin:

- `userMessageBg: gray3`
- `toolPendingBg: gray2`
- `toolSuccessBg: darkGreen`
- `toolErrorBg: darkRed`

Write the assertions first and confirm the current theme fails specifically for `userMessageBg` and `toolPendingBg`. Then apply the two assignment changes and confirm the focused and full suites pass.

## Manual Validation

Activate or hot-reload the Srcery theme and inspect:

1. A submitted user message is visibly boxed against the terminal background.
2. A pending command uses a neutral warm-gray block.
3. Successful and failed commands retain distinguishable state surfaces.
4. Selected rows remain more prominent than user messages.
5. The hierarchy remains legible in greyscale.

## Out of Scope

- Changing syntax, Markdown, warning, or thinking colors
- Adding omitted palette colors
- Changing Pi's rendering behavior
- Controlling the terminal's global background
- Editing Pi settings
