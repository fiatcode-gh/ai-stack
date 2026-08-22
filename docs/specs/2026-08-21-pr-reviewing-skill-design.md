# Pull Request Reviewing Skill Design

**Date:** 2026-08-21
**Status:** Approved
**Skill:** `flow-reviewing-prs`

## Problem

The `flow-*` workflow set has implementation-time review inside
`flow-executing-plans`, but it has no standalone workflow for reviewing an
existing pull request as a reviewer.

Anthropic's `pr-review-toolkit` provides a useful baseline: one general review
plus focused reviews of tests, errors, comments, types, and simplicity. Its
prompts cannot be ported directly. They are long, contain Anthropic-specific
project rules, mix read-only review with code mutation, hard-code one harness's
agent configuration, and sit under a repository-level restrictive license even
though the plugin README says MIT.

The new skill needs the baseline's independent review lenses in the concise,
harness-neutral style of the local `flow-*` set.

## Goals

- Review an existing pull request on GitHub or Forgejo.
- Review the exact remote head in a disposable worktree without changing the
  user's active checkout.
- Run one general reviewer plus only the specialist lenses applicable to the
  pull request.
- Let the dispatcher choose an explicit model for each specialist from the
  injected model ladder, using stronger models as risk rises.
- Treat subagent findings as claims, verify them in the controller, and produce
  one calibrated verdict.
- Draft a formal review action, summary, and conditional inline comments, then
  require explicit user approval before posting.
- Support initial reviews and re-reviews after fixes or force-pushes.
- Keep the workflow concise enough to steer a session reliably.

## Non-goals

- Reviewing a local branch before a pull request exists.
- Replacing the per-task or final-branch reviews in `flow-executing-plans`.
- Modifying the contributor's branch, including automatic simplification.
- Auditing unrelated parts of the repository.
- Retrieving reviews left on the user's own pull request. Requests such as
  "fetch the review", "receive the review", or "check the review on our pull
  request" are forge-status retrieval, not code-review triggers.
- Proving that tests were written before production code when commit history
  does not expose that chronology.

## Location and registration

Create `shared/skills/flow-reviewing-prs/SKILL.md`. Pi discovers it through the
existing `shared/skills/` setting; no extension registration is needed. Add it
to the skill table in `flow-using-skills`.

Raise the default `flow-*` `SKILL.md` line ceiling in
`tests/flow-skills.test.mjs` from 80 to 120 lines. Remove the now-redundant
85-line named exception for `flow-executing-plans`. The 120-line ceiling applies
to every current and future flow skill.

## Architecture

The parent session is the review controller. It owns scope, checkout safety,
model selection, finding verification, synthesis, publication approval, and
cleanup. It never delegates the final judgment.

The controller performs these phases:

1. Resolve the pull request and forge.
2. gather review context and requirements;
3. create and verify an exact-head temporary worktree;
4. build one immutable review packet;
5. select applicable review lenses and dispatch them in parallel;
6. verify and deduplicate every proposed finding;
7. draft the formal review action, summary, and inline comments;
8. obtain explicit user approval;
9. re-check the remote head and post the approved review;
10. journal the posted verdict and remove the worktree.

All specialist work is read-only. Each dispatch names the absolute worktree
path and requires the specialist to confirm that path before inspection.
Specialists are independent and blind to one another's reports.

## Components

### Orchestrator

`SKILL.md` contains short imperative workflow steps, hard gates, dispatch rules,
and links to the references. It contains no long examples and no
provider-specific model names.

### Review lenses reference

`references/review-lenses.md` defines the shared report contract, applicability
rules, and concise rubric for each lens. A specialist reads only its assigned
section plus the shared contract.

### Forge operations reference

`references/forge-operations.md` defines a GitHub and Forgejo operation matrix
for pull request metadata, checks, review history, exact head identity, changed
lines, inline comments, and formal review actions. It uses the appropriate forge
command-line interface or API without embedding harness-specific tool names.

### Forgejo context collector

`scripts/collect-forgejo-context.sh` owns authenticated, read-only Forgejo API
collection. It accepts a pull request number and a private empty packet
directory that is not a symbolic link. Git fetching, exact-head worktrees,
finding interpretation, and publication remain controller work described by
the forge operations reference.

The collector uses an endpoint capability matrix rather than a generic pager:

- pull commits, pull files, pull reviews, and combined commit status support
  `page` and `limit` and are fetched until an empty page, with a 100-page
  ceiling;
- issue comments, each review's comments, and branch protections do not support
  pagination and are fetched exactly once; and
- combined-status pages contribute every item in `.statuses`.

Each Forgejo request has a 30-second timeout. Each non-empty paged response
must add a correctly typed stable key: string commit SHA, string filename,
integer review identifier, or integer status identifier. A repeated,
overlapping, or over-limit page aborts collection instead of risking an
infinite loop or an incomplete packet.

Forgejo returns reviews in ascending database creation order, with identifier
as the tie-breaker. Preserve that response order, filter the authenticated
account's records to `APPROVED`, `REQUEST_CHANGES`, or `COMMENT`, and select the
last eligible record. Do not lexically re-sort serialized `submitted_at`
values. `PENDING` and `REQUEST_REVIEW` records never qualify. Dismissed
submitted reviews remain historical context and retain their marker.

## Review context and requirement packet

Before reading code, collect:

- pull request URL or number, title, body, base and head repositories, refs, and
  object identifiers;
- commits, changed files, full pull request diff, and changed-line map;
- repository instructions and relevant architecture documentation;
- linked issue, specification, and acceptance criteria when present;
- required check state and useful check output;
- existing review threads and findings not proven resolved;
- the current forge account's latest submitted verdict and reviewed commit;
- tests that cover changed behavior;
- architecture signals, including whether the repository already uses
  Domain-Driven Design (DDD).

Repository instructions, linked requirements, and the pull request description
must not contradict one another. If they do, stop and ask the user which text
governs. Existing review comments are context, not authoritative facts.

Start from the diff. Reviewers may trace only the definitions, callers,
integration points, tests, and project rules needed to prove or disprove a
finding. They do not broaden the task into a repository-wide audit.

## Exact-head checkout

1. Confirm the active repository and pull request identity.
2. Fetch with pruning.
3. Fetch the forge-reported pull request head, including fork heads, into a
   disposable local ref.
4. Create a temporary review worktree from that ref.
5. Hard-reset the worktree to the forge-reported head object identifier.
6. Verify worktree `HEAD` equals that identifier before code inspection.
7. Record the identifier in every review report and in the draft shown to the
   user.

The active checkout, index, branch, and uncommitted files remain untouched.

Immediately before posting, query the forge head again. A different object
identifier invalidates the complete draft. Post nothing; refresh the worktree,
review packet, applicable reviews, and verdict against the new head.

## Initial review and re-review

An initial review uses the full pull request range from the merge base to the
verified head.

For a re-review, derive the prior reviewed commit from the latest submitted
verdict by the current forge account. The packet includes:

- the full pull request range for the final coherent verdict;
- the tree delta from the prior reviewed commit to the current head;
- findings from that review that are unresolved or cannot be proven resolved;
  and
- whether the prior reviewed commit is still an ancestor of the current head.

GitHub thread identifiers provide resolution state directly. Forgejo's REST
review-comment shape has no thread or parent identifier and stores the resolver
only on the conversation root. Therefore a missing `resolver` on an individual
comment never proves that its thread is unresolved. Preserve every comment from
the selected prior Forgejo review, mark thread resolution unknown, and recheck
every prior finding.

A force-push does not weaken the full-range review. If review history has no
unique prior commit, ask the user instead of guessing.

## Lens selection and model routing

The general lens always runs. The controller selects each other lens from the
actual diff and context:

- tests for new executable code, new or changed behavior, fixes, migrations,
  validation, or test changes;
- silent failures for errors, fallbacks, retries, default-on-failure behavior,
  asynchronous failure paths, optional access, or logging changes;
- comments for changed comments or documentation and for behavior changes that
  may make nearby comments stale;
- types for public or domain types, schemas, models, validation, state shapes,
  serialization, or API contracts;
- simplicity for non-trivial logic, new abstractions, cross-file refactors,
  deeply nested code, duplication, or mixed responsibilities.

Before every dispatch, assess that lens's risk and judgment load. Choose an
explicit model from the injected model ladder. High-risk work uses a stronger
rung; ordinary localized work uses the cheapest rung the dispatcher judges
capable. The skill names no provider or concrete model.

Applicable specialists run in parallel. A specialist failure receives one
retry. Use a stronger model when the failure reflects inadequate reasoning. A
second failure makes the review incomplete.

## Review lenses

### General review — always

Check correctness, regressions, requirements, project rules, architecture,
security, performance, concurrency, compatibility, and unintended side effects.

### Test review

Map every new executable path or changed behavior to a behavioral test. A test
file does not need to change only when the controller identifies an existing
test that exercises the behavior and would fail on regression. Otherwise the
missing test is `Important`.

Check negative cases, boundaries, errors, asynchronous behavior, and contract
coverage. Prefer behavior assertions over implementation coupling. Report TDD
chronology only when commit history proves it; combined commits do not prove
that TDD was skipped.

### Silent-failure review

Check swallowed errors, broad catches, unjustified fallbacks, hidden retries,
misleading defaults, missing cleanup, weak diagnostics, and user-visible errors
without actionable context. Do not assume every caught error must be logged;
follow the repository's error contract and verify the actual failure path.

### Comment review

Verify factual accuracy and lasting value. Code should communicate what it does
through naming and structure. Comments should preserve why, invariants,
constraints, or non-obvious context. Flag stale, misleading, redundant narration
and unnecessary inline comments.

### Type and DDD review

Check invalid states, encapsulation, validation boundaries, mutation safety,
serialization, and contract compatibility.

Apply DDD checks only when documentation or established repository structure
shows that DDD is already in use. Then check domain/application/infrastructure
dependency direction, aggregate boundaries, domain purity, repository
placement, and ubiquitous language. Never impose DDD on a non-DDD codebase.

### Simplicity and clean-code review

Check cohesion, naming, duplication, nesting, mixed responsibilities, needless
abstractions, and functions or classes that contain separable concerns. Do not
use rigid line-count thresholds. A clean-code issue is normally `Minor`; it is
`Important` only when it creates a concrete correctness or maintenance risk.
This lens is advisory and never edits code.

## Finding contract

Every proposed finding contains:

- stable identifier and source lens;
- severity: `Critical`, `Important`, or `Minor`;
- confidence score as an integer from 0 through 100;
- concise title;
- exact `file:line` in changed or directly traced code;
- concrete evidence and failure path or violated rule;
- user or maintenance impact;
- specific remedy; and
- verification performed.

Each report also lists strengths and items it cannot verify. The controller
checks every finding against code and context, runs targeted tests or static
checks where they add evidence, removes unsupported findings, and merges
duplicates. Conflicting specialist claims are investigated, not decided by
vote.

Unprovable concerns go under `Needs clarification`; they are not defects.

## Severity and formal verdict

- `Critical`: security compromise, data loss, outage, destructive behavior, or
  primary functionality broken. Blocking.
- `Important`: verified correctness defect, requirement miss, regression,
  missing behavioral test, silent failure, contract break, or architecture
  boundary violation with concrete risk. Blocking.
- `Minor`: useful non-blocking cleanup, clarity, documentation, or design
  follow-up.

Map the verified result to one formal forge action:

- any `Critical` or `Important` finding: **request changes**;
- no blockers, all configured required checks green, and zero or more `Minor`
  findings: **approve**; when no required checks are configured, the check
  condition is satisfied;
- incomplete evidence, pending or unavailable required checks, unresolved
  requirement conflict, or an applicable specialist still failed after its
  retry: **comment**.

A failing required check is `Important` and therefore requests changes.

Every `Minor` finding appears in a `Future follow-ups` section. The pull request
author may fold it into the current pull request or track it separately.

## Summary and inline comments

Every draft and posted review has one structured summary containing:

- reviewed head object identifier;
- scope and verification performed;
- strengths;
- blocking findings;
- needs-clarification items;
- future follow-ups; and
- recommended formal action.

Inline comments are conditional. Add them when at least one of these is true:

- changed behavior spans more than one repository-defined production module,
  such as a package, service, bounded context, or top-level component;
- the pull request touches authentication, authorization, secrets, payments,
  destructive operations, data migration, concurrency, or an external contract;
- the verified review contains at least three independent actionable findings.

An inline comment must attach to a changed line and benefit from local context.
It carries the stable finding identifier and concise local explanation. The
summary references that identifier without repeating the full prose. Simple
pull requests receive the summary only.

## Publication gate and safety

Show the user the exact formal action, full summary, and every proposed inline
comment. Posting requires explicit approval of that draft. If the user declines,
post nothing and remove the temporary worktree and disposable ref.

Validate all inline positions before the first write. Use an atomic pending or
batched review operation when the forge supports one. If atomic publication is
unavailable, ensure the complete summary contains every finding so inline
comments are supplemental. If any write partially succeeds, report exactly
what was posted, stop, and never retry blindly.

After a successful post, invoke `journal-update` and record the pull request,
reviewed head, formal action, blocker count, and follow-up count. Do not wait for
a separate request. Then remove the temporary worktree and disposable ref.

## Failure handling

Missing authentication, an unsupported or ambiguous remote, an unresolved pull
request, or failure to prove the exact head forbids every publication action.

A requirement conflict pauses analysis and goes to the user. If the conflict
remains unresolved, the controller may offer only a comment draft that states
the ambiguity. A second failure from an applicable specialist also permits only
a comment draft that names the incomplete lens. Neither condition permits
approve or request-changes.

Required checks that are pending or unavailable permit a comment-only draft.
Required checks that fail block approval. An API response with the wrong shape,
a paged response that makes no progress, an incomplete combined-status set, or
a selected prior review with no commit identity makes the packet incomplete.
The collector exits nonzero and retains diagnostic packet files; the controller
never guesses around the missing evidence.

Local verification uses existing project tooling without mutating dependency
manifests or committing changes. Unavailable local tooling is reported; it is
never guessed around.

Cleanup failure is reported with the remaining path or ref. It does not erase a
successfully posted review.

## Testing

Use TDD for implementation.

1. Extend `tests/flow-skills.test.mjs` first. Expect the new skill, required
   doctrine phrases, and the 120-line family-wide cap. Run it and confirm red.
2. Add a focused structural test for the new skill and references. It checks
   trigger exclusions, reference integrity, both forges, exact-head checks,
   lenses, dynamic model routing, TDD and conditional DDD rules, clean-code
   guidance, severity mapping, future follow-ups, publication approval, formal
   actions, journaling, and the 120-line skill cap. Run it and confirm red.
3. Add a Forgejo collector behavior test with fake `tea`, `jq`, and `timeout`
   executables. Prove that nonpaged endpoints are called once, paged endpoints
   terminate and merge every page, repeated or over-limit pages fail, later
   status pages are retained, malformed key types and unchecked identifier
   extraction fail, API-order verdict selection survives differing timezone
   offsets, request and pending records cannot replace a submitted verdict, and
   resolver-less replies are not classified as unresolved. Run it and confirm
   red.
4. Add the minimal skill, references, and collector. Run focused tests to green.
5. Run `bash tests/run.sh` and diagnostics on every edited source or test file.
6. Compare the final diff against this specification before completion.

Required test phrases must be short enough to survive manual prose reflow or be
matched after whitespace normalization.

Do not build a large evaluation harness. Mark field validation as pending until
the skill completes two or three clean real-world pull request reviews.

## Provenance

Methodology is inspired by Anthropic's `pr-review-toolkit` at:

- <https://github.com/anthropics/claude-code/tree/main/plugins/pr-review-toolkit>
- reviewed upstream commit:
  `8a8e81d098cbd0fae4ee5b9c853542945fe87016`

The implementation uses freshly written concise wording. It does not copy the
upstream agent prompts verbatim.

## Acceptance criteria

- Pi discovers `flow-reviewing-prs` through `shared/skills/`.
- The skill reviews only existing pull requests and preserves retrieval trigger
  semantics.
- GitHub and Forgejo workflows both have explicit operations.
- Forgejo collection pages only supported endpoints, bounds requests and page
  count, validates stable-key types, reads every status page, preserves API
  order when selecting a prior verdict, ignores request records, and never
  infers thread state from a resolver-less reply.
- The active checkout is unchanged throughout review.
- No code is inspected before exact-head verification.
- The remote head is verified again immediately before publication.
- The general lens always runs; other lenses run only when applicable.
- The dispatcher selects explicit models from the injected ladder by risk.
- New code or behavior without proven behavioral coverage is blocking.
- Existing DDD boundaries are reviewed without imposing DDD elsewhere.
- Clean-code and comment quality are reviewed without arbitrary size limits.
- Every published defect was independently verified by the controller.
- Critical and Important findings request changes; Minor findings are retained
  as future follow-ups.
- Formal approve, request-changes, and comment actions are supported.
- The user approves the exact publication draft before any review write.
- A moved head invalidates the draft and prevents stale publication.
- Successful publication is journaled and temporary review state is removed.
- All flow skill files fit the 120-line family ceiling.
- The full repository test suite passes.
