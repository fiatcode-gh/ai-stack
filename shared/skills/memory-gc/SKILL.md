---
name: memory-gc
description: Prune and consolidate the AI memory hub in the user's weft graph (path controlled by the shell variable `${WEFT_GRAPH}` — typically `~/Documents/fiat-codex`) — the periodic garbage-collection pass over pages/AI Memory.md that keeps session-start injection lean. Trigger explicitly when the user says "gc memory", "prune my AI memory", "clean up the memory hub", "memory is getting long", or asks for periodic memory maintenance; also OFFER a pass (never run one unasked) when injected memory visibly carries stale, superseded, or contradictory bullets — e.g. facts about a tool the hub itself says is retired. Do not trigger for writing a new memory (that's memory-update), reading memories back (recall-memory), or human-graph cleanup of journals and pages (retrofit). Propose-first with per-bullet consent — never deletes silently.
---

# weft — Memory GC

> **Sibling skills.** `memory-update` writes the hub (one new fact at a time,
> dedupe-on-write). `recall-memory` reads it back. This skill is the third leg:
> it *shrinks* the hub. If the user wants to add or change one fact, that's
> `memory-update`; if they want journal/page cleanup, that's `retrofit`. This
> skill only ever touches `pages/AI Memory.md` and its graduated
> `AI Memory/<slug>` pages — plus, on an approved placement move, the
> destination project page.

The hub grows monotonically: `memory-update` adds and updates bullets but
nothing ever removes, demotes, or merges them. The `## Global` section is
injected into **every session, in every harness** — each bullet there is a
permanent context tax — and memories rot (tools get retired, rules get
superseded, one-offs turn out not to generalize). Your job when this skill
triggers is to scan the hub, propose a batch of removals and restructures, and
apply exactly what the user approves.

The schema (section scope, bullet shape, graduation) is in
`references/memory-schema.md` — read it before your first pass. The graph is in
git — never commit, never sync (`references/conventions.md`).

## Graph path — required env var

The weft graph root lives in the shell variable `${WEFT_GRAPH}`. **Before any other step**, confirm it is set and points at an existing directory:

```bash
[ -n "${WEFT_GRAPH:-}" ] && [ -d "${WEFT_GRAPH}" ] && echo "ok: ${WEFT_GRAPH}" || echo "MISSING"
```

On MISSING, stop and ask the user to configure it — the persist command, fitted to their login shell, is in `references/conventions.md` ("Graph path"). Never fall back to a hardcoded path. Always write `${WEFT_GRAPH}` (braces, never bare `$WEFT_GRAPH`) inside commands so it expands correctly when concatenated with subpaths.

## Why this skill is the dangerous one in the memory trio

`memory-update` appends or tightens one bullet with a diff shown first.
`recall-memory` is read-only. This skill **deletes memories** — a wrong
deletion silently un-teaches every future session, and unlike the human
journal, nobody re-reads the hub for pleasure and notices the gap. The
discipline is retrofit-grade: **scan, propose with per-bullet verdicts, apply
only what's approved, show the result.** If you're tempted to "just drop the
obviously dead one", stop and propose.

## Where the budget is — Global first

Injection is scope-sliced: every session gets the intro + `## Global`; a
`## [[Project]]` section loads only inside that project; a
`## Harness: [[Name]]` section loads only inside that harness. Consequence:

- **`## Global` is the expensive real estate.** Every bullet there taxes every
  session in every tool. It gets the strict pass.
- **Project and harness sections are small by design** — one or two landmines
  each, not a knowledge dump. A project section that has grown past a couple of
  bullets is itself the defect: the bulk belongs on the project's page.
- **`## Other` is free** — recall-only, never injected. It's the demotion
  target for "true but shouldn't load anywhere by default".

## The pass's first question is placement, not staleness

Injection is reserved for what the user **cannot know to ask about**. So the
common defect is no longer a stale bullet — it is situational knowledge that
crept into an injected section. Ask this before the five verdicts:

- **A bullet you would only need once you were already in the situation** does
  not belong in the hub. "Set `DOCKER_HOST` for Testcontainers" is situational —
  you know when you are running that suite. It belongs on the project's page
  under `## Gotchas worth remembering`, or on a graduated page behind a pointer
  that names its trigger. Propose the move. Read the destination page first: it
  often already covers the fact in fuller prose, in which case the hub bullet is
  simply redundant and can go.
- **A bullet that is a standing rule the user follows everywhere** is doctrine,
  not memory. It belongs in `shared/agents/GLOBAL.md`. Propose the exact text and
  hand it over; never edit that file from this skill, and confirm it has landed
  before removing the hub bullet.
- **A fact about one tool** belongs under a per-harness heading, never
  `## Global` — in `## Global` it is injected into harnesses where it is false,
  which is worse than the bloat. If the *practice* travels and only the tool's
  name is local, propose a reword that keeps it Global instead.
- **A landmine whose triggering action always passes through a skill** belongs in
  that skill, not in the hub. The warning then arrives exactly when it fires,
  and injecting it is pure duplication. A rule about writing to the graph, for
  instance, belongs in the graph skills' shared conventions — nothing writes to
  the graph except through them. Check the skill first: the rule is often already
  there in fuller form, in which case the hub bullet is simply redundant and can
  go with nothing to move.

Report the injected slice size at the start of every pass, so growth is visible
before it becomes truncation rather than after. The injector ships beside this
skill set — `hooks/load-ai-memory.sh`, two levels up from this skill's own
directory in both the shared checkout and the installed plugin:

```bash
sh "<this skill's base directory>/../../hooks/load-ai-memory.sh" claude | wc -c
```

When a call is genuinely close, leave the bullet injected. A misclassified
landmine fails silently, and that failure is worse than a few hundred wasted
bytes.

## The five verdicts

Every candidate gets exactly one proposed verdict:

| Verdict | When | What happens |
|---|---|---|
| **DELETE** | Stale (about something retired), superseded by a newer bullet, or a one-off that never generalized | Bullet removed |
| **DEMOTE** | Global bullet whose content only ever applies in one project — or a bullet worth keeping but not injecting | Moved under `## [[Project]]` (or `## Other`) |
| **MERGE** | Two-plus bullets carrying the same rule in different words | Collapsed into one bullet, worded from the survivors' own text |
| **GRADUATE** | Bullet grown past one line of real content, or a cluster of bullets that is really one topic's sub-detail | Detail moves to `pages/AI Memory/<slug>.md` (file: `AI Memory___<slug>.md`), hub keeps a one-line `→ see [[AI Memory/<slug>]]` pointer |
| **UPDATE** | Rule still true, but it names a renamed or retired referent (a rebranded tool, a moved path) that a fresh agent would no longer resolve | Referent refreshed to the current name; the rest of the bullet stays verbatim |

Staleness heuristics — evidence, not vibes:

- **The hub contradicts itself**: a bullet gives a rule for a tool another
  bullet says is retired. The retirement bullet usually wins; the rule bullet
  is the candidate.
- **Superseded**: a newer bullet states the refined version of an older one
  (the `"…but scale it down"` follow-up pattern). Propose merging into the
  refined form — but beware pairs that are *deliberate* tension (rule +
  counter-rule); those stay as two bullets.
- **Dead referent**: the bullet's `(via [[X]])` or subject page describes a
  migration/status that has since completed — check the graduated status pages
  and the referenced project pages before calling it.
- **Age is a hint, not a verdict.** Recover when a bullet landed with
  `git -C "${WEFT_GRAPH}" log -S'<distinctive snippet>' --format=%as -- 'pages/AI Memory.md' | tail -1`.
  Old + still true = keep; a preferences bullet doesn't expire by age alone.

When a MERGE or GRADUATE rewords anything, compose from the existing bullets'
own words — the register is already the user's (`references/voice.md`). Never
"improve" a surviving bullet's phrasing as a side effect; wording cleanup
without a structural verdict is out of scope.

## Process

### Step 1 — Read everything

`cat "${WEFT_GRAPH}/pages/AI Memory.md"`, plus
`ls "${WEFT_GRAPH}/pages/" | grep '^AI Memory___'` and read any graduated page
a hub bullet points at. You cannot judge staleness from the hub alone — the
graduated pages and the referenced `[[Project]]` pages are the evidence base.
Also `ls "${WEFT_GRAPH}/pages/"` so DEMOTE targets match real page names.

### Step 2 — Scan and sort candidates

Walk every bullet once. For each, either it's clean (say nothing) or it gets
one of the five verdicts with a one-line reason. Measure the stakes while
you're there:

```bash
HUB="${WEFT_GRAPH}/pages/AI Memory.md"
wc -l "$HUB"                                     # whole hub
awk '/^(- )?## Global[[:space:]]*(—|$)/{on=1;next} /^(- )?## /{on=0} on' "$HUB" | wc -l   # the injected-everywhere part
```

### Step 3 — Propose

One proposal, grouped by verdict, every line quoting the actual bullet (or
enough of it to be unambiguous) with its reason:

```
## Global — 3 candidates (of 24 bullets)

DELETE
  - "always backtick bare #NN in the graph …"
    → rule retired by the 2026-06 Logseq-desktop retirement bullet two lines down

DEMOTE → ## [[Fruit Tracker]]
  - "Flutter/BLoC: test presentation at the BLoC level only …"
    → only ever applied in Fruit Tracker; costs every session, used in one

MERGE
  - "run both reviews (spec then quality) per task …"
  + "…but scale subagent ceremony to task size …"
    → keep as-is? deliberate rule+counter-rule pair — flagging, not recommending

Apply all? Pick per-bullet? (nothing is written yet)
```

Default to **per-bullet consent** — the user approves each verdict, and
"apply all" is theirs to say after sampling, same as retrofit's Cleanup. Flag
genuinely ambiguous candidates as questions rather than recommendations.

### Step 4 — Apply and show

Apply exactly the approved verdicts — no silent broadening, no bonus edits.
Then show the resulting diff of the hub (and any graduated page created), plus
the before/after of the Step 2 line counts so the user sees what the pass
actually bought. GRADUATE creates the slug page per the promotion rule in
`references/memory-schema.md` and leaves the one-line pointer under the
original section.

Never commit, never sync (`references/conventions.md`).

## Cadence

This is a periodic pass, not per-session hygiene. Worth running when the
`## Global` section creeps past ~25 bullets, when session-start memory visibly
carries dead facts, or on a "it's been a couple of months" nudge. Between
passes, `memory-update`'s dedupe-on-write is the day-to-day defense.

## What to never do

- Don't delete, demote, merge, or graduate **anything** without the user's
  per-bullet (or explicit apply-all) approval. Proposal first, always.
- Don't reword bullets that survive untouched — voice cleanup without a
  verdict is not GC. UPDATE exists for dead referents, not for polish.
- Don't invent merged wording — compose merges from the source bullets' own
  text.
- Don't split a deliberate rule + counter-rule pair into a "cleaner" single
  rule that loses the tension — flag, ask.
- Don't touch journals or non-memory pages — that's `retrofit`'s turf. The
  one exception: the destination page of an approved placement move.
- Don't add new memories mid-pass — hand off to `memory-update`.
- Don't commit or sync the graph.
