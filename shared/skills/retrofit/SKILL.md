---
name: retrofit
description: Refactor and clean up the user's weft graph (path controlled by the shell variable `${WEFT_GRAPH}` — typically `~/Documents/fiat-codex`) — promote recurring nouns to dedicated pages, retrofit plain-text mentions of existing pages to wiki-links, clean up voice/format drift in old entries, migrate legacy bullet-outline pages to the `##` heading house style, and distill multi-mention topics into proper [[Pattern]] or [[Concept]] pages. Trigger this whenever the user asks to "clean up", "retrofit", "promote `[[X]]`", "make X a page", "link the mentions of Y", "audit my notes for drift", "migrate to headings", "consolidate", or "distill" anything in their graph. Also trigger when the user signals that a recurring topic has earned its own node ("X keeps coming up", "Y is becoming a real pattern"). Do not trigger for one-off edits the user is making themselves, for writing new journal entries (that's the sibling `journal-update` skill), or for querying open work (that's the sibling `find-todo` skill).
---

# weft — Retrofit

> **Sibling skills** in the same weft skill set: `journal-update` is for *new* work logged into today's journal. `find-todo` is for *querying* open TODOs. This skill is for *modifying old content* — promotion, linking, cleanup, distillation. Modify-old-content is the dangerous mode; the other two are append-only.

The user's weft graph at `${WEFT_GRAPH}` accretes structure over time. Topics that started as casual mentions earn pagehood once they recur. New pages need their plain-text mentions linked back. Voice and format drift across months of journals. Patterns hide in scattered entries until someone consolidates them. This skill is the careful, dry-run-first tool that handles those refactors.

Your job, when this skill triggers, is to:

1. Identify which retrofit operation the user wants — they may name one explicitly, or ask vaguely and you'll propose.
2. Scan the graph and produce a **proposal** — never silent edits.
3. Walk the user through what you'd change, get per-batch consent, then apply.
4. Show the diff after applying, in the same plain shape as the proposal.

## Graph path — required env var

The weft graph root lives in the shell variable `${WEFT_GRAPH}`. **Before any other step**, confirm it is set and points at an existing directory:

```bash
[ -n "${WEFT_GRAPH:-}" ] && [ -d "${WEFT_GRAPH}" ] && echo "ok: ${WEFT_GRAPH}" || echo "MISSING"
```

If that prints `MISSING` (or `${WEFT_GRAPH}` is unset/empty), **stop and ask the user to configure it.** Recommend they pick the graph root (commonly `~/Documents/fiat-codex`) and persist it in their shell rc, then start a fresh session:

```bash
echo 'export WEFT_GRAPH="$HOME/Documents/fiat-codex"' >> ~/.bashrc   # or ~/.zshrc
```

Do **not** fall back to a hardcoded default — that is the failure mode this env var exists to prevent. Use `${WEFT_GRAPH}` (braces, never bare `$WEFT_GRAPH`) inside any `rg` / `cat` / `ls` / `grep` command in this skill so it expands correctly when concatenated with subpaths.

## Why this skill is the dangerous one

`journal-update` only *appends* to today's journal. `find-todo` only *reads*. This skill *rewrites old content* — months-old journal entries, established pages. Wrong rewrites are toxic in two ways: they fabricate history, and they erode the user's voice. The discipline is **propose first, apply second, never silently modify, always show diffs**. If you're tempted to "just make the obvious fix", stop and propose.

The graph is in git — you don't run git operations, even reverts. If a retrofit goes wrong, the user reverts via their own tooling. See `references/conventions.md`.

## Operations

This skill has four operation modes. Pick one based on user intent — they often name it directly. When ambiguous, ask.

| User says | Operation |
|---|---|
| *"make `[[X]]` a real page"*, *"promote X"*, *"X keeps coming up"* | **Promote** |
| *"link the mentions of `[[X]]`"*, *"retrofit references to X"* | **Retrofit Refs** |
| *"clean up the [[2026_04 journals]]"*, *"audit my voice in old entries"* | **Cleanup** |
| *"distill the X pattern across recent journals"*, *"there's a pattern in X, write it up"* | **Distill** |

Operations compose. A typical session: distill a pattern into a new `[[Page]]` (Distill), then retrofit unlinked mentions across old journals (Retrofit Refs). When you finish one operation, ask whether to chain into the next obvious follow-up — don't assume.

### Operation 1 — Promote

A noun keeps appearing in plain text (or as an inline wiki-link to a page that doesn't exist yet). It's earned its own node.

**Scan:**

```bash
# Count plain-text occurrences of candidate nouns across the graph.
rg --no-heading -c --pcre2 '\b<candidate>\b' "${WEFT_GRAPH}/journals/" "${WEFT_GRAPH}/pages/"
```

For unprompted promotion-candidate discovery (user said *"any pages I should be making?"*), look for:

- Capitalized multi-word phrases appearing 3+ times across distinct files.
- Wiki-links like `[[X]]` where `pages/X.md` doesn't yet exist (unresolved refs).
- Service/tool/project names appearing in `Server Stack.md` or `OpenClaw.md` but lacking their own page.

**Propose:**

1. Show the count and a few example mentions (1-2 lines each, with their source).
2. Recommend an archetype (Project/Service, How-to, Concept, Pattern, Glossary stub) per `references/page-archetypes.md`. The archetype determines lead-line shape and tag prefix.
3. Draft the new page (or at minimum the lead line) and show it. Pages should be earned by *substance*, not first-mention — if you can only fill the lead line and a one-liner, it might be a [[Glossary stub]] rather than a real page.
4. After the user confirms the page, chain into **Retrofit Refs** to swap plain-text mentions to wiki-links. Don't do this silently — confirm.

**Distill before authoring.** Before drafting a fresh page, `rg <topic>` across journals and pages and pull whatever the user already wrote about it. Distill from their existing language — voice is pre-calibrated and the facts are pre-validated. Fresh prose is the higher-risk path; fall back to it only when no ambient material exists, and lean on your harness's web/library-doc tooling when the page is about an external tool whose current behavior may have drifted from memory.

### Operation 2 — Retrofit Refs

A page exists (`pages/Authelia.md`), but old journal entries still say *Authelia* in plain text. Convert those to `[[Authelia]]`.

**Scan:**

```bash
# Find plain-text mentions of an existing page name.
rg --no-heading -n --pcre2 '(?<!\[\[)\bAuthelia\b(?!\]\])' "${WEFT_GRAPH}/journals/" "${WEFT_GRAPH}/pages/"
```

Refinements:

- **Case-sensitive by default.** Wiki-links are case-sensitive in weft. `authelia` lowercased is a different ref than `Authelia` — don't auto-link the lowercase. Show it in the proposal as a question.
- **Exclude code blocks and URLs.** Detect fenced ```` ``` ```` blocks, inline `` `code` ``, and URLs (`http://` / `https://`). Don't link inside these — that breaks rendering and corrupts paths.
- **Exclude the page's own self-mentions.** Don't link `Authelia` inside `pages/Authelia.md`.
- **Watch for near-misses.** `[[Authelia]]'s dashboard` vs `the Authelia dashboard` is fair to link. `the authelia config flag is...` (lowercase, technical reference) is not — flag it for the user.

**Propose:**

Show every match grouped by source, with a few words of surrounding context, and a checkbox-style choice per file:

```
pages/Authelia.md → retrofit candidates: 14 plain-text mentions across 9 files

  journals/2026_03_12 (2 matches)
    L8:  "...deployed Authelia in [[Server Stack]] today..."
    L12: "Authelia config went through three iterations..."
  journals/2026_03_15 (1 match)
    L4:  "...Authelia's session timeout..."
  pages/Server Stack.md (3 matches)
    L22, L41, L67
  ...

Apply all? Pick per-file? Skip the lowercase ones?
```

Default to **per-file batches** — the user reviews a file at a time. Don't bulk-apply across the whole graph in one shot.

### Operation 3 — Cleanup

Voice and format drift creeps in over months. Drift comes in two opposite failure modes, and the skill catches both:

- **Over-writing** — prose bullets that ran on, AI-stock phrases that slipped past, em-dash chains. The voice is too formal/polished for the journal's register.
- **Under-writing** — bare-noun bullets with no state marker, vague-verb filler narration (*"learning how to X"*, *"contribute to Y"*, *"try to use Z"*), title-case starts, third-person developer self-reference (*"caught by the user"*). The voice is too unconstructed for the register.

Both are drift; under-writing is the more common shape in older entries (early-graph experiments), over-writing in entries that landed after long LLM-assisted sessions.

**Anti-patterns to detect:**

*Over-writing:*

- **Multi-sentence prose bullets.** A bullet with two full sentences or a "moreover/furthermore/additionally" — too long for the journal voice.
- **AI-stock phrases.** The user's prose is plain; these are imports from the wrong register. Blocklist in `references/conventions.md`.
- **Em-dash narrative chains.** `X — Y — Z` where each dash starts a new clause, not paired-dashes citation. One em-dash per bullet for trailing context; second one is a sub-bullet candidate.

*Under-writing:*

- **Missing state markers.** A bullet that describes finished work but has no `DONE`/`TODO`/`LATER` prefix. Drift mode: the user wrote a noun-stub during the work and never came back to label it. Propose adding the right marker — `DONE` for clearly-completed work, `TODO`/`LATER` for unfinished, based on sub-bullet evidence or surrounding journal context.
- **Vague-verb filler narration.** *"learning how to X"*, *"contribute to Y"*, *"try to use Z"* — session-transcript phrasings that read as narration of the *intent*, not the *work*. Propose a concrete action verb (`write up`, `add`, `port`, `attempt`) or — for genuinely open-ended items — demote to `LATER`.
- **Capitalization drift.** Title-case at the bullet start (`Reorganize [[X]]`, `This sprint will...`) when the register is lowercase-casual. Lowercase the leading word unless it's a proper noun.
- **Wrong verb policy.** Noun-shaped bullets without a verb (`[[Project]] dashboard bugs` rather than `fix [[Project]] dashboard bugs`). The verb policy in `references/voice.md` ("Verb policy — link-text shape drives it") codifies the rule: if the link text is a noun, prepend a verb; if it's already a verb-phrase, don't double-verb.
- **Third-person developer self-reference.** `caught by the user`, `the user asked`, `the user noticed` where *the user* means the developer, not an end-user of an app — session-transcript voicing that breaks the implicit-first-person register. Includes the passive shape (`caught by the user asking`, `flagged by the user during review`) where the work is the grammatical subject and *by the user* is the agent. Rewrite to first person (`caught by my own follow-up`, `I asked`) or drop the actor (`surfaced when…`, `came up in review`). Full rule and examples in `references/voice.md` ("Voice — implicit first person" + "Passive 'by the user'"). Scan: `rg -i 'by the user|the user (asked|caught|noticed|reported|pointed|flagged|redirected|told|said|found|spotted)'`.

*Residue:*

- **`--` instead of `—`.** ASCII double-hyphen is older-entry residue. Default to em-dash. Match it only outside the scan exclusions in `references/conventions.md` — in particular, `:LOGBOOK:` blocks contain machine-emitted `CLOCK: [date]--[date]` timestamps that are out of scope.
- **`->` instead of `→`.** Same kind of older-entry residue. Same scan exclusions.

*Content quality:*

- **TODO without an actionable.** A `TODO` whose body is a vague *"think about X"* or *"contribute to Y"* — propose either making it concrete or moving to `LATER` / `[[Inbox]]`.
- **Process-recital bullets.** A `process —` sub-bullet that only restates the standard pipeline (`brainstorm → spec → plan → subagent-driven-development → ship`) or lists model-tier assignments (*"haiku implementers, sonnet reviewers, opus review"*), with no finding the process actually produced — boilerplate; propose deletion. Keep `process —` bullets that carry a real finding (a review that caught a bug, a resume mechanic that bit, a pre-publish state-check). See the "Don't recite the process" rule in `references/voice.md`.

*Structure (Logseq outline → heading house style):*

The graph is migrating from the pure-bullet Logseq shape to document-shaped pages: sections are bare `## ` headings with bullets underneath, journals group under `## [[Project]]` headings. Full rules in `references/conventions.md` ("Headings"). The drift shapes to catch:

- **Bulleted section labels.** A top-level `- Overview` / `- Features` / `- Gotchas` bullet whose children are the section — the retired outline shape. Promote the label to a bare `## ` heading and dedent its children one level (they become top-level bullets under it).
- **Bulleted headings (`- ## X`).** The Logseq heading-in-a-bullet form. Strip the leading `- ` so it's a bare `## X` heading.
- **Lead as a bullet.** A page whose opening identity line is a `- ` bullet. Un-bullet it to bare lead prose above the first heading.
- **`See also` as a fused bullet.** `- See also: [[X]], [[Y]]` packs a section label and its content into one line. Split it: a bare `## See also` heading with `- [[X]], [[Y]]` as a bullet underneath. The heading stays plain text — it isn't a page name. Always do this one; it's structural, not a judgement call.
- **Tab indentation.** Leading tabs are retired Logseq-desktop residue (the app wrote tabs on save). Convert one tab per nesting level to 2 spaces, per `references/conventions.md` ("Block indentation"). Code *inside* fenced blocks keeps its own indentation verbatim — only the structural prefix positioning the fence converts. Do this on every file you touch, not as a standalone pass.
- **Journal days without clean project grouping.** A day that streams `- DONE …` bullets with no `## [[Project]]` headings, *or* a lone `## [[Project]]` heading whose bullets still carry the redundant project link inline (the flat-first-then-promote artifact). Group every project-owning entry under its `## [[Project]]` heading (heading = the wiki-link), drop the now-redundant project link from each grouped bullet, and lift genuinely project-less one-offs to the flat region *above* the first heading. A single-project day still gets that project's heading — don't leave it flat. The old trailing `## Misc` bucket is retired; project-less one-offs live at the top.

This structural migration is **per-file** consent, not per-bullet — a page's restructure is one reviewable unit. Show the before/after of the whole file (or its section skeleton) and apply on the user's say-so. Range-scope it (a handful of pages, one project's files) — this is how the graph's ~170 legacy files get migrated over time, not in one sweep.

**Scan exclusions — important.** When scanning for drift, exclude `:LOGBOOK:` blocks, code fences, inline code, URLs, and the current page's own self-mentions. The full list and the reason it matters are in `references/conventions.md`.

**Scope discipline.** Cleanup needs a target range — *"the April journals"*, *"the [[OpenClaw]] page"*, *"everything from before March"*. Whole-graph cleanup is too much to review in one batch; ask for a range if the user didn't give one.

**Propose:**

For each match, show the original line, the proposed rewrite, and the rule-violated tag:

```
journals/2026_03_22 L17  (rule: AI-stock phrase, prose-bullet)
  - DONE deployed [[OpenClaw]] which leverages a comprehensive set of auth modes, seamlessly integrated with [[Authelia]] via OAuth — this provides robust security
  → DONE deploy [[OpenClaw]] in [[Server Stack]], auth via [[Authelia]] OAuth
    - cleanup: drop "leverages", "comprehensive", "seamlessly", "robust"; collapse to one breath; promote the auth detail to a sub-bullet if it has any specifics worth keeping
```

**Voice-preservation rule.** When proposing a rewrite, read `references/voice.md` first — it's the shared voice spec. The point of the cleanup is to push toward the user's actual register, not your own polish. If you can't produce a rewrite that sounds like them, leave the line and flag it for the user to handle.

**Per-bullet consent.** Cleanup is the most voice-sensitive operation. Apply rewrites one bullet at a time with explicit user approval on each — *"yes, apply"* / *"different rewrite"* / *"skip"*. Batch-apply is for the user's explicit *"yes do all of these"* after they've sampled.

### Operation 4 — Distill

A topic — usually a recurring footgun, a debugging heuristic, or an architectural shape — appears across multiple journal entries as a `lesson:` or `difficulty:` sub-bullet, but doesn't yet have its own `[[Pattern]]` or `[[Concept]]` page. Distill it.

**Scan:**

```bash
# Find every journal entry where the topic shows up in a lesson/sub-bullet shape.
rg --no-heading -n -B 2 -A 6 '<keyword>' "${WEFT_GRAPH}/journals/"
```

**Substance bar.** A new `[[Pattern]]` page has to clear the recurrence bar before you draft it — see `references/conventions.md`. Don't promote prematurely; a single sighting is a lesson, not a pattern.

**Propose:**

1. List the sightings — date, file, the lesson-bullet verbatim with surrounding context.
2. Identify the shape: *what's the trigger?*, *what's the rule?* — both need to be memorable for the page to do its job.
3. Draft a `[[Pattern]]` page using the archetype: opener with `*when it bites:*`, `Why it sneaks in`, `Sightings` (one entry per journal date with a link back), `Heuristics`, `See also`. Show the draft.
4. After the user confirms, **link from each sighting back to the new page** as a follow-up retrofit. That cross-link is what makes the pattern actually discoverable from a future journal entry.

**Don't fabricate the third sighting.** If the user says *"this happened twice but feels like a real pattern"*, fine — write the page with two sightings and an honest *"watching for the third"* note. Inventing a third example to round it out makes the page lie.

## Process — overall

The same scaffolding wraps every operation:

### Step 1 — Reconnaissance

- `ls "${WEFT_GRAPH}/pages/"` to see what already exists. A "page doesn't exist" assumption you make wrong becomes a duplicate-page bug.
- Read 2-3 recent journal entries to calibrate voice before any rewrite. Same rule as journal-update — voice is a register, the only way to stay in it is to re-read.
- Read whichever existing page is closest to what you'll create or modify; mirror its shape.

### Step 2 — Scope

Confirm with the user:

- Which operation (Promote / Retrofit Refs / Cleanup / Distill).
- What range of the graph (a project, a date range, the whole graph).
- Auto-chain into follow-ups? (Promote → Retrofit Refs is the common chain.)

When in doubt, propose narrow and let the user broaden. Narrow scope produces a reviewable proposal; broad scope produces a proposal too large to review carefully — and unreviewed retrofits are the failure mode this skill exists to prevent.

### Step 3 — Propose

Produce the proposal in plain markdown, terse. Per operation:

- **Promote**: archetype + draft of the new page lead.
- **Retrofit Refs**: grouped match list, per-file batches.
- **Cleanup**: per-bullet `original → rewrite` pairs with rule-violated tags.
- **Distill**: sightings list + draft of the new page.

**Show the diff format the user will see**, not a free-form summary. The user is going to compare proposal to applied output line by line.

### Step 4 — Apply

On user say-so, apply the changes. Match exactly what was proposed — no silent broadening. After applying, show:

- Files modified, with a one-line summary per file.
- Any sub-bullets or related content that *also* moved (e.g., distillation extracted lessons from old entries into a new page — call that out so the user knows where things went).
- Any chained follow-ups available (*"shall I retrofit unlinked mentions of the new `[[Pattern Name]]` next?"*).

**Don't commit or sync.** Same rule as the journal skill — see `references/conventions.md`.

### Step 5 — Audit

After a substantial retrofit (>5 files modified or any new page created), do a quick post-hoc check:

- `grep -l "<old form>" "${WEFT_GRAPH}/pages/" "${WEFT_GRAPH}/journals/"` to confirm no missed mentions of what you renamed.
- For new pages: confirm the tag prefix (`[[Service]]`, `[[Pattern]]`, etc.) is present.
- For cleanups: re-read one or two of the rewritten bullets and ask yourself: *does this still sound like the user?* If no, propose the revert.

## What to never do

- Don't **silently rewrite content**. Every modification of existing journal/page content needs an explicit proposal step. The skill's value is that the user trusts it not to fabricate or drift their voice.
- Don't **bulk-apply across operations**. Don't promote a noun *and* retrofit refs *and* clean up nearby voice issues in one sweep. Each operation has its own consent gate.
- Don't **rewrite bullets that are already in the user's voice**. *"Clean up" is for drift, not for personal preference*. If a bullet reads fine, leave it.
- Don't **fabricate sightings, mentions, or counts**. Numbers come from the actual scan. If you can't verify a count, say so.
- Don't **modify code blocks, URLs, or fenced content** during ref-retrofitting. The pattern-detection there is fiddly; default to safe-skip.
- Don't **promote a topic without the substance bar**. A page that's only its lead line is debt — it'll get archaeologized later. The Glossary stub archetype exists for "I need this to be a link target, no substance yet" — use it instead of empty pages.
- Don't **use AI-stock phrases in your own proposals**. The retrofit you propose has to read like the user — those words (blocklist in `references/conventions.md`) are exactly what this skill is supposed to be removing.

## When in doubt

Show fewer, narrower changes than you think the user wants. The point of retrofit is *careful* edits the user can trust. A narrow, accepted proposal can chain; a broad, declined proposal wastes the loop and erodes confidence in the skill.
