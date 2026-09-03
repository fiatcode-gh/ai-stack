---
name: forgejo
description: Daily-driver for the self-hosted Forgejo at git.fiatcode.dev — the gh-equivalent for forge work, wrapping the `tea` CLI. Covers the everyday PR loop (open, read with CI + reviews, checkout, record an approve/reject the user already decided, merge), issues, review comments, releases, and "what needs my attention". Trigger whenever the user wants to open/read/merge a PR, fetch CI status, list notifications, or file an issue on a git.fiatcode.dev repo — phrasings include "open a PR", "merge this PR", "is CI green", "what needs my attention on Forgejo", "file an issue". Do NOT trigger when the repo's git remote is github.com — that stays `gh`'s job; this skill is Forgejo-only. Not for forming a review verdict (flow-reviewing-prs), not for triaging feedback on the user's own PR (flow-receiving-pr-reviews), and not for repo/org admin or CI secrets (migration one-offs).
---

# Forgejo — daily driver (`gh`-equivalent for git.fiatcode.dev)

Wraps the `tea` CLI so forge work on the self-hosted Forgejo at
`git.fiatcode.dev` feels like `gh` does on GitHub.

## First, the guard

This skill is **Forgejo-only**. Before doing anything, confirm the repo's
remote points at `git.fiatcode.dev`:

```bash
git remote get-url origin
```

- Host is `git.fiatcode.dev` → proceed with `tea`.
- Host is `github.com` → **stop**, use `gh` instead. This skill does not apply.
- No remote / different host → ask the user which instance they mean, or use
  `tea --repo <owner>/<repo>` explicitly.

This skill is the mechanics layer. Forming a review verdict on a pull
request is `flow-reviewing-prs`; triaging review feedback on the user's own
pull request is `flow-receiving-pr-reviews`. `tea pr approve` / `reject`
run here only when the user has already decided the verdict.

## Setup (one-time)

`tea` keeps its own config (`~/.config/tea/config.yml`) and needs a **dedicated
API token**. The git-push credential in libsecret is scoped for push only —
`tea login add` rejects it with `token does not have ... [read:user]`. So this
uses its own token, not the push cred.

One-time: create a token in Forgejo → Settings → Applications with scopes
`read:user`, `read/write:repository`, `read/write:issue`, and
`read/write:notification`, then register it:

```bash
tea logins | grep -q git.fiatcode.dev || \
  tea login add --name fiatcode --url https://git.fiatcode.dev --token <TOKEN>
```

If `tea logins` already lists `git.fiatcode.dev`, setup is done — don't
re-register. After registering, `tea` discovers the right login from each repo's
git remote (`--remote`), so inside a cloned `git.fiatcode.dev` repo the commands
below "just work".

## The everyday loop (`gh` → `tea`)

| Intent | `gh` | `tea` |
|---|---|---|
| What needs my attention | `gh pr status` | `tea notifications --mine` |
| Open a PR off my branch | `gh pr create` | `tea pr create` |
| Read a PR (CI + reviews) | `gh pr view` / `checks` | `tea pr <n>` |
| Check out a PR locally | `gh pr checkout` | `tea pr co <n>` |
| Record a decided verdict | `gh pr review` | `tea pr approve` / `reject` / `review` |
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
