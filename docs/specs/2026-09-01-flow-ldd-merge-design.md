# Flow merge: flow-ldd, flow-mailbox, native-invoke, provenance cleanup

Date: 2026-09-01. Approved by the user in session; supersedes nothing.

Four changes, one theme: the flow plugin becomes the single home of the
workflow skill set, fully harness-agnostic, with no Claude-only tier.

## 1. Merge ledger-driven-development into flow as `flow-ldd`

- `shared/skills/ledger-driven-development/` → `shared/skills/flow-ldd/`
  (`git mv`). Frontmatter `name:` becomes `flow-ldd`; the description keeps
  its current trigger text, with the closing pointer still naming
  `flow-writing-plans` for single-task work.
- The flow plugin gains the symlink
  `claude/marketplace/plugins/flow/skills/flow-ldd -> ../../../../../shared/skills/flow-ldd`
  — a pure shared symlink like every other flow skill.
- Deleted: the standalone plugin
  `claude/marketplace/plugins/ledger-driven-development/`, its entry in
  `claude/marketplace/.claude-plugin/marketplace.json`, and the whole
  Claude tier `claude/skills/` (see section 2 — nothing else lives there).
- Prose that says "ledger-driven-development" in living docs (README.md,
  pi/README.md, skill cross-references) is updated to `flow-ldd`.
  Historical files under `docs/specs/` and `docs/plans/` are records and
  stay untouched.
- Migration, user action, once: `/plugin uninstall
  ledger-driven-development@fiatcode`. The flow plugin ships the skill
  afterward. The weft AI-memory hub bullet pointing at "the
  ledger-driven-development skill (claude/skills/, marketplace plugin)"
  is updated via memory-update, offered at the end with a diff.

## 2. Promote the mailbox to `flow-mailbox`, drop the Claude tier

New pure shared skill:

    shared/skills/flow-mailbox/
      SKILL.md                        # thin: what the channel is, when to
                                      # use it, pointer to the reference
      references/mailbox-protocol.md  # = today's handoff-protocol.md,
                                      # light rename only

Generalization is a vocabulary pass, not a rewrite — the field lessons in
the protocol text stay verbatim wherever they are not LDD-bound:

- architect → dispatcher; worker stays worker.
- `<ledger home>/handoff/<unit>/` → `<mailbox home>/<channel>/`. The
  calling skill names the mailbox home and the channel (flow-ldd: ledger
  home and unit/branch).
- Stamp files: `.architect-mail-delivered` → `.dispatcher-mail-delivered`;
  `.worker-mail-delivered` keeps its name. New channels bootstrap fresh;
  an epic that predates the rename keeps its recorded files, per the
  protocol's own "epics that predate this protocol" rule.
- Mailbox file names (`architect.md`, `worker.md`, `BUILD-REPORT.md`)
  become `dispatcher.md`, `worker.md`, `REPORT.md`.

Harness-upgrades are deleted outright, not relocated:

- `claude/skills/ledger-driven-development/references/harness-upgrades.md`
  and `HARNESS-BOUND` are deleted. No composed tier replaces them; the
  stack does not rely on any cross-session socket. A foreground session on
  any harness runs the floor.
- The protocol's "a `references/harness-upgrades.md` file, when present in
  your copy of this skill" sentences are removed. What replaces them is
  already in the text: the generic capability check ("if your harness
  offers a way to run a background task that re-invokes the session, start
  the watch"), evaluated by each session against its own tool list.
- The "epics that predate this protocol" paragraph drops its reference to
  "one harness's upgrades reference" and keeps the rule: never copy a
  reply contract forward from an old build prompt; the mailbox is the only
  address.

Ownership split:

- `flow-mailbox` owns: mailbox files and entry format, sequence cursor and
  disposal, append discipline, dispatch (pointer prompt, harness choice
  per dispatch, launch-gesture template), mid-flight questions, the
  bounded foreground poll, the standing watch for both roles, the
  `--foreground` rule, delivery markers, completion, and "what the channel
  does not carry".
- `flow-ldd` keeps the LDD-only rules and states them in its own SKILL.md
  or remaining references: corrections that change a locked decision are
  promoted to ledger decision entries; closed channels fold into the
  ledger's `Handoff history`; the mailbox home is the ledger home; the
  watch-status line in the dispatch handover; recording the pre-approval
  cost of an unattended session as a ledger decision. Its "handoff
  channel" section shrinks to a delegation naming flow-mailbox, and its
  composition table gains a flow-mailbox row.
- `flow-ldd`'s other references (`build-prompt.md`, `architect-handoff.md`)
  update their `references/handoff-protocol.md` mentions to "the
  flow-mailbox skill" (or its reference path when a file path is needed).
- `flow-handover` gains one line: when the two sessions must converse
  mid-flight, use flow-mailbox. No other flow-handover behavior changes.

## 3. Native skill invocation is a must

`flow-using-skills` step 1 loses the file-read fallback. New rule: invoke
the skill by name through the harness's native skill mechanism; reading
`SKILL.md` with a file tool never substitutes and is not a fallback. The
same pass fixes every file-read loading gesture in the set, so the rule
has no living counterexamples:

- `flow-using-skills` rule line "name the skill file path in every
  dispatch prompt" → "name the skill in every dispatch prompt; the
  subagent invokes it natively".
- `flow-handover` starter prompt: "Read <skills-dir>/flow-using-skills/
  SKILL.md and follow it" → "Invoke flow-using-skills natively and follow
  it; if your session already injected the bootstrap, follow that instead
  — never load it twice."
- `flow-executing-plans` subagent prompt: "Read <skills-dir>/flow-tdd/
  SKILL.md first" → "Invoke flow-tdd natively first", and the
  "`<skills-dir>` replacement" rule is dropped if no `<skills-dir>` user
  remains in that file.
- The session-start hook renders the skill body verbatim, so it follows
  automatically; `flow-bootstrap-parity.test.mjs` keeps the peers
  byte-identical. If no `<skills-dir>` placeholder remains anywhere, the
  hook's substitution step stays (harmless) — removing it is out of scope.

The bootstrap table gains one row, flow-ldd only ("Starting or resuming a
multi-story or cross-repo epic"). flow-mailbox gets no row: it is invoked
by name from flow-ldd and flow-handover and remains discoverable through
its frontmatter description.

## 4. Drop the Provenance sections

Delete `## Provenance` (heading and body) from:

- `shared/skills/flow-reviewing-prs/references/review-lenses.md`
- `shared/skills/flow-auditing-codebases/references/audit-lenses.md`

These are the only attribution-style provenance sections in the repo.
Functional uses of the word stay: the audit packet's git-head provenance
in `flow-auditing-codebases/SKILL.md`, and the weft `(via [[...]])`
memory links.

## Tests (TDD: red first, then the moves)

- `tests/ledger-skill.test.mjs` → replaced by `tests/flow-ldd.test.mjs`:
  flow-ldd exists under `shared/skills/`, is symlinked from the flow
  plugin, has no Claude tier, and its references list matches (minus
  `handoff-protocol.md`). A guard asserts `claude/skills/` no longer
  exists and the marketplace has no `ledger-driven-development` entry.
- New coverage (same file or `flow-mailbox` block): flow-mailbox exists,
  is a plain directory (no symlinked composition), is linked from the
  flow plugin, carries `references/mailbox-protocol.md`, and the string
  `harness-upgrades` appears nowhere under `shared/skills/`.
- `tests/flow-skills.test.mjs`: add flow-ldd and flow-mailbox to the
  structural set; assert flow-using-skills mentions flow-ldd; assert
  flow-handover mentions flow-mailbox; assert flow-using-skills no longer
  contains "fallback" wording for skill loading (whitespace-collapsed
  match, short phrases).
- `tests/flow-bootstrap-parity.test.mjs`: unchanged mechanism; re-run.
- `tests/skills-content-guard.test.mjs`: unchanged; flow-mailbox and
  flow-ldd must pass the harness-neutrality scan (no "Claude Code").
- `tests/shared-skills-config.test.sh`, `tests/install.test.sh`: update
  only where they enumerate plugins or skills.

## Out of scope

- Rewiring flow-handover onto the mailbox by default.
- Rewriting the protocol's structure or prose beyond the vocabulary pass.
- Removing the hook's `<skills-dir>` substitution machinery.
- Editing historical specs, plans, or reports.

## As built (2026-09-01, branch flow-ldd-merge)

Three divergences from the letter of this spec, each deliberate:

- The flow-ldd frontmatter description was reworded to start "Use when"
  (the flow-skills structural test requires that opening for every flow-*
  skill), rather than kept verbatim; every trigger phrase survives.
- tests/flow-reviewing-prs.test.mjs pinned the Provenance section's
  upstream commit hash; the pin was removed together with the section.
- tests/tier-boundary.test.mjs required at least one skill unit under
  claude/skills/; with the tier retired by design, that sanity assertion
  was replaced by a dated comment, keeping the loop that binds any future
  tier.

