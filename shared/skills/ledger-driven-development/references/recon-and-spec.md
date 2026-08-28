# Recon, then spec

Two phases, in this order, and the order is the point. Recon establishes what is
true; the spec decides what to do about it. Skipping recon means specifying
against numbers you inherited.

## Recon — phase 3

### Measure at source

**Never inherit a number.** Not from the ledger, not from the source of record,
not from a previous session, not from your own earlier snapshot. Re-measure.

This is not caution for its own sake. Inherited figures go stale in ordinary
ways: the branch moved, a teammate's merge changed the baseline, a filter
excluded a case nobody noticed. Re-measuring is cheap. Specifying against a wrong
number costs a whole handoff.

The most valuable recon result is the one that **contradicts the plan**. A gate
everybody believed was blocking may not be blocking, and finding that out is
worth more than the work it unblocks.

### Read-only agent fan-out

Recon is where parallel agents belong, and this is a first-class technique rather
than an aside.

- One read-only agent per seam, per story, or per search angle. Run them in
  parallel.
- **Give each agent a different angle**, not the same brief. Agents searching the
  same way mostly agree with each other; agents searching by different routes —
  by caller, by data shape, by configuration, by history — find different things.
- This is safe to spawn freely precisely because it is read-only. See the spawn
  boundary in the skill: the line is authorization, not risk.

**Then check what they report.** A recon agent can confidently recommend work
that is already done, or miss that a constraint moved. Apply doctrine rule 7 and
verify with a different instrument than the one that produced the claim. The
architect owns the findings; the agents only gathered them.

### The recon document

Sections, in this order:

1. **`VERDICT`** — one or two sentences, at the top. A reader who stops here
   should still know the answer.
2. **State verified before measuring** — which commit, which branch, what was in
   flight. A measurement without this decays silently.
3. **The measurement** — the numbers, and how each was obtained.
4. **Is each inherited gate real?** — checked at source, one by one. Say which
   ones dissolved.
5. **Findings that change the spec** — the reason this document exists.
6. **Proposed shape of the work** — including how to split it, if it should be
   split.
7. **Hazards to carry into the spec.**
8. **`What this recon did NOT check`** — required, never omitted. This is
   doctrine rule 9 applied to your own work, and it is what makes the rest of
   the document trustworthy.

## Story spec — phase 4

### First, confirm the work with the user

Recon established what is *true*. It did not establish what the user *wants*. The
epic, the ticket and the audit were all written by someone else, before anyone
looked at the code — so a fully verified set of claims still leaves the framing
unconfirmed.

Before writing any spec, put your reading in front of the user: what you think the
work is, what the recon changed about it, the forks that follow, and your
recommendation. Then get a decision. `flow-brainstorming` is the skill for this;
the fallback is to do the same thing inline.

This is a standing step, not an exception for hard cases. It is cheap here and
expensive after a build session has shipped the wrong scope. What comes back gets
recorded as a locked decision before the spec is written.

### Then the spec itself

Sections, in this order:

1. **`Goal`** — what changes, and the measurable effect. One paragraph.
2. **`Shape`** — the precedent to follow, named explicitly. Prefer a precedent
   **read from the codebase** over one reasoned by analogy from the last story.
   Reasoning by analogy finds a working answer; reading the repository often
   finds a better one.
3. **`New files`** and **`Changed files`** — exact paths.
4. **`Per-item contract`** — the exact behaviour of each new unit, including what
   it must *not* do.
5. **`Behaviour arguments that must land in documentation`** — the reasoning a
   future reader cannot reconstruct from the code alone. Preserved defects belong
   here too: if the change deliberately keeps a wrong behaviour, say so, and pin
   it with a test so nobody "fixes" it by accident.
6. **`Test plan`**:
   - **Characterization tests first**, and they must pass against the
     **unmodified** code. That is what makes them a description of current
     behaviour rather than a description of the new code.
   - Then unit tests, with any fake or stub named.
   - **A mutation table listing both halves**: mutations expected to fail, and
     **controls expected to stay green**, with the reason each is which. A table
     of only failures proves the tests fire; the green rows show the shape of
     what is actually pinned (doctrine rule 8).
   - **Sequencing traps.** A mutation that deletes code the change itself
     removes can only be run *before* the change — say so, and say to revert it
     afterwards. A mutation may also be expected to fail one test layer and stay
     green in another; when so, require both halves reported.
7. **`Hazards`** — including anything about the environment the worker will hit.
8. **`Follow-ups to log`** — work this story surfaces but does not do.
9. **`Definition of done`** — checkable, not aspirational.

### Before you hand the spec on

**Re-read the test plan against the whole document.** Not only against its
neighbouring sections.

This is doctrine rule 11, and it is the highest-yield check in the whole method.
The common failure is not a section contradicting the verification block — it is
a **design decision made two sections later** that silently invalidates a
mutation named earlier. A mutation that can no longer fail is not a test, and
nothing else will catch it.
