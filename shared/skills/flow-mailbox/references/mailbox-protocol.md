# The file mailbox protocol

How a dispatcher session and a worker session talk. Both sides follow this
protocol, and it is the same on every pair of harnesses, because its only
transport is the filesystem.

## Two layers: the floor and the upgrades

- **The floor** is this protocol: mailbox files, a bounded foreground poll for
  a blocked worker, the user relaying between idle sessions. The floor alone
  completes a project on any pair of harnesses.
- **An upgrade** is an optional convenience one harness offers — live dispatch
  to a named session, a background watch that wakes an idle session when mail
  arrives. Upgrades remove a manual step; they never change the files or the
  rules — and each session evaluates its own harness's capabilities against
  its own tool list.

The boundary test: remove an upgrade and the work still finishes — the user
pokes a session by hand where it would have woken itself. Remove a floor piece
and the sessions can no longer exchange questions and answers at all.

Rejected outright, not deferred: any broker daemon, message queue, socket, or
other stateful intermediary. This method exists because sessions and channels
die and files survive; a broker reintroduces the failure this protocol was
designed against.

## The shipped tool

`scripts/mailbox` in this skill directory performs every write-side mechanic
below: the sequence count, the clock stamp, the cursor trailer, the true
append with its last-header check, the sequence-comparison freshness test,
and the self-stamping bounded poll and watch. **Use it wherever it is
reachable.** The prose that follows is the wire format the tool writes —
follow it by hand only where the tool is not reachable.

The tool is **not on `PATH`**, so resolve its absolute path once, before your
first entry, and keep it for the session: it sits at `scripts/mailbox` inside
this skill's own directory, wherever your harness loads this skill from. Run
it once with no arguments to confirm the path — it prints its usage (and
exits 2, by design). Written `mailbox` below; substitute the path you
resolved.

    mailbox init   --home <mailbox home>
    mailbox append --as dispatcher|worker --dir <channel>
                   --disposed-through <N|none> [--file <path>]
    mailbox check  --as dispatcher|worker --dir <channel>
    mailbox wait   --as worker --dir <channel>
    mailbox watch  --as dispatcher --home <mailbox home>
    mailbox watch  --as worker --dir <channel>

Exit codes: 0 ok or mail delivered, 1 no new mail, 2 refused, 124 timeout.
`append` reads the body from standard input or `--file`. `wait` and `watch`
carry `--foreground` themselves and refuse a `timeout` that does not support
it; `--timeout <seconds>` moves their window.

It refuses rather than repairs — it never touches the other side's file,
never edits an entry, never deletes. A refusal (exit 2) means nothing
landed: fix the input and retry, and never work around it by hand.

**The dispatcher states the tool's absolute path in the dispatch note**, in
entry 1, because the worker reads the prompt and the mailbox, not this
reference. A worker handed no path resolves its own.

## The mailbox

One directory per channel — one worker session's mailbox — under the
mailbox home the dispatching skill names, with one single-writer file per
side. Nobody shares a write target — a
shared record has already produced a real two-writer collision once. When one
worker session carries several tasks they share its channel.

    <mailbox home>/<channel>/
      dispatcher.md   # dispatcher writes: dispatch note, answers, corrections
      worker.md       # worker writes: questions, pre-declared deviations,
                      # done and blocked notices
      REPORT.md       # worker writes once, at the end

Entry format, appended to the bottom of the writer's own file:

    ## <seq> — <dispatcher|worker> — <ISO timestamp>
    <body>

Take the timestamp from the clock (`date -Is`), never type it from memory —
hand-typed stamps have drifted minutes in the field, and the close-out fold
sorts by them.

`mailbox append --as <side> --dir <channel> --disposed-through <N|none>`
writes exactly that shape — header, clock stamp, body, cursor trailer, true
append, last-header check — and refuses anything the rules below forbid.

- "New mail" means: the other side's file holds an entry with a higher
  sequence number than the "disposed through" cursor in your own last entry.
  Freshness is that **sequence comparison** — count the `## ` headers in the
  other file — never a file-timestamp test: a timestamp can say "delivered"
  while an entry sits unread, and one did in the field. `mailbox check --as
  <side> --dir <channel>` asks exactly this question: exit 0 new mail, exit 1
  none.
- Every entry carries the cursor: state `disposed through <other side>
  entry N` (or `none yet`) in each entry you append.
- No body line may be shaped like an entry header — quoting another entry's
  `## ` header verbatim corrupts the sequence count, and the format has no
  escape. Indent the quoted header by one space and it is prose again; the
  shipped tool refuses such a body before anything lands.
- An entry, once appended, is never edited — **a correction is a new entry**.
  An in-place revision races every reader's stamp, and one lost that race in
  the field.
- Append means a true append primitive (shell `>>`), **never an anchored
  edit**: every entry ends with the same-shaped cursor trailer, so an edit
  anchor can match an earlier entry and insert new mail mid-file — a
  dispatcher's entry 5 landed above its own entry 4 that way. After writing,
  confirm your entry is the last header in the file. If your shell tooling
  mangles heredocs, write the entry to a temp file and `cat` it onto the
  mailbox — a wrapped heredoc has corrupted one in the field.
- Repairing your own failed append is not an edit: garbage from a mangled
  write (duplicated headers, stray delimiters — never a valid entry, never
  the other side's material) may be truncated before retrying, disclosed in
  the entry that replaces it.
- A restarted or compacted session re-reads both files and the dispatch prompt,
  and is fully re-bound. The record is the channel, so every correction is
  written down by construction.
- When the channel closes, the dispatching skill says where the two files
  are archived.

## Dispatch (dispatcher → worker)

User-brokered on every pair — the user creates the worker session, and that
gesture is what authorizes it. The dispatcher prepares everything, appends the
dispatch note as entry 1 of `dispatcher.md`, then stops and gives the user the
pointer prompt to paste as the worker's first message. Hand it over as plain
text between two `---` fence lines — never as a quoted or indented block,
which pollutes every line when the user copies it:

---
You are the worker session for `<channel>`. First command:
`cd <worktree> && pwd` — confirm the output. Read in full and execute:
`<dispatch prompt path>`. Converse with the dispatcher only through
`<channel directory>`: append entries to `worker.md`, read answers from
`dispatcher.md`. Your ordinary printed output reaches nobody.
---

**The worker's harness is the user's choice, made at each dispatch.** Any
harness can run the worker session — the artifacts the dispatcher prepares are
identical either way. So the dispatcher asks which harness runs this worker,
or offers the known options, and only then hands over the matching launch
gesture. A launch command found in the project's records is a history of past
choices, never policy: restating it as the only gesture silently pins the
project to one harness.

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
word), and the channel name.

    # open a terminal, then:
    cd <worktree>
    <session command> -n <channel>
    # paste the pointer prompt as the first message

The `-n <channel>` names the session after the channel, so the user can find it
again — the current harnesses both spell the flag `-n`; drop it only when
the worker's harness has no session-name option. That is the one flag that
belongs in the gesture: no multiplexer, no detach flag, no prompt baked into
the command line. If the user wants that furniture, they will add it
themselves — every past attempt by a dispatcher to add it produced a wrong
gesture.

**Dispatch is not complete until your standing watch is running** (the watch
section below), wherever your harness can wake you — start it before handing
over the gesture, not after. And the handover itself states the watch's
status in one line — "my watch: running since <time>", or "no watch: this
harness cannot wake me; I check at boundaries" — so a missing watch is
visible to the user at the exact moment they read the gesture, instead of
being a claim they have to challenge. A dispatch handed over with neither a
watch nor that statement is the failure mode observed in the field.

## Mid-flight questions (worker ↔ dispatcher)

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
  background-task capability. `mailbox wait --as worker --dir <channel>` is
  this poll. Without the tool, run the loop by hand from the channel
  directory:

    timeout --foreground 570 sh -c 'until [ dispatcher.md -nt .worker-mail-delivered ]; do sleep 15; done; touch .worker-mail-delivered'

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

> I asked the dispatcher a question in the mailbox and got no answer — please
> poke the dispatcher session.

The loop always closes through the human, with latency. It never deadlocks.
Keep the timeout under your harness's own shell-command cap — and verify
that cap once: if your first poll exits 124 far earlier than the timeout you
asked for, the harness's shell cap killed it, which is indistinguishable
from a quiet timeout except by elapsed time. Set the harness's own timeout
control explicitly to cover the poll window. The stamp stays intact either
way, so an early kill costs a cycle, never mail.

The dispatcher answers by appending to `dispatcher.md`. While a build is out,
the dispatcher checks the mailbox **between tasks and at every turn
start** — a check is an instant read, not a wait — so an actively working
dispatcher answers within one task with no waiting machinery. The worker
mirrors this on its side of the floor: check `dispatcher.md` **at every task
boundary** — between plan tasks, before each commit — so a dispatcher
correction is picked up within one task even with no watch running.

## Completion (worker → dispatcher)

The worker writes `REPORT.md`, appends a done notice to `worker.md`,
and stops. The dispatcher learns of it from its interleaved checks, from an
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

**The dispatcher's watch** — started as part of every dispatch, not as an
option to remember later. When you bootstrap the first mailbox, also
seed the stamp once — `[ -f .dispatcher-mail-delivered ] || touch .dispatcher-mail-delivered`
from the mailbox home — or the first watch fires spuriously on your own
freshly created files (the script's epoch guard reads them as unread mail;
it is a crash net, not the normal path). The condition matters: never touch
an existing stamp, which could swallow another channel's unread wake.

    # from the mailbox home, launched as a background task
    timeout --foreground 3600 sh -c '[ -f .dispatcher-mail-delivered ] || touch -t 197001010000 .dispatcher-mail-delivered; until [ -n "$(find . -name worker.md -newer .dispatcher-mail-delivered)" ]; do sleep 30; done; touch .dispatcher-mail-delivered'

`mailbox watch --as dispatcher --home <mailbox home>` runs this block, stamp
guard included, and `mailbox init --home <mailbox home>` is the bootstrap
above — the home created and the stamp seeded under the same condition.
Launch the watch as your harness's background task either way.

The script stamps itself, at the moment it fires and before you wake — never
stamp by hand. That ordering is load-bearing: a message that lands while you
are answering is newer than the fire-time stamp, so the restarted watch
fires again immediately instead of sleeping on it. On timeout the `touch`
never runs (the timeout kills the shell first), so a quiet hour correctly
moves nothing. The guard clause initializes a missing stamp to the epoch, so
a first-ever watch fires immediately on any mail already waiting — without
it, `find -newer` errors on the missing file and the watch is deaf, which
burned a real wave.

One watch covers every open channel. When it exits — with 0 or with 124 —
**restart it first, before reading anything**: everything after the restart
has variable length, and a restart deferred behind processing is a restart
that lapses (it did, in the field). Then, on a 0, read **every** open
channel's `worker.md` — not only the one you think moved — and answer
everything unanswered. The restarted watch is armed against the fire-time
stamp, so it never re-fires for the mail you are already reading, and mail
landing while you answer wakes you again. A duplicate wake re-reads mail you
have seen; entries carry sequence numbers, so that costs nothing. Exit 124
is a quiet hour, normal for a long build. Stop restarting only when no channel
is open.

**The worker's watch** — started as the worker's first action after
`cd <worktree> && pwd`, **before reading the spec, before recon, before any
work**: a post-dispatch correction — a spec update, a halt — must be able to
land from minute zero. The worker meets this section as a verbatim block
inside its dispatch prompt (a dispatching skill may
restate it as a prompt-authoring rule), and the opening capability condition **is the
worker's to evaluate, against its own tool list** — a dispatcher resolving it
at authoring time is guessing about a harness it does not run, and one such
guess parked a capable worker on the floor for a whole channel. Run from the
channel directory, sharing the stamp its poll uses:

    # launched as a background task, from the channel directory
    timeout --foreground 3600 sh -c '[ -f .worker-mail-delivered ] || touch -t 197001010000 .worker-mail-delivered; until [ dispatcher.md -nt .worker-mail-delivered ]; do sleep 30; done; touch .worker-mail-delivered'

`mailbox watch --as worker --dir <channel>` runs this block.

On a wake, restart the watch first, then read `dispatcher.md` in full and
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
channel is open (dispatcher) or the dispatcher closes the mailbox (worker),
stop restarting and let the final instance expire on its own timeout — its
terminal wake into a closed channel costs nothing, since the sequence check
finds no mail. Do not depend on killing the running instance. Where a kill
is attempted anyway, "killed" may be claimed only from the kill's
confirmed result; an unconfirmed kill is reported as "left to expire" —
a worker wrote "killed" in the same breath as the kill call whose result
then said otherwise, in the field.

**The delivery markers serve the watch and poll, nothing else.**
`.dispatcher-mail-delivered` and `.worker-mail-delivered` record that a fire
happened — that mail was delivered, not that it was read. No boundary check,
no freshness question, no done-decision may consult them: a worker nearly
closed a channel with the final entry unread because a marker then named
`-last-read` answered a question it cannot answer. Unread-or-not is always
the sequence comparison against your own disposed-through cursor.

Without such a capability on either side, the floor stands on its own:
boundary checks, the blocked poll, and the user's poke.

## What the channel does not carry

No authorization. Not for pushes, pull requests, reviewer requests, merges,
or anything sent to a stakeholder. Those need the user's explicit approval,
per round, and nothing in the mailbox can grant them.
