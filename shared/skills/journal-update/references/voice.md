# The user's writing voice — weft journal register

Shared across the weft skill set — the real file lives under journal-update's `references/` and is symlinked into each sibling skill's `references/`. The steady-state pattern below is scaffolding; the live graph is ground truth — recalibrate against recent entries every time.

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
- DONE port [[journal-update]] into the [[weft]] plugin under [[Claude]]'s `fiatcode` marketplace
  - roster — three skills under one plugin: `journal-update` (the port), `find-todo` (surfaces open TODOs by topic or session), `retrofit` (promotes nouns to pages, cleans voice drift, distills patterns)
  - why: ...
```

Not:

```
- DONE port [[journal-update]] into the new [[weft]] plugin under [[Claude]]'s local marketplace — `~/Development/Projects/fiatcode/ai-stack/claude/marketplace/` registered as `fiatcode`, plugin id `weft`, three skills: `journal-update` (the port), `find-todo` (new — surfaces open TODOs from the graph by topic or session context), `retrofit` (new — ...)
```

That second form is the trap. The headline becomes a paragraph because every piece *feels essential*; in fact only *"ported into [[weft]] plugin"* is the headline, and the rest is roster + path detail that any reader can pick up by tabbing into the sub-bullets.

**Em-dash discipline — one parenthetical, then split.** A bullet earns one em-dash for trailing context. Reaching for a second em-dash mid-clause, or chaining `— X — Y → Z`, is the signal to break into a nested bullet. The narrow exception is inline citation: paired dashes around an apposite example (*"specific bugs — *padding defaults*, *missing await* — get dressed up as lessons"*) reads as a single parenthetical even with two dashes. What's banned is *narrative* chains where each dash starts a new clause.

**Bundling related fixes into one DONE.** When two or three commits share a real theme — same subsystem, same incident, same shipped feature, same review pass — bundle them under one DONE: name the fixes in the headline, give each its own lesson sub-bullet, and keep sub-bullet order matching headline order so a reader can map lesson back to fix. Coherence test: can a reader name the bundle in one phrase (*"capture pipeline performance"*, *"PR 488 review feedback"*, *"replay-time drift hardening"*)? If yes, bundle. If the only shared thing is *"same project, same day"*, give each fix its own DONE — the headline carries the work's *shape*, and *"three unrelated things in [[X]]"* isn't a shape. Past three fixes the mapping starts to blur even with matching order; split.

**Sub-bullets** carry the worklog under the headline — what changed, why, how, what was hard, and how you know it works. Indent with 2 spaces per nesting level — never a tab (full rule in `conventions.md`, "Block indentation"). Use the same terse style.

**Lead each sub-bullet with its role.** Common roles, in rough order of appearance:

- `symptom:` — for bug fixes, what the user saw before the fix
- `fix —` / `change —` / `cleanup —` — concrete what-changed, naming code shapes and identifiers
- `why:` — what problem this solves, what was wrong about the prior state
- `design rationale:` / `why two layers:` — when the approach has alternatives worth explaining
- `difficulty:` / `the hard part was:` — dead-ends, regressions chased, instincts corrected
- `validated by:` / `verified by:` — how you know it works (device build, manual check, replay of the failing case)
- `lesson:` — abstract takeaway, only when it clears the bar below

Role-prefix style is loose — colon, em-dash, or natural opening all work. What matters is that the role registers in the first three words so a scanning reader can decide whether to read on. Bullets without a clear role can stand unlabeled; don't force a tag.

Default ordering when the shape isn't obvious: `symptom → fix → why → difficulty → validated by → lesson` for bug fixes; `why → what changed → how → validated by → difficulty → lesson` for feature ships. Treat as a sketch, not a checklist — skip any role that's not real for this entry. A simple change might have just `fix —` plus `validated by:`. An attempt-entry leans on `difficulty:` and `what didn't work` rather than `fix —`.

Capture only what's real. Don't invent a `difficulty:` to fill a slot if nothing was hard; don't add `validated by:` if you didn't actually verify. The roles are scaffolding, not a form to fill in.

**Don't recite the process.** The standard execution workflow — brainstorm → spec → plan → subagent-driven-development → TDD → ship — is durable AI Memory, not per-entry worklog. A `process —` bullet earns its place only when the process *produced something worth recording*: a review that caught a real bug, a resume mechanic that bit, a state-check that mattered before publishing. A bare pipeline recital (`brainstorm → spec → plan → N TDD tasks → ship`) or a model-tier roster (*"haiku implementers, sonnet reviewers, opus whole-branch review"*) is session mechanics — drop it. Test: strip the arrows and skill/model names; if nothing but *"I followed my usual workflow"* remains, the bullet is boilerplate. Contrast — `process — subagent-driven (1 task, TDD); review caught a missing client-side null guard + two thin test asserts, fixed before close` keeps its place because the finding, not the pipeline, is the content.

**Always nest sub-bullets directly under the DONE bullet.** Task-scoped notes stay attached to the task they're about — there is no separate `Lessons from [[X]]` anchor pattern; just nest. Example:

```
- DONE [paint leader-group polygons](url) in [[Fruit Tracker]] graph — ...
  - fix — passing `groups` to `loadTree(...)` only computes hulls; `TreeViewer` also needs `viewMode: ViewMode.groupings` to mount the hull layer
  - difficulty: jumped to a one-line fix before writing a failing test. TDD discipline isn't optional for "obviously correct" one-liners — the red→green proof is what makes the test worth keeping
  - lesson: easy regression vector when wiring is split between controller and widget — any pattern where data is computed in the controller but rendered only if the widget mounts the matching layer
```

**Cross-references — link patterns that recur.** When a lesson echoes a prior entry from the same day or the recent graph, name the connection explicitly. The polygon-fix and generation-ruler entries on `2026_05_18` both reference the *same wiring-split footgun* — that cross-link is exactly what makes the graph's pattern-spotting work. Useful phrasings: *"same X as the Y fix"*, *"same fan-out trap as the filter loop"*, or a bare `[[Page]]` / `[[journal-date]]` wiki-link to the related entry.

**Voice — implicit first person, every bullet level.** Journal bullets are yours-looking-back at the work, not a transcript of the session. Write *"caught myself jumping to a one-line fix"*, not *"the user redirected me"*; *"started fresh with a known-RAW blob"*, not *"the user reported…"*. The rule applies at every level — DONE headlines and their trailing em-dash context, not just nested sub-bullets: a technical `fix —` (*"`_filterComputationVersion` only got bumped on the active path"*), a `difficulty:` (*"instinct was to forward-fix the JSON parser"*), a `validated by:`, a standalone `lesson:`, or a top-level *"caught by my own follow-up"* trailing a DONE link. *The user* is the specific trap: end-user-of-an-app context is fine product-talk (*"the user clears the filter in [[Fruit Tracker]]"*); but if *the user* in your draft could plausibly mean *you, the developer*, reword to drop the actor — *"after the filter was cleared"* beats *"after the user cleared the filter"*.

**Passive "by the user" is the same trap in a different voice.** The examples above are active — *"the user redirected me"*, *"the user reported…"*. The passive shape is subtler because the work is the grammatical subject: *"caught by the user asking"*, *"flagged by the user during review"*, *"noticed by the user on the second pass"*. These read as a session transcript narrated *to* the developer, not the developer looking back. Rewrite to first person (*"caught by my own follow-up"*, *"flagged during review"*, *"noticed on the second pass"*) or drop the actor entirely (*"surfaced when…"*, *"came up in review"*). The test is the same: if *"the user"* could be replaced with *"I"* or *"my"* and the sentence still works, it should be.

**Follow-ups** stay in the journal as separate TODOs:

```
- TODO add `ai.fiatcode.dev` endpoint to Gatus
- TODO back up `openclaw/data` + `openclaw/auth-secrets` in the existing flow
```

`TODO` for new work, `DONE` for completed, `LATER` only when the user has flagged it as such. The graph's TODO workflow uses `TODO`/`DONE` — do not introduce DOING unless the user is already mid-task in the existing entry.

**Group by project, not strict chronology.** When the day spans multiple projects, group bullets for the same `[[Project]]` together so reading top-to-bottom doesn't bounce between contexts. Within a project, preserve chronological order — cross-references like *"same pattern as the earlier fix"* and *"caught it on the follow-up PR"* rely on it. Cross-project entries (a single fix that genuinely touches two projects) go under the primary one. Meta entries — skill iterations, graph housekeeping, retrospectives — that belong to a page go under its `## [[weft]]` / `## [[AI Stack]]` section (conventionally trailing the other projects, since they're separable from the day's real work); genuinely page-less one-offs stay flat at the *top* of the day (the inbox), not a trailing `## Misc`. When appending to a journal that already has entries, slot the new bullet into its project's group, not the end of the file.

**Formatting cheatsheet:**

- `[[Page Name]]` — wiki-link. Case- and space-sensitive; match the existing page exactly.
- `[text](url)` — external link. Use bare URLs only when there's no good link text.
- `` `path/or/command` `` — code, paths, identifiers, env vars, image names.
- `*term*` — italics for category labels and emphasized terms (*Domain*, *Why declined*, *Infrastructure*).
- `**Section**` — bold for in-bullet section headers on pages (less common in journals).
- `→` — section/sub-item separator on pages. Sometimes `->` in older entries; prefer `→` for new content.
- Em-dash `—` (not `--`) for parenthetical context.

## The lesson bar

A `lesson:` sub-bullet — or any bullet that reads as a free-standing abstract rule rather than concrete worklog content — must pass three tests:

1. **Surprise.** Would a competent engineer reading this say *"yeah, obviously"*? If yes, it's general engineering wisdom dressed up as a lesson — drop it. *"Per-task reviews enforce local correctness; the final review catches emergent properties of multi-sheet flows"* fails.
2. **Generalize.** Does the lesson survive beyond the one class, default value, or single configuration? If fixing the root cause makes the lesson evaporate, it was a bug report. *"`AutomaticFormBottomSheet` defaults `padding: EdgeInsets.all(...)` AND most callers wrap it in another `Padding`"* fails — once the default is flipped, the lesson is gone.
3. **Recognize.** Does it have a phrased shape that'll trigger when an analogous bug shows up months later? *"Any terminal state whose listener pops the route needs a matching builder short-circuit"* passes — both the trigger ("listener pops route") and the rule ("builder needs short-circuit") are memorable.

If a candidate fails any test, don't promote it to a standalone `lesson:` bullet. Either fold the reasoning into the relevant `why:` or `design rationale:` bullet as embedded justification, or leave it in the commit message. The bar is high because the worklog already does most of the journal's work — standalone lessons are reserved for abstractions truly worth recalling on their own.

**Name the abstraction when a lesson generalizes.** A lesson that passes the Generalize test usually points at something larger than the immediate bug — name it in the bullet so future-you has a recognition trigger. *"generalizes to any 3D table flattened into a 2D atlas (color cubes, LUTs, model-weight tilings)"*, *"any terminal state whose listener pops the route needs a matching builder short-circuit"*, *"any state-clearing path that races with an in-flight async has to advance the version too"* — the explicit generalization, right next to the rule, is what makes the bullet trigger when an analogous bug surfaces months later.

**Split lessons that carry two rules.** A `lesson:` bullet with a "first X, second Y" shape, an explicit "and also" clause, or two independent rules joined by an em-dash is two lessons sharing one bullet. Break them apart so the bar applies per-rule. The same applies to other roles when natural — `fix layer 1 —` / `fix layer 2 —` instead of one fix-bullet carrying both layers.
