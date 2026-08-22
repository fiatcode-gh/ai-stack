# Memory Layer Split — Design

**Date:** 2026-08-14
**Status:** Approved (design); pending implementation plan
**Driver:** The AI memory hub grows monotonically against a bounded injection
channel. Restructuring by subject bought one-time gains; the store needs an
organising principle that has a fixed point.
**Supersedes in part:** `2026-08-14-memory-harness-axis-design.md` — that
design's harness axis is kept and relied on; its assumption that the hub is the
home for all agent-facing memory is what changes here.

## 1. Context & motivation

Three things were established today, in order.

**The harness axis shipped.** The hub is sliced on two flat axes, project and
harness, by two peer implementations. Verified in the field on both harnesses.
That work stands.

**Claude Code silently truncates the injected block above roughly 8 KiB.** A
`SessionStart` hook emitting more `additionalContext` than that has its content
written to a file and replaced with a short preview. Evidence is a bracket, not
a documented number: 7,947 bytes arrived whole, 10,507 bytes was truncated.
pi showed no cap up to 9,293 bytes; its ceiling is unknown. The failure mode is
the problem more than the size — it is a cliff rather than a slope, and it
silently converts a *pre-emptive* baseline into an *opt-in* one, which is the
one thing the baseline exists not to be.

**A GC pass fixed it for about one month.** The hub's own git history gives
Global at 24 bullets in June, 24 in July, 31 in August — roughly three bullets
a month at 200–300 bytes each, bursty rather than steady. Today's pass cut
Global from 6,333 to 3,169 bytes and brought every project slice under the cap,
the worst being `weft` at 7,504 bytes. At the observed growth rate that headroom
is gone in about a month.

The deeper issue is that **restructuring by subject cannot bound a growing
store.** Scope-slicing by project, then by harness, each bought a fixed number
of bytes once. Writes keep arriving. A quota would only convert the problem into
a forced-deletion treadmill, where every pass discards true things to make room
— and *that*, not truncation, is the path that actually loses memory. Truncation
loses access; a quota loses data.

What the store lacks is not a bigger channel or a stricter quota. It is a
criterion for what may occupy the expensive channel at all.

## 2. The organising principle

> **Organise by retrieval pattern, not by subject.**
>
> The always-injected layer holds only what you would regret not knowing
> **before you thought to ask**. Everything else is fetched at the moment it
> becomes relevant.

This has a fixed point where a quota does not, because the two categories grow
at different rates:

- **Landmines** — facts whose trigger is *not knowing they apply*. The bfs
  `find` shim returns empty on a relative `-newermt` and reads as a real
  negative. `git -C <repo> fetch` stays sandboxed and dies on a denied key.
  A red/green status palette looks fine to the author. In each case the moment
  you would think to look it up is *after* it has cost you. These are rare, and
  they accumulate slowly.
- **Situational knowledge** — facts whose trigger is a situation you can
  recognise. You know you are about to review a pull request, deploy a quadlet,
  run a Testcontainers suite, update a ClickUp status. A pointer suffices. This
  is the bulk of what gets learned, and it grows continuously.

Because almost all new learning is situational, routing it away from the
injected layer keeps that layer roughly constant while the store as a whole
keeps growing. That is the property the current design lacks.

### 2.0.1 Refinement — landmines with a chokepoint

A landmine still does not belong in the injected layer if **the action that
trips it always passes through a skill.** The skill is then the better home: the
warning arrives exactly when it fires, and injecting it as well is pure
duplication.

The worked case, found after this design was first written: the rule about
backticking literal `[[link]]` examples in the graph. It reads as a textbook
landmine — write an unbackticked example and you have silently spawned a real
link and a spurious backlink, with nothing to tell you. But nothing writes to
the graph except through the graph skills, and their shared
`journal-update/references/conventions.md` already carried the rule in fuller
form, symlinked into all six of them. The hub bullet was redundant, not
load-bearing.

So the question to ask of any landmine candidate is whether its triggering
action has a chokepoint. Only file it in the hub when the action can originate
anywhere — which is why colour vision, the git identity, the tooling location
and the untracked-docs rule all stay: none of them has one.

### 2.1 The principle cuts across sections, not along them

The obvious version of this change — "dissolve the project sections" — is wrong,
and the hub proves it. Several project bullets are landmines:

- `## [[Electra]]` — cannot be built or run on this machine at all. An agent
  that does not know this burns a session discovering it.
- `## [[Smart Water Meter]]` — no push credentials; `main` is local-only,
  never push.
- `## [[Server Stack]]` — never `podman prune`; the laptop runs CI-runner
  workloads. Destructive if unknown.
- `## [[ZapBeam]]` — not the user's project; do not take disposition actions.
- `## [[Fruit Tracker]]` — do not auto-launch a build agent.
- `## [[weft]]` — navigator, not an outliner; resist adding outliner features.

Meanwhile most of `## Global` is *not* landmines — it is doctrine (standing
rules the user follows on every machine) and pointers. So the split runs
perpendicular to the existing section structure. Every section keeps its
landmines and sheds everything else.

## 3. The four layers

| Layer | Home | Loaded | Holds |
|---|---|---|---|
| Doctrine | `shared/agents/GLOBAL.md` | natively, every session, no cap | standing rules the user always follows |
| Landmines | `pages/AI Memory.md` | injected, sliced, ~3 KB | what you cannot know to ask about |
| Situational (project) | the project's own weft page | fetched on a `GLOBAL.md` rule | how to work in this project |
| Situational (depth) | `pages/AI Memory___<slug>.md` | fetched via a hub pointer | multi-line procedures |

Each layer now sits in the channel that matches its retrieval pattern. The
current design's flaw is that all four share one file and one channel.

### 3.1 The `GLOBAL.md` routing rule

Project memory stops being injected, so a directive replaces the injection. One
line in `GLOBAL.md`, which is natively loaded, uncapped, and highest authority:

> Before substantive work in a project, read that project's page in
> `${WEFT_GRAPH}/pages/` for working constraints.

It must name a **condition and a location**. A vague "consult your memory" will
not fire reliably.

This is deliberately *not* extended to the landmine layer. An instruction to go
read a file only helps an agent that remembers to obey it on the one turn where
it matters, and by construction a landmine gives no signal that the turn is that
turn. Injection is the only mechanism that works for that class, which is why
the hub survives rather than being dropped.

### 3.2 Why the hub is not replaced

Dissolving the hub and then looking for a harness-agnostic store would leave a
window with no store and would likely rebuild something close to what was
deleted. The hub already *is* one: a single plaintext file, `##`-sectioned, in
git, readable by `grep` with no engine, consumed by two independent adapters with
a byte-for-byte parity test between them. The store was never the problem — the
remit was.

### 3.3 Why landmines do not go to `GLOBAL.md`

Most landmines are harness-specific. `GLOBAL.md` is one file symlinked into both
`~/.claude/CLAUDE.md` and `~/.pi/agent/AGENTS.md`, so putting them there would
tell pi about Claude Code's bundled `find` binary — reintroducing exactly the
failure the harness axis was built to remove, hours after removing it.
`## Harness: [[Name]]` is the only home that keeps a harness landmine injected
where it is true and absent where it is false.

## 4. Layer assignment

Applied to today's 51 bullets. Counts are the design intent; the exact
per-bullet calls belong in the implementation plan, under per-bullet consent.

**Stays injected (hub).** Five of Global's sixteen — colour vision, the
`fiatcode` git identity, where the AI tooling lives, the graph-corrupting
`[[link]]` rule, and AI-generated docs staying untracked — plus all four harness
bullets and one to two landmines per project section.

**Promotes to `GLOBAL.md`.** Six of Global's sixteen: closing TODOs,
the delegate-and-review rule with its scale-down counter-rule, regression
bisecting, persisting state in the graph rather than in repos, and the
skill-building field-trial preference. The rule-plus-counter-rule pair moves
together or not at all.

**Moves to project pages.** The bulk — around 22 of the 30 project bullets.
Server Stack's container-entrypoint and podman findings, Fruit Tracker's
Testcontainers shim and ClickUp conventions, weft's `bubbles/textarea` bugs and
identity notes, the XLChecker and Smart Water Meter status summaries.

**Consolidates.** Global's four separate `→ see [[AI Memory/...]]` pointer
bullets become one line listing them, saving roughly 450 bytes of pure
scaffolding.

**One genuine judgment call**, called out rather than buried: the `*-stack`
project-naming convention is neither a landmine (it only matters while naming
something new) nor a standing rule the user follows unprompted. It is the one
bullet of the sixteen this classification does not settle. Five stay, six
promote, four consolidate — that accounts for fifteen, and the sixteenth is a
per-bullet decision at implementation time.

**Projected worst-case slice:** intro plus roughly 1,300 bytes of Global, 1,185
bytes of harness section, and around 500 bytes of project landmines — about
3.2 KB against an 8 KiB cap. More importantly, roughly constant, because the
criterion is qualitative.

## 5. Skill changes

- **`memory-update`** — its primary decision becomes a four-way routing call
  rather than a section choice: landmine to the hub, standing rule to
  `GLOBAL.md` (hand the text over, do not edit it), project-situational to the
  project page, multi-line procedure to a graduated page. It gains the ability
  to write project pages, appending under a dedicated heading so agent-facing
  notes stay distinguishable from the page's human prose.
- **`recall-memory`** — becomes load-bearing rather than a fallback. It is now
  the retrieval path for the majority of the store and must know all four
  layers, including how to find a project page from a project name.
- **`memory-gc`** — its remit narrows and its question changes. Less "is this
  stale" and more "is this actually a landmine, or has situational knowledge
  crept into the injected layer". The doctrine-promotion audit added today
  stays and becomes routine.

## 6. What does not change

**No code changes.** The injectors keep all three axes exactly as shipped
today. Project sections shrink but do not disappear, so the project axis stays
live and its parity coverage stays meaningful. `shared/hooks/load-ai-memory.sh`,
`pi/extensions/ai-memory.ts`, both own suites and the parity suite are all
untouched. This restructure is content and skill prose only.

That is a deliberate property, not a coincidence: the axes were the right
mechanism, and this design changes what fills them rather than how they work.

## 7. Sequencing

1. Promote doctrine to `GLOBAL.md` **first**. Removing a bullet from the hub
   before it exists in doctrine leaves it in neither place.
2. Add the `GLOBAL.md` routing rule, before project bullets move, so the fetch
   path exists before the content depends on it.
3. Move project-situational bullets onto project pages, per project, with the
   hub bullet removed only after the page carries it.
4. Consolidate the pointer bullets.
5. Update the three skills last, so their prose describes the finished state.

No flag day at any step: a hub that still has extra bullets injects correctly,
and a project page that has gained notes is harmless before the rule exists.

## 8. Risks

- **Judgment drift.** The criterion is qualitative, so its enforcement depends
  on `memory-update` applying it well over time. A drifting bounded rule still
  beats a reliable treadmill, but it is not mechanically enforced. The
  `memory-gc` audit is the backstop.
- **Losing a misclassified landmine.** A landmine wrongly routed to a project
  page stops being pre-emptive, and the failure is silent — exactly the class
  of bug this design is about. Bias toward keeping a bullet injected when the
  call is genuinely close; the injected layer has around 5 KB of headroom to
  absorb the error.
- **`GLOBAL.md` growth.** Doctrine is loaded natively but is not free. At 5,711
  bytes it is fine; it is the right home for standing rules, not a landfill for
  hub overflow.
- **`GLOBAL.md` growth.** Doctrine is loaded natively but is not free, and this
  design pushes more content into it. (An earlier version of this list also
  claimed `GLOBAL.md` had an unsolved harness-mixing problem — that claim was
  false and is retracted in section 9.)

## 9. Dependencies and open questions

**RETRACTED 2026-08-14.** This section originally claimed `GLOBAL.md` had the
harness-mixing problem the hub just had, because twelve of its lines instruct the
agent to call Context7 MCP tools pi supposedly lacks. **That claim was false.**
pi has Context7 — `~/.pi/agent/mcp.json` declares the server, `pi-mcp-adapter`
is in its live packages, and its MCP cache holds `resolve-library-id` and
`query-docs` under exactly the names the doctrine uses. The error was treating
`pi/settings.example.json` as the live configuration; MCP servers live in a
separate file and the example was a month stale.

A section-by-section pass found nothing else harness-specific in `GLOBAL.md`, so
no split is warranted and the follow-up is closed. Full retraction, with the
structural reason to expect it stays closed, is in section 10 of
`2026-08-14-memory-harness-axis-design.md`.

What survives from the original concern is only the growth point, already listed
in section 8: doctrine is loaded natively on every session in both harnesses, so
it is the right home for standing rules and not a landfill for hub overflow.

**Open:** whether project-situational memory should eventually be auto-loaded
again by pointing the injector at the *project page* rather than a hub section.
That would keep this design's dissolution and restore auto-loading, using the
same slicing mechanism against a different source. Deliberately not built now:
dissolve first, then find out whether it is missed.

**Open:** the exact Claude Code truncation threshold. The 8 KiB figure is
inferred from a two-point bracket. Worth pinning down if a slice-size guard is
built, so it asserts a real number.

**Out of scope:** a slice-size guard test, and a SKILL.md frontmatter parse
test. Both are worth doing and neither belongs in this design.
