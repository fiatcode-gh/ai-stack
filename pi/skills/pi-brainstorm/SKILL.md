---
name: pi-brainstorm
description: Auto-invoke before any feature/change work to turn intent into a spec — parallel recon (scout + oracle + optional researcher) then a planner synthesis, written to docs/specs/<feature>.md. Stops for user approval before planning. Trigger on "let's build/design X", feature ideas, or feature requests whether vague OR already concrete — a well-specified request still gets a persisted spec; "it's not vague" is not a reason to skip. Reads references/role-wiring.md for role/model wiring.
---

# pi-brainstorm — intent to spec

> **Load first:** [`references/role-wiring.md`](references/role-wiring.md) — the single source for slot→role, model routing (`agentOverrides`), and dispatch-shape gotchas. This skill names the role and dispatch shape for each slot and defers the wiring to that file; it does not restate it. Model routing lives in `agentOverrides`, **not** on dispatch snippets — never carry `model:` as the routing mechanism.

## Your segment

You are the first pipeline segment: intent → spec. The user arrives with an idea, feature request, or vague requirement; you turn it into a durable spec at `docs/specs/<feature>.md` and stop for approval. `pi-plan` reads that spec next — decomposing it into tasks is its job, not yours.

Skip this segment (go straight to `pi-plan`, or to prose discussion) when a spec file already exists or the change is a one-line fix — no spec file is needed for those. When the design has instead already converged in this session's chat, persist the spec file before handing off (see "Stop for approval"). A concrete, well-specified multi-step feature request is **not** a skip condition — its clarity just makes the spec faster to write; it still gets one, and the pipeline still runs.

## Recon (parallel)

Dispatch codebase and assumption recon as one foreground parallel batch — the parent block-waits; concurrency comes from the `tasks:` array, not from `async` (role-wiring gotcha 3):

```
subagent({ tasks: [
    { agent: "scout", context: "fresh", async: false,
      task: "Recon codebase: does this already exist? What patterns/conventions apply? Where would this fit?" },
    { agent: "oracle", context: "fresh", async: false,
      task: "Challenge the stated assumptions: contradictions, unstated constraints, hidden dependencies." },
  ] })
```

Add a third task, `researcher`, whenever the design names an external library/API/tool/version to verify — an independent axis from codebase recon, not gated on whether scout or oracle ran:

```
    { agent: "researcher", context: "fresh", async: false,
      task: "Verify external facts: library docs, current API, version compatibility, prior art." },
```

`researcher`'s web tools (`web_search`, `fetch_content`) come from the optional `pi-web-access` extension. If it isn't installed, drop the researcher task — degrade to scout + oracle, don't block waiting for it.

**Recon is ONE batch call, not one dispatch per agent** (role-wiring gotcha 15). Fire a **single** `subagent({ tasks: [scout, oracle(, researcher)] })` — never separate `subagent({ agent: "scout" })` then `subagent({ agent: "oracle" })` calls. Separate single-dispatches block-wait one at a time, so they run **sequentially** — the recon is no longer parallel, which is the whole point of this step (Report H run 7: scout and oracle were dispatched as two single calls and ran serially).

**Pre-flight the batch** (role-wiring gotcha 15): before firing, confirm both — (a) it's **one** `subagent` call carrying a `tasks: [ … ]` array, and (b) the array's length matches the agents you intend to run (scout + oracle, plus researcher when applicable).

**Then verify after dispatch — this is the guard that actually holds** (role-wiring gotcha 15). A multi-element batch can be silently mis-serialized and run short — the engine won't error, and the dispatching model often can't see its own malformed tool-call, so it believes both ran. So when the batch returns, **count the outputs**: if only one agent produced a report when you dispatched two, oracle (or scout) was silently dropped — **re-dispatch the missing one** before synthesizing. Do not proceed to the spec on a half-run recon; the missing perspective (usually `oracle`'s design challenge) is the whole reason for the second agent (Report H runs 5 & 8: recon ran scout only, once from a dropped array entry, once from a stray `item:` key).

## Synthesis

Sequential `planner` dispatch: reads the recon outputs (pass them as context) and writes the spec. Sync, single dispatch — the parent's only next step is to consume the result (role-wiring gotcha 3). Pin acceptance: a doc-authoring `planner` infers the heavier `checked` gate by default but carries no code evidence (tests, commands) to satisfy it, so pin `attested` (role-wiring gotcha 8):

```
subagent({ agent: "planner", context: "fresh", async: false,
  task: "Synthesize the recon + challenges (+ external facts) into a spec at docs/specs/<feature>.md: "
      + "Intent, Design space, Decision, Constraints, Open questions, References. "
      + "Write NO-GO instead of Decision if recon + oracle agree the feature shouldn't be built.",
  acceptance: { level: "attested", reason: "doc synthesis, not a code task" } })
```

## Stop for approval

Always persist `docs/specs/<feature>.md` — even when the design was worked out inline in chat and no `planner` dispatch ran. Skipping the file because the discussion felt sufficient is a legacy-artifact habit, not a shortcut (role-wiring gotcha 14).

The approval gate is a **separate, final step** — distinct from any design/clarification questions. Resolve those first (e.g. via `ask_user_question` for open design choices); their answers lock the *design*, not the *spec*. Approval is a distinct user "yes" to the approval question below — you do **not** infer it from answers to clarifying questions, and you never declare the spec approved yourself.

After the file is written and any clarifications are resolved:

1. Present the decision summary in chat: chosen direction, key constraints, open questions.
2. Ask explicitly, as its own step: **"Spec written to `docs/specs/<feature>.md`. Approve to hand off to `pi-plan`, or tell me what to change?"**
3. Wait for explicit approval — silence, a topic change, or an answer to some *other* question is not approval. On requested changes, re-dispatch `planner` with the delta and re-present; don't patch the spec inline yourself.
4. A NO-GO spec skips the gate: acknowledge the verdict in chat and stop — there is nothing to hand to `pi-plan`.

Only after that explicit approval: hand to `pi-plan`.

## Never

- Author `docs/specs/<feature>.md` yourself in the controller when a `planner` dispatch is warranted — the planner persona is what makes synthesis structured, not the controller narrating.
- Hand off to `pi-plan` before the user explicitly approves the spec.
- Treat answers to design/clarification questions (or any `ask_user_question`) as spec approval, or declare the spec "approved" yourself — approval is a distinct, explicit user "yes" to the approval question (Report H run 5: the agent read three design-question answers as approval and skipped the gate).
- Announce a recon set (e.g. scout + oracle) but fire a `tasks:` array with fewer — count the entries before dispatching (role-wiring gotcha 15).
- Dispatch recon as separate per-agent `subagent({ agent: … })` calls — that runs them sequentially, not in parallel. Recon is one `subagent({ tasks: [...] })` batch (role-wiring gotcha 15).
- Skip persisting the spec file, even on the inline/prose path.
- Carry `model:` on a dispatch as the routing mechanism — routing lives in `agentOverrides`.

## Provenance

Methodology adapted from `github.com/obra/superpowers`; the native pi-subagents wiring lives in `references/role-wiring.md`.
