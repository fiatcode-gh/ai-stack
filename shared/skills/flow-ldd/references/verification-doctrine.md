# Evidence doctrine

These rules exist to prevent one failure, which wears many disguises: **cheap
structural evidence promoted to a semantic guarantee.** A search ran, a count
came back, a build printed something — and that got treated as proof of a claim
about behaviour that it never established.

Every rule below was earned by a real failure. Rule 13 explains why that is
written down.

## The rules

1. **Every claim is a claim until you have re-read the cited source yourself.**
   This includes the audit's claims, a reviewer's claims, a build session's
   claims, the ledger's claims, and your own from last week. A source of record
   can be canonical and still be wrong in places; corrections belong in the
   ledger, not in edits to the source.

2. **A pattern that cannot match what it seeks reads as absence of evidence.**
   An empty result means "my search found nothing", never "nothing is there".
   Anchor identifier searches, because a short name is often a substring of a
   longer one. Search a database schema by column or constraint name rather than
   by statement head, because a definition can span lines. And never compare
   against output you have not confirmed is output — an error message tested as
   if it were data reads as a real negative.

3. **Never enumerate a set by searching for the members you expect.** You will
   find exactly the ones you thought of. Read the construction site where the
   compiler, the framework, or the configuration lists them.

4. **For any "cannot happen" claim about a value, name the code that constrains
   it, or test it.** A type that maps a field is not evidence the field is
   constrained, and a model can outrun the schema behind it by design.

5. **A tool run with no success or failure line did not run.** Check for that
   line every time. Read counts from machine-readable result files, never from
   console scrollback. A command that dies before executing can leave stale
   output that looks exactly like a result.

6. **A count is not evidence of a population until you have checked the
   denominator.** A count obtained by differencing two reports is weaker still.

7. **Verifying a claim with the instrument that produced it is not independent
   verification.** This cuts both ways: re-run the claims that lower a number as
   well as the ones that raise it. A build session's downgrade of its own result
   deserves the same check as its win.

8. **The obvious mutation and the useful mutation are not the same mutation.**
   Break the code deliberately and see which tests notice. A control that stays
   green is worth reporting, not hiding: a table of only failures proves the
   tests fire, while one that also shows what *cannot* be caught tells you the
   shape of what is actually pinned. Sometimes the green half is the entire
   proof.

9. **Say plainly what a test cannot prove.** Some conditions cannot be
   reproduced in a test at all. Writing that down is what makes the rest of the
   report trustworthy.

10. **A plan must not define a reviewable unit whose exit state is red.** Every
    commit ends green. Split work so that each reviewable step stands on its own.

11. **After adding any section to a prompt or a spec, re-read the verification
    block against the whole document.** Not just against the block's own
    neighbours. A design decision made in a later section can silently invalidate
    a mutation named in an earlier one, and that is the hardest version to catch.

12. **Disagree in the open.** Conceding to a wrong review finding puts an
    unnecessary change into approved work. Say why you disagree, cite the source,
    and let it be settled on the merits.

13. **Record the reason with the rule.** A standing rule whose rationale was
    never written is one a future session drops, because it cannot see what the
    rule protected. Worse, it may over-apply the rule to cases it was never meant
    to cover.

14. **A report's claim of an artifact is not the artifact.** When a report says it
    added a comment, a test, a doc block or a file, **grep for it.** Reports have
    described corrections that were never written — not dishonestly, but because
    the intent and the edit came apart somewhere. The claim costs nothing to make
    and one command to check.

## Verifying a returned diff

Phase 6. **Evidence first, report second** — a report read first frames
everything you look at afterwards.

1. Confirm the branch, and that the working tree is clean. If a remote is
   involved, confirm its head is what you were told, both before you read
   anything and again immediately before you post anything.
2. **Run the tests yourself.** Read the counts from result files (rule 5).
3. Read the whole diff against the spec, item by item: everything required is
   there, and nothing extra is.
4. **Only now read the worker's report.** Treat it as a set of claims, never as
   proof. Use it to find claims the evidence does not support.
5. Check each remaining claim with an instrument the worker did not use (rule 7).
6. **Never record a process breach against a build session from an artifact
   mismatch alone.** Ask first; artifacts drift for dull reasons.

What comes out of this phase goes into the ledger as a decision entry, including
any spec claim the worker found wrong. A build session that corrects the
architect is doing its job, and the correction is worth more than the wave.
