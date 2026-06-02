# Logseq skill set — shared conventions

Operational rules common to journal-update, find-todo, and retrofit. Loaded on demand; the SKILL.md files point here instead of restating them.

## Git and sync — never commit, never sync

The graph at `~/Documents/fiat-codex` is in git. Do not run `git commit`. Do not run `logseq-sync`. Sync is a manual step the user owns — even reverts are theirs. If a write goes wrong, the user reverts via their own tooling.

## Scan exclusions

When scanning for drift, plain-text mentions, residue, or markers, exclude these — a false positive inside any of them turns a proposal into noise the user has to filter, which defeats the purpose of the per-bullet consent flow:

- `:LOGBOOK:` … `:END:` blocks — Logseq-generated time tracking (`CLOCK: [date]--[date]`), never user content; their `--` is machine-emitted and out of scope for cleanup.
- Fenced code blocks (```` ``` ````) and inline `` `code` ``.
- URLs (`http://`, `https://`, `mailto:`).
- The current page's own self-mentions — don't link `Authelia` inside `pages/Authelia.md`.

## AI-stock phrases — never in the user's prose or in your proposals

`comprehensive`, `robust`, `seamlessly`, `leveraged`, `streamlined`, `cutting-edge`. The user's prose is plain; these are imports from the wrong register. retrofit's Cleanup treats them as scan targets; journal-update and retrofit both keep them out of their own output.

## Substance bar — page promotion

A new `[[Pattern]]` page needs **2+ sightings**, *or* 1 sighting + an obviously generalizable shape that will recur. A single sighting in a single context is a lesson, not a pattern — leave it nested under the DONE bullet. The bar exists because patterns earn weight by recurrence; a page that's only its lead line is debt.
