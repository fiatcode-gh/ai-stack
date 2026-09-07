# The build prompt and the handoff

Phase 5. The prompt is the highest-value artifact in the method: it is the only
thing the build session reads before it starts writing code.

## The prompt

Every build prompt carries these sections. The order works; keep it.

🔴 **A previous unit's prompt is not the template for the channel.** Use an
old prompt as a format example only for its project-shaped sections — traps,
mutation table, verification block. Its dispatch and reply sections may
predate the mailbox protocol and carry a dead reply contract, and copying
them forward is exactly how a retired ritual propagates into new units. The
channel text comes from the flow-mailbox skill's
`references/mailbox-protocol.md` — read it in full before writing the prompt.

1. **The worktree path.** The worktree is **already created — do NOT create
   it**, and **never remove it**: the directory belongs to the user. Ask the
   user for the path before writing the prompt.

2. **The working-directory hazard.** A fresh session's shell does not reliably
   inherit the intended directory, and sibling worktrees may be on disk. Require
   `cd <worktree> && pwd` as the **first command, with its output confirmed**,
   then prefer git invocations that name the repository path explicitly. Name any
   sibling worktree that must not be touched. A commit landing in the parent
   repository is a real failure mode, not a hypothetical.

3. **The spec — and the path style depends on the epic's mode.** Check the
   ledger's mode before writing this line; getting it wrong is silent.
   - **Local (untracked):** cite the spec by **absolute** path. The planning
     directory is gitignored and therefore absent from the worktree, so a
     relative path finds nothing.
   - **Shared (committed):** cite it **repo-relative**. The docs are in every
     worktree, and an absolute path would point into whichever checkout the
     architect happened to be in — a different directory for a teammate, or none.

   Add the recon document as background, to be read if a spec claim looks wrong.
   **Tell the worker not to commit anything under the docs directory** — in local
   mode that prevents clutter; in shared mode it is what keeps one writer on a
   file the whole team reads.

4. **What the work is, in one paragraph.** Plain language, including the
   measurable effect.

5. **Be adversarial about the spec.** Name the specific claims most worth
   attacking, including the arithmetic. State that **disagreeing in the open is
   expected behaviour, not a nuisance** (doctrine rule 12). Build sessions
   routinely find real errors in architect premises; a prompt that discourages
   that loses the single best check in the method.

   **And require deviations to be pre-declared.** The worker appends any
   intended departure from the spec's shape to the unit mailbox **before it
   starts building**, rather than surfacing it in the verification block
   afterwards. Both orders catch the disagreement; only the first catches it
   while changing course is still free. Answer promptly in `dispatcher.md` — the
   mailbox is the record.

6. **Method: characterization tests first.** They must pass against the
   **unmodified** code before anything changes — if they do not, the worker's
   understanding of current behaviour is wrong, and that is a stop-and-report,
   not a thing to work around. Then the change. **Every commit's exit state is
   green** (doctrine rule 10); no reviewable unit is left red. The code
   standard travels with the method: the standing principles in
   `shared/agents/GLOBAL.md` plus the three review lenses in
   `flow-reviewing-prs/references/review-lenses.md` — `flow-tdd`
   enforces them.

7. **The project's environment traps, restated verbatim.** See below.

8. **The mutation table from the spec.** Run every row and report the whole
   table, **greens included**, naming which tests each mutation reddened
   (doctrine rule 8). Carry across any sequencing trap the spec identified.

9. **An explicit list of what the worker must NOT do.** No pushing, no opening a
   pull request, no requesting a reviewer, no merging, no replying to any review
   thread, no touching external trackers. Name anything project-specific that
   must be left alone. The architect handles every external write, on the user's
   explicit approval, per round.

10. **A verification block where every item is evidenced, not asserted.** Each
    item names the command output that proves it. Always include:
    - proof the work happened in the worktree and the commits are not on the
      main branch
    - test counts read from result files, compared against a stated baseline —
      and say whether that baseline was measured fresh or carried forward
    - proof the characterization tests passed against the unmodified code
    - the full mutation table
    - **what the tests cannot prove**, stated plainly (doctrine rule 9)
    - **every spec claim the worker checked and found wrong**, with the source
    - **which execution phases ran, and why any named phase was skipped.** A
      worker that judges a written plan unnecessary may skip it — but silently
      dropping a step the prompt named is the one form of disagreement the
      method does not allow. Make the skip an argument, not an absence.

11. **The delegation line, sized to the wave.** Say which execution phases this
    wave actually needs, and do not demand a written plan for work that does not
    warrant one (the thresholds below are the ceremony ladder owned by
    flow-using-skills - change there, not here):
    - **Roughly thirty changed lines or more, or any real logic** — a written
      plan first (`flow-writing-plans`), then execute it
      (`flow-executing-plans`) - it judges per-task dispatch versus inline
      by complexity; `flow-tdd` is mandatory either way.
    - **Smaller than that** — execute test-first, no plan document. Deleting a
      file or filtering one expression does not need a plan, and demanding one
      teaches the worker that the section is decorative.

    Never write "if available" against a skill that *is* available. It reads as
    "optional", and a worker will take that reading — which is how this section
    stopped meaning anything once already.

**After adding any section to a prompt, re-read the verification block against
the whole document** (doctrine rule 11). In practice this finds a hole almost
every time — most often a mutation that cannot fail, or a check whose evidence no
section actually produces.

## Environment traps — a slot, not content

**This block is deliberately empty.** Traps are per-project. They live in the
ledger's `Environment traps` section, and every build prompt restates that block
verbatim.

Two rules:

- **A trap is added only after it burned a real session.** Speculative warnings
  crowd out the ones that matter.
- **Restate them in full, every time.** A pointer is not enough; the worker reads
  the prompt, not the ledger's back sections.

The shape, without naming any specific tool: a build command that needs a sandbox
exception to reach its own cache; a test suite that needs a container socket set
before it can start; a compiler daemon that runs out of memory at default
settings; a lint task that reports success while executing nothing; a shared test
fixture that other suites delete rows from, so a new test must bound its data
range on both ends.

## Handing off

Build handoff is **user-brokered at the point that matters**: the user creates
the build session, so the user authorizes it. The architect then drives it
through the unit mailbox. Nothing is spawned by the architect — see the spawn
boundary in the skill.

The channel mechanics — mailbox layout, entry format, the pointer prompt the
user pastes, the worker's blocked wait, its exit-124 branch — are in the
flow-mailbox skill's `references/mailbox-protocol.md`. Follow them exactly.

The dispatch itself, restated because a pointer is not enough:

1. **Every dispatch, before any launch gesture changes hands, ask the user
   which harness runs this worker.** A gesture from the epic's records is
   one option to offer, never the answer.
2. **Create `handoff/<unit>/`** beside the ledger and append the dispatch
   note as entry 1 of `dispatcher.md` — even in an epic whose older units
   used another channel shape. Append it with the mailbox tool, and state
   its absolute path in that entry: the build session cannot discover the
   tool on its own, and a channel written by hand on both sides is how the
   mechanics drift.
3. **Hand over the pointer prompt and the launch gesture the user chose.**

What follows is what the *prompt* must say about the channel.

🔴 **Printing is not replying.** A worker's ordinary output is invisible to
the architect — answering in its own transcript reaches nobody. Every build
prompt must say this outright, and name the mechanism: append entries to
`worker.md` in the unit's handoff directory, read answers from
`dispatcher.md`.

**And restate the channel mechanics in the prompt itself.** The worker reads
the prompt, not this skill's references — a pointer is not enough here either.
Copy into the prompt, verbatim from the mailbox protocol: **the shipped
tool's command list, with the absolute path you resolved** —
`scripts/mailbox` performs every mechanic, and the worker cannot find it
without the path — then the entry format it writes, the disposed-through
cursor rule with its sequence-comparison freshness check, the only-the-tool-
writes rule with the corrupt-file stop, the blocked-wait branch — end the
turn under a verified-alive watch, otherwise `mailbox wait` and its
exit-124 branch — the
worker's task-boundary check rule, and the worker's standing watch block —
always, and **capability condition included** — with its start-first kickoff
order, wake-disposition and restart-first rules, its boundary liveness duty,
and its closing rule (stop restarting and let the final instance expire — a
kill claim needs the kill's confirmed result).

**The prompt carries commands, never shell blocks.** Allowed, and required
verbatim: the shipped tool's own command lines, with the absolute path you
resolved. Banned: any copy-ready compound shell — a `timeout ... sh -c '...'`
wrapper, a heredoc, a redirection — that reinvents a mechanic the tool owns.
The protocol has no by-hand write path, and a prompt must not reinvent one:
a build session that meets such a block runs the block, because a fence is
the strongest thing on a page — one did, with the tool's own line sitting
further down the same prompt. Name the tool's command for every mechanic.
If the worker cannot reach the tool, its instruction is to stop and say so.

**Place the watch block before the spec section.** The block orders itself
started before the spec is read — a prompt that reveals it only in a late
mailbox section makes its own instruction unfollowable for a worker that
executes the prompt as it reads it. The rest of the channel mechanics may
stay in the prompt's later mailbox section. The watch block opens by asking
whether the worker's harness offers an agent-launched background task; **the
worker evaluates that condition against its own tool list at kickoff — the
architect never resolves it for the worker.**
An architect who answered the condition itself — "no background watch for this
dispatch" — sent a capable worker to the floor for a whole unit, in the field.

**And require the report file.** The worker mirrors its verification block to
`REPORT.md` in the handoff directory. The architect may be cleared,
compacted, or simply not listening when the work finishes — the report on
disk turns that into an inconvenience rather than a lost wave.

### When to write to the mailbox

Append to `worker.md` and wait (`mailbox wait` restated above, then tell
your user) when:

- a spec claim looks wrong
- an inherited gate turns out not to be real
- the work is blocked on a decision the spec does not cover

Otherwise decide, proceed, and report at the end. Without this line a worker
either interrupts constantly or stays silent through a real problem.

### What the channel does not carry

No authorization. Not for pushes, pull requests, reviewer requests, merges,
or anything sent to a stakeholder. Those need the user's explicit approval,
per round, and the architect cannot grant them on the channel's behalf.

### Corrections get written down

The mailbox is the record — every question and answer is already on disk,
which is what makes the channel documented by construction. A correction that
changes a **locked decision** or the **shape of the spec** is still promoted
to a ledger decision entry **before the worker continues**. When the unit
closes, the two mailbox files fold chronologically into the ledger's
`Handoff history`.
