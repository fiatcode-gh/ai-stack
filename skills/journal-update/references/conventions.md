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

## Logseq syntax hazards — backtick literal hashes

Logseq tag-parses any bare `#token` in content into a tag page. A bare `#21`, `#13a`, `#188`, `#perf`, or `#bug` written as plain prose silently spawns a spurious tag page (`21`, `13a`, `perf`, …) that pollutes the graph's tag index — and cleaning it up later is a hand-backticking slog across every journal and page that emitted one. So: issue/PR/numeric refs and any literal `#word` you write as text must be wrapped in backticks, so they render as inline code instead of tags.

```
✅  cleared the review backlog `#21`–`#26`; `#13a` fixed the archiver hang
❌  cleared the review backlog #21–#26; #13a fixed the archiver hang
```

The rule generalizes past digits: **backtick literal hashes unless a Logseq tag is genuinely intended.** Reserve unbackticked `#tag` / `#[[Multi Word]]` ONLY for a real tag you mean to create — for these worklog skills that is essentially never.

**Self-check before declaring done.** After writing, grep the files you touched for an unbackticked hash and backtick any hit (excluding the scan exclusions above — a `#` inside a fenced block or URL is fine):

```bash
rg -n '(^|[^`])#\w' <files you touched>   # each hit = a #token Logseq will tag-parse; backtick it unless it's a deliberate tag
```

This is the same spirit as the "show diff and confirm" gate — a fast mechanical pass that catches the hazard before the user has to.

## Substance bar — page promotion

A new `[[Pattern]]` page needs **2+ sightings**, *or* 1 sighting + an obviously generalizable shape that will recur. A single sighting in a single context is a lesson, not a pattern — leave it nested under the DONE bullet. The bar exists because patterns earn weight by recurrence; a page that's only its lead line is debt.
