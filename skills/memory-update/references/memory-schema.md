# AI Memory — hub schema

Shared by `memory-update` (writes) and `recall-memory` (reads). The store is a
single weft page, `~/Documents/fiat-codex/pages/AI Memory.md`. This is
**agent-facing memory** — what an AI tool should recall to serve the user
better — kept separate from the human-facing journal/knowledge pages that
`journal-update` writes.

## Bullet shape

Each memory is one top-level bullet with plaintext block properties:

```
- prefers fvm-prefixed flutter/dart commands when .fvmrc present
  type:: feedback
  scope:: global
  source:: [[Fruit Tracker]]
  created:: [[2026_06_08]]
```

- The bullet text **is** the memory — one line, the user's terse register
  (see `references/voice.md`).
- `type::` — one of:
  - `preference` — who the user is / how they like things (tools, defaults).
  - `feedback` — how the agent should work (corrections, confirmed approaches).
  - `project` — ongoing work, goals, constraints not derivable from the repo.
  - `reference` — pointer to an external resource (URL, dashboard, ticket).
- `scope::` — `global`, or a `[[Project]]` wiki-link. Controls recall filtering:
  a `global` memory applies everywhere; a project-scoped one is only loaded when
  working on that project.
- `source::` — provenance: a `[[Project]]` wiki-link, a session note, or
  `migration` for facts imported from Claude Code native memory. Distinct from
  `scope::` — a `global` preference can still record where it was learned.
- `created::` — `[[yyyy_MM_dd]]` date page, pinned to WIB (see conventions).

## Plaintext-first — the recall path never needs weft

Block properties are literal text in the `.md` file. Any tool, `grep`, or `cat`
reads them directly — no graph engine required. `{{query …}}` blocks are a
Logseq-era rendering affordance (weft doesn't evaluate them) and must **never**
be part of the agent's recall path.
The hub may carry one or two as a human-browsing affordance; the agent ignores
them.

## Promotion — earn your page

A memory stays a bullet on the hub. It graduates to its own
`[[AI Memory/<slug>]]` namespaced page only when it grows past one line with
durable sub-detail worth its own node — same earned-promotion rule the journal
follows. On promotion, the hub bullet becomes a one-line pointer:
`- see [[AI Memory/<slug>]]` keeping its properties.

## Substance bar — what is a memory

A memory must be **durable** (true beyond this session), **general** (applies to
future work, not a one-off), and **new** (not already on the hub — update in
place instead of duplicating). "use port 8081 here" is not a memory;
"defaults services to the 8080–8090 range" is.
