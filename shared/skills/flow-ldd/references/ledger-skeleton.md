# The ledger

The durable memory of the engagement. The live conversation is scratch space; the
ledger is what survives.

**Where it lives:** `docs/<domain>/` inside the primary repository, beside the
code it cites, because its entries quote file paths and identifiers.

## Two modes — decide this first, it changes three other rules

The first decision of any epic. Both are legitimate; they are not interchangeable.

| | **Local** (untracked) | **Shared** (committed) |
|---|---|---|
| `docs/<domain>/` | gitignored | tracked |
| Who reads it | one architect | the team |
| Build prompts cite specs by | **absolute** path | **repo-relative** path |
| Decision log | one appended file is fine | **one file per decision** |
| Ledger edits land on | nowhere — local only | **`main`, in small commits** |

**Local** suits a single architect. The ledger is one person's memory, and
stakeholder-visible state goes to the tracker instead.

**Shared** suits a team working in parallel, and the three consequences below are
not optional extras — each one is load-bearing.

### 1. Paths invert

This is the rule most easily missed. In local mode, build prompts cite specs by
**absolute** path *because* the docs are gitignored and therefore absent from the
worktree. Track them and they exist in every worktree — so an absolute path now
points into whichever checkout the architect happened to be sitting in, which for
a teammate is a different directory or none at all. **Shared mode uses
repo-relative paths.**

### 2. The decision log becomes one file per decision

An append-only log in a single file is the classic conflict generator: two people
appending to the same tail collide every time, and resolving it means renumbering
— the one thing this method forbids.

So drop the counter entirely. **`decisions/<YYYY-MM-DD>-<slug>.md`**, one per
decision. No number to allocate, so no race; two architects writing at once touch
different files and git never sees a conflict. Order comes from dates, and
`LEDGER.md` keeps the index.

Cite a decision by its slug, not a number — "the wave-1-accepted decision", not
"D5". Numbers imply an ordering nobody owns.

### 3. Only the architect writes it, and it lands on `main`

If ledger edits ride feature branches you do not get a shared ledger, you get one
fork per branch, each invisible until merge. The architect commits ledger updates
**straight to `main`** in small commits; build branches carry code only.

This promotes an existing rule from housekeeping to load-bearing: every build
prompt says *"do not commit anything under `docs/`"*. In local mode that prevents
clutter. In shared mode it is what keeps a single writer on a shared file.

⚠️ **What shared mode does not fix:** a tracked generated artifact that every wave
regenerates — a violation store, a lockfile, a snapshot — still collides between
concurrent branches, and the conflict lands in a file workers are told never to
hand-edit. Parallel waves need disjoint *generated* artifacts, not merely disjoint
source files.

## One directory per epic, flat inside

Every artifact the epic produces lives in that one directory, as a flat file.
The only subdirectories are the unit mailboxes, shared-mode `decisions/`, and
`adr/`. **No per-story subdirectories** — a handoff often bundles several stories
onto one branch, so a story-shaped tree would have to split a build prompt that
is deliberately single, or duplicate it. `handoff/<unit>/` is a directory, but it
is unit-shaped, not story-shaped, so it splits nothing; its files are
single-writer per side, which is why it cannot be flattened into prefixed
filenames.

Grouping comes from the filename instead. **Prefix is the unit, suffix is the
artifact type**, so a flat listing sorts every unit's files together:

```
docs/<domain>/
  LEDGER.md                       epic memory — decisions, status, traps
  RECON-<YYYY-MM-DD>.md           epic-level recon
  <unit>-spec-<STORY>.md          one per story in the unit
  <unit>-build-prompt.md          one per unit — never split
  handoff/<unit>/                 unit mailbox — dispatcher.md, worker.md,
                                  REPORT.md; open until the branch lands
  adr/<NNNN>-<slug>.md            only when a fork earns a record of its own
  decisions/<YYYY-MM-DD>-<slug>.md   SHARED mode only — one file per decision;
                                     in local mode the log stays inside LEDGER.md
```

`<unit>` is **the branch name**. One string names the branch, the mailbox
directory and every file belonging to that handoff — so `git branch` and
`ls docs/<domain>/` agree, and a stale artifact is obvious because nothing else
carries its prefix.

Pick the naming once, at bootstrap, and record it in the ledger. Left unstated it
drifts every run: the same artifact has been written as `LEND-06-build-prompt.md`
and as `BUILD-wave-1.md` in consecutive sessions of one epic.

**The ledger itself is never split.** Its most valuable entries belong to no
single story — which waves exist, why two branches must not run concurrently — and
a fresh session re-orients from one file, not six.

**The one rule that makes it work:** the ledger outranks any conversation
summary, including one this session wrote. After a compaction, re-orient from the
ledger and treat the summary as a hint.

## Skeleton

Copy this shape. Every section earns its place; drop one only when the epic
genuinely has no use for it.

```markdown
# <Domain> — Epic Decision Ledger

One paragraph: which epic this is, and what it is trying to change.

- **Epic** → <tracker link>
- **Source of record (canonical)** → <path>. The single source of truth for
  findings. Canonical does not mean infallible — corrections live here, in the
  decision log, never as edits to the source.
- **Artifacts** → all in this directory, named `<unit>-<type>` per the layout
  above — except the mailbox, which lives at `handoff/<unit>/` with fixed file
  names. `<unit>` is the branch name.
- **This file** → what was decided, when, and why.

> ⚠️ **ACTIVE UNFIXED DEFECT — <name>.** Anything currently broken and known
> goes at the very top, with a pointer to its detail note. A reader must not have
> to scroll to find out something is on fire.

## Session continuity

Before compacting, flush any decided-but-unwritten state into this ledger, then
compact. Preferred instead of compacting: when the user calls the session long —
they can see the gauge; the session cannot — start a fresh one and re-orient
from the continuation handoff plus this file.

### RESUME snapshot — <YYYY-MM-DD> (CURRENT)

- Current state in a handful of bullets: what is merged, what is in flight, what
  is next, what is blocked and on whom.
- **State plainly which numbers were measured this session and which were carried
  forward from an earlier one.** A carried-forward measurement is the earlier
  session's evidence, not fresh evidence.

### RESUME snapshot — <earlier date> (SUPERSEDED by the block above — kept for history)

Older snapshots are kept and marked superseded. Never deleted, never edited.

## Operating model

The architect and build split, and the read/write spawn line. See the skill.

## Epic status

Status markers: `✅` merged · `→` in progress · `▶` ready to hand off ·
`⏸` partial · `⛔` blocked · `🚩` needs a human decision · `⬜` not started.

Each marker is a distinct shape, not a colour. That is deliberate — status must
stay readable without relying on hue.

| Phase | Story | Findings | Effort | Status | Notes |
|---|---|---|---|---|---|

## Environment traps

The project's real traps, one per line, each earned by a session it burned.
Restated verbatim in every build prompt. See `references/build-prompt.md`.

## Open questions

Split in two, so the second kind never blocks the first:

- **Yours to decide** — the user owns these.
- **Needs someone else** — a product owner, a customer, another team.

## Follow-ups

Work surfaced mid-epic that needs its own ticket. Number them, so a story can
say what it is gated on.

## Decision log

Append-only. Never rewrite a past entry — supersede it with a new one. Dates as
`YYYY-MM-DD`.

**Local mode:** entries live here, in this file, numbered `D<N>`.

**Shared mode:** this section becomes an *index only* — one line per decision,
pointing at `decisions/<YYYY-MM-DD>-<slug>.md`. The entry body has the same shape
either way; only its home and its identifier change. Cite decisions by slug, never
by number.

### D<N> — <YYYY-MM-DD> — <one-line outcome, stated as a decision>

- What was decided, and why.
- What was rejected, and why — this is the part a future session most needs.
- What is now locked, so nobody re-litigates it.

## Artifact index

One row per unit, so a fresh session can find every file without listing the
directory. Stories that share a unit share its row. The Handoff column holds
the unit's mailbox directory, `handoff/<unit>/`.

| Unit (branch) | Stories | Spec | Build prompt | Handoff | State |
|---|---|---|---|---|---|

## Handoff history

One line per handoff: unit, what came back, which decision recorded it.
Closed unit mailboxes fold in here — a chronological merge of the unit's
dispatcher.md and worker.md.
```

## Re-orienting — phase 1

Always first, in this order:

1. The **current RESUME snapshot**.
2. The **epic status** table.
3. The **tail of the decision log** — the recent entries mostly still bind.
4. **Open questions**, so you do not re-ask a question already asked.
5. **Environment traps**.

Then the concurrency rule. **The ledger directory is shared mutable state.**
Another architect session may be live in the same epic right now.

- **Re-read the decision-log tail immediately before appending**, not at the
  start of the session.
- **Never renumber another session's entry.**

This rule exists because it has already failed once: two sessions each wrote
their own entry under the same number, and one silently duplicated the other. The
reason is recorded here so the rule is not mistaken for ceremony (doctrine
rule 13).

## Bootstrapping a new epic — phase 2

1. Pick the domain slug. Short, lowercase, and stable — it names the directory,
   the story files, and the story identifiers.
2. **Pick the mode — local or shared — and record it as the first decision.**
   Ask the user; it is theirs to decide, and it sets the path style, the decision
   log's shape, and where ledger edits land. Then create the ledger home and make
   the repository agree: gitignored for local, tracked for shared. If the
   repository's existing `.gitignore` contradicts the choice, that is a decision
   to record, not a thing to change quietly.
3. Write the preamble, naming the **canonical source of findings**. An epic
   without one drifts, because every session picks its own.
4. **Probe the project to fill the environment-traps block.** Run the build, run
   the tests, and write down what surprised you. This is the cheapest it will
   ever be to learn.
5. Write the first decision entry: that this epic runs ledger-driven, where the
   ledger lives, **and the artifact naming** — `<unit>-<type>` with `<unit>` the
   branch name. Naming left implicit drifts within a single epic, and a renamed
   artifact is one a later session cannot find from the ledger's own index.

## Recording and handing off — phase 7

After every returned handoff, in this order:

1. **Append the decision entry.** Include any spec claim the build session found
   wrong, and the source that showed it.
2. **Update the status table** — marker, and a note carrying the commit or the
   review state.
3. **Regenerate the RESUME snapshot.** Mark the previous one superseded rather
   than replacing it. Say which numbers are fresh and which are carried forward.
4. **Regenerate the continuation handoff** after every closed wave, when the
   user says to, and at session end — event-triggered, never on a context
   threshold the session cannot measure (see `references/architect-handoff.md`).
   It is the re-orientation entry point for the next session; the ledger stays
   the canonical memory.
5. Close any unit mailbox whose unit is done, folding it into
   **Handoff history**.

## Mailbox rules bound to the ledger

The channel itself is the flow-mailbox skill; these are what the ledger adds
on top:

- When a unit closes, its two mailbox files are merged chronologically into
  the ledger's `Handoff history`.
- A correction that changes a locked decision or the shape of the spec is
  promoted to a ledger decision entry before the worker continues.
- An unattended build session acts without prompting its user, so creating
  one pre-approves a whole session's worth of writes in a single gesture —
  worth recording as a ledger decision when it applies.
- Epics that predate this protocol keep their closed units as recorded —
  history is not rewritten, and old mailbox file names stay. Every newly
  dispatched unit uses the current mailbox, and a reply contract is never
  copied forward from an old build prompt.
