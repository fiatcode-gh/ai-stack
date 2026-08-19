# The ledger

The durable memory of the engagement. The live conversation is scratch space; the
ledger is what survives.

**Where it lives:** a gitignored directory inside the primary repository, at
`docs/<domain>/`. Beside the code it cites, because build sessions read it by
absolute path and its entries quote file paths and identifiers. Untracked,
because it is planning material rather than product.

## One directory per epic, flat inside

Every artifact the epic produces lives in that one directory. **No per-story
subdirectories** — a handoff often bundles several stories onto one branch, so a
story-shaped tree would have to split a build prompt that is deliberately single,
or duplicate it.

Grouping comes from the filename instead. **Prefix is the unit, suffix is the
artifact type**, so a flat listing sorts every unit's files together:

```
docs/<domain>/
  LEDGER.md                       epic memory — decisions, status, traps
  RECON-<YYYY-MM-DD>.md           epic-level recon
  <unit>-spec-<STORY>.md          one per story in the unit
  <unit>-build-prompt.md          one per unit — never split
  <unit>-handoff.md               one per unit, open until the branch lands
  adr/<NNNN>-<slug>.md            only when a fork earns a record of its own
```

`<unit>` is **the branch name**, which is also the build session's name. One
string names the branch, the session and every file belonging to that handoff —
so `git branch`, the peer listing and `ls docs/<domain>/` all agree, and a stale
artifact is obvious because nothing else carries its prefix.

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
  above. `<unit>` is the branch name.
- **This file** → what was decided, when, and why.

> ⚠️ **ACTIVE UNFIXED DEFECT — <name>.** Anything currently broken and known
> goes at the very top, with a pointer to its detail note. A reader must not have
> to scroll to find out something is on fire.

## Session continuity

Before compacting, flush any decided-but-unwritten state into this ledger, then
compact. Preferred instead of compacting: start a fresh session once context is
around half consumed, and re-orient from the continuation handoff plus this file.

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

### D<N> — <YYYY-MM-DD> — <one-line outcome, stated as a decision>

- What was decided, and why.
- What was rejected, and why — this is the part a future session most needs.
- What is now locked, so nobody re-litigates it.

## Artifact index

One row per unit, so a fresh session can find every file without listing the
directory. Stories that share a unit share its row.

| Unit (branch) | Stories | Spec | Build prompt | Handoff | State |
|---|---|---|---|---|---|

## Handoff history

One line per handoff: story, branch, what came back, which decision recorded it.
Closed handoff records fold in here.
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
2. Create the ledger home and confirm it is gitignored. If the repository does
   not already ignore it, that is a decision to record, not a thing to do
   quietly.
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
4. **Regenerate the continuation handoff** at roughly half context, or at session
   end. It is the re-orientation entry point for the next session; the ledger
   stays the canonical memory.
5. Close any handoff record whose story is done, folding it into
   **Handoff history**.
