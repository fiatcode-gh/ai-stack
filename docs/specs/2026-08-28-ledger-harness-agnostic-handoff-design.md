# Ledger-driven development: harness-agnostic handoff — design

**Date:** 2026-08-28
**Status:** approved — **experiment**. Field trial decides whether this
graduates; expect revisions after the first real epic runs on it.

## Goal

Make the `ledger-driven-development` skill work with any architect/worker
harness pair — Claude Code to Claude Code, Claude Code to pi, pi to Claude
Code, pi to pi — by making the filesystem the primary communication channel
between the architect session and the build sessions.

## The reframe that makes it possible

The current skill (Claude-only tier, `claude/skills/`) already stores every
durable artifact on disk: the build prompt is canonical ("send the path,
never the prompt"), mid-flight questions are appended to a handoff record,
and the worker mirrors its verification block to `BUILD-REPORT.md` because
"the channel can fail in ways neither side notices." The live
session-to-session message channel carries only three things — dispatch, a
completion ping, and mid-flight questions — and each already has a file twin.

This design promotes the file layer from fallback to protocol, and demotes
live messaging to a per-harness convenience. Two layers:

1. **The floor (the protocol).** What every harness can do: files in a
   mailbox directory, a foreground shell poll for a blocked worker, the user
   relaying between idle sessions. The floor alone completes an epic on any
   of the four pairs.
2. **The upgrades (per-harness conveniences).** Optional mechanisms that
   remove a manual step without changing the files or the rules. The test
   for the layer boundary: remove an upgrade and the epic still finishes
   (the user pokes a session by hand); remove a floor piece and the sessions
   cannot exchange questions and answers at all.

## The mailbox

> **Amendment (2026-08-28, approved during execution):** the mailbox is keyed
> per **unit** (the branch — one build session's channel), not per story.
> Stories bundled into one unit share its mailbox, because they share the
> build session. Read `<story>` below as `<unit>`.

A per-story directory beside the ledger, with one single-writer file per
side. The current design's single shared handoff record has already produced
a real two-writer collision (a duplicated decision number); nobody shares a
write target here.

```
<ledger-home>/handoff/<story>/
  architect.md    # architect writes: dispatch note, answers, corrections
  worker.md       # worker writes: questions, pre-declared deviations,
                  # done / blocked notices
  BUILD-REPORT.md # worker writes once at the end (unchanged from today)
```

Rules:

- Each entry is appended with a sequence number and a timestamp. "New mail"
  means: the other side's file has an entry newer than the last one I read.
- A restarted or compacted session re-reads both files and re-binds. The
  record is the channel, so "corrections get written down" holds by
  construction — there is no undocumented conversation to lose.
- When the story closes, the two files are merged chronologically into the
  ledger's handoff history, replacing today's single handoff record fold.
- A correction that changes a locked decision or the shape of the spec is
  still promoted to a ledger decision entry before the worker continues,
  exactly as today.

## The three legs of the conversation

> **Amendment (2026-08-31, eighteenth, after probe 7's close-out):** watch
> state is claimed ahead of evidence in both directions, and kills do not
> work. (1) The liveness duty (fourteenth amendment) never reached the
> worker — the build-prompt copy-list did not name it, so boundary checks
> counted mailbox entries and never verified the watch process; the
> copy-list now names the boundary liveness duty. (2) The worker wrote
> "killed" in the same message as the bg_kill call, whose result then said
> "did not exit within 4s" — and the harness's own shutdown cleanup failed
> on the same task. Root cause found and verified by process-group
> inspection: GNU timeout without `--foreground` moves itself into a new
> process group, so the harness's group-directed SIGTERM/SIGKILL reaches
> the shell wrapper and orphans the watch. Three fixes: every protocol
> `timeout` (both watches, the poll) now carries `--foreground`, so group
> kills reach the whole chain; closing a watch means stop restarting and
> let the final instance expire, never trusting a kill; and a kill claim
> needs the kill's confirmed result — unconfirmed is "left to expire". An
> orphaned poll was the sharpest risk: firing with nobody reading, it
> touches the stamp and can put the next real delivery to sleep.

> **Amendment (2026-08-31, seventeenth, mid-probe 7, user-spotted):** the
> worker started its watch correctly — the fifteenth and sixteenth
> amendments both held — then, blocked on a question, ran the bounded
> foreground poll on top of the live watch. Cause: the blocked-wait
> instruction states the poll unconditionally in the protocol's mid-flight
> section and therefore in the copied prompt text, while the
> end-turn-under-watch clause sat in the watch section's tail as a
> permission ("may simply end its turn"). Third instance of the
> modifier-away-from-the-rule class. Fix: the blocked-wait is now a branch
> stated at the poll itself — watch verifiably alive → append the question
> and end the turn, the wake resumes you; no watch, or dead or
> unverifiable → the bounded poll, which remains the floor — and the
> build-prompt copy-list names the branch. Benign in the field: both waits
> arm the same stamp, so the redundancy cost a blocked turn, never mail.
> Skill text edited while probe 7's sessions were live, at the user's
> direction — running sessions hold their loaded text, so the probe's
> attribution is unaffected unless a session reloads.

> **Amendment (2026-08-31, sixteenth, pre-probe-7 sweep — no new field
> defect):** two hardenings of the build-prompt authoring rule, both the
> fifteenth amendment's class (an under-specified copy-list), both visible
> as near-misses in probe 6's artifacts. (1) The verbatim copy-list now
> names the clock-sourced timestamp rule and the true-append rule with its
> confirm-last-header check and repair sanction — probe 6's architect
> carried them only by copying generously, and a list that omits them
> invites a prompt that silently drops amendments 12 and 14 for its worker.
> (2) The watch block must be placed before the spec section: the block
> orders itself started before the spec is read, and probe 6's architect
> placed the mailbox section tenth of thirteen — harmless only because that
> worker read the prompt in full before executing, which is not a property
> of every model. Sweep also re-confirmed: the spurious first poll stays
> ruled as designed, and no architect-decides-capability phrasing survives
> anywhere in the skill.

> **Amendment (2026-08-31, fifteenth, after probe 6 — hypa-free pi worker,
> stopped early on the defect):** the worker ran the whole wait on the
> bounded foreground poll and never started a watch — because its build
> prompt told it to: the architect had written "I do not have a
> background-watch upgrade for this dispatch (pi has no documented
> equivalent in this skill's harness-upgrades reference)". Root cause: the
> build-prompt authoring rule gated the watch-block copy on an
> architect-side condition ("when the worker's harness offers agent-launched
> background tasks") that the architect cannot evaluate — harness-upgrades.md
> describes the architect's own harness, and the worker's absence from it is
> not evidence about the worker. The same session had verified hours earlier
> that hypa-free pi delivers the idle wake. Fix: the watch block is copied
> into every build prompt unconditionally, capability condition included,
> and the condition is the worker's to evaluate against its own tool list at
> kickoff — mirroring the dispatch rule that already bans deriving a launch
> gesture from another harness's documentation. The worker's spurious first
> poll (missing stamp, `-nt` true) is not a defect: the poll is documented
> self-initializing, and the sequence-cursor discipline absorbed it exactly
> as designed.

> **Amendment (2026-08-31, fourteenth, after probe 5):** the protocol layer
> held; the substrate lied. pi/hypa dropped a fired watch's completion wake
> (worker built on unaware until the user poked) and reported a
> dead-in-milliseconds relaunch as running. Three floor rules: (1) a claimed
> watch carries a liveness duty — boundary checks verify the process is
> alive, and dead-or-unverifiable demotes you to the floor, said aloud;
> (2) entry timestamps come from the clock, never typed from memory —
> hand-typed stamps drifted minutes and inverted the file's apparent order;
> (3) heredoc-mangling shells get the temp-file append pattern, and
> repairing your own failed append (never-valid garbage, never the other
> side's material) is sanctioned as not-an-edit, disclosed in the replacing
> entry.

> **Amendment (2026-08-31, thirteenth, after probe 4's user poke):** the
> Claude architect dispatched without starting its watch and claimed "I'll be
> watching" with no mechanism — caught only by the user asking. Root cause:
> the start-at-dispatch rule lived in the watch section, after the dispatch
> path a reader actually walks, and the Claude overlay's watch step sits in
> the live-dispatch handshake probe 4 did not use. Fix in the dispatch path
> itself: dispatch is not complete until the watch is running, and the
> gesture handover states the watch's status in one line, so absence is
> visible rather than challengeable.

> **Amendment (2026-08-31, twelfth, after comm probe 4 — the last pair,
> Claude architect + pi worker):** two field facts. (1) The architect
> "appended" an entry with an anchored edit; the anchor — the cursor trailer
> every entry now ends with — matched an earlier entry and inserted entry 5
> above entry 4. Appends must use a true append primitive, never an anchored
> edit, and the writer confirms its entry landed last. (2) pi's effective
> shell cap (the hypa shim's 30-second default) killed the 570-second poll
> with exit 124 — indistinguishable from a quiet timeout except by elapsed
> time; the poll doc now says to verify the cap once and set the harness's
> timeout control explicitly. The stamp survived the kill, confirming an
> early kill costs a cycle, never mail. Cursor discipline ran clean on both
> harnesses on its first outing.

> **Amendment (2026-08-30, eleventh, after comm probe 3 — the cross-harness
> probe, pi architect + Claude Code worker):** the worker exposed a semantic
> flaw: the watch's fire-time stamp marks mail *delivered*, but its name
> (`-last-read`) and the floor's mtime boundary check treated it as *read* —
> a delivered-but-unread final entry passed "no new mail" and was caught only
> by the worker's own entry counting. Fix: the stamps are renamed
> `-mail-delivered` and demoted to watch/poll dedup only; the read cursor
> moves into the record — every entry states "disposed through <other side>
> entry N", and freshness at any boundary is a sequence comparison against
> that cursor, never a timestamp. Both probes' workers had already converged
> on entry counting as their real authority; the amendment adopts it.

> **Amendment (2026-08-30, tenth, after comm probe 2):** probe 2 passed every
> ninth-amendment behavior verbatim on both sides — watch-first kickoff,
> restart-first wakes, coalesced burst delivery (two entries, one wake),
> unsolicited mid-build push received and disposed, append-only corrections,
> bidirectional adversarial verification (the worker corrected the
> architect's own wrong claim; verified and conceded). One defect: the
> epoch guard makes the epic's very first watch fire spuriously on the
> architect's own freshly bootstrapped mailbox files. Fix: seed the stamp
> once at first-mailbox bootstrap, conditionally (`[ -f ] || touch`), never
> touching an existing stamp — the epoch guard stays as a crash net.

> **Amendment (2026-08-30, ninth, after the comm probe):** three rules from
> the probe's two defects. (1) Restart-first: every wake — fire or timeout —
> restarts the watch before reading anything; the probe's worker deferred the
> restart behind processing and it lapsed. (2) Watch-first kickoff: the
> worker arms its watch immediately after `cd && pwd`, before spec, recon, or
> work, so a post-dispatch correction lands from minute zero. (3) Mailbox
> entries are append-only — a correction is a new entry; the probe's
> architect revised an entry in place on a "their wake hasn't consumed it"
> assumption that was already false, and only the worker's stamp-vs-mtime
> diligence caught the divergence.

> **Amendment (2026-08-30, eighth, approved):** the channel was worker-
> initiated only — an architect-initiated mid-build correction had no
> delivery path except the user (trial 8's ratification entry sat unread).
> Two-way now: the floor gains the worker's mirror of the interleaved check
> (read architect.md at every task boundary), and the standing watch section
> covers both roles — the worker runs a guarded self-stamping watch on
> architect.md sharing its poll stamp, with a wake-disposition rule
> (adjust / follow / acknowledge) and "end the turn instead of
> foreground-polling while the watch stands". The build prompt must carry
> the worker's watch and boundary-check rules alongside the poll.

> **Amendment (2026-08-30, seventh, after field trial 8 — the first full
> two-session wave):** the sixth amendment's watch went deaf in the field:
> removing the setup `touch` assumed "missing stamp fires at once", which is
> true for the worker's `-nt` test but false for the architect's
> `find -newer`, which errors on a missing reference file and matches
> nothing. The watch script now self-initializes a missing stamp to the
> epoch inside the script, so a first-ever watch fires immediately on mail
> already waiting. Both the bug and the fix were reproduced empirically this
> time, including the previously untested missing-stamp path; the worker-side
> self-init claim was also verified true rather than assumed.

> **Amendment (2026-08-30, sixth, after field trial 7):** the watch and poll
> loops had a stamp-after-read race — a message landing while the reader was
> answering got an mtime older than the hand stamp, so the restarted watch
> slept on it (latency, never loss: the mailbox is append-only and the floor
> re-reads whole files). Fix: both scripts stamp themselves at fire time
> (`…done; touch <stamp>`), before the model wakes — no hand stamping, no
> ordering for a model to get wrong; a timeout kills the shell before the
> touch, so quiet hours move nothing. Duplicate wakes replace missed wakes,
> and sequence numbers make duplicates free. The wake handler also reads
> every open unit's worker.md, not just the one that moved, keeping the
> single global stamp sound.

> **Amendment (2026-08-30, fifth, after field trial 6):** the gesture
> template held (no tmux), but three refinements from the trial: (1) the
> pointer prompt is handed over as plain text between `---` fences — the
> blockquote presentation polluted every copied line; (2) the session-name
> flag returns to the template as the one sanctioned flag (`-n <unit>`,
> spelled the same on both current harnesses) — banning it with the tmux
> furniture was an overcorrection; (3) the standing mailbox watch moves into
> the protocol as a floor-wide-defined upgrade, because it was previously
> discoverable only in the Claude overlay and a pi architect never started
> it.

> **Amendment (2026-08-30, fourth, after field trial 5):** the third
> amendment's negative rule ("no background mode is required") did not hold —
> at gesture-construction time the architect re-derived a detached tmux
> launch from the harness's own docs, because a negative rule loses to the
> drive to hand the user something concrete. Third launch-gesture failure, so
> wording stopped being the lever: the floor now carries a literal
> fill-in-one-word gesture template (terminal, cd worktree, plain session
> command, paste pointer prompt) that the architect copies rather than
> constructs.

> **Amendment (2026-08-29, third, after field trial 4):** two dispatch-time
> findings. (1) The architect embedded launch-command strings in the
> structured harness question's options; the worker-harness ask rendered
> broken (a model-level carriage-return emission triggered by command-flag
> token soup), while plain-text questions worked. The floor now requires
> plain harness names as options, gesture in prose after the choice. (2) With
> no floor statement about session modes, the architect derived a detached
> tmux launch for a pi worker from unrelated harness documentation. The floor
> now states no background mode is required — any ordinary interactive
> session the user opens is a valid worker.

> **Amendment (2026-08-29, second, after field trial 2):** trial 2 proved the
> first amendment unreachable: the architect session read `build-prompt.md`
> but never followed its pointer into `handoff-protocol.md`, used the previous
> unit's prompt on disk as the channel template, and shipped the retired
> launch ritual again. Per the skill's own "a pointer is not enough" doctrine,
> the load-bearing dispatch rules are restated in the files trials prove are
> always read: the harness question moves into the SKILL.md phase-5 row, and
> `build-prompt.md` gains a rule that an old unit's prompt is never the
> template for the channel, plus a restated three-step dispatch checklist.

> **Amendment (2026-08-29, approved after field trial 1):** a pi architect
> resuming a pre-protocol epic reproduced the recorded launch ritual and
> offered only a Claude build session — the floor never said the worker's
> harness is a choice. Two additions: (1) the worker's harness is the user's
> choice, made at each dispatch — the architect offers the gesture per
> harness and never prescribes one from the epic's records; (2) migration:
> an epic whose ledger predates the protocol keeps closed units as recorded,
> but every newly dispatched unit uses the mailbox, and legacy live-channel
> reply contracts must not be copied forward from old build prompts.

### Dispatch (architect → worker)

User-brokered in every pair, which is already the authorization story: the
user creates the worker session, and that gesture grants its permissions.
The pointer prompt the user pastes as the worker's first message names two
paths:

> You are the build session for `<STORY>`. Read in full and execute:
> `<build prompt path>`. Converse with the architect through
> `<handoff directory>`: append to `worker.md`, read answers from
> `architect.md`. Your ordinary printed output reaches nobody.

The architect also appends the dispatch note to `architect.md`, so the
mailbox is complete from the first message.

### Mid-flight questions (worker ↔ architect)

- The worker appends the question to `worker.md`, then waits with a
  **bounded foreground shell poll** — one shell command that sleeps in a
  loop until `architect.md` gains a newer entry or a timeout expires. A
  blocked worker has nothing else to do, so foreground blocking is correct
  behavior, and it needs no background-task capability. The exact poll
  command is given verbatim in the build prompt; the timeout must sit under
  the harness shell tool's own command cap (Claude Code: 10 minutes; pi's
  cap to be confirmed in the field trial).
- On timeout the worker stops and tells its user: "I asked the architect a
  question in the mailbox and got no answer — please poke the architect
  session." The loop always closes through the human with latency; it never
  deadlocks.
- The architect answers by appending to `architect.md`. While a build is
  out, the architect checks the mailbox **between work units and at every
  turn start** — a check is an instant read, not a wait — so an actively
  working architect answers within one work unit without any waiting
  machinery.

### Completion (worker → architect)

The worker writes `BUILD-REPORT.md`, appends a done notice to `worker.md`,
and stops. The architect learns of it by the same interleaved checks, by an
idle-wake upgrade where one exists, or by the user saying so.

## Per-harness upgrades

Documented in one short section of the protocol reference, phrased
abstractly ("if your harness can run a background command that re-invokes
you when it exits, start a mailbox watch"), with concrete mechanisms named
in harness-bound documentation:

- **Claude Code:** background shell watch on the mailbox wakes an idle
  architect; the existing named-session handshake (background session named
  after the branch, message tool, `[ref]` addressing, the mandatory
  background-mode trap) remains available for Claude-to-Claude dispatch and
  replies. These live in a Claude-tier reference, not in the shared skill.
- **pi:** the `pi-background-tasks` extension (npm) claims an automatic
  follow-up wake when an agent-launched background task finishes, which
  would give a pi architect the same idle-wake. **This claim is unverified**
  — it is recorded as the candidate mechanism and must be checked against
  the real extension during the first field trial (start a short background
  sleep, walk away, observe whether the session wakes). Until verified, pi
  sessions rely on interleaved checks and user relay.

Explicitly rejected: any broker daemon, message queue, or other stateful
intermediary. The method exists because sessions and channels die and files
survive; a broker reintroduces the failure mode the ledger was designed
against, and nothing in a single-user setup needs it.

## Repository restructure

- The skill moves from `claude/skills/ledger-driven-development/` to
  `shared/skills/ledger-driven-development/`: the loop, the ledger skeleton,
  recon-and-spec, the verification doctrine, and the build-prompt reference
  rewritten around the mailbox protocol (a new or absorbed
  `handoff-protocol` reference). Wording becomes harness-neutral so
  `tests/skills-content-guard.test.mjs` passes — the guard bans the literal
  string "Claude Code", backticked tool names, and the `weft:` prefix, which
  light rewording handles.
- The Claude plugin keeps a small **harness-bound reference** carrying the
  Claude-only upgrades (named-session handshake, background-mode trap,
  background watch), with the `harness-bound:` justification
  `tests/tier-boundary.test.mjs` requires. The plugin composes the shared
  skill the same way the flow plugin does: symlinks into `shared/skills/`
  plus the extra reference.
- pi needs nothing built: it discovers `shared/skills/` in place through the
  `skills` array in its settings. The pi upgrade is an install note, not
  code.
- The `HARNESS-BOUND` marker file for the old location is removed; whatever
  residue is genuinely Claude-only stays under `claude/` with its
  justification.

## Error handling

- **Lost or silent channel:** impossible to lose silently — the mailbox is
  the channel, and `BUILD-REPORT.md` is still written unconditionally, so
  the architect reads results off disk even if no notice was ever seen.
- **Worker poll timeout:** degrade to user relay, never hang (see above).
- **Session death or compaction on either side:** re-read the story's two
  mailbox files and the build prompt; everything needed to re-bind is on
  disk.
- **Write collision:** prevented structurally — one writer per file.

## Testing

- Existing structural suites must pass after the move:
  `skills-content-guard` (shared content stays harness-neutral),
  `tier-boundary` (the Claude-tier reference carries its justification),
  and any completeness test the Claude plugin wiring touches.
- Behavioral validation is a **field trial**, per the house doctrine for
  skills: run one real epic on the file protocol (first pair of
  convenience: Claude architect + pi worker exercises the floor hardest),
  mark stable after two or three clean uses. The pi background-wake claim
  and pi's shell timeout cap are verified inside that trial, not before.

## Cut from this version

- pi notify or mailbox extensions of our own — no code on the pi side.
- Immediate validation of `pi-background-tasks` — deferred into the trial.
- Any broker, queue, socket, or daemon — rejected outright, not deferred.
- Changes to the ledger skeleton, recon, spec, or verification doctrine
  content beyond neutral rewording and the handoff replacement.
