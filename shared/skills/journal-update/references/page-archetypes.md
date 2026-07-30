# Page archetypes

Read this when you're about to create a new page or extend an existing one and want a concrete template to anchor on. All examples are real shapes drawn from the user's graph.

## House style — sections are `##` headings

Pages are document-shaped: a **bare lead paragraph** (the identity line — no `- ` bullet), then sections as **bare `## ` headings** with their content as bullets underneath. `##` is the top level (the filename is the title); sub-sections are `###`. Do **not** use the retired Logseq shapes — a `- Section` bullet whose children are the section, or a bulleted `- ## X` heading. Full rules in `conventions.md` ("Headings").

## File naming

- File lives at `pages/<Page Name>.md` — spaces preserved in the filename, exactly matching the wiki-link target.
- `:file/name-format :triple-lowbar` in `logseq/config.edn` — weft encodes special chars with triple underscores in the filename (the convention adapted from Logseq), but plain spaces and ASCII names stay verbatim. Match the convention by writing the filename with spaces (`Server Stack.md`, not `Server_Stack.md`).
- **Casing:** default to *Title Case* (`Server Stack`, `Logseq Sync Using Git`, `Update Git Submodule`). Use lowercase / kebab / PascalCase only when the thing has its own canonical name — `fiatcode`, `OpenClaw`, `py-faceblur`. The graph leans Title Case by a wide margin.
- If the page name contains a slash or other path-unsafe character, check existing pages first to see how the user handled it.

## Tag prefix

Every new page — except top-level projects — opens its lead paragraph with a tag wiki-link. This lets the graph's index pages auto-populate via weft's backlink index: anything mentioning `[[Service]]` appears on `Service.md`, anything with `[[How-to]]` on `How-to.md`, and so on.

| Tag | When to use | Lead pattern |
|---|---|---|
| `[[Tool]]` | Programs, languages, frameworks, CLIs | `[[Tool]] — <one-line role>. Upstream: [<repo>](<url>)` |
| `[[Service]]` | Self-hosted services in [[Server Stack]] | `[[Service]] in [[Server Stack]] — <role>. Upstream: [<repo>](<url>)` |
| `[[Concept]]` | Domain ideas, architectural patterns | `[[Concept]] — <one-line definition>` |
| `[[Pattern]]` | Recurring gotchas, debugging heuristics, architectural shapes | `[[Pattern]] — *when it bites:* <trigger>` |
| `[[How-to]]` | Procedural notes worth replaying | `[[How-to]] <verb> <topic>` |

**Don't tag top-level projects** like `[[Fruit Tracker]]`, `[[OpenClaw]]`, `[[Server Stack]]` — they're roots and don't belong in a category index. Sub-modules of a project lead with `Module of [[Parent]] — <role>` instead of a tag.

**Don't tag glossary stubs or evaluation pages** unless they fit one of the tags above naturally. Example: `Hermes Agent.md` is an Evaluation page that happens to also be a tool, so `[[Tool]]` is fair; `Fedora Kinoite.md` is a stub redirect with no clear tag — leave it untagged.

## Archetype 1 — Project / Service

For a deployed service, a product, or a major piece of infrastructure. The lead paragraph anchors what it is and where; `##` sections fan out into operational detail.

```markdown
<Short identity line>. Upstream: [<repo-name>](<url>)

## Overview
- <one-line value prop>
- <key architectural fact>
- <trust/security model in one phrase>

## Configuration
- <runtime config knob>: <value> (<reason if non-obvious>)
- <auth/network config>: <value>
- <image/version pinning policy>

## State layout
- all under `<path>/`, UID <n>, <mode>
- `data/` — <what's in it>
- `workspace/` — <what's in it>

## Gotchas worth remembering
- <pitfall that bit the user once, with the underlying reason>
- <quirk that looks like a bug but isn't, with the cosmetic-vs-real verdict>

## See also
- [[Related Page]], [[Another Related Page]]
```

Reference: `pages/OpenClaw.md`, `pages/Server Stack.md`.

Tone notes for this archetype:
- The "Gotchas worth remembering" section is high-value — it captures hard-won truths, not common knowledge. Each entry should be a sentence that would have saved hours if known earlier.
- Configuration items are stated as facts, not instructions ("Auth mode: `trusted-proxy`", not "set auth mode to trusted-proxy").
- "See also" is for sibling concepts, not every page that happens to be tangentially related.

## Archetype 2 — How-to

For a procedure the user wants to run again. Always mention `[[How-to]]` in the lead so the index page picks it up.

```markdown
[[How-to]] <verb> <topic> using [<Tool>](<url>)

## <Stage 1 name>
- <step description in prose>
- <sub-step label>:
  ```<language>
  <code or commands>
  ```

## <Stage 2 name>
- <step description>
  ```<language>
  <code>
  ```

## Verification
```bash
<how to confirm it worked>
```
```

Reference: `pages/Logseq Sync Using Git.md`, `pages/Tailscale Exit Node Setup.md`, `pages/Dotfiles Management with Bare Git Repo.md`, `pages/Update Git Submodule.md`.

Tone notes:
- Stages are `## ` headings; a within-step emphasis can still use `**bold**` inline.
- Code blocks are fenced with the language tag (` ```bash `, ` ```fish `). Tag accurately — the user's fish vs bash distinction is intentional.
- For multi-platform how-tos (Linux + Android, etc.), use one `## ` stage per platform.
- Short how-tos can drop the stage headings entirely and just be a bulleted list of commands under the lead — see `Update Git Submodule.md`.

## Archetype 3 — Evaluation / comparison

For a tool that was considered and accepted or rejected. The shape captures the decision and the reasoning so it's not re-litigated later.

```markdown
<Identity line>. Upstream: [<repo>](<url>)

Evaluated for [[<Context Page>]] in <Month Year>, <accepted | declined> in favor of [[<Winning Alternative>]].

## Why <declined | accepted>
- <reason 1>
- <reason 2>
- <reason 3>

## What [[<Winning Alternative>]] does better for this stack
- <contrast point 1>
- <contrast point 2>
```

Reference: `pages/Hermes Agent.md`.

Tone notes:
- The reasons should be specific and falsifiable, not "didn't fit our needs". The example page calls out `network_mode: host`, unauthenticated dashboard, third-party UI wrapper — concrete grounds.
- Cross-link the winner heavily. The evaluation page exists partly so future-you doesn't reconsider a rejected option.

## Archetype 4 — Glossary / stub

A one-or-two-line landing that points at a fuller page. Useful when the term is worth being a wiki-link target but the substance lives elsewhere. No headings — just bare lines.

```markdown
<One-line definition>. See [[Canonical Page]].
```

Reference: `pages/Fedora Kinoite.md`, `pages/fiatcode.md`.

Use this when you've name-checked a concept that deserves a node but the detail belongs in another existing page. Don't pad it — one or two lines is fine.

## Archetype 5 — Capture / inbox-style

For loose ideas, exploration links, and "I should look at this later" items. The graph has `Inbox.md` as the canonical capture surface.

```markdown
## Explorations
- [<title>](<url>): <one-line note>
- <URL alone if nothing to add>

## Ideas
- LATER <thing to do someday>
  - <supporting context, if any>
```

Reference: `pages/Inbox.md`.

Use this when the user is dumping research or speculative work — don't create a new page for unstructured exploration; extend `Inbox.md` instead.

## Archetype 6 — Person / Collaborator

For a recurring person — a teammate, reviewer, client contact — who's earned a node by appearing across multiple entries. The page captures *who they are relative to the user's work* and the *working relationship*, not biography.

```markdown
<Role> on [[Project]] — <one-line identity: what they do, which repos/areas>

## Working model
- <how the collaboration runs — review seam, ownership split, handoff shape>
- <what they own>
- <what the user owns that touches them>

## Review catches worth remembering
- <a specific catch/decision, with the underlying reason and a [[date]] backlink>

## See also
- [[Project]], [[Related Page]]
```

Reference: `pages/Jimmy.md`.

Tone notes:
- **No tag prefix.** People aren't a category index in the graph — leave them untagged, same rule as top-level projects.
- **Casing:** the page name is the person's name as the user writes it (`Jimmy`), filename `pages/<Name>.md`.
- Identity is *relative to the user's work* — "fellow dev on the RBAC epic", not a résumé. If you don't know something, don't invent it.
- The "Review catches" section is optional and held to the same bar as a journal `lesson:` — specific, surprising, with a backlink to the sighting. Drop it entirely for a lean identity page; never pad it.
- Distill from the user's existing journal language about the person — voice is pre-calibrated and the facts are pre-validated. Don't fabricate interactions to fill the page.

## Picking an archetype

| Signal in the work | Likely archetype |
|---|---|
| Service was deployed, configured, hardened | Project/Service |
| User wants to repeat this procedure later | How-to |
| Tool was tested and a verdict reached | Evaluation/comparison |
| Concept needs to be a wiki-link target but is shallow | Glossary/stub |
| Ideas, links, "look at later" | Capture (extend `Inbox.md`) |
| A recurring teammate/reviewer/contact earns a node | Person/Collaborator |

If the work doesn't cleanly fit any archetype, don't force one — just write the journal bullet and let the user decide if it needs a page next time it comes up.
