# The build prompt and the handoff

Phase 5. The prompt is the highest-value artifact in the method: it is the only
thing the build session reads before it starts writing code.

## The prompt

Every build prompt carries these sections. The order works; keep it.

1. **The worktree path, and whether it already exists.** Say explicitly
   "**already created — do NOT create it**" or "**create it**". Ambiguity here
   costs real time.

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

   **And require deviations to be pre-declared.** The worker messages the
   architect with any intended departure from the spec's shape **before it starts
   building**, rather than surfacing it in the verification block afterwards.
   Both orders catch the disagreement; only the first catches it while changing
   course is still free. Answer promptly and record the exchange in the unit's
   handoff record.

6. **Method: characterization tests first.** They must pass against the
   **unmodified** code before anything changes — if they do not, the worker's
   understanding of current behaviour is wrong, and that is a stop-and-report,
   not a thing to work around. Then the change. **Every commit's exit state is
   green** (doctrine rule 10); no reviewable unit is left red.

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
    warrant one:
    - **Roughly thirty changed lines or more, or any real logic** — a written
      plan first (`writing-plans`), then execute test-first.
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

Build handoff is **user-brokered at the point that matters**: the user creates the
build session, so the user authorizes it. The architect then drives it. Nothing is
spawned by the architect — see the spawn boundary in the skill.

### The named-session handshake

**The session's name is the branch name.** That is the whole binding mechanism;
there is no token.

1. The architect prepares the worktree, the spec and the build prompt, then stops
   and tells the user the exact command to run:

   ```
   cd <worktree> && claude -n <branch> --bg
   ```

2. The user runs it and says go. **Only the user does this.**

3. The architect lists peer sessions, finds the row whose name is the branch, and
   sends the work to it.

**Address it as `name [ref]`, not the bare name.** A first cross-session send to a
bare name is refused with a confirmation prompt naming the ref — read the ref off
the listing and re-send. This is a guard against hitting the wrong session, not a
bug to work around.

**Send the path, never the prompt.** The message is short and points at the
artifact:

> You are the build session for `<STORY>`. Read in full and execute:
> `<path to the build prompt — absolute in local mode, repo-relative in shared>`.
> Reply to me in this session using the
> message tool when you are done, blocked, or if a spec claim looks wrong.

The prompt file stays canonical, the channel stays small, and a worker that
compacts can re-read its instructions from disk rather than losing them.

🔴 **Printing is not replying.** A worker's ordinary output is invisible to other
sessions — answering in its own transcript reaches nobody. Every build prompt must
say this outright, because a worker told only "message back when…" will otherwise
compose a perfect answer into the void. State the mechanism, not just the trigger.

**And require a file fallback.** Have the worker mirror its verification block to
`BUILD-REPORT.md` in its own worktree. The channel can fail in ways neither side
notices — and it certainly fails when the architect session is cleared mid-wave —
so the architect can read the report off disk even when no message ever arrived.
That turns a lost channel into an inconvenience rather than a lost wave.

### Authorization moves from per-action to per-session

Worth deciding deliberately and recording, because it is easy to acquire by
accident: a background session runs without prompting the user, so creating one
pre-approves a whole session's worth of writes in a single gesture. That is a
reasonable trade — it is why the user only has to watch the architect — but it
belongs in the ledger as a decision.

🔴 **`--bg` is mandatory, not a preference.** An interactive session holds an
incoming cross-session message behind an approval gate, **and that gate expires**
— so the architect's dispatch is silently dropped and both sides wait on each
other. Measured in the field, not reasoned about: it burned a real handoff. Do
not offer interactive as an alternative for build sessions.

To watch one, use `claude logs <id>` — read-only, and it does not convert the
session to interactive. Attaching does.

### The handoff record

One file per open story, beside the ledger. It holds:

- story identifier, branch, worktree path, base commit
- the build session's name and its `[ref]`, once contact is made
- **mid-flight questions and the architect's answers**, appended as they happen

Either side re-reads it after a restart and re-binds. A binding held only in
conversation dies at the next compaction.

**Why a separate file rather than a section of the ledger:** two parties appending
to one large file collide, and a duplicated decision number has already happened
once. The record folds into the ledger's `Handoff history` when the story closes.

### What the channel does not carry

No authorization. Not for pushes, pull requests, reviewer requests, merges, or
anything sent to a stakeholder. Those need the user's explicit approval, per
round, and the architect cannot grant them on the channel's behalf.

### When to message back

Message the architect when:

- a spec claim looks wrong
- an inherited gate turns out not to be real
- the work is blocked on a decision the spec does not cover

Otherwise decide, proceed, and report at the end. Without this line a worker
either interrupts constantly or stays silent through a real problem.

**And say how.** Name the message tool and name the recipient — the architect's
session, which is the sender of the message the worker received. "Reply to the
sender" is unambiguous and survives the architect being renamed or restarted.

### Corrections get written down

A correction settled only in conversation is an undocumented decision, and the
ledger is durable memory precisely because it survives compaction and session
death.

- Every question and answer goes in the **handoff record**. That makes the
  channel documented by construction.
- A correction that changes a **locked decision** or the **shape of the spec** is
  promoted to a ledger decision entry **before the worker continues**.
