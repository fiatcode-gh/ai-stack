# Slim `pi-*` Skill Set Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the slim `pi-*` skill set (8 skills + glue extension) that replaces upstream superpowers on the pi harness.

**Architecture:** Eight small SKILL.md files under `pi/skills/`, each a distillation of an upstream superpowers skill rewritten for small models. One pi extension (`pi/extensions/pi-skills.ts`) registers the skills directory and injects the `pi-using-skills` bootstrap into context. Dependency-free node tests guard structure and content, following the existing `tests/model-ladder.test.mjs` style.

**Tech Stack:** Markdown skills, TypeScript pi extension (loaded via Node native type-stripping), plain-node `.mjs` tests, prettier.

**Spec:** `docs/superpowers/specs/2026-07-31-pi-slim-skills-design.md`

## Global Constraints

- Every skill lives at `pi/skills/<name>/SKILL.md`; frontmatter `name:` equals the directory name; `description:` starts with `Use when`.
- Hard cap: 80 lines per SKILL.md (after prettier).
- Style: short imperative sentences; hard rules with minimal rationale; no rationalization tables; no long dialogue examples.
- Forbidden strings in any skill file: `TodoWrite`, `Claude Code`, `Skill tool`, `superpowers:` (pi skills reference each other by `pi-*` name; `docs/superpowers/...` paths are fine — they contain no colon).
- Spec and plan output paths inside the skills are `docs/superpowers/specs/` and `docs/superpowers/plans/` (interop with superpowers on Claude Code).
- Subagent doctrine: one dispatch at a time, sequential, never parallel or batched.
- Run `npx prettier --write` on every created/modified file before committing. Conventional-commit messages.
- Tests are dependency-free node scripts printing `ok   - ` / `FAIL - ` lines and exiting 1 on failure (match `tests/model-ladder.test.mjs`).

---

### Task 1: Test scaffold + `pi-using-skills`

**Files:**

- Create: `tests/pi-skills.test.mjs`
- Create: `pi/skills/pi-using-skills/SKILL.md`

**Interfaces:**

- Produces: `tests/pi-skills.test.mjs` with an `EXPECTED` object (`{ [skillName]: [mustContainPhrases] }`) and a per-skill structural checker. Tasks 2–8 add one entry each to `EXPECTED`.

- [ ] **Step 1: Write the failing test**

Create `tests/pi-skills.test.mjs` with exactly:

```js
// Structural tests for the slim pi-* skill set under pi/skills/.
// Dependency-free. Run: node tests/pi-skills.test.mjs
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const skillsDir = path.resolve(here, "../pi/skills");

let n = 0;
let fails = 0;
function check(name, cond) {
  n++;
  if (cond) console.log(`ok   - ${name}`);
  else {
    fails++;
    console.log(`FAIL - ${name}`);
  }
}

// Skill name -> phrases its SKILL.md must contain. Tasks append entries here.
const EXPECTED = {
  "pi-using-skills": [
    "BEFORE any response or action",
    "pi-brainstorming",
    "pi-writing-plans",
    "pi-executing-plans",
    "pi-tdd",
    "pi-debugging",
    "pi-verification",
    "pi-finishing",
  ],
};

const FORBIDDEN = ["TodoWrite", "Claude Code", "Skill tool", "superpowers:"];

for (const [name, mustContain] of Object.entries(EXPECTED)) {
  const file = path.join(skillsDir, name, "SKILL.md");
  const exists = existsSync(file);
  check(`${name}: SKILL.md exists`, exists);
  if (!exists) continue;
  const text = readFileSync(file, "utf8");
  check(`${name}: <= 80 lines`, text.split("\n").length <= 80);
  const fm = text.match(/^---\n([\s\S]*?)\n---\n/);
  check(`${name}: has frontmatter`, Boolean(fm));
  check(
    `${name}: frontmatter name matches dir`,
    Boolean(fm) && fm[1].includes(`name: ${name}`),
  );
  check(
    `${name}: description starts with "Use when"`,
    Boolean(fm) && /description: Use when/.test(fm[1]),
  );
  for (const bad of FORBIDDEN)
    check(`${name}: no "${bad}"`, !text.includes(bad));
  for (const phrase of mustContain)
    check(`${name}: contains "${phrase.slice(0, 40)}"`, text.includes(phrase));
}

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/pi-skills.test.mjs`
Expected: FAIL on `pi-using-skills: SKILL.md exists`, exit code 1.

- [ ] **Step 3: Write the skill**

Create `pi/skills/pi-using-skills/SKILL.md` with exactly:

```markdown
---
name: pi-using-skills
description: Use when starting any conversation or task - how to find and follow the pi skill set before any response or action
---

# Using pi skills

Check for a relevant skill BEFORE any response or action - including
clarifying questions. If a skill might apply, read it and follow it.

## How to use a skill

1. Open the skill with `read`: `<skills-dir>/<skill-name>/SKILL.md`.
   The skills directory is named at the end of this bootstrap.
2. Announce: "Using <skill-name> to <purpose>".
3. Follow every step in order. Do not skip steps.

## The skill set

| Skill              | Read it when                                                              |
| ------------------ | ------------------------------------------------------------------------- |
| pi-brainstorming   | The user wants to build or change something and no approved design exists |
| pi-writing-plans   | An approved design (spec) exists and no plan exists                       |
| pi-executing-plans | An approved plan exists and you must implement it                         |
| pi-tdd             | You (or a subagent) are about to write implementation code                |
| pi-debugging       | A bug, test failure, or unexpected behavior appears                       |
| pi-verification    | You are about to claim work is done, fixed, or passing                    |
| pi-finishing       | All tasks are complete and the branch must be integrated                  |

## Rules

- Process order: design, then plan, then execute. Never skip ahead to code.
- Questions are tasks too. Check for a skill before answering.
- Direct instructions from the user override skills.
- Skills bind subagents too: name the skill file path in every dispatch prompt.
```

- [ ] **Step 4: Format and verify it passes**

Run: `npx prettier --write tests/pi-skills.test.mjs pi/skills/pi-using-skills/SKILL.md && node tests/pi-skills.test.mjs`
Expected: all checks `ok`, exit 0.

- [ ] **Step 5: Commit**

```bash
git add tests/pi-skills.test.mjs pi/skills/pi-using-skills/SKILL.md
git commit -m "feat(pi): add pi-using-skills + skill test scaffold"
```

---

### Task 2: `pi-brainstorming`

**Files:**

- Create: `pi/skills/pi-brainstorming/SKILL.md`
- Modify: `tests/pi-skills.test.mjs` (EXPECTED entry)

**Interfaces:**

- Consumes: `EXPECTED` object from Task 1.

- [ ] **Step 1: Write the failing test**

Add to `EXPECTED` in `tests/pi-skills.test.mjs`:

```js
	"pi-brainstorming": ["HARD GATE", "ONE at a time", "docs/superpowers/specs/"],
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/pi-skills.test.mjs`
Expected: FAIL on `pi-brainstorming: SKILL.md exists`, exit 1.

- [ ] **Step 3: Write the skill**

Create `pi/skills/pi-brainstorming/SKILL.md` with exactly:

```markdown
---
name: pi-brainstorming
description: Use when the user wants to create or change features or behavior and no approved design exists - turns an idea into an approved spec
---

# Brainstorming

Turn an idea into an approved design before any code exists.

HARD GATE: no implementation, no scaffolding, no code until the user
approves the design. This applies to every project, however simple.

## Steps

1. Explore the project first: `ls`, read relevant files, `git log --oneline -15`.
2. Ask clarifying questions ONE at a time. Cover purpose, constraints,
   and success criteria. Prefer multiple-choice questions.
3. Propose 2-3 approaches with trade-offs. Name your recommendation and why.
4. Present the design in short sections. Ask after each section whether
   it is right. Cover: architecture, components, data flow, error
   handling, testing.
5. Cut everything not needed now.
6. On approval, write the spec to
   `docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md` and commit it.
7. Self-check the spec: no TBD or TODO, no contradictions, no requirement
   that can be read two ways. Fix problems inline.
8. Ask the user to review the spec file. Wait for approval.
9. Then read pi-writing-plans and follow it.

## Rules

- One question per message.
- Do not start designing while requirements are unclear.
- Simple projects still get a design; it may be a few sentences.
```

- [ ] **Step 4: Format and verify it passes**

Run: `npx prettier --write pi/skills/pi-brainstorming/SKILL.md tests/pi-skills.test.mjs && node tests/pi-skills.test.mjs`
Expected: all `ok`, exit 0.

- [ ] **Step 5: Commit**

```bash
git add pi/skills/pi-brainstorming/SKILL.md tests/pi-skills.test.mjs
git commit -m "feat(pi): add pi-brainstorming skill"
```

---

### Task 3: `pi-writing-plans`

**Files:**

- Create: `pi/skills/pi-writing-plans/SKILL.md`
- Modify: `tests/pi-skills.test.mjs` (EXPECTED entry)

**Interfaces:**

- Produces: the plan format (`- [ ]` checkbox steps) that `pi-executing-plans` (Task 7) tracks progress in.

- [ ] **Step 1: Write the failing test**

Add to `EXPECTED`:

```js
	"pi-writing-plans": ["No placeholders", "docs/superpowers/plans/", "- [ ]"],
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/pi-skills.test.mjs`
Expected: FAIL on `pi-writing-plans: SKILL.md exists`, exit 1.

- [ ] **Step 3: Write the skill**

Create `pi/skills/pi-writing-plans/SKILL.md` with exactly:

```markdown
---
name: pi-writing-plans
description: Use when an approved spec exists for multi-step work and no plan exists - produces a task-by-task implementation plan
---

# Writing plans

Write a plan so complete that an engineer with zero context can execute
it. Save it to `docs/superpowers/plans/YYYY-MM-DD-<name>.md` and commit.

## Plan header (required)

    # <Feature> Implementation Plan

    > Execute with pi-executing-plans, task by task.

    **Goal:** <one sentence>
    **Spec:** <path to the spec>

    ## Global constraints

    <project-wide rules from the spec, one line each, exact values verbatim>

## Task format (required, per task)

    ### Task N: <name>

    **Files:** every file to create or modify, exact paths.

    - [ ] Write the failing test (include the actual test code)
    - [ ] Run it, confirm it fails
    - [ ] Write the minimal implementation (include the actual code)
    - [ ] Run the tests, confirm they pass
    - [ ] Commit (exact git command, conventional-commit message)

## Rules

- No placeholders. Never write "TBD", "handle errors appropriately",
  or "similar to Task N". Write the real content in every task.
- Each task is independently testable and ends in a commit.
- Keep tasks small: minutes of work, not hours.
- After writing, check the plan against the spec section by section.
  Every requirement needs a task. Fix gaps before showing the user.
- Stop after saving the plan. Ask the user to approve it, then read
  pi-executing-plans and follow it.
```

- [ ] **Step 4: Format and verify it passes**

Run: `npx prettier --write pi/skills/pi-writing-plans/SKILL.md tests/pi-skills.test.mjs && node tests/pi-skills.test.mjs`
Expected: all `ok`, exit 0.

- [ ] **Step 5: Commit**

```bash
git add pi/skills/pi-writing-plans/SKILL.md tests/pi-skills.test.mjs
git commit -m "feat(pi): add pi-writing-plans skill"
```

---

### Task 4: `pi-tdd`

**Files:**

- Create: `pi/skills/pi-tdd/SKILL.md`
- Modify: `tests/pi-skills.test.mjs` (EXPECTED entry)

- [ ] **Step 1: Write the failing test**

Add to `EXPECTED`:

```js
	"pi-tdd": ["NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST", "Watch it fail"],
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/pi-skills.test.mjs`
Expected: FAIL on `pi-tdd: SKILL.md exists`, exit 1.

- [ ] **Step 3: Write the skill**

Create `pi/skills/pi-tdd/SKILL.md` with exactly:

```markdown
---
name: pi-tdd
description: Use when about to write any implementation code, before writing it - red, green, refactor with mandatory verification
---

# Test-driven development

NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST.

Wrote code before the test? Delete it and start over. Do not keep it
as reference.

## The cycle

1. RED - write one minimal test for one behavior. Clear name. Test
   real code, not mocks, unless unavoidable.
2. Run the test. Watch it fail. Confirm it fails because the feature
   is missing, not because of a typo. A test that passes immediately
   tests nothing - fix the test.
3. GREEN - write the smallest code that makes it pass. No extra
   features, no options nobody asked for.
4. Run the test. Watch it pass. Run the whole suite - everything else
   stays green. Output clean, no warnings.
5. REFACTOR - remove duplication, improve names. Tests stay green.
6. Repeat for the next behavior.

## Rules

- Test failed? Fix the code, not the test.
- Bug fix = first write a failing test that reproduces the bug.
- "Too simple to test" is false. Simple code breaks too.
- "I will add tests after" is false. Tests written after pass
  immediately and prove nothing.
- One behavior per test. An "and" in the test name means split it.
- Hard to test = design problem. Simplify the interface.

## Done checklist

- Every new function has a test you watched fail first.
- The full suite passes with clean output.
```

- [ ] **Step 4: Format and verify it passes**

Run: `npx prettier --write pi/skills/pi-tdd/SKILL.md tests/pi-skills.test.mjs && node tests/pi-skills.test.mjs`
Expected: all `ok`, exit 0.

- [ ] **Step 5: Commit**

```bash
git add pi/skills/pi-tdd/SKILL.md tests/pi-skills.test.mjs
git commit -m "feat(pi): add pi-tdd skill"
```

---

### Task 5: `pi-debugging`

**Files:**

- Create: `pi/skills/pi-debugging/SKILL.md`
- Modify: `tests/pi-skills.test.mjs` (EXPECTED entry)

- [ ] **Step 1: Write the failing test**

Add to `EXPECTED`:

```js
	"pi-debugging": ["NO FIX WITHOUT ROOT CAUSE FIRST", "3 failed fix attempts"],
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/pi-skills.test.mjs`
Expected: FAIL on `pi-debugging: SKILL.md exists`, exit 1.

- [ ] **Step 3: Write the skill**

Create `pi/skills/pi-debugging/SKILL.md` with exactly:

```markdown
---
name: pi-debugging
description: Use when hitting any bug, test failure, or unexpected behavior, before proposing any fix - root cause first
---

# Systematic debugging

NO FIX WITHOUT ROOT CAUSE FIRST. A fix for a symptom is a failure.

## Phase 1 - investigate

1. Read the full error message and stack trace. Slowly.
2. Reproduce it reliably. Cannot reproduce? Gather data; do not guess.
3. Check what changed: `git diff`, `git log`, new dependencies, config.
4. Multi-component systems: log the data at each boundary, run once,
   and find WHICH layer breaks before touching anything.
5. Trace the bad value backward to where it originates. Fix at the
   source, not where it crashed.

## Phase 2 - compare

Find similar working code in the same codebase. List every difference
between working and broken. Never assume "that cannot matter".

## Phase 3 - hypothesize

State one hypothesis: "X is the root cause because Y". Test it with
the smallest possible change. One variable at a time. Wrong? Form a
new hypothesis. Do not stack fixes.

## Phase 4 - fix

1. Write a failing test that reproduces the bug (read pi-tdd).
2. One fix, at the root cause. No "while I am here" changes.
3. Verify: the test passes and nothing else broke (read pi-verification).

## Stop rules

- Caught yourself thinking "just try X and see"? Return to Phase 1.
- 3 failed fix attempts = the architecture is in question. Stop and
  discuss with the user. Do not attempt fix number 4.
```

- [ ] **Step 4: Format and verify it passes**

Run: `npx prettier --write pi/skills/pi-debugging/SKILL.md tests/pi-skills.test.mjs && node tests/pi-skills.test.mjs`
Expected: all `ok`, exit 0.

- [ ] **Step 5: Commit**

```bash
git add pi/skills/pi-debugging/SKILL.md tests/pi-skills.test.mjs
git commit -m "feat(pi): add pi-debugging skill"
```

---

### Task 6: `pi-verification`

**Files:**

- Create: `pi/skills/pi-verification/SKILL.md`
- Modify: `tests/pi-skills.test.mjs` (EXPECTED entry)

- [ ] **Step 1: Write the failing test**

Add to `EXPECTED`:

```js
	"pi-verification": ["NO CLAIM WITHOUT FRESH EVIDENCE", "git diff"],
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/pi-skills.test.mjs`
Expected: FAIL on `pi-verification: SKILL.md exists`, exit 1.

- [ ] **Step 3: Write the skill**

Create `pi/skills/pi-verification/SKILL.md` with exactly:

```markdown
---
name: pi-verification
description: Use when about to claim work is complete, fixed, or passing, before committing or reporting - evidence before claims
---

# Verification before completion

NO CLAIM WITHOUT FRESH EVIDENCE FROM THIS MESSAGE.

## The gate

Before saying done, fixed, passing, or working:

1. Name the command that proves the claim.
2. Run the full command now. Not a partial run, not an old run.
3. Read the whole output. Check the exit code. Count failures.
4. Output confirms the claim: state the claim with the evidence.
   Output does not: state the actual status with the evidence.

## What proves what

- "Tests pass" = the full test command, 0 failures, run in this message.
- "Build works" = the build command, exit 0.
- "Bug fixed" = the original symptom re-tested and gone.
- "Subagent finished it" = you ran `git diff` and saw the changes.
  A subagent's own success report proves nothing.

## Banned without evidence

"Should work", "probably passes", "looks correct", "Done!",
and every synonym. Rephrasing a claim does not exempt it.
```

- [ ] **Step 4: Format and verify it passes**

Run: `npx prettier --write pi/skills/pi-verification/SKILL.md tests/pi-skills.test.mjs && node tests/pi-skills.test.mjs`
Expected: all `ok`, exit 0.

- [ ] **Step 5: Commit**

```bash
git add pi/skills/pi-verification/SKILL.md tests/pi-skills.test.mjs
git commit -m "feat(pi): add pi-verification skill"
```

---

### Task 7: `pi-executing-plans`

**Files:**

- Create: `pi/skills/pi-executing-plans/SKILL.md`
- Modify: `tests/pi-skills.test.mjs` (EXPECTED entry)

**Interfaces:**

- Consumes: the checkbox plan format from `pi-writing-plans` (Task 3); the `Agent` tool from `@tintinweb/pi-subagents`; ladder rungs from `pi/extensions/model-ladder.ts`.

- [ ] **Step 1: Write the failing test**

Add to `EXPECTED`:

```js
	"pi-executing-plans": ["never write code yourself", "One dispatch at a time", "`Agent` tool", "fix round"],
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/pi-skills.test.mjs`
Expected: FAIL on `pi-executing-plans: SKILL.md exists`, exit 1.

- [ ] **Step 3: Write the skill**

Create `pi/skills/pi-executing-plans/SKILL.md` with exactly:

```markdown
---
name: pi-executing-plans
description: Use when an approved implementation plan exists - orchestrate implementer and reviewer subagents task by task
---

# Executing plans

You are the orchestrator. You never write code yourself. Subagents
implement and review; you dispatch, judge, and track progress.

## Setup

1. Never work on main/master without explicit user consent. Create a
   branch: `git checkout -b <feature-name>`.
2. Read the plan file once. Note its global constraints.
3. Record the branch base: `git rev-parse HEAD` (call it MERGE_BASE).

## Per task, in plan order

1. Record BASE: `git rev-parse HEAD`.
2. Dispatch ONE implementer with the `Agent` tool on the cheap ladder
   rung. The prompt contains, in this order: the full task text pasted
   from the plan; the plan's global constraints; interfaces from
   earlier tasks it needs; then these instructions:
   "Read <skills-dir>/pi-tdd/SKILL.md first and follow it. Work only
   on this task. Commit when green. Report: status (DONE or BLOCKED),
   commit hashes, test command and its output."
3. BLOCKED? Give the missing context and re-dispatch. Still blocked:
   stop and ask the user.
4. Verify the report yourself: `git diff BASE..HEAD --stat` shows real
   changes and the reported test output shows passing tests.
5. Dispatch ONE reviewer on the middle ladder rung. The prompt:
   "Review commits BASE..HEAD (run `git diff BASE..HEAD`) against this
   task spec: <task text + global constraints>. Check BOTH: (1) spec
   compliance - everything required, nothing extra; (2) code quality -
   correctness, tests that assert real behavior, no dead code.
   Report APPROVED, or findings as Critical/Important/Minor with
   file:line."
6. Critical or Important findings start a fix round: re-dispatch the
   implementer with the findings verbatim, then re-review the fix.
   Maximum 3 fix rounds; round 3 uses the top-rung implementer. Still
   failing: stop and report to the user. Minor findings: record them
   at the end of the plan file; they never loop.
7. Edit the plan file and check the task's boxes. The plan file is the
   progress record - it survives context compaction. After compaction,
   trust the checked boxes and `git log` over memory.

## Dispatch rules

- One dispatch at a time, always sequential. Never parallel or batched.
- Always pass `model` explicitly. The rung names map to concrete
  models in the model ladder in your context.
- Replace `<skills-dir>` with the skills directory from your bootstrap.
- Never paste session history into a dispatch.
- Reviewer findings are claims, not facts. A finding that contradicts
  the plan goes to the user: ask which governs.

## After the last task

1. Dispatch a final whole-branch review on the top ladder rung: same
   reviewer prompt over MERGE_BASE..HEAD, plus the recorded Minor
   findings for triage.
2. One fix dispatch for all findings, one re-review. Residual findings
   go to the user.
3. Read pi-finishing and follow it.
```

- [ ] **Step 4: Format and verify it passes**

Run: `npx prettier --write pi/skills/pi-executing-plans/SKILL.md tests/pi-skills.test.mjs && node tests/pi-skills.test.mjs`
Expected: all `ok`, exit 0.

- [ ] **Step 5: Commit**

```bash
git add pi/skills/pi-executing-plans/SKILL.md tests/pi-skills.test.mjs
git commit -m "feat(pi): add pi-executing-plans skill"
```

---

### Task 8: `pi-finishing`

**Files:**

- Create: `pi/skills/pi-finishing/SKILL.md`
- Modify: `tests/pi-skills.test.mjs` (EXPECTED entry)

- [ ] **Step 1: Write the failing test**

Add to `EXPECTED`:

```js
	"pi-finishing": ["Merge back to", "discard", "full test suite"],
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/pi-skills.test.mjs`
Expected: FAIL on `pi-finishing: SKILL.md exists`, exit 1.

- [ ] **Step 3: Write the skill**

Create `pi/skills/pi-finishing/SKILL.md` with exactly:

```markdown
---
name: pi-finishing
description: Use when implementation is complete and reviewed and the branch must be integrated - verify, present options, execute, clean up
---

# Finishing a branch

## Steps

1. Run the full test suite now. Failures: stop, report them, fix
   before anything else. The menu comes only after a green suite.
2. Confirm the base branch (usually main). Unsure? Ask: "This branch
   split from <guess> - correct?".
3. Present exactly these options and wait for the answer:

   1. Merge back to <base> locally
   2. Push and create a Pull Request
   3. Keep the branch as-is

4. Execute the choice:
   - Merge: `git checkout <base> && git pull && git merge <branch>`,
     then run the full test suite on the merged result. Green:
     `git branch -d <branch>`. Red: stop and investigate - nothing
     was pushed, the merge is local and recoverable.
   - PR: `git push -u origin <branch>`, open the PR with the forge
     CLI (`tea` for git.fiatcode.dev, `gh` for GitHub), report the URL.
   - Keep: report the branch name and stop.

## Rules

- Integration is the user's decision. Never merge without the menu.
- Delete work only if the user literally types `discard` after you
  list exactly what will be deleted.
- A red merged result stops everything.
```

- [ ] **Step 4: Format and verify it passes**

Run: `npx prettier --write pi/skills/pi-finishing/SKILL.md tests/pi-skills.test.mjs && node tests/pi-skills.test.mjs`
Expected: all `ok`, exit 0.

- [ ] **Step 5: Commit**

```bash
git add pi/skills/pi-finishing/SKILL.md tests/pi-skills.test.mjs
git commit -m "feat(pi): add pi-finishing skill"
```

---

### Task 9: `pi-skills.ts` extension

**Files:**

- Create: `pi/extensions/pi-skills.ts`
- Create: `tests/pi-skills-extension.test.mjs`

**Interfaces:**

- Consumes: `pi/skills/pi-using-skills/SKILL.md` (Task 1).
- Produces: default-export extension registered in settings (Task 10); named exports `getBootstrapContent()`, `stripFrontmatter()`, `skillsDir` for tests.

- [ ] **Step 1: Write the failing test**

Create `tests/pi-skills-extension.test.mjs` with exactly:

```js
// Tests for pi/extensions/pi-skills.ts. Dependency-free: Node's native TS
// type-stripping loads the .ts directly (only import type is erased).
// Run: node tests/pi-skills-extension.test.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import piSkills, {
  getBootstrapContent,
  skillsDir,
  stripFrontmatter,
} from "../pi/extensions/pi-skills.ts";

const here = path.dirname(fileURLToPath(import.meta.url));

let n = 0;
let fails = 0;
function check(name, cond) {
  n++;
  if (cond) console.log(`ok   - ${name}`);
  else {
    fails++;
    console.log(`FAIL - ${name}`);
  }
}

check("default export is a function", typeof piSkills === "function");
check(
  "skillsDir points at pi/skills",
  skillsDir === path.resolve(here, "../pi/skills"),
);
check(
  "stripFrontmatter drops frontmatter",
  stripFrontmatter("---\na: b\n---\nbody") === "body",
);
check(
  "stripFrontmatter passes plain text through",
  stripFrontmatter("body only") === "body only",
);

const bootstrap = getBootstrapContent();
check("bootstrap loads", typeof bootstrap === "string");
check("bootstrap has marker", bootstrap.includes("pi-using-skills bootstrap"));
check(
  "bootstrap names the skills directory",
  bootstrap.includes(`Skills directory: ${skillsDir}`),
);
check(
  "bootstrap carries the skill body",
  bootstrap.includes("BEFORE any response or action"),
);
check(
  "bootstrap has no frontmatter",
  !bootstrap.includes("name: pi-using-skills"),
);

const handlers = {};
piSkills({ on: (event, fn) => (handlers[event] = fn) });
check(
  "registers resources_discover",
  typeof handlers.resources_discover === "function",
);
const resources = await handlers.resources_discover();
check(
  "resources_discover registers pi/skills",
  Array.isArray(resources.skillPaths) && resources.skillPaths[0] === skillsDir,
);

const fresh = [{ role: "user", content: "hi" }];
const injected = await handlers.context({ messages: fresh });
check(
  "context injects the bootstrap",
  injected.messages.length === 2 &&
    injected.messages[0].content[0].text.includes("pi-using-skills bootstrap"),
);
check("original message preserved", injected.messages[1] === fresh[0]);
const again = await handlers.context({ messages: injected.messages });
check("no duplicate injection", again === undefined);

await handlers.agent_end();
check(
  "disarmed after agent_end",
  (await handlers.context({
    messages: [{ role: "user", content: "next" }],
  })) === undefined,
);
await handlers.session_compact();
check(
  "re-arms after compaction",
  (await handlers.context({
    messages: [{ role: "user", content: "post-compact" }],
  })) !== undefined,
);
await handlers.agent_end();
await handlers.session_start();
check(
  "re-arms after session_start",
  (await handlers.context({
    messages: [{ role: "user", content: "resume" }],
  })) !== undefined,
);

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/pi-skills-extension.test.mjs`
Expected: FAIL — module not found (`pi/extensions/pi-skills.ts` does not exist).

- [ ] **Step 3: Write the extension**

Create `pi/extensions/pi-skills.ts` with exactly:

```ts
// Registers the slim pi-* skill set (pi/skills/) and injects the
// pi-using-skills bootstrap into context at session start and after
// compaction. Modeled on obra/superpowers' .pi extension, simplified.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const BOOTSTRAP_MARKER = "pi-using-skills bootstrap";

const extensionDir = dirname(fileURLToPath(import.meta.url));
export const skillsDir = resolve(extensionDir, "../skills");
const bootstrapSkillPath = resolve(skillsDir, "pi-using-skills", "SKILL.md");

let cachedBootstrap: string | null | undefined;

export function stripFrontmatter(content: string): string {
  const match = content.match(/^---\n[\s\S]*?\n---\n([\s\S]*)$/);
  return (match ? match[1] : content).trim();
}

export function getBootstrapContent(): string | null {
  if (cachedBootstrap !== undefined) return cachedBootstrap;
  try {
    const body = stripFrontmatter(readFileSync(bootstrapSkillPath, "utf8"));
    cachedBootstrap = `<EXTREMELY_IMPORTANT>
${BOOTSTRAP_MARKER}

The pi-using-skills skill is loaded below. Follow it now. Do not load
pi-using-skills again.

${body}

Skills directory: ${skillsDir}
</EXTREMELY_IMPORTANT>`;
  } catch {
    cachedBootstrap = null;
  }
  return cachedBootstrap;
}

function messageContainsBootstrap(message: unknown): boolean {
  const content = (message as { content?: unknown }).content;
  if (typeof content === "string") return content.includes(BOOTSTRAP_MARKER);
  if (!Array.isArray(content)) return false;
  return content.some(
    (part) =>
      part &&
      typeof part === "object" &&
      (part as { type?: unknown }).type === "text" &&
      typeof (part as { text?: unknown }).text === "string" &&
      (part as { text: string }).text.includes(BOOTSTRAP_MARKER),
  );
}

function firstNonCompactionSummaryIndex(messages: unknown[]): number {
  let index = 0;
  while (
    (messages[index] as { role?: unknown } | undefined)?.role ===
    "compactionSummary"
  ) {
    index += 1;
  }
  return index;
}

export default function piSkillsExtension(pi: ExtensionAPI) {
  let injectBootstrap = true;

  pi.on("resources_discover", async () => ({ skillPaths: [skillsDir] }));
  pi.on("session_start", async () => {
    injectBootstrap = true;
  });
  pi.on("session_compact", async () => {
    injectBootstrap = true;
  });
  pi.on("agent_end", async () => {
    injectBootstrap = false;
  });

  pi.on("context", async (event) => {
    if (!injectBootstrap) return;
    if (event.messages.some(messageContainsBootstrap)) return;
    const bootstrap = getBootstrapContent();
    if (!bootstrap) return;

    const bootstrapMessage = {
      role: "user" as const,
      content: [{ type: "text" as const, text: bootstrap }],
      timestamp: Date.now(),
    };
    const insertAt = firstNonCompactionSummaryIndex(event.messages);
    return {
      messages: [
        ...event.messages.slice(0, insertAt),
        bootstrapMessage,
        ...event.messages.slice(insertAt),
      ],
    };
  });
}
```

- [ ] **Step 4: Format and verify it passes**

Run: `npx prettier --write pi/extensions/pi-skills.ts tests/pi-skills-extension.test.mjs && node tests/pi-skills-extension.test.mjs`
Expected: all `ok`, exit 0. Also run `node tests/pi-skills.test.mjs` — still green.

- [ ] **Step 5: Commit**

```bash
git add pi/extensions/pi-skills.ts tests/pi-skills-extension.test.mjs
git commit -m "feat(pi): pi-skills extension - skill discovery + bootstrap injection"
```

---

### Task 10: Wire-up — settings, test runner, README

**Files:**

- Modify: `tests/run.sh` (add the two new tests)
- Modify: `pi/settings.example.json` (drop upstream superpowers, add the extension)
- Modify: `pi/README.md` (workflow-layer section)

- [ ] **Step 1: Add the tests to the runner**

In `tests/run.sh`, after the `explore-upstream-drift.test.mjs` line, add:

```sh

printf '\n'
node "$HERE/pi-skills.test.mjs"

printf '\n'
node "$HERE/pi-skills-extension.test.mjs"
```

- [ ] **Step 2: Run the runner to verify the new suites are wired in**

Run: `sh tests/run.sh`
Expected: every suite green, including the two new ones, exit 0. (If any pre-existing suite fails, stop and report — do not proceed on a red baseline.)

- [ ] **Step 3: Update `pi/settings.example.json`**

- Remove the line `"git:github.com/obra/superpowers",` from `packages`.
- Add `"~/Development/Projects/fiatcode/ai-stack/pi/extensions/pi-skills.ts"` to `extensions` (after `statusline.ts`).

- [ ] **Step 4: Update `pi/README.md`**

Replace the "What runs the workflow" section — the paragraph beginning `The pi workflow layer is **upstream [obra/superpowers]...` and the blockquote that follows it (through `See "History" below.`) — with:

```markdown
The pi workflow layer is the **slim `pi-*` skill set** in [`skills/`](skills/):
eight skills (~500 lines total) distilled from
[obra/superpowers](https://github.com/obra/superpowers) and rewritten for the
small models pi runs on — short imperative rules, no Claude Code tool
assumptions, subagent dispatch through `@tintinweb/pi-subagents` with one
implementer plus one combined reviewer per task, always sequential.

> This reverses the earlier "just run upstream superpowers" decision (see
> History). Upstream on pi had three problems in daily use: ~3,200 lines of
> skill text weigh on small-model context; long rationale-heavy prose gets
> ignored by cheap models; and Claude Code tool assumptions degrade on pi.
> Design: `docs/superpowers/specs/2026-07-31-pi-slim-skills-design.md`.
```

Then update the sentence introducing the glue list (`pi/ now contributes only the thin, pi-specific glue superpowers can't carry:`) to:

```markdown
Alongside the skills, pi/ carries the harness glue:
```

And add this bullet to the glue list, before `ai-memory.ts`:

```markdown
- **`extensions/pi-skills.ts`** — registers `skills/` with pi's native skill
  system and injects the `pi-using-skills` bootstrap at session start and
  after compaction, so the skill-dispatch rule survives the whole session.
```

- [ ] **Step 5: Verify everything**

Run: `npx prettier --write tests/run.sh pi/settings.example.json pi/README.md && sh tests/run.sh`
Expected: all suites green, exit 0. Then run `node -e "JSON.parse(require('node:fs').readFileSync('pi/settings.example.json','utf8')); console.log('valid json')"` — prints `valid json`.

- [ ] **Step 6: Commit**

```bash
git add tests/run.sh pi/settings.example.json pi/README.md
git commit -m "feat(pi): wire pi-* skill set into settings, tests, README"
```

---

## After the plan

Not part of the repo work, decided with the user at finish time:

- Apply the same package/extension change to the live `~/.pi/agent/settings.json` (remove `git:github.com/obra/superpowers`, add `pi-skills.ts`). Ask the user before touching their live config.
- Field-validate per the spec: the set is stable after 2–3 clean pi sessions.
