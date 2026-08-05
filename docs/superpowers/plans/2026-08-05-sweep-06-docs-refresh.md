# Documentation Refresh Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring six documentation files back in sync with repo reality — root `README.md`, `pi/README.md`, `pi/docs/LADDER-CHECK.md`, `pi/docs/LADDER-CHECK-PROMPT.txt`, and the two weft plugin manifests — fixing fourteen verified drift defects with zero code changes.

**Architecture:** Docs-only sweep. Four independently committable tasks, one per file group: (1) root README, (2) pi README, (3) ladder-check doc + its byte-identical prompt file, (4) marketplace + plugin manifests. Every edit replaces a verbatim-quoted old string with a fully written-out new string; every edit is followed by a verification command with expected output that proves the doc now matches reality.

**Tech Stack:** Markdown, JSON, bash (`grep`, `diff`, `awk`, `jq`), the repo test suite (`bash tests/run.sh`).

## Global Constraints

- **Docs only.** No file outside the six named docs/manifests may change. No code, no tests, no scripts.
- **Line numbers are as of commit `e157bc9` and may drift.** The verbatim quoted old text is the anchor — match on the quote, not the line number.
- Every task ends with `bash tests/run.sh` (guards against accidental non-doc breakage; the suite is green at `e157bc9`) and a Conventional Commit with a `docs(...)` type.
- Preserve the docs' existing voice: em dashes (`—`), backticked paths and identifiers, hard-wrapped prose. Do not reflow paragraphs you are not editing.
- Verification commands are written for bash (the Bash tool). Expected outputs are exact unless marked otherwise.
- All paths below are relative to the repo root `/var/home/user/Development/Projects/fiatcode/ai-stack`.

---

### Task 1: Root README.md — skills count, layout tree, forgejo tenant, paths, dangling colons

**Files:**
- Modify: `README.md`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: nothing other tasks rely on. (Task 4 rewrites the weft *manifest* descriptions; this task rewrites the weft *README section*. They share facts, not text.)

**Background (read this before editing).** The root `README.md` documents the repo layout, the `shared/agents/GLOBAL.md` doctrine file, and the "Tenants" (Claude Code plugins, Pi, Reasonix). It has drifted from reality in eight ways, each verified against the working tree at `e157bc9`:

1. **Weft skill count.** The weft plugin section says "Five skills" and lists five, but `ls claude/marketplace/plugins/weft/skills | wc -l` prints `6` — `memory-gc` (a symlink to `shared/skills/memory-gc/`) is the sixth and appears nowhere in the README. Its `SKILL.md` frontmatter describes it as: "Prune and consolidate the AI memory hub … the periodic garbage-collection pass over pages/AI Memory.md that keeps session-start injection lean … Propose-first with per-bullet consent — never deletes silently."
2. **Layout tree.** The fenced tree at the top omits `memory-gc/` and `forgejo/` under `shared/skills/`, omits `plugins/forgejo/` under the marketplace, and shows no `pi/`, `scripts/`, `tests/`, or `docs/` top-level entries — even though the README's own prose references all four. Actual top level (`ls -1`): `claude`, `docs`, `pi`, `README.md`, `reasonix`, `scripts`, `shared`, `tests`. Actual `shared/skills` (17 dirs): `blog-post`, `find-todo`, `flow-*` (8 dirs), `forgejo`, `frontend-design`, `journal-update`, `memory-gc`, `memory-update`, `recall-memory`, `retrofit`. Actual plugins (`ls -1 claude/marketplace/plugins`): `blog-post`, `forgejo`, `frontend-design`, `weft` — each with a `skills/` directory of symlinks into `shared/skills/`.
3. **Missing forgejo tenant section.** `claude/marketplace/.claude-plugin/marketplace.json` registers 4 plugins, but the Tenants section documents only 3 — the `forgejo` plugin has no section. Its skill's frontmatter (`shared/skills/forgejo/SKILL.md`) describes it as the "Daily-driver for the self-hosted Forgejo at git.fiatcode.dev — the gh-equivalent for forge work, wrapping the `tea` CLI", covering the PR loop, issues, review comments, releases, and "what needs my attention"; it never triggers on github.com remotes.
4. **Wrong hook-manifest path.** The weft section says the SessionStart hook is "(`shared/hooks/hooks.json` → `shared/hooks/claude-session-start.sh`)". There is no `shared/hooks/hooks.json` (`ls shared/hooks` prints only `claude-session-start.sh` and `load-ai-memory.sh`). The real manifest is `claude/marketplace/plugins/weft/hooks/hooks.json`, a regular file whose command is `${CLAUDE_PLUGIN_ROOT}/hooks/claude-session-start.sh` — and that `claude-session-start.sh` is a symlink into `shared/hooks/`.
5. **Dangling colons.** Commit `fb69b78` (the install/verify CLI) deleted three code blocks from the README but left the sentences that introduced them ending in "…:". It also left the sentence "Both are installed as managed copies by `scripts/ai-stack install` (re-copy after every edit is then just re-running install)." duplicated in two places in the Reasonix section.
6. **Stale GLOBAL.md summary.** The parenthetical listing GLOBAL.md's contents omits three of its sections. Actual headings (`grep '^#' shared/agents/GLOBAL.md`): Workflow, TDD Discipline, Commit Convention, Principles, **Communication**, Context7 MCP, Flutter/Dart projects, **Python (use uv)**, **Forgejo (git.fiatcode.dev)**.
7. **Hardcoded graph path.** Three spots hardcode `~/Documents/fiat-codex` while the code keys off `$WEFT_GRAPH`. House phrasing (from `claude/marketplace/plugins/weft/.claude-plugin/plugin.json`): "path controlled by `$WEFT_GRAPH` — typically `~/Documents/fiat-codex`". First mention per section gets the full phrasing; later mentions in the same section can use bare `$WEFT_GRAPH`.
8. **Understated Pi install.** The Pi tenant section says the install is settings "plus one AGENTS.md symlink". The real installer (`install_pi()` in `scripts/ai-stack`) does four things: two symlinks (`~/.pi/agent/AGENTS.md` → `shared/agents/GLOBAL.md`, `~/.pi/agent/agents` → `pi/agents/`), a non-destructive union merge of `pi/settings.example.json` into `~/.pi/agent/settings.json`, and a copy of `pi/web-search.example.json` to `~/.pi/web-search.json`. The flag is `--pi` (`scripts/ai-stack install --pi`).

- [ ] **Step 1: Confirm the reality baseline**

Run:

```bash
ls claude/marketplace/plugins/weft/skills | wc -l
ls -1 claude/marketplace/plugins
grep -c '^#' shared/agents/GLOBAL.md
test -f claude/marketplace/plugins/weft/hooks/hooks.json && echo HOOKS-JSON-REAL
test -e shared/hooks/hooks.json || echo NO-SHARED-HOOKS-JSON
```

Expected output:

```
6
blog-post
forgejo
frontend-design
weft
11
HOOKS-JSON-REAL
NO-SHARED-HOOKS-JSON
```

- [ ] **Step 2: Regenerate the layout tree (defect 2)**

In `README.md`, replace this entire fenced block (old text, verbatim — it starts right under `## Layout`):

````
```
ai-stack/
├── shared/                  canonical sources (harness-agnostic single source of truth)
│   ├── agents/
│   │   └── GLOBAL.md        doctrine, symlinked to Claude and Pi native instruction files
│   ├── skills/              canonical SKILL.md sources (incl. the flow-* workflow set)
│   │   ├── journal-update/
│   │   ├── find-todo/
│   │   ├── retrofit/
│   │   ├── memory-update/
│   │   ├── recall-memory/
│   │   ├── frontend-design/
│   │   ├── blog-post/
│   │   └── flow-*/          the shared workflow set (using-skills, brainstorming, ...)
│   └── hooks/               shared loader plus the Claude session-start adapter (Reasonix wires the loader in via a SessionStart hook too)
├── reasonix/                Reasonix-only adapter: REASONIX.md bootstrap + settings.example.json SessionStart hook (managed copies in ~/.reasonix/)
└── claude/marketplace/      Claude Code local marketplace
    ├── plugins/weft/
    │   └── skills/          symlinks back into ../../../../../shared/skills/
    ├── plugins/frontend-design/
    │   └── skills/          symlinks back into ../../../../../shared/skills/
    └── plugins/blog-post/
        └── skills/          symlinks back into ../../../../../shared/skills/
```
````

with this new block (full text):

````
```
ai-stack/
├── shared/                  canonical sources (harness-agnostic single source of truth)
│   ├── agents/
│   │   └── GLOBAL.md        doctrine, symlinked to Claude and Pi native instruction files
│   ├── skills/              canonical SKILL.md sources (incl. the flow-* workflow set)
│   │   ├── journal-update/
│   │   ├── find-todo/
│   │   ├── retrofit/
│   │   ├── memory-update/
│   │   ├── recall-memory/
│   │   ├── memory-gc/
│   │   ├── forgejo/
│   │   ├── frontend-design/
│   │   ├── blog-post/
│   │   └── flow-*/          the shared workflow set (using-skills, brainstorming, ...)
│   └── hooks/               shared loader plus the Claude session-start adapter (Reasonix wires the loader in via a SessionStart hook too)
├── reasonix/                Reasonix-only adapter: REASONIX.md bootstrap + settings.example.json SessionStart hook (managed copies in ~/.reasonix/)
├── pi/                      pi adapter: extensions, agent defs, settings.example.json, docs (see pi/README.md)
├── claude/marketplace/      Claude Code local marketplace
│   ├── plugins/weft/
│   │   └── skills/          symlinks back into ../../../../../shared/skills/
│   ├── plugins/frontend-design/
│   │   └── skills/          symlinks back into ../../../../../shared/skills/
│   ├── plugins/blog-post/
│   │   └── skills/          symlinks back into ../../../../../shared/skills/
│   └── plugins/forgejo/
│       └── skills/          symlinks back into ../../../../../shared/skills/
├── scripts/                 the ai-stack install/verify CLI (pi symlinks + reasonix managed copies)
├── tests/                   test suite — run with `bash tests/run.sh`
└── docs/                    specs and plans (docs/superpowers/{specs,plans}/)
```
````

- [ ] **Step 3: VERIFY the tree matches disk**

Run:

```bash
for d in shared reasonix pi claude scripts tests docs; do grep -q "$d/" README.md || echo "MISSING $d"; done
grep -Fc 'memory-gc/' README.md
grep -Fc 'plugins/forgejo/' README.md
```

Expected output (no `MISSING` lines):

```
1
1
```

- [ ] **Step 4: Fix the GLOBAL.md parenthetical and its dangling colon (defects 5, 6)**

Replace old text (verbatim):

```
`shared/agents/GLOBAL.md` is the single source for always-apply operating doctrine (workflow, TDD, commit convention, principles, Context7 usage, the Flutter/Dart CI ritual). Each harness reads its own native instruction file, so both paths symlink back to this one:
```

with new text:

```
`shared/agents/GLOBAL.md` is the single source for always-apply operating doctrine (workflow, TDD, commit convention, principles, communication style, Context7 usage, the Flutter/Dart CI ritual, Python via `uv`, and Forgejo forge routing). Each harness reads its own native instruction file, so both paths symlink back to this one.
```

- [ ] **Step 5: VERIFY the parenthetical now covers all GLOBAL.md sections**

Run:

```bash
grep -Fc 'Python via `uv`' README.md
grep -nE 'this one:$' README.md; echo "exit=$?"
```

Expected output:

```
1
exit=1
```

- [ ] **Step 6: Six skills, memory-gc bullet, $WEFT_GRAPH phrasing (defects 1, 7)**

Replace old text (verbatim):

```
Five skills targeting the weft graph at `~/Documents/fiat-codex`:
```

with new text:

```
Six skills targeting the weft graph (path controlled by `$WEFT_GRAPH` — typically `~/Documents/fiat-codex`):
```

Then replace the old bullet (verbatim):

```
- `weft:recall-memory` — read stored AI memories back, filtered by topic/scope (read-only)
```

with new text (the same bullet plus the new sixth one):

```
- `weft:recall-memory` — read stored AI memories back, filtered by topic/scope (read-only)
- `weft:memory-gc` — prune and consolidate the AI memory hub — the periodic, propose-first garbage-collection pass (per-bullet consent, never deletes silently) that keeps session-start injection lean
```

- [ ] **Step 7: VERIFY six bullets match six symlinks**

Run:

```bash
grep -c '^- `weft:' README.md
ls claude/marketplace/plugins/weft/skills | wc -l
grep -F 'Five skills' README.md; echo "exit=$?"
```

Expected output:

```
6
6
exit=1
```

- [ ] **Step 8: Fix the hook-manifest path (defects 4, 7)**

Replace old text (verbatim — the opening of the hook paragraph in the weft section):

```
The plugin also ships a `SessionStart` hook (`shared/hooks/hooks.json` → `shared/hooks/claude-session-start.sh`) that injects the AI Memory hub page (`~/Documents/fiat-codex/pages/AI Memory.md`) into every session
```

with new text:

```
The plugin also ships a `SessionStart` hook (`claude/marketplace/plugins/weft/hooks/hooks.json`, which invokes `${CLAUDE_PLUGIN_ROOT}/hooks/claude-session-start.sh` — a symlink into `shared/hooks/`) that injects the AI Memory hub page (`$WEFT_GRAPH/pages/AI Memory.md`) into every session
```

Leave the rest of that paragraph (from "as the cheap always-loaded baseline;" onward) unchanged.

- [ ] **Step 9: VERIFY the hook path now names a real file**

Run:

```bash
grep -F 'shared/hooks/hooks.json' README.md; echo "exit=$?"
grep -Fc 'plugins/weft/hooks/hooks.json' README.md
test -f claude/marketplace/plugins/weft/hooks/hooks.json && echo REAL
grep -F 'claude-session-start.sh' claude/marketplace/plugins/weft/hooks/hooks.json
```

Expected output:

```
exit=1
1
REAL
            "command": "${CLAUDE_PLUGIN_ROOT}/hooks/claude-session-start.sh",
```

- [ ] **Step 10: Add the forgejo tenant section (defect 3)**

Replace old text (verbatim — the end of the blog-post section and the start of the next one):

````
```sh
/plugin install blog-post@fiatcode
```

### Shared skills — Pi and Reasonix
````

with new text (inserts the forgejo section between them):

````
```sh
/plugin install blog-post@fiatcode
```

### Claude Code — `forgejo` plugin

Single-skill plugin — the `gh`-equivalent daily driver for the self-hosted
Forgejo at `git.fiatcode.dev`, wrapping the `tea` CLI: the everyday PR loop
(open, read with CI + reviews, checkout, review/approve/reject, merge), issues,
review comments, releases, and "what needs my attention". GitHub repos stay on
`gh` — the skill guards on the repo's remote.

- `forgejo:forgejo`

Install:

```sh
/plugin install forgejo@fiatcode
```

### Shared skills — Pi and Reasonix
````

- [ ] **Step 11: VERIFY four plugin sections match four registered plugins**

Run:

```bash
grep -c '^### Claude Code —' README.md
jq '.plugins | length' claude/marketplace/.claude-plugin/marketplace.json
grep -Fc '/plugin install forgejo@fiatcode' README.md
```

Expected output:

```
4
4
1
```

- [ ] **Step 12: Fix the understated Pi install sentence (defect 8)**

Replace old text (verbatim, three hard-wrapped lines in the `### Pi` section):

```
Install: the extension/package settings in `~/.pi/agent/settings.json` (merge
with whatever's there), plus one AGENTS.md symlink. See [`pi/README.md`](./pi/README.md)
for the full instructions.
```

with new text:

```
Install: run `scripts/ai-stack install --pi` — it creates the two symlinks
(`~/.pi/agent/AGENTS.md` → `shared/agents/GLOBAL.md`, `~/.pi/agent/agents` →
`pi/agents/`), merges `pi/settings.example.json` into `~/.pi/agent/settings.json`
(non-destructive union), and copies `pi/web-search.example.json` to
`~/.pi/web-search.json`. See [`pi/README.md`](./pi/README.md) for the full
instructions.
```

- [ ] **Step 13: VERIFY the install sentence matches `install_pi()`**

Run:

```bash
grep -Fc 'ai-stack install --pi' README.md
grep -F 'plus one AGENTS.md symlink' README.md; echo "exit=$?"
sed -n '/^install_pi()/,/^}/p' scripts/ai-stack | grep -cE 'ln -sfn|merge_pi_settings'
sed -n '/^install_pi()/,/^}/p' scripts/ai-stack | grep -q 'web-search.json' && echo WEB-SEARCH-COPY-IN-INSTALL
```

Expected output (the `5` is the two `ln -sfn` symlinks and the settings merge — each symlink appears twice, once as a dry-run echo and once as the real command; the last line confirms the web-search copy is part of the same function):

```
1
exit=1
5
WEB-SEARCH-COPY-IN-INSTALL
```

- [ ] **Step 14: $WEFT_GRAPH phrasing in the Pi memory-hub bullet (defect 7)**

Replace old text (verbatim, from the `pi/extensions/ai-memory.ts` bullet):

```
  `shared/hooks/load-ai-memory.sh`. It subscribes to `before_agent_start` and
  appends `~/Documents/fiat-codex/pages/AI Memory.md` to the system
  prompt on every turn.
```

with new text:

```
  `shared/hooks/load-ai-memory.sh`. It subscribes to `before_agent_start` and
  appends the AI Memory hub page (`$WEFT_GRAPH/pages/AI Memory.md` —
  typically `~/Documents/fiat-codex`) to the system prompt on every turn.
```

- [ ] **Step 15: VERIFY the $WEFT_GRAPH mentions**

Run:

```bash
grep -Fc 'WEFT_GRAPH' README.md
```

Expected output (one pre-existing mention in the Reasonix section + three added by Steps 6, 8, 14):

```
4
```

- [ ] **Step 16: Fix the two remaining dangling colons and deduplicate the "managed copies" sentence (defect 5)**

Three replacements in the `### Reasonix` section.

First, replace old text (verbatim):

```
The GLOBAL.md-style symlink works for
Claude and Pi; it does not for Reasonix:
```

with new text:

```
The GLOBAL.md-style symlink works for
Claude and Pi; it does not for Reasonix.
```

Second, delete the first (context-poor) instance of the duplicated sentence by replacing old text (verbatim):

```
Both are installed as managed copies by `scripts/ai-stack install` (re-copy
after every edit is then just re-running install). `shared/agents/GLOBAL.md` is
also deployed as a managed copy to `~/.reasonix/AGENTS.md` (Reasonix reads it
natively every session); the script keeps it in sync too.
```

with new text:

```
`shared/agents/GLOBAL.md` is
also deployed as a managed copy to `~/.reasonix/AGENTS.md` (Reasonix reads it
natively every session); the script keeps it in sync too.
```

Third, fix the last colon and keep the second instance, now naming what "Both" means, by replacing old text (verbatim):

```
takes effect on the next Reasonix launch — `/new` starts a new conversation but
does not re-read hooks:

Both are installed as managed copies by `scripts/ai-stack install` (re-copy
after every edit is then just re-running install).
```

with new text:

```
takes effect on the next Reasonix launch — `/new` starts a new conversation but
does not re-read hooks.

Both `reasonix/REASONIX.md` and `reasonix/settings.example.json` are installed
as managed copies by `scripts/ai-stack install` (re-copying after an edit is
just re-running install).
```

- [ ] **Step 17: VERIFY no dangling colons and no duplicate sentence remain**

Run:

```bash
grep -nE '(this one:|for Reasonix:|re-read hooks:)$' README.md; echo "exit=$?"
grep -Fc 'Both are installed as managed copies' README.md; echo "count-exit=$?"
grep -Fc 'Both `reasonix/REASONIX.md`' README.md
```

Expected output (`grep -c` exits 1 when the count is 0):

```
exit=1
0
count-exit=1
1
```

- [ ] **Step 18: Run the test suite**

Run: `bash tests/run.sh`
Expected: exit code 0, every suite reports its `N/N passed` line (baseline at `e157bc9` is fully green).

- [ ] **Step 19: Commit**

```bash
git add README.md
git commit -m "docs(ai-stack): refresh root README — six weft skills, forgejo tenant, real paths"
```

---

### Task 2: pi/README.md — path baselines, default-provider claim, skill-count drift

**Files:**
- Modify: `pi/README.md`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: nothing other tasks rely on.

**Background.** `pi/README.md` is the pi adapter's doc. Three verified defects:

9. **Mixed path baselines.** Three references use `docs/superpowers/...`, which — resolved relative to `pi/README.md` — points at `pi/docs/superpowers/`, a directory that does not exist (`ls pi/docs/` prints only `FIELD-TEST-REPORT-I.md`, `LADDER-CHECK.md`, `LADDER-CHECK-PROMPT.txt`). The files live at the repo root: `docs/superpowers/specs/2026-07-31-pi-slim-skills-design.md` and `docs/superpowers/plans/2026-07-30-two-provider-ladder-collapse.md` both exist. Fix each to `../docs/superpowers/...`. The nearby reference `docs/FIELD-TEST-REPORT-I.md` (History section) is **correctly** pi-relative — it resolves to `pi/docs/FIELD-TEST-REPORT-I.md`, which exists. Leave it alone.
10. **Ambiguous "default provider".** The statusline note calls `deepseek` "(the default provider)". Verified split: the **live** `~/.pi/agent/settings.json` on this machine sets `"defaultProvider": "deepseek"`, while this repo's `pi/settings.example.json` line 2 sets `"defaultProvider": "openai-codex"`. The sentence must say which file it means.
11. **Stale skill-count claim.** "(eight skills ~500 lines total)" — the eight `flow-*` skills exist (`ls -d shared/skills/flow-*/ | wc -l` prints `8`) but `wc -l shared/skills/flow-*/SKILL.md | tail -1` prints `366 total`, not ~500. Decision: drop the brittle line count, keep "eight" — the new text is "(eight slim skills)".

- [ ] **Step 1: Confirm the reality baseline**

Run:

```bash
ls pi/docs/superpowers 2>&1; echo "exit=$?"
ls docs/superpowers/specs/2026-07-31-pi-slim-skills-design.md docs/superpowers/plans/2026-07-30-two-provider-ladder-collapse.md pi/docs/FIELD-TEST-REPORT-I.md
grep -n defaultProvider pi/settings.example.json
ls -d shared/skills/flow-*/ | wc -l
wc -l shared/skills/flow-*/SKILL.md | tail -1
```

Expected output (line-count total is informational and may drift slightly; the point is it is nowhere near 500):

```
ls: cannot access 'pi/docs/superpowers': No such file or directory
exit=2
docs/superpowers/plans/2026-07-30-two-provider-ladder-collapse.md
docs/superpowers/specs/2026-07-31-pi-slim-skills-design.md
pi/docs/FIELD-TEST-REPORT-I.md
2:  "defaultProvider": "openai-codex",
8
  366 total
```

- [ ] **Step 2: Drop the brittle line count (defect 11)**

Replace old text (verbatim, hard-wrapped):

```
The pi workflow layer is the **slim `flow-*` skill set**, the shared
canonical set in [`shared/skills/`](../shared/skills/) (eight skills ~500
lines total) distilled from
```

with new text:

```
The pi workflow layer is the **slim `flow-*` skill set**, the shared
canonical set in [`shared/skills/`](../shared/skills/) (eight slim skills)
distilled from
```

- [ ] **Step 3: Fix the first path baseline (defect 9, design doc)**

Replace old text (verbatim):

```
> Design: `docs/superpowers/specs/2026-07-31-pi-slim-skills-design.md`.
```

with new text:

```
> Design: `../docs/superpowers/specs/2026-07-31-pi-slim-skills-design.md`.
```

- [ ] **Step 4: Fix the second path baseline and the default-provider claim (defects 9, 10)**

Both live in the same "dead code" blockquote of the statusline section. Replace old text (verbatim, hard-wrapped inside a `> ` blockquote):

```
  > **Two of those four gauges are currently dead code.** `minimax` and `zai`
  > are no longer authenticated on this harness, and `qwen-token-plan` has no
  > gauge — so in practice the right-hand group renders on `openai-codex` and on
  > `deepseek` (the default provider). The MiniMax and Z.ai fetchers, key
  > readers and fault
  > labels are described above because they are still in the file; they are kept
  > deliberately until the provider set settles, then removed in one pass. See
  > `docs/superpowers/plans/2026-07-30-two-provider-ladder-collapse.md`.
```

with new text:

```
  > **Two of those four gauges are currently dead code.** `minimax` and `zai`
  > are no longer authenticated on this harness, and `qwen-token-plan` has no
  > gauge — so in practice the right-hand group renders on `openai-codex` and on
  > `deepseek` (the default provider in the live `~/.pi/agent/settings.json`;
  > this repo's `settings.example.json` sets `defaultProvider` to
  > `openai-codex`). The MiniMax and Z.ai fetchers, key
  > readers and fault
  > labels are described above because they are still in the file; they are kept
  > deliberately until the provider set settles, then removed in one pass. See
  > `../docs/superpowers/plans/2026-07-30-two-provider-ladder-collapse.md`.
```

- [ ] **Step 5: Fix the third path baseline (defect 9, closing line)**

Replace old text (verbatim, the last paragraph of the file):

```
Design and plan records for everything still shipping live in
`docs/superpowers/{specs,plans}/`, which is where new work is recorded.
```

with new text:

```
Design and plan records for everything still shipping live in
`../docs/superpowers/{specs,plans}/`, which is where new work is recorded.
```

- [ ] **Step 6: VERIFY all three defects are gone and the kept reference survived**

Run:

```bash
grep -F '`docs/superpowers' pi/README.md; echo "exit=$?"
grep -Fc '`../docs/superpowers' pi/README.md
grep -Fc '`docs/FIELD-TEST-REPORT-I.md`' pi/README.md
grep -F '~500' pi/README.md; echo "exit=$?"
grep -Fc '(eight slim skills)' pi/README.md
grep -F '(the default provider)' pi/README.md; echo "exit=$?"
grep -Fc 'sets `defaultProvider` to' pi/README.md
```

Expected output:

```
exit=1
3
1
exit=1
1
exit=1
1
```

- [ ] **Step 7: Run the test suite**

Run: `bash tests/run.sh`
Expected: exit code 0, every suite reports its `N/N passed` line.

- [ ] **Step 8: Commit**

```bash
git add pi/README.md
git commit -m "docs(pi): fix repo-root doc paths, default-provider claim, skill-count drift"
```

---

### Task 3: pi/docs/LADDER-CHECK.md + LADDER-CHECK-PROMPT.txt — broken link, vestigial two-rung option, byte-identity interlock

**Files:**
- Modify: `pi/docs/LADDER-CHECK.md`
- Modify: `pi/docs/LADDER-CHECK-PROMPT.txt`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: the two files must end this task with a byte-identical prompt (the `.txt` equals the fenced prompt block in the `.md`). The interlock verification in Step 6 is the contract.

**Background.** `pi/docs/LADDER-CHECK.md` documents a paste-in prompt that checks whether the `model-ladder.ts` extension injected its catalog into a live pi session. The prompt exists twice: inline in the `.md` (the only fenced code block between the `## The prompt` and `## Running it` headings) and as `pi/docs/LADDER-CHECK-PROMPT.txt` for non-interactive use (`pi -p ... "$(cat pi/docs/LADDER-CHECK-PROMPT.txt)"`). The two copies are byte-identical today and must stay that way — any edit to one must be mirrored to the other. Two defects:

12. **Broken link.** The Provider notes section links `[README.md](README.md)`. Relative to `pi/docs/`, that resolves to `pi/docs/README.md`, which does not exist; the intended target is `pi/README.md`, one directory up.
13. **Vestigial prompt option.** Question 4 offers the option `"exposes two rungs, not three"`. That string no longer exists anywhere in `pi/extensions/model-ladder.ts` — both curated providers now have three rungs, and the only matching string in the extension is `exposes three rungs` (one occurrence). A checker question offering an answer the code can never produce invites a confabulated "match". Fix: reword question 4 to ask only about the three-rung sentence, in both copies of the prompt.

- [ ] **Step 1: Confirm the reality baseline**

Run:

```bash
ls pi/docs/README.md 2>&1; echo "exit=$?"
ls pi/README.md
grep -F 'exposes two rungs' pi/extensions/model-ladder.ts; echo "exit=$?"
grep -Fc 'exposes three rungs' pi/extensions/model-ladder.ts
awk '/^## The prompt$/{s=1} s && /^```$/{f=!f; if(!f) exit; next} f' pi/docs/LADDER-CHECK.md | diff - pi/docs/LADDER-CHECK-PROMPT.txt && echo IDENTICAL
```

Expected output:

```
ls: cannot access 'pi/docs/README.md': No such file or directory
exit=2
pi/README.md
exit=1
1
IDENTICAL
```

(The `awk` extracts the prompt: it arms at the `## The prompt` heading, then prints everything between the next pair of bare ``` fences. It must print `IDENTICAL` before you start — if it does not, stop and report; the interlock premise is broken.)

- [ ] **Step 2: Reword question 4 in the inline prompt (defect 13)**

In `pi/docs/LADDER-CHECK.md`, replace old text (verbatim):

```
4. Does the text say "exposes two rungs, not three" or "exposes three rungs"?
   Quote whichever appears.
```

with new text:

```
4. Quote verbatim the sentence containing "exposes three rungs". If no such
   sentence appears, say ABSENT.
```

- [ ] **Step 3: Mirror the same edit into the prompt file**

In `pi/docs/LADDER-CHECK-PROMPT.txt`, replace old text (verbatim):

```
4. Does the text say "exposes two rungs, not three" or "exposes three rungs"?
   Quote whichever appears.
```

with new text (character-for-character the same as Step 2's new text):

```
4. Quote verbatim the sentence containing "exposes three rungs". If no such
   sentence appears, say ABSENT.
```

- [ ] **Step 4: Fix the broken README link (defect 12)**

In `pi/docs/LADDER-CHECK.md`, replace old text (verbatim):

```
specifics note in [README.md](README.md).
```

with new text:

```
specifics note in [README.md](../README.md).
```

- [ ] **Step 5: VERIFY the vestigial option and broken link are gone**

Run:

```bash
grep -F 'exposes two rungs' pi/docs/LADDER-CHECK.md pi/docs/LADDER-CHECK-PROMPT.txt; echo "exit=$?"
grep -Fc '](../README.md)' pi/docs/LADDER-CHECK.md
grep -F '](README.md)' pi/docs/LADDER-CHECK.md; echo "exit=$?"
```

Expected output:

```
exit=1
1
exit=1
```

- [ ] **Step 6: VERIFY the interlock — inline prompt and .txt are byte-identical again**

Run:

```bash
awk '/^## The prompt$/{s=1} s && /^```$/{f=!f; if(!f) exit; next} f' pi/docs/LADDER-CHECK.md | diff - pi/docs/LADDER-CHECK-PROMPT.txt && echo IDENTICAL
```

Expected output:

```
IDENTICAL
```

(No diff lines. If anything else prints, the two copies drifted — fix whichever copy is wrong until this prints `IDENTICAL`.)

- [ ] **Step 7: Run the test suite**

Run: `bash tests/run.sh`
Expected: exit code 0, every suite reports its `N/N passed` line.

- [ ] **Step 8: Commit**

```bash
git add pi/docs/LADDER-CHECK.md pi/docs/LADDER-CHECK-PROMPT.txt
git commit -m "docs(pi): drop vestigial two-rung option from ladder check, fix README link"
```

---

### Task 4: Manifests — weft descriptions cover all six skills

**Files:**
- Modify: `claude/marketplace/.claude-plugin/marketplace.json`
- Modify: `claude/marketplace/plugins/weft/.claude-plugin/plugin.json`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: both files end with the **same** weft description string; Step 4's diff is the contract.

**Background.** The weft plugin ships six skills (`ls claude/marketplace/plugins/weft/skills`: `find-todo`, `journal-update`, `memory-gc`, `memory-update`, `recall-memory`, `retrofit`). Two manifests describe the plugin, at different staleness levels:

14. The marketplace entry (`claude/marketplace/.claude-plugin/marketplace.json`, weft plugin's `description`) predates the three memory skills entirely — it says only "journal updates, TODO surfacing, and retrofit cleanup". The plugin manifest (`claude/marketplace/plugins/weft/.claude-plugin/plugin.json`) is newer — it has the `$WEFT_GRAPH` phrasing and mentions AI memory "(write + recall + session-start injection)" — but omits `memory-gc`. Fix: give both files one identical description that covers all six skills, extending the plugin.json phrasing with "gc": journal updates (journal-update), TODO surfacing (find-todo), retrofit cleanup (retrofit), and cross-tool AI memory write + recall + gc (memory-update, recall-memory, memory-gc).

- [ ] **Step 1: Confirm the reality baseline**

Run:

```bash
ls -1 claude/marketplace/plugins/weft/skills
jq -r '.plugins[] | select(.name=="weft") | .description' claude/marketplace/.claude-plugin/marketplace.json
jq -r '.description' claude/marketplace/plugins/weft/.claude-plugin/plugin.json
```

Expected output:

```
find-todo
journal-update
memory-gc
memory-update
recall-memory
retrofit
weft graph helpers for the fiat-codex graph: journal updates, TODO surfacing, and retrofit cleanup.
Helpers for the user's weft graph (path controlled by the shell variable ${WEFT_GRAPH} — typically ~/Documents/fiat-codex): journal updates, TODO surfacing, retrofit cleanup, and cross-tool AI memory (write + recall + session-start injection).
```

- [ ] **Step 2: Update the marketplace entry**

In `claude/marketplace/.claude-plugin/marketplace.json`, replace old text (verbatim, one JSON line):

```
      "description": "weft graph helpers for the fiat-codex graph: journal updates, TODO surfacing, and retrofit cleanup.",
```

with new text:

```
      "description": "Helpers for the user's weft graph (path controlled by the shell variable ${WEFT_GRAPH} — typically ~/Documents/fiat-codex): journal updates, TODO surfacing, retrofit cleanup, and cross-tool AI memory (write + recall + gc + session-start injection).",
```

- [ ] **Step 3: Update the plugin manifest**

In `claude/marketplace/plugins/weft/.claude-plugin/plugin.json`, replace old text (verbatim, one JSON line):

```
  "description": "Helpers for the user's weft graph (path controlled by the shell variable ${WEFT_GRAPH} — typically ~/Documents/fiat-codex): journal updates, TODO surfacing, retrofit cleanup, and cross-tool AI memory (write + recall + session-start injection).",
```

with new text:

```
  "description": "Helpers for the user's weft graph (path controlled by the shell variable ${WEFT_GRAPH} — typically ~/Documents/fiat-codex): journal updates, TODO surfacing, retrofit cleanup, and cross-tool AI memory (write + recall + gc + session-start injection).",
```

- [ ] **Step 4: VERIFY both files parse and carry the identical new description**

Run:

```bash
jq . claude/marketplace/.claude-plugin/marketplace.json > /dev/null && echo MARKETPLACE-VALID
jq . claude/marketplace/plugins/weft/.claude-plugin/plugin.json > /dev/null && echo PLUGIN-VALID
diff <(jq -r '.plugins[] | select(.name=="weft") | .description' claude/marketplace/.claude-plugin/marketplace.json) \
     <(jq -r '.description' claude/marketplace/plugins/weft/.claude-plugin/plugin.json) && echo DESCRIPTIONS-IDENTICAL
jq -r '.plugins[] | select(.name=="weft") | .description' claude/marketplace/.claude-plugin/marketplace.json | grep -Fc 'gc + session-start injection'
```

Expected output:

```
MARKETPLACE-VALID
PLUGIN-VALID
DESCRIPTIONS-IDENTICAL
1
```

- [ ] **Step 5: Run the test suite**

Run: `bash tests/run.sh`
Expected: exit code 0, every suite reports its `N/N passed` line.

- [ ] **Step 6: Commit**

```bash
git add claude/marketplace/.claude-plugin/marketplace.json claude/marketplace/plugins/weft/.claude-plugin/plugin.json
git commit -m "docs(claude): cover all six weft skills in marketplace and plugin manifests"
```
