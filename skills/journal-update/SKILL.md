---
name: journal-update
description: Log just-finished Claude Code work into the user's Logseq graph at ~/Documents/fiat-codex — appends a journal bullet for today, creates or extends any wiki-linked pages it touches, and matches the user's terse engineer-direct style. Trigger this whenever the user signals a task is wrapping up ("log this", "update logseq", "write it up", "add to journal", "fiat-codex this", "I'm done"), and also proactively at the end of substantive coding work (a feature shipped, a bug rooted-caused, a service deployed, a learning worth remembering) — even if the user doesn't explicitly ask. Do not trigger for trivial one-line fixes, exploratory chatter, or work the user has not approved as finished.
---

# Logseq — Journal Update

> **If you're reading this file because you Read it directly, stop.** This skill is meant to be invoked through your agent harness's skill mechanism (e.g. Claude Code's `Skill` tool, OpenCode's `skill` tool) so the harness knows it's active and the references load on demand. Invoke the `journal-update` skill via your harness, then continue from the loaded content. Reading SKILL.md inline routes around the skill machinery and tends to silently drop guardrails.

> **Sibling skills** in the same Logseq skill set: `find-todo` surfaces outstanding TODOs from the graph by topic or session context. `retrofit` cleans up old entries, promotes recurring nouns to pages, and links unlinked references. If the user is asking *"what's left to do about X?"* or *"clean up / promote `[[X]]`"*, hand off rather than logging here.

The user keeps a personal Logseq graph at `~/Documents/fiat-codex`. The daily journal is the entry point — every notable thing they did flows through there as a single bullet, and anything worth remembering past today gets distilled into a wiki-linked page.

Your job, when this skill triggers, is to:

1. Figure out what was actually accomplished in this session.
2. Append the right bullets to today's journal in the user's voice.
3. Decide which wiki-linked pages to add or extend, and do so.
4. Show the user a diff and confirm before any second pass.

The graph is in git. Don't commit — the user has `logseq-sync` for that.

## Graph layout

```
~/Documents/fiat-codex/
├── journals/yyyy_MM_dd.md   ← daily entry, your main target
├── pages/Page Name.md        ← wiki-link targets; filenames keep spaces
└── logseq/config.edn
```

Journal page title (what Logseq displays, not the filename): `EEE, dd.MM.yyyy` — e.g. `Sun, 17.05.2026`. You only ever touch the filename form (`yyyy_MM_dd.md`); Logseq derives the title.

Date conversion: ask the system for today's date. The user is in WIB / UTC+7. If today's journal doesn't exist yet, create it.

## The user's writing voice

Read at least 3 recent journal entries and 2 pages before you write anything, so you're calibrated to the current voice. The bullets below are the steady-state pattern, not a substitute for re-reading.

**Tone:** engineer-direct, lowercase casual, opinionated. Short. Em-dashes for parenthetical context — like this — and trailing reasons. First person implied. No corporate hedging, no "I successfully implemented" — just say what happened.

**Bullet anatomy — the journal line:**

```
- DONE <what was done> in [[Project]] <optional link to PR/issue/spec>
```

Examples (verbatim from the graph):

```
- DONE deploy [[OpenClaw]] in [[Server Stack]] at `ai.fiatcode.dev` — personal AI assistant with persistent memory + skills, [MiniMax Coding Plan](https://platform.minimax.io/subscribe/coding-plan) via OAuth, browser auth delegated to Authelia
- DONE [show status + leadership role symbols](https://app.clickup.com/t/868jdf270) in [[Fruit Tracker]] tree view
- DONE address [[Fruit Tracker]] [PR 475](https://github.com/FruitTracker/fruit-tracker-flutter/pull/475) review
- DONE noticed a work project's `AGENTS.md` is no longer valid. Now it's updated and clean up other related files in a work pull request
```

Notice: the link text goes around the verb-phrase, not as a trailing "(see here)". Backticks around paths. Wiki-links carry the most weight — they're the connective tissue of the graph.

**Verb policy — link-text shape drives it:**

- Link text is *itself a verb-phrase* (an action) → no extra verb. `DONE [show status + leadership role symbols](url) in [[Fruit Tracker]] tree view` — the link is the action, prepending a verb would double it up.
- Link text is *a noun* (the thing affected/created/touched) → include a verb. `DONE shipped [calon/non-calon split](url) in [[Fruit Tracker]] linker app`, `DONE fix [[Fruit Tracker]] dashboard bugs`, `DONE deploy [[OpenClaw]] in [[Server Stack]]`, `DONE address [[Fruit Tracker]] [PR 475](url) review`.
- Test: read the bullet without `DONE`. Does it scan as a sentence describing something happening? If it reads as a bare noun phrase (`[calon/non-calon split] in [[Fruit Tracker]] linker app`), it needs a verb. If it reads as an action (`[show status + leadership role symbols] in [[Fruit Tracker]] tree view`), don't add one.

Default to keeping the verb when uncertain — the graph tolerates a `shipped`/`fix`/`deploy`/`add` more readily than it tolerates a noun-phrase bullet that reads like a fragment.

**Verbs for work that didn't fully win.** Not every DONE entry is a success. Some sessions are lever-pulling — you tried things, learned why they don't help, shipped commits as artifacts of the attempt. Lead with `attempt`, `investigate`, `try`, or `explore` and let the verb carry the truth. The lessons are the real output; the failed levers are the evidence. Don't dress an attempt up as a win, and don't demote it to a TODO either — commits exist, learning is real, the journal should match. A trailing TODO captures the follow-up (*"revisit X tomorrow"*) without forcing the work itself into a non-finished state.

**Top-bullet length — one breath.** The DONE headline carries *what shipped*, *where*, and a commit/PR link. Deeper causal story — the specific bug, the cascade, the file paths, the identifiers changed — belongs in nested bullets, not stuffed into the headline. If the top line runs past ~30 words or wraps to three rendered lines, it's overloaded; promote everything past the link into sub-bullets. The journal is the entry point; if the top line takes 20 seconds to parse, the lessons below get skipped.

The compression trap to watch for is *the multi-part intro*: shipping a new thing whose value is *"it has N pieces"* — a plugin with three skills, a service with four endpoints, a refactor that touched five subsystems. The temptation is to name all the pieces in the headline because *"the count is the point"*. It isn't. The headline names *the thing that shipped* and *where*; the pieces go in a roster sub-bullet. Concretely:

```
- DONE port [[Update Logseq Journal]] into [[Logseq Plugin]] under [[Claude]]'s `fiatcode` marketplace
	- roster — three skills under one plugin: `journal-update` (the port), `find-todo` (surfaces open TODOs by topic or session), `retrofit` (promotes nouns to pages, cleans voice drift, distills patterns)
	- why: ...
```

Not:

```
- DONE port [[Update Logseq Journal]] into the new [[Logseq Plugin]] under [[Claude]]'s local marketplace — `~/Development/Projects/fiatcode/ai-stack/claude/marketplace/` registered as `fiatcode`, plugin id `logseq`, three skills: `journal-update` (the port), `find-todo` (new — surfaces open TODOs from the graph by topic or session context), `retrofit` (new — ...)
```

That second form is the trap. The headline becomes a paragraph because every piece *feels essential*; in fact only *"ported into [[Logseq Plugin]]"* is the headline, and the rest is roster + path detail that any reader can pick up by tabbing into the sub-bullets.

**Em-dash discipline — one parenthetical, then split.** A bullet earns one em-dash for trailing context. Reaching for a second em-dash mid-clause, or chaining `— X — Y → Z`, is the signal to break into a nested bullet. The narrow exception is inline citation: paired dashes around an apposite example (*"specific bugs — *padding defaults*, *missing await* — get dressed up as lessons"*) reads as a single parenthetical even with two dashes. What's banned is *narrative* chains where each dash starts a new clause.

**Bundling related fixes into one DONE.** When two or three commits share a real theme — same subsystem, same incident, same shipped feature, same review pass — bundle them under one DONE: name the fixes in the headline, give each its own lesson sub-bullet, and keep sub-bullet order matching headline order so a reader can map lesson back to fix. Coherence test: can a reader name the bundle in one phrase (*"capture pipeline performance"*, *"PR 488 review feedback"*, *"replay-time drift hardening"*)? If yes, bundle. If the only shared thing is *"same project, same day"*, give each fix its own DONE — the headline carries the work's *shape*, and *"three unrelated things in [[X]]"* isn't a shape. Past three fixes the mapping starts to blur even with matching order; split.

**Sub-bullets** carry the worklog under the headline — what changed, why, how, what was hard, and how you know it works. Indent with a tab. Use the same terse style.

**Lead each sub-bullet with its role.** Common roles, in rough order of appearance:

- `symptom:` — for bug fixes, what the user saw before the fix
- `fix —` / `change —` / `cleanup —` — concrete what-changed, naming code shapes and identifiers
- `why:` — what problem this solves, what was wrong about the prior state
- `design rationale:` / `why two layers:` — when the approach has alternatives worth explaining
- `difficulty:` / `the hard part was:` — dead-ends, regressions chased, instincts corrected
- `validated by:` / `verified by:` — how you know it works (device build, manual check, replay of the failing case)
- `lesson:` — abstract takeaway, only when it clears the bar in Step 2

Role-prefix style is loose — colon, em-dash, or natural opening all work. What matters is that the role registers in the first three words so a scanning reader can decide whether to read on. Bullets without a clear role can stand unlabeled; don't force a tag.

Default ordering when the shape isn't obvious: `symptom → fix → why → difficulty → validated by → lesson` for bug fixes; `why → what changed → how → validated by → difficulty → lesson` for feature ships. Treat as a sketch, not a checklist — skip any role that's not real for this entry. A simple change might have just `fix —` plus `validated by:`. An attempt-entry leans on `difficulty:` and `what didn't work` rather than `fix —`.

Capture only what's real. Don't invent a `difficulty:` to fill a slot if nothing was hard; don't add `validated by:` if you didn't actually verify. The roles are scaffolding, not a form to fill in.

**Always nest sub-bullets directly under the DONE bullet.** Task-scoped notes stay attached to the task they're about — there is no separate `Lessons from [[X]]` anchor pattern; just nest. Example:

```
- DONE [paint leader-group polygons](url) in [[Fruit Tracker]] graph — ...
	- fix — passing `groups` to `loadTree(...)` only computes hulls; `TreeViewer` also needs `viewMode: ViewMode.groupings` to mount the hull layer
	- difficulty: jumped to a one-line fix before writing a failing test. TDD discipline isn't optional for "obviously correct" one-liners — the red→green proof is what makes the test worth keeping
	- lesson: easy regression vector when wiring is split between controller and widget — any pattern where data is computed in the controller but rendered only if the widget mounts the matching layer
```

**Cross-references — link patterns that recur.** When a lesson echoes a prior entry from the same day or the recent graph, name the connection explicitly. The polygon-fix and generation-ruler entries on `2026_05_18` both reference the *same wiring-split footgun* — that cross-link is exactly what makes the graph's pattern-spotting work. Useful phrasings: *"same X as the Y fix"*, *"same fan-out trap as the filter loop"*, or a bare `[[Page]]` / `[[journal-date]]` wiki-link to the related entry.

**Voice in sub-bullets — implicit first person.** Sub-bullets are yours-looking-back at the work, not a transcript of the session. Write *"caught myself jumping to a one-line fix"*, not *"the user redirected me"*; *"started fresh with a known-RAW blob"*, not *"the user reported…"*. The rule applies whether the bullet is a technical `fix —` (*"`_filterComputationVersion` only got bumped on the active path"*), a `difficulty:` (*"instinct was to forward-fix the JSON parser"*), a `validated by:`, or a standalone `lesson:`. *The user* is the specific trap: end-user-of-an-app context is fine product-talk (*"the user clears the filter in [[Fruit Tracker]]"*); but if *the user* in your draft could plausibly mean *you, the developer*, reword to drop the actor — *"after the filter was cleared"* beats *"after the user cleared the filter"*.

**Follow-ups** stay in the journal as separate TODOs:

```
- TODO add `ai.fiatcode.dev` endpoint to Gatus
- TODO back up `openclaw/data` + `openclaw/auth-secrets` in the existing flow
```

`TODO` for new work, `DONE` for completed, `LATER` only when the user has flagged it as such. `:preferred-workflow :todo` in the config — do not introduce DOING unless the user is already mid-task in the existing entry.

**Group by project, not strict chronology.** When the day spans multiple projects, group bullets for the same `[[Project]]` together so reading top-to-bottom doesn't bounce between contexts. Within a project, preserve chronological order — cross-references like *"same pattern as the earlier fix"* and *"caught it on the follow-up PR"* rely on it. Cross-project entries (a single fix that genuinely touches two projects) go under the primary one. Meta entries — skill iterations, graph housekeeping, retrospectives — sort to the bottom; they're separable from the day's real work and trailing them keeps the project signal cleaner. When appending to a journal that already has entries, slot the new bullet into its project's group, not the end of the file.

**Formatting cheatsheet:**

- `[[Page Name]]` — wiki-link. Case- and space-sensitive; match the existing page exactly.
- `[text](url)` — external link. Use bare URLs only when there's no good link text.
- `` `path/or/command` `` — code, paths, identifiers, env vars, image names.
- `*term*` — italics for category labels and emphasized terms (*Domain*, *Why declined*, *Infrastructure*).
- `**Section**` — bold for in-bullet section headers on pages (less common in journals).
- `→` — section/sub-item separator on pages. Sometimes `->` in older entries; prefer `→` for new content.
- Em-dash `—` (not `--`) for parenthetical context.

## Process

### Step 1 — Reconnaissance

Run these in parallel before writing anything:

- `ls ~/Documents/fiat-codex/pages/` — full list of existing page names. You'll need this to decide what's a real wiki-link vs what needs creating.
- `date '+%Y_%m_%d'` — today's journal filename. Also `date '+%a, %d.%m.%Y'` for the display form (only needed if you're explaining the entry to the user).
- Read 3 recent journal entries (today and 2 prior non-empty days) to calibrate voice and see what's already logged.
- Read 2 pages relevant to what was done in this session — to learn their structure before you extend them.

If today's journal already has content, read it carefully. You're appending, not overwriting. Don't duplicate an entry that's already there in a different phrasing.

**When uncertain about an external fact** — a tool's current behavior, an upstream version, an API's syntax, a service's auth modes — don't speculate. Query Context7 (`mcp__plugin_context7_context7__query-docs`) for library/SDK docs, or use WebFetch for upstream README/release notes. Stale model knowledge on fast-moving tools is a real risk and the graph's value is accuracy — a wrong "gotcha" written into a page is harder to spot later than no gotcha at all.

### Step 2 — Distill what happened

Look back at the current conversation (or what the user describes if this is a fresh session) and pull out:

- **The headline action** — one line, past tense for completed work, in the bullet format above. Was a PR opened? A service deployed? A bug rooted-caused? A doc written? Each is one bullet.
- **Sub-bullet content — what to capture under the headline.** Use the roles from the bullet-anatomy section: `symptom:` / `fix —` / `why:` / `design rationale:` / `difficulty:` / `validated by:` / `lesson:`. Aim for enough of *what changed*, *why*, *how*, *what was hard*, *how you know it works* that a future-you can reconstruct the work without re-reading the diff. The concrete worklog content (`fix —`, `why:`, `difficulty:`) does most of the journal's work; abstract lessons are a small surcharge on top.

- **Lessons earn a higher bar.** A `lesson:` sub-bullet — or any bullet that reads as a free-standing abstract rule rather than concrete worklog content — must pass three tests:
	1. **Surprise.** Would a competent engineer reading this say *"yeah, obviously"*? If yes, it's general engineering wisdom dressed up as a lesson — drop it. *"Per-task reviews enforce local correctness; the final review catches emergent properties of multi-sheet flows"* fails.
	2. **Generalize.** Does the lesson survive beyond the one class, default value, or single configuration? If fixing the root cause makes the lesson evaporate, it was a bug report. *"`AutomaticFormBottomSheet` defaults `padding: EdgeInsets.all(...)` AND most callers wrap it in another `Padding`"* fails — once the default is flipped, the lesson is gone.
	3. **Recognize.** Does it have a phrased shape that'll trigger when an analogous bug shows up months later? *"Any terminal state whose listener pops the route needs a matching builder short-circuit"* passes — both the trigger ("listener pops route") and the rule ("builder needs short-circuit") are memorable.

	If a candidate fails any test, don't promote it to a standalone `lesson:` bullet. Either fold the reasoning into the relevant `why:` or `design rationale:` bullet as embedded justification, or leave it in the commit message. The bar is high because the worklog already does most of the journal's work — standalone lessons are reserved for abstractions truly worth recalling on their own.

	**Name the abstraction when a lesson generalizes.** A lesson that passes the Generalize test usually points at something larger than the immediate bug — name it in the bullet so future-you has a recognition trigger. *"generalizes to any 3D table flattened into a 2D atlas (color cubes, LUTs, model-weight tilings)"*, *"any terminal state whose listener pops the route needs a matching builder short-circuit"*, *"any state-clearing path that races with an in-flight async has to advance the version too"* — the explicit generalization, right next to the rule, is what makes the bullet trigger when an analogous bug surfaces months later.

	**Split lessons that carry two rules.** A `lesson:` bullet with a "first X, second Y" shape, an explicit "and also" clause, or two independent rules joined by an em-dash is two lessons sharing one bullet. Break them apart so the bar applies per-rule. The same applies to other roles when natural — `fix layer 1 —` / `fix layer 2 —` instead of one fix-bullet carrying both layers.
- **Follow-ups** — TODOs the user will want to pick up. Don't invent these; only include ones that were actually surfaced. Apply the same three tests — a TODO that's *"audit other X for the same one-off bug"* usually belongs in the issue tracker, not the journal.

If nothing in the session is journal-worthy, say so and stop. Better to log nothing than to clutter the graph.

### Step 3 — Wiki-link decisions

For every `[[Page Name]]` you're about to write:

1. Check the pages list. Exact match? Use it.
2. No match but a near-miss (different casing, plural, abbreviation)? Use the existing one — don't fork the graph.
3. No match at all? You have two options:
   - **Link without creating** — fine for casual mentions; Logseq will show it as an "unlinked" reference.
   - **Create the page** — do this when the thing is substantive enough to deserve its own node: a project, a tool deployed, a how-to worth remembering, a service or concept that will be linked to again. See "Page archetypes" below.

When in doubt, ask the user before creating a new page. Pages are cheap to create but expensive to merge later, so a one-line check saves grief.

**Casing for new pages:** default to *Title Case* (`Server Stack`, `Logseq Sync Using Git`, `Update Git Submodule`). Use lowercase / kebab / PascalCase only when the thing has its own canonical name — `fiatcode` is a personal alias, `OpenClaw` is the upstream brand, `py-faceblur` is the project's own name. When unsure, check existing pages for precedent; the graph leans Title Case by a wide margin.

### Step 4 — Page archetypes

When you do create or extend a page, match one of these patterns. Read `references/page-archetypes.md` for fuller examples and the file naming rule.

- **Project/Service** — lead line with `[[Parent]]` context + upstream link; then `Overview`, `Architecture` or `Configuration`, `Features` or `Gotchas`, optional `See also`. Examples in the graph: `OpenClaw.md`, `Server Stack.md`, `Fruit Tracker.md`.
- **How-to** — first line is `[[How-to]] <verb> <topic>`; then numbered or grouped steps with fenced code blocks. Examples: `Logseq Sync Using Git.md`, `Tailscale Exit Node Setup.md`, `Dotfiles Management with Bare Git Repo.md`.
- **Evaluation/comparison** — short context line; `Why declined` / `What X does better` sub-trees. Example: `Hermes Agent.md`.
- **Glossary/stub** — one or two lines pointing at the canonical page. Example: `Fedora Kinoite.md` → `Fedora Kinoite Installation.md`.
- **Pattern** — `[[Pattern]] — *when it bites:*` opener; then `Why it sneaks in` / `Why it's easy to miss`, `Sightings` (with date pages and PR links), `Heuristics`, `See also`. Examples: `Controller-Widget Wiring Split.md`, `Bounded Fan-out.md`, `Lifecycle-Aware State Versioning.md`. **Substance bar:** 2+ sightings, *or* 1 sighting + an obviously generalizable shape that will recur. A single sighting in a single context is a lesson, not a pattern — leave it nested under the DONE bullet.

**Distill before authoring.** Before drafting a new page from scratch, grep existing pages and journals for ambient mentions of the topic. If multiple mentions exist, distill them into the new page — the voice is already calibrated and the facts are pre-validated. Author fresh only when no ambient material exists; in that case, lean on Context7 / WebFetch for accuracy. The lowest-risk pages today were the [[Service]] pages distilled from `Server Stack.md` and `OpenClaw.md`; the highest-risk were [[Tool]] pages that needed fresh "how I use it" content.

**Tag prefix for new pages.** Every new page (except top-level projects) opens with a tag wiki-link that categorizes it for the graph's index pages. The graph currently has five tags:

| Tag | When to use | Examples |
|---|---|---|
| `[[Tool]]` | Programs, languages, frameworks, CLIs you use | Flutter, Spring, Logseq, Fish |
| `[[Service]]` | Self-hosted services running in [[Server Stack]] | Authelia, Traefik, ntfy, Vaultwarden |
| `[[Concept]]` | Domain ideas, architectural patterns worth remembering | (empty index — populate as you go) |
| `[[Pattern]]` | Recurring gotchas, debugging heuristics, architectural shapes | Controller-Widget Wiring Split, Bounded Fan-out, Lifecycle-Aware State Versioning |
| `[[How-to]]` | Procedural notes worth replaying | Logseq Sync Using Git, Tailscale Exit Node Setup |

Top-level projects like `[[Fruit Tracker]]`, `[[OpenClaw]]`, `[[Server Stack]]` don't take a tag prefix — they're their own roots. Sub-modules of a project open with `Module of [[Parent]]` instead. See `references/page-archetypes.md` for the full shape guide.

### Step 5 — Write and show

Make the edits. Then show the user a focused diff:

- The journal entries you added (full text of new bullets).
- Each page touched, with a one-line summary of what changed.

Ask: "Anything to tweak?" Wait for the green light before treating the entry as final. If they push back on phrasing or wiki-link choice, fix it — the goal is voice match, not your draft surviving.

**Promotion candidates.** If your new entry mentions a noun more than once in passing (a tool, a service, a concept) and that noun isn't yet a wiki-linked page, flag it to the user as a candidate for promotion to its own page. The graph rewards density, but pages should be earned by recurrence — substance bar, not first-mention. Logseq's *Unlinked References* panel surfaces these too, but a heads-up at write-time makes the decision intentional rather than archaeological.

**Retrofit follow-up after page creation.** If you created a new page in Step 4, also scan existing pages and journals for plain-text mentions of its title (`grep -l "<title>" pages/ journals/` is the cheap check). Flag matches as retrofit candidates in the same diff — the user can accept all, accept some, or defer to organic accrual via Logseq's *Unlinked References*. Prevents the *"I just created `[[X]]` but it's still plain text in 14 other places"* archaeology session later.

Do not run `git commit`. Do not run `logseq-sync`. Sync is a manual step.

## What to never do

- Don't write multi-sentence prose bullets. If a bullet has three commas and a "moreover," rewrite it.
- Don't fabricate ClickUp/GitHub/PR links. If you don't have the URL, omit the link or leave a `TODO link` placeholder for the user.
- Don't use AI-stock phrases ("comprehensive", "robust", "seamlessly", "leveraged"). The user's prose is plain; yours should be too.
- Don't reformat or delete existing *substantive* bullets in today's journal. Append only, unless the user asks for cleanup.
- The one exception: `- nothing notable` is a placeholder for an empty day, not real content. If the day has actual work to log now, replace the stub with the new bullet. Don't keep `- nothing notable` sitting above real entries — it reads as a contradiction. Same for `- nothing happened` or other obvious empty-day stubs the user has used.

## When in doubt

Read more of the graph. The style isn't a list of rules — it's a register, and the only way to stay in it is to keep recalibrating against recent entries.
