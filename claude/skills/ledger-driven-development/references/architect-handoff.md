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

A build session dispatched by the previous architect still holds **that** session
as its reply target. The target is gone, so anything it sends now — a question, a
deviation to pre-declare, a finished report — goes nowhere, and it waits on a
session that will never answer.

So the new architect announces itself. Immediately, before any other work:

1. **Name yourself first.** You cannot hand out an address you do not have.
2. **Read the ledger for open units** — the artifact index and any handoff record
   still marked open name the branches that should have live sessions.
3. **List peers and match by name.** Build session names are branch names, which
   is what makes this recoverable at all: an open unit in the ledger and a peer
   row with the same name are the same wave.
4. **Message each one** with your name and `[ref]`, and tell it to reply to you
   from now on rather than to the sender of its original dispatch.
5. **Update each handoff record** with your identity, so the next architect does
   not have to redo this from conversation memory.

⚠️ **Also collect what finished while nobody was listening.** A session that
completed during the gap sent its report to a dead address. Read `BUILD-REPORT.md`
in each open worktree — that fallback exists for exactly this window. A wave can
be finished, verified by its own gates, and entirely unknown to the ledger.

Worth stating in the handoff file itself: if a unit's session has since exited,
say so, so the next architect does not spend its first minutes hunting a peer row
that will never appear.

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
4. **Name yourself recognizably.** Build sessions address the architect by name
   and cannot address a session they cannot identify. Previous architects were
   named <name>.
5. **Announce yourself to any running build session** and tell it to reply to you
   instead of to whoever dispatched it. Open units right now: <units, or "none">.
   Then read `BUILD-REPORT.md` in each open worktree, in case a wave finished
   while no architect was listening.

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

The per-story loop, the build-session launch command, verification duties, merge
and push policy, subagent policy. Everything a new session would otherwise
rediscover by getting it wrong once.

## Standing cautions

Traps about the *domain* rather than the environment: a metric that cannot detect
what people assume it detects, a lever nobody may pull without a ruling, a
harmless-today behaviour that becomes a defect the day some other feature lands.

## The recurring ritual (why this file exists)

The restart procedure, with the exact commands, so the user does not reconstruct
it each time:

    cd <repo> && claude

then: "resume <epic> — read <handoff path>".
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
