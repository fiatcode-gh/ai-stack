# Memory Layer Split Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Re-home agent-facing memory by retrieval pattern, so the always-injected
layer holds only what cannot be known to ask about and stops growing.

**Architecture:** Four layers, each in the channel matching how it is retrieved —
doctrine in `GLOBAL.md` (native, uncapped), landmines in the injected hub,
project-situational knowledge on project pages behind a `GLOBAL.md` routing rule,
and multi-line procedures in graduated pages. No code changes: the injectors keep
all three axes exactly as shipped, and project sections shrink rather than vanish.

**Tech Stack:** Markdown content in the weft graph and in `ai-stack`. Verification
uses POSIX shell, plus `uvx --with pyyaml` for the frontmatter parse check.

**Spec:** `docs/superpowers/specs/2026-08-14-memory-layer-split-design.md`

## Global Constraints

- **The criterion, verbatim:** the injected layer holds only what you would
  regret not knowing **before you thought to ask**. Landmines stay injected;
  situational knowledge moves.
- **Bias toward keeping a bullet injected when the call is close.** A
  misclassified landmine fails silently, and the injected layer has roughly 5 KB
  of headroom to absorb the error.
- **Never commit and never sync the weft graph.** Graph edits stay in the working
  tree for the user's own sync.
- **Show the diff and get consent before every graph write.** This follows the
  `memory-update` / `memory-gc` convention. No silent edits to user data.
- **Content-move invariant:** a hub bullet is removed only *after* its
  destination page demonstrably carries the text. Verify, then remove. Never the
  other way round.
- **Match asserted phrases against whitespace-collapsed text**, or keep them
  short enough to survive a re-wrap. A phrase spanning a line break fails
  silently — this has already bitten this repo three times in one change.
- **`shared/skills/` prose must never contain the literal `Claude Code`** —
  `tests/skills-content-guard.test.mjs` forbids it. `[[Claude]]` and `pi` are fine.
  `GLOBAL.md` is **not** scanned and may use the phrase freely.
- **No colon-space inside an unquoted YAML scalar in SKILL.md frontmatter.** A
  `key: value` sequence inside the `description:` value parses as a nested
  mapping and the skill fails to load. This broke `memory-update` earlier today
  and the test suite did not catch it.
- **Full suite command:** `sh tests/run.sh` from the `ai-stack` root.
- **Commit convention:** Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`).

## Shared verification helpers

Both helpers are used by several tasks. Paste them into the shell once per session.

```bash
# Assert a destination page carries a moved bullet's text.
# Whitespace-collapsed, so a re-wrap on the destination cannot cause a false negative.
check_moved() {  # $1 = short distinctive phrase, $2 = destination page filename
  if tr -s '[:space:]' ' ' < "${WEFT_GRAPH}/pages/$2" | grep -qF -- "$1"; then
    echo "ok       $2 :: $1"
  else
    echo "MISSING  $2 :: $1"
  fi
}

# Report the injected slice size for every project section, both harnesses.
slices() {
  cd ~/Development/Projects/fiatcode/ai-stack || return 1
  grep '^## ' "${WEFT_GRAPH}/pages/AI Memory.md" \
    | sed 's/^## //; s/\[\[//g; s/\]\]//g' | grep -vE '^(Global|Harness|Other)' \
    | while read -r sec; do
        for h in claude pi; do
          out=$(WEFT_PROJECT="$sec" sh shared/hooks/load-ai-memory.sh "$h")
          b=$(printf '%s' "$out" | wc -c)
          printf '%6s B  %s  %-6s %s\n' "$b" \
            "$([ "$b" -lt 8192 ] && echo ' ok ' || echo 'OVER')" "$h" "$sec"
        done
      done | sort -rn
}
```

---

## File Structure

| File | Responsibility | Task |
|---|---|---|
| `ai-stack/shared/agents/GLOBAL.md` | doctrine + the project-page routing rule | 1 |
| `${WEFT_GRAPH}/pages/AI Memory.md` | landmines only; project sections shrink | 2–5 |
| `${WEFT_GRAPH}/pages/weft.md` | weft situational knowledge | 3 |
| `${WEFT_GRAPH}/pages/ZapBeam.md` | ZapBeam situational knowledge | 3 |
| `${WEFT_GRAPH}/pages/Smart Water Meter.md` | SWM situational knowledge | 3 |
| `${WEFT_GRAPH}/pages/Server Stack.md` | Server Stack situational knowledge | 4 |
| `${WEFT_GRAPH}/pages/Fruit Tracker.md` | Fruit Tracker situational knowledge | 4 |
| `${WEFT_GRAPH}/pages/Klik App.md` | verify only — already carries its detail | 4 |
| `${WEFT_GRAPH}/pages/XLChecker.md` | **created** — no page exists today | 5 |
| `ai-stack/shared/skills/memory-update/**` | four-way routing; writes project pages | 6 |
| `ai-stack/shared/skills/recall-memory/SKILL.md` | retrieval across four layers | 7 |
| `ai-stack/shared/skills/memory-gc/SKILL.md` | audits layer placement | 7 |

`GLOBAL.md` is on the user's write-protected path list. The permission gate will
ask. If the user declines, hand them the exact block and let them paste it —
but **do not proceed to Task 2 until the doctrine exists**, or those six rules
would live in neither file.

---

### Task 1: Doctrine promotion and the routing rule

**Files:**
- Modify: `ai-stack/shared/agents/GLOBAL.md`

**Interfaces:**
- Produces: six standing rules in doctrine, and the routing rule that Tasks 3–5
  depend on for project memory to be reachable at all.

- [ ] **Step 1: Add four rules to `## Workflow`**

Append after the existing "A subagent's 'verified'…" paragraph:

```markdown
When delegating a task to a subagent, run both reviews (spec, then quality) per task — do not skip on "trivial" tasks. But scale the ceremony to the task: do trivial one or two line edits directly, or bundle them, and reserve the full implementer-plus-two-reviewers pass for diffs of roughly thirty lines or more, or for real logic.

For a "this used to work" bug, do a regression bisect (git log plus dependency bumps) before proposing a forward fix.

When building a skill, prefer a light vibe-check and real-world field trials over a full eval harness — mark it stable after two or three clean field uses, and defer description tuning until there are real mis-triggers.
```

The delegate rule and its scale-down counter-rule are deliberately one
paragraph. They are a rule plus counter-rule pair and lose their tension if
separated.

- [ ] **Step 2: Add a new `## Weft graph` section**

Insert immediately before `## Context7 MCP`:

```markdown
## Weft graph

The weft graph (`${WEFT_GRAPH}`, typically `~/Documents/fiat-codex`) is where durable project state lives.

- Before substantive work in a project, read that project's page in `${WEFT_GRAPH}/pages/` for working constraints and gotchas.
- Persist durable project state, backlog, and conventions there via the weft skills, as a `[[X Backlog]]` or project page — not in harness-native project-memory files, and not in an in-repo `docs/backlog.md`.
- Close a TODO in the graph as soon as it is finished: flip `TODO` to `DONE` and hang a result sub-bullet under it, in the same session, without being asked. A completed item left open is stale state.
```

The first bullet is the routing rule the whole design depends on. It names a
**condition** ("before substantive work in a project") and a **location** (the
pages directory). Do not soften it to "consult your memory" — a vague directive
will not fire reliably.

- [ ] **Step 3: Verify the file still reads as one document**

Run: `grep -n '^#' ~/Development/Projects/fiatcode/ai-stack/shared/agents/GLOBAL.md`
Expected: the new `## Weft graph` appears between `## Communication` and
`## Context7 MCP`, and no heading is duplicated.

Run: `wc -c ~/Development/Projects/fiatcode/ai-stack/shared/agents/GLOBAL.md`
Expected: roughly 7,000–7,500 bytes, up from 5,711. If it is over 9,000, the
prose has been padded — trim rather than proceed. Doctrine is loaded natively on
every session in both harnesses; it is the right home for standing rules, not a
landfill.

- [ ] **Step 4: Commit**

```bash
cd ~/Development/Projects/fiatcode/ai-stack
git add shared/agents/GLOBAL.md
git commit -m "docs: promote six standing rules to doctrine and add the project-page routing rule"
```

---

### Task 2: Shrink the hub's Global section

**Files:**
- Modify: `${WEFT_GRAPH}/pages/AI Memory.md`

**Interfaces:**
- Consumes: Task 1's doctrine — the six removed bullets must already exist in
  `GLOBAL.md`.
- Produces: a Global section of five landmines plus one consolidated pointer line.

- [ ] **Step 1: Confirm the doctrine landed**

```bash
G=~/Development/Projects/fiatcode/ai-stack/shared/agents/GLOBAL.md
for p in "run both reviews" "regression bisect" "vibe-check" "read that project's page" "Persist durable project state" "flip \`TODO\` to \`DONE\`"; do
  tr -s '[:space:]' ' ' < "$G" | grep -qF -- "$p" && echo "ok       $p" || echo "MISSING  $p"
done
```

Expected: six `ok` lines. **Any `MISSING` blocks this task** — stop and finish
Task 1 first.

- [ ] **Step 2: Remove the six promoted bullets from `## Global`**

Delete these, identified by their opening words:

1. `prefers light vibe-check + real-world field-trials …`
2. `always close a TODO in the weft graph after finishing it …`
3. `when delegating a task to a subagent, run both reviews …`
4. `…but scale subagent ceremony to task size …`
5. `for "this used to work" bugs, do a regression bisect …`
6. `persist durable project state/backlog/conventions in the weft graph …`

- [ ] **Step 3: Replace the four pointer bullets with one line**

Delete these four:

```
- PR review workflow — what "the review" means, checkout hygiene … → see [[AI Memory/PR Review Workflow]] …
- ledger-driven architect workflow for multi-story/cross-repo milestones → see [[AI Memory/Ledger-Driven Architect Workflow]] …
- headless chromium + CDP to debug runtime-only frontend bugs … → see [[AI Memory/Headless Browser Debugging]] …
- before escalating a blocker to the product owner … → see [[AI Memory/Escalation Check]] …
```

Insert this single bullet in their place:

```
- situational depth, fetch when the trigger fires: PR review → [[AI Memory/PR Review Workflow]] · escalating to a product owner → [[AI Memory/Escalation Check]] · multi-story cross-repo milestone → [[AI Memory/Ledger-Driven Architect Workflow]] · runtime-only frontend bug → [[AI Memory/Headless Browser Debugging]]
```

Four distinct targets, each with its own trigger. Check them against the four
bullets you just deleted before moving on — a pointer aimed at the wrong page is
worse than no pointer.

**Deliberate deviation from the spec.** Section 4 of the spec says to consolidate
into "one line listing them", saving roughly 450 bytes. A bare list of page names
would strip the triggers, and a pointer whose trigger is gone cannot be fetched
at the right moment — which is the same failure the whole design is about. This
line keeps a short trigger per target. It saves roughly 320 bytes instead of 450.
That is the right trade.

- [ ] **Step 4: Decide the one open bullet**

`names personal-collection projects with a \`*-stack\` suffix (server-stack, ai-stack); mirror the canonical \`[[X Stack]]\` page name`

The spec explicitly leaves this unresolved. It is not a landmine (it only matters
while naming something new) and not a rule followed unprompted. **Ask the user.**
Recommendation: promote it to `GLOBAL.md`'s new `## Weft graph` section as a
naming convention. Do not decide it silently.

- [ ] **Step 5: Verify the five landmines survived**

```bash
H="${WEFT_GRAPH}/pages/AI Memory.md"
for p in "deuteranomalous" "103254895+fiatcode-gh@users.noreply.github.com" "personal AI tooling" "backtick literal" "docs/runbooks stay local"; do
  tr -s '[:space:]' ' ' < "$H" | grep -qF -- "$p" && echo "ok       $p" || echo "MISSING  $p"
done
awk '/^## Global/{on=1;next} /^## /{on=0} on' "$H" | grep -c '^- '
```

Expected: five `ok` lines, and a bullet count of 6 (five landmines plus the
consolidated pointer), or 7 if the user chose to keep the naming bullet.

- [ ] **Step 6: Show the diff and get consent**

Run: `cd "${WEFT_GRAPH}" && git diff "pages/AI Memory.md"`

Show it. Ask: "Apply this Global reduction?" Wait for approval. Do not commit and
do not sync.

---

### Task 3: Dissolve into pages that already have a Gotchas heading

**Files:**
- Modify: `${WEFT_GRAPH}/pages/weft.md` (has `## Gotchas worth remembering` at line 28)
- Modify: `${WEFT_GRAPH}/pages/ZapBeam.md` (has it at line 10)
- Modify: `${WEFT_GRAPH}/pages/Smart Water Meter.md` (has it at line 12)
- Modify: `${WEFT_GRAPH}/pages/AI Memory.md`

**Interfaces:**
- Consumes: Task 1's routing rule, so the moved content is reachable.
- Produces: nine hub bullets re-homed; three hub sections reduced to one landmine each.

`## Gotchas worth remembering` is an existing house convention on these three
pages. Append to it. Do not invent a new heading.

- [ ] **Step 1: Move six weft bullets onto `weft.md`**

Append under `## Gotchas worth remembering`, text unchanged apart from dropping
the `(via [[weft|peekseq]])` provenance — redundant on the page it describes:

1. `Logseq desktop is fully retired (2026-06) …`
2. `renamed peekseq → \`weft\`, shipped as v2.0.0 (2026-06-16) …`
3. `identity: a daily-journal-driven knowledge base in the terminal …`
4. `\`bubbles/textarea\` defaults \`MaxHeight=99\` …`
5. `\`bubbles/textarea\` repositions its viewport only inside \`Update\` …`
6. `the editor's \`[[\`-completion is a typing affordance …`

**Keep in the hub:** `design line to hold: weft is a *navigator, not an
outliner* …`. That is a landmine — an agent that has not read it proposes
fold/unfold or block refs, and nothing signals that it should have checked.

- [ ] **Step 2: Move two ZapBeam bullets onto `ZapBeam.md`**

Append under its `## Gotchas worth remembering`:

1. `dev workflow & resume state → see [[AI Memory/ZapBeam Dev Workflow]]`
2. `Express→Next migration & retirement status → see [[AI Memory/ZapBeam Migration Status]]`

**Keep in the hub:** `not the user's own project — they're assisting someone else
with it; don't assume ownership, and defer disposition calls (retire/delete/push)
to the actual owner`. Landmine — the failure is taking a destructive action on
someone else's repository.

- [ ] **Step 3: Move one Smart Water Meter bullet onto `Smart Water Meter.md`**

Append under its `## Gotchas worth remembering`:

1. `architecture DECIDED — keep Express + shared \`@pst-swm/contract\` (zod) …` (the whole bullet through `RE-ORIENT from …`)

**Keep in the hub:** the `Smart Water Meter (\`pst-swm\`) — helping laylafrdd,
*not your own project* … NO push creds — main is local-only, never push` bullet.
Landmine — an agent that does not know pushes, or believes it should.

- [ ] **Step 4: Verify all nine landed before removing anything**

```bash
check_moved "Logseq desktop is fully retired" "weft.md"
check_moved "renamed peekseq" "weft.md"
check_moved "daily-journal-driven knowledge base" "weft.md"
check_moved "MaxHeight=99" "weft.md"
check_moved "repositions its viewport" "weft.md"
check_moved "typing affordance" "weft.md"
check_moved "ZapBeam Dev Workflow" "ZapBeam.md"
check_moved "ZapBeam Migration Status" "ZapBeam.md"
check_moved "architecture DECIDED" "Smart Water Meter.md"
```

Expected: nine `ok` lines. **Any `MISSING` blocks the removal step.**

- [ ] **Step 5: Remove those nine bullets from the hub**

Delete them from `## [[weft]]`, `## [[ZapBeam]]`, and
`## [[Smart Water Meter]]`. Each section keeps exactly its one landmine.

- [ ] **Step 6: Re-verify and show the diff**

Run the nine `check_moved` calls again (still nine `ok`), then:

```bash
H="${WEFT_GRAPH}/pages/AI Memory.md"
for s in weft ZapBeam "Smart Water Meter"; do
  printf '%-20s %s bullets\n' "$s" \
    "$(awk -v s="## [[$s]]" '$0==s{on=1;next} /^## /{on=0} on' "$H" | grep -c '^- ')"
done
cd "${WEFT_GRAPH}" && git diff --stat
```

Expected: one bullet in each of the three sections.

Show the diff. Ask: "Apply this dissolution?" Wait for approval. No commit, no sync.

---

### Task 4: Dissolve into pages needing a Gotchas heading

**Files:**
- Modify: `${WEFT_GRAPH}/pages/Server Stack.md` (35 lines; headings Overview, Architecture, Core Services, Technical Highlights, See also)
- Modify: `${WEFT_GRAPH}/pages/Fruit Tracker.md` (16 lines; headings Modules, Shared concerns, See also)
- Verify only: `${WEFT_GRAPH}/pages/Klik App.md`
- Modify: `${WEFT_GRAPH}/pages/AI Memory.md`

**Interfaces:**
- Produces: thirteen hub bullets re-homed; two hub sections reduced to one landmine each.

These two pages have no `## Gotchas worth remembering`. Add one to each,
positioned immediately before `## See also` to match where the convention sits on
`weft.md`, `ZapBeam.md`, and `Smart Water Meter.md`.

- [ ] **Step 1: Add the heading to both pages**

In `Server Stack.md` and `Fruit Tracker.md`, insert immediately before
`## See also`:

```markdown
## Gotchas worth remembering
```

- [ ] **Step 2: Move seven Server Stack bullets**

Append under the new heading, text unchanged:

1. `backlog lives in the weft graph as [[Server Stack Backlog]] …`
2. `read the actual upstream \`docker-entrypoint\` before claiming what it chowns/chmods …`
3. `auditing image versions: verify the exact registry tag string exists …`
4. `forgejo image owns /data/ssh …`
5. `podman \`UserNS=keep-id\` silently changes the container's *default user* …`
6. `rootless reverse proxy needing real client IPs: systemd socket activation …`
7. `git ops on tracked files inside a container-chowned bind mount fail permission-denied …`

**Keep in the hub:** `stack is rootless podman quadlets since 2026-07-16 … never
prune — the laptop runs CI-runner workloads`. Landmine, and the destructive kind:
an agent that prunes destroys CI-runner state, and nothing warns it first.

- [ ] **Step 3: Move six Fruit Tracker bullets**

Append under the new heading:

1. `user leads Fruit Tracker across 3 repos …`
2. `RBAC epic canonical state lives in \`rest-api/docs/rbac/RBAC-EPIC-LEDGER.md\` …`
3. `the discuss→decide→handoff session pattern … → see [[AI Memory/Fruit Tracker Session Workflow]]`
4. `ClickUp status: a story merged to \`main\` is marked **"Deployed"** …`
5. `running a [[Testcontainers]]-backed Gradle \`integrationTest\` suite … needs a [[Podman]] shim …`
6. `follow-ups belong in the CA1 epic ledger … ⚠️ before dropping an existing weft TODO as "already tracked", grep the ledger for it`

**Keep in the hub:** `the architect session preps worktree + AI prompt and hands
off; the user runs per-project implementation sessions himself — don't auto-launch
a build agent`. Landmine — the failure is auto-launching an agent the user wanted
to run themselves, and it happens before any signal that it was wrong.

- [ ] **Step 4: Verify Klik App needs no move**

`Klik App.md:10` already documents the top-status-text convention in its own
prose. Confirm:

```bash
check_moved "TopStatusController" "Klik App.md"
```

Expected: `ok`. The hub keeps its single Klik App bullet (`never use bottom
snackbars/\`ScaffoldMessenger\` …`) as the injected landmine, with the page
carrying the detail. Nothing moves, nothing is removed.

- [ ] **Step 5: Verify all thirteen landed before removing anything**

```bash
check_moved "Server Stack Backlog" "Server Stack.md"
check_moved "docker-entrypoint" "Server Stack.md"
check_moved "registry tag string" "Server Stack.md"
check_moved "/data/ssh" "Server Stack.md"
check_moved "keep-id" "Server Stack.md"
check_moved "socket activation" "Server Stack.md"
check_moved "container-chowned bind mount" "Server Stack.md"
check_moved "across 3 repos" "Fruit Tracker.md"
check_moved "RBAC-EPIC-LEDGER" "Fruit Tracker.md"
check_moved "Fruit Tracker Session Workflow" "Fruit Tracker.md"
check_moved "Deployed" "Fruit Tracker.md"
check_moved "TESTCONTAINERS_RYUK_DISABLED" "Fruit Tracker.md"
check_moved "CA1-EPIC-LEDGER" "Fruit Tracker.md"
```

Expected: thirteen `ok` lines. **Any `MISSING` blocks the removal step.**

- [ ] **Step 6: Remove those thirteen from the hub, then show the diff**

Delete them from `## [[Server Stack]]` and `## [[Fruit Tracker]]`. Each keeps
exactly its one landmine. Re-run the thirteen checks, then:

```bash
cd "${WEFT_GRAPH}" && git diff --stat && git diff "pages/AI Memory.md"
```

Show the diff. Ask: "Apply this dissolution?" Wait for approval. No commit, no sync.

---

### Task 5: Create `XLChecker.md` and dissolve its bullet

**Files:**
- Create: `${WEFT_GRAPH}/pages/XLChecker.md`
- Modify: `${WEFT_GRAPH}/pages/AI Memory.md`

**Interfaces:**
- Produces: the `## [[XLChecker]]` hub section removed entirely — it holds no
  landmine, so it is the one section that fully dissolves.

`XLChecker.md` does not exist. The hub's `## [[XLChecker]]` heading and its
bullet's `[[XLChecker]]` link are both dangling today. Create the page before
moving anything into it.

- [ ] **Step 1: Create the page**

Match the house style of sibling project pages — a one-paragraph overview, then
headings. Content comes from the hub bullet, expanded onto its own lines:

```markdown
A cross-platform .NET 10 + [[Avalonia]] rewrite of the legacy Windows-only WinForms "XL Checker", a SIM-personalisation QC validator. Developed by [[fiatcode]]. Local checkout: `~/Development/Projects/_temp/XLChecker`.

## Status
- feature-complete as of 2026-06-26 — 5 sub-projects, all architect-verified, 412 tests green, the AES golden-vector gate held throughout
- remaining: packaging and distribution, plus a functional pass on real operator data

## See also
- [[fiatcode]]
```

- [ ] **Step 2: Verify it landed**

```bash
check_moved "feature-complete as of 2026-06-26" "XLChecker.md"
check_moved "412 tests green" "XLChecker.md"
```

Expected: two `ok` lines.

- [ ] **Step 3: Remove the whole `## [[XLChecker]]` section from the hub**

Delete the heading and its single bullet. This section leaves nothing behind
because it carried no landmine — only a status summary, which is situational by
definition.

- [ ] **Step 4: Note what is deliberately left alone**

Two adjacent things are **out of scope** — do not fix them here:

- `Electra.md` also does not exist, so `## [[Electra]]` is a dangling link. But
  Electra's only bullet is a landmine (`can't be built or run on the dev box …
  Windows-only`) and stays in the hub, so no page is needed for this change. The
  dangling link is pre-existing.
- `## Other`'s single nvim-treesitter bullet is never injected, so it costs
  nothing. Leave it.

- [ ] **Step 5: Measure the result and show the diff**

Run: `slices`

Expected: every line `ok`, and the worst project slice roughly 3.0–3.5 KB, down
from 7,504 B. If any line reads `OVER`, a landmine classification is too generous
— report which section rather than deleting more.

```bash
cd "${WEFT_GRAPH}" && git status --short && git diff --stat
```

Show the diff. Ask: "Apply?" Wait for approval. No commit, no sync.

---

### Task 6: `memory-update` — four-way routing and project-page writing

**Files:**
- Modify: `ai-stack/shared/skills/memory-update/SKILL.md`
- Modify: `ai-stack/shared/skills/memory-update/references/memory-schema.md`

**Interfaces:**
- Consumes: the finished four-layer structure from Tasks 1–5.
- Produces: the routing rule future writes follow. Without this task the hub
  refills and the whole change reverts by attrition.

- [ ] **Step 1: Replace the schema's scope section with the four layers**

In `references/memory-schema.md`, the `## Structure — sections carry scope`
list currently describes Global, Project, Harness, and Other as four *sections of
one file*. Rewrite it to describe four *homes*, keeping the existing section
descriptions for the two that remain in the hub:

```markdown
Agent-facing memory lives in four homes, chosen by **how it gets retrieved**, not
by what it is about:

- **`GLOBAL.md` doctrine** — standing rules the user follows on every machine.
  Hand-authored, loaded natively by every harness, highest authority. Not written
  by this skill: propose the text and let the user apply it.
- **The injected hub** (`${WEFT_GRAPH}/pages/AI Memory.md`) — only what you would
  regret not knowing *before you thought to ask*. Sections are `## Global`,
  `## Harness: [[Name]]`, and a small `## [[Project]]` section per project
  holding that project's landmines. `## Other` is recall-only and never injected.
- **Project pages** (`${WEFT_GRAPH}/pages/<Project>.md`) — how to work in this
  project: conventions, tool shims, gotchas. Fetched on the doctrine rule that
  tells the agent to read a project's page before substantive work. Append under
  `## Gotchas worth remembering`.
- **Graduated pages** (`pages/AI Memory___<slug>.md`) — a procedure grown past
  one line, reached from a hub pointer that names its trigger.
```

- [ ] **Step 2: Replace Step 3's scope-choice text in `SKILL.md`**

The current text offers a three-way section choice. Replace it with the routing
decision:

```markdown
Match the schema. **Route the memory by how it will be retrieved**, not by what
it is about:

> **Is this something they would regret not knowing before they thought to ask?**
>
> **Yes** → the hub. `## Harness: [[Name]]` if it is a fact about one tool;
> a `## [[Project]]` section if it is a landmine specific to one project;
> `## Global` otherwise.
>
> **No — they will know when it matters** → not the hub.
> A standing rule they follow everywhere → propose `GLOBAL.md` text for them to
> apply. How to work in one project → that project's page, under
> `## Gotchas worth remembering`. A procedure longer than one line → a graduated
> `AI Memory/<slug>` page plus a hub pointer that names its trigger.

The test is the trigger, not the topic. "Never `podman prune` here" is a landmine
because nothing warns you first. "Set `DOCKER_HOST` for Testcontainers" is not,
because you know when you are running that suite.

When the call is genuinely close, favour the hub. A misclassified landmine fails
silently, and the injected layer has headroom to absorb the error.
```

- [ ] **Step 3: Add project-page writing to Step 5**

Extend the write step so it can target a project page: append under that page's
`## Gotchas worth remembering`, creating the heading immediately before
`## See also` if it is absent. Keep the existing never-commit, never-sync rule.

- [ ] **Step 4: Update the frontmatter description**

The `description:` currently claims the skill "Writes to the single hub page
pages/AI Memory.md". That is no longer true. Rewrite it to say the skill routes a
memory to one of four homes.

**This is where the skill broke earlier today.** No colon-space inside the
unquoted scalar. Do not write `## Harness: [[Name]]` in frontmatter — a
`key: value` sequence there parses as a nested mapping and the skill fails to
load. Say "a per-harness section" instead.

- [ ] **Step 5: Verify the frontmatter parses**

```bash
cd ~/Development/Projects/fiatcode/ai-stack
uvx --quiet --with pyyaml python -c '
import glob, sys, yaml
bad = 0
for f in sorted(glob.glob("shared/skills/*/SKILL.md")):
    fm = open(f, encoding="utf-8").read().split("\n---", 1)[0][4:]
    try:
        d = yaml.safe_load(fm)
        assert isinstance(d, dict) and "name" in d and "description" in d
    except Exception as e:
        bad += 1; print("FAIL", f, str(e).replace("\n"," ")[:120])
print("all frontmatter parses" if not bad else f"{bad} broken")
sys.exit(1 if bad else 0)
'
```

Expected: `all frontmatter parses`. A `FAIL` here means the skill will not load —
fix before continuing.

- [ ] **Step 6: Verify the prose guard and full suite**

Run: `grep -rn "Claude Code" shared/skills/`
Expected: no output.

Run: `sh tests/run.sh`
Expected: all 15 suites PASS.

- [ ] **Step 7: Commit**

```bash
cd ~/Development/Projects/fiatcode/ai-stack
git add shared/skills/memory-update/
git commit -m "docs: route new memories by retrieval pattern across four homes"
```

---

### Task 7: `recall-memory` and `memory-gc`

**Files:**
- Modify: `ai-stack/shared/skills/recall-memory/SKILL.md`
- Modify: `ai-stack/shared/skills/memory-gc/SKILL.md`

**Interfaces:**
- Consumes: the schema rewritten in Task 6 Step 1 — both skills reference it
  rather than restating it.

- [ ] **Step 1: Make `recall-memory` the retrieval path for four layers**

Its `## When to use` section describes a baseline of Global plus one project
section plus one harness section, with "another project's memory" as the main
reason to invoke. That is now understated: **the majority of the store is no
longer injected at all.** Rewrite it to say the injected baseline is landmines
only, and that this skill is the normal path for:

- a project's working constraints, on that project's page (name the path pattern
  `${WEFT_GRAPH}/pages/<Project>.md` and the `## Gotchas worth remembering`
  heading);
- another harness's section;
- a graduated `AI Memory/<slug>` page behind a hub pointer.

Keep the existing single-section `awk` recipes — they still work unchanged on a
`## Harness: [[Name]]` or `## [[Project]]` header. Add that reading a project
page needs no recipe at all: it is a whole-file read.

- [ ] **Step 2: Narrow `memory-gc`'s remit and change its question**

Its `## Where the budget is — Global first` section assumes project sections are
large and cheap. They are now small and injected. Rewrite so the primary audit
question becomes placement rather than staleness:

```markdown
The pass's first question is no longer "is this stale" but **"is this in the
right home"**. Injection is reserved for what cannot be known to ask about, so
the common defect is situational knowledge that crept into an injected section.

- **A bullet you would only need once you were already in the situation** belongs
  on the project page, or on a graduated page behind a pointer that names its
  trigger. Propose the move.
- **A bullet that is a standing rule the user follows everywhere** is doctrine.
  Propose `GLOBAL.md` text and hand it over; do not edit that file from here.
- **A fact about one tool** belongs under `## Harness: [[Name]]`, never
  `## Global` — in `## Global` it is injected into harnesses where it is false.

Report the injected slice size at the start of every pass, so growth is visible
before it becomes truncation rather than after.
```

Keep the five verdicts and the per-bullet consent model unchanged.

- [ ] **Step 3: Verify frontmatter, prose guard, and full suite**

Run the Task 6 Step 5 frontmatter parse command.
Expected: `all frontmatter parses`.

Run: `grep -rn "Claude Code" shared/skills/`
Expected: no output.

Run: `sh tests/run.sh`
Expected: all 15 suites PASS.

- [ ] **Step 4: Commit**

```bash
cd ~/Development/Projects/fiatcode/ai-stack
git add shared/skills/recall-memory/ shared/skills/memory-gc/
git commit -m "docs: teach recall-memory and memory-gc the four memory homes"
```

---

## Final verification

- [ ] **Slice sizes, every project, both harnesses**

Run: `slices`
Expected: every line `ok`; worst case roughly 3.0–3.5 KB against the 8 KiB cap.

- [ ] **Nothing was lost**

```bash
cd "${WEFT_GRAPH}"
git diff -U0 "pages/AI Memory.md" | grep '^-' | grep -v '^---' | wc -l
```

Expected: 34 removed hub lines — 6 promoted to doctrine, 4 pointer bullets
replaced by one consolidated line, 23 dissolved onto project pages, and the
`## [[XLChecker]]` heading. Every one must be accounted for by a `check_moved`
`ok` in Tasks 2–5, by doctrine in Task 1, or by the consolidated pointer line.
**A removed line with no destination is data loss** — recover it from
`git diff` before finishing.

- [ ] **Every wiki-link target resolves**

```bash
cd "${WEFT_GRAPH}"
grep -o '\[\[AI Memory/[^]]*\]\]' "pages/AI Memory.md" | sort -u \
  | sed 's|\[\[AI Memory/||; s|\]\]||' \
  | while read -r s; do [ -f "pages/AI Memory___$s.md" ] && echo "ok   $s" || echo "MISSING  $s"; done
```

Expected: all `ok`.

- [ ] **The graph is uncommitted and unsynced**

Run: `cd "${WEFT_GRAPH}" && git status --short`
Expected: modified and new pages listed, nothing committed. Leave it that way.

## Self-Review

**Spec coverage.** Section 2 principle → Global Constraints and Task 6 Step 2.
Section 2.1 cross-cutting split → Tasks 3–5, each naming the landmine that stays.
Section 3 four layers → Task 6 Step 1. Section 3.1 routing rule → Task 1 Step 2.
Section 3.2 hub not replaced → the hub survives in every task. Section 3.3
landmines not in doctrine → Task 1 promotes only standing rules, and the harness
section is never touched. Section 4 layer assignment → Tasks 2–5, with the
`*-stack` open call surfaced at Task 2 Step 4. Section 5 skill changes → Tasks 6
and 7. Section 6 no code changes → no task touches `shared/hooks/`,
`pi/extensions/`, or any suite; the only test run is the existing one. Section 7
sequencing → task order, with Task 2 Step 1 gating on Task 1. Section 8 risks →
the bias-toward-injection constraint, and the content-move invariant.
Section 9's open items stay out of scope, correctly.

**Deviation recorded.** Task 2 Step 3 departs from spec section 4: the
consolidated pointer keeps a short trigger per target, saving roughly 320 bytes
rather than 450, because a pointer stripped of its trigger cannot be fetched at
the right moment.

**Bullet arithmetic.** Global 16 = 5 landmines kept + 6 promoted + 4 consolidated
+ 1 open call. Project sections 30 = 23 dissolved + 7 landmines kept (one each in
weft, ZapBeam, Smart Water Meter, Server Stack, Fruit Tracker, Klik App, Electra)
+ 0 from XLChecker, whose section fully dissolves. Harness section 4, untouched.
`## Other` 1, untouched.

**Consistency.** `check_moved` and `slices` are defined once under "Shared
verification helpers" and used with that exact arity in Tasks 3, 4, 5 and Final
verification. The frontmatter parse command in Task 6 Step 5 is referenced by
name from Task 7 Step 3 rather than restated with different content.
