# Handing the architect session over

The architect session dies of context growth long before the epic ends. This is
the ceremony that survives it, and it runs many times across one epic.

**Two artifacts, opposite rules.** The ledger is durable memory: append-only,
never rewritten, the record of how the epic got here. The handoff is a
**snapshot** — one file, overwritten every time, describing only where things
stand now. The ledger is memory; the handoff is the entry point. **When they
disagree, the ledger wins**, and the handoff says so about itself.

`ARCHITECT-HANDOFF.md` lives at the epic root and follows the epic's mode like
every other artifact: untracked with absolute paths in local mode, committed with
repo-relative paths in shared mode, so a teammate can take the architect seat
from their own checkout.

## When to regenerate it

**The trigger is an event, not a threshold.** A session cannot read its own
context occupancy — there is no tool for it, and the token budget it can see is a
different quantity that reads healthy while the window fills. "At roughly half
context" is a signal only the *user* holds, so do not write a trigger addressed
to the party who cannot observe it.

Regenerate:

1. **Whenever the user says to.** They can see the gauge. This is the real
   signal.
2. **After every wave closes** — verified, recorded, merged or not. Countable
   from the ledger alone, needs no introspection, and it is the moment when the
   most state has just changed.
3. **Before the session ends for any reason**, including before the user clears
   it.

🔴 **Never let auto-compaction be the prompt.** By the time it fires the flush
has not happened, and decided-but-unwritten state is exactly what the ledger
exists to protect. Compaction is a silent failure mode here, not a safety net.

Order matters: **flush the ledger first, then regenerate the handoff from it.** A
handoff written from conversation memory instead of from the ledger reproduces
whatever the session had already drifted on.

## Re-establishing contact with running build sessions

The mailbox makes an architect death survivable by construction: the channel
is a directory, not a session address. A build session dispatched by the
previous architect is still writing to the same `worker.md`, and its questions
are still on disk even though nobody read them.

So the new architect, immediately, before any other work:

1. **Read the ledger for open units** — the artifact index and any unit
   mailbox still marked open name the branches that should have live sessions.
2. **Read each open unit's mailbox**: `worker.md` for unanswered questions
   and pre-declared deviations, `BUILD-REPORT.md` for work that finished while
   nobody was listening. A wave can be finished, verified by its own gates,
   and entirely unknown to the ledger.
3. **Append an entry to each open `architect.md`** announcing the change of
   architect, and answer anything pending.
4. If a live-messaging upgrade was in use (`references/harness-upgrades.md`,
   when present), also re-announce yourself on it, so the worker's next live
   reply reaches you rather than a dead address.

Worth stating in the handoff file itself: if a unit's session has since exited,
say so, so the next architect does not spend its first minutes waiting on a
mailbox that will never gain another entry.

## The template

```markdown
# Architect session handoff — <epic>

You are the **architect session** for <epic> (<one line on what it is>). You
decide, spec, hand off, and verify. You never write production code. This file is
your entry point; the ledger is your memory, and it outranks everything —
including any conversation summary you arrived with.

Regenerated: <date>, after <the decision that closed the last wave>.

## First actions, in order

1. Invoke the `ledger-driven-development` skill and follow its phase loop.
2. Re-orient from `<ledger path>` in this order: the CURRENT RESUME snapshot, the
   status table, the tail of the decision log (<which entries still bind>), open
   questions, environment traps.
3. Skim the canonical sources when a decision touches them: <paths, and what each
   one is authoritative for>.
4. **Check every open unit's mailbox** — unanswered questions in `worker.md`,
   unread `BUILD-REPORT.md`. Open units right now: <units, or "none">.
5. **Announce the change of architect** in each open `architect.md` (and on
   the live channel, where an upgrade is in use).

## Where things are

- Repo, remote, and branch state.
- The ledger and artifact directory, its mode, and the path style build prompts
  must use.
- Artifact naming: `<unit>-<type>`, where `<unit>` is the branch and the build
  session name.

## State in one breath

What is merged, what is in flight, the test and gate numbers, and what is next —
in one sentence. The ledger holds the detail; this paragraph exists so a fresh
session knows what it is walking into before it reads anything else.

## The operating model — hard-won, do not re-derive

The per-story loop, the launch gesture for each harness used so far,
verification duties, merge and push policy, subagent policy. Everything a new
session would otherwise rediscover by getting it wrong once. Record the launch
gestures as options, never as the ritual — the user picks the worker's harness
at each dispatch.

## Standing cautions

Traps about the *domain* rather than the environment: a metric that cannot detect
what people assume it detects, a lever nobody may pull without a ruling, a
harmless-today behaviour that becomes a defect the day some other feature lands.

## The recurring ritual (why this file exists)

The restart procedure, with the exact commands, so the user does not reconstruct
it each time:

    cd <repo>

then start an agent session and say: "resume <epic> — read <handoff path>".
```

## What earns a place in it

The test is whether a fresh session would otherwise **rediscover it by getting it
wrong once**. That is what "hard-won, do not re-derive" means.

- A convention the repository states nowhere.
- A launch flag that is mandatory rather than preferred, and why.
- A metric whose limits are counter-intuitive.
- A trap that already burned a session.

What does not belong: anything the decision log already says in full — cite the
decision instead. The handoff is a page, not a second ledger. If it grows past
two screens it has started duplicating memory, and the excess belongs back in the
ledger.
