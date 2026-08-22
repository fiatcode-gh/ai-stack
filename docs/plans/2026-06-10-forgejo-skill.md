# Forgejo daily-driver skill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a `forgejo` skill (+ marketplace plugin + one-line GLOBAL.md pointer) that gives the agent a `gh`-equivalent daily-driver for the self-hosted Forgejo at `git.fiatcode.dev`, wrapping the `tea` CLI.

**Architecture:** A SKILL.md carries the workflow spine, one-time auth-seed recipe, and a `gh`→`tea` verb map; two `references/` files carry the command cookbook and a curl fallback. Packaged as a `forgejo` plugin in the local `fiatcode` marketplace via the same symlink pattern as the `logseq` plugin. A single pointer line in `agents/GLOBAL.md` keeps it discoverable.

**Tech Stack:** Markdown (SKILL.md + references), JSON (plugin.json, marketplace.json), `tea` v0.14.1 (official Forgejo/Gitea CLI), `git-credential-libsecret` for the PAT, bash recipes.

**Verification note:** No executable code → no unit tests. "Tests" here are verification commands (JSON parse, symlink resolution, frontmatter presence) and a real field-trial against `git.fiatcode.dev`. Per working-style preference: ship, then mark stable after 2–3 clean field uses; defer description-tuning until a real miss-trigger.

**Pre-req already confirmed:** `tea` v0.14.1 installed at `~/.local/bin/tea`; credential helper is `git-credential-libsecret`.

---

### Task 1: Scaffold the skill — SKILL.md

**Files:**
- Create: `skills/forgejo/SKILL.md`

- [ ] **Step 1: Write `skills/forgejo/SKILL.md`**

```markdown
---
name: forgejo
description: Daily-driver for the self-hosted Forgejo at git.fiatcode.dev — the gh-equivalent for forge work, wrapping the `tea` CLI. Covers the everyday PR loop (open, read with CI + reviews, checkout, review/approve/reject, merge), issues, review comments, releases, and "what needs my attention". Trigger whenever the user wants to open/read/merge a PR, fetch a review or CI status, list notifications, or file an issue on a git.fiatcode.dev repo — phrasings include "open a PR", "merge this PR", "check the review on my PR", "is CI green", "what needs my attention on Forgejo", "file an issue". Do NOT trigger when the repo's git remote is github.com — that stays `gh`'s job; this skill is Forgejo-only. Not for repo/org admin or CI secrets (migration one-offs).
---

# Forgejo — daily driver (`gh`-equivalent for git.fiatcode.dev)

Wraps the `tea` CLI so forge work on the self-hosted Forgejo at
`git.fiatcode.dev` feels like `gh` does on GitHub.

## First, the guard

This skill is **Forgejo-only**. Before doing anything, confirm the repo's
remote points at `git.fiatcode.dev`:

\`\`\`bash
git remote get-url origin
\`\`\`

- Host is `git.fiatcode.dev` → proceed with `tea`.
- Host is `github.com` → **stop**, use `gh` instead. This skill does not apply.
- No remote / different host → ask the user which instance they mean, or use
  `tea --repo <owner>/<repo>` explicitly.

## Setup (one-time, self-healing)

`tea` keeps its own config (`~/.config/tea/config.yml`). Check whether the
login exists; seed it once from the stored libsecret PAT if not:

\`\`\`bash
# Is the instance already registered?
tea logins | grep -q git.fiatcode.dev || {
  # Pull the API-capable PAT from libsecret (the stored push credential)
  PAT=$(printf 'protocol=https\nhost=git.fiatcode.dev\n\n' \
    | git credential fill | sed -n 's/^password=//p')
  tea login add --name fiatcode --url https://git.fiatcode.dev --token "$PAT"
}
\`\`\`

After seeding, `tea` discovers the right login from each repo's git remote
(`--remote`), so inside a cloned `git.fiatcode.dev` repo the commands below
"just work" with no per-call credential dance.

## The everyday loop (`gh` → `tea`)

| Intent | `gh` | `tea` |
|---|---|---|
| What needs my attention | `gh pr status` | `tea notifications --mine` |
| Open a PR off my branch | `gh pr create` | `tea pr create` |
| Read a PR (CI + reviews) | `gh pr view` / `checks` | `tea pr <n>` |
| Check out a PR locally | `gh pr checkout` | `tea pr co <n>` |
| Review / approve / reject | `gh pr review` | `tea pr approve` / `reject` / `review` |
| Merge | `gh pr merge --squash` | `tea pr merge <n> -s squash` |

Full flags, JSON output, issues, review comments, and releases →
`references/tea-cookbook.md`.

## Conventions & gotchas

- **Prefer `tea pr <n>` to read a PR** — it shows CI status *and* the review
  summary in one view (covers `gh pr view` + `gh pr checks`).
- **`--output json`** is available on list/view commands; use it when you need
  to filter or extract fields programmatically.
- **CI run-watching** (`gh run watch` equivalent) is thin in `tea`. For the
  daily "is my PR green" question, `tea pr <n>` is enough. Only if the user
  explicitly wants live run-watching, see `references/curl-fallback.md`.
- **Migration/admin ops are out of scope** — enabling the Actions unit,
  listing/setting CI secrets, repo/org admin. The API-only ones live as a
  footnote in `references/curl-fallback.md`, not as features here.

## What never to do

- Don't run this against a `github.com` remote — defer to `gh`.
- Don't re-seed the login if `tea logins` already lists `git.fiatcode.dev`.
- Don't echo or log the PAT value.
```

- [ ] **Step 2: Verify the frontmatter parses and the file exists**

Run: `head -3 skills/forgejo/SKILL.md && test -f skills/forgejo/SKILL.md && echo OK`
Expected: prints the `---` / `name: forgejo` / `description:` lines, then `OK`.

- [ ] **Step 3: Commit**

```bash
git add skills/forgejo/SKILL.md
git commit -m "feat: add forgejo daily-driver skill (SKILL.md)"
```

---

### Task 2: Command cookbook reference

**Files:**
- Create: `skills/forgejo/references/tea-cookbook.md`

- [ ] **Step 1: Write `skills/forgejo/references/tea-cookbook.md`**

```markdown
# `tea` cookbook — git.fiatcode.dev daily driver

All commands assume you are inside a cloned `git.fiatcode.dev` repo (so `tea`
discovers the login + repo from the remote). Otherwise add `--repo <owner>/<repo>`.

## Pull requests

\`\`\`bash
# List open PRs for the current repo
tea pr
tea pr list --state open --output json     # scriptable

# Read PR #42 — shows CI status + review summary
tea pr 42

# Create a PR off the current branch into the default base
tea pr create --title "feat: add X" --description "Closes #12"
# Explicit base/head, labels, assignees
tea pr create --base main --head feature/x --title "..." \
  --labels enhancement --assignees fiatcode

# Check out PR #42 locally (no fork needed); -b makes a local branch
tea pr co 42
tea pr co 42 -b

# Review actions
tea pr approve 42
tea pr reject 42                 # request changes
tea pr review 42                 # interactive terminal review

# Merge (styles: merge, rebase, squash, rebase-merge)
tea pr merge 42 -s squash
tea pr merge 42 -s rebase -t "feat: add X"

# Review comments on a PR
tea pr review-comments 42
tea pr resolve <comment-id>
tea pr unresolve <comment-id>
\`\`\`

## What needs my attention

\`\`\`bash
tea notifications --mine
tea notifications --mine -o simple        # terse, one per line
\`\`\`

## Issues

\`\`\`bash
tea issue                                  # list open
tea issue 189                              # view #189
tea issue 189 --output json --comments
tea issue create --title "bug: ..." --description "..."
tea issue list --state closed --keyword login --labels bug --output json
\`\`\`

## Releases (tag-driven, e.g. signed AABs)

\`\`\`bash
tea release list
# From an existing tag
tea release create v1.2.0 --title "Release v1.2.0" --note "..."
# With notes file + assets
tea release create --tag v1.3.0 --target main --title "v1.3.0" \
  --note-file ./CHANGELOG.md --asset ./dist/app-arm64
\`\`\`

## Login management (rarely needed after first seed)

\`\`\`bash
tea logins                       # list configured instances
tea login default fiatcode       # set default
\`\`\`
```

- [ ] **Step 2: Verify the file exists**

Run: `test -f skills/forgejo/references/tea-cookbook.md && echo OK`
Expected: `OK`

- [ ] **Step 3: Commit**

```bash
git add skills/forgejo/references/tea-cookbook.md
git commit -m "docs: add tea cookbook reference for forgejo skill"
```

---

### Task 3: Curl fallback reference

**Files:**
- Create: `skills/forgejo/references/curl-fallback.md`

- [ ] **Step 1: Write `skills/forgejo/references/curl-fallback.md`**

```markdown
# Curl fallback — API-only ops `tea` doesn't expose

Use only when `tea` has no command for what you need. Auth reuses the stored
libsecret PAT (the push credential is API-capable), so no separate token.

\`\`\`bash
# Pull the PAT once into the shell
PAT=$(printf 'protocol=https\nhost=git.fiatcode.dev\n\n' \
  | git credential fill | sed -n 's/^password=//p')
API=https://git.fiatcode.dev/api/v1
\`\`\`

## Toggle the Actions unit (migration one-off)

Migrated repos default with Actions off. Enable before CI will dispatch:

\`\`\`bash
curl -fsS -X PATCH "$API/repos/<owner>/<repo>" \
  -H "Authorization: token $PAT" \
  -H "Content-Type: application/json" \
  -d '{"has_actions": true}'
\`\`\`

## Watch a run to completion (`gh run watch` equivalent)

`tea` has no live run-watch. Poll the tasks endpoint until terminal:

\`\`\`bash
# Latest task status for the repo (status: success | failure | running | ...)
curl -fsS "$API/repos/<owner>/<repo>/actions/tasks" \
  -H "Authorization: token $PAT" | jq '.workflow_runs[0] // .tasks[0]'
\`\`\`

Loop: re-poll every ~10s until status is no longer `running`/`waiting`, then
report success/failure. On failure, fetch the run's logs from the web UI run
page (linked in the task payload) — endpoint shape varies by Forgejo version,
so confirm against the live API if scripting it.

## Secrets (names are readable; values are write-only)

\`\`\`bash
# List secret NAMES (values never returned)
curl -fsS "$API/repos/<owner>/<repo>/actions/secrets" \
  -H "Authorization: token $PAT" | jq '.[].name'
\`\`\`
```

- [ ] **Step 2: Verify the file exists**

Run: `test -f skills/forgejo/references/curl-fallback.md && echo OK`
Expected: `OK`

- [ ] **Step 3: Commit**

```bash
git add skills/forgejo/references/curl-fallback.md
git commit -m "docs: add curl fallback reference for forgejo skill"
```

---

### Task 4: Package as a marketplace plugin

**Files:**
- Create: `claude/marketplace/plugins/forgejo/.claude-plugin/plugin.json`
- Create: `claude/marketplace/plugins/forgejo/skills/forgejo` (symlink)
- Modify: `claude/marketplace/.claude-plugin/marketplace.json`

- [ ] **Step 1: Write the plugin manifest**

Create `claude/marketplace/plugins/forgejo/.claude-plugin/plugin.json`:

```json
{
  "name": "forgejo",
  "description": "Daily-driver for the self-hosted Forgejo at git.fiatcode.dev — a gh-equivalent forge workflow (PRs, reviews, issues, releases, CI status) wrapping the tea CLI.",
  "author": {
    "name": "fiatcode",
    "email": "103254895+fiatcode-gh@users.noreply.github.com"
  }
}
```

- [ ] **Step 2: Create the skill symlink (same pattern as logseq plugin)**

Run:
```bash
mkdir -p claude/marketplace/plugins/forgejo/skills
ln -s ../../../../../skills/forgejo claude/marketplace/plugins/forgejo/skills/forgejo
```

- [ ] **Step 3: Verify the symlink resolves to the real skill**

Run: `readlink -f claude/marketplace/plugins/forgejo/skills/forgejo && test -f claude/marketplace/plugins/forgejo/skills/forgejo/SKILL.md && echo OK`
Expected: absolute path ending `/skills/forgejo`, then `OK`.

- [ ] **Step 4: Add the plugin to the marketplace catalog**

In `claude/marketplace/.claude-plugin/marketplace.json`, append this object to the `plugins` array (after the existing `blog-post` entry, with a leading comma):

```json
    {
      "name": "forgejo",
      "description": "Daily-driver for the self-hosted Forgejo at git.fiatcode.dev — a gh-equivalent forge workflow (PRs, reviews, issues, releases, CI status) wrapping the tea CLI.",
      "author": {
        "name": "fiatcode",
        "email": "103254895+fiatcode-gh@users.noreply.github.com"
      },
      "category": "developer-tools",
      "source": "./plugins/forgejo"
    }
```

- [ ] **Step 5: Verify both JSON files parse**

Run:
```bash
python3 -m json.tool claude/marketplace/plugins/forgejo/.claude-plugin/plugin.json >/dev/null \
  && python3 -m json.tool claude/marketplace/.claude-plugin/marketplace.json >/dev/null \
  && echo OK
```
Expected: `OK` (any parse error prints a traceback instead).

- [ ] **Step 6: Verify the catalog lists forgejo**

Run: `python3 -c "import json;print([p['name'] for p in json.load(open('claude/marketplace/.claude-plugin/marketplace.json'))['plugins']])"`
Expected: a list containing `'forgejo'` alongside `logseq`, `frontend-design`, `blog-post`.

- [ ] **Step 7: Commit**

```bash
git add claude/marketplace/plugins/forgejo claude/marketplace/.claude-plugin/marketplace.json
git commit -m "feat: package forgejo skill as a marketplace plugin"
```

---

### Task 5: Add the GLOBAL.md pointer

**Files:**
- Modify: `agents/GLOBAL.md`

- [ ] **Step 1: Append a Forgejo section to `agents/GLOBAL.md`**

Add at the end of the file:

```markdown

## Forgejo (git.fiatcode.dev)

- Forge/CI ops on `git.fiatcode.dev` (PRs, reviews, issues, releases, CI status) → use the `forgejo` skill, which wraps the `tea` CLI. Auth is the libsecret PAT seeded into `tea`. GitHub repos still use `gh`.
```

- [ ] **Step 2: Verify the line landed**

Run: `grep -n "forgejo" agents/GLOBAL.md`
Expected: one match showing the pointer line under the new `## Forgejo` heading.

- [ ] **Step 3: Commit**

```bash
git add agents/GLOBAL.md
git commit -m "docs: point GLOBAL.md at the forgejo skill"
```

---

### Task 6: Field-trial verification

No new files. This is the real "test": confirm the skill works end-to-end against `git.fiatcode.dev`. Run from inside any cloned fiatcode repo (e.g. `peekseq`, `ci-images`).

- [ ] **Step 1: Confirm/seed the tea login**

Run:
```bash
tea logins | grep -q git.fiatcode.dev && echo "already logged in" || \
  { PAT=$(printf 'protocol=https\nhost=git.fiatcode.dev\n\n' | git credential fill | sed -n 's/^password=//p'); \
    tea login add --name fiatcode --url https://git.fiatcode.dev --token "$PAT"; }
```
Expected: `already logged in`, or a successful `tea login add`.

- [ ] **Step 2: Verify read access works**

Run (from inside a cloned fiatcode repo): `tea pr --output json | head -c 200; echo`
Expected: JSON array (possibly `[]` if no open PRs) — not an auth/connection error.

- [ ] **Step 3: Verify the guard logic**

Run (from inside a github.com-remote repo): `git remote get-url origin`
Confirm: host is `github.com` → the skill should defer to `gh`. (Manual reasoning check, no command needed beyond confirming the host.)

- [ ] **Step 4: Mark stable after field use**

After 2–3 clean real uses (open a PR, read a PR with CI/reviews, merge), consider the skill stable. Only then revisit the description if a real miss-trigger shows up.

---

## Follow-ups (after merge)

- Flip the original `[[2026_06_09]]` Logseq TODO to DONE, noting it was reframed from a migration toolbelt to this daily-driver scope (migration ops intentionally dropped, not forgotten). Use the `journal-update` / `find-todo` skills.
- Log the shipped skill via `journal-update`.
