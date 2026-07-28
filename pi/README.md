# ai-stack pi adapter

Thin adapter for [ai-stack](../README.md) on the [pi](https://pi.dev) terminal
harness. pi is ai-stack's **cheap/local fallback** (MiniMax models); the daily
driver is superpowers on Claude Code.

## What runs the workflow

The pi workflow layer is **upstream [obra/superpowers](https://github.com/obra/superpowers)**,
installed as a pi package — not a bespoke skill set.

> ai-stack once carried a *native* pi-\* skill set built around `pi-subagents`
> (brainstorm → plan → build → finish + situational skills). A head-to-head
> field test — `FIELD-TEST-REPORT-I.md`, run 4 — showed upstream superpowers on
> the *same* harness matched-or-beat it at **zero maintenance** and was stronger
> in the design phase, so the native set was retired. The arc's lesson: a
> bespoke workflow set that keeps getting simplified toward superpowers
> eventually *is* superpowers — so the fallback just runs superpowers, and
> ai-stack/pi keeps only the harness glue. See "History" below.

pi/ now contributes only the thin, pi-specific glue superpowers can't carry:

- **`extensions/ai-memory.ts`** — injects the weft AI Memory hub into the system
  prompt each turn, sliced to the current project (the `## Global` section plus
  the `## [[Project]]` section matching `$WEFT_PROJECT`/the git repo name — a pi
  port of the Claude Code SessionStart hook). Silent no-op when `$WEFT_GRAPH` is
  unset, missing, or empty.
- **`extensions/model-ladder.ts`** — injects a capability-ranked catalog of the
  harness's models (MiniMax **M3** strongest → **M2.7** cheapest) so the
  controller and superpowers' subagent dispatch map role intent ("cheap
  implementer / capable reviewer") onto the concrete models automatically,
  without a per-session nudge. This is pi/MiniMax-specific knowledge, so it
  lives here — **not** in the shared `agents/GLOBAL.md`, which Claude Code and
  OpenCode also read on different models.

  > **Known mismatch.** `settings.example.json` now defaults to `zai`/`glm-5.2`
  > while this ladder still lists only MiniMax models, so subagents dispatch to
  > MiniMax while the main loop runs GLM. `agents/Explore.md` pins
  > `minimax/MiniMax-M2.7` for the same reason. That is deliberate for now —
  > the GLM switch is still an experiment; the ladder gets rewritten (or made
  > provider-aware, like the statusline) once it settles.
- **`extensions/statusline.ts`** — a ccstatusline-faithful, responsive
  single-line footer: git branch/changes, model, thinking effort, context
  length, and **provider-aware** usage gauges. On a `minimax` model it shows
  MiniMax block + weekly quota from `mmx quota`; on a `zai` model, GLM Coding
  Plan 5-hour + weekly quota from `api.z.ai/api/monitor/usage/quota/limit`
  (the key is read from `auth.json` under `$PI_AUTH_DIR`, else
  `~/.pi/agent/` — i.e. whatever `pi /login` stored; the key itself never comes
  from an environment variable); on any other provider, no usage segments at
  all. Percentages are always **remaining**, normalized across both providers —
  Z.ai reports *consumed*, so its numbers are inverted at the reader boundary.
  Faults name their own fix instead of rendering an empty gap
  (`mmx not installed`, `mmx logged out`, `zai key missing`), and a transient
  failure keeps the last known values behind a `~`. Degrades full → compact →
  two lines as the terminal narrows, never dropping a segment. pi-specific
  because both quota sources are, so it lives here — not in the shared
  doctrine.
- **`agents/Explore.md`** — overrides tintinweb's built-in `Explore` search
  agent, whose default `model: haiku` is invalid on MiniMax (it would fall back
  to inherit → the expensive M3). Pins the read-only search agent to cheap
  `minimax/MiniMax-M2.7`. Symlinked into `~/.pi/agent/agents/`.

## Install

Merge into `~/.pi/agent/settings.json` (see `settings.example.json`):

- **`skills`** — `~/…/ai-stack/skills` (the harness-agnostic skill layer:
  `journal-update`, `recall-memory`, `find-todo`, etc.).
- **`extensions`** — `ai-memory.ts` + `model-ladder.ts` + `statusline.ts`.
- **`packages`** — `git:github.com/obra/superpowers` (the workflow layer), plus
  the subagent/todo/support packages (`@tintinweb/pi-subagents`,
  `@juicesharp/rpiv-todo`, `@juicesharp/rpiv-ask-user-question`, `pi-web-access`,
  `pi-lens`, `@hypabolic/pi-hypa`).

Plus the global-doctrine symlink:

```sh
ln -sf ~/Development/Projects/fiatcode/ai-stack/agents/GLOBAL.md ~/.pi/agent/AGENTS.md
ln -sf ~/Development/Projects/fiatcode/ai-stack/pi/agents/Explore.md ~/.pi/agent/agents/Explore.md
```

**Subagents:** superpowers dispatches the built-in `general-purpose` agent with a
per-call `model:`; the `model-ladder` extension is what makes it choose M2.7 for
implementation and M3 for review. The only custom agent def kept is
`agents/Explore.md` — an override of the built-in `Explore` search agent whose
default `haiku` model is invalid on MiniMax (above). Named `worker`/`reviewer`
agent files were *not* kept: superpowers never dispatches those names, so pinning
models there did nothing (Report I, §5).

## Not a pi package

ai-stack stays a directory repo — the same one Claude Code and OpenCode symlink
into. pi consumes it via the `skills`/`extensions` settings + the superpowers
package, not a `pi install` manifest. See the top-level [README](../README.md).

## History

The native pi-\* skill set and its two engine iterations (Bailon's
`pi-subagents` → tintinweb's `@tintinweb/pi-subagents`) live in git history and
the field-test reports:

- `NATIVE-REBUILD-{BRIEF,DESIGN,PLAN}.md` — the native rebuild.
- `FIELD-TEST-REPORT-{E,F,G,H}.md` — the port + Bailon-engine validation.
- `TINTINWEB-MIGRATION-BRIEF.md` + `FIELD-TEST-REPORT-I.md` — the engine
  migration and the A/B that retired the whole native set for upstream
  superpowers.

These stay as the record of how the fallback got to "just run superpowers."
