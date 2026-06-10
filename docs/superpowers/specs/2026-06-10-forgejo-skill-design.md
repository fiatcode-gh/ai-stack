# Forgejo daily-driver skill (`gh`-equivalent for git.fiatcode.dev) — design

**Date:** 2026-06-10
**Status:** approved (brainstorming) → ready for implementation plan

## Goal

A `gh`-equivalent daily-driver for the self-hosted Forgejo at
`git.fiatcode.dev`: the everyday forge loop — open a PR off the current branch,
read a PR (CI status + reviews in one view), check it out, review/approve, and
merge — plus issues and releases. The agent should reach for this as naturally
as it reaches for `gh` on GitHub repos.

**Driver:** the original TODO (`[[2026_06_09]]`) was written mid-migration and
scoped a *migration toolbelt* (enable Actions unit, list/verify secret names,
watch runs to completion). Three of those four ops were one-offs that won't
recur. The real, recurring need is the daily forge workflow — which is what this
skill targets instead.

## Key decisions

### 1. Skill, not MCP

The value here is **knowledge, not type-safety or a process**. Every operation
is a thin wrapper over an existing CLI. An MCP server adds a process to run,
package, configure, and keep alive for a single-user self-hosted forge — cost
without payoff. A skill carries the knowledge (verb mapping, auth setup,
conventions, gotchas) and loads only when the task calls for it. If it ever
needs to reach non-Claude tools, the skill's recipes become the MCP's reference
spec — so this is not throwaway work.

### 2. Wrap `tea`, don't hand-roll curl

`tea` is the official Gitea/Forgejo CLI and covers the daily-driver surface
directly. The skill teaches the agent to use `tea`; it does **not** reinvent the
REST API in curl recipes. Curl is demoted to a single fallback footnote for the
rare API-only operation `tea` doesn't expose. This is the DRY win — don't
re-implement a CLI that already exists and does it well.

### 3. Skill + one-line `GLOBAL.md` pointer

The bulk of the procedure lives in the skill (loaded on demand). A single
always-on line in `agents/GLOBAL.md` nudges invocation and removes the
"what if it doesn't trigger" failure mode:

> Forge/CI ops on `git.fiatcode.dev` → use the `forgejo` skill (auth via the
> libsecret PAT seeded into `tea`).

`GLOBAL.md` carries the *pointer*; the skill carries the *page*. Forge-API
procedure does not belong in always-on, universal, cross-harness doctrine.

## Architecture

### Packaging

A new `forgejo` plugin in the local `fiatcode` marketplace, mirroring the
`logseq` pattern, so sibling forge skills can be added later:

- `skills/forgejo/SKILL.md` — the skill (top-level, canonical)
- `skills/forgejo/references/` — detail files (see below)
- `claude/marketplace/plugins/forgejo/.claude-plugin/plugin.json`
- `claude/marketplace/plugins/forgejo/skills/forgejo` → symlink to
  `../../../../../skills/forgejo` (same symlink pattern as the logseq plugin)
- New entry in `claude/marketplace/.claude-plugin/marketplace.json`
  (category: `developer-tools` or similar)
- One-line pointer appended to `agents/GLOBAL.md`

### Skill structure

`SKILL.md` stays lean — the workflow spine, the auth setup recipe, the
`gh`→`tea` map, and the do/don't-trigger guards. Detail goes to references:

- `references/tea-cookbook.md` — concrete `tea` invocations per intent
  (flags, `--output json` for scripting, `--remote` discovery)
- `references/curl-fallback.md` — the API-only footnote (e.g. `PATCH
  has_actions` to toggle the Actions unit; `/actions/tasks` polling for a
  `gh run watch` equivalent), using the libsecret PAT via `git credential fill`

### Auth / setup model

**Field-trial finding (2026-06-10):** the original plan to reuse the libsecret
push credential does **not** work for `tea` — that token is push-scoped, and
`tea login add` rejects it (`token does not have ... [read:user]`). It works for
the repository-scoped curl fallback ops (which is why the migration's curl calls
succeeded), but not for `tea`'s `/user` validation or the PR/issue/notification
loop. So `tea` uses a **dedicated token**, not the push cred.

One-time setup: create a token in Forgejo → Settings → Applications with scopes
`read:user`, `read/write:repository`, `read/write:issue`,
`read/write:notification`, then register it once:

```
tea login add --name fiatcode --url https://git.fiatcode.dev --token <TOKEN>
```

After registering, `tea` is self-sufficient (token in `~/.config/tea/config.yml`)
and discovers the right login from each repo's git remote via `--remote` — so
inside a cloned `git.fiatcode.dev` repo, `tea pr` just works. The curl fallback
keeps using the libsecret push cred, since its ops are repository-scoped.

## Scope

### Core — the everyday loop

| Intent | `gh` | `tea` |
|---|---|---|
| What needs my attention | `gh pr status` | `tea notifications` + `tea pr --output json` |
| Open a PR off my branch | `gh pr create` | `tea pr create` |
| Read a PR (CI + reviews) | `gh pr view` / `checks` | `tea pr 42` |
| Check out a PR locally | `gh pr checkout` | `tea pr co 42` |
| Review / approve / reject | `gh pr review` | `tea pr approve` / `reject` / `review` |
| Merge | `gh pr merge --squash` | `tea pr merge 42 -s squash` |

### Occasional — recipes, not headlines

- Issues — `tea issue` list/view/create/close
- Review comments — `tea pr review-comments` / `resolve`
- Releases — `tea release create` (tag-driven, e.g. signed AABs)

### Out of scope (YAGNI — migration/admin one-offs)

- Enable Actions unit (`PATCH has_actions`), list/set secrets — demoted to the
  curl-fallback footnote, not features
- Repo/org create/delete, settings admin — out entirely

## Triggering

The description must fire on concrete Forgejo daily cues — "open a PR on
Forgejo", "merge this PR", "check the review / CI on my PR", "what needs my
attention on git.fiatcode.dev", "create an issue" — **scoped to
`git.fiatcode.dev`**.

**Critical guard:** do **not** trigger when the repo's remote is `github.com` —
that stays `gh`'s job. The skill should check the remote host and defer to `gh`
for GitHub repos. (Memory note: "receive the review on our PR" = retrieve
reviews via `gh` for GitHub; this skill is the Forgejo counterpart.)

## Error handling / edge cases

- **`tea` not installed** — detect and tell the user how to install (single Go
  binary / package), don't fail silently.
- **Not logged in** — run the one-time seed recipe above.
- **Not inside a repo / no Forgejo remote** — `tea` needs `--repo` or a remote;
  surface a clear message rather than a raw `tea` error.
- **GitHub remote** — defer to `gh` (see trigger guard).
- **CI run-watching gap** — `tea`'s standalone run/`gh run watch` equivalent is
  historically thin; `tea pr 42` surfaces per-PR CI status, which covers the
  daily "is my PR green" need. Live run-watching falls to the curl fallback
  (`/actions/tasks`) only if explicitly needed.

## Testing / rollout

Per working-style preference: light vibe-check + real field-trials over a full
eval harness. Verify `tea` coverage against this scope during the build, ship,
then mark stable after 2–3 clean field uses on real `git.fiatcode.dev` repos.
Defer description-optimization until a real miss-trigger is observed.

## Follow-ups

- Mark the original `[[2026_06_09]]` TODO done once shipped (it's superseded by
  this narrower, daily-focused scope — note the reframe so the migration ops
  aren't mistaken for dropped work).
