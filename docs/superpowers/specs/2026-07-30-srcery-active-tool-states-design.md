# Srcery Active and Tool State Design

**Status:** Awaiting written-spec approval

**Date:** 2026-07-30

## Goal

Replace Pi's blue active accent and green completed-tool wash with a warmer Srcery treatment that communicates lifecycle through prominence as well as color.

## Problem

The current mappings are palette-valid but visually overstate transient state:

- `accent: brightBlue` makes the spinner before `Working...` feel disconnected from Srcery's warm neutral interface.
- `toolSuccessBg: darkGreen` leaves completed tool blocks as persistent green slabs.

## Design

Use Srcery yellow for active attention and warm grays for tool elevation:

| Role | Required variable | Hex |
| --- | --- | --- |
| Terminal background | `black` | `#121110` |
| Completed tool | `gray1` | `#1C1B19` |
| Pending tool | `gray2` | `#262522` |
| User message | `gray3` | `#312F2C` |
| Selection | `gray4` | `#3B3935` |
| Active accent | `yellow` | `#FBB829` |
| Failed tool | `darkRed` | `#4F2321` |

The pending block remains raised while work is active. On completion it recedes toward the terminal background. Errors retain a tinted surface. This hierarchy communicates state through value and lifecycle, not hue alone.

## Shared Accent Effects

Pi renders the `Working...` spinner through the shared `accent` token. Changing it to yellow also changes other accent consumers, including the Pi logo, selected text, cursors, and Agent running indicators. This is intentional. Completion checkmarks remain green because the `success` token is unchanged.

## Scope

Change two assignments in `pi/themes/srcery.json`:

- `accent`: `brightBlue` → `yellow`
- `toolSuccessBg`: `darkGreen` → `gray1`

Preserve `toolPendingBg: gray2`, `toolErrorBg: darkRed`, `success: green`, `userMessageBg: gray3`, and `selectedBg: gray4`.

## Testing

Update the semantic contract in `tests/srcery-theme.test.mjs` to pin:

- `accent: yellow`
- `toolSuccessBg: gray1`
- the surrounding pending, error, message, selection, and success mappings

Write the changed assertions first and confirm the current theme fails specifically for `accent` and `toolSuccessBg`. Then apply the two mapping changes and confirm the focused and full suites pass.

Run an ANSI renderer probe against Pi's `WorkingStatusIndicator` to verify the spinner emits Srcery yellow (`#FBB829`).

## Manual Validation

Hot-reload the Srcery theme and inspect:

1. The spinner before `Working...` appears gold rather than blue.
2. Pending tools remain visibly raised on `gray2`.
3. Completed tools recede to `gray1` instead of remaining green.
4. Failed tools retain the dark-red surface.
5. The active/completed distinction remains legible in greyscale.
6. Shared accent consumers remain coherent after becoming gold.

## Out of Scope

- Adding a spinner-only theme token or custom renderer
- Changing Agent completion symbols
- Changing the `success`, warning, syntax, Markdown, or thinking mappings
- Adding colors outside the curated Srcery palette
- Editing Kitty font or terminal background settings
