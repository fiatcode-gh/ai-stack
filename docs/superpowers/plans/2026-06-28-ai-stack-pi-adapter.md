# ai-stack pi Adapter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Port ai-stack's hooks + SKILL families onto the pi agent harness with a minimal adapter layer (one TypeScript extension, one settings example, one README), without touching `skills/`, `agents/GLOBAL.md`, `hooks/`, or `claude/marketplace/`.

**Architecture:** New `pi/` directory parallel to `claude/marketplace/`. The extension (`pi/extensions/ai-memory.ts`) subscribes to `before_agent_start` and re-reads the weft AI memory hub on every turn, appending it to the system prompt — directly mirroring `hooks/load-ai-memory.sh` semantics. Skills are discovered via a single `skills:` array entry in `~/.pi/agent/settings.json` pointing at `ai-stack/skills/` (pi's recursive discovery finds all eight SKILL.md subdirs). The global doctrine (`agents/GLOBAL.md`) is symlinked to `~/.pi/agent/AGENTS.md` (pi reads it natively).

**Tech Stack:** TypeScript (extension via jiti — no compile step), JSON (`settings.example.json`), Markdown (READMEs + SKILL.md prose edits), Git via the `forgejo` skill (`tea`) for PR.

## Global Constraints

- **Branch:** `feat/pi-adapter` (off `main`, already checked out at commit `e7b77f5` which holds the design spec).
- **Commit convention:** Conventional Commits per `agents/GLOBAL.md` (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`).
- **PR workflow:** `tea pr create` / `tea pr merge <n> -s squash` via the `forgejo` skill. `main` is protected — PR, do not push direct.
- **Hub file path:** `~/Documents/fiat-codex/pages/AI Memory.md` (the existing weft AI memory hub).
- **Symlink target:** `~/.pi/agent/AGENTS.md` → `~/Development/Projects/fiatcode/ai-stack/agents/GLOBAL.md`.
- **Failure mode (per spec):** The extension must no-op silently if the hub file is missing or empty. "A missing tool must not break the session, only forgo the baseline" — same contract as `hooks/load-ai-memory.sh`.
- **No tests / no TDD:** Spec is prose + one pure-file-I/O extension. Matches the precedent set by `rebrand/weft-skills`. Verification is manual smoke-test on a real pi session (Task 4).
- **Repo hygiene:** Don't touch `skills/` SKILL.md files except the 3 hunks in Task 2. Don't touch `hooks/`, `claude/marketplace/`, `agents/GLOBAL.md`, or any symlinked reference.

---

## File Structure

**Create:**

- `pi/extensions/ai-memory.ts` — pi extension (port of `hooks/load-ai-memory.sh`)
- `pi/settings.example.json` — settings.json snippet users merge into `~/.pi/agent/settings.json`
- `pi/README.md` — install + maintenance notes for the pi adapter

**Modify:**

- `skills/journal-update/SKILL.md` — 2 hunks (lines 58, 96)
- `skills/retrofit/SKILL.md` — 1 hunk (line 62)
- `README.md` — add `### Pi` subsection under `## Tenants` (after `### OpenCode`)

**Don't touch:**

- `agents/GLOBAL.md`, `hooks/*`, `claude/marketplace/*`, `skills/*/references/*`, any other skill

---

## Task 1: Create the pi/ adapter layer

**Files:**

- Create: `pi/extensions/ai-memory.ts`
- Create: `pi/settings.example.json`
- Create: `pi/README.md`

**Interfaces:**

- Consumes: nothing (pure file I/O).
- Produces: a pi extension that, given a session start, reads `~/Documents/fiat-codex/pages/AI Memory.md` and appends it to `event.systemPrompt` on every `before_agent_start`. Returns `undefined` on no-op (file missing or empty).

- [ ] **Step 1: Create the pi/extensions directory**

Run: `mkdir -p pi/extensions`

- [ ] **Step 2: Create `pi/extensions/ai-memory.ts` with the following content**

```typescript
/**
 * ai-stack — ai-memory extension (pi adapter for the weft AI memory hub)
 *
 * Mirrors the Claude Code SessionStart hook (hooks/load-ai-memory.sh).
 * Reads ~/Documents/fiat-codex/pages/AI Memory.md and appends it to the
 * system prompt on every turn. The recall-memory skill provides on-demand
 * depth; this is the cheap always-loaded baseline.
 *
 * Idempotent: no-op when the hub is missing or empty (matches the shell hook).
 */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const HUB = path.join(os.homedir(), "Documents", "fiat-codex", "pages", "AI Memory.md");

export default function (pi: ExtensionAPI) {
 pi.on("before_agent_start", async (event) => {
  if (!fs.existsSync(HUB)) return;
  const content = fs.readFileSync(HUB, "utf8").trim();
  if (!content) return;
  return {
   systemPrompt:
    event.systemPrompt +
    `\n\n## Stored AI memory (weft AI memory hub — recall-memory skill for depth)\n\n${content}\n`,
  };
 });
}
```

- [ ] **Step 3: Verify the file parses**

Run: `node --check pi/extensions/ai-memory.ts`

Expected: no output, exit 0. (Node parses the TypeScript syntax — full type-checking against `@earendil-works/pi-coding-agent` requires the real pi runtime, which only happens at extension load time. Syntax check is the cheap pre-flight.)

If `node --check` complains about TypeScript syntax (it should still parse this file — there are no type-annotation tricks), fall back to:

Run: `npx -y -p typescript@latest tsc --noEmit --target es2022 --module esnext --moduleResolution node --strict --skipLibCheck pi/extensions/ai-memory.ts`

Expected: errors only about `ExtensionAPI` type not being found (the package isn't installed in this repo — pi loads it at runtime). If there are OTHER errors (syntax, type shape), fix the file.

- [ ] **Step 4: Create `pi/settings.example.json` with the following content**

```json
{
  "skills": [
    "~/Development/Projects/fiatcode/ai-stack/skills"
  ],
  "extensions": [
    "~/Development/Projects/fiatcode/ai-stack/pi/extensions/ai-memory.ts"
  ]
}
```

- [ ] **Step 5: Verify the JSON parses**

Run: `jq . pi/settings.example.json`

Expected: the JSON is echoed back, exit 0. If `jq` is unavailable, fall back to `python3 -m json.tool < pi/settings.example.json`.

- [ ] **Step 6: Create `pi/README.md` with the following content**

````markdown
# ai-stack pi adapter

Minimal port of [ai-stack](../README.md) onto the
[@earendil-works/pi-coding-agent](https://pi.dev) terminal harness.

## Install

Two lines in `~/.pi/agent/settings.json` (merge with whatever's already
there):

```json
{
  "skills": [
    "~/Development/Projects/fiatcode/ai-stack/skills"
  ],
  "extensions": [
    "~/Development/Projects/fiatcode/ai-stack/pi/extensions/ai-memory.ts"
  ]
}
```

Plus one symlink so pi picks up the global doctrine:

```sh
ln -sf ~/Development/Projects/fiatcode/ai-stack/agents/GLOBAL.md ~/.pi/agent/AGENTS.md
```

After editing `settings.json`, restart pi (or `/reload`) for the changes to
take effect. The startup header should list all eight skills
(`/skill:journal-update` etc. should autocomplete).

## What this is (and isn't)

This is **not** a `pi install`-able package. ai-stack stays a directory
repo, the same one Claude Code and OpenCode already symlink into. The
`pi/` directory holds the thin adapter surface pi needs:

- `extensions/ai-memory.ts` — the pi port of `hooks/load-ai-memory.sh`.
  Reads `~/Documents/fiat-codex/pages/AI Memory.md` on every turn and
  appends it to the system prompt. Silent no-op when the hub is missing
  or empty (same failure-mode contract as the shell hook). The
  `recall-memory` skill is the on-demand depth layer in both harnesses.

The Claude Code `hooks/` directory and `claude/marketplace/` tree stay
Claude-Code-only. Pi doesn't import or symlink any of that.

## Maintenance

- **Edit a skill?** It's in `skills/<name>/SKILL.md` — same canonical
  source Claude Code and OpenCode read. No pi-specific edits needed
  unless the prose mentions a Claude-Code-only tool name (those were
  removed when this adapter landed; keep them out).
- **Edit `agents/GLOBAL.md`?** Symlinked, no work needed.
- **Edit the hub path?** `pi/extensions/ai-memory.ts`, the `HUB`
  constant at the top. No other surface cares about that path.

## Why not a pi package?

A pi package (`pi install`-able, with a `package.json` `pi` manifest)
would be cleaner for distribution, but ai-stack is a personal stack and
the other two harnesses use it as a directory repo too. The directory
adapter keeps all three harnesses on the same artifact; packaging would
fork them.
````

- [ ] **Step 7: Verify the layout**

Run: `ls -la pi/ pi/extensions/`

Expected output:

```
pi/:
README.md
extensions
settings.example.json

pi/extensions:
ai-memory.ts
```

- [ ] **Step 8: Commit**

Run:

```bash
git add pi/extensions/ai-memory.ts pi/settings.example.json pi/README.md
git commit -m "feat(pi): add pi adapter layer (memory extension + settings example)

Ports hooks/load-ai-memory.sh semantics onto pi via a TypeScript extension
that subscribes to before_agent_start and appends the weft AI memory hub
to event.systemPrompt on every turn. pi/settings.example.json is the
snippet to merge into ~/.pi/agent/settings.json so pi discovers the
canonical skills/ tree as one path. pi/README.md documents install and
maintenance.

See docs/superpowers/specs/2026-06-28-ai-stack-pi-adapter-design.md."
```

Expected: 3 new files, no other changes.

---

## Task 2: SKILL.md prose edits (3 hunks, 2 files)

**Files:**

- Modify: `skills/journal-update/SKILL.md:58`
- Modify: `skills/journal-update/SKILL.md:96`
- Modify: `skills/retrofit/SKILL.md:62`

**Interfaces:**

- Consumes: nothing (prose edits).
- Produces: prose that no longer references Claude-Code-only tool names. The skills must read identically on Claude Code, OpenCode, and pi.

- [ ] **Step 1: Edit `skills/journal-update/SKILL.md` line 58 (Step 1 — Reconnaissance, "external fact" paragraph)**

Use the `edit` tool with this exact `oldText` and `newText`:

```yaml
oldText: |
  **When uncertain about an external fact** — a tool's current behavior, an upstream version, an API's syntax, a service's auth modes — don't speculate. Query Context7 (`mcp__plugin_context7_context7__query-docs`) for library/SDK docs, or use WebFetch for upstream README/release notes. Stale model knowledge on fast-moving tools is a real risk and the graph's value is accuracy — a wrong "gotcha" written into a page is harder to spot later than no gotcha at all.

newText: |
  **When uncertain about an external fact** — a tool's current behavior, an upstream version, an API's syntax, a service's auth modes — don't speculate. Use whatever web/library-doc tooling your harness ships for upstream docs and release notes. Stale model knowledge on fast-moving tools is a real risk and the graph's value is accuracy — a wrong "gotcha" written into a page is harder to spot later than no gotcha at all.
```

- [ ] **Step 2: Edit `skills/journal-update/SKILL.md` line 96 (Step 4 — Page archetypes, "Distill before authoring")**

```yaml
oldText: |
  **Distill before authoring.** Before drafting a new page from scratch, grep existing pages and journals for ambient mentions of the topic. If multiple mentions exist, distill them into the new page — the voice is already calibrated and the facts are pre-validated. Author fresh only when no ambient material exists; in that case, lean on Context7 / WebFetch for accuracy. The lowest-risk pages today were the [[Service]] pages distilled from `Server Stack.md` and `OpenClaw.md`; the highest-risk were [[Tool]] pages that needed fresh "how I use it" content.

newText: |
  **Distill before authoring.** Before drafting a new page from scratch, grep existing pages and journals for ambient mentions of the topic. If multiple mentions exist, distill them into the new page — the voice is already calibrated and the facts are pre-validated. Author fresh only when no ambient material exists; in that case, lean on your harness's web/library-doc tooling for accuracy. The lowest-risk pages today were the [[Service]] pages distilled from `Server Stack.md` and `OpenClaw.md`; the highest-risk were [[Tool]] pages that needed fresh "how I use it" content.
```

- [ ] **Step 3: Edit `skills/retrofit/SKILL.md` line 62 ("Distill before authoring")**

```yaml
oldText: |
  **Distill before authoring.** Before drafting a fresh page, `rg <topic>` across journals and pages and pull whatever the user already wrote about it. Distill from their existing language — voice is pre-calibrated and the facts are pre-validated. Fresh prose is the higher-risk path; fall back to it only when no ambient material exists, and lean on Context7 / WebFetch when the page is about an external tool whose current behavior may have drifted from memory.

newText: |
  **Distill before authoring.** Before drafting a fresh page, `rg <topic>` across journals and pages and pull whatever the user already wrote about it. Distill from their existing language — voice is pre-calibrated and the facts are pre-validated. Fresh prose is the higher-risk path; fall back to it only when no ambient material exists, and lean on your harness's web/library-doc tooling when the page is about an external tool whose current behavior may have drifted from memory.
```

- [ ] **Step 4: Verify no stray Claude-Code tool names remain**

Run:

```bash
git grep -nE 'mcp__plugin_context7_context7__query-docs|WebFetch' skills/
```

Expected: **no output** (exit 1 is fine; that means grep found nothing). If anything is printed, that hunk wasn't applied — go back and fix it.

- [ ] **Step 5: Verify the prose still reads naturally**

Run: `git diff skills/journal-update/SKILL.md skills/retrofit/SKILL.md`

Read the diff. Confirm:

- The 3 hunks are the ONLY changes.
- No accidental damage to surrounding sentences.
- The "weft" branding stays intact (orthogonal to the `rebrand/weft-skills` change, but they should compose cleanly).

- [ ] **Step 6: Commit**

Run:

```bash
git add skills/journal-update/SKILL.md skills/retrofit/SKILL.md
git commit -m "docs(skills): drop Claude-Code-only tool names from journal-update and retrofit

Replaces mcp__plugin_context7_context7__query-docs and WebFetch with
harness-agnostic phrasing ('your harness's web/library-doc tooling') so
the skills read the same on Claude Code, OpenCode, and pi. Three hunks
across two files, no other prose touched.

See docs/superpowers/specs/2026-06-28-ai-stack-pi-adapter-design.md."
```

Expected: 2 files modified, prose-only diff (no frontmatter changes).

---

## Task 3: Add `### Pi` section under `## Tenants` in top-level README

**Files:**

- Modify: `README.md` (insert a new `### Pi` section under `## Tenants`, after `### OpenCode`)

**Interfaces:**

- Consumes: nothing.
- Produces: a `### Pi` section in the top-level README that points at `pi/README.md` for full install instructions and gives the one-line summary. Placed under `## Tenants` to mirror the existing `### OpenCode` placement (pi is the third tenant alongside Claude Code plugins and OpenCode).

- [ ] **Step 1: Read the current README to find the insertion point**

Run: `grep -nE '^## Tenants|^### (OpenCode|Pi)$' README.md`

Expected output:

```
<line>:## Tenants
<line>:### OpenCode
```

The `### Pi` section goes **right after the `### OpenCode` block ends, before the next `## Identity` top-level section**.

- [ ] **Step 2: Insert the `### Pi` section**

Use the `edit` tool with this exact match (anchored on the start of `## Identity`, which is the unique closing line of the OpenCode section block):

```yaml
oldText: |
  OpenCode registers skills by directory name; the SKILL.md frontmatter `name:` field stays harness-neutral (`journal-update`, etc.) so it doesn't conflict with Claude Code's `weft:journal-update` resolution. Verified working on OpenCode 1.15.5.

  For memory recall, OpenCode uses its `instructions` config field instead of a hook: an entry in `~/.config/opencode/opencode.json` points at `~/Documents/fiat-codex/pages/AI Memory.md`, so OpenCode loads the hub as ambient context each session (the file is read directly — `load-ai-memory.sh` is not needed here). The `weft-recall-memory` skill provides on-demand depth, same as on Claude Code. The hub file is created by the memory migration; until then the `instructions` entry is simply skipped.

  ## Identity

newText: |
  OpenCode registers skills by directory name; the SKILL.md frontmatter `name:` field stays harness-neutral (`journal-update`, etc.) so it doesn't conflict with Claude Code's `weft:journal-update` resolution. Verified working on OpenCode 1.15.5.

  For memory recall, OpenCode uses its `instructions` config field instead of a hook: an entry in `~/.config/opencode/opencode.json` points at `~/Documents/fiat-codex/pages/AI Memory.md`, so OpenCode loads the hub as ambient context each session (the file is read directly — `load-ai-memory.sh` is not needed here). The `weft-recall-memory` skill provides on-demand depth, same as on Claude Code. The hub file is created by the memory migration; until then the `instructions` entry is simply skipped.

  ### Pi

  Minimal adapter — a thin port of the `weft` hook layer onto the
  [@earendil-works/pi-coding-agent](https://pi.dev) terminal harness, plus
  the same single-source-of-truth wiring Claude Code and OpenCode use.

  Install: two lines in `~/.pi/agent/settings.json` (merge with whatever's
  there) plus one AGENTS.md symlink. See [`pi/README.md`](./pi/README.md)
  for the full instructions.

  What it does:

  - **Skills** — discovered from `skills/` via a single `skills:` array
    entry. pi implements the [Agent Skills standard](https://agentskills.io/specification),
    so the same SKILL.md files work across all three harnesses with no
    per-harness edits. Two SKILL.md files lost their Claude-Code-specific
    tool names in favor of harness-agnostic phrasing when this adapter
    landed — keep them out going forward.
  - **Doctrine** — `agents/GLOBAL.md` is symlinked to
    `~/.pi/agent/AGENTS.md` (pi reads it natively).
  - **Memory hub** — `pi/extensions/ai-memory.ts` is the pi port of
    `hooks/load-ai-memory.sh`. It subscribes to `before_agent_start` and
    appends `~/Documents/fiat-codex/pages/AI Memory.md` to the system
    prompt on every turn. Silent no-op when the hub is missing or empty —
    same failure-mode contract as the shell hook. `recall-memory` is the
    on-demand depth layer, same as on the other harnesses.
  - **Not** a `pi install`-able package. ai-stack stays a directory repo
    so all three harnesses share one artifact.

  ## Identity
```

- [ ] **Step 3: Verify the section is in place**

Run: `grep -nE '^## Tenants|^### (OpenCode|Pi)$|^## Identity$' README.md`

Expected output:

```
<line>:## Tenants
<line>:### OpenCode
<line>:### Pi
<line>:## Identity
```

(`### Pi` lives under `## Tenants`, parallel to `### OpenCode` — pi is the third tenant of this repo alongside the Claude Code plugins and OpenCode. The design preview called this `## Pi` parallel to `## OpenCode`, but `OpenCode` is actually `### OpenCode` in the current README, so `### Pi` matches the actual structure.)

- [ ] **Step 4: Verify the diff is contained**

Run: `git diff README.md`

Read the diff. Confirm:

- Only the `### Pi` block was inserted.
- No accidental edits to existing sections.

- [ ] **Step 5: Commit**

Run:

```bash
git add README.md
git commit -m "docs(readme): add Pi adapter section

Points users at pi/README.md for full install instructions; summarizes
what the adapter does (skills discovery via the skills: array, AGENTS.md
symlink, memory hub via before_agent_start) and what it deliberately
isn't (a pi install-able package — directory repo on purpose).

See docs/superpowers/specs/2026-06-28-ai-stack-pi-adapter-design.md."
```

Expected: 1 file modified, README-only diff.

---

## Task 4: Manual smoke test on a real pi session

**Files:** none (verification only — no edits).

**Interfaces:**

- Consumes: the artifacts from Tasks 1-3, plus the user's `~/.pi/agent/` directory.
- Produces: evidence that the adapter works end-to-end (skills visible, hub injected when present, no errors when absent).

This task is the integration gate. It edits the user's local `~/.pi/agent/` config, runs `pi`, and checks the output. The changes are **outside the repo** (in `~/.pi/agent/`) so no commit follows.

- [ ] **Step 1: Symlink the global doctrine**

Run:

```bash
ln -sf ~/Development/Projects/fiatcode/ai-stack/agents/GLOBAL.md ~/.pi/agent/AGENTS.md
ls -la ~/.pi/agent/AGENTS.md
```

Expected: a symlink pointing at the ai-stack GLOBAL.md.

- [ ] **Step 2: Merge the settings example into `~/.pi/agent/settings.json`**

If `~/.pi/agent/settings.json` doesn't exist yet, create it from the example:

```bash
[ -f ~/.pi/agent/settings.json ] || cp pi/settings.example.json ~/.pi/agent/settings.json
```

If it already exists, **manually merge** the two keys into the existing JSON. Don't overwrite — `~/.pi/agent/settings.json` may already hold `defaultProvider`, `theme`, etc. that must be preserved.

After merging, run: `jq . ~/.pi/agent/settings.json`

Expected: valid JSON echoing back, with both `skills:` and `extensions:` keys present.

- [ ] **Step 3: Verify with hub file present**

If `~/Documents/fiat-codex/pages/AI Memory.md` exists and has content:

Run:

```bash
ls -la ~/Documents/fiat-codex/pages/AI\ Memory.md
wc -l ~/Documents/fiat-codex/pages/AI\ Memory.md
```

If it doesn't exist (or is empty), create a temporary test file:

```bash
mkdir -p ~/Documents/fiat-codex/pages
printf '## test memory\n- this is a smoke-test entry\n' > ~/Documents/fiat-codex/pages/AI\ Memory.md
```

Then start a pi session in the ai-stack repo:

```bash
cd /var/home/user/Development/Projects/fiatcode/ai-stack && pi
```

Expected on the **startup header**: all eight skills listed (journal-update, find-todo, retrofit, memory-update, recall-memory, forgejo, frontend-design, blog-post). Type `/skill:` and confirm each one autocompletes.

Expected on the **first prompt**: the agent's response reflects the loaded system prompt (which now includes the "Stored AI memory" section). Type a question and ask the agent to verify — or run `/system` if your build supports it — to see the hub content appended.

Type `/quit` to exit.

- [ ] **Step 4: Verify with hub file absent**

Run:

```bash
mv ~/Documents/fiat-codex/pages/AI\ Memory.md ~/Documents/fiat-codex/pages/AI\ Memory.md.bak
cd /var/home/user/Development/Projects/fiatcode/ai-stack && pi
```

Expected on the **startup header**: skills still listed. **No error notification** about a missing memory hub. The session starts cleanly.

Type `/quit` to exit.

- [ ] **Step 5: Restore the hub file**

Run:

```bash
mv ~/Documents/fiat-codex/pages/AI\ Memory.md.bak ~/Documents/fiat-codex/pages/AI\ Memory.md
```

Confirm: `cat ~/Documents/fiat-codex/pages/AI\ Memory.md` shows the original content (or the smoke-test entry if you created one — delete it if so: `rm ~/Documents/fiat-codex/pages/AI\ Memory.md` and restore from your real backup if applicable).

- [ ] **Step 6: Clean up**

Run:

```bash
git status --short
```

Expected: clean working tree (all Task 1-3 changes are committed).

---

## Task 5: Open the PR via the forgejo skill

**Files:** none (uses `tea` CLI; no edits).

- [ ] **Step 1: Push the branch**

Run:

```bash
git push -u origin feat/pi-adapter
```

Expected: branch pushed, upstream tracking set.

- [ ] **Step 2: Open the PR**

Run:

```bash
tea pr create --title "feat(pi): add pi adapter layer" --description "$(cat <<'EOF'
Ports ai-stack's hooks + skill families onto the pi agent harness with a
minimal adapter layer. Single new `pi/` directory (extension + settings
example + README); two SKILL.md files lose their Claude-Code-only tool
names in favor of harness-agnostic phrasing; top-level README grows a Pi
section.

Spec: docs/superpowers/specs/2026-06-28-ai-stack-pi-adapter-design.md
Plan: docs/superpowers/plans/2026-06-28-ai-stack-pi-adapter.md

No tests / no TDD — prose + one pure-file-I/O extension. Matches the
precedent set by the rebrand/weft-skills change.

Verified manually: skills visible, hub injected when present, no errors
when absent.
EOF
)"
```

Expected: a PR URL printed. (If `tea` complains about auth, see the `forgejo` skill's setup notes — `tea login add` may need to be re-run.)

- [ ] **Step 3: Self-review the PR**

Run:

```bash
tea pr <n>   # where <n> is the PR number
```

Check: CI status, review summary, and diff. The diff should be exactly:

- 1 file added under `docs/superpowers/specs/`
- 1 file added under `docs/superpowers/plans/`
- 3 files added under `pi/`
- 2 files modified under `skills/`
- 1 file modified at `README.md`

- [ ] **Step 4: Squash-merge**

Once CI is green and you're ready to ship:

```bash
tea pr merge <n> -s squash
```

Expected: PR merged to `main`, branch deleted on remote.
