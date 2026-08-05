# weft skill set — shared conventions

Operational rules shared across the weft skill set — the real file lives under journal-update's `references/` and is symlinked into each sibling skill's `references/`. Loaded on demand; the SKILL.md files point here instead of restating them.

## Graph path — required env var

The weft graph root lives in the shell variable `${WEFT_GRAPH}`. If you reached this reference file without `${WEFT_GRAPH}` already validated by your SKILL.md, **stop and ask the user to configure it** (typically `export WEFT_GRAPH="$HOME/Documents/fiat-codex"` in their shell rc). Do not fall back to a hardcoded default.

## Git and sync — never commit, never sync

The graph at `${WEFT_GRAPH}` is in git. Do not run `git commit`. Do not sync the graph. Sync is a manual step the user owns — even reverts are theirs. If a write goes wrong, the user reverts via their own tooling.

## Block indentation — 2 spaces per nesting level

Nest child blocks with **2 spaces per level** — never a tab, never 4 spaces. A level-1 child is 2 spaces, level-2 is 4, level-3 is 6. The rare surviving block property (`alias::`, …) sits 2 spaces in from its parent bullet's text, so a property under a level-1 bullet is 4 spaces total (2 nesting + 2 alignment).

```
- top-level bullet
  - child (2 spaces)
    - grandchild (4 spaces)
  - child with a property
    alias:: old-name       # 2 (nesting) + 2 (property alignment) = 4 spaces
```

weft parses both tabs and spaces, so 2-space stays readable — but the graph is normalized to 2-space and mixed indentation reads as drift. Don't emit tabs; older entries carry them from the retired Logseq desktop app (which wrote tabs on save), but the user now edits via weft + these skills. Code **inside** fenced blocks keeps its own indentation verbatim — only the structural prefix that positions the fence under its bullet follows the 2-space rule. retrofit's Cleanup treats stray tab/4-space nesting as a scan target.

## Headings — group content with `##`, bullets underneath

The graph's house style is document-shaped, not a pure Logseq outline: a section is a **bare markdown heading** (`## Title`), and its content sits as bullets *underneath* it — not as a `- ` bullet whose children are the section. weft renders bare headings and backlink-indexes any `[[link]]` in them; this is the *navigator, not an outliner* line the tool is built around. The old everything-is-a-bullet shape (and the bulleted-heading `- ## X` form) is retired Logseq residue.

- **`##` is the top level inside a file.** The page/journal title is the filename (weft displays it), so `#` stays unused: sections are `##`, sub-sections `###`. Never write a bulleted heading (`- ## X`).
- **Lead prose sits above the first heading** as bare text (no `- ` bullet) — a page opens with its identity line(s), then the first `##`.
- **Journals group by project.** Cluster a day's entries under `## [[Project]]` headings — the heading *is* the wiki-link, so each day contributes one clean backlink and backlink-jump lands on the day's work. Any entry with an owning project gets that project's heading from the first bullet, even if it's the only project that day; only genuinely project-less one-offs (a stray TODO, a cross-cutting note) stay flat, above the first heading.
- **A heading that names an existing page is a wiki-link** (`## [[Fruit Tracker]]`). A plain-text heading of a page name would trip weft's unlinked-references nag — so link it. A heading that is *not* a page name (`## Overview`, `## Gotchas`, `## See also`) stays plain text.
- **Don't repeat the group's scope in its bullets.** Under `## [[Eventur]]`, a bullet drops the now-redundant `[[Eventur]]` link; a *secondary* / cross-project link stays inline in the bullet.
- **Sectioning is positional** — everything after a `## heading` reads as belonging to it until the next heading. Put loose project-less one-offs *above* the first heading (the day's flat inbox); never leave a stray bullet stranded after a project group.

## Scan exclusions

When scanning for drift, plain-text mentions, residue, or markers, exclude these — a false positive inside any of them turns a proposal into noise the user has to filter, which defeats the purpose of the per-bullet consent flow:

- `:LOGBOOK:` … `:END:` blocks — Logseq-generated time tracking (`CLOCK: [date]--[date]`), never user content; their `--` is machine-emitted and out of scope for cleanup.
- Fenced code blocks (```` ``` ````) and inline `` `code` ``.
- URLs (`http://`, `https://`, `mailto:`).
- The current page's own self-mentions — don't link `Authelia` inside `pages/Authelia.md`.

## AI-stock phrases — never in the user's prose or in your proposals

`comprehensive`, `robust`, `seamlessly`, `leveraged`, `streamlined`, `cutting-edge`. The user's prose is plain; these are imports from the wrong register. retrofit's Cleanup treats them as scan targets; journal-update and retrofit both keep them out of their own output.

## weft syntax hazards — backtick literal `[[links]]`

weft renders a bare `[[X]]` in content as a live link *and* indexes it as a backlink. So a literal wiki-link *example* written as prose — naming the syntax, not actually linking the page — becomes a real link and spawns a spurious backlink on `pages/X.md`. When you mean the link form itself, wrap it in backticks so it renders as inline code; reserve a bare `[[Page Name]]` for when you genuinely intend the live link.

```
✅  every `[[Page Name]]` you write becomes a backlink — match an existing page exactly
❌  every [[Page Name]] you write becomes a backlink — match an existing page exactly
```

(The old bare-`#NN` / `#token` backtick rule is retired: it existed only because Logseq desktop tag-parsed `#21` into a junk page, and Logseq desktop is gone — weft treats `#` as plain text, nothing tag-parses it.)

## Substance bar — page promotion

A new `[[Pattern]]` page needs **2+ sightings**, *or* 1 sighting + an obviously generalizable shape that will recur. A single sighting in a single context is a lesson, not a pattern — leave it nested under the DONE bullet. The bar exists because patterns earn weight by recurrence; a page that's only its lead line is debt.
