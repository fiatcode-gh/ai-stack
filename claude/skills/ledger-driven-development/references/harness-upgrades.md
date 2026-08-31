# Harness upgrades — Claude Code

Optional conveniences Claude Code adds on top of the file mailbox protocol
(`references/handoff-protocol.md`). Every rule there still applies. In
particular the mailbox files are still written — the dispatch note, every
answer — so the record stays complete even when a live channel also carries
the message. The mailbox is the record; the live message is the doorbell.

## Live dispatch: the named-session handshake

**The session's name is the branch name.** That is the whole binding
mechanism; there is no token.

1. Once the user has chosen Claude Code for this worker (the harness choice
   is per dispatch — see the protocol), the architect prepares the worktree,
   spec, build prompt and mailbox, then stops and tells the user the exact
   command to run:

       cd <worktree> && claude -n <branch> --bg

2. The user runs it and says go. **Only the user does this** — creation is
   authorization, exactly as in the floor protocol.
3. The architect lists peer sessions, finds the row whose name is the branch,
   and sends it the same pointer prompt the user would otherwise paste.
4. The architect starts the standing mailbox watch (below). Starting it is
   part of the dispatch, not an option to remember later.

**Address it as `name [ref]`, not the bare name.** A first cross-session send
to a bare name is refused with a confirmation prompt naming the ref — read the
ref off the listing and re-send. This is a guard against hitting the wrong
session, not a bug to work around.

🔴 **`--bg` is mandatory, not a preference.** An interactive session holds an
incoming cross-session message behind an approval gate, **and that gate
expires** — the dispatch is silently dropped and both sides wait on each
other. Measured in the field: it burned a real handoff. Do not offer
interactive as an alternative for build sessions.

To watch a background session, use `claude logs <id>` — read-only. Attaching
converts it to interactive; don't.

## Live replies from the worker

A Claude Code worker may message the architect session directly (the recipient
is the sender of its dispatch) *in addition to* appending to `worker.md` —
never instead of it. The floor's pointer prompt says to converse *only*
through the handoff directory, so when dispatching live, append one clause to
it: "You may also message me directly in reply — the mailbox stays the
record." Without that clause an obedient worker never replies live.

## Idle wake: the standing mailbox watch

While any unit is open, a background shell watch is standing, so an idle
architect wakes when mail arrives instead of relying only on interleaved
checks or the user. One watch covers every open unit — watch the `handoff/`
tree, not one file per worker:

    # Bash tool with run_in_background: true, from the ledger home
    timeout --foreground 3600 sh -c '[ -f .architect-mail-delivered ] || touch -t 197001010000 .architect-mail-delivered; until [ -n "$(find handoff -name worker.md -newer .architect-mail-delivered)" ]; do sleep 30; done; touch .architect-mail-delivered'

The script stamps itself when it fires, before the wake — never stamp by
hand (a hand stamp after reading silently swallows any message that landed
while you were answering; the fire-time stamp turns it into an immediate
re-fire instead). When the command exits, the harness re-invokes the
session: **restart the watch first, before reading anything**, then read
**every** open unit's `worker.md` and answer everything unanswered. Exit 124
is a quiet hour, which is normal for a long build — same rule, restart
first. **The restart rule is the
whole practice**: a watch that silently expired is worse than none, because
the architect believes it is covered. Stop restarting only when no unit is
open. While the architect is actively working the watch is redundant, and
that is fine — its value is entirely the idle window.

A Claude Code **worker** runs the protocol's worker-side watch the same way
(Bash tool, `run_in_background: true`, from its unit's handoff directory) —
the script and the wake-disposition rules are in
`references/handoff-protocol.md`.
