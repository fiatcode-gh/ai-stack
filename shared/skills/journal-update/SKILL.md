---
name: journal-update
description: Log just-finished agent work into the user's weft graph (path controlled by the shell variable `${WEFT_GRAPH}` — typically `~/Documents/fiat-codex`) — appends a journal bullet for today, creates or extends any wiki-linked pages it touches, and matches the user's terse engineer-direct style. Trigger this whenever the user signals a task is wrapping up ("log this", "update weft", "write it up", "add to journal", "fiat-codex this", "I'm done"), and also proactively at the end of substantive coding work (a feature shipped, a bug rooted-caused, a service deployed, a learning worth remembering) — even if the user doesn't explicitly ask. Do not trigger for trivial one-line fixes, exploratory chatter, or work the user has not approved as finished.
---

# weft — Journal Update

> Siblings: `find-todo` surfaces open TODOs from the graph; `retrofit` cleans up old entries and promotes recurring nouns to pages. If the ask is "what's left to do" or "clean up / promote", hand off instead of logging.

The user's weft graph at `${WEFT_GRAPH}` is flat markdown: `journals/yyyy_MM_dd.md` plus `pages/Page Name.md` (filenames keep spaces; weft derives display titles). The daily journal is glance-level — it answers what happened and why it mattered. The archive is git, the PR, and the commit message; the journal links to them and never duplicates them.

The job: distill the session, append bullets in the user's voice, create or extend pages when earned, show a diff and confirm. The graph is in git — never commit or sync (`references/conventions.md`).

## Step 0 — graph path

```bash
[ -n "${WEFT_GRAPH:-}" ] && [ -d "${WEFT_GRAPH}" ] && echo "ok: ${WEFT_GRAPH}" || echo "MISSING"
```

On MISSING, stop and ask the user to configure it — persist commands per shell: `references/conventions.md` ("Graph path"). Never fall back to a hardcoded path. Always write `${WEFT_GRAPH}` with braces inside commands.

## Step 1 — recon

Read `references/voice.md` before writing the first bullet. Read, in parallel:

- Appending a DONE (light): today's journal, one recent non-empty day, and `ls "${WEFT_GRAPH}/pages/"` for existing page names.
- Creating or extending a page (full): also two more recent non-empty days and two pages closest to the topic.

Compute today pinned to WIB, and re-run on every invocation — a session can cross midnight, and a cached date writes into yesterday's file silently:

```bash
TZ='Asia/Jakarta' date '+%Y_%m_%d'      # journal filename
TZ='Asia/Jakarta' date '+%a, %d.%m.%Y'  # display title, e.g. Sun, 17.05.2026
```

Create today's file if it does not exist. When unsure about an external fact, check upstream docs instead of guessing.

## Step 2 — distill

- One headline bullet per accomplishment — a PR opened, a bug root-caused, a service deployed. Anatomy and verb rules: `references/voice.md`.
- At most 3 sub-bullets per DONE. The cap, priority order, and human-point-of-view rule are in `references/voice.md`.
- Follow-up TODOs become separate bullets — only ones that actually surfaced.
- If nothing is journal-worthy, say so and stop.

## Step 3 — wiki-links

For every `[[Page Name]]`: an exact match in `pages/` → use it. A near-miss (casing, plural, abbreviation) → use the existing page, don't fork the graph. No match → link without creating (weft indexes it as an unlinked reference), or create the page when the thing is substantive — a project, a deployed service, a procedure worth replaying. Ask before creating when in doubt. Naming and casing: `references/page-archetypes.md`.

## Step 4 — pages

Pick the archetype and mimic its exemplar page (`references/page-archetypes.md`). Before authoring from scratch, grep pages and journals for mentions of the topic and distill them; author fresh only when nothing exists.

## Step 5 — write and show

**5a.** Re-run the date commands from Step 1. Name the file you are about to write in the proposal.

**5b. Insertion point** — does the entry own a project?

- Yes → under that project's `## [[Project]]` heading, from the first bullet; create the heading if missing. Drop the now-redundant primary link (the heading carries it); secondary links stay inline. Primary link = first root-level project in the headline. A follow-up about a project owns that project.
- No (standalone TODO, one-off note) → flat at the top, above the first heading. Never mint a heading for a one-off, never append to the literal end of the file when a matching heading exists.

Meta entries for a page (`[[weft]]`, `[[AI Stack]]`) are project entries, trailing other sections. No `## Misc`.

**5c.** Run voice.md's banned-shapes check on the draft. Then apply the edit; show: new bullets with their line range and section, each touched page with a one-line summary. Ask "anything to tweak?" and wait for the green light.

Replace empty-day stubs (`- nothing notable`) instead of leaving them above real entries. Flag promotion candidates — nouns recurring without a page — and, after creating a page, grep for plain-text mentions of its title as retrofit candidates.

## Never

- More than 3 sub-bullets under one DONE.
- Fabricated links — omit, or leave a `TODO link` placeholder.
- AI or session machinery in entries — the human-point-of-view rule in `references/voice.md`.
- Reformatting or deleting existing substantive bullets unless asked.
