# Slim `pi-*` Skill Set — Design

**Date:** 2026-07-31
**Status:** Approved

## Problem

The pi harness (ai-stack's cheap/local fallback) currently runs upstream
[obra/superpowers](https://github.com/obra/superpowers) as a pi package. Three
problems in daily use:

1. **Token weight.** The upstream skills total ~3,200 lines of SKILL.md. pi
   sessions run on cheap models (Qwen Token Plan, Codex low tiers) where that
   weight matters.
2. **Small-model compliance.** The skills are long, rationale-heavy, and tuned
   for Claude. Cheap models follow short, direct commands better than long
   arguments.
3. **Claude Code assumptions.** Upstream bakes in Claude Code tool names and
   subagent mechanics that degrade on pi.

This reverses the earlier decision (Field-Test Report I) to retire the native
`pi-*` set in favor of upstream. That decision compared a _heavyweight_ native
set against upstream on the same harness. This design targets the problems
upstream itself has on pi: weight, compliance, and harness fit.

## Goal

Replace the `git:github.com/obra/superpowers` package with a slim skill set
written for small models, living in `ai-stack/pi/skills/`. Keep
`@tintinweb/pi-subagents` as the dispatch tool. Port in one pass; validate
with light field trials afterwards.

## The skill set

Eight skills, ~500 lines total.

| Skill                | Ported from                                        | Budget    |
| -------------------- | -------------------------------------------------- | --------- |
| `pi-using-skills`    | using-superpowers                                  | ~30 lines |
| `pi-brainstorming`   | brainstorming                                      | ~50       |
| `pi-writing-plans`   | writing-plans                                      | ~50       |
| `pi-executing-plans` | executing-plans + subagent-driven-development      | ~70       |
| `pi-tdd`             | test-driven-development                            | ~50       |
| `pi-debugging`       | systematic-debugging                               | ~50       |
| `pi-verification`    | verification-before-completion                     | ~30       |
| `pi-finishing`       | finishing-a-development-branch + requesting-review | ~40       |

Cut entirely:

- `writing-skills` — skills are authored on Claude Code, not on pi.
- `using-git-worktrees` — niche on pi.
- `dispatching-parallel-agents` — parallel dispatch on cheap models
  multiplies failure.
- `receiving-code-review` — its discipline (verify feedback before
  implementing; correctness over agreement) shrinks to a few lines inside
  `pi-executing-plans`.

## Execution model

`pi-executing-plans` is the single orchestration skill. Per task:

1. Dispatch one **implementer** subagent on the cheap ladder rung.
2. Dispatch one **combined reviewer** subagent on a higher rung. One pass
   checks both spec compliance and code quality.
3. Fix loop: implementer subagent fixes findings, reviewer re-checks.
4. Commit.

Rules:

- The main session orchestrates only. It never writes code.
- Dispatches are always sequential, single dispatches — never batches.
  Field reports show batch dispatch is where cheap models break.
- One final whole-branch review before `pi-finishing`.

## Writing style rules

This is what "slim" means:

- Short imperative sentences. Hard rules, minimal rationale.
- No Claude Code assumptions: pi tool names natively; no `Task` tool, no
  plugin paths.
- Hard cap ~80 lines per skill. No rationalization tables, no long dialogue
  examples.
- Model choice expressed as ladder rungs ("cheap rung implements, middle
  rung reviews"). The `model-ladder.ts` extension injects concrete model
  names per provider.

## Interop with superpowers on Claude Code

Specs and plans are written to the same paths superpowers uses:
`docs/superpowers/specs/`, `docs/superpowers/plans/`. The same project is
worked from both harnesses; a plan written on either side stays executable
on the other.

## Glue

- `pi/extensions/pi-skills.ts` — modeled on upstream's `superpowers.ts`,
  simplified: `resources_discover` registers `pi/skills/`; the
  `pi-using-skills` bootstrap is injected at session start and after
  compaction.
- `pi/settings.example.json` — remove the superpowers package; add the new
  extension.
- `pi/README.md` — update the workflow-layer section to record why the
  "just run upstream" decision is reversed (token weight, small-model
  compliance, Claude Code assumptions).

## Validation

No eval harness. Light field trials on real pi sessions; the set is stable
after 2–3 clean field uses.
