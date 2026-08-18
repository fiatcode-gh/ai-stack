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

3. **The spec, by absolute path.** The planning directory is gitignored, so it is
   absent from the worktree — a relative path will not find it. Add the recon
   document as background, to be read if a spec claim looks wrong. Tell the
   worker not to commit anything from that directory.

4. **What the work is, in one paragraph.** Plain language, including the
   measurable effect.

5. **Be adversarial about the spec.** Name the specific claims most worth
   attacking, including the arithmetic. State that **disagreeing in the open is
   expected behaviour, not a nuisance** (doctrine rule 12). Build sessions
   routinely find real errors in architect premises; a prompt that discourages
   that loses the single best check in the method.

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

11. **The delegation line.** Plan first, then execute with tests first. See the
    composition table in the skill.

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

Build handoff is **user-brokered**. The architect prepares the worktree and the
prompt; the user starts the build session. The reason is authorization, not
distrust — see the spawn boundary in the skill.

### Binding

**The worker announces first, and broadcasts.** Its first act is to list peer
sessions and send a token-prefixed hello to every session in the repository. The
architect recognises its own token and replies. The two are then bound.

The direction is inverted for a concrete reason: the peer listing shows *other*
sessions and no row for the session running it, so the architect cannot read its
own address and put it in the prompt. Session names are also auto-generated and
unstable, and several sessions in one repository can be live at once. Broadcast
sidesteps all of it. Sessions ignore unknown tokens, so stray hellos are inert.

Token form: `LEDGER/<DOMAIN>/<STORY>`.

### The handoff record

One file per open story, beside the ledger. It holds:

- story identifier, branch, worktree path, base commit
- the handshake token
- each side's session name, once contact is made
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

### Corrections get written down

A correction settled only in conversation is an undocumented decision, and the
ledger is durable memory precisely because it survives compaction and session
death.

- Every question and answer goes in the **handoff record**. That makes the
  channel documented by construction.
- A correction that changes a **locked decision** or the **shape of the spec** is
  promoted to a ledger decision entry **before the worker continues**.
