# provider-aware model ladder — subagent dispatch that follows the active provider

**Date:** 2026-07-28
**Status:** Approved, not yet implemented
**Location:** `pi/extensions/model-ladder.ts`, `pi/agents/Explore.md`,
`tests/model-ladder.test.mjs`, `tests/run.sh`, `pi/settings.example.json`,
`pi/README.md`

## Goal

`model-ladder.ts` injects a capability-ranked model catalog into the system
prompt every turn, and superpowers' subagent-driven-development reads that
catalog to pick a `model:` per dispatch. The catalog currently hardcodes two
MiniMax models. `agents/Explore.md` separately pins `minimax/MiniMax-M2.7`.

Since the harness moved to `defaultProvider: "zai"` / `defaultModel: "glm-5.2"`,
the main loop runs GLM while every subagent dispatches to MiniMax. Both
providers are authenticated, so nothing errors — the stack silently splits
across two providers and two bills. This is the "Known mismatch" note currently
carried in `pi/README.md`; that note is removed as part of this work.

Make subagent dispatch follow the active provider:

- on a `minimax` model → the MiniMax catalog, exactly as today;
- on a `zai` model → a GLM catalog;
- on any other provider → **inject nothing at all**.

…and remove the last path by which a subagent can silently land on a provider
the session is not running on.

Scope is the ladder extension, the `Explore` agent definition, their tests, and
the docs/config that describe them. Non-goals: the statusline (already
provider-aware, merged as `4f0f91d`); `ai-memory.ts`; adding providers beyond
the two authenticated in `auth.json`; and the pre-existing
`tests/ai-memory.test.mjs` worktree failure (see Testing).

## Background

Everything in this section was verified against the installed sources, not
recalled. Line references are to
`~/.pi/agent/npm/node_modules/@tintinweb/pi-subagents/src/` and
`.../@earendil-works/pi-coding-agent/dist/` at the versions installed on
2026-07-28 (pi 0.82.1).

### Provider is available where the ladder needs it

`ExtensionHandler` is `(event: E, ctx: ExtensionContext) => …`
(`core/extensions/types.d.ts:845`), and `ExtensionContext.model` is
`Model<any> | undefined` (`:222`). `Model.provider` is a first-class
`ProviderId` field (`pi-ai/dist/types.d.ts:641`).

`before_agent_start` fires once per turn, so `ctx.model?.provider` read inside
that handler is the *live* provider — including after a mid-session `/model`
switch. Unlike the statusline, the ladder needs no `model_select` subscription
and no cached state: it re-derives its output every turn from an argument it is
handed.

### Why `agents/Explore.md` exists

The built-in `Explore` agent hardcodes `model: "anthropic/claude-haiku-4-5"`
(`default-agents.ts:40`). `auth.json` authenticates exactly two providers:
`minimax` and `zai`.

`resolveModel` (`model-resolver.ts`) matches only against **available** models —
those with auth configured. Exact match fails, fuzzy match fails, and step 3
(`:85-92`) retries the bare id across all providers, which are still only the
two authed ones. It falls through to step 4 and returns an error *string*.

At the dispatch site (`index.ts:1085-1092`), a config-specified model that
fails to resolve takes the `// config-specified: silent fallback to parent`
branch. So an un-overridden `Explore` runs on whatever the main loop runs —
`MiniMax-M3` before, `glm-5.2` now — to grep for symbols.

The override file was the cheapest way to force it down a tier. Its defect is
the reason for this spec: a frontmatter string can only ever be right for one
provider.

**Latent hazard worth recording:** OpenRouter's catalog carries
`anthropic/claude-haiku-4.5`, and `resolveModel` explicitly normalizes
dot-versus-dash version separators (`model-resolver.ts:41-43`). Haiku fails to
resolve today *only* because OpenRouter is not authenticated. Adding an
OpenRouter key would make the built-in `Explore` silently resolve onto a third
provider. The design below is immune to this, because it removes the built-in's
model rather than replacing it.

### The precedence rule that decides the design

`resolveAgentInvocationConfig` (`invocation-config.ts`):

```ts
modelInput:      agentConfig?.model ?? params.model,
modelFromParams: agentConfig?.model == null && params.model != null,
```

If the agent config carries a `model`, the dispatch-time `model:` parameter is
**discarded outright** — not merged, not preferred, ignored. Two consequences:

1. While the built-in's `anthropic/claude-haiku-4-5` is in force, passing
   `model:` on an `Explore` dispatch does nothing. Any design that relies on
   per-dispatch model selection for `Explore` *requires* an override file whose
   frontmatter omits `model:`.
2. When the model does come from params, `modelFromParams` is `true`, and an
   unresolvable value returns `textResult(resolved)` — the
   `"Model not found: … Available models: …"` string — as the **tool result**
   rather than silently falling back. A controller that names a bad model sees
   the real catalog and can retry.

So the override file survives, but its purpose inverts: it exists to *strip* the
built-in's broken pin, not to *install* a working one.

### Custom agents are whole-object replacements, reloaded per dispatch

`registerAgents` (`agent-types.ts:40-54`) seeds `DEFAULT_AGENTS` then overlays
user agents with `agents.set(name, config)` — whole-object replacement, no
field-level merge. Our `Explore.md` must therefore keep carrying the full
definition (description, tools, prompt body), and will drift from upstream as
tintinweb evolves the built-in. Accepted cost; recorded in `pi/README.md` so a
future package bump prompts a diff check.

`reloadCustomAgents()` is *"called on init and each Agent invocation"*
(`index.ts:316-320`), so agent definitions are re-read from disk on every
dispatch. Not required by the chosen design, but it is what made the rejected
alternative (an extension rendering the file per provider) technically viable,
and it is worth recording.

### The GLM tiers

From Z.ai's own documentation (`docs.z.ai/devpack/overview` and
`docs.z.ai/devpack/faq`, retrieved 2026-07-28), not from model recall:

| model | positioning | plan quota deduction |
| --- | --- | --- |
| GLM-5.2 | "comparable to Claude Opus" | 3× at peak (14:00–18:00 UTC+8), 2× off-peak |
| GLM-5-Turbo | "comparable to Claude Opus" | 3× peak / 2× off-peak |
| GLM-4.7 | "comparable to Claude Sonnet", *"recommended for daily development tasks"* | 1× |

All three are supported on every Coding Plan tier. Z.ai's guidance is explicit:
"reserve the more advanced models for complex reasoning and large-scale
engineering tasks."

`~/.pi/agent/models-store.json` additionally lists `glm-4.5-air`, `glm-5.1` and
`glm-5v-turbo` under the `zai` provider.

**Included in the ladder:** `glm-5.2` (strongest) and `glm-4.7` (cheapest).

**Excluded, with reasons:**

- `glm-5-turbo` — deducts the same 2–3× as `glm-5.2`. Faster, but not a
  *cheaper* rung, and a ladder rung that does not change the cost calculus is
  noise.
- `glm-4.5-air`, `glm-5.1`, `glm-5v-turbo` — not in the Coding Plan's supported
  trio; `5v` is a vision model.

A limited-time off-peak promotion is documented upstream but deliberately not
encoded: it expires, and a stale discount in the system prompt is worse than no
discount.

### Why the registry cannot rank these itself

Every `zai` entry in `models-store.json` reports
`cost: {input: 0, output: 0, cacheRead: 0, cacheWrite: 0}` — the plan is a
subscription, so there is no per-token price to sort by.

The same caveat applies to MiniMax from the opposite direction: the registry
lists `MiniMax-M3` and `MiniMax-M2.7` at *identical* token cost
(`input: 0.3 / output: 1.2`), with M3 cheaper on `cacheWrite` and carrying 5×
the context window. Read literally, the registry contradicts the existing
ladder's ordering.

The ordering stands anyway: **the user verified that on their MiniMax token
plan, M2.7 falls cheaper than M3.** The registry's `cost` fields reflect list
API pricing, not plan weighting. This is recorded in a code comment so the
ordering is not "corrected" from the registry by a later reader.

The practical conclusion is the one the existing module header already states:
the registry lists models but cannot rank them for this harness, so the ordering
stays hand-curated.

## Architecture

One pure function in front of a three-line handler:

```
ctx.model.provider ──> buildLadder ──> string | null ──> systemPrompt (or untouched)
```

### 1. Catalog table

```ts
interface Catalog {
  /** Rendered rungs, strongest first, one numbered line each. */
  rungs: string;
  /** Canonical ref of the cheapest rung, named in the dispatch doctrine. */
  cheapest: string;
}

export const CATALOGS: Record<string, Catalog>;
```

Keyed by `Model.provider`. Two entries: `minimax`, `zai`. Splitting `cheapest`
out of `rungs` keeps the shared dispatch doctrine DRY across providers and gives
the tests a value to assert against without string-scraping the prose.

### 2. `buildLadder`

```ts
export function buildLadder(provider: string | undefined): string | null;
```

Returns `null` for `undefined` and for any provider absent from `CATALOGS`.
Otherwise returns the heading, the provider's rungs, and the shared dispatch
doctrine parameterized by `cheapest`.

Rendered output for `zai`:

```
# Models on this harness (most capable / most expensive → cheapest)

1. `zai/glm-5.2` — strongest reasoning. Use for review, planning, design
   synthesis, and any judgment-heavy or stuck work. Costs 2–3× the plan quota of
   `zai/glm-4.7` (3× during peak hours, 14:00–18:00 UTC+8; 2× off-peak).
2. `zai/glm-4.7` — cheap and fast, 1× plan quota; Z.ai's own recommendation for
   routine development. Use for bulk implementation and mechanical work.

When you dispatch a subagent, default it to the **cheapest tier that fits the
job** and step up a tier for review/reasoning or when a cheaper tier gets stuck.
Subagents here inherit no per-role model, so pass the chosen model explicitly on
the dispatch (`model:`).

This includes the `Explore` search agent, which carries no model of its own:
dispatch it with `model: zai/glm-4.7` unless the search genuinely needs a
stronger tier. Omitting `model:` makes it inherit this session's model and spend
the top tier on grep work.
```

`minimax` is identical in structure, with the existing M3/M2.7 rung text
unchanged and `minimax/MiniMax-M2.7` substituted into the doctrine.

### 3. The handler

```ts
export default function (pi: ExtensionAPI) {
  pi.on("before_agent_start", async (event, ctx) => {
    const ladder = buildLadder(ctx.model?.provider);
    if (!ladder) return;
    return { systemPrompt: event.systemPrompt + `\n\n${ladder}\n` };
  });
}
```

Returning `void` is a valid `ExtensionHandler` result
(`core/extensions/types.d.ts:845`) and leaves `systemPrompt` untouched — that is
the "inject nothing" path for uncurated providers, mirroring the statusline's
"no right-hand group on any other provider".

Module scope stays `import type`-only. The extension performs no IO, so unlike
`statusline.ts` it needs no dynamic-`import()` deferral.

### 4. `agents/Explore.md`

The `model:` line is **removed**. Everything else — `description`, `tools`,
`display_name`, `prompt_mode`, body — is unchanged, because `registerAgents`
replaces the whole object.

A YAML comment in the frontmatter records why the file exists, so a future
reader does not delete it as a redundant copy of the built-in. It is a comment,
so it never reaches the agent's system prompt:

```yaml
# No `model:` on purpose. The built-in Explore pins
# `anthropic/claude-haiku-4-5`, which resolves on no authed provider here and
# silently falls back to the parent (top-tier) model. A config-level `model:`
# also causes the dispatch-time `model:` param to be discarded outright
# (invocation-config.ts), so omitting it is what lets the caller pick the
# provider-correct cheap tier named in the model-ladder extension.
```

### Guarantee model, stated honestly

The provider-correctness of `Explore` is **advisory**: it depends on the
controller reading the ladder and passing `model:`. If it forgets, `Explore`
inherits the session model — expensive, but on the correct provider. This
branch closes the two paths that used to cross providers silently: the
config-level `model:` pin, and the forgot-to-pass-`model:` fallback (which now
lands on the session's own provider instead of a dead `haiku` reference). It
does **not** close a third path — a controller that actively names an
off-provider model (e.g. `model: minimax/MiniMax-M2.7` from a `zai` session):
every authenticated provider resolves, so that dispatch succeeds and
reproduces the original bug. Nothing in this branch enforces against it; the
ladder's instruction to dispatch only from the listed catalog is doctrine the
controller is expected to follow, not a technical guarantee.

This is the same contract the ladder has always run on for `general-purpose`
dispatch. Two things make it tighter than the pin it replaces:

- the failure mode degrades to *expensive-but-correct* rather than
  *cheap-but-cross-provider*;
- a mistyped model comes back as a visible tool result listing the real
  catalog (`modelFromParams: true`), instead of falling back in silence.

### Alternatives considered and rejected

**Rewrite the ladder for GLM and delete the MiniMax knowledge.** Smallest diff,
correct today, wrong the next time the provider changes. Rejected: the user
switches providers routinely, and this design costs ~15 lines more.

**Deliberate split — GLM main loop, cheap MiniMax subagents.** Nearly the
current code. Rejected: it bills a separate per-token account while GLM plan
quota sits idle, and doubles the surface where a model rename breaks something.
A MiniMax burst-valve for exhausted GLM quota is a different feature
(fallback-on-exhaustion), not a default.

**Keep MiniMax as the catalog for unrecognized providers.** Rejected: that is
precisely the silent cross-provider dispatch being removed.

**Pin `Explore` to `zai/glm-4.7` and have the ladder emit a mismatch warning
when the live provider differs.** The original draft. Rejected once
`invocation-config.ts` showed that omitting `model:` is both possible and
strictly better — it deletes the pin, the mismatch case, and the warning
paragraph together.

**Have the extension render `Explore.md` into `~/.pi/agent/agents/` per
provider.** Technically viable (agents reload per dispatch) and a hard rather
than advisory guarantee. Rejected: the file would have to stop being a symlink,
or the extension would write through it and churn a git-tracked file according
to which provider was last used. It also gives a prompt-injection extension
filesystem writes into the user's config directory. Too much surface to harden
one search agent.

## Testing

New `tests/model-ladder.test.mjs`, wired into `tests/run.sh` after
`statusline.test.mjs`. Same dependency-free convention: Node native TS
type-stripping loads `model-ladder.ts` directly, `check(name, cond)` harness, no
`node_modules`. TDD, red first.

`buildLadder`:

- `"zai"` → contains `zai/glm-5.2` and `zai/glm-4.7`; the doctrine names
  `zai/glm-4.7`; does **not** mention any `minimax/` ref.
- `"minimax"` → contains `minimax/MiniMax-M3` and `minimax/MiniMax-M2.7`; the
  doctrine names `minimax/MiniMax-M2.7`; does **not** mention any `zai/` ref.
- Ordering: in both catalogs the strongest rung's index in the rendered string
  precedes the cheapest rung's. Guards against a reordering that would invert
  the cost signal.
- `undefined`, `"openrouter"`, `"anthropic"`, `""` → `null`.
- Every `CATALOGS` entry's `cheapest` appears verbatim in its own `rungs` —
  catches a rung rename that leaves the doctrine pointing at a model that is no
  longer listed.

`Explore.md` regression guard — the single assertion protecting the whole
design:

- Parse `pi/agents/Explore.md`'s frontmatter; assert it has **no `model` key**.
  Reinstating one would silently disable per-dispatch model selection, and
  nothing else in the suite would notice.
- Assert the frontmatter still carries `description`, `tools` and
  `prompt_mode`, since `registerAgents` replaces the whole object and a
  half-stripped file would lose the read-only tool scoping.

Composed path — the specific failure mode from the statusline work, where units
passed while the assembled code was broken:

- Drive the **real default export** with a fake `pi` capturing the
  `before_agent_start` handler, then invoke that handler with a synthetic
  `event.systemPrompt` and a fake `ctx`.
- `ctx.model.provider === "zai"` → result's `systemPrompt` starts with the
  original prompt and contains the GLM catalog.
- `ctx.model.provider === "minimax"` → contains the MiniMax catalog.
- `ctx.model === undefined` and `provider === "openrouter"` → handler returns a
  falsy result, i.e. the prompt is left untouched rather than appended with an
  empty block.

### Running the suite

Work happens on a branch in the main checkout, **not** a git worktree.
`tests/ai-memory.test.mjs` asserts the checkout directory basename is
`ai-stack`, and `tests/run.sh` is `set -eu`, so that check fails inside any
worktree and aborts the suite before it reaches the later files. This predates
this work and is deliberately **not** folded in — it is flagged as a separate
follow-up.

To still satisfy "green outside the working tree", `tests/model-ladder.test.mjs`
is additionally executed *directly* (`node tests/model-ladder.test.mjs`) inside
a throwaway worktree, bypassing the runner's early abort, to prove it holds no
dependency on the checkout path.

### Live verification checklist

Not unit-testable; the user runs these.

1. In a `zai/glm-5.2` session, confirm the injected catalog lists the two GLM
   models and no MiniMax models (`/context` or an equivalent prompt dump).
2. `/model` to a `minimax/*` model **mid-session**, then re-check — the catalog
   must switch to MiniMax within the same session, with no restart.
3. `/model` to a model on any other provider — no ladder block at all.
4. Dispatch `Explore` with an explicit `model:` and confirm it runs on the
   named model.
5. Dispatch `Explore` with **no** `model:` and confirm it inherits the session
   model (expensive but same-provider) rather than resolving haiku or crossing
   to MiniMax.
6. Dispatch `Explore` with a deliberately bogus `model:` and confirm the tool
   result is the `"Model not found: … Available models: …"` string rather than
   a silent fallback.
7. Run a superpowers subagent-driven-development task end to end and confirm no
   dispatch lands on a provider other than the session's.

## Wiring (agents dir, settings, README)

`~/.pi/agent/agents` is a directory symlink to `<repo>/pi/agents/`, so
`~/.pi/agent/agents/Explore.md` and `<repo>/pi/agents/Explore.md` are the same
file on disk — confirmed with `stat -c '%d %i'` on both paths, which report the
same device and inode. Repo edits already reach the live harness immediately;
there is nothing to re-link.

> **Correction (2026-07-28, post-implementation):** the first pass of this
> section asserted `~/.pi/agent/agents/Explore.md` was a regular-file copy that
> had drifted from the repo, on the strength of a probe that ran `stat`/`diff`
> directly against that path and found a plain file whose content happened to
> match the Task 2 changes rather than the pre-Task-2 baseline. That probe
> answered the wrong question — it checked the *file's* type and contents, when
> the question that mattered was one directory level up. `~/.pi/agent/agents`
> is itself a symlink to `<repo>/pi/agents/`, making the two paths the same
> inode; there was never any drift to fix. Because of that, Step 9 of the
> Task 3 plan — `ln -sf ~/Development/Projects/fiatcode/ai-stack/pi/agents/Explore.md
> ~/.pi/agent/agents/Explore.md` — was invalid: run as written, its source and
> destination resolve to the same file. Reproduced live: GNU coreutils `ln`
> detects this case, prints `ln: '…' and '…' are the same file`, exits 1, and
> leaves the target untouched — so on this Linux machine the command fails
> safe rather than replacing the git-tracked `pi/agents/Explore.md` with a
> symlink pointing at itself. That destructive outcome is real on BSD/macOS,
> where `ln -sf` unlinks the destination before relinking. The command was
> never run. Step 9 was skipped as invalid on this premise, and `pi/README.md`
> was corrected in Task 3 to document the directory symlink (`ln -sfn
> .../pi/agents ~/.pi/agent/agents`) instead of a
> per-file one.

**`pi/settings.example.json`** — add `"defaultThinkingLevel": "high"` to match
the live `~/.pi/agent/settings.json`. The `packages` set was diffed against live
and already matches; purely cosmetic UI keys (`theme`, `editorPaddingX`,
`hideThinkingBlock`, `terminal`) stay out of the example, which documents
ai-stack wiring rather than personal preferences.

**`pi/README.md`**:

- Delete the "Known mismatch" blockquote.
- Rewrite the `model-ladder.ts` bullet: provider-aware catalog driven by
  `ctx.model.provider`, GLM on `zai`, MiniMax on `minimax`, nothing elsewhere —
  in the same register as the adjacent statusline bullet.
- Rewrite the `agents/Explore.md` bullet around its **inverted** rationale: it
  strips the built-in's unresolvable `anthropic/claude-haiku-4-5` pin so the
  dispatch-time `model:` param is honored. Note that the file is a whole-object
  replacement of the built-in and should be diffed against upstream when
  `@tintinweb/pi-subagents` is bumped.
- Correct the intro's "cheap/local fallback (MiniMax models)" framing, which no
  longer describes the harness.
- Add `@ayulab/pi-rewind` to the `packages` bullet, which currently omits it
  despite it being installed and present in `settings.example.json`.
- Update the "Subagents" paragraph, which currently states that the ladder makes
  dispatch "choose M2.7 for implementation and M3 for review".
