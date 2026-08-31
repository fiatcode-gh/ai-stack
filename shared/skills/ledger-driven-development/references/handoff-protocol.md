# The handoff channel — a file mailbox

How the architect session and a build session talk. Both sides follow this
protocol, and it is the same on every pair of harnesses, because its only
transport is the filesystem.

## Two layers: the floor and the upgrades

- **The floor** is this protocol: mailbox files, a bounded foreground poll for
  a blocked worker, the user relaying between idle sessions. The floor alone
  completes an epic on any pair of harnesses.
- **An upgrade** is an optional convenience one harness offers — live dispatch
  to a named session, a background watch that wakes an idle session when mail
  arrives. Upgrades remove a manual step; they never change the files or the
  rules. A `references/harness-upgrades.md` file, when present in your copy of
  this skill, lists the upgrades your harness offers.

The boundary test: remove an upgrade and the epic still finishes — the user
pokes a session by hand where it would have woken itself. Remove a floor piece
and the sessions can no longer exchange questions and answers at all.

Rejected outright, not deferred: any broker daemon, message queue, socket, or
other stateful intermediary. This method exists because sessions and channels
die and files survive; a broker reintroduces the failure the ledger was
designed against.

## The mailbox

One directory per unit — the branch, one build session's channel — beside the
ledger, with one single-writer file per side. Nobody shares a write target — a
shared record has already produced a real two-writer collision once. When a
unit bundles several stories they share its mailbox, because they share the
build session.

    <ledger home>/handoff/<unit>/
      architect.md    # architect writes: dispatch note, answers, corrections
      worker.md       # worker writes: questions, pre-declared deviations,
                      # done and blocked notices
      BUILD-REPORT.md # worker writes once, at the end

Entry format, appended to the bottom of the writer's own file:

    ## <seq> — <architect|worker> — <ISO timestamp>
    <body>

Take the timestamp from the clock (`date -Is`), never type it from memory —
hand-typed stamps have drifted minutes in the field, and the close-out fold
sorts by them.

- "New mail" means: the other side's file holds an entry with a higher
  sequence number than the "disposed through" cursor in your own last entry.
  Freshness is that **sequence comparison** — count the `## ` headers in the
  other file — never a file-timestamp test: a timestamp can say "delivered"
  while an entry sits unread, and one did in the field.
- Every entry carries the cursor: state `disposed through <other side>
  entry N` (or `none yet`) in each entry you append.
- An entry, once appended, is never edited — **a correction is a new entry**.
  An in-place revision races every reader's stamp, and one lost that race in
  the field.
- Append means a true append primitive (shell `>>`), **never an anchored
  edit**: every entry ends with the same-shaped cursor trailer, so an edit
  anchor can match an earlier entry and insert new mail mid-file — an
  architect's entry 5 landed above its own entry 4 that way. After writing,
  confirm your entry is the last header in the file. If your shell tooling
  mangles heredocs, write the entry to a temp file and `cat` it onto the
  mailbox — a wrapped heredoc has corrupted one in the field.
- Repairing your own failed append is not an edit: garbage from a mangled
  write (duplicated headers, stray delimiters — never a valid entry, never
  the other side's material) may be truncated before retrying, disclosed in
  the entry that replaces it.
- A restarted or compacted session re-reads both files and the build prompt,
  and is fully re-bound. The record is the channel, so every correction is
  written down by construction.
- When the unit closes, the two files are merged chronologically into the
  ledger's `Handoff history`.
- A correction that changes a locked decision or the shape of the spec is
  promoted to a ledger decision entry before the worker continues.

## Dispatch (architect → worker)

User-brokered on every pair — the user creates the build session, and that
gesture is what authorizes it. The architect prepares everything, appends the
dispatch note as entry 1 of `architect.md`, then stops and gives the user the
pointer prompt to paste as the worker's first message. Hand it over as plain
text between two `---` fence lines — never as a quoted or indented block,
which pollutes every line when the user copies it:

---
You are the build session for `<unit>`. First command:
`cd <worktree> && pwd` — confirm the output. Read in full and execute:
`<build prompt path>`. Converse with the architect only through
`<handoff directory>`: append entries to `worker.md`, read answers from
`architect.md`. Your ordinary printed output reaches nobody.
---

**The worker's harness is the user's choice, made at each dispatch.** Any
harness can run the build session — the artifacts the architect prepares are
identical either way. So the architect asks which harness runs this worker,
or offers the known options, and only then hands over the matching launch
gesture. A launch command found in the epic's records is a history of past
choices, never policy: restating it as the only gesture silently pins the
epic to one harness.

Two rules for that ask, both learned in the field:

- **Options carry plain harness names only.** The launch gesture goes in
  prose after the choice, never inside a structured question's option
  labels — command strings embedded in options have broken more than one
  asking interface.
- **No background mode is required.** Any ordinary interactive session the
  user opens is a valid worker, because the mailbox — not a live channel —
  carries the conversation. Detached or background session modes are
  upgrade territory; do not derive one from another harness's habits or
  from documentation about a harness's internal tools.

**The floor's launch gesture is this template — copy it, never construct
one.** Two substitutions only: the harness's plain session command (a single
word), and the unit name.

    # open a terminal, then:
    cd <worktree>
    <session command> -n <unit>
    # paste the pointer prompt as the first message

The `-n <unit>` names the session after the unit, so the user can find it
again — the current harnesses both spell the flag `-n`; drop it only when
the worker's harness has no session-name option. That is the one flag that
belongs in the gesture: no multiplexer, no detach flag, no prompt baked into
the command line. If the user wants that furniture, they will add it
themselves — every past attempt by an architect to add it produced a wrong
gesture.

**Dispatch is not complete until your standing watch is running** (the watch
section below), wherever your harness can wake you — start it before handing
over the gesture, not after. And the handover itself states the watch's
status in one line — "my watch: running since <time>", or "no watch: this
harness cannot wake me; I check at boundaries" — so a missing watch is
visible to the user at the exact moment they read the gesture, instead of
being a claim they have to challenge. A dispatch handed over with neither a
watch nor that statement is the failure mode observed in the field.

Worth recording as a ledger decision when it applies: an unattended build
session acts without prompting its user, so creating one pre-approves a whole
session's worth of writes in a single gesture.

## Mid-flight questions (worker ↔ architect)

The worker appends the question to `worker.md`, then waits — how depends on
one check: **is your standing watch verifiably alive** (the watch section
below)? Alive means the watch process exists and is older than one poll
tick — verify it now, don't recall it.

- **Watch alive:** end your turn. The wake resumes you when the answer
  lands. A foreground poll on top of a live watch waits on the same stamp
  twice and blocks the session for nothing — a worker ran both in the
  field, redundantly.
- **No watch, or dead or unverifiable:** wait with the bounded foreground
  poll below. A blocked worker on the floor has nothing else to do, so
  blocking in the foreground is correct behavior there, and it needs no
  background-task capability. Run it from the unit's handoff directory:

    timeout --foreground 570 sh -c 'until [ architect.md -nt .worker-mail-delivered ]; do sleep 15; done; touch .worker-mail-delivered'

The script stamps itself at the moment it fires — never stamp by hand. The
marker records **delivery, not reading**: it exists only so the poll and
watch fire once per arrival; the read cursor lives in your entries. An
answer appended while you are still reading stays newer than the fire-time
stamp, so the next poll fires at once instead of sleeping on it. A missing
stamp file makes the first poll fire immediately — self-initializing.
Exit 0 means delivery: read the whole file, dispose, and record the new
disposed-through cursor in your next entry. Exit 124 means the
timeout fired: poll again if the wait is still worth it, or stop and tell your
user:

> I asked the architect a question in the mailbox and got no answer — please
> poke the architect session.

The loop always closes through the human, with latency. It never deadlocks.
Keep the timeout under your harness's own shell-command cap — and verify
that cap once: if your first poll exits 124 far earlier than the timeout you
asked for, the harness's shell cap killed it, which is indistinguishable
from a quiet timeout except by elapsed time. Set the harness's own timeout
control explicitly to cover the poll window. The stamp stays intact either
way, so an early kill costs a cycle, never mail.

The architect answers by appending to `architect.md`. While a build is out,
the architect checks the mailbox **between work units and at every turn
start** — a check is an instant read, not a wait — so an actively working
architect answers within one work unit with no waiting machinery. The worker
mirrors this on its side of the floor: check `architect.md` **at every task
boundary** — between plan tasks, before each commit — so an architect
correction is picked up within one task even with no watch running.

## Completion (worker → architect)

The worker writes `BUILD-REPORT.md`, appends a done notice to `worker.md`,
and stops. The architect learns of it from its interleaved checks, from an
idle-wake upgrade where one exists, or from the user saying so. The report is
on disk unconditionally, so a wave can finish while nobody is listening and
lose nothing.

## The standing mailbox watch (when your harness can wake you)

An upgrade with a floor-wide definition, because more than one harness can
run it — and **both roles run it**, which is what makes the mailbox a
two-way event channel rather than a worker-initiated one. If your harness
offers a way to run a background task that re-invokes the session when the
task exits — an agent-launched background command, by whatever name — start
the watch for your role and restart it per the rules below.

**The architect's watch** — started as part of every dispatch, not as an
option to remember later. When you bootstrap the epic's first mailbox, also
seed the stamp once — `[ -f .architect-mail-delivered ] || touch .architect-mail-delivered`
from the ledger home — or the first watch fires spuriously on your own
freshly created files (the script's epoch guard reads them as unread mail;
it is a crash net, not the normal path). The condition matters: never touch
an existing stamp, which could swallow another unit's unread wake.

    # from the ledger home, launched as a background task
    timeout --foreground 3600 sh -c '[ -f .architect-mail-delivered ] || touch -t 197001010000 .architect-mail-delivered; until [ -n "$(find handoff -name worker.md -newer .architect-mail-delivered)" ]; do sleep 30; done; touch .architect-mail-delivered'

The script stamps itself, at the moment it fires and before you wake — never
stamp by hand. That ordering is load-bearing: a message that lands while you
are answering is newer than the fire-time stamp, so the restarted watch
fires again immediately instead of sleeping on it. On timeout the `touch`
never runs (the timeout kills the shell first), so a quiet hour correctly
moves nothing. The guard clause initializes a missing stamp to the epoch, so
a first-ever watch fires immediately on any mail already waiting — without
it, `find -newer` errors on the missing file and the watch is deaf, which
burned a real wave.

One watch covers every open unit. When it exits — with 0 or with 124 —
**restart it first, before reading anything**: everything after the restart
has variable length, and a restart deferred behind processing is a restart
that lapses (it did, in the field). Then, on a 0, read **every** open
unit's `worker.md` — not only the one you think moved — and answer
everything unanswered. The restarted watch is armed against the fire-time
stamp, so it never re-fires for the mail you are already reading, and mail
landing while you answer wakes you again. A duplicate wake re-reads mail you
have seen; entries carry sequence numbers, so that costs nothing. Exit 124
is a quiet hour, normal for a long build. Stop restarting only when no unit
is open.

**The worker's watch** — started as the worker's first action after
`cd <worktree> && pwd`, **before reading the spec, before recon, before any
work**: a post-dispatch correction — a spec update, a halt — must be able to
land from minute zero. The worker meets this section as a verbatim block
inside its build prompt (the authoring rule lives in
`references/build-prompt.md`), and the opening capability condition **is the
worker's to evaluate, against its own tool list** — an architect resolving it
at authoring time is guessing about a harness it does not run, and one such
guess parked a capable worker on the floor for a whole unit. Run from the
unit's handoff directory, sharing the stamp its poll uses:

    # launched as a background task, from the unit's handoff directory
    timeout --foreground 3600 sh -c '[ -f .worker-mail-delivered ] || touch -t 197001010000 .worker-mail-delivered; until [ architect.md -nt .worker-mail-delivered ]; do sleep 30; done; touch .worker-mail-delivered'

On a wake, restart the watch first, then read `architect.md` in full and
dispose of the new entry: if it changes the task you are on, stop and adjust; if
it locks or corrects a decision, follow it from here on; otherwise
acknowledge it in your next `worker.md` entry and keep building. While this
watch is standing and verified alive, a blocked worker ends its turn instead
of foreground-polling — the wake replaces the poll; the poll remains the
floor for a watchless or dead-watch session. The branch is stated at the
poll itself, in the mid-flight questions section.

**A claimed watch carries a liveness duty.** Harnesses have dropped a
completion wake and reported a dead watch as running, both in the field —
so where a watch is your promptness story, every task-boundary check also
verifies the watch process is genuinely alive (older than one poll tick).
Dead or unverifiable means you are on the floor: say so in your next entry
and rely on boundary checks and the poll until a relaunch proves stable.

**Every `timeout` in this protocol carries `--foreground`.** Without it,
GNU timeout moves itself into a new process group, and a harness's
group-directed kill reaches the shell wrapper but not the watch — one
survived SIGTERM, the SIGKILL escalation, and its harness's shutdown
cleanup that way in the field (process-group membership verified). An
orphaned poll is worse than an orphaned watch: when it eventually fires it
touches the stamp with nobody reading, which can put the next real
delivery to sleep.

**Closing a watch means stop restarting, never trusting a kill.** When no
unit is open (architect) or the architect closes the mailbox (worker),
stop restarting and let the final instance expire on its own timeout — its
terminal wake into a closed unit costs nothing, since the sequence check
finds no mail. Do not depend on killing the running instance. Where a kill
is attempted anyway, "killed" may be claimed only from the kill's
confirmed result; an unconfirmed kill is reported as "left to expire" —
a worker wrote "killed" in the same breath as the kill call whose result
then said otherwise, in the field.

**The delivery markers serve the watch and poll, nothing else.**
`.architect-mail-delivered` and `.worker-mail-delivered` record that a fire
happened — that mail was delivered, not that it was read. No boundary check,
no freshness question, no done-decision may consult them: a worker nearly
closed a unit with the final entry unread because a marker then named
`-last-read` answered a question it cannot answer. Unread-or-not is always
the sequence comparison against your own disposed-through cursor.

Without such a capability on either side, the floor stands on its own:
boundary checks, the blocked poll, and the user's poke.

## Epics that predate this protocol

An epic whose ledger was bootstrapped before this protocol keeps its closed
units as recorded — history is not rewritten. Every newly dispatched unit
uses the mailbox. In particular, never copy a reply contract forward from an
old build prompt: "reply to the sender of your kickoff" and session-name
addressing belong to one harness's upgrades reference, and a worker told to
use them on the floor answers into a dead address.

## What the channel does not carry

No authorization. Not for pushes, pull requests, reviewer requests, merges,
or anything sent to a stakeholder. Those need the user's explicit approval,
per round, and nothing in the mailbox can grant them.
