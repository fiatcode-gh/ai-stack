# Native pi-* Skill Set — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the ported `pi/skills/pi-*` family with a native skill set whose shape follows Bailon's `pi-subagents` primitives (named roles, chains, `agentOverrides`, minimal acceptance), keeping only superpowers' harness-agnostic discipline as reference content.

**Architecture:** Four thin workflow skills (`pi-brainstorm` → `pi-plan` → `pi-build` → `pi-finish`) sequenced by handoff with human approval gates at the spec and plan boundaries; three situational skills (`pi-debug`, `pi-review`, `pi-receiving-review`); one shared wiring reference (`role-wiring.md`, owned by `pi-build`, symlinked) and a small set of discipline docs (`tdd.md`, `verification.md`, `systematic-debugging.md`) that dispatched specialists read. The engine does the orchestration (chains + roles + `agentOverrides`); the skills only say "you are this segment, here is your job and stop point, read the wiring doc."

**Tech Stack:** Markdown SKILL.md files for the pi harness (`@earendil-works/pi-coding-agent`); `pi-subagents` **0.33.1** dispatch API; MiniMax-M3 / MiniMax-M2.7 models. Authored/executed in this repo with Claude Code + superpowers.

**Source of truth for the design:** `pi/NATIVE-REBUILD-DESIGN.md` (read it before starting; every task cites a section). Reusable content is lifted from the existing `pi/skills/pi-*` before removal.

## Global Constraints

- **API floor:** every `subagent(...)` snippet uses only options that exist in `pi-subagents` 0.33.1 (verified surface: `agent, task, tasks[], chain[], concurrency, worktree, context, async, timeoutMs, turnBudget, toolBudget, output, outputMode, model, acceptance, clarify`; roles `worker, reviewer, scout, oracle, researcher, planner, context-builder, delegate`). No invented options.
- **Model policy lives in settings, not dispatches.** Do NOT write `model:` on individual dispatch snippets as the routing mechanism; routing is `settings.json → subagents.agentOverrides` (shipped as `agentOverrides.example.json`). Skills may name the *intended tier* in prose but must not re-teach "pass `model:` every time."
- **Model ladder (kept):** floor `worker`→`minimax/MiniMax-M2.7`, escalate a stuck worker to `MiniMax-M3` per the ladder heuristic; `reviewer`/`oracle`/`planner`→`minimax/MiniMax-M3`; `scout`/`researcher`/`context-builder`/`delegate`→`minimax/MiniMax-M2.7`.
- **Acceptance stance:** lean on engine inference; explicit `reviewer` dispatches are the only quality gate; the *only* acceptance override is doc-authoring `planner` → `acceptance: { level: "attested", reason: "doc synthesis, not a code task" }`. Never design around the `reviewed` gate.
- **Escalation:** `contact_supervisor` is for sequential/foreground dispatches only; batch workers return a status, never escalate live.
- **No companion extensions.** `pi-intercom` / `pi-prompt-template-model` are not installed and not required (native `contact_supervisor` + native prompt adapter replace them). `pi-web-access` is an optional enhancer for the researcher path; `pi-lens` stays ambient (via `bash`), never wired.
- **Naming:** `pi-*` prefix; never emit `superpowers:*` names or old removed skill names (`pi-sdd`, `pi-plans`, `pi-executing-plans`, `pi-parallel`, `pi-brainstorming`, `pi-finishing-branch`, `pi-systematic-debugging`, `pi-tdd`, `pi-verification-before-completion`) in any shipped skill body.
- **Commits:** `git commit -F <file>` (backticks in `-m` get bash-substituted); commit direct to `main`.
- **Carry-forward hardening (must survive):** size→mode routing (count `### Task N`), scaffold-first buildability for same-package parallel groups, batch-no-mid-batch-escalation, sync sequential dispatches, mandatory final whole-branch review regardless of execution shape, assert-conventions-over-legacy-artifacts.

## Verification model (read before Task 1)

These are markdown skills — there is no runtime to unit-test. Each task's "test cycle" is:
1. **Author** the file(s).
2. **Structural checks** (exact commands per task): frontmatter has `name` + `description`; dispatch snippets contain no forbidden strings; referenced files/symlinks resolve; JSON is valid.
3. **Commit.**

Behavioral validation is a **separate final phase** (Task 12): run the natural-driving `PROMPT-TEST-F` on `weft` 2–3 times; mark a skill stable after 2–3 clean field uses (the user's standard). Do not claim the set "works" before that phase.

Reusable lint (used by several tasks) — save as `pi/skills/check-skills.sh` in Task 1:
```bash
#!/usr/bin/env bash
# Structural lint for the native pi-* skill set. Exit 0 = clean.
set -uo pipefail
cd "$(dirname "$0")"
fail=0
FORBIDDEN='superpowers:|pi-sdd|pi-plans\b|pi-executing-plans|pi-parallel|pi-brainstorming|pi-finishing-branch|pi-systematic-debugging|pi-tdd\b|pi-verification-before-completion|acceptance: *"?reviewed'
for s in pi-brainstorm pi-plan pi-build pi-finish pi-debug pi-review pi-receiving-review; do
  f="$s/SKILL.md"
  [ -f "$f" ] || { echo "MISSING: $f"; fail=1; continue; }
  grep -qE '^name:' "$f" || { echo "NO name: $f"; fail=1; }
  grep -qE '^description:' "$f" || { echo "NO description: $f"; fail=1; }
  if grep -nEi "$FORBIDDEN" "$f"; then echo "FORBIDDEN string in $f"; fail=1; fi
done
# reference docs (real files, not symlinks) must also be free of forbidden strings
for f in $(find pi-*/references -type f -name '*.md' 2>/dev/null); do
  if grep -nEi "$FORBIDDEN" "$f"; then echo "FORBIDDEN string in $f"; fail=1; fi
done
# every symlink resolves
for l in $(find pi-* -type l 2>/dev/null); do
  [ -e "$l" ] || { echo "DANGLING SYMLINK: $l -> $(readlink "$l")"; fail=1; }
done
# example overrides is valid JSON
if [ -f pi-build/references/agentOverrides.example.json ]; then
  python3 -c "import json,sys; json.load(open('pi-build/references/agentOverrides.example.json'))" \
    || { echo "INVALID JSON: agentOverrides.example.json"; fail=1; }
fi
[ "$fail" = 0 ] && echo "SKILLS LINT: clean"
exit $fail
```

---

### Task 1: Scaffold new skill dirs + salvage reusable content

Create the native skill directories and lift the reference content we keep (from the design §6.5 salvage decision) into their new homes *before* anything is removed. `pi-build` is the hub that owns the shared wiring doc and discipline docs; other skills symlink to it.

**Files:**
- Create dirs: `pi/skills/pi-brainstorm/references/`, `pi/skills/pi-plan/references/`, `pi/skills/pi-build/references/`, `pi/skills/pi-finish/`, `pi/skills/pi-debug/references/`
- Create (salvage-copy, then adapt in later tasks):
  - `pi/skills/pi-build/references/role-wiring.md` ← copy of `pi-sdd/references/sdd-role-mapping.md` (rewritten in Task 2)
  - `pi/skills/pi-build/references/implementer-prompt.md` ← copy of `pi-sdd/references/implementer-prompt.md`
  - `pi/skills/pi-build/references/task-reviewer-prompt.md` ← copy of `pi-sdd/references/task-reviewer-prompt.md`
  - `pi/skills/pi-build/references/code-reviewer.md` ← copy of `pi-review/references/code-reviewer.md`
  - `pi/skills/pi-build/references/tdd.md` ← body of `pi-tdd/SKILL.md` (strip skill frontmatter → plain discipline doc)
  - `pi/skills/pi-build/references/testing-anti-patterns.md` ← copy of `pi-tdd/references/testing-anti-patterns.md`
  - `pi/skills/pi-build/references/verification.md` ← body of `pi-verification-before-completion/SKILL.md` (strip frontmatter)
  - `pi/skills/pi-debug/references/systematic-debugging.md` ← body of `pi-systematic-debugging/SKILL.md` (strip frontmatter)
  - `pi/skills/pi-debug/references/{condition-based-waiting.md, condition-based-waiting-example.ts, defense-in-depth.md, find-polluter.sh, root-cause-tracing.md}` ← copies from `pi-systematic-debugging/references/`
- Create: `pi/skills/check-skills.sh` (the lint above), `chmod +x`
- Symlinks:
  - `pi-brainstorm/references/role-wiring.md` → `../../pi-build/references/role-wiring.md`
  - `pi-plan/references/role-wiring.md` → `../../pi-build/references/role-wiring.md`
  - `pi-debug/references/tdd.md` → `../../pi-build/references/tdd.md`
  - `pi-debug/references/verification.md` → `../../pi-build/references/verification.md`

**Interfaces:**
- Produces: the directory skeleton + salvaged content files that Tasks 2–9 rewrite/consume. `pi-build/references/role-wiring.md` is the canonical shared doc; all other skills reach it by symlink.

- [ ] **Step 1: Create directories and copy salvaged files**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
mkdir -p pi-brainstorm/references pi-plan/references pi-build/references pi-finish pi-debug/references
cp pi-sdd/references/sdd-role-mapping.md      pi-build/references/role-wiring.md
cp pi-sdd/references/implementer-prompt.md    pi-build/references/implementer-prompt.md
cp pi-sdd/references/task-reviewer-prompt.md  pi-build/references/task-reviewer-prompt.md
cp pi-review/references/code-reviewer.md      pi-build/references/code-reviewer.md
cp pi-tdd/references/testing-anti-patterns.md pi-build/references/testing-anti-patterns.md
cp pi-systematic-debugging/references/condition-based-waiting.md         pi-debug/references/
cp pi-systematic-debugging/references/condition-based-waiting-example.ts pi-debug/references/
cp pi-systematic-debugging/references/defense-in-depth.md                pi-debug/references/
cp pi-systematic-debugging/references/find-polluter.sh                   pi-debug/references/
cp pi-systematic-debugging/references/root-cause-tracing.md              pi-debug/references/
```

- [ ] **Step 2: Derive the discipline docs from old skill bodies** (strip YAML frontmatter, keep the body as a plain doc)
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
awk 'BEGIN{n=0} /^---[[:space:]]*$/{n++; next} n>=2{print}' pi-tdd/SKILL.md                         > pi-build/references/tdd.md
awk 'BEGIN{n=0} /^---[[:space:]]*$/{n++; next} n>=2{print}' pi-verification-before-completion/SKILL.md > pi-build/references/verification.md
awk 'BEGIN{n=0} /^---[[:space:]]*$/{n++; next} n>=2{print}' pi-systematic-debugging/SKILL.md          > pi-debug/references/systematic-debugging.md
```

- [ ] **Step 3: Create the symlinks**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
ln -sf ../../pi-build/references/role-wiring.md pi-brainstorm/references/role-wiring.md
ln -sf ../../pi-build/references/role-wiring.md pi-plan/references/role-wiring.md
ln -sf ../../pi-build/references/tdd.md          pi-debug/references/tdd.md
ln -sf ../../pi-build/references/verification.md  pi-debug/references/verification.md
```

- [ ] **Step 4: Write the lint script** `pi/skills/check-skills.sh` (content from "Verification model" above) and `chmod +x pi/skills/check-skills.sh`

- [ ] **Step 5: Verify salvage + symlinks**
Run:
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
for f in pi-build/references/{role-wiring,implementer-prompt,task-reviewer-prompt,code-reviewer,tdd,testing-anti-patterns,verification}.md \
         pi-debug/references/systematic-debugging.md; do test -s "$f" && echo "OK $f" || echo "MISSING $f"; done
for l in pi-brainstorm/references/role-wiring.md pi-plan/references/role-wiring.md pi-debug/references/tdd.md pi-debug/references/verification.md; do
  test -e "$l" && echo "LINK-OK $l" || echo "LINK-BROKEN $l"; done
```
Expected: every line `OK …` / `LINK-OK …`, none MISSING/BROKEN. (Discipline docs still carry old wording — Tasks 2–9 clean them; salvage only moves bytes here.)

- [ ] **Step 6: Commit**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack
git add pi/skills/pi-brainstorm pi/skills/pi-plan pi/skills/pi-build pi/skills/pi-finish pi/skills/pi-debug pi/skills/check-skills.sh
printf '%s\n' 'chore(pi): scaffold native skill dirs + salvage reusable content' > /tmp/cm.txt
git commit -F /tmp/cm.txt
```

---

### Task 2: Rewrite `role-wiring.md` (the shared wiring reference)

Evolve the salvaged `sdd-role-mapping.md` into the native wiring doc. This is the single source the workflow skills point at. Design §4.3, §6.3, §6.4, §7.

**Files:**
- Modify: `pi/skills/pi-build/references/role-wiring.md`
- Create: `pi/skills/pi-build/references/agentOverrides.example.json`

**Interfaces:**
- Produces: the slot→role→tier table, model-policy prose, acceptance stance, and dispatch gotchas that every workflow skill references by relative path (`references/role-wiring.md`).

- [ ] **Step 1: Rewrite the doc's framing and ownership header**
  Retitle to "role-wiring — single-source role/model/dispatch reference for the native pi-* skills." State ownership: owned by `pi-build`, symlinked by `pi-brainstorm`, `pi-plan` (and `pi-review` in Task 8). Remove all "SDD"/"port"/"upstream superpowers template" framing; the native set is not a port.

- [ ] **Step 2: Keep and update the slot→role table** — same 8-role mapping, but the "Default model" column now points at `agentOverrides` (settings), not per-dispatch values. Add a note: "Model routing is configured once in `settings.json` (`agentOverrides.example.json`); dispatch snippets do not set `model:` as the routing mechanism."

- [ ] **Step 3: Delete old gotcha 1** (the "always pass `model:` explicitly" rule) — replaced by `agentOverrides`. Renumber remaining gotchas.

- [ ] **Step 4: Reduce old gotcha 12 to the single override rule** — replace the three-paragraph acceptance saga with: "Acceptance is left to engine inference (read-only roles → `attested`; sync code workers → `checked`; both satisfiable). The ONE override: doc-authoring `planner` → `acceptance: { level: \"attested\", reason: \"doc synthesis, not a code task\" }`, because a doc-writing planner infers `checked` but has no code evidence to show. Never use `reviewed`. Explicit `reviewer` dispatches are the real quality gate."

- [ ] **Step 5: Keep gotchas** for sync-sequential dispatch (async only when parent has other work), worktree-buildability/scaffold-first, batch-no-escalation, assert-conventions-over-legacy-artifacts, `context: fresh` on reviewers, fix-slot-is-worker. Verify each references native names only.

- [ ] **Step 6: Write `agentOverrides.example.json`**
```json
{
  "subagents": {
    "agentOverrides": {
      "worker":          { "model": "minimax/MiniMax-M2.7" },
      "scout":           { "model": "minimax/MiniMax-M2.7" },
      "researcher":      { "model": "minimax/MiniMax-M2.7" },
      "context-builder": { "model": "minimax/MiniMax-M2.7" },
      "delegate":        { "model": "minimax/MiniMax-M2.7" },
      "reviewer":        { "model": "minimax/MiniMax-M3" },
      "oracle":          { "model": "minimax/MiniMax-M3" },
      "planner":         { "model": "minimax/MiniMax-M3" }
    }
  }
}
```
Add a one-paragraph header comment in `role-wiring.md` explaining this is the example to merge into `~/.pi/agent/settings.json`, and that `worker`'s floor is `M2.7` with per-task escalation handled by `pi-build`.

- [ ] **Step 7: Verify**
Run:
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
python3 -c "import json; json.load(open('pi-build/references/agentOverrides.example.json')); print('JSON OK')"
grep -nEi 'superpowers:|pi-sdd|"?reviewed' pi-build/references/role-wiring.md && echo "FORBIDDEN FOUND" || echo "no forbidden strings"
grep -c 'MiniMax-M3\|MiniMax-M2.7' pi-build/references/role-wiring.md
```
Expected: `JSON OK`; `no forbidden strings`; model mentions ≥ 2.

- [ ] **Step 8: Commit**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack
printf '%s\n' 'feat(pi): native role-wiring reference + agentOverrides example' > /tmp/cm.txt
git add pi/skills/pi-build/references/role-wiring.md pi/skills/pi-build/references/agentOverrides.example.json && git commit -F /tmp/cm.txt
```

---

### Task 3: `pi-build/SKILL.md` — the core orchestration skill

The one substantive orchestration skill: per-task `worker`→`reviewer`→fix loop, parallel task-group batch (scaffold-first), and the mandatory final whole-branch review. Absorbs the old `pi-sdd` + `pi-executing-plans` + `pi-parallel` responsibilities. Design §4.1 (build row), §5, §6.2, §7.

**Files:**
- Create: `pi/skills/pi-build/SKILL.md`

**Interfaces:**
- Consumes: `references/role-wiring.md`, `references/implementer-prompt.md`, `references/task-reviewer-prompt.md`, `references/code-reviewer.md`, `references/tdd.md`, `references/verification.md`.
- Produces: the execution contract the pipeline hands off to after plan approval; `pi-finish` runs after its final review is clean.

- [ ] **Step 1: Write frontmatter (verbatim)**
```yaml
---
name: pi-build
description: Auto-invoke to execute an approved plan — per-task worker→reviewer→fix loop with a plan-scoped ledger, parallel task groups run as one scaffold-first worktree batch, and a mandatory final whole-branch review before finishing. Trigger when a plan file exists and the user says to build/implement/execute it. Reads references/role-wiring.md for role/model/dispatch wiring.
---
```

- [ ] **Step 2: Write "Routing" section** — count `### Task N` headers in the plan; any tagged parallel group or large task count runs the full per-task loop; a genuinely tiny plan may run inline, but the final whole-branch review still fires (§7). Re-derive routing from the actual count, never from a plan's self-description (assert-over-legacy-artifacts).

- [ ] **Step 3: Write "Execution shape announcement"** — up front, name the task count, which tasks are sequential, which form the parallel group + its scaffold task, and that the final whole-branch review is the fixed last step. (Transparency nudge, exempt from terse narration.)

- [ ] **Step 4: Write "Per-task loop"** — fresh `worker` per task with the brief from `references/implementer-prompt.md` (requires TDD per `references/tdd.md`, verification per `references/verification.md`, four-status protocol); then a `reviewer` (`context: fresh`) with `references/task-reviewer-prompt.md` (two verdicts). Fix slot re-uses the **same `worker`**. Dispatches are **sync** (parent waits). Brief/report file convention: `.sdd/<plan-stem>-task-<N>-brief.md` → `-report.md`. Example dispatch (no `model:` — routing is `agentOverrides`):
```
subagent({ agent: "worker", task: "<brief>", output: ".sdd/<stem>-task-<N>-report.md", outputMode: "file-only" })
subagent({ agent: "reviewer", context: "fresh", task: "<review brief pointing at the report + diff>" })
```

- [ ] **Step 5: Write "Parallel task groups (scaffold-first)"** — commit a compilable scaffold (types + stubs) first so each worktree branches green; then dispatch the group as ONE batch with `worktree: true`. Batch workers return a status; **never escalate mid-batch** (`contact_supervisor` is sequential-only). Example:
```
subagent({ tasks: [ {agent:"worker", task:"<brief 0>"}, {agent:"worker", task:"<brief 1>"} ], worktree: true })
```
Note the buildability precondition verbatim from `role-wiring.md`.

- [ ] **Step 6: Write "Final whole-branch review (mandatory gate)"** — fires regardless of execution shape (loop/inline/batch); a `reviewer` (`context: fresh`) reviews the cumulative branch using `references/code-reviewer.md`; no handoff to `pi-finish` until it is clean. Add a "Never" red flag: no finish/merge before the gate is clean.

- [ ] **Step 7: Write "Ledger" + "Verify before completion"** — plan-scoped `.sdd/<plan-stem>-progress.md`; completion requires fresh verification evidence (`references/verification.md`).

- [ ] **Step 8: Scrub the salvaged reference docs** — the prompt/discipline files copied in Task 1 were written for the port and mention old names (`pi-sdd`, etc.); rewrite those references to native names (or drop them) so they read as native content. The `.sdd/` ledger *path* may stay (it is a directory name, not a skill name).
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
grep -rnEi 'superpowers:|pi-sdd|pi-plans\b|pi-executing-plans|pi-parallel|pi-tdd\b|pi-verification-before-completion' \
  pi-build/references/*.md
# edit each hit to native wording; the discipline/prompt content itself stays
```
Expected after edits: the grep prints nothing.

- [ ] **Step 9: Verify**
Run:
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
grep -qE '^name: pi-build' pi-build/SKILL.md && grep -qE '^description:' pi-build/SKILL.md && echo "frontmatter OK"
grep -nEi 'superpowers:|pi-sdd|pi-parallel|pi-executing-plans|acceptance: *"?reviewed' pi-build/SKILL.md && echo "FORBIDDEN" || echo "clean names"
grep -q 'worktree: true' pi-build/SKILL.md && grep -qi 'final whole-branch' pi-build/SKILL.md && echo "core sections present"
```
Expected: `frontmatter OK`; `clean names`; `core sections present`.

- [ ] **Step 10: Commit**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack
printf '%s\n' 'feat(pi): pi-build orchestration skill (per-task loop + batch + final review)' > /tmp/cm.txt
git add pi/skills/pi-build && git commit -F /tmp/cm.txt
```

---

### Task 4: `pi-brainstorm/SKILL.md`

Recon fan-out → planner synthesis → write spec → **stop for user approval**. Design §4.1 (brainstorm row), §5, §6.2.

**Files:**
- Create: `pi/skills/pi-brainstorm/SKILL.md`

**Interfaces:**
- Consumes: `references/role-wiring.md` (symlink).
- Produces: `docs/specs/<feature>.md`, then stops. `pi-plan` consumes this spec.

- [ ] **Step 1: Frontmatter (verbatim)**
```yaml
---
name: pi-brainstorm
description: Auto-invoke before creative/feature work to turn an idea into a spec — parallel recon (scout + oracle + optional researcher) then a planner synthesis, written to docs/specs/<feature>.md. Stops for user approval before planning. Trigger on "let's build/design X", feature ideas, or vague requirements. Reads references/role-wiring.md.
---
```

- [ ] **Step 2: "Recon (parallel)" section** — a static parallel step: `scout` (codebase) + `oracle` (assumptions/drift) + optional `researcher` (external facts; requires `pi-web-access` — degrade to scout+oracle if absent). Foreground-parallel (parent waits). Example:
```
subagent({ tasks: [ {agent:"scout", task:"<recon>"}, {agent:"oracle", task:"<assumptions>"} ] })
```

- [ ] **Step 3: "Synthesis" section** — sequential `planner` writes `docs/specs/<feature>.md`. **Pin acceptance:** `acceptance: { level: "attested", reason: "doc synthesis, not a code task" }`, sync. Example:
```
subagent({ agent:"planner", task:"<synthesis brief>", output:"docs/specs/<feature>.md", acceptance:{ level:"attested", reason:"doc synthesis, not a code task" } })
```

- [ ] **Step 4: "Stop for approval" section** — always persist the spec file even if the discussion was inline (assert-over-legacy-artifacts); then explicitly stop and ask the user to approve the spec before `pi-plan`.

- [ ] **Step 5: Verify**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
grep -qE '^name: pi-brainstorm' pi-brainstorm/SKILL.md && echo "frontmatter OK"
grep -q 'docs/specs/' pi-brainstorm/SKILL.md && grep -qi 'attested' pi-brainstorm/SKILL.md && grep -qi 'approv' pi-brainstorm/SKILL.md && echo "spec+gate present"
grep -nEi 'superpowers:|pi-brainstorming\b' pi-brainstorm/SKILL.md && echo "FORBIDDEN" || echo "clean"
```
Expected: `frontmatter OK`; `spec+gate present`; `clean`.

- [ ] **Step 6: Commit**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack
printf '%s\n' 'feat(pi): pi-brainstorm skill (recon->synthesis->spec, stop for approval)' > /tmp/cm.txt
git add pi/skills/pi-brainstorm/SKILL.md && git commit -F /tmp/cm.txt
```

---

### Task 5: `pi-plan/SKILL.md`

Spec → task-by-task plan, tag parallel groups + scaffold task, count-based routing → **stop for approval**. Design §4.1 (plan row), §6.2, §7.

**Files:**
- Create: `pi/skills/pi-plan/SKILL.md`

**Interfaces:**
- Consumes: `docs/specs/<feature>.md`, `references/role-wiring.md` (symlink).
- Produces: `docs/plans/YYYY-MM-DD-<feature>.md` with `### Task N` headers; independent same-package groups tagged `[parallel-group: <name>]` with a preceding scaffold task. `pi-build` consumes this.

- [ ] **Step 1: Frontmatter (verbatim)**
```yaml
---
name: pi-plan
description: Auto-invoke when a spec is ready to turn it into a task-by-task implementation plan at docs/plans/YYYY-MM-DD-<feature>.md, tagging independent parallel groups and their scaffold task. Stops for user approval before building. Trigger on "plan this", an approved spec, or "break X into tasks". Reads references/role-wiring.md.
---
```

- [ ] **Step 2: "Authoring" section** — `planner` writes the plan incrementally (header then per-task edits to avoid output truncation). Pin `acceptance:{level:"attested",reason:"doc synthesis, not a code task"}`, sync. Emit `pi-*` headers, never `superpowers:*` (assert-over-legacy-artifacts).

- [ ] **Step 3: "Parallel-group tagging + scaffold task" section** — tag independent, same-package tasks as one group and emit a preceding scaffold task (types + stubs) so the group is buildable in isolation (§7). This is what `pi-build` Step 5 consumes.

- [ ] **Step 4: "Routing note + stop" section** — the plan's task count drives `pi-build` (re-derived from `### Task N`, not any self-label). Persist the plan file; stop and ask the user to approve before `pi-build`.

- [ ] **Step 5: Verify**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
grep -qE '^name: pi-plan' pi-plan/SKILL.md && echo "frontmatter OK"
grep -q 'docs/plans/' pi-plan/SKILL.md && grep -qi 'parallel-group' pi-plan/SKILL.md && grep -qi 'scaffold' pi-plan/SKILL.md && grep -qi 'approv' pi-plan/SKILL.md && echo "sections present"
grep -nEi 'superpowers:|pi-plans\b|pi-sdd' pi-plan/SKILL.md && echo "FORBIDDEN" || echo "clean"
```
Expected: `frontmatter OK`; `sections present`; `clean`.

- [ ] **Step 6: Commit**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack
printf '%s\n' 'feat(pi): pi-plan skill (spec->tagged plan, stop for approval)' > /tmp/cm.txt
git add pi/skills/pi-plan/SKILL.md && git commit -F /tmp/cm.txt
```

---

### Task 6: `pi-finish/SKILL.md`

Branch completion: verify → merge/PR/keep/discard → clean worktrees. Design §4.1 (finish row). No subagent dispatch (no role-wiring symlink needed).

**Files:**
- Create: `pi/skills/pi-finish/SKILL.md`

**Interfaces:**
- Consumes: a branch whose `pi-build` final whole-branch review is clean.
- Produces: the user's integration choice, executed; worktrees cleaned up.

- [ ] **Step 1: Frontmatter (verbatim)**
```yaml
---
name: pi-finish
description: Auto-invoke when implementation is complete and the final whole-branch review is clean, to integrate the branch — verify tests, detect the environment, present merge/PR/keep/discard options, execute the choice, and clean up any worktrees. Trigger on "finish/wrap up/merge this branch" after build. Never runs before pi-build's final review gate is clean.
---
```

- [ ] **Step 2: "Verify gate" section** — re-run tests; refuse to proceed if the final whole-branch review has not passed (cross-reference `pi-build`'s mandatory gate).

- [ ] **Step 3: "Options" section** — present merge / open PR (`gh` for github, `forgejo` skill for git.fiatcode.dev) / keep branch / discard; execute; clean up worktrees.

- [ ] **Step 4: Verify**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
grep -qE '^name: pi-finish' pi-finish/SKILL.md && echo "frontmatter OK"
grep -qiE 'merge|PR|discard' pi-finish/SKILL.md && grep -qi 'worktree' pi-finish/SKILL.md && echo "sections present"
grep -nEi 'superpowers:|pi-finishing-branch' pi-finish/SKILL.md && echo "FORBIDDEN" || echo "clean"
```
Expected: `frontmatter OK`; `sections present`; `clean`.

- [ ] **Step 5: Commit**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack
printf '%s\n' 'feat(pi): pi-finish skill (verify -> integrate -> cleanup)' > /tmp/cm.txt
git add pi/skills/pi-finish/SKILL.md && git commit -F /tmp/cm.txt
```

---

### Task 7: `pi-debug/SKILL.md` + clean the discipline doc

Thin situational skill: reproduce → root-cause (read-only) → fix → verify, backed by the salvaged `systematic-debugging.md`. Design §3 (bucket 2), §4.2 (debug row).

**Files:**
- Create: `pi/skills/pi-debug/SKILL.md`
- Modify: `pi/skills/pi-debug/references/systematic-debugging.md` (strip any `superpowers:*`/old-name references left from salvage; keep the discipline content)

**Interfaces:**
- Consumes: `references/systematic-debugging.md`, `references/tdd.md` (symlink), `references/verification.md` (symlink), `references/role-wiring.md`? — debug dispatches roles, so add a `role-wiring.md` symlink in Step 1.
- Produces: a root-caused, fixed, verified change (not a spec/plan/pipeline run).

- [ ] **Step 1: Add role-wiring symlink for debug's dispatches**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
ln -sf ../../pi-build/references/role-wiring.md pi-debug/references/role-wiring.md
```

- [ ] **Step 2: Frontmatter (verbatim)**
```yaml
---
name: pi-debug
description: Auto-invoke when a bug, test failure, or unexpected behavior appears — reproduce, find the root cause before any fix (read-only scout/oracle for deep investigation), fix test-first, then verify. Not a feature build (no spec/plan). Trigger on "debug X", "why is Y failing", crashes, flaky tests. Reads references/systematic-debugging.md.
---
```

- [ ] **Step 3: "Discipline" section** — link `references/systematic-debugging.md`; state the Iron Law (no fix before root cause).

- [ ] **Step 4: "Dispatch note" section** — for deep investigation, dispatch a read-only `scout` (trace) or `oracle` (reason about why), then a `worker` applies the minimal fix test-first (`references/tdd.md`), then verify (`references/verification.md`). Keep it light — two or three dispatches, no pipeline machinery. Sync dispatches.

- [ ] **Step 5: Clean the salvaged discipline doc**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
grep -nEi 'superpowers:|pi-systematic-debugging' pi-debug/references/systematic-debugging.md
# edit out any such references; the discipline content itself stays
```

- [ ] **Step 6: Verify**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
grep -qE '^name: pi-debug' pi-debug/SKILL.md && echo "frontmatter OK"
grep -qi 'root cause' pi-debug/SKILL.md && echo "discipline present"
test -e pi-debug/references/role-wiring.md && echo "LINK-OK"
grep -rnEi 'superpowers:|pi-systematic-debugging' pi-debug/ && echo "FORBIDDEN" || echo "clean"
```
Expected: `frontmatter OK`; `discipline present`; `LINK-OK`; `clean`.

- [ ] **Step 7: Commit**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack
printf '%s\n' 'feat(pi): pi-debug skill (situational, systematic-debugging discipline)' > /tmp/cm.txt
git add pi/skills/pi-debug && git commit -F /tmp/cm.txt
```

---

### Task 8: `pi-review/SKILL.md` (standalone review — rewrite in place)

Thin situational skill: dispatch a fresh-context `reviewer` for on-demand review. Design §4.2 (standalone review row). `pi-review` keeps its name, so rewrite in place; repoint its references to the native hub.

**Files:**
- Modify: `pi/skills/pi-review/SKILL.md` (full rewrite)
- Replace symlink: `pi/skills/pi-review/references/sdd-role-mapping.md` → remove; add `pi-review/references/role-wiring.md` → `../../pi-build/references/role-wiring.md`
- Remove: `pi/skills/pi-review/references/code-reviewer.md` (now owned by `pi-build`); add symlink → `../../pi-build/references/code-reviewer.md`

**Interfaces:**
- Consumes: `references/role-wiring.md`, `references/code-reviewer.md` (both symlinks to `pi-build`).
- Produces: two-verdict review findings (spec compliance + code quality) on demand.

- [ ] **Step 1: Repoint references**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
rm -f pi-review/references/sdd-role-mapping.md pi-review/references/code-reviewer.md
ln -sf ../../pi-build/references/role-wiring.md  pi-review/references/role-wiring.md
ln -sf ../../pi-build/references/code-reviewer.md pi-review/references/code-reviewer.md
```

- [ ] **Step 2: Frontmatter (verbatim)**
```yaml
---
name: pi-review
description: Auto-invoke for on-demand adversarial code review outside a build — dispatch a fresh-context reviewer for two verdicts (spec compliance + code quality) with severity-graded findings, on a diff, file, or whole branch. Trigger on "review this", "check my changes". Reads references/code-reviewer.md and references/role-wiring.md.
---
```

- [ ] **Step 3: "Dispatch" section** — `reviewer` with `context: "fresh"`, brief from `references/code-reviewer.md`, two-verdict contract; never pre-judge findings in the brief (gotcha in `role-wiring.md`). Sync. Example:
```
subagent({ agent:"reviewer", context:"fresh", task:"<review brief + target>" })
```

- [ ] **Step 4: Verify**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
grep -qE '^name: pi-review' pi-review/SKILL.md && echo "frontmatter OK"
test -e pi-review/references/role-wiring.md && test -e pi-review/references/code-reviewer.md && echo "LINKS-OK"
grep -nEi 'superpowers:|sdd-role-mapping|pi-sdd' pi-review/SKILL.md && echo "FORBIDDEN" || echo "clean"
```
Expected: `frontmatter OK`; `LINKS-OK`; `clean`.

- [ ] **Step 5: Commit**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack
printf '%s\n' 'feat(pi): rewrite pi-review as native standalone reviewer skill' > /tmp/cm.txt
git add pi/skills/pi-review && git commit -F /tmp/cm.txt
```

---

### Task 9: `pi-receiving-review/SKILL.md` (pure discipline — rewrite in place)

Pure discipline, no dispatch: verify before implementing, reasoned pushback, no performative agreement. Design §3 (bucket 2/3), §4.2 (receiving-review row).

**Files:**
- Modify: `pi/skills/pi-receiving-review/SKILL.md` (full rewrite; strip any port/orchestration framing)

**Interfaces:**
- Consumes: nothing (pure discipline).
- Produces: the reception discipline the controller follows when review feedback arrives.

- [ ] **Step 1: Frontmatter (verbatim)**
```yaml
---
name: pi-receiving-review
description: Auto-invoke when receiving code-review feedback, before implementing suggestions — verify each point against the code before acting, ask before assuming, push back with reasoning where warranted, no performative agreement. Trigger on "here's the review", incoming PR comments, reviewer findings to address.
---
```

- [ ] **Step 2: Body** — the reception discipline as prose (verify-before-implement; reasoned pushback; distinguish taste from correctness). No `subagent(...)` calls — this is content, not orchestration.

- [ ] **Step 3: Verify**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
grep -qE '^name: pi-receiving-review' pi-receiving-review/SKILL.md && echo "frontmatter OK"
grep -q 'subagent(' pi-receiving-review/SKILL.md && echo "UNEXPECTED dispatch" || echo "no dispatch (correct)"
grep -nEi 'superpowers:' pi-receiving-review/SKILL.md && echo "FORBIDDEN" || echo "clean"
```
Expected: `frontmatter OK`; `no dispatch (correct)`; `clean`.

- [ ] **Step 4: Commit**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack
printf '%s\n' 'feat(pi): rewrite pi-receiving-review as pure discipline skill' > /tmp/cm.txt
git add pi/skills/pi-receiving-review && git commit -F /tmp/cm.txt
```

---

### Task 10: Remove the superseded port skills

Delete the old skill directories now that their content is salvaged and their replacements exist. Design §6.5, §6.6 (option A wipe).

**Files:**
- Remove: `pi/skills/pi-brainstorming/`, `pi/skills/pi-plans/`, `pi/skills/pi-executing-plans/`, `pi/skills/pi-parallel/`, `pi/skills/pi-sdd/`, `pi/skills/pi-finishing-branch/`, `pi/skills/pi-systematic-debugging/`, `pi/skills/pi-tdd/`, `pi/skills/pi-verification-before-completion/`

**Interfaces:**
- Consumes: nothing. (All kept content was copied in Task 1; `pi-sdd/references/sdd-role-mapping.md` was the symlink target for the old skills — those skills are all being removed together, so no dangling links remain.)

- [ ] **Step 1: Confirm no new skill still points into an old dir** (all native symlinks target `pi-build`, verified in earlier tasks)
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
for l in $(find pi-brainstorm pi-plan pi-build pi-finish pi-debug pi-review pi-receiving-review -type l); do
  echo "$l -> $(readlink "$l")"; done | grep -E 'pi-sdd|pi-tdd|pi-systematic-debugging|pi-review/references/sdd' && echo "STILL POINTS TO OLD" || echo "no old targets"
```
Expected: `no old targets`.

- [ ] **Step 2: Remove old dirs**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
git rm -r pi-brainstorming pi-plans pi-executing-plans pi-parallel pi-sdd pi-finishing-branch pi-systematic-debugging pi-tdd pi-verification-before-completion
```

- [ ] **Step 3: Verify remaining set + no dangling links**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
ls -1d pi-*/
for l in $(find pi-* -type l); do test -e "$l" && echo "LINK-OK $l" || echo "DANGLING $l"; done
```
Expected: exactly `pi-brainstorm pi-build pi-debug pi-finish pi-plan pi-receiving-review pi-review`; every link `LINK-OK`.

- [ ] **Step 4: Commit**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack
printf '%s\n' 'refactor(pi): remove superseded port skills (native set replaces them)' > /tmp/cm.txt
git commit -F /tmp/cm.txt
```

---

### Task 11: Full structural sweep + cross-reference consistency

Run the lint across the whole set, check cross-references resolve, and confirm triggering descriptions cover the intended natural-language entry points. Design §6 (all), Verification model.

**Files:**
- Modify: any skill with drift found (fix inline)

**Interfaces:**
- Consumes: the whole `pi/skills/` tree.
- Produces: a clean lint + a coherence confirmation before field testing.

- [ ] **Step 1: Run the lint**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
./check-skills.sh
```
Expected: `SKILLS LINT: clean` (exit 0). Fix anything it flags.

- [ ] **Step 2: Cross-reference sweep** — every `references/<file>` path a SKILL.md cites must resolve; every dispatch snippet uses only real 0.33.1 options.
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack/pi/skills
grep -rhoE 'references/[a-zA-Z0-9._-]+' pi-*/SKILL.md | sort -u | while read r; do
  found=0; for d in pi-*/; do [ -e "$d$r" ] && found=1; done
  [ "$found" = 1 ] && echo "REF-OK $r" || echo "REF-MISSING $r"; done
grep -rnE 'subagent\(' pi-*/SKILL.md | grep -vE 'agent|tasks|chain|context|worktree|acceptance|output|task:' | head
```
Expected: every `REF-OK`; second grep prints nothing suspicious (no unknown option names).

- [ ] **Step 3: Triggering check** — read each `description:` and confirm it names the natural-language triggers for that entry point (build/plan/brainstorm/finish/debug/review/receiving-review) so single-step entry works. Tighten any weak description inline.

- [ ] **Step 4: Commit (if any fixes)**
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack
printf '%s\n' 'fix(pi): structural sweep + cross-reference consistency for native set' > /tmp/cm.txt
git add pi/skills && git commit -F /tmp/cm.txt || echo "nothing to fix"
```

---

### Task 12: Field validation (the real gate — behavioral, not structural)

Behavioral validation on a real repo. This is the user's stability standard, not a code step — no red-green. Design §6 pointers, `pi/PROMPT-TEST-F.md`.

**Files:**
- None modified in this repo (runs happen in the pi harness against `weft`); record outcomes in a short `pi/FIELD-TEST-REPORT-H.md`.

**Interfaces:**
- Consumes: the completed native `pi/skills/` set installed into the pi harness.
- Produces: a pass/fail judgment; a skill is "stable" after 2–3 clean field uses.

- [ ] **Step 1: Install/point the pi harness at the native skills** and apply `agentOverrides.example.json` into `~/.pi/agent/settings.json`; verify with `/subagents-models` that per-role routing resolved (worker→M2.7, reviewer/oracle/planner→M3).

- [ ] **Step 2: Run `PROMPT-TEST-F` on `weft`** (natural-driving) end-to-end: brainstorm→approve spec→plan→approve plan→build (incl. a parallel group)→final review→finish. Watch for the old failure modes (acceptance hang, batch escalation, dropped final review, legacy-artifact contamination).

- [ ] **Step 3: Repeat 2–3 times** until 2–3 clean runs; log each run (session id, outcome, any defect) in `pi/FIELD-TEST-REPORT-H.md`.

- [ ] **Step 4: Mark stable or iterate** — if a run surfaces a defect, root-cause it, fix the relevant skill, and re-run (same defect-discovery loop as Reports E/F). Commit the report.
```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack
printf '%s\n' 'docs(pi): field-test report H — native skill set validation' > /tmp/cm.txt
git add pi/FIELD-TEST-REPORT-H.md && git commit -F /tmp/cm.txt
```

---

## Notes for the executor

- **The full prose of each SKILL.md is the deliverable you write** — this plan specifies frontmatter verbatim, the required sections, the exact dispatch shapes where the API matters, and the verification. Draw the section *content* from `pi/NATIVE-REBUILD-DESIGN.md` (cited per task) and the salvaged source files; keep the terse, engineer-direct voice of the existing skills.
- **Do not re-teach orchestration the engine does.** If you find yourself writing "spin up a helper, then spin up a reviewer" as generic prose, stop — name the role and the dispatch shape, and point at `role-wiring.md`.
- **`/tmp/cm.txt`** is reused for commit messages; each task overwrites it. If running tasks in parallel worktrees, use a per-task path instead.
