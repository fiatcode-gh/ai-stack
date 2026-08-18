# Ledger-Driven Development Skill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a Claude-only `ledger-driven-development` skill that carries the ledger-driven architect method — the seven-phase loop plus the evidence doctrine — extracted generically from FruitTracker's `docs/ca1/` artifacts.

**Architecture:** A new canonical skill tier at `claude/skills/`, consumed in place by a marketplace plugin through a relative symlink. `SKILL.md` holds the operating model, a seven-phase routing table, and the superpowers composition table; four `references/*.md` files hold the templates and the doctrine. One dependency-free structural test guards the wiring.

**Tech Stack:** Markdown skill files, JSON plugin manifests, POSIX symlinks, Node's built-in test-free assertion style (`node tests/*.test.mjs`).

**Spec:** `docs/superpowers/specs/2026-08-18-ledger-driven-development-skill-design.md`

## Global Constraints

- **Generic only.** No project, repository, person, or tool-specific names in any skill file. No `FruitTracker`, `rest-api`, `CA1`, `RBAC`, `ClickUp`, `Gradle`, `ArchUnit`, `Podman`, `Var-J`, `Jimmy`. FruitTracker's ledgers stay the live reference the user reads by convention, never embedded content.
- **This tier is deliberately harness-bound.** Naming worktrees, subagents, peer sessions, and the plan-then-execute skill pair is required, not a violation. **Never extend `tests/skills-content-guard.test.mjs` to cover `claude/skills/`** — that guard exists for `shared/skills/` only, and its whole point is the vocabulary this tier needs.
- **Never write to `shared/skills/`** in this plan. Nothing here touches Pi.
- **Prose register:** short plain sentences; the reader is a non-native English speaker. Expand abbreviations on first use. Keep technical names exact.
- **Never use the `§` section-sign.** Write "section 8".
- **Commits:** Conventional Commits (`feat:`, `test:`, `docs:`).
- **Every commit's exit state must be green.** `node tests/ledger-skill.test.mjs` passes at the end of every task. This is one of the doctrine rules the skill itself teaches, so the plan obeys it.
- Tests are discovered by glob in `tests/run.sh`. **Do not edit `tests/run.sh`** — dropping a `*.test.mjs` file into `tests/` is the whole registration.

---

### Task 1: Tier, plugin wiring, and the structural guard

Creates the `claude/skills/` tier, the marketplace plugin that symlinks into it, and the test that proves both. Ends with a discoverable but not-yet-detailed skill.

**Files:**
- Test: `tests/ledger-skill.test.mjs` (create)
- Create: `claude/skills/ledger-driven-development/SKILL.md`
- Create: `claude/marketplace/plugins/ledger-driven-development/.claude-plugin/plugin.json`
- Create: `claude/marketplace/plugins/ledger-driven-development/skills/ledger-driven-development` (relative symlink)
- Modify: `claude/marketplace/.claude-plugin/marketplace.json` (append one entry to `plugins`)
- Modify: `README.md` (Layout block, plus a Tenants section)

**Interfaces:**
- Consumes: nothing.
- Produces: the constant `SKILL = "ledger-driven-development"` used as directory name, frontmatter `name`, `plugin.json` `name`, and `marketplace.json` `name`; the reference-file discovery contract — any string matching `references/<file>.md` inside `SKILL.md` must resolve to a real file under `claude/skills/ledger-driven-development/references/`.

- [ ] **Step 1: Write the failing test**

Create `tests/ledger-skill.test.mjs`:

```js
// Structural guard for the Claude-only skill tier under claude/skills/.
//
// The harness-neutrality guard (skills-content-guard.test.mjs) deliberately does
// NOT cover this tier. That guard forbids "Claude Code", "Skill tool" and the
// backticked editing-tool names because shared/skills/ serves Pi too; this tier
// exists precisely to permit that vocabulary. So this suite asserts the tier
// exists and is wired correctly — never that it is harness-neutral.
//
// Dependency-free. Run: node tests/ledger-skill.test.mjs
import {
	existsSync,
	readFileSync,
	readlinkSync,
	realpathSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const SKILL = "ledger-driven-development";
const canonical = path.join(root, "claude/skills", SKILL);
const pluginDir = path.join(root, "claude/marketplace/plugins", SKILL);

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

// 1. Canonical source, with frontmatter the harness can parse.
const skillMd = path.join(canonical, "SKILL.md");
check("canonical SKILL.md exists", existsSync(skillMd));
const text = existsSync(skillMd) ? readFileSync(skillMd, "utf8") : "";
const fm = /^---\n([\s\S]*?)\n---/.exec(text);
check("frontmatter block present", fm !== null);
check(
	"frontmatter declares the skill name",
	fm !== null && new RegExp(`^name:\\s*${SKILL}\\s*$`, "m").test(fm[1]),
);
check(
	"frontmatter carries a description",
	fm !== null && /^description:\s*\S/m.test(fm[1]),
);

// 2. The marketplace consumes the canonical source in place. A copy would drift;
// an absolute link would break on any other checkout path.
const link = path.join(pluginDir, "skills", SKILL);
check("marketplace skill symlink exists", existsSync(link));
check(
	"symlink resolves to claude/skills/<skill>",
	existsSync(link) && realpathSync(link) === realpathSync(canonical),
);
check(
	"symlink is relative, not absolute",
	existsSync(link) && !path.isAbsolute(readlinkSync(link)),
);

// 3. Plugin manifest.
const manifestPath = path.join(pluginDir, ".claude-plugin/plugin.json");
check("plugin.json exists", existsSync(manifestPath));
const plugin = existsSync(manifestPath)
	? JSON.parse(readFileSync(manifestPath, "utf8"))
	: {};
check("plugin.json name matches the plugin directory", plugin.name === SKILL);
check(
	"plugin.json carries a description",
	typeof plugin.description === "string" && plugin.description.length > 0,
);

// 4. Marketplace registration — an unregistered plugin is not installable.
const mkt = JSON.parse(
	readFileSync(
		path.join(root, "claude/marketplace/.claude-plugin/marketplace.json"),
		"utf8",
	),
);
const entry = (mkt.plugins ?? []).find((p) => p.name === SKILL);
check("plugin registered in marketplace.json", entry !== undefined);
check(
	"marketplace entry points at ./plugins/<skill>",
	entry?.source === `./plugins/${SKILL}`,
);

// 5. Every reference the skill names must exist. A pointer to a missing file is
// worse than silence: the reader follows it and finds nothing. Vacuously true
// until SKILL.md starts naming references, which is deliberate — the reference
// files land in later tasks, and each one keeps this suite green.
const named = [...text.matchAll(/references\/([a-z0-9-]+\.md)/g)].map(
	(m) => m[1],
);
for (const ref of [...new Set(named)])
	check(
		`named reference exists: references/${ref}`,
		existsSync(path.join(canonical, "references", ref)),
	);

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/ledger-skill.test.mjs`
Expected: FAIL. First failures are `canonical SKILL.md exists` and `frontmatter block present`, then a thrown `ENOENT` on the `marketplace.json` read is not expected — that file already exists, so the run reaches the end and reports a nonzero `passed` count with exit status 1.

- [ ] **Step 3: Create the canonical skill with frontmatter only**

Create `claude/skills/ledger-driven-development/SKILL.md`. Body stays deliberately thin — the routing table arrives in Task 2, and naming a reference file before it exists would redden the suite.

```markdown
---
name: ledger-driven-development
description: Run a multi-story engineering epic as an architect session that decides, specs, hands off, and verifies — but never writes production code. Keeps a durable epic ledger that survives context compaction, so decisions, status, and open questions outlive any single session. Trigger when starting or resuming a multi-story or cross-repo epic, when a story needs a spec or a handoff prompt for a separate build session, when a build session's diff comes back for verification, or when the user mentions a ledger, an epic ledger, an architect session, a build handoff, or resuming an epic. Do not trigger for single-task work that fits one session — use writing-plans instead.
---

# Ledger-driven development

Run a multi-story epic as two separated roles. An **architect session** decides,
specs, hands off, and verifies. **Build sessions** write the code, elsewhere. A
durable **ledger** carries the decisions between them, so the work survives
context compaction and session death.

The architect session writes planning artifacts only. It never writes production
code.
```

- [ ] **Step 4: Create the plugin manifest**

Create `claude/marketplace/plugins/ledger-driven-development/.claude-plugin/plugin.json`:

```json
{
  "name": "ledger-driven-development",
  "description": "Run a multi-story engineering epic as an architect session that specs, hands off, and verifies, backed by a durable decision ledger that survives context compaction.",
  "author": {
    "name": "fiatcode",
    "email": "103254895+fiatcode-gh@users.noreply.github.com"
  }
}
```

- [ ] **Step 5: Create the relative symlink**

From the plugin's `skills/` directory, four levels up reaches `claude/`, so the target is `../../../../skills/<skill>`. Verify the arithmetic rather than trusting it — an existing sibling plugin uses five levels because it targets `shared/skills/`, not `claude/skills/`.

```bash
mkdir -p claude/marketplace/plugins/ledger-driven-development/skills
ln -s ../../../../skills/ledger-driven-development \
  claude/marketplace/plugins/ledger-driven-development/skills/ledger-driven-development
ls -l claude/marketplace/plugins/ledger-driven-development/skills/
readlink -e claude/marketplace/plugins/ledger-driven-development/skills/ledger-driven-development
```

Expected: `readlink -e` prints an absolute path ending in `ai-stack/claude/skills/ledger-driven-development`. An empty result means the link is dangling — fix the level count before continuing.

- [ ] **Step 6: Register the plugin in the marketplace**

Append this object to the `plugins` array in `claude/marketplace/.claude-plugin/marketplace.json`, after the existing `forgejo` entry. Keep the file's two-space indentation.

```json
    {
      "name": "ledger-driven-development",
      "description": "Run a multi-story engineering epic as an architect session that specs, hands off, and verifies, backed by a durable decision ledger that survives context compaction.",
      "author": {
        "name": "fiatcode",
        "email": "103254895+fiatcode-gh@users.noreply.github.com"
      },
      "category": "developer-tools",
      "source": "./plugins/ledger-driven-development"
    }
```

- [ ] **Step 7: Run test to verify it passes**

Run: `node tests/ledger-skill.test.mjs`
Expected: PASS, `12/12 passed`, exit status 0.

Then confirm nothing else regressed, and that the new suite was picked up by the glob:

Run: `bash tests/run.sh`
Expected: every suite reports `PASS`, including `PASS ledger-skill.test.mjs`.

- [ ] **Step 8: Update the README**

Two edits to `README.md`.

First, in the Layout code block, add the new tier immediately after the `shared/` subtree and before the `pi/` line:

```
├── claude/skills/           canonical Claude-only SKILL.md sources (harness-bound;
│                            named worktrees, subagents and peer sessions rule out shared/)
```

Second, add a Tenants section after the `forgejo` plugin section. The outer fence
below is four backticks because the content itself contains a fenced block —
copy the inner content, not the outer fence:

````markdown
### Claude Code — `ledger-driven-development` plugin

Single-skill plugin for running a multi-story epic as an architect session that
specs, hands off, and verifies, backed by a durable decision ledger that survives
context compaction.

- `ledger-driven-development:ledger-driven-development`

Install:

```sh
/plugin install ledger-driven-development@fiatcode
```

This is the first tenant of the **Claude-only tier** at `claude/skills/`. It
cannot live in `shared/skills/`: the workflow has to name git worktrees,
subagents, peer sessions and the plan-then-execute skill pair, which
`tests/skills-content-guard.test.mjs` forbids there because Pi reads that whole
directory in place. Guarded by `tests/ledger-skill.test.mjs`, which checks the
wiring rather than harness-neutrality.
````

- [ ] **Step 9: Commit**

```bash
git add tests/ledger-skill.test.mjs claude/skills claude/marketplace README.md
git commit -m "feat: add the Claude-only skill tier and ledger-driven-development plugin"
```

---

### Task 2: `verification-doctrine.md` — the evidence rules

The substrate the other three references cite, so it lands first. About a dozen project-neutral rules, plus the verify-the-return procedure for phase 6.

**Files:**
- Create: `claude/skills/ledger-driven-development/references/verification-doctrine.md`
- Modify: `claude/skills/ledger-driven-development/SKILL.md` (add the routing table, with the phase 6 row)
- Test: `tests/ledger-skill.test.mjs` (add one assertion)

**Interfaces:**
- Consumes: the reference-discovery contract from Task 1 — writing `references/verification-doctrine.md` anywhere in `SKILL.md` makes the suite require that file.
- Produces: the routing table itself, a markdown table with header `| Phase | Do this | Reference |`; Tasks 3 to 5 add rows to it. Rule numbering `1.` to `13.` in the doctrine file, cited elsewhere as "doctrine rule 5".

- [ ] **Step 1: Add the failing assertion**

In `tests/ledger-skill.test.mjs`, insert this immediately before the `for (const ref of ...)` loop in section 5:

```js
check("SKILL.md names at least one reference file", named.length > 0);
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/ledger-skill.test.mjs`
Expected: FAIL on `SKILL.md names at least one reference file`, `12/13 passed`, exit status 1.

- [ ] **Step 3: Write the doctrine reference**

Create `claude/skills/ledger-driven-development/references/verification-doctrine.md`.

Open with one sentence naming the recurring failure the rules exist to prevent: **cheap structural evidence promoted to a semantic guarantee.**

Then a numbered list, `1.` to `13.`, each rule one or two sentences. Use exactly these rules, in this order, phrased generically:

1. Every claim is a claim until you have re-read the cited source yourself — including your own claims, and including the ledger's.
2. A pattern that cannot match what it seeks reads as absence of evidence. Anchor identifier searches; search a schema by column or constraint name rather than by statement head; never compare against output you have not confirmed is output.
3. Never enumerate a set by searching for the members you expect. Read the construction site where the compiler or the framework lists them.
4. For any "cannot happen" claim about a value, name the code that constrains it, or test it.
5. A tool run with no success or failure line did not run. Read counts from machine-readable result files, never from console scrollback.
6. A count is not evidence of a population until you have checked the denominator. A count obtained by differencing two reports is weaker still.
7. Verifying a claim with the instrument that produced it is not independent verification. This cuts both ways — re-run a downgrade, not only a win.
8. The obvious mutation and the useful mutation are not the same mutation. A control that stays green is worth reporting, not hiding: a table of only reds proves the tests fire, while one that also shows what cannot be caught tells you the shape of what is actually pinned.
9. Say plainly what a test cannot prove.
10. A plan must not define a reviewable unit whose exit state is red.
11. After adding any section to a prompt or a spec, re-read the verification block against the whole document. A section can contradict a decision made later in the same file, not just the block itself.
12. Disagree in the open. Conceding to a wrong review finding puts an unnecessary change into approved work.
13. Record the reason with the rule. A standing rule whose rationale was never written is one a future session drops, because it cannot see what the rule protected.

Close with a `## Verifying a returned diff` section — phase 6 — as an ordered procedure:

1. Confirm the branch and that the tree is clean; confirm the remote head still matches what you were told, both before reading and again before posting anything.
2. Run the tests yourself. Read counts from result files.
3. Read the whole diff against the spec, item by item: everything required, nothing extra.
4. **Only now read the worker's report.** A report read first frames everything after it. Treat it as a set of claims, never proof.
5. Check each claim with an instrument the worker did not use (rule 7).
6. Never record a process breach against a build session from an artifact mismatch alone.

- [ ] **Step 4: Add the routing table to `SKILL.md`**

Append to `SKILL.md`, after the intro paragraphs:

```markdown
## The loop

Seven phases. Read the named reference before acting in that phase.

| Phase | Do this | Reference |
|---|---|---|
| 6. Verify the return | Evidence before report: run the tests, read the diff, then read the report. Check claims with an instrument the worker did not use. | `references/verification-doctrine.md` |

## Evidence discipline

The doctrine in `references/verification-doctrine.md` applies in every phase, not
only phase 6. Its recurring failure mode is cheap structural evidence promoted to
a semantic guarantee.
```

Rows for the other phases arrive in Tasks 3 to 5, so the table is deliberately short here. Keep the rows sorted by phase number as they are added.

- [ ] **Step 5: Run test to verify it passes**

Run: `node tests/ledger-skill.test.mjs`
Expected: PASS, `14/14 passed` — the new `at least one reference` assertion plus the `named reference exists: references/verification-doctrine.md` assertion the loop now generates.

- [ ] **Step 6: Commit**

```bash
git add tests/ledger-skill.test.mjs claude/skills/ledger-driven-development
git commit -m "feat: add the evidence doctrine reference to ledger-driven-development"
```

---

### Task 3: `ledger-skeleton.md` — the durable artifact

The ledger template, and the three phases that read or write it: re-orient, bootstrap, record and hand off.

**Files:**
- Create: `claude/skills/ledger-driven-development/references/ledger-skeleton.md`
- Modify: `claude/skills/ledger-driven-development/SKILL.md` (three routing rows, plus the reconciliation section)

**Interfaces:**
- Consumes: the routing table from Task 2.
- Produces: the ledger section names that Tasks 4 and 5 cite — `Session continuity`, `RESUME snapshot`, `Operating model`, `Epic status`, `Decision log`, `Open questions`, `Environment traps`, `Follow-ups`, `Per-story spec index`, `Handoff history`; the decision-entry identifier form `D<N>`; the status markers listed below.

- [ ] **Step 1: Write the ledger skeleton reference**

Create `claude/skills/ledger-driven-development/references/ledger-skeleton.md`.

Lead with where it lives and why: a gitignored directory inside the primary repository, beside the code it cites, because build sessions read it by absolute path and its entries quote file paths. Name the one rule that makes it work — **the ledger outranks any conversation summary, including one this session wrote.**

Then a copyable skeleton with these sections, in this order, each with a one-line note on what belongs in it:

- Title and preamble — which epic, the canonical source of findings, who maintains the ledger, and any active unfixed breach called out at the top.
- `## Session continuity` — the instruction to flush decided-but-unwritten state before compacting, and the preference for starting a fresh session over compacting once context is around half consumed.
- `### RESUME snapshot — <date>` — the current one first. Older snapshots are kept and **marked superseded**, never deleted. State plainly which numbers were measured this session and which were carried forward.
- `## Operating model` — the architect and build split, and the read/write spawn line.
- `## Epic status` — a table with columns Phase, Story, Findings, Effort, Status, Notes. Status markers: `✅` merged, `→` in progress, `▶` ready to hand off, `⏸` partial, `⛔` blocked, `🚩` needs a human decision, `⬜` not started. **Never encode status by colour alone** — every marker above is a distinct shape, and that is deliberate.
- `## Environment traps` — see `references/build-prompt.md`; the block lives here and is restated in every build prompt.
- `## Open questions` — split into questions the user owns and questions needing someone else, so the second kind never blocks.
- `## Follow-ups` — work surfaced mid-epic that needs its own ticket.
- `## Decision log` — append-only. `### D<N> — YYYY-MM-DD — <one-line outcome>`, then bullets. **Never rewrite a past entry; supersede it with a new one.**
- `## Per-story spec index` and `## Handoff history`.

Then three procedure sections:

- `## Re-orienting (phase 1)` — read in this order: current RESUME snapshot, status table, decision-log tail, open questions, traps. Then the concurrency rule: the ledger directory is shared mutable state, another architect session may be live, so **re-read the decision-log tail immediately before appending and never renumber another session's entry.** Record that a duplicate entry number has happened before, which is why the rule exists (doctrine rule 13).
- `## Bootstrapping a new epic (phase 2)` — pick the domain slug, create the gitignored home, write the preamble naming the canonical source of findings, probe the project to fill the traps block.
- `## Recording and handing off (phase 7)` — append the decision, update the status table, regenerate the RESUME snapshot marking the previous one superseded, regenerate the continuation handoff at roughly half context.

- [ ] **Step 2: Add the three routing rows and the reconciliation section**

In `SKILL.md`, add these rows to the loop table, keeping phase order:

```markdown
| 1. Re-orient | Always first. Current RESUME snapshot, status table, decision-log tail, open questions, traps. The ledger outranks any summary. | `references/ledger-skeleton.md` |
| 2. Bootstrap | New epic only: create the gitignored ledger home, write the preamble, fill the traps block. | `references/ledger-skeleton.md` |
| 7. Record and hand off | Append the decision, update status, regenerate the RESUME snapshot and mark the previous one superseded. | `references/ledger-skeleton.md` |
```

Then add this section after the `## Evidence discipline` section that Task 2 added:

```markdown
## The ledger is not a backlog

Durable project state belongs in the user's weft graph, and an in-repo backlog
file is not where it goes. The ledger is a different thing and the distinction
matters:

- It is decision history and session continuity, not a list of pending work.
- It lives gitignored beside the code it cites, because build sessions read it by
  absolute path and its entries quote file paths.
- The weft graph still owns the project page, the cross-project backlog, and the
  durable gotchas.
- Planning artifacts stay local and untracked.
```

- [ ] **Step 3: Run test to verify it still passes**

Run: `node tests/ledger-skill.test.mjs`
Expected: PASS, `15/15 passed` — one new `named reference exists` assertion for `ledger-skeleton.md`.

- [ ] **Step 4: Commit**

```bash
git add claude/skills/ledger-driven-development
git commit -m "feat: add the ledger skeleton reference and its three phases"
```

---

### Task 4: `recon-and-spec.md` — measure, then specify

Phases 3 and 4. Includes read-only agent fan-out, which is the technique the source material used twice and documented nowhere.

**Files:**
- Create: `claude/skills/ledger-driven-development/references/recon-and-spec.md`
- Modify: `claude/skills/ledger-driven-development/SKILL.md` (two routing rows)

**Interfaces:**
- Consumes: the routing table from Task 2; ledger section names from Task 3.
- Produces: the recon-document and story-spec section lists that `references/build-prompt.md` cites in Task 5 — specifically the spec's numbered `Test plan` section containing discriminating mutations and controls, which the build prompt's mutation-table instruction refers back to.

- [ ] **Step 1: Write the recon and spec reference**

Create `claude/skills/ledger-driven-development/references/recon-and-spec.md`, in two halves.

`## Recon (phase 3)`:

- The rule: **measure at source, and never inherit a number** from the ledger or a previous session. State that inherited numbers have been wrong often enough that re-measuring is cheaper than trusting.
- **Read-only agent fan-out belongs here, and it is a first-class technique**: one read-only agent per seam, per story, or per search angle, run in parallel, each reporting findings the architect then checks. Different agents given different search angles find different things; identical agents mostly agree with each other.
- Why the checking step is not optional: a recon agent can report a task as needed when it is already done. Apply doctrine rule 7 — verify with a different instrument.
- Cross-reference the spawn line in `SKILL.md`: recon is read-only, which is exactly why it may be spawned freely.
- Recon document sections: `VERDICT` first, in one or two sentences; state verified before measuring; the measurement itself; whether each inherited gate or constraint is real, checked at source; findings that change the spec; the proposed shape of the work; hazards to carry into the spec; and last, **`## What this recon did NOT check`** — required, never omitted (doctrine rule 9).

`## Story spec (phase 4)`:

Section list, each with a one-line note:

1. `Goal` — what changes, and the measurable effect.
2. `Shape` — the precedent to follow, named. Prefer a precedent read from the codebase over one reasoned by analogy from the last story.
3. `New files` and `Changed files`.
4. `Per-item contract` — the exact behaviour of each new unit.
5. `Behaviour arguments that must land in documentation` — the reasoning a future reader cannot reconstruct from the code.
6. `Test plan` — characterization tests first, then unit tests; and a mutation table listing **both** discriminating mutations expected to fail and controls expected to stay green, with the reason each is which (doctrine rule 8). Note the sequencing trap: a mutation that deletes code the change removes must be run before the change, then reverted.
7. `Hazards`.
8. `Follow-ups to log`.
9. `Definition of done`.

Close with the rule that earns its keep most often: **after finishing the spec, re-read the test plan against the whole document.** A design decision made in a later section can silently invalidate a mutation named earlier (doctrine rule 11).

- [ ] **Step 2: Add the two routing rows**

Add to the loop table in `SKILL.md`, in phase order:

```markdown
| 3. Recon | Measure at source; never inherit a number. Read-only agent fan-out belongs here. Close by stating what the recon did not check. | `references/recon-and-spec.md` |
| 4. Spec | Goal, precedent, contracts, the documentation arguments, the test plan with controls, hazards, definition of done. | `references/recon-and-spec.md` |
```

- [ ] **Step 3: Run test to verify it still passes**

Run: `node tests/ledger-skill.test.mjs`
Expected: PASS, `16/16 passed`.

- [ ] **Step 4: Commit**

```bash
git add claude/skills/ledger-driven-development
git commit -m "feat: add the recon and spec reference, including read-only fan-out"
```

---

### Task 5: `build-prompt.md` — handoff, traps, and the back-channel

Phase 5, the highest-value artifact. Carries the hygiene checklist, the empty traps slot, the spawn boundary, and the binding protocol.

**Files:**
- Create: `claude/skills/ledger-driven-development/references/build-prompt.md`
- Modify: `claude/skills/ledger-driven-development/SKILL.md` (one routing row, plus the spawn boundary and composition sections)

**Interfaces:**
- Consumes: the routing table from Task 2; the ledger's `Environment traps` section from Task 3; the spec's `Test plan` section from Task 4.
- Produces: the handoff-record field list and the handshake token form `LEDGER/<DOMAIN>/<STORY>`.

- [ ] **Step 1: Write the build prompt reference**

Create `claude/skills/ledger-driven-development/references/build-prompt.md`.

`## The prompt` — a checklist of sections every build prompt carries:

1. Worktree path, and explicitly whether it **already exists** or must be created. Say which; ambiguity here has cost real time.
2. The working-directory hazard: a spawned or fresh session's shell does not reliably inherit the intended directory, and sibling worktrees may be on disk. Require `cd <worktree> && pwd` as the first command, with the output confirmed, and prefer git invocations with an explicit repository path afterwards. Name any sibling worktree that must not be touched.
3. The spec, by **absolute path**, because the planning directory is gitignored and therefore absent from the worktree. Instruct the worker not to commit anything from it.
4. What the work is, in one paragraph.
5. **Be adversarial about the spec.** Name the specific claims most worth attacking, including the arithmetic. State that disagreeing in the open is expected behaviour, not a nuisance (doctrine rule 12).
6. Method: characterization tests first, confirmed passing against the **unmodified** code, because that is what makes them a description of current behaviour rather than of the new code. Then the change. Every commit's exit state green (doctrine rule 10).
7. The project's environment traps, restated verbatim. See the next section.
8. The mutation table from the spec: run every entry and report the table **including the greens** (doctrine rule 8).
9. An explicit list of what the worker must **not** do — no pushing, no opening a pull request, no requesting a reviewer, no merging, no replying to review threads, no touching external trackers.
10. A verification block where **every item is evidenced, not asserted** — each with the command output that proves it. Include an item requiring the worker to state what the tests cannot prove (doctrine rule 9), and one asking which spec claims it checked and found wrong.
11. The delegation line: instruct the worker to plan first, then execute with tests first.

Close the section with doctrine rule 11 applied here: **after adding any section to a prompt, re-read the verification block against the whole document.**

`## Environment traps — a slot, not content`:

- Leave the block **empty**. Traps are per-project and belong in the ledger's `Environment traps` section.
- Two rules: every build prompt restates the project's block verbatim; and **a trap is added only after it burned a real session.**
- Give the shape in one line, without naming any tool: a build command that needs a sandbox exception, a test suite needing a container socket set, a daemon that runs out of memory at default settings, a lint task that reports success while executing nothing.

`## Handing off`:

- Build handoff is **user-brokered**: the architect prepares the worktree and the prompt, the user starts the worker session. State the reason — see the spawn boundary in `SKILL.md`.
- `### Binding` — the worker announces first and broadcasts: list peer sessions, send the token-prefixed hello to every session in the repository, and the architect recognises its own token and replies. Explain why the direction is inverted: the peer listing shows other sessions but no row for the session running it, so the architect cannot read its own address and embed it. Sessions ignore unknown tokens, so stray messages are inert.
- Token form: `LEDGER/<DOMAIN>/<STORY>`.
- `### The handoff record` — one file per open story, beside the ledger, holding: story identifier, branch, worktree path, base commit, the token, each side's session name once contact is made, and mid-flight questions with the architect's answers appended as they happen. Either side re-reads it after a restart and re-binds.
- Why a separate file rather than a ledger section: two parties appending to one large file collide, and a duplicated decision number has happened before. The record folds into the ledger's `Handoff history` when the story closes.
- `### What the channel does not carry` — no authorization for pushes, pull requests, reviewer requests, merges, or stakeholder messages. Those need the user's explicit approval, per round.
- `### When to message back` — a spec claim looks wrong, an inherited gate turns out not to be real, or the work is blocked on a decision. Otherwise decide and report at the end. Without this line a worker either interrupts constantly or stays silent.
- The documentation rule: a correction settled only in conversation is an undocumented decision. Questions and answers go in the handoff record; a correction that changes a locked decision or the shape of the spec is promoted to a ledger decision entry **before** the worker continues.

- [ ] **Step 2: Add the routing row, the spawn boundary, and the composition table**

Add the phase 5 row to the loop table in `SKILL.md`:

```markdown
| 5. Build prompt | The handoff artifact: hygiene checklist, the project's traps verbatim, the mutation table, the must-not list, an evidenced verification block. | `references/build-prompt.md` |
```

Then add these three sections, after the `## The ledger is not a backlog` section
that Task 3 added:

```markdown
## The spawn boundary: authorization, not risk

**Spawn agents freely for read-only work. Never spawn an agent for work that
writes.**

The reason, which is the part usually left unwritten:

- Read-only work needs no permission the user must grant. Its failure mode is a
  wrong claim, and phase 6 catches those by design.
- Writing work needs what only the user can authorize — a build run with a
  sandbox exception, signed commits reaching a private key, forge calls that fail
  with an authentication error when sandboxed. An unattended writer either stalls
  on a prompt nobody answers or is waved through blind.
- The write-side hazards compound it: a working-directory trap that lands a
  commit in the wrong repository, and sibling worktrees that must not be touched.

How mechanical the change is does not move this line. A two-line fix still needs
a commit and a verification run, so the permission gate applies to it too.

## Cross-cutting rules

- The architect session writes planning artifacts only — specs, prompts,
  decision records, the ledger. Never production code.
- External writes need the user's explicit approval, per round: pushing, opening
  a pull request, requesting a reviewer, merging, replying to a review thread,
  and anything sent to a stakeholder.

## Composition

Delegate; do not restate. If a skill below is unavailable, the one-line fallback
is enough to proceed.

| Where | Delegate to | Fallback if absent |
|---|---|---|
| Forks feeding a spec (phase 4) | `brainstorming` | Present two or three approaches with trade-offs and a recommendation, then get a decision before specifying. |
| Worktree preparation (phase 5) | `using-git-worktrees` | Branch off the named base commit into a fresh worktree directory. |
| Inside the build prompt | `writing-plans`, then `subagent-driven-development` and `test-driven-development` | Write the plan before any code; then red, green, refactor per unit. |
| The worker's closing self-check | `verification-before-completion` | Run the commands and quote the output before claiming anything passes. |
| Verifying the return (phase 6) | `references/verification-doctrine.md` | — |

A sibling skill, `flow-handover`, covers one plan handed to one session with one
report. This skill covers an epic of many stories with durable decision history.
Same discipline, different scale — use `flow-handover` for the smaller shape
rather than bootstrapping a ledger for it.
```

- [ ] **Step 3: Run test to verify it still passes**

Run: `node tests/ledger-skill.test.mjs`
Expected: PASS, `17/17 passed`.

- [ ] **Step 4: Run the whole suite**

Run: `bash tests/run.sh`
Expected: every suite `PASS`. In particular `skills-content-guard.test.mjs` must still pass — it scans `shared/skills/` only, and nothing in this plan wrote there. If it fails, something was written to the wrong tier.

- [ ] **Step 5: Verify the skill loads in the harness**

```bash
readlink -e claude/marketplace/plugins/ledger-driven-development/skills/ledger-driven-development
grep -c 'references/' claude/skills/ledger-driven-development/SKILL.md
ls claude/skills/ledger-driven-development/references/
```

Expected: the symlink resolves; `SKILL.md` references all four files; the references directory lists exactly `build-prompt.md`, `ledger-skeleton.md`, `recon-and-spec.md`, `verification-doctrine.md`.

Then in a Claude Code session: `/plugin marketplace add ~/Development/Projects/fiatcode/ai-stack/claude/marketplace`, `/plugin install ledger-driven-development@fiatcode`, `/reload-plugins`, and confirm the skill appears in the available-skills list with its description.

- [ ] **Step 6: Commit**

```bash
git add claude/skills/ledger-driven-development
git commit -m "feat: add the build prompt reference, spawn boundary, and composition table"
```

---

## Self-review notes

**Spec coverage.** Every spec section maps to a task: home and packaging plus the structural test and README to Task 1; the seven phases across Tasks 2 to 5 (phase 6 in Task 2, phases 1, 2 and 7 in Task 3, phases 3 and 4 in Task 4, phase 5 in Task 5); the GLOBAL.md reconciliation to Task 3; the spawn boundary, back-channel, binding and handoff record to Task 5; superpowers composition to Task 5; the traps slot to Task 5; the evidence doctrine to Task 2. The three out-of-scope items are not implemented, as intended.

**Deliberate ordering.** Reference files land before the `SKILL.md` lines that name them, because the structural test requires every named reference to exist. This keeps every commit green, which is doctrine rule 10 — the plan follows the rule the skill teaches.

**Deferred, not dropped.** Re-homing the weft memory page is tracked on the `AI Stack Backlog` page and is not part of this plan; it becomes safe only once the skill exists.

**Field validation over eval harness.** Per standing preference, there is no eval harness. The structural test guards wiring; correctness of the prose is settled by two or three clean field uses, and description tuning waits for real mis-triggers.
