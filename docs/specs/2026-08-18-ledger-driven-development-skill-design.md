# Ledger-driven development — Claude-only skill (design)

Date: 2026-08-18

## Problem

The ledger-driven architect workflow exists in three places, at three levels of maturity, and none of them is loadable as a skill.

1. `$WEFT_GRAPH/pages/AI Memory___Ledger-Driven Architect Workflow.md` — the distilled loop (discuss, decide, hand off, record), the ledger document layout, and the status markers. Roughly 15 lines. Correct but skeletal.
2. `FruitTracker/rest-api/docs/rbac/RBAC-EPIC-LEDGER.md` — the first run. Cross-repo, 46 decision entries.
3. `FruitTracker/rest-api/docs/ca1/` — the mature run. A 2487-line ledger with 132 decision entries, per-story specs, recon documents, build-session prompts, and `SESSION-HANDOFF-CONTINUATION.md` carrying 20 numbered standing rules.

The graph page captures the loop. The CA1 artifacts capture the **method** — the evidence discipline that made the loop produce correct work. That method is the part a fresh session most needs and the part currently hardest to load: it is buried in one work repository, in a gitignored directory, mixed with FruitTracker specifics.

This skill extracts the method, leaves the specifics behind, and makes it invocable.

## Scope

Full engagement lifecycle: bootstrap, re-orient, recon, spec, build prompt, verify, record and hand off. One skill with a routing table, four reference files. Not one skill per phase — the phases all mutate a single artifact, the ledger, so in-skill routing beats several skill descriptions competing to trigger.

Generic only. No project names in the skill. FruitTracker's ledgers remain the live reference the user reads by convention, not embedded content.

## Why Claude-only, and where it lives

`tests/skills-content-guard.test.mjs` forbids the strings `Claude Code`, `Skill tool`, and backticked `Edit` / `Write` anywhere under `shared/skills/`. This workflow cannot be described honestly without naming git worktrees, subagents, peer sessions, and the plan-then-execute skill pair. Pi also reads all of `shared/skills/` in place through its settings `skills` array, so placing it there would ship it to a harness that cannot run it.

So the skill needs a new canonical tier, rooted where the harness-neutrality contract does not apply:

```
claude/skills/ledger-driven-development/
  SKILL.md
  references/ledger-skeleton.md
  references/recon-and-spec.md
  references/build-prompt.md
  references/verification-doctrine.md

claude/marketplace/plugins/ledger-driven-development/
  .claude-plugin/plugin.json
  skills/ledger-driven-development -> ../../../../skills/ledger-driven-development
```

This preserves the repository's standing rule — one canonical source, consumed in place through a symlink, no harness-private copies — while moving the root from `shared/` to `claude/` to mark the skill as harness-bound. The plugin is registered in `claude/marketplace/.claude-plugin/marketplace.json` under category `developer-tools`.

Plugin and skill share the name, so invocation reads `ledger-driven-development:ledger-driven-development`. Clunky, but consistent with `blog-post:blog-post` and `forgejo:forgejo` already in the marketplace.

## Reconciling with GLOBAL.md

Doctrine says durable project state belongs in the weft graph, not an in-repo backlog file. The skill must state the boundary explicitly or it reads as contradicting doctrine:

- The epic ledger is **not** a backlog. It is decision history and session continuity.
- It lives gitignored beside the code it cites, because build sessions read it by absolute path and its entries quote file paths and line numbers.
- The weft graph still owns the project page, the cross-project backlog, and the durable gotchas.
- AI-generated planning documents stay local and untracked, per the existing `[[Kuwot]]` memory.

## The seven phases

`SKILL.md` carries the operating model, the routing table, and the cross-cutting rules. Each phase names the reference file to read.

### 1. Re-orient — always first

Read in this order: the current RESUME snapshot, the epic status table, the tail of the decision log, open questions, the environment-traps block. The ledger outranks any conversation summary, including one this session wrote.

The ledger directory is shared mutable state. Another architect session may be live. Re-read the decision-log tail immediately before appending, and never renumber another session's entry. Reference: `ledger-skeleton.md`.

### 2. Bootstrap — new epic

Pick the domain slug. Create the gitignored ledger home. Write the preamble naming the canonical source of findings and who maintains the ledger. Probe the project to fill the environment-traps block. Reference: `ledger-skeleton.md`.

### 3. Recon — before any spec

Measure at source. Do not inherit a number from the ledger or from a previous session. The recon document leads with a verdict and closes with an explicit statement of what it did not check.

Recon is where **read-only agent fan-out** belongs, and this is a first-class technique rather than an aside. The CA1 record shows it used twice — "ran 4 parallel read-only Explore agents over the P3 seams (one per story) — same parallel-source-exploration pass used for P2" — and the graph page does not mention it at all. One agent per seam or per story, read-only, each reporting findings the architect then checks. The same record shows why the checking step is not optional: a mapping agent proposed installing a guardrail that was already merged, and the architect caught it.

Reference: `recon-and-spec.md`.

### 4. Spec — the story specification

Goal, precedent to follow, files new and changed, per-item contract, the behaviour arguments that must land in documentation, the test plan including controls expected to stay green, hazards, follow-ups to log, definition of done. Reference: `recon-and-spec.md`.

### 5. Build prompt — the handoff artifact

Carries its own hygiene checklist and the back-channel protocol. Reference: `build-prompt.md`.

### 6. Verify the return

Evidence first, report second. Read the diff and run the tests before reading the worker's report, because a report read first frames everything after it. Check claims with an instrument the worker did not use. Re-run its downgrades, not only its wins. Reference: `verification-doctrine.md`.

### 7. Record and hand off

Append the decision entry. Update the status table. Regenerate the RESUME snapshot and mark the previous one superseded. Regenerate the continuation handoff at roughly 50 percent context. Flush decided-but-unwritten state before compacting. Reference: `ledger-skeleton.md`.

### Cross-cutting, non-negotiable

- The architect session writes planning artifacts only, never production code.
- External writes — pushing, opening a pull request, requesting a reviewer, merging, replying to a review thread, anything to a stakeholder — need the user's explicit go, per round.

## Handoff topology and the back-channel

### The boundary is authorization, not risk

The rule the skill encodes: **spawn freely for read-only work, never for work that writes.**

This is what the CA1 practice actually is, and it is not what a first reading suggests. The ledger states "do not auto-launch a build agent" three times — in the operating model, in D132, and in D140 — and **records no reason anywhere**. Meanwhile the P3 mapping section spawns four parallel read-only agents without comment. So the line is not "user-brokered by default with automation as an exception". It is a sharp read/write split that nobody wrote down.

The reason is authorization, and the skill records it, because an unexplained rule is one a future session drops without knowing what it protected:

- Read-only work needs no permission the user must grant. Its failure mode is a wrong claim, and the verify phase catches those by design — the P3 record contains a caught instance.
- Writing work needs what only the user can authorize: a build tool run with the sandbox disabled, signed commits reaching the ssh key, forge calls that fail with an auth error when sandboxed. An unattended session either stalls on a prompt nobody answers or is waved through blind.
- The recorded write-side hazards compound it: the cwd trap that lands a commit in the parent repository, and sibling worktrees the ledger marks "do not touch".

This also settles the tempting exception. D140's fix round is one test assertion and one comment rewording, no production logic — the ideal candidate for automation. It still needs a commit, a rebase onto a moving tip, and a verification run. **The permission gate does not care how mechanical the wave is**, so automating build handoff buys little and stalls anyway. Build handoff stays user-brokered: the architect prepares the worktree and the prompt, the user starts the worker session.

Peer sessions are real: `ListAgents` lists other local sessions, `SendMessage` addresses them by name, and the channel is bidirectional. A worker can report a spec error mid-flight instead of building around it.

This changes the artifact. Today's build prompts are one-shot, so everything the worker could need must be in the prompt. With a live channel the prompt gains three things:

1. **When to message back** — a spec claim looks wrong, a gate turns out not to be real, the work is blocked on a decision. Versus when to decide alone and report at the end. Without this line the worker either pings constantly or stays silent.
2. **What the architect will not answer over the channel** — no authorization for pushes, pull requests, reviewer requests, merges, or stakeholder messages. Those need the user's explicit go, per round.
3. **Corrections are written down before the worker proceeds.** A mid-flight correction settled in chat is an undocumented decision, and the ledger is durable memory precisely because it survives compaction and session death. Questions and answers go into the handoff record below, which makes the channel documented by construction. A correction that changes a locked decision, or the shape of the spec, is additionally promoted to a ledger decision entry before the worker continues.

### Binding: worker broadcasts, handoff record remembers

A token authenticates a message. It does **not** discover an address, so the token-in-the-prompt design alone does not close the problem: a worker holding a token still cannot tell which of several same-repository peers is its architect. The peer listing also shows no row for the session running it, so the architect cannot read its own address and embed it.

The direction inverts to fit that constraint. **The worker announces first, and broadcasts.** Its first act is to list peers and send the token-prefixed hello to every session in the repository. Sessions were told to ignore unknown tokens; the architect recognises its own, replies, and the two are bound. Neither side needs to know its own name, and stray messages to unrelated sessions are inert.

The binding is then made durable, because a binding held only in conversation dies at the next compaction. When the architect creates the worktree it writes a **live handoff record** beside the ledger:

- story id, branch, worktree path, base commit
- the handshake token
- each side's session name, once contact is made
- mid-flight questions and the architect's answers, appended as they happen

Either side re-reads it after a restart and re-binds.

One handoff record per open story, as its own file rather than a section of the ledger. The ledger records the failure this avoids: "A concurrent architect session once wrote its own `D65` while this one appended a duplicate." Two parties appending to one large file invites exactly that collision. The record folds into the ledger's handoff history when the story closes, so nothing is lost.

## Composition with superpowers

Delegate, never restate. Each delegation carries a one-sentence inline fallback so the workflow still runs when superpowers is absent.

| Phase | Delegates to |
|---|---|
| Forks feeding a spec | `brainstorming` |
| Worktree preparation | `using-git-worktrees` |
| Embedded in the build prompt | `writing-plans`, then `subagent-driven-development` plus `test-driven-development` |
| Worker's closing self-check | `verification-before-completion` |
| Verify the return | own doctrine, plus `flow-handover`'s evidence-first rule |

Relationship to `shared/skills/flow-handover`, which already does a two-phase hand-over then verify: `flow-handover` is one plan, one session, one report. Ledger-driven is an epic of many stories with durable decision history. Same discipline, different scale. The skill states this so neither duplicates the other.

## The environment-traps slot

`build-prompt.md` holds an **empty** environment-traps section plus two rules:

- Every build prompt restates the project's traps block verbatim.
- A trap is added only after it burned a real session.

FruitTracker's Gradle sandbox failure, Podman shim, and Kotlin daemon out-of-memory become a one-line illustration of the shape, never the content.

## The evidence doctrine

`verification-doctrine.md` carries about a dozen project-neutral rules distilled from the 20 in `SESSION-HANDOFF-CONTINUATION.md`. Every Gradle, ArchUnit, and ClickUp specific is dropped; the sharp phrasing that makes them memorable is kept. The core set:

- Every claim is a claim until you have re-read the cited source yourself — including your own claims.
- A pattern that cannot match what it seeks reads as absence of evidence. Anchor identifier searches.
- Never enumerate a set by searching for the members you expect. Read the construction site where the compiler lists them.
- For any "cannot happen" claim about a value, name the code that constrains it, or test it.
- A tool run with no success or failure line did not run.
- A count is not evidence of a population until you have checked the denominator.
- Verifying a claim with the instrument that produced it is not independent verification.
- The obvious mutation and the useful mutation are not the same mutation, and a control that stays green is worth reporting, not hiding.
- Say plainly what a test cannot prove.
- A plan must not define a reviewable unit whose exit state is red.
- After adding any section to a prompt, re-read the verification block against it.
- Disagree in the open. A worker conceding to a wrong finding puts an unnecessary change into approved work.
- Record the reason with the rule. A standing rule whose rationale was never written is one a future session drops, because it cannot see what the rule protected. Earned while writing this spec: "do not auto-launch a build agent" is stated three times in the CA1 ledger and justified nowhere.

## Testing

Light, matching the standing preference: vibe-check plus real field trials, no eval harness. Mark stable after two or three clean field uses. Defer description tuning until there are real mis-triggers.

One structural test, `tests/ledger-skill.test.mjs`:

- frontmatter parses and carries `name` and `description`
- the marketplace symlink resolves to the canonical `claude/skills/` path
- every reference file named by `SKILL.md` exists
- the plugin is registered in `marketplace.json`

The content guard is **not** extended to the new tier — its whole purpose is to permit the harness-specific vocabulary the guard forbids. The structural test asserts the tier exists and is wired; it does not assert neutrality.

`README.md` gains a section for the new plugin under Tenants, and the Layout block gains `claude/skills/`.

## Out of scope

- Migrating FruitTracker's existing ledgers to any new format. They stay as they are.
- A Pi port. Revisit only if Pi gains worktree and peer-session equivalents.
- Automating ClickUp, Forgejo, or GitHub status transitions. The skill names that external writes need the user's go; it does not perform them.

## Follow-up, to raise but not fold in

The AI Memory hub routes "multi-story cross-repo milestone" to `[[AI Memory/Ledger-Driven Architect Workflow]]`. Once this skill ships, that bullet should point at the skill instead, and the page should shrink to the FruitTracker-specific residue — the stacked-pull-request worktree mechanics and the rebase gotcha. That is a `memory-update` pass, run separately with the user's approval.
