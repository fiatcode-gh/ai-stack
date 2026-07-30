# pi Port Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix every Critical and Important finding from the 2026-07-02 port analysis (plus cheap minors), and add a reusable upstream-sync prompt so future superpowers / pi-plugin drift gets caught instead of silently invalidating the port's assumptions.

**Architecture:** All changes are markdown/config edits inside `ai-stack` — no runtime code except one one-line TypeScript fix. The three deleted upstream prompt templates come back as `references/` files that the pi-sdd / pi-review dispatch prompts point at (file-handoff, matching the port's existing brief/report/diff discipline). The sync tool is a prompt file (`pi/PROMPT-UPSTREAM-SYNC.md`) with pinned upstream state recorded in `PORT-PLAN.md`.

**Tech Stack:** Markdown skills, one TypeScript pi extension, JSON settings, bash verification via grep/jq.

**Decisions locked in (2026-07-02, defaults chosen while user AFK — revisit if wrong):**
1. Template restoration → adapted `references/` files, not inlined dispatch text.
2. pi-brainstorming gate → single end-gate before pi-plans handoff (autonomous recon kept).
3. Sync tool → `pi/PROMPT-UPSTREAM-SYNC.md` + pinned-state block in `PORT-PLAN.md`.
4. Scope → Critical + Important + one-liner minors. PROMPT-TEST-E/F contradictions are NOT patched here; they resolve when Tests E/F are rerun after these fixes.

## Global Constraints

- Work on a feature branch: `git checkout -b fix/pi-port-hardening` before Task 1. Never commit to `main` directly.
- Repo root: `/var/home/user/Development/Projects/fiatcode/ai-stack`. All paths below are repo-relative unless absolute.
- Read-only sources (NEVER edit): upstream backup clone `~/Development/Projects/_temp/superpowers` (at commit `896224c`), installed plugin `~/.pi/agent/npm/node_modules/pi-subagents` (v0.32.0).
- Conventional commits, scope `pi`: `fix(pi): ...`, `feat(pi): ...`, `docs(pi): ...`.
- Every edited SKILL.md must keep valid frontmatter: `name:` matching its directory, `description:` under 1024 chars, YAML block closed at line 4.
- Adaptation vocabulary when porting upstream text: `Subagent (general-purpose)` → the named pi-subagents role; `superpowers:test-driven-development` → `pi-tdd`; `superpowers:*` skill names → their `pi-*` equivalents; "your human partner" → "the user". Keep checklists, calibration rules, and anti-rationalization text verbatim otherwise — they are the load-bearing content this plan restores.
- Do not touch the harness-agnostic `skills/` layer, `hooks/`, or `claude/`.

---

### Task 1: Fix the bootstrap extension (garbled closing tag + hardcoded path)

**Files:**
- Modify: `pi/extensions/pi-bootstrap.ts:90`
- Modify: `pi/extensions/_bootstrap.md:3`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: nothing other tasks rely on.

- [ ] **Step 1: Verify the defect is present**

Run: `grep -n 'EXTREMELY_IMPORTANT_MARKER}>' pi/extensions/pi-bootstrap.ts`
Expected: one match at line 90 (`</EXTREMELY_IMPORTANT_MARKER}>`)

- [ ] **Step 2: Fix the closing tag**

In `pi/extensions/pi-bootstrap.ts`, replace line 90:

```
</EXTREMELY_IMPORTANT_MARKER}>`;
```

with:

```
</EXTREMELY_IMPORTANT>`;
```

- [ ] **Step 3: Fix the hardcoded path in _bootstrap.md**

Replace line 3 of `pi/extensions/_bootstrap.md`:

```
Available pi-* skills (load with `read` from `/home/user/Development/Projects/fiatcode/ai-stack/pi/skills/<name>/SKILL.md`):
```

with:

```
Available pi-* skills (registered at session start — load with the skill mechanism, or `read` the skill's `SKILL.md` from the registered pi skills directory):
```

- [ ] **Step 4: Verify the fix**

Run: `grep -c '</EXTREMELY_IMPORTANT>' pi/extensions/pi-bootstrap.ts && grep -c '_MARKER}>' pi/extensions/pi-bootstrap.ts; grep -c '/home/user' pi/extensions/_bootstrap.md`
Expected: `1`, then `0` (grep exits 1 on the second — that's the pass condition), then `0` for the path grep.

- [ ] **Step 5: Commit**

```bash
git add pi/extensions/pi-bootstrap.ts pi/extensions/_bootstrap.md
git commit -m "fix(pi): close bootstrap emphasis tag correctly, drop hardcoded skill path"
```

---

### Task 2: Fix `settings.example.json` (fresh install currently gets no pi-* skills)

**Files:**
- Modify: `pi/settings.example.json` (full replacement)

- [ ] **Step 1: Verify the defect** — Run: `jq '.skills | length, .extensions | length' pi/settings.example.json` → Expected: `1` and `1`.

- [ ] **Step 2: Replace the file content** with exactly:

```json
{
  "skills": [
    "~/Development/Projects/fiatcode/ai-stack/skills",
    "~/Development/Projects/fiatcode/ai-stack/pi/skills"
  ],
  "extensions": [
    "~/Development/Projects/fiatcode/ai-stack/pi/extensions/ai-memory.ts",
    "~/Development/Projects/fiatcode/ai-stack/pi/extensions/pi-bootstrap.ts"
  ]
}
```

- [ ] **Step 3: Verify** — Run: `jq '.skills | length, .extensions | length' pi/settings.example.json` → Expected: `2` and `2`. Also confirm it now matches the README install block (`pi/README.md:11-22`).

- [ ] **Step 4: Commit**

```bash
git add pi/settings.example.json
git commit -m "fix(pi): settings.example.json registers pi skills path and bootstrap extension"
```

---

### Task 3: Port `implementer-prompt.md` into pi-sdd references

**Files:**
- Create: `pi/skills/pi-sdd/references/implementer-prompt.md`
- Source (read-only): `~/Development/Projects/_temp/superpowers/skills/subagent-driven-development/implementer-prompt.md`

**Interfaces:**
- Produces: the canonical implementer dispatch text. Task 6 rewires `pi-sdd/SKILL.md` to compose the worker dispatch from this file.

- [ ] **Step 1: Copy the upstream file to the destination path.**

- [ ] **Step 2: Apply these adaptations (and only these):**

1. Replace the header block (lines 1-9, the `Subagent (general-purpose): description/model` scaffolding) with:

```markdown
# Implementer Dispatch Template (worker)

Compose the `task` string of the worker dispatch from this template, filling every `[PLACEHOLDER]`. The packaged `worker` role prompt does NOT carry TDD, commit-cadence, or self-review discipline — this template is where that contract lives. Dispatch shape (model per the role-mapping ladder, never omitted):

    subagent({ agent: "worker", task: <this template, filled>, context: "fresh", async: true, model: perTaskModel, output: reportPath, outputMode: "file-only" })
```

2. In "Your Job" step 2, change `Write tests (following TDD if task says to)` → `Write tests following pi-tdd (RED first, watch it fail, minimal GREEN, watch it pass) unless the brief explicitly waives TDD`.
3. In "How to escalate": append `If the runtime offers contact_supervisor, use it with reason "need_decision" and wait for the reply; otherwise report BLOCKED/NEEDS_CONTEXT in your final message.`
4. In "Report Format", reorder the status enum to match pi-sdd's contract: `DONE | DONE_WITH_CONCERNS | NEEDS_CONTEXT | BLOCKED`.
5. Keep verbatim: Before You Begin, Code Organization, When You're in Over Your Head, Before Reporting Back: Self-Review (all four categories), After Review Findings, TDD Evidence (RED/GREEN) block, the under-15-lines return contract.

- [ ] **Step 3: Verify** — Run: `grep -c 'Self-Review\|Over Your Head\|TDD Evidence\|DONE_WITH_CONCERNS' pi/skills/pi-sdd/references/implementer-prompt.md` → Expected: ≥ 4 total matches; and `grep -c 'general-purpose\|superpowers:' pi/skills/pi-sdd/references/implementer-prompt.md` → Expected: 0.

- [ ] **Step 4: Commit** — `git add pi/skills/pi-sdd/references/implementer-prompt.md && git commit -m "feat(pi): restore implementer dispatch template as pi-sdd reference"`

---

### Task 4: Port `task-reviewer-prompt.md` into pi-sdd references

**Files:**
- Create: `pi/skills/pi-sdd/references/task-reviewer-prompt.md`
- Source (read-only): `~/Development/Projects/_temp/superpowers/skills/subagent-driven-development/task-reviewer-prompt.md`

**Interfaces:**
- Produces: canonical task-reviewer dispatch text with the severity calibration and ⚠️ contract. Task 6 rewires pi-sdd's reviewer dispatch to it; Task 10's pi-review skill cites the same Calibration section.

- [ ] **Step 1: Copy the upstream file to the destination path.**

- [ ] **Step 2: Apply these adaptations (and only these):**

1. Replace the header scaffolding (lines 10-14) with the pi dispatch shape: `subagent({ agent: "reviewer", task: <this template, filled>, context: "fresh", async: true, model: "minimax/MiniMax-M3" })`.
2. Strengthen the read-only rule (after "Your review is read-only..."), append: `You have edit/write tools and your role prompt suggests small corrective edits — do NOT use them here. Fixes are dispatched separately to a worker (SDD invariant). Your only output is the review.`
3. In the Placeholders section: `scripts/task-brief PLAN N` → `the brief path from the controller (.sdd/<plan-stem>-task-<N>-brief.md)`; `scripts/review-package BASE HEAD` → `the diff package the controller wrote (.sdd/review-<base7>..<head7>.diff)`.
4. Keep verbatim: Do Not Trust the Report (entire section), Tests (don't re-run; pristine-output rule), Part 1 Spec Compliance incl. the ⚠️ cannot-verify rule, Part 2 Code Quality, Calibration (incl. plan-mandated=Important), Output Format (✅/❌/⚠️, Strengths, Critical/Important/Minor, Assessment).

- [ ] **Step 3: Verify** — Run: `grep -c 'Do Not Trust the Report\|Cannot verify from diff\|plan-mandated\|Calibration' pi/skills/pi-sdd/references/task-reviewer-prompt.md` → Expected: ≥ 4; `grep -c 'general-purpose\|scripts/task-brief' pi/skills/pi-sdd/references/task-reviewer-prompt.md` → Expected: 0.

- [ ] **Step 4: Commit** — `git add pi/skills/pi-sdd/references/task-reviewer-prompt.md && git commit -m "feat(pi): restore task-reviewer dispatch template with severity calibration"`

---

### Task 5: Port `code-reviewer.md` into pi-review references

**Files:**
- Create: `pi/skills/pi-review/references/code-reviewer.md`
- Source (read-only): `~/Development/Projects/_temp/superpowers/skills/requesting-code-review/code-reviewer.md`

**Interfaces:**
- Produces: the standalone-review dispatch text (What-to-Check matrix, DO/DON'T rules). Task 10 rewires pi-review's dispatch to it.

- [ ] **Step 1: Copy the upstream file to the destination path.**

- [ ] **Step 2: Apply these adaptations (and only these):**

1. Replace the header scaffolding with the pi dispatch shape: `subagent({ agent: "reviewer", task: <this template, filled>, context: "fresh", async: true, model: "minimax/MiniMax-M3" })`.
2. After the Read-Only Review paragraph, append the same no-edit line as Task 4 step 2.2.
3. In Output Format, reconcile with pi-review's two-verdict contract — after `**Ready to merge?** [Yes | No | With fixes]` add: `When a plan/spec was provided, also state the two pi verdicts explicitly: Spec Compliance ✅/❌ and Code Quality (Approved | Needs fixes).`
4. Keep verbatim: the full What to Check matrix (Plan alignment / Code quality / Architecture / Testing / Production readiness), Calibration, Critical Rules DO/DON'T, and the Example Output.

- [ ] **Step 3: Verify** — Run: `grep -c 'Production readiness\|Backward compatibility\|didn.t actually read\|Ready to merge' pi/skills/pi-review/references/code-reviewer.md` → Expected: ≥ 4; `grep -c 'general-purpose' pi/skills/pi-review/references/code-reviewer.md` → Expected: 0.

- [ ] **Step 4: Commit** — `git add pi/skills/pi-review/references/code-reviewer.md && git commit -m "feat(pi): restore code-reviewer template as pi-review reference"`

---

### Task 6: Rewire `pi-sdd/SKILL.md` (false claims, templates, citations, diagrams, brief path)

**Files:**
- Modify: `pi/skills/pi-sdd/SKILL.md` (frontmatter :3, :14, :33-44, :74, :79, :90, :135-138, :145, :154, :172, :177-192, :303)

**Interfaces:**
- Consumes: `references/implementer-prompt.md` (Task 3), `references/task-reviewer-prompt.md` (Task 4).

- [ ] **Step 1: Fix the false "built-in" claims.**

Line 14: replace `which has the two-verdict persona built in` → `dispatched with the two-verdict template at references/task-reviewer-prompt.md`; replace `which has TDD + commit + self-report built in` → `dispatched with the TDD + self-review template at references/implementer-prompt.md`.

Line 154: replace the whole paragraph with:

```markdown
The packaged `worker` role prompt is a generic minimal-change implementer — it does NOT carry TDD, commit cadence, or a self-review checklist. Compose the dispatch `task` from [`references/implementer-prompt.md`](references/implementer-prompt.md), filling its placeholders with the brief path, scene-setting, global constraints, and report path. That template is the contract; do not redefine it ad hoc in the dispatch.
```

- [ ] **Step 2: Rewire the reviewer dispatch (lines 177-192).** Above the `subagent({agent:"reviewer"...})` block add: `Compose the task from [`references/task-reviewer-prompt.md`](references/task-reviewer-prompt.md) — it carries Do-Not-Trust-the-Report, the severity calibration, and the ⚠️ contract.` In the inline example's final instruction line, replace `Return two verdicts: Spec Compliance ✅/❌ and Code Quality (Approved/Needs Fixes). Cite file:line for every finding.` with `Return two verdicts — Spec Compliance ✅/❌ and Code Quality (Approved/Needs Fixes) — plus ⚠️ "Cannot verify from diff" items for anything the diff alone can't prove. Cite file:line for every finding. Do not use your edit/write tools; fixes go to a worker.`

- [ ] **Step 3: Complete the citation sweep.**

- Line 44: `**vs. parallel-session execution (`executing-plans` upstream):**` → `**vs. inline / parallel-session execution (`pi-executing-plans`):**`
- Line 74: node `"finishing-a-development-branch (git-flow)"` → `"pi-finishing-branch (git-flow)"` (also the matching edge on line 90).
- Line 303: `then `finishing-a-development-branch` (an upstream git-flow concern)` → `then `pi-finishing-branch``.
- When-to-use digraph (lines 30-41): rename node `"Manual execution or brainstorm first"` stays for the "no - tightly coupled" edge, but add node `"pi-executing-plans (inline / parallel session)" [shape=box];` and retarget the line-40 edge: `"Stay in this session?" -> "pi-executing-plans (inline / parallel session)" [label="no - parallel session"];`

- [ ] **Step 4: Fix the process digraph orphan node.** Line 79: `"Implementer reports one of DONE / DONE_WITH_CONCERNS / BLOCKED?"` → `"Implementer reports one of DONE / DONE_WITH_CONCERNS / NEEDS_CONTEXT / BLOCKED?"` (must byte-match the node declared on line 61).

- [ ] **Step 5: Unify the brief path and give the diff package real commands.**

- Line 138: `Brief filename convention: `<plan-stem>-task-<N>-brief.md`.` → `Brief filename convention: `.sdd/<plan-stem>-task-<N>-brief.md` (same gitignored scratch dir as the ledger).` Confirm frontmatter (line 3) says the same `.sdd/` form; align whichever differs.
- Line 172: after the `buildDiffPackage(BASE, HEAD)` line, add the concrete fallback:

```bash
# buildDiffPackage is shorthand for:
{ git log --oneline BASE..HEAD; git diff --stat BASE..HEAD; git diff -U10 BASE..HEAD; } > .sdd/review-<base7>..<head7>.diff
```

- [ ] **Step 6: Verify** — Run: `grep -n 'finishing-a-development-branch\|executing-plans` upstream\|built in' pi/skills/pi-sdd/SKILL.md` → Expected: no matches. Run: `grep -c 'NEEDS_CONTEXT' pi/skills/pi-sdd/SKILL.md` → count increased by 1 vs before (both digraph lines now match).

- [ ] **Step 7: Commit** — `git add pi/skills/pi-sdd/SKILL.md && git commit -m "fix(pi): pi-sdd wires dispatch templates, completes citation sweep, repairs digraphs"`

---

### Task 7: Fix `pi-plans/SKILL.md` handoff and upstream references

**Files:**
- Modify: `pi/skills/pi-plans/SKILL.md` (:3 frontmatter, :14, :136, :249-261)

- [ ] **Step 1: Line 14.** Replace `Read upstream `writing-plans/SKILL.md` for the full methodology; this document annotates the pi-specific deltas and condenses the rules.` → `The full methodology is condensed below (provenance: upstream writing-plans); this document is self-contained.`

- [ ] **Step 2: Line 136 (plan header template).** Replace `> **For agentic workers:** REQUIRED SUB-SKILL: Use pi-sdd (recommended) or the upstream `executing-plans` skill to implement this plan task-by-task.` → `> **For agentic workers:** REQUIRED SUB-SKILL: Use pi-sdd (7+ tasks, recommended) or pi-executing-plans (3–6 tasks, inline) to implement this plan task-by-task.`

- [ ] **Step 3: Execution handoff (lines 245-261).** Replace option 2 and its resolution:

```markdown
> **2. Inline Execution (`pi-executing-plans`)** — I execute the plan step-by-step in this session as a single agent, you review at task checkpoints. Right-sized for 3–6 task plans.

**If `pi-executing-plans` is chosen:** REQUIRED SUB-SKILL: use `pi-executing-plans`. The plan is consumed as the input plan file; user reviews at task boundaries.

**Default to `pi-sdd` for 7+ task plans, `pi-executing-plans` for 3–6.** Cross-session execution (a parallel pi session running pi-executing-plans on the same plan file) is the exception for multi-hour plans where the user steps away.
```

Also close the gap in the frontmatter (line 3): `3-5 tasks` → `3–6 tasks` wherever the discriminator appears.

- [ ] **Step 4: Verify** — `grep -n 'upstream `executing-plans`\|writing-plans/SKILL' pi/skills/pi-plans/SKILL.md` → no matches.

- [ ] **Step 5: Commit** — `git add pi/skills/pi-plans/SKILL.md && git commit -m "fix(pi): pi-plans hands off to pi-executing-plans, drops dangling upstream reads"`

---

### Task 8: Fix `pi-executing-plans/SKILL.md` (branch consent + routing contradiction)

**Files:**
- Modify: `pi/skills/pi-executing-plans/SKILL.md` (:3 frontmatter; the "When NOT to use" section; the Remember/red-flags area)

- [ ] **Step 1: Fix the frontmatter contradiction.** In line 3, replace `when tasks are parallelizable (use `pi-parallel`)` → `when the plan's tasks are parallelizable (use `pi-sdd` — pi-parallel is for independent non-plan jobs)`. Also `3-5` → `3–6` in both frontmatter and the comparison table/When-to-use bullets, matching Task 7.

- [ ] **Step 2: Restore the branch-consent rule.** In the "When NOT to use" / rules section, add as the first "Never" item: `Never start executing a plan on `main`/`master` without explicit user consent — create a feature branch first (pi-finishing-branch handles integration at the end).`

- [ ] **Step 3: Verify** — `grep -n 'use `pi-parallel`' pi/skills/pi-executing-plans/SKILL.md` → no match in frontmatter; `grep -c 'main.*master\|master.*main' pi/skills/pi-executing-plans/SKILL.md` → ≥ 1.

- [ ] **Step 4: Commit** — `git add pi/skills/pi-executing-plans/SKILL.md && git commit -m "fix(pi): pi-executing-plans branch consent rule + parallelizable routing fix"`

---

### Task 9: Fix `pi-parallel/SKILL.md` (false defaults + digraph edge)

**Files:**
- Modify: `pi/skills/pi-parallel/SKILL.md` (:33, :207, :231)

- [ ] **Step 1: Line 207.** Replace `Use `worktree: true` (the default!).` → `Set `worktree: true` explicitly — it is NOT the default (`worktree` defaults to `false`).`

- [ ] **Step 2: Line 231.** Replace `parallel is asynchronous by default (`async: true` on every task)` → `parallel runs are async because this skill sets `async: true` explicitly on every task (the pi-subagents default is `async: false`)`.

- [ ] **Step 3: Line 33.** Fix the DOT edge: `"Would they share state if dispatched together?" -> "Worktree-isolated pi-parallel" [shape=box];` → `"Would they share state if dispatched together?" -> "Worktree-isolated pi-parallel" [label="yes - isolate"];`

- [ ] **Step 4: Verify** — `grep -c 'the default!' pi/skills/pi-parallel/SKILL.md` → 0; `grep -c 'asynchronous by default' pi/skills/pi-parallel/SKILL.md` → 0.

- [ ] **Step 5: Commit** — `git add pi/skills/pi-parallel/SKILL.md && git commit -m "fix(pi): pi-parallel corrects worktree/async default claims"`

---

### Task 10: Fix `pi-review/SKILL.md` (template wiring, fix-model ladder, diff name)

**Files:**
- Modify: `pi/skills/pi-review/SKILL.md` (:8 area, :126, :162-170)

**Interfaces:**
- Consumes: `references/code-reviewer.md` (Task 5).

- [ ] **Step 1: Wire the template.** Where the skill asserts the reviewer role's system prompt already carries the review rubric (around line 8), replace with a pointer: `Compose the review dispatch from [`references/code-reviewer.md`](references/code-reviewer.md) — the packaged reviewer role is generic; the What-to-Check matrix, calibration, and DO/DON'T rules live in the template.` Add the same line above the main reviewer dispatch block.

- [ ] **Step 2: Fix-model ladder (lines 162-170).** Replace `model: "minimax/MiniMax-M2.7",  // fix is mechanical; default to cheap` with:

```ts
  model: fixModel,  // per fix complexity (role-mapping ladder): mechanical/localized → "minimax/MiniMax-M2.7"; judgment or architectural → "minimax/MiniMax-M3". Critical findings default UP, not down.
```

- [ ] **Step 3: Line 126.** Diff filename `.sdd/<base7>..<head7>.diff` → `.sdd/review-<base7>..<head7>.diff` (matches the files actually on disk and Task 6 step 5).

- [ ] **Step 4: Verify** — `grep -c 'fix is mechanical; default to cheap' pi/skills/pi-review/SKILL.md` → 0; `grep -c 'references/code-reviewer.md' pi/skills/pi-review/SKILL.md` → ≥ 1.

- [ ] **Step 5: Commit** — `git add pi/skills/pi-review/SKILL.md && git commit -m "fix(pi): pi-review wires code-reviewer template, fix-model ladder, diff name"`

---

### Task 11: `pi-brainstorming` approval gate + dispatch discipline

**Files:**
- Modify: `pi/skills/pi-brainstorming/SKILL.md` (dispatch examples ~:52-90; insert new section before "## Hand-off to pi-plans" at :151)
- Create (symlink): `pi/skills/pi-brainstorming/references/sdd-role-mapping.md` → `../../pi-sdd/references/sdd-role-mapping.md`

- [ ] **Step 1: Add the role-mapping reference.**

```bash
mkdir -p pi/skills/pi-brainstorming/references
ln -s ../../pi-sdd/references/sdd-role-mapping.md pi/skills/pi-brainstorming/references/sdd-role-mapping.md
```

Then add under the H1 title (matching pi-plans:10's pattern): `> **Load first:** [`references/sdd-role-mapping.md`](references/sdd-role-mapping.md) — single source for the roles and dispatch gotchas used in this skill.`

- [ ] **Step 2: Fix the dispatch examples.** Every `subagent(...)` task in the Pass-1 (scout/oracle/researcher, lines ~52-74) and Pass-2 (planner, lines ~84-90) blocks gains three explicit fields: `context: "fresh"`, `async: true`, and `model:` per the role-mapping table (`scout`/`researcher` → `"minimax/MiniMax-M2.7"`, `oracle`/`planner` → `"minimax/MiniMax-M3"`). No dispatch example may omit any of the three.

- [ ] **Step 3: Insert the approval gate** as a new section immediately before `## Hand-off to pi-plans`:

```markdown
## Approval gate (hard — before any hand-off)

The spec is a proposal until the user approves it. After planner writes the spec file:

1. Present a compact decision summary in chat: chosen direction, key constraints, rejected alternatives (one line each), open questions.
2. Ask: **"Spec written to `docs/specs/<feature>.md`. Approve to hand off to `pi-plans`, or tell me what to change?"**
3. Wait for explicit approval. Silence, a topic change, or a new instruction is not approval.
4. On requested changes: re-dispatch `planner` with the delta (do not patch the spec inline in the controller), then re-present.
5. Only after approval: hand off to `pi-plans`.

NO-GO specs skip the gate — there is nothing to build; acknowledge the verdict and stop. Explicit user instruction ("write the spec and plan it, don't ask") overrides the gate, same as the existing explicit-invocation override.
```

Also update the `## Integration` Hand-off bullet (line 193): `**Hand-off:** after user approval at the gate, `pi-plans` reads the spec...`

- [ ] **Step 4: Verify** — `grep -c 'Approval gate' pi/skills/pi-brainstorming/SKILL.md` → ≥ 1; `grep -A2 'agent: "planner"' pi/skills/pi-brainstorming/SKILL.md | grep -c 'model:'` → ≥ 1; `test -L pi/skills/pi-brainstorming/references/sdd-role-mapping.md && echo OK` → OK.

- [ ] **Step 5: Commit** — `git add pi/skills/pi-brainstorming && git commit -m "feat(pi): pi-brainstorming approval gate + explicit dispatch fields"`

---

### Task 12: Restore the doctrine reference files

**Files:**
- Create: `pi/skills/pi-tdd/references/testing-anti-patterns.md`
- Create: `pi/skills/pi-systematic-debugging/references/root-cause-tracing.md`
- Create: `pi/skills/pi-systematic-debugging/references/defense-in-depth.md`
- Create: `pi/skills/pi-systematic-debugging/references/condition-based-waiting.md`
- Create: `pi/skills/pi-systematic-debugging/references/find-polluter.sh`
- Modify: `pi/skills/pi-tdd/SKILL.md` (RED section), `pi/skills/pi-systematic-debugging/SKILL.md` (Phase 1 + new Supporting Techniques section)
- Sources (read-only): same filenames under `~/Development/Projects/_temp/superpowers/skills/test-driven-development/` and `.../skills/systematic-debugging/`

- [ ] **Step 1: Copy the five source files** to the destinations above. Adaptation: replace any `superpowers:<name>` skill references with the `pi-*` equivalent (`test-driven-development` → `pi-tdd`, `systematic-debugging` → `pi-systematic-debugging`, `verification-before-completion` → `pi-verification-before-completion`); leave everything else verbatim. Keep `find-polluter.sh` executable: `chmod +x`.

- [ ] **Step 2: Restore the pointers.**

- `pi-tdd/SKILL.md`, in the RED/mocks guidance: append `Before writing mocks or test-only production methods, read [`references/testing-anti-patterns.md`](references/testing-anti-patterns.md) — five anti-patterns with gate functions.`
- `pi-systematic-debugging/SKILL.md`, Phase 1 backward-tracing quick version: append `Full technique: [`references/root-cause-tracing.md`](references/root-cause-tracing.md).` Then add before the Provenance footer:

```markdown
## Supporting techniques

- [`references/root-cause-tracing.md`](references/root-cause-tracing.md) — trace symptoms backward to the original trigger
- [`references/defense-in-depth.md`](references/defense-in-depth.md) — four-layer validation after the root cause is found
- [`references/condition-based-waiting.md`](references/condition-based-waiting.md) — replace sleep/timing guesses with condition polls
- [`references/find-polluter.sh`](references/find-polluter.sh) — bisect which earlier test pollutes shared state
```

- [ ] **Step 3: Verify** — `ls pi/skills/pi-tdd/references pi/skills/pi-systematic-debugging/references` → 1 + 4 files; `grep -rc 'superpowers:' pi/skills/pi-tdd/references pi/skills/pi-systematic-debugging/references` → all 0; `grep -c 'references/' pi/skills/pi-tdd/SKILL.md pi/skills/pi-systematic-debugging/SKILL.md` → ≥ 1 each.

- [ ] **Step 4: Commit** — `git add pi/skills/pi-tdd pi/skills/pi-systematic-debugging && git commit -m "feat(pi): restore doctrine reference files (anti-patterns, tracing, defense, waiting)"`

---

### Task 13: `pi-receiving-review` — restore inline-thread reply guidance

**Files:**
- Modify: `pi/skills/pi-receiving-review/SKILL.md` (insert before `## Integration with pi-* skills`, ~line 219)

- [ ] **Step 1: Insert the section:**

```markdown
## Replying to review threads

Reply to inline review comments in their thread, never as a new top-level PR comment — reviewers lose replies that don't land on the thread they opened.

- **Forgejo (git.fiatcode.dev):** use the forgejo skill / `tea` flow; if the installed `tea` can't target a thread, reply via the web UI rather than posting top-level.
- **GitHub:** `gh api repos/{owner}/{repo}/pulls/{pr}/comments/{comment_id}/replies -f body='...'`
- Close every thread one of three ways: fixed (link the commit SHA), pushed back (with technical reasoning), or clarification requested. No thread left unanswered.
```

- [ ] **Step 2: Verify** — `grep -c 'Replying to review threads' pi/skills/pi-receiving-review/SKILL.md` → 1.

- [ ] **Step 3: Commit** — `git add pi/skills/pi-receiving-review/SKILL.md && git commit -m "fix(pi): pi-receiving-review restores inline-thread reply guidance"`

---

### Task 14: README + PORT-PLAN corrections and sync-state block

**Files:**
- Modify: `pi/README.md` (:62-63, :84)
- Modify: `pi/PORT-PLAN.md` (citation-sweep claim ~:19 and :183-185; append sync-state block)

- [ ] **Step 1: README line 62-63.** Replace `pi-native workflow skills (currently `pi-sdd`; `pi-plans`, `pi-parallel`, and `pi-review` to follow).` → `pi-native workflow skills — the full 11-skill pi-* family (see `skills/`); PORT-PLAN.md has the coverage map.`

- [ ] **Step 2: README line 84.** Replace `The `pi-skills` path in `settings.json` registers it` → `The second entry in `settings.json`'s `skills` array registers it`.

- [ ] **Step 3: PORT-PLAN sweep-claim correction.** After the line-19 sweep paragraph, append (matching its dated-note style): `**Correction 2026-07-02:** the 2026-06-30 sweep missed the workflow hand-off names — pi-sdd cited finishing-a-development-branch and pi-plans routed to upstream executing-plans/writing-plans until the 2026-07-02 hardening pass fixed them. Sweeps must grep for ALL upstream names, not just the doctrine trio (see PROMPT-UPSTREAM-SYNC.md step 6).`

- [ ] **Step 4: Append the sync-state block at the end of PORT-PLAN.md:**

```markdown
## Sync state (used by pi/PROMPT-UPSTREAM-SYNC.md)

| Upstream | Pinned | Where |
|---|---|---|
| obra/superpowers | `896224c` (v6.0.3) | `~/Development/Projects/_temp/superpowers` |
| pi-subagents | `0.32.0` | `~/.pi/agent/npm/node_modules/pi-subagents` |
| pi (@earendil-works/pi-coding-agent) | `0.80.3` | extension API surface used by pi/extensions/*.ts |

Last synced: 2026-07-02. Update this table on every sync run.
```

- [ ] **Step 5: Verify** — `grep -c 'to follow' pi/README.md` → 0; `grep -c 'Sync state' pi/PORT-PLAN.md` → 1.

- [ ] **Step 6: Commit** — `git add pi/README.md pi/PORT-PLAN.md && git commit -m "docs(pi): correct stale README/PORT-PLAN claims, add sync-state pins"`

---

### Task 15: Write `pi/PROMPT-UPSTREAM-SYNC.md`

**Files:**
- Create: `pi/PROMPT-UPSTREAM-SYNC.md`

**Interfaces:**
- Consumes: the Sync state table in `PORT-PLAN.md` (Task 14).

- [ ] **Step 1: Create the file with exactly this content:**

```markdown
# PROMPT — Upstream sync for the pi adapter

Run this when obra/superpowers, pi-subagents, or pi itself may have moved. Analysis first, edits second; report before committing. Two upstreams drift under this port, with different failure modes: superpowers drifts in METHODOLOGY (skill content), pi plugins drift in ASSUMPTIONS (role prompts, dispatch defaults, extension API).

## 0. Read pinned state

Read the "Sync state" table at the end of `pi/PORT-PLAN.md`. It pins the superpowers commit, pi-subagents version, and pi version this port was last verified against.

## 1. Superpowers content drift

    cd ~/Development/Projects/_temp/superpowers
    git fetch origin && git log --oneline <pinned-sha>..origin/main

If empty: no methodology drift, go to step 2. Otherwise:

    git diff --stat <pinned-sha>..origin/main -- skills/ .pi/

Map every changed file through PORT-PLAN.md's Coverage map (upstream skill → pi-* skill). For each mapped change decide: **adopt** (port the delta into the pi-* skill, applying the standard adaptation vocabulary — roles for Task-tool names, pi-* for superpowers:* citations), **adapt** (the idea applies but the mechanism differs on pi — write the pi version), or **skip** (Claude-Code-only concern; record why). Changes to upstream `.pi/extensions/superpowers.ts` diff directly against `pi/extensions/pi-bootstrap.ts`.

## 2. pi plugin version drift

    jq -r .version ~/.pi/agent/npm/node_modules/pi-subagents/package.json
    pi --version   # or: check lastChangelogVersion in ~/.pi/agent/settings.json

Compare against the pins. If pi-subagents moved, read its CHANGELOG.md between the versions, then run step 3 regardless of what the changelog claims. If pi moved, run step 4.

## 3. pi-subagents assumption checklist (the step that catches silent breakage)

The pi-* skills make these assertions about the installed plugin. Re-verify each against the actual files — do NOT trust the skills' own text:

- [ ] Roles: `ls ~/.pi/agent/npm/node_modules/pi-subagents/agents/` still matches the role list in `pi-sdd/SKILL.md` and `sdd-role-mapping.md`.
- [ ] `agents/worker.md` still does NOT carry TDD / commit cadence / self-review — the port supplies these via `pi-sdd/references/implementer-prompt.md`. If the role gained them, deduplicate (trim the template, not the role).
- [ ] `agents/reviewer.md` still has edit/write tools and still suggests corrective edits — the port counters this with explicit no-edit lines in both reviewer templates. If the role went read-only, the counter-lines can soften.
- [ ] Dispatch defaults in the pi-subagents README parameter table: `worktree: false`, `async: false`, packaged-role `defaultContext` values. `pi-parallel` and the role-mapping doc state these — fix them if the defaults changed.
- [ ] The `subagent` tool still accepts every parameter the skills use: agent, task, tasks, context, async, model, output, outputMode, concurrency, worktree, chain, expand, collect, maxItems.

## 4. pi extension API check

Verify `pi/extensions/pi-bootstrap.ts` and `pi/extensions/ai-memory.ts` against the installed types (`.../pi-coding-agent/dist/core/extensions/types.d.ts`): event names (`resources_discover`, `session_start`, `session_compact`, `agent_end`, `context`, `before_agent_start`), handler return shapes, and that `compactionSummary` is still a message role. Then `/reload` in a live pi session and confirm the startup header lists all skills and the bootstrap injects once.

## 5. Apply + verify

Make the decided edits. Then run the citation sweep — expect zero hits outside Provenance footers and PORT-PLAN's own history notes:

    grep -rnE "superpowers:|finishing-a-development-branch|subagent-driven-development|dispatching-parallel-agents|requesting-code-review|receiving-code-review|using-git-worktrees|using-superpowers|writing-plans/SKILL" pi/skills/*/SKILL.md

And the frontmatter lint: every `pi/skills/*/SKILL.md` has `name:` matching its directory and a `description:` under 1024 chars.

## 6. Close the loop

Update PORT-PLAN.md's Sync state table (new SHAs/versions + today's date) and add a dated note describing what drifted and what was decided. Commit: `chore(pi): sync against superpowers <sha> / pi-subagents <ver>`. If any skill body changed behaviorally, queue a field re-test (PROMPT-TEST-E/F pattern) before marking the change stable.
```

- [ ] **Step 2: Verify** — `test -f pi/PROMPT-UPSTREAM-SYNC.md && grep -c 'assumption checklist' pi/PROMPT-UPSTREAM-SYNC.md` → ≥ 1.

- [ ] **Step 3: Commit** — `git add pi/PROMPT-UPSTREAM-SYNC.md && git commit -m "feat(pi): upstream-sync prompt with pinned-state and assumption checklist"`

---

### Task 16: Final verification sweep

**Files:** none created; read-only checks over everything above.

- [ ] **Step 1: Citation sweep** (must be clean before this plan is done):

Run: `grep -rnE "superpowers:|finishing-a-development-branch|writing-plans/SKILL|\`executing-plans\` upstream" pi/skills/*/SKILL.md`
Expected: no matches (Provenance footers say "github.com/obra/superpowers" without the `superpowers:` colon-prefix form, so they don't hit).

- [ ] **Step 2: Defaults + tag sweep:**

Run: `grep -rn "the default!" pi/skills/ ; grep -c '_MARKER}>' pi/extensions/pi-bootstrap.ts ; jq -e '(.skills|length==2) and (.extensions|length==2)' pi/settings.example.json`
Expected: no matches / `0` / `true`.

- [ ] **Step 3: Frontmatter lint:**

Run: `for f in pi/skills/*/SKILL.md; do d=$(basename $(dirname $f)); n=$(sed -n '2s/^name: //p' $f); [ "$d" = "$n" ] || echo "MISMATCH $f"; done`
Expected: no output.

- [ ] **Step 4: References exist:**

Run: `ls pi/skills/pi-sdd/references/implementer-prompt.md pi/skills/pi-sdd/references/task-reviewer-prompt.md pi/skills/pi-review/references/code-reviewer.md pi/skills/pi-tdd/references/testing-anti-patterns.md pi/skills/pi-systematic-debugging/references/`
Expected: all present, no "No such file".

- [ ] **Step 5: Live smoke (manual, in a pi session):** `/reload`; confirm startup header lists all 11 pi-* skills; start a scratch session and confirm exactly one bootstrap injection with a well-formed `</EXTREMELY_IMPORTANT>` close.

- [ ] **Step 6: Commit anything the sweep fixed, then hand off** to superpowers:finishing-a-development-branch (merge `fix/pi-port-hardening`, or PR via the forgejo flow if this repo gains a remote review loop).

---

## Follow-ups deliberately outside this plan

- **Rerun field Tests E and F** after merging — they re-validate the full chain (E) and pi-sdd + pi-parallel (F), and their reruns supersede the PROMPT-TEST-E language contradiction and the missing report files. Fix PROMPT-TEST-E's Go-vs-pytest mismatch as part of the rerun prep, not here.
- **pi-writing-skills port** stays opportunistic (per PORT-PLAN) — but note two ported descriptions summarize their workflow, which upstream writing-skills prohibits; fold that description tightening into the port when it happens.
- **ai-memory header cosmetics** (H1 vs H2, wording drift vs the shell hook) — harmless, skip until something else touches that file.
