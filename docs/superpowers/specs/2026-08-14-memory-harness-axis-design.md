# AI Memory Harness Axis — Design

**Date:** 2026-08-14
**Status:** Approved (design); pending implementation plan
**Driver:** Claude-Code-only memories are injected into pi sessions, where they
are noise at best and false instructions at worst.

## 1. Context & motivation

The weft AI memory hub (`$WEFT_GRAPH/pages/AI Memory.md`) is injected at
session start by two peer implementations of one slicing contract:
`shared/hooks/load-ai-memory.sh` (awk, serving Claude Code through
`claude-session-start.sh`) and `pi/extensions/ai-memory.ts` (serving pi). Both
emit the page intro, the `## Global` section, and the one `## [[Project]]`
section matching the current repository.

The hub therefore has exactly one axis: project. Harness is a second axis of
the same shape, and it is missing. So facts that are true only inside one
harness have nowhere to live except `## Global`, whose own heading claims it
applies "everywhere, every tool".

Four bullets are currently misfiled that way:

| Hub line | Fact | Why it is harness-bound |
|---|---|---|
| `:8` | use the `pr-review-toolkit` plugin (`/review-pr`), not `/code-review` | those slash commands exist in one harness only |
| `:14` | a dispatched subagent's shell does not inherit cwd | behaviour of one harness's subagent implementation |
| `:32` | `sandbox.excludedCommands` matching rules in `~/.claude/settings.json` | a setting in one harness's config file |
| `:33` | the `find` shim is bfs 4.1.1, not GNU findutils | a binary bundled by one harness |

Four of thirty-one Global bullets is small. The trend is what matters: `:32`
and `:33` are the two most recent additions, both attributed `via [[Claude]]`,
and the rate is one-directional. In a pi session `:32` and `:33` are dead
weight, and `:8` is worse — it directs the agent at a plugin that is not
installed.

The value of these bullets is entirely pre-emptive. They exist so a silent
failure is not re-learned. Moving them to the `recall-memory` on-demand path
would defeat that: a memory you must already suspect before retrieving it does
not warn you. Hence an axis, not a relocation.

## 2. Goals / Non-goals

**Goals**

- Add a harness axis to the hub format and to both peer implementations.
- Keep the axis flat — three independent scopes, no project-by-harness
  cross product.
- Migrate the four misfiled bullets; reword five more that only *name* a
  harness-local tool while describing a portable practice.
- Teach `memory-update`, `memory-gc`, and `recall-memory` about the new scope.
- Preserve the "degrade, never break" contract on every new path.

**Non-goals**

- `shared/agents/GLOBAL.md`. It has the same disease and a worse case of it
  (see section 10), but it is symlinked whole rather than sliced, so it needs a
  different mechanism and its own design.
- A project-by-harness intersection scope. No such memory exists today; see
  section 3.4.
- A Codex adapter. The argument added here makes one cheap to add later, but
  no adapter is written now.
- Any change to project-key derivation, the git worktree/submodule rules, or
  the `WEFT_PROJECT` escape hatch.

## 3. Hub format and matching

### 3.1 Section syntax

Harness sections are ordinary `##` headings carrying a `Harness:` prefix and a
wiki-link:

```markdown
## Harness: [[Claude]]
## Harness: [[pi]]
```

Both `pages/Claude.md` and `pages/pi.md` already exist in the graph, so the
links resolve and the hub earns a backlink on each.

Placement: immediately after the `## Global` section and before the first
`## [[Project]]` section. Placement is a readability and insertion-point
convention only — the slicer is order-independent.

### 3.2 Harness keys

Lowercase, matching the graph page names: `claude`, `pi`, and `codex` when
that adapter lands.

### 3.3 Matching rule

Both implementations already share `norm()` — lowercase, strip every
non-alphanumeric character. The rule reuses it with no new parsing:

    a section matches the harness key when
        norm(harnessKey) is non-empty
        and norm(sectionName) == "harness" + norm(harnessKey)

So `Harness: [[Claude]]` normalises to `harnessclaude`; the key `claude`
builds `harness` + `claude`. Match.

The prefix is load-bearing, not decorative. `norm("Harness: Claude")` can
never equal `norm("claude")`, so a repository directory named `claude` — and
`ai-stack/claude/` is one — cannot pull the Claude *harness* section by
mistake. The two axes are mutually non-colliding as a property of the naming
scheme, with no explicit collision check anywhere in either implementation.
The only defeat is a project literally named "Harness Claude", which is
accepted.

Guarding on the **normalised** key rather than the raw one is deliberate.
`norm()` strips whitespace along with everything else, so a blank or
whitespace-only harness argument normalises to `""`, fails the non-empty
guard, and matches nothing — identically on both sides. Without that, a
whitespace-only key would survive a raw `!= ""` test and then match a section
named `## Harness:`. This is why the harness key needs no `trim_ws` treatment,
unlike `WEFT_PROJECT` (whose trim exists to serve an emptiness test that gates
git derivation) and `WEFT_GRAPH` (whose trim exists to build a path).

### 3.4 Flat, not crossed

Three independent scopes: Global (everywhere), `## [[Project]]` (this
repository, any harness), `## Harness: X` (this harness, any repository). The
intersection — "in harness X, when working on project Y" — is not
expressible.

No such memory exists in the hub today: `## [[Fruit Tracker]]`,
`## [[Server Stack]]`, `## [[weft]]` and the rest are about repositories,
ledgers, containers and libraries, never about tools. If one ever appears it
goes in the project section with an inline qualifier until there are enough to
justify structure.

## 4. Slicing contract

Emit becomes three independent tests:

    emit = isGlobal(name)
        || (nkey      != "" && nname == nkey)
        || (nharness  != "" && nname == "harness" + nharness)

`isGlobal` is unchanged (heading name cut at the first em-dash must normalise
to exactly `global`). The page intro before the first heading still always
emits.

### 4.1 `pi/extensions/ai-memory.ts`

- `sliceHubForProject(content, key)` → `sliceHub(content, projectKey,
  harnessKey)`. The rename is honest: it no longer slices for project alone.
- `memoryBlock(env, cwd)` → `memoryBlock(env, cwd, harness)`. A third
  parameter rather than a module constant, so the own-side suite and the
  parity suite can drive the axis directly.
- A `HARNESS` constant holding `"pi"`, exported for assertion; only the
  default export supplies it to `memoryBlock`.

`sliceHubForProject` and the two-argument `memoryBlock` are both imported by
name in the test suites, so the rename and the signature change are breaking
edits that must land together with their call sites in
`tests/ai-memory.test.mjs` and `tests/memory-injector-parity.test.mjs`.

### 4.2 `shared/hooks/load-ai-memory.sh`

- Reads the harness key from `$1`. No environment variable, no derivation.
- Passes it to awk as `-v harness="$harness"`, alongside the existing
  `-v key="$key"`. This inherits awk's `-v` backslash-escape processing, the
  same exposure the existing `key` already carries; harness keys are literal
  lowercase words, so nothing changes in practice.
- Called with no argument, it emits no harness section and is otherwise
  unchanged. This keeps it honest as the harness-neutral loader its own file
  header claims to be, and keeps a future Codex adapter a one-word change.

Both files carry paired comments declaring the other the peer that must stay
in step. Those comments must be extended to cover the harness axis, not just
left pointing at the project axis.

## 5. Adapter plumbing

`shared/hooks/claude-session-start.sh:9` becomes:

```sh
CONTENT=$("$DIR/load-ai-memory.sh" claude)
```

`pi/extensions/ai-memory.ts`'s default export passes `HARNESS`.

No packaging work. `claude/marketplace/plugins/weft/hooks/*.sh` are symlinks
into `shared/hooks/`, so the marketplace copy follows automatically. No
`scripts/ai-stack` change is expected; verify rather than assume.

`README.md` describes the memory layer in three places — line 59 (doctrine
versus memory), line 83 (the SessionStart adapter wrapping "the harness-neutral
`shared/hooks/load-ai-memory.sh` output"), and lines 179–180 (the pi
extension). All three now understate the contract: the loader takes a harness
argument, and the injected baseline is sliced on two axes rather than one.
Update the prose in the same change.

## 6. Hub content migration

### 6.1 The deciding rule

> **Move** the bullet when the fact is *about the tool*.
> **Reword** the bullet when the *practice* travels and only the name is
> local.

This rule is also the scope rule `memory-update` gains in section 7.

### 6.2 Move to `## Harness: [[Claude]]`

`:8`, `:14`, `:32`, `:33` — the four from section 1.

`:14` is the one judgment call. pi loads a subagents package, so the cwd trap
may repeat there, and moving the bullet costs pi a warning that might apply.
It moves anyway: it was verified against one harness's subagent implementation
specifically, and a memory that overstates its own scope is the failure this
whole design exists to correct. Re-learn it for pi on evidence, not by
assumption.

### 6.3 Reword, keep in `## Global`

- `:5` — names `AskUserQuestion`. `pi/settings.example.json` loads
  `@juicesharp/rpiv-ask-user-question`, so the practice genuinely travels.
  Name the practice generically; keep the tool as a parenthetical example.
- `:19` — keeps `.claude/projects/**/memory/*.md` as an illustration, but
  generalises to any harness-native memory file.
- `:12`, `:13`, `:22` — these name the `subagent-driven-development` skill.
  `shared/skills/` ships nine `flow-*` skills but no
  `flow-subagent-driven-development`, so the *skill name* is harness-local
  while the *practice* (delegate implementation, review it twice, scale
  ceremony to diff size) is portable and pi has subagents to run it with.
  Reword to the practice. Do not move.

### 6.4 Sequencing

The hub is user data in the weft graph, not a file in `ai-stack`. It needs no
lockstep migration: a hub with no harness sections matches nothing and emits
nothing, exactly as today. Code lands first; the content migration follows as
a separate act. There is no flag day and no window in which either half is
broken by the other's absence.

## 7. Skill updates

All three live in `shared/skills/` and are subject to
`tests/skills-content-guard.test.mjs`, whose `FORBIDDEN` list includes the
literal string `Claude Code`. **The new prose must not contain that phrase.**
A bare `[[Claude]]` is fine; so is `pi`. Describe the axis as "the harness you
are running in" and let the agent supply its own name.

- **`memory-update`** — gains the third scope, the section 6.1 rule for
  choosing between move and reword, the `## Harness: [[Name]]` heading form,
  and the insertion point from section 3.1 (after Global, before the first
  project section; create the section when absent).
- **`memory-gc`** — gains a Global audit for facts that are really
  harness-bound, plus the doctrine-promotion check: a Global bullet that has
  hardened into stable always-apply doctrine belongs in `GLOBAL.md`, per the
  promotion path already documented at `README.md:59` and currently
  unenforced. Both are proposals under the skill's existing per-bullet consent
  model — never silent edits.
- **`recall-memory`** — learns that harness sections exist and are addressable,
  so it can pull *another* harness's section on demand.

## 8. Testing

Test-first per `GLOBAL.md`: each behaviour gets a failing test before its
implementation.

**`tests/ai-memory.test.mjs`** and **`tests/load-ai-memory.test.sh`** — each
side, independently:

1. matching harness section is emitted;
2. non-matching harness section is suppressed;
3. absent key (no `$1` / empty string) emits no harness section;
4. whitespace-only key behaves as absent;
5. a project key of `claude` does **not** pull `## Harness: [[Claude]]`;
6. a harness key of `claude` does **not** pull a `## [[Claude]]` project
   section;
7. Global and project behaviour are unchanged by the new parameter.

**`tests/memory-injector-parity.test.mjs`** — the highest-value file here, and
the one that stops the two peers drifting green apart. Its raw, never-trimmed,
byte-for-byte comparison must be extended across the new axis, covering at
minimum cases 3, 4 and 5 above on both sides simultaneously. Its
`{ memoryBlock, projectKey }` import needs the new `memoryBlock` signature.

**`tests/skills-content-guard.test.mjs`** — must stay green across the three
SKILL.md edits. This is a constraint on the prose, not a test to change.

**`tests/install.test.sh`** — no current reference to `claude-session-start.sh`
or `load-ai-memory.sh` was found, so no change is expected. Verify; do not
assume.

**Assertion style.** Per a memory recorded against `[[AI Stack]]`: a
required-phrase test over hard-wrapped prose asserts the wrap, not the phrase,
and fails silently when the text is re-flowed. Any content assertion added
here matches against whitespace-collapsed text, or uses a phrase short enough
to survive a manual re-wrap.

## 9. Risks

- **Peer drift.** Two implementations, one contract. Mitigated by extending
  the parity suite in the same change, not after it — an implementation task
  is not done until parity covers its behaviour.
- **A wrong harness key silently starves a session.** A typo in the argument
  matches no section and emits nothing, which looks exactly like having no
  harness memory. Mitigated structurally: the key appears in exactly one place
  per adapter, and both are covered by tests. This is also the reason
  section 4.2 rejects an environment override — an exported `WEFT_HARNESS`
  would add a second, invisible place for the value to be wrong.
- **Prose-guard breakage.** The three skill edits are the likeliest source of
  a red build, from the forbidden `Claude Code` literal. Mitigated by the
  explicit instruction in section 7.

## 10. Follow-up — RETRACTED 2026-08-14, no work needed

**This section originally claimed `shared/agents/GLOBAL.md` had the same
harness-mixing problem, on the grounds that its Context7 MCP section instructs
pi to call tools it has no server for. That claim was false and is withdrawn.**

pi does have Context7. `~/.pi/agent/mcp.json` declares an
`@upstash/context7-mcp` server, `pi-mcp-adapter` is in the live
`~/.pi/agent/settings.json` packages, and `~/.pi/agent/mcp-cache.json` (written
2026-08-06) holds the connected tools under exactly the names the doctrine uses —
`resolve-library-id` and `query-docs`. The section is correct in both harnesses.

The error was reading `pi/settings.example.json`, seeing no MCP servers, and
treating a shipped template as the live configuration. It is neither live nor
current — pi's MCP servers live in a separate `mcp.json`, and the example was a
month stale. `docs/superpowers/specs/2026-06-28-ai-stack-pi-adapter-design.md:42`
was cited in support, but it records a decision from June, before pi had MCP
support at all.

A section-by-section pass then found nothing else harness-specific in the file:
Communication names both harnesses' prompt tools, Forgejo points at a skill in
`shared/skills/` that reaches both, and everything else is practice-level. So
`GLOBAL.md` is already what it claims to be, and no split is warranted.

There is a structural reason to expect that holds. Doctrine is by definition
rules the user follows on every machine; a rule true in only one harness fails
that definition and is a fact about a tool, which is what the hub's
`## Harness: [[Name]]` sections exist for. Pressure that would force a
`GLOBAL.md` split tends to resolve into a hub memory instead.

Recorded rather than deleted, so a future session does not rediscover the
retracted claim from the git history and act on it.
