---
name: memory-update
description: Write a durable AI memory into the user's weft graph (path controlled by the shell variable `${WEFT_GRAPH}` — typically `~/Documents/fiat-codex`) — a fact the agent should recall in future sessions and other AI tools (a preference, a working-style correction, a project constraint, an external reference). Routes the memory to one of four homes depending on whether the agent could know to ask for it — hand-authored doctrine, the always-injected hub page pages/AI Memory.md, the relevant project's own page, or a graduated detail page. Trigger explicitly when the user says "remember this", "add to memory", "note my preference", "don't forget that"; and proactively OFFER to write when the user states a standing preference, corrects how you work, or a durable project constraint emerges mid-session — show the diff and wait for approval, never write silently. Do not trigger for one-off facts, this-session-only context, or anything already on the hub (update in place instead). This is agent-facing memory, distinct from the human worklog that journal-update writes.
---

# weft — Memory Update

> **Sibling skills.** `recall-memory` reads this store back (use it when you need
> to find what's already remembered). `memory-gc` shrinks it — hand off when the
> ask is hub hygiene (pruning, demoting, merging) rather than one new fact.
> `journal-update` writes the human-facing worklog/knowledge base — a different
> region of the same graph. If the user is logging *what they did*, that's
> `journal-update`, not this.

The user keeps agent-facing memory in one weft page,
`${WEFT_GRAPH}/pages/AI Memory.md`. This is the cross-tool, cross-session
store: anything written here is meant to be recalled by any AI harness later.
Your job when this skill triggers is to capture one durable fact as a one-line
bullet under the right section, in the user's voice, after showing a diff.

The schema (section-based scope, the one-line bullet shape, the optional
`(via [[source]])` link, the plaintext-first rule, promotion) is in
`references/memory-schema.md`. Read it before your first write. The graph is in
git — never commit, never sync (`references/conventions.md`).

## Graph path — required env var

The weft graph root lives in the shell variable `${WEFT_GRAPH}`. **Before any other step**, confirm it is set and points at an existing directory:

```bash
[ -n "${WEFT_GRAPH:-}" ] && [ -d "${WEFT_GRAPH}" ] && echo "ok: ${WEFT_GRAPH}" || echo "MISSING"
```

If that prints `MISSING` (or `${WEFT_GRAPH}` is unset/empty), **stop and ask the user to configure it.** Recommend they pick the graph root (commonly `~/Documents/fiat-codex`) and persist it in their shell rc, then start a fresh session:

```bash
echo 'export WEFT_GRAPH="$HOME/Documents/fiat-codex"' >> ~/.bashrc   # or ~/.zshrc
```

Do **not** fall back to a hardcoded default — that is the failure mode this env var exists to prevent. Use `${WEFT_GRAPH}` (braces, never bare `$WEFT_GRAPH`) inside any `rg` / `cat` / `ls` / `grep` command in this skill so it expands correctly when concatenated with subpaths.

## Triggers

- **Explicit** — "remember this", "add to memory", "note my preference for X".
- **Proactive offer** — when something clears the substance bar mid-session
  (a standing preference, a correction to how you work, a durable project
  constraint), offer to write it. Always show the diff and wait for approval.
  Never write silently.

## Substance bar (from `references/memory-schema.md`)

A memory must be **durable**, **general**, and **new**. If a candidate fails any
of the three, don't write it. When proactive, state the candidate in one line and
ask before composing the bullet — don't interrupt flow with a full diff for
something that might not clear the bar.

## Process

### Step 1 — Read the current hub

`cat "${WEFT_GRAPH}/pages/AI Memory.md"` (if it doesn't exist yet, you're
creating it — open with a one-line page intro, then the first bullet). Read every
existing bullet so you can dedupe.

### Step 2 — Dedupe / update-in-place

If an existing bullet already covers the fact, **update it** rather than adding a
duplicate — tighten the wording, or move it to a broader section (e.g. from a
project section into `## Global`) if it now applies more widely. Adding a
near-duplicate is the main failure mode; prefer editing.

### Step 3 — Compose the bullet

Match the schema. **Route the memory by how it will be retrieved**, not by what
it is about:

> **Would they regret not knowing this before they thought to ask?**
>
> **Yes** → the hub. `## Harness: [[Name]]` if it is a fact about one tool; a
> `## [[Project]]` section if it is a landmine specific to one project;
> `## Global` otherwise.
>
> **No — they will know when it matters** → not the hub. A standing rule they
> follow everywhere → propose doctrine text for them to apply. How to work in
> one project → that project's page, under `## Gotchas worth remembering`. A
> procedure longer than one line → a graduated `AI Memory/<slug>` page plus a
> hub pointer that names its trigger.

The test is the **trigger**, not the topic. "Never `podman prune` here" is a
landmine because nothing warns you first. "Set `DOCKER_HOST` for Testcontainers"
is not, because you know when you are running that suite.

**One refinement, and it disqualifies more candidates than you would expect:**
if the action that trips the landmine always passes through a skill, that skill
is the better home — the warning then arrives exactly when it fires and never
needs injecting. A rule about writing to the graph belongs in the graph skills'
shared conventions, not in the hub, because nothing writes to the graph except
through them. Before filing a landmine, ask whether its triggering action has
such a chokepoint. Only file it in the hub when the action can originate
anywhere.

Within the hub, the Global-versus-Harness call has one rule:

> **File it under the harness** when the fact is *about the tool* — its
> bundled binaries, its config file, its plugins, its subagent behaviour.
> **Keep it Global and reword it** when the *practice* travels and only the
> name is local — describe the practice, and keep the tool's name as a
> parenthetical example.

When the call is genuinely close, favour the hub. A misclassified landmine fails
silently, and the injected layer has headroom to absorb the error.

Check `ls "${WEFT_GRAPH}/pages/"` so the project or harness name matches an
existing page (don't fork it); if the section doesn't exist yet, you'll add a
bare heading in Step 5. Getting the home right matters — injection is
scope-sliced and budgeted, so a misfiled memory won't load where it's needed, a
tool quirk filed under `## Global` loads where it is false, and situational bulk
filed in the hub crowds out the landmines.

Write the bullet text in the user's register — terse, lowercase, engineer-direct
(`references/voice.md`). One line, no `::` properties. Optionally end with
`(via [[source]])` where it was learned — but omit it when the source is just the
section's own project (redundant); keep it on Global bullets. No AI-stock phrases
(blocklist in `references/conventions.md`). Dates aren't recorded — git history
carries them.

### Step 4 — Show diff and confirm

Show the user the exact bullet you're adding or the before/after of the bullet
you're updating. Ask: "Add this to memory?" Wait for the green light before the
write is final. If they push back on wording or scope, fix it.

### Step 5 — Write

**Writing to the hub.** Append the new bullet under its section (or edit in
place). If the target section doesn't exist yet, add its bare heading first,
then the bullet under it — `## [[Project]]` for a project, a per-harness heading
for a harness. A new harness section goes after `## Global` and before the first
`## [[Project]]` section; a new project section goes with the other project
sections.

**Writing to a project page.** Append the bullet under that page's
`## Gotchas worth remembering` heading. If the page has no such heading, add it
immediately before `## See also` — that is where the convention sits on the pages
that already have it. Read the page first: it often already covers the fact in
fuller prose, in which case there is nothing to write. Match the page's register,
and wiki-link tool and project names the way the surrounding bullets do.

**Proposing doctrine.** Never edit `GLOBAL.md` from this skill. Show the user the
exact prose to add and which section it belongs under, and let them apply it. If
the memory is being *moved* out of the hub into doctrine, confirm the doctrine
text is in place before removing the hub bullet — otherwise the rule exists in
neither file.

Never commit, never sync (`references/conventions.md`).

## What to never do

- Don't write a memory that fails the durable/general/new bar.
- Don't write silently on a proactive trigger — always diff and confirm.
- Don't duplicate an existing memory — update in place.
- Don't use AI-stock phrases (`references/conventions.md`).
- Don't commit or sync the graph.
- Don't put recall-critical info inside a `{{query}}` block — the recall path is
  plaintext (`references/memory-schema.md`).
