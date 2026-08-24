# ai-stack pi adapter

Thin adapter for [ai-stack](../README.md) on the [pi](https://pi.dev) terminal
harness. pi is ai-stack's **cheap/local fallback** — Codex or the Qwen Token
Plan, whichever provider the session is on; the daily driver is superpowers
on Claude Code.

## What runs the workflow

The pi workflow layer is the **slim `flow-*` skill set**, the shared
canonical set in [`shared/skills/`](../shared/skills/) (nine slim skills)
distilled from
[obra/superpowers](https://github.com/obra/superpowers) and rewritten for the
small models pi runs on — short imperative rules, no Claude Code tool
assumptions, subagent dispatch through `@tintinweb/pi-subagents` with one
implementer plus one combined reviewer per task, always sequential.

> The set used to be `pi-*` under `pi/skills/`, registered by the extension;
> promoting it to `../shared/skills/flow-*` (2026-08-04) made it the one
> canonical copy consumed by Pi and Claude Code alike — see the top-level
> [README](../README.md#shared-skills).

> This reverses the earlier "just run upstream superpowers" decision (see
> History). Upstream on pi had three problems in daily use: ~3,200 lines of
> skill text weigh on small-model context; long rationale-heavy prose gets
> ignored by cheap models; and Claude Code tool assumptions degrade on pi.
> Design: `../docs/specs/2026-07-31-pi-slim-skills-design.md`.

Alongside the skills, pi/ carries the harness glue:

- **`extensions/flow-skills.ts`** — injects the `flow-using-skills` bootstrap
  at session start and after compaction, so the skill-dispatch rule survives
  the whole session. It registers no skill tree: `../shared/skills/` is
  discovered through the settings.json `skills` array instead.

- **`extensions/ai-memory.ts`** — injects the weft AI Memory hub into the system
  prompt each turn, sliced to the current project (the `## Global` section plus
  the `## [[Project]]` section matching `$WEFT_PROJECT`/the git repo name — a pi
  port of the Claude Code SessionStart hook). A linked worktree resolves to its
  main repository, so working in a worktree keeps the parent project's memory;
  a submodule keeps its own. Silent no-op when `$WEFT_GRAPH` is unset, missing,
  or empty.
- **`extensions/model-ladder.ts`** — injects a capability-ranked catalog of the
  harness's models so the controller and the pi-\* skills' subagent dispatch map role
  intent ("cheap implementer / capable reviewer") onto concrete models
  automatically, without a per-session nudge. The catalog is **provider-aware**,
  keyed off `ctx.model.provider`: on an `openai-codex` model it lists GPT-5.6
  **Sol** (flagship/strongest) → **Terra** (the balanced everyday middle rung) →
  **Luna** (fastest, lowest-cost 5.6 mechanical-work floor); on a
  `qwen-token-plan` model, **qwen3.8-max** (newest generation, `max`
  tier) → **qwen3.7-max** (the middle rung) → **qwen3.6-flash** (cheap
  mechanical-work floor); on any other provider it names no rungs at all,
  rather than naming models the session cannot spend on. Because `before_agent_start` fires
  once per turn, a mid-session `/model` switch changes the catalog with no
  restart. The ladder runs down only: it is sliced at the session's own rung, which
  becomes the ceiling — dispatch stays at or below it, and escalation happens only
  inside the visible list. A session on the top rung sees the full ladder; a session
  on the cheapest rung gets the single-model directive, because one rung cannot be
  ranked. Both curated providers have three rungs, so a skill's mid-tier floor maps
  to a named model on every render where a ladder exists — Terra on Codex,
  `qwen3.7-max` on the Qwen plan. No rung carries a capability claim its vendor has
  not published.

  Any session the ladder cannot rank gets a **single-model directive** instead —
  "dispatch on this session's own model" — covering a curated provider on a
  non-rung model (qwen-token-plan's default `deepseek-v4-flash-0731`, plus
  `deepseek-v4-pro`, `glm-5.2`, `qwen3.7-plus`), an uncurated provider such as
  `deepseek`, and a curated provider on its cheapest rung, where one rung cannot
  be ranked. The directive names only the live `provider/model`, which is the
  account already being billed, so it makes no cross-provider spend claim. Only
  one case still injects nothing: an uncurated provider whose live model id is
  unknown, where there is no model to name. This fallback is not a substitute for
  a catalog — it pins a session to one model, so a multi-rung provider loses its
  upper tiers until its entry is added. It exists so the controller is never left
  with no doctrine, which is when it improvises a ladder from whatever it can
  discover and silently floors every dispatch, reviewers included.
  Provider-specific knowledge, so it lives here — **not** in
  the shared `../shared/agents/GLOBAL.md`, which Claude Code also reads on
  a different model.

  > The ordering is hand-curated and has to stay that way: pi's model registry
  > cannot rank these, for a different reason per provider. Codex Plus exposes one
  > aggregate weekly usage window rather than a published per-model plan
  > multiplier, so although its listed API prices are real and _do_ descend
  > Sol → Terra → Luna, those prices are not what the subscription spends; the
  > order follows OpenAI's published Sol/Terra/Luna positioning instead. Qwen
  > Token Plan is ordered on Qwen's own naming — generation
  > (3.8 > 3.7 > 3.6) and tier (max > plus > flash) — because Alibaba publishes
  > credit deduction coefficients only on the console subscription page and
  > every `qwen-token-plan` entry reports `cost: 0`. The preview generation's
  > limited-time badges ("Limited-time 10x Boost", "Night 20% Off") were
  > recorded here and in the module comment, never in the injected rungs, so a
  > temporary credit claim cannot go stale inside a system prompt; the preview
  > itself left the plan on 2026-08-11, leaving GA `qwen3.8-max` as the
  > flagship. The real currency is plan quota, which the registry does not
  > carry.

  > **Qwen Token Plan specifics.** pi 0.83.0 ships the `qwen-token-plan`
  > provider natively — its bundled `baseUrl` already points at
  > `token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1` and its
  > auth prefers a stored credential over `$QWEN_TOKEN_PLAN_API_KEY`. Access
  > requires `pi /login qwen-token-plan` plus the `qwen-token-plan-catalog.ts`
  > extension (listed below), which replaces pi's bundled fifteen-model catalog
  > with the subscription's seven-model entitlement via `pi.registerProvider`.
  > That override deliberately accepts a drift obligation: the file header
  > carries the verification date and a re-verify probe command to run when the
  > plan changes. One trap remains documented rather than patched, because
  > patching it would mean the same `pi.registerProvider` override and no safe
  > in-line fix exists. `qwen3.8-max` accepts `enable_thinking: false`
  > (verified 2026-08-03; the earlier `/thinking off`
  > `400` is no longer reproducible), while `high` maps _up_ to `xhigh`
  > through the `thinkingLevelMap`. There is also **no usage gauge** on this
  > provider:
  > every API-key-reachable quota path 404s, and the only endpoints serving the
  > 5-hour/7-day credit windows need console cookies or an account-level
  > AccessKey rather than the key `pi /login` stores.

- **`extensions/qwen-token-plan-catalog.ts`** — replaces pi's bundled
  fifteen-model Team Edition catalog for `qwen-token-plan` with the
  subscription's verified Personal Edition entitlement (seven text models),
  so `/model` offers exactly what the plan grants — including
  `deepseek-v4-flash-0731`, which pi does not bundle — and nothing it does
  not. Hand-curated and dated in the file header; re-verify with the probe
  command there when the plan changes.

- **`extensions/statusline.ts`** — a ccstatusline-faithful, responsive
  single-line footer: git branch/changes, model, thinking effort, context
  length, and **provider-aware** usage gauges. On an `openai-codex` model,
  Codex Plus plan usage (a single weekly window)
  from `chatgpt.com/backend-api/codex/usage` — fetched through a `curl` child
  process because Cloudflare accepts curl's TLS fingerprint but challenges
  Node's, with the auth headers fed over stdin so the token never reaches
  argv, env, or disk. On a `deepseek` model, the account's remaining credit
  from `api.deepseek.com/user/balance` — a dollar balance (`$4.28`), keyed
  from the same `auth.json` store. Credentials come from `auth.json` under
  `$PI_AUTH_DIR`,
  else `~/.pi/agent/` — i.e. whatever `pi /login` stored; never from an
  environment variable. On any other provider — including `qwen-token-plan`,
  which has no API-key-reachable quota endpoint — no usage segments at all;
  this repo's `settings.example.json` sets `defaultProvider` to
  `openai-codex`, while the live `~/.pi/agent/settings.json` uses `deepseek`.
  Percentages are always **remaining** — Codex reports _consumed_, so its
  numbers are inverted at the reader boundary (and Codex's reset epoch
  converts seconds → ms). DeepSeek reports no percentage at all, only a
  balance. Faults
  name their own fix instead of rendering an empty gap (`codex login missing`,
  `codex token expired`, `codex auth failed`, `curl missing`,
  `deepseek key missing`, `deepseek auth failed`),
  and a transient failure — including a Cloudflare
  challenge — keeps the last known values behind a `~`. Degrades full →
  compact → two lines as the terminal narrows, never dropping a segment. The
  stats row shows session token totals with the cache-hit rate as a session
  average plus the current turn — `CH72.0% (turn 90.0%)`, compact `CH72% T90%`;
  the turn rate accumulates per user request and resets on the next one.
  pi-specific because both quota sources are, so it lives here — not in
  the shared doctrine.

- **`extensions/thinking-collapse.ts`** — keeps thinking readable while it
  streams, then trims it to its tail once the message is done. pi ships one
  binary switch (`ctrl+t` / `hideThinkingBlock`): thinking is either fully
  visible or a static label, live and past alike. This splits that along the axis
  that matters — a block being written is worth reading, a block already written
  is worth its conclusion. Streaming blocks show their last 10 **visual** lines
  under a `▸ Thinking · N lines hidden` header, so the block's height stays
  bounded and the conversation above it stays on screen. A finished block keeps
  the same tail under a total and a truncation cue, then how long it ran:

  ```
  ▸ Thinking · 42 lines
  ... 32 earlier lines hidden, alt+t to expand
  <the last 10 lines>

  Took 12.3s
  ```

  A block that already fits the window is left alone, gaining only the duration.
  `alt+t` expands everything and re-folds it (`ctrl+t` keeps its built-in
  meaning). Counts are wrapped lines measured at pi's own render width, because
  one long paragraph is a single source line but forty lines of scrolling. Built
  on `registerMarkdownTransformer`, so no pi internals are patched and the session
  file and model context keep the full text; `ui.setHiddenThinkingLabel()` is
  called purely as a repaint lever — on `alt+t` and again on `message_end`, since
  pi's `Markdown` component caches rendered lines by (text, width) and would
  otherwise leave a block drawn before its duration was known.

  > **The duration is measured here, because pi renders no timing anywhere in its
  > TUI** — not for thinking, not for tool rows. A contiguous run of
  > `thinking_delta` events on `message_update` is one span, closed by any other
  > delta or by `message_end`; that measures the thinking stream itself, not the
  > prefill and queue wait before the first token. The transformer is handed text
  > and nothing else — no message, no id — so spans are stored against a digest of
  > each thinking run's text, grouped exactly as `assistant-message.js` groups it.
  > Restored history has no timing at all (pi's session file stores one timestamp
  > per message, not per span), and a span/run count mismatch stores nothing: the
  > line is omitted rather than showing a fabricated or whole-turn number.

  > The window sanitizes each line so it costs exactly one rendered line, and
  > that is what keeps its height fixed. Markdown collapses a run of blank lines
  > into one, drops a leading one, and promotes an indented or marker-led line to
  > another kind of block — so a naive window renders one line shorter or four
  > taller depending on what is rolling through it, which reads as the block
  > twitching up and down while the model thinks. Blank lines become a
  > non-breaking space, leading block markup is escaped (on the delimiter for
  > ordered lists, since a markdown escape only covers punctuation), indentation
  > is clamped below the code-block threshold, and one column is reserved so an
  > escaped line cannot outgrow the width. `../tests/thinking-collapse-render.test.mjs`
  > holds that line against pi's real renderer — constant height across all 1024
  > blank-line patterns and every frame of a streaming pathological block — and
  > skips when pi is not installed.

- **`agents/Explore.md`** — overrides tintinweb's built-in `Explore` search
  agent in order to **remove** its `model:`, not to set one. The built-in pins
  `anthropic/claude-haiku-4-5`, which resolves on no provider authenticated here
  and so falls back _silently_ to the parent model — spending the top tier on
  grep work. A config-level `model:` additionally makes pi-subagents discard the
  dispatch-time `model:` parameter outright, so stripping it is what lets the
  caller pick the provider-correct cheap tier named by the model ladder above.
  The whole `agents/` directory is symlinked as `~/.pi/agent/agents`, so this
  file (and any other agent definition here) is live without a per-file step.

  > pi-subagents registers custom agents as whole-object replacements — no
  > field-level merge — so this file carries a full copy of the built-in's
  > description, tools and prompt. `../tests/explore-upstream-drift.test.mjs`
  > diffs it against the installed package's `dist/default-agents.js` on every
  > run and fails on any difference, including upstream dropping or repointing
  > the `haiku` pin this override exists to strip. It skips with a printed note
  > when the package is not on disk, so a fresh clone stays green.

## Install

Merge into `~/.pi/agent/settings.json` (see `settings.example.json`):

- **Skills** — the `skills` array registers the canonical `../shared/skills/`
  in place through pi's native discovery, so a new skill directory —
  including the `flow-*` workflow set — is live next session with no
  re-linking. Claude Code reads the same `../shared/skills/` sources through
  its local marketplace. The former `~/.agents/skills/` symlink farm is
  retired (see the top-level [README](../README.md#shared-skills)
  for why).
- **`extensions`** — `ai-memory.ts` + `model-ladder.ts` + `statusline.ts` +
  `flow-skills.ts` + `qwen-token-plan-catalog.ts` + `thinking-collapse.ts` (the
  workflow layer: the `flow-using-skills` bootstrap injection, plus the provider
  catalog replacement and the thinking fold).
- **`packages`** — the subagent/todo/support packages (`@tintinweb/pi-subagents`,
  `@juicesharp/rpiv-todo`, `@juicesharp/rpiv-ask-user-question`, `pi-web-access`,
  `pi-lens`, `@hypabolic/pi-hypa`, `@ayulab/pi-rewind`, `pi-cache-optimizer`).

`pi-web-access` reads a **second** config file, which `settings.json` does not
carry — copy `web-search.example.json` to `~/.pi/web-search.json`. Note the path:
`~/.pi/`, **not** `~/.pi/agent/` alongside `settings.json`. It pins search to the
two backends that cost nothing and synthesize nothing:

- **`workflow: "none"`** — raw results. The default `summary-review` opens a
  browser curator and drafts a summary with `summaryModel`; `auto-summary` skips
  the curator but still spends that model call. `none` skips both, so a search
  costs no tokens beyond the results themselves.
- **`searchRouting`** — Exa first, AnySearch on `transient`/`quota`/`network`
  failure. Both are keyless, and both assemble their answer locally as
  `snippet` + `Source: title (url)` rather than calling an LLM. Exa only reaches
  its `api.exa.ai/answer` synthesis endpoint when an `exaApiKey` **is**
  configured; keyless, it takes the MCP path and formats results itself. The
  fallback exists because that MCP endpoint rate-limits with a 429.
- **No `provider` key, deliberately.** A single-provider field takes precedence
  over `searchRouting`, so setting both would silently disable the fallback.
  Leaving the route to `auto` is also wrong here: `auto` tries OpenAI first
  whenever it is reachable, and Codex auth makes it reachable — OpenAI
  synthesizes server-side, which is the thing this config exists to avoid.

  > Three traps worth recording. (1) `searchModel` is **not** a general
  > "which model runs search" setting — it is only the Gemini API model id, spliced
  > into `.../models/<searchModel>:generateContent`, so a non-Gemini value there is
  > dead config that breaks the Gemini provider if a key is ever added. (2)
  > `/curator` and **Ctrl+Shift+S** rewrite `workflow` in the live file, so a
  > stray keypress silently restores the curator; rebind `shortcuts.curate` to
  > pin it. (3) AnySearch sends only `{ query, max_results }` — `recencyFilter`,
  > `domainFilter` and `includeContent` are ignored whenever the fallback is
  > serving, though Exa honors all three.

`pi-mcp-adapter` reads a **third** config file, also outside `settings.json`:
MCP servers live at `~/.pi/agent/mcp.json` (the adapter's "Pi global override"
layer, or `$PI_CODING_AGENT_DIR/mcp.json` when that is set). The adapter also
reads the tool-agnostic `~/.agents/mcp.json` at lower precedence — that is
where this config used to live, and it moved here when `~/.agents/` was retired
(2026-08-01). It holds a plaintext API key, so it stays out of this repo:
untracked, machine-local, no example file.

Plus two Pi-specific symlinks — a per-file one for the global doctrine, and a
whole-directory one for the agent definitions (skills need none; the
settings.json `skills` array registers `../shared/skills/`):

Both symlinks, the settings merge and the web-search copy are applied by
`scripts/ai-stack install` (idempotent) and checked by `scripts/ai-stack
verify`; the raw commands below are the reasoning reference:

```sh
ln -sf ~/Development/Projects/fiatcode/ai-stack/shared/agents/GLOBAL.md ~/.pi/agent/AGENTS.md
ln -sfn ~/Development/Projects/fiatcode/ai-stack/pi/agents ~/.pi/agent/agents
```

The second links the whole `agents/` directory, not a single file — the
`-n` matters on re-runs: without it, `ln -sf` would dereference the existing
`~/.pi/agent/agents` symlink and nest a new link _inside_ the target directory
instead of replacing it.

**Subagents:** `flow-executing-plans` dispatches the built-in `general-purpose`
agent with a per-call `model:`; the `model-ladder` extension is what tells it
which model is the cheap tier and which is the strong one, for implementation
vs. review, on whichever provider the session is running. The only custom agent
def kept is `agents/Explore.md`, which strips the built-in's unresolvable
`haiku` pin so that same per-call `model:` works for search (above). Named
`worker`/`reviewer` agent files were _not_ kept: the workflow layer never
dispatches those names, so pinning models there did nothing (Report I, §5).

## Not a pi package

ai-stack stays a directory repo. Pi consumes skills through the settings.json
`skills` array and consumes extensions through settings, not a `pi install`
manifest. See the top-level [README](../README.md).

## History

The native pi-\* skill set, its rebuild, and its two engine iterations (Bailon's
`pi-subagents` → tintinweb's `@tintinweb/pi-subagents`, still the live subagent
engine) are retired. Their briefs, plans, port map, and prompt-test series were
removed in `chore(pi): retire the native skill set's doc history` — recoverable
from git history if ever needed, but they document deleted code and were four
times the size of the live adapter.

One report is kept, deliberately:

- **`docs/FIELD-TEST-REPORT-I.md`** — the head-to-head that retired the native set
  for upstream superpowers. The slim `flow-*` set at the top of this file
  reverses that decision on new grounds (weight, small-model compliance,
  harness fit) — the report stays as the evidence of what the earlier
  heavyweight native set got wrong, so the slim set does not drift back toward
  it.

Design and plan records for everything still shipping live in
`../docs/{specs,plans}/`, which is where new work is recorded.
