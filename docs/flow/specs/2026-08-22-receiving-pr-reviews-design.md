# Receiving Pull Request Reviews Skill Design

**Date:** 2026-08-22
**Status:** Draft
**Skill:** `flow-receiving-pr-reviews`

## Problem

`flow-reviewing-prs` covers one direction of pull request review: the user acts
as reviewer on someone else's pull request. The opposite direction has no
workflow. When the user's own pull request receives feedback, nothing in the
`flow-*` set says how to collect it, judge it, act on it, or answer it.

That gap is deliberate today and marked as such. The reviewing skill's scope
guard states that "fetch, receive, or check the review on our pull request"
means forge-status retrieval and must not start a code review. The sentence
prevents the wrong skill from firing, but it points nowhere. This design fills
the gap so the pair is complete.

Anthropic's `receiving-code-review` skill supplies the conversational half of
the discipline: no performative agreement, ask before assuming, verify before
implementing. It does not cover the forge half. It has no concept of collecting
a review from a pull request, replying to a thread, resolving a thread, or
re-requesting review, and no concept of feedback that was written against a
commit the branch has since moved past.

## Goals

- Collect every channel of feedback on the user's own pull request on GitHub or
  Forgejo.
- Re-anchor each finding from the commit it was written against to the current
  head before judging it.
- Treat a reviewer's finding as a claim. Verify factual claims against the code
  before accepting or rejecting them.
- Settle factual claims by evidence and judgment calls by reviewer authority,
  and keep the two apart.
- Assign every finding exactly one disposition, so nothing is silently dropped.
- Require explicit user approval of the triage before any code changes, and of
  the reply text before anything is posted.
- Fix accepted findings through `flow-tdd`, one unit per commit, so each reply
  can cite the commit that carries it.
- Record each disposition in the reply itself, so the state survives on a forge
  that cannot resolve threads.
- Support a first round of feedback and every later round.

## Non-goals

- Reviewing another contributor's pull request. That is `flow-reviewing-prs`.
- Reviewing a local branch before a pull request exists.
- Reimplementing the test-driven development loop. Fixes run through
  `flow-tdd`.
- Deciding product or requirement questions. An unresolved requirement question
  goes to the user.
- Merging the pull request, or any branch integration. That is `flow-finishing`.
- Dispatching review specialists. This skill consumes review output; it does not
  produce it.

## Location and registration

Create `shared/skills/flow-receiving-pr-reviews/SKILL.md`. Pi discovers it
through the existing `shared/skills/` setting; no extension registration is
needed. Add it to the skill table in `flow-using-skills`.

The 120-line ceiling for every `flow-*` `SKILL.md` already exists in
`tests/flow-skills.test.mjs` and applies unchanged.

Update the `flow-reviewing-prs` scope guard so the retrieval sentence names this
skill instead of ending at an exclusion.

## Architecture

The parent session is the author-side controller. It owns feedback collection,
head re-anchoring, claim verification, disposition, both approval gates, the
reply text, and the journal entry. It never accepts a finding solely because a
reviewer wrote it, and never rejects one solely because acting on it is
inconvenient.

The controller performs these phases:

1. resolve the pull request, confirm the user is its author, and detect the
   forge;
2. collect all feedback channels into one packet;
3. re-anchor every finding from its review commit to the current head;
4. classify and verify each finding, assign a disposition, and obtain explicit
   user approval of the triage;
5. fix accepted findings through `flow-tdd`, one unit per commit;
6. draft the reply text and the re-request, and obtain explicit user approval;
7. post the replies, resolve threads where the forge supports it, re-request
   review, and journal the round.

Phases 4 and 6 are the two hard gates. No file changes before the first. No
forge writes before the second.

## Components

### Orchestrator

`SKILL.md` contains short imperative workflow steps, the scope guard, the two
gates, the disposition rules, and links to the references. It contains no long
examples and no provider-specific model names.

### Author operations reference

`references/author-operations.md` defines the GitHub and Forgejo operation
matrix for the author side: collecting reviews, inline comments, plain pull
request comments, and check results on one's own pull request; replying;
resolving a thread where supported; and re-requesting review. It states the
per-forge asymmetry explicitly rather than describing one forge and implying the
other behaves alike.

### Shared forge authentication reference

Extract the current "Detect the forge and authenticate" section of
`shared/skills/flow-reviewing-prs/references/forge-operations.md` into
`shared/skills/flow-reviewing-prs/references/forge-auth.md`, and symlink it into
this skill as `references/forge-auth.md`. Both skills then read one description
of remote detection, credential checks, and the rule that a token is never read,
printed, or copied into a command.

The `shared/skills/` tree already shares references by relative symlink; the
weft skill set does this for `conventions.md`, `voice.md`, and
`memory-schema.md`. `tests/skills-content-guard.test.mjs` resolves symlinks and
checks each real path once, so a shared reference is scanned exactly once.

### Reused Forgejo collector

`shared/skills/flow-reviewing-prs/scripts/collect-forgejo-context.sh` already
collects, read-only and bounded, everything the Forgejo side of this skill
needs: pull request metadata, reviews, every review's comments, issue comments,
branch protections, and all combined-status pages. Reuse it rather than writing
a second collector.

Two notes govern the reuse. Its `reviewer.json` holds the authenticated account,
which on this side is the pull request author; this skill uses it to tell the
user's own prior replies apart from reviewer comments. Its
`previous-review-context.json` selects the authenticated account's own latest
verdict, which is a reviewer-side product; this skill ignores that file and
derives its view from the raw arrays.

## Feedback packet

Collect four channels and record them as one list of candidate findings:

- submitted reviews and their inline comments;
- plain pull request comments that carry an actionable request;
- required and non-required check results on the head commit; and
- automated review comments from bots and linters.

Each candidate finding records its source class, the commit it was written
against, its thread or comment identifier where the forge exposes one, its
`file:line` where it has one, and its verbatim text.

Source class is one of `maintainer`, `other human`, `bot`, or `check`. A
`maintainer` is an account with merge authority over the repository, or an
account the pull request formally requested review from. Anyone else who
comments is `other human`. When merge authority cannot be determined from the
forge, treat a requested reviewer as `maintainer` and say so in the triage.

Source class never decides whether a factual claim is true. It decides authority
over judgment calls, and it sets triage order: maintainer findings first, bot
findings last.

A pull request comment that carries no actionable request is context, not a
finding. Record it as context and do not assign it a disposition.

## Head re-anchoring

A review is attached to the commit it was written against. By the time it is
read, the branch has usually moved. Judging a finding against its review commit
instead of the current head is the failure this phase prevents.

For every finding, compare its review commit to the current head and classify:

- **still applies** — the cited code is present and unchanged in substance;
- **already addressed** — a later commit changed the cited code in a way that
  answers the finding;
- **obsolete** — the cited code no longer exists and no successor carries the
  concern.

An `already addressed` finding still needs a reply naming the commit; it does
not need new work. An `obsolete` finding needs a reply saying so. Neither may be
dropped silently.

Branch hygiene on this side inverts the reviewer's rule. The reviewer discards
and re-creates a disposable checkout; the author must not. Fetch and compare,
never reset. A hard reset on the author's branch destroys uncommitted work that
exists nowhere else. If the local branch and the remote head differ, stop and
report the difference; the user decides.

## Claim classification and disposition

Classify every finding as one of two kinds.

A **factual claim** asserts something checkable about the code: a defect, a
missing test, a broken contract, a regression, a failing check. Evidence settles
it. Read the cited code, trace the path, and run the targeted test or command
that would prove or refute it. The source of a factual claim carries no weight
in deciding whether it is true.

A **judgment call** asserts a preference that no evidence can settle: naming,
decomposition, file layout, architectural taste. Authority settles it. A
maintainer's judgment call is complied with by default, with any real cost noted
once and without argument. A judgment call from a bot carries no authority and
is treated as an optional suggestion.

Assign exactly one disposition to every finding:

- **fix** — accepted; work is required;
- **disproved** — a factual claim refuted by named evidence;
- **deferred** — accepted but out of scope for this pull request, with a
  destination named;
- **needs clarification** — the finding cannot be understood or verified without
  an answer from its author.

A `needs clarification` finding blocks the fix phase for its own thread only.
Related findings that cannot be understood independently block together; the
skill must not implement half of a coupled set.

Present the full disposition list with evidence and stop. This is the first
gate. No file is changed before the user approves it.

## Fix loop

Fix accepted findings through `flow-tdd`. Write the failing test first, confirm
red, implement, confirm green. One finding, or one coherent group of findings,
per commit, so every reply can cite the commit that carries its fix.

A fix that cannot be driven by a test states why in its reply. Documentation
wording and formatting are the ordinary cases.

Re-run the project's full test suite after the last fix, not only the targeted
tests. Report the command and its output.

## Reply and re-request

The reply carries the state. Forgejo exposes no thread identifier on a review
comment and no endpoint that resolves a thread, so a resolved flag exists on one
forge only. Writing the disposition into the reply keeps the record readable on
both forges, and keeps it useful to a human reader.

Every reply states its disposition, and for a fix, the commit that carries it.
Replies are short plain prose. They do not use bold-heavy formatting or
multi-option menus. A disproof states the evidence, not a verdict on the
reviewer.

Per-forge shape, verified on 2026-08-22:

- **GitHub** supports one reply per thread through the GraphQL
  `addPullRequestReviewThreadReply` mutation, and `resolveReviewThread`, which
  takes a `threadId`. Resolve only threads whose finding was fixed, disproved
  and accepted as such, or obsolete. Never resolve a `needs clarification`
  thread. Re-request review with `gh pr edit --add-reviewer`, or the
  `requestReviews` mutation.
- **Forgejo** has no per-thread reply and no resolve endpoint. Post one
  consolidated comment that walks the findings by `file:line`, and re-request
  review with `POST /repos/{owner}/{repo}/pulls/{index}/requested_reviewers`,
  whose body accepts `reviewers` and `team_reviewers`.

Show the exact reply text, the resolve set, and the re-request target. This is
the second gate. Nothing is posted before the user approves it. If the user
declines, post nothing and report what remains unsent.

## Later rounds

A later round reads the same packet plus the user's own prior replies, which the
authenticated account identifies. Each prior reply names a disposition and, for
a fix, a commit. Reconstruct the previous round from those replies rather than
from a resolved flag, so the reconstruction works identically on both forges.

A reviewer who repeats a finding the previous round marked `disproved` has not
accepted the disproof. Do not repeat the same argument. Escalate it to the user
with both positions stated.

A reviewer who raises a new finding on code from an earlier round is starting a
normal new finding; it is not a repeat.

## Publication gate and safety

Confirm the authenticated account is the pull request author before collecting
anything. If it is not, this is the wrong skill, and `flow-reviewing-prs` may be
the right one.

Immediately before posting, query the remote head again. A moved head means
someone pushed during triage and the drafted replies may cite the wrong commits.
Post nothing, and rebuild the packet against the new head.

If any write partially succeeds, report exactly what was posted, stop, and never
retry blindly.

After a successful round, invoke `journal-update` and record the pull request,
the head, the round number, and the counts of fixed, disproved, deferred, and
clarification-pending findings. Do not wait for a separate request.

## Failure handling

Missing authentication, an unsupported or ambiguous remote, an unresolved pull
request, or an authenticated account that is not the author forbids every write.

A local branch that differs from the remote head stops the workflow and goes to
the user. The skill never resets, force-pushes, or discards local work to
resolve the difference.

A finding whose cited location cannot be found in any commit of the pull request
is reported as unlocatable and goes to the user. It is not guessed at.

A failing required check that cannot be reproduced locally is reported with the
check output and the reason it could not be reproduced. It is not dismissed.

Local verification uses existing project tooling without mutating dependency
manifests. Unavailable tooling is reported, never guessed around.

## Testing

Use TDD for implementation.

1. Extend `tests/flow-skills.test.mjs` first. Expect the new skill, its required
   doctrine phrases, and the existing 120-line family cap. Run it and confirm
   red.
2. Add `tests/flow-receiving-pr-reviews.test.mjs`, a focused structural test for
   the new skill and its references. It checks the author-side trigger, the
   exclusion that sends reviewer work to `flow-reviewing-prs`, both forges, head
   re-anchoring, the prohibition on resetting the author's branch, the factual
   and judgment split, all four dispositions, both gates, the per-forge reply
   asymmetry, re-requesting review, and journaling. Run it and confirm red.
3. Assert negatively that the skill never claims Forgejo thread resolution, and
   never instructs a hard reset of the author's branch.
4. Extract `forge-auth.md`. The extraction breaks no existing assertion:
   `github.com`, `git.fiatcode.dev`, and `gh api user` each still occur
   elsewhere in `forge-operations.md`. Add assertions instead. Cover the
   phrases unique to the extracted section against `forge-auth.md`, and assert
   that `forge-operations.md` links it and no longer inlines the credential
   rule. Each skill's test covers the references that skill links, so the
   shared file is asserted from both sides. Confirm both pass.
5. Add the minimal skill and references. Run focused tests to green.
6. Run `bash tests/run.sh` and `scripts/ai-stack verify`, plus diagnostics on
   every edited file.
7. Compare the final diff against this specification before completion.

Required test phrases must be short enough to survive manual prose reflow, or be
matched after whitespace normalization.

Do not build a large evaluation harness. Mark field validation as pending until
the skill completes two or three clean real-world rounds.

## Provenance

The conversational discipline is informed by Anthropic's `receiving-code-review`
skill in the `superpowers` plugin: verify before implementing, ask before
assuming, no performative agreement. The wording here is freshly written and the
forge workflow is new.

Forge behavior was verified on 2026-08-22 against the live Forgejo 16.0.2
OpenAPI description and the literal `v16.0.2` source, and against `gh` 2.92.0
with live GitHub GraphQL schema introspection. Specifically confirmed: Forgejo
exposes no thread identifier on a review comment and no thread-resolution
endpoint; Forgejo accepts `reviewers` and `team_reviewers` on
`requested_reviewers`; GitHub exposes `addPullRequestReviewThreadReply`,
`resolveReviewThread` with a `threadId` input, `requestReviews`, and
`requestReviewsByLogin`; and `gh pr edit` accepts `--add-reviewer`.

## Acceptance criteria

- Pi discovers `flow-receiving-pr-reviews` through `shared/skills/`.
- The skill acts only on a pull request whose author is the authenticated
  account, and sends reviewer work to `flow-reviewing-prs`.
- `flow-reviewing-prs` names this skill where it previously only excluded the
  retrieval trigger.
- All four feedback channels are collected, with source class recorded.
- Every finding is re-anchored to the current head before judgment.
- The author's branch is never reset, force-pushed, or discarded by the skill.
- Factual claims are settled by evidence regardless of source; judgment calls
  default to maintainer authority; bot findings carry no authority.
- Every finding receives exactly one of four dispositions, and none is dropped.
- No file changes before the triage gate; no forge writes before the reply gate.
- Fixes run through `flow-tdd`, one unit per commit, and each reply cites its
  commit.
- Replies are short plain prose and state their disposition.
- GitHub replies per thread and resolves only settled threads; Forgejo posts one
  consolidated comment and claims no thread resolution.
- Review is re-requested on both forges.
- A moved head before posting invalidates the drafted replies.
- A completed round is journaled without a separate request.
- Later rounds reconstruct prior state from the user's own replies.
- Every `flow-*` `SKILL.md` stays within 120 lines.
- The full repository test suite passes.
