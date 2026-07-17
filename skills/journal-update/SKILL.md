---
name: journal-update
description: Log just-finished Claude Code work into the user's weft graph (path controlled by the shell variable `${WEFT_GRAPH}` — typically `~/Documents/fiat-codex`) — appends a journal bullet for today, creates or extends any wiki-linked pages it touches, and matches the user's terse engineer-direct style. Trigger this whenever the user signals a task is wrapping up ("log this", "update weft", "write it up", "add to journal", "fiat-codex this", "I'm done"), and also proactively at the end of substantive coding work (a feature shipped, a bug rooted-caused, a service deployed, a learning worth remembering) — even if the user doesn't explicitly ask. Do not trigger for trivial one-line fixes, exploratory chatter, or work the user has not approved as finished.
---

# weft — Journal Update

> **Sibling skills** in the same weft skill set: `find-todo` surfaces outstanding TODOs from the graph by topic or session context. `retrofit` cleans up old entries, promotes recurring nouns to pages, and links unlinked references. If the user is asking *"what's left to do about X?"* or *"clean up / promote `[[X]]`"*, hand off rather than logging here.

The user keeps a personal weft graph at `${WEFT_GRAPH}` — a daily-journal-driven knowledge base (flat markdown under `pages/` + `journals/`, format adapted from Logseq). The daily journal is the entry point — every notable thing they did flows through there as a single bullet, and anything worth remembering past today gets distilled into a wiki-linked page.

Your job, when this skill triggers, is to:

1. Figure out what was actually accomplished in this session.
2. Append the right bullets to today's journal in the user's voice.
3. Decide which wiki-linked pages to add or extend, and do so.
4. Show the user a diff and confirm before any second pass.

The graph is in git — never commit or sync (see `references/conventions.md`).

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

## Graph layout

```
${WEFT_GRAPH}/
├── journals/yyyy_MM_dd.md   ← daily entry, your main target
├── pages/Page Name.md        ← wiki-link targets; filenames keep spaces
└── logseq/config.edn
```

Journal page title (what weft displays, not the filename): `EEE, dd.MM.yyyy` — e.g. `Sun, 17.05.2026`. You only ever touch the filename form (`yyyy_MM_dd.md`); weft derives the title.

Date: compute today pinned to the user's timezone (WIB / UTC+7), NOT the host clock — the host may be on UTC (a server) or another zone (travelling), and a bullet filed under the wrong date is hard to find later. Force the offset:

```bash
TZ='Asia/Jakarta' date '+%Y_%m_%d'      # journal filename — yyyy_MM_dd.md
TZ='Asia/Jakarta' date '+%a, %d.%m.%Y'  # display title — e.g. Sun, 17.05.2026
```

If today's journal doesn't exist yet, create it.

## The user's writing voice

The journal has a specific register — terse, lowercase, engineer-direct, em-dashes for trailing context, wiki-links as connective tissue. The full spec — bullet anatomy, verb policy, em-dash discipline, sub-bullet roles, the lesson bar, bundling — is in `references/voice.md`. Read it before your first bullet; it's shared with `retrofit`, so a cleanup and a fresh entry calibrate to the same target.

The reference is the steady-state pattern; recent entries are ground truth — recalibrate against the graph (see Step 1).

## Process

### Step 1 — Reconnaissance

Tier the recon to the work; run the reads in parallel.

- **Appending a DONE bullet to an existing day** (light): read today's journal plus one recent non-empty day to re-calibrate voice, and `ls "${WEFT_GRAPH}/pages/"` so your wiki-links match existing page names. That's enough to match the register and avoid forking a page name.
- **Creating or extending a page** (full): also read 3 recent journal entries (today + 2 prior non-empty days) and the 2 pages closest to what you're touching — you need their structure before you mirror it, and the extra context is what prevents duplicate pages and shape drift.

Compute today's date pinned to WIB (the `TZ='Asia/Jakarta' date …` commands in Graph layout). **Re-run the date commands on every invocation** — a session can roll across midnight, in which case a date cached from a prior turn targets yesterday's file and the write succeeds silently under the wrong day. If today's journal already has content, read it carefully — you're inserting into an existing structure (Step 5b), not overwriting it. Don't duplicate an entry that's already there in a different phrasing.

**When uncertain about an external fact** — a tool's current behavior, an upstream version, an API's syntax, a service's auth modes — don't speculate. Use whatever web/library-doc tooling your harness ships for upstream docs and release notes. Stale model knowledge on fast-moving tools is a real risk and the graph's value is accuracy — a wrong "gotcha" written into a page is harder to spot later than no gotcha at all.

### Step 2 — Distill what happened

Look back at the current conversation (or what the user describes if this is a fresh session) and pull out:

- **The headline action** — one line, past tense for completed work, in the bullet format above. Was a PR opened? A service deployed? A bug rooted-caused? A doc written? Each is one bullet.
- **Sub-bullet content — what to capture under the headline.** Use the roles from the bullet-anatomy section: `symptom:` / `fix —` / `why:` / `design rationale:` / `difficulty:` / `validated by:` / `lesson:`. Aim for enough of *what changed*, *why*, *how*, *what was hard*, *how you know it works* that a future-you can reconstruct the work without re-reading the diff. The concrete worklog content (`fix —`, `why:`, `difficulty:`) does most of the journal's work; abstract lessons are a small surcharge on top.

- **Lessons earn a higher bar.** A `lesson:` sub-bullet — or any bullet that reads as a free-standing abstract rule — must clear the Surprise / Generalize / Recognize tests before you promote it. Those tests, plus name-the-abstraction and split-two-rule-lessons guidance, are in `references/voice.md` ("The lesson bar"). Apply them before any standalone `lesson:` bullet; the bar is high because the worklog already does most of the journal's work.
- **Follow-ups** — TODOs the user will want to pick up. Don't invent these; only include ones that were actually surfaced. Apply the same three tests — a TODO that's *"audit other X for the same one-off bug"* usually belongs in the issue tracker, not the journal.

If nothing in the session is journal-worthy, say so and stop. Better to log nothing than to clutter the graph.

### Step 3 — Wiki-link decisions

For every `[[Page Name]]` you're about to write:

1. Check the pages list. Exact match? Use it.
2. No match but a near-miss (different casing, plural, abbreviation)? Use the existing one — don't fork the graph.
3. No match at all? You have two options:
   - **Link without creating** — fine for casual mentions; weft surfaces it as an unlinked reference via its backlink index.
   - **Create the page** — do this when the thing is substantive enough to deserve its own node: a project, a tool deployed, a how-to worth remembering, a service or concept that will be linked to again. See "Page archetypes" below.

When in doubt, ask the user before creating a new page. Pages are cheap to create but expensive to merge later, so a one-line check saves grief.

**Casing for new pages:** default to *Title Case* (`Server Stack`, `Logseq Sync Using Git`, `Update Git Submodule`). Use lowercase / kebab / PascalCase only when the thing has its own canonical name — `fiatcode` is a personal alias, `OpenClaw` is the upstream brand, `py-faceblur` is the project's own name. When unsure, check existing pages for precedent; the graph leans Title Case by a wide margin.

### Step 4 — Page archetypes

When you do create or extend a page, match one of these patterns. Read `references/page-archetypes.md` for fuller examples and the file naming rule.

- **Project/Service** — lead line with `[[Parent]]` context + upstream link; then `Overview`, `Architecture` or `Configuration`, `Features` or `Gotchas`, optional `See also`. Examples in the graph: `OpenClaw.md`, `Server Stack.md`, `Fruit Tracker.md`.
- **How-to** — first line is `[[How-to]] <verb> <topic>`; then numbered or grouped steps with fenced code blocks. Examples: `Logseq Sync Using Git.md`, `Tailscale Exit Node Setup.md`, `Dotfiles Management with Bare Git Repo.md`.
- **Evaluation/comparison** — short context line; `Why declined` / `What X does better` sub-trees. Example: `Hermes Agent.md`.
- **Glossary/stub** — one or two lines pointing at the canonical page. Example: `Fedora Kinoite.md` → `Fedora Kinoite Installation.md`.
- **Pattern** — `[[Pattern]] — *when it bites:*` opener; then `Why it sneaks in` / `Why it's easy to miss`, `Sightings` (with date pages and PR links), `Heuristics`, `See also`. Examples: `Controller-Widget Wiring Split.md`, `Bounded Fan-out.md`, `Lifecycle-Aware State Versioning.md`. **Substance bar** for promoting a sighting to a `[[Pattern]]` page: see `references/conventions.md`.

**Distill before authoring.** Before drafting a new page from scratch, grep existing pages and journals for ambient mentions of the topic. If multiple mentions exist, distill them into the new page — the voice is already calibrated and the facts are pre-validated. Author fresh only when no ambient material exists; in that case, lean on your harness's web/library-doc tooling for accuracy. The lowest-risk pages today were the `[[Service]]` pages distilled from `Server Stack.md` and `OpenClaw.md`; the highest-risk were `[[Tool]]` pages that needed fresh "how I use it" content.

**Tag prefix for new pages.** Every new page (except top-level projects) opens with a tag wiki-link that categorizes it for the graph's index pages. The graph currently has five tags:

| Tag | When to use | Examples |
|---|---|---|
| `[[Tool]]` | Programs, languages, frameworks, CLIs you use | Flutter, Spring, weft, Fish |
| `[[Service]]` | Self-hosted services running in `[[Server Stack]]` | Authelia, Traefik, ntfy, Vaultwarden |
| `[[Concept]]` | Domain ideas, architectural patterns worth remembering | (empty index — populate as you go) |
| `[[Pattern]]` | Recurring gotchas, debugging heuristics, architectural shapes | Controller-Widget Wiring Split, Bounded Fan-out, Lifecycle-Aware State Versioning |
| `[[How-to]]` | Procedural notes worth replaying | Logseq Sync Using Git, Tailscale Exit Node Setup |

Top-level projects like `[[Fruit Tracker]]`, `[[OpenClaw]]`, `[[Server Stack]]` don't take a tag prefix — they're their own roots. Sub-modules of a project open with `Module of [[Parent]]` instead. See `references/page-archetypes.md` for the full shape guide.

### Step 5 — Write and show

The write has three sub-steps in order. **Don't skip the insertion-point decision** — that's the bug this skill exists to prevent (see the rationale at the end of this section).

**5a. Re-pin today's date and filename.** Run the `TZ='Asia/Jakarta' date` commands again. A long session can roll across midnight, in which case the filename from Step 1 is stale and a write would land in yesterday's file silently. Show the resolved filename in your proposal — *which file you're about to write* is part of the diff, not an implementation detail.

**5b. Decide the insertion point.** The day's journal groups by project under `## [[Project]]` headings (the house style — see "Headings" in `references/conventions.md`), not streamed. Read the existing file before writing (you already did in Step 1; re-read if it has grown since). One question decides placement: **does the entry have an owning project?**

**Yes — it owns a project.** It goes under that project's `## [[Project]]` heading, *always*, from the day's first bullet. There is no flat-then-promote path — that path is exactly what used to leave the day's first entries dirty (written flat with the project link inline, then wrapped in a heading that made the link redundant but never stripped it). In order:

1. **A `## [[Project]]` heading already matches the entry's primary wiki-link** → insert the bullet at the end of that section, before the next `## ` heading.
2. **No matching heading yet** → create the `## [[Project]]` heading with the bullet under it, even if it's the only project so far. A lone heading over one project's cluster is fine — it's navigation, the primary link gets dropped cleanly (below), and the day usually grows past one project anyway.

*Primary wiki-link* = the first root-level project page (`[[Eventur]]`, `[[Neovim]]`, `[[AI Stack]]`, etc.) in the DONE headline. Under its own heading, **drop the now-redundant primary link from the bullet** — the heading carries it; secondary / cross-project links stay inline. A follow-up *about* a project still owns it — a `- TODO …` on `[[Server Stack]]` goes under `## [[Server Stack]]`, not the flat region.

**No — it owns no project.** A standalone TODO, a one-shot note, a cross-cutting reminder with no home page → stay flat, no heading, at the **top** of the page, above the first `## ` heading. This is the day's inbox. It sits at the top because sectioning is positional — a bullet after a heading reads as belonging to it (see `references/conventions.md`). Don't mint a project heading just to house a genuine one-off. When a project-less topic recurs across days enough to earn its own page, flag it as a promotion candidate for `retrofit`, which regroups it under a real `## [[Page]]` heading.

Meta entries — skill iterations, graph housekeeping, retrospectives — that belong to a page (`[[weft]]`, `[[AI Stack]]`) *are* project entries: give them that page's `## [[…]]` section, conventionally trailing the other project sections. Only genuinely page-less meta goes in the flat top region. The old trailing `## Misc` bucket is retired — uncategorized entries get one home, the flat top, not two.

**5c. Apply and show.** Make the edit. Then show the user a focused diff:

- The journal entries you added (full text of new bullets), with the line range they now occupy and the project group they're slotted into.
- Each page touched, with a one-line summary of what changed.

Ask: "Anything to tweak?" Wait for the green light before treating the entry as final. If they push back on phrasing or wiki-link choice, fix it — the goal is voice match, not your draft surviving.

**Promotion candidates.** If your new entry mentions a noun more than once in passing (a tool, a service, a concept) and that noun isn't yet a wiki-linked page, flag it to the user as a candidate for promotion to its own page. The graph rewards density, but pages should be earned by recurrence — substance bar, not first-mention. weft's backlink index surfaces these as unlinked references too, but a heads-up at write-time makes the decision intentional rather than archaeological.

**Retrofit follow-up after page creation.** If you created a new page in Step 4, also scan existing pages and journals for plain-text mentions of its title (`grep -l "<title>" pages/ journals/` is the cheap check). Flag matches as retrofit candidates in the same diff — the user can accept all, accept some, or defer to organic accrual via weft's backlink index. Prevents the *"I just created `[[X]]` but it's still plain text in 14 other places"* archaeology session later.

Never commit or sync — see `references/conventions.md`.

**Why the insertion-point decision is binding, not stylistic.** When each invocation appends to the literal end of the file, the day's journal becomes a stream with no project signal — a `[[Neovim]]` fix lands next to an `[[Eventur]]` follow-up which lands next to a `[[Fruit Tracker]]` PR review. Reading top-to-bottom bounces between contexts and the cross-reference patterns in `references/voice.md` ("same wiring-split footgun as the polygon fix earlier today") stop working, because *earlier* and *later* are no longer meaningful positions in the file. The `## [[Project]]` headings are the journal's primary navigation aid; the append-at-end habit erodes them on every re-invocation. Step 5b is the explicit fix.

## What to never do

- Don't write multi-sentence prose bullets. If a bullet has three commas and a "moreover," rewrite it.
- Don't fabricate ClickUp/GitHub/PR links. If you don't have the URL, omit the link or leave a `TODO link` placeholder for the user.
- Don't use AI-stock phrases. The user's prose is plain; yours should be too — the blocklist is in `references/conventions.md`.
- **Don't append to the literal end of the file when today's journal already has a `## [[Project]]` heading for the bullet's project** — slot into that section per Step 5b rule 1. The append-at-end pattern is the exact bug this skill exists to prevent; "Append only" was the wrong binding directive because it encouraged it.
- **Don't write a project-owning entry flat, and don't leave its primary link inline under its own heading.** A project entry gets its `## [[Project]]` heading from the first bullet, with the primary link dropped — never flat-first-then-promote (the artifact that left old first entries dirty). The flat top region is *only* for genuinely project-less one-offs; a follow-up about a project owns that project. And don't recreate a trailing `## Misc` — it's retired.
- **Don't trust a cached date from a prior turn.** Re-run `TZ='Asia/Jakarta' date` in Step 5a before opening the file; a long session can roll across midnight and target yesterday's file silently. The user's journal entry logged under the wrong date is one of the harder bugs to spot later.
- Don't reformat or delete existing *substantive* bullets in today's journal, unless the user asks for cleanup. Inserting into a project group is not reformatting; rewriting existing prose is.
- The one exception: `- nothing notable` is a placeholder for an empty day, not real content. If the day has actual work to log now, replace the stub with the new bullet. Don't keep `- nothing notable` sitting above real entries — it reads as a contradiction. Same for `- nothing happened` or other obvious empty-day stubs the user has used.

## When in doubt

Read more of the graph. The style isn't a list of rules — it's a register, and the only way to stay in it is to keep recalibrating against recent entries.
