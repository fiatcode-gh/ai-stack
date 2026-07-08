---
name: pi-brainstorm
description: Auto-invoke before any feature/change work to turn intent into a spec — light recon (you investigate inline, dispatching a scout/oracle/researcher only when it pays) then you write the spec inline and incrementally at docs/specs/<feature>.md. Stops for user approval before planning. Trigger on "let's build/design X", feature ideas, or feature requests whether vague OR already concrete — a well-specified request still gets a persisted spec; "it's not vague" is not a reason to skip. Reads references/role-wiring.md for role/model wiring.
---

# pi-brainstorm — intent to spec

> **Load first:** [`references/role-wiring.md`](references/role-wiring.md) — the single source for slot→role, model routing (`agentOverrides`), and dispatch-shape gotchas. This skill names the role and dispatch shape for each slot and defers the wiring to that file; it does not restate it. Model routing lives in `agentOverrides`, **not** on dispatch snippets — never carry `model:` as the routing mechanism.

## Your segment

You are the first pipeline segment: intent → spec. The user arrives with an idea, feature request, or vague requirement; you turn it into a durable spec at `docs/specs/<feature>.md` and stop for approval. `pi-plan` reads that spec next — decomposing it into tasks is its job, not yours.

Skip this segment (go straight to `pi-plan`, or to prose discussion) when a spec file already exists or the change is a one-line fix — no spec file is needed for those. When the design has instead already converged in this session's chat, persist the spec file before handing off (see "Stop for approval"). A concrete, well-specified multi-step feature request is **not** a skip condition — its clarity just makes the spec faster to write; it still gets one, and the pipeline still runs.

## Recon (main-agent first; dispatch only when it pays)

Default: **you (the controller) do the recon inline** — read the code you need, note the conventions, and form the design *in conversation with the user*. Brainstorming's value is that dialogue; keep the thinking in your own head, the way superpowers does. A recon subagent is the exception, not the default step — dispatch one only when it genuinely earns the round-trip:

- **`scout` — conditional.** Dispatch when the feature touches a large or unfamiliar area whose exploration would flood your context with file reads; a fresh `scout` returns just the findings and keeps your context clean (the same reason `pi-build` isolates task work). For a small or familiar change, skip it and read the files yourself.

  ```
  subagent({ agent: "scout", context: "fresh", async: false,
    task: "Recon codebase: does this already exist? What patterns/conventions apply? Where would this fit?" })
  ```

- **`oracle` — situational.** Assumption-challenge is thinking you should do *with the user*, not fire-and-forget. Dispatch `oracle` only when you want an independent adversarial read on a genuinely risky or contested design — not as a reflex on every feature.

  ```
  subagent({ agent: "oracle", context: "fresh", async: false,
    task: "Challenge the stated assumptions: contradictions, unstated constraints, hidden dependencies." })
  ```

- **`researcher` — when external facts need verifying**, i.e. the design names a library/API/tool/version. Its web tools (`web_search`, `fetch_content`) come from the optional `pi-web-access` extension; skip it if that isn't installed — don't block waiting for it.

  ```
  subagent({ agent: "researcher", context: "fresh", async: false,
    task: "Verify external facts: library docs, current API, version compatibility, prior art." })
  ```

When you do dispatch, use **single** `subagent({ agent })` calls, `context: "fresh"`, sync (`async: false`) — never a `tasks[]` batch for recon. On the current controller model a 2-element `tasks[]` batch mis-serializes *most of the time* (spills a task into a stray key → silently drops one; Report H runs 5/7/8/9), and recon concurrency isn't worth that churn. (The one *genuine* parallel batch, where concurrency pays, is `pi-build`'s task-group of workers — `tasks: [...]` + gotcha 15's post-verify. Recon isn't one.)

## Write the spec (inline)

**You (the controller) write the spec yourself — no `planner` dispatch.** Once recon + dialogue converge, the design is settled; authoring is just serializing that decision into a structured artifact. You already hold the recon in context, so a fresh subagent would only re-read the project redundantly.

Write `docs/specs/<feature>.md` with these sections: **Intent, Design space, Decision, Constraints, Open questions, References.** Write NO-GO instead of Decision if the recon (and any oracle challenge) indicate the feature shouldn't be built.

**Author incrementally — never one shot.** A full spec is a large document; emitting it in a single `write` risks hitting the response output limit mid-generation, and then nothing is saved. Create the file with the title + first section, then `edit`-append each subsequent section, a section or two per turn.

**Then self-review.** After the last section, **re-read the whole saved file** and fix any internal inconsistency — a mismatched example, a constraint that contradicts the decision, a stale figure — before the gate. This re-read is the second-set-of-eyes pass a separate synthesis agent would otherwise give; own it now that authoring is inline.

## Stop for approval

Always persist `docs/specs/<feature>.md`. Skipping the file because the design converged in chat and "felt sufficient" is a legacy-artifact habit, not a shortcut (role-wiring gotcha 14).

The approval gate is a **separate, final step** — distinct from any design/clarification questions. Resolve those first (e.g. via `ask_user_question` for open design choices); their answers lock the *design*, not the *spec*. Approval is a distinct user "yes" to the approval question below — you do **not** infer it from answers to clarifying questions, and you never declare the spec approved yourself.

After the file is written and any clarifications are resolved:

1. Present the decision summary in chat: chosen direction, key constraints, open questions.
2. Ask explicitly, as its own step: **"Spec written to `docs/specs/<feature>.md`. Approve to hand off to `pi-plan`, or tell me what to change?"**
3. Wait for explicit approval — silence, a topic change, or an answer to some *other* question is not approval. On requested changes, revise the spec yourself (incrementally, then re-read) and re-present.
4. A NO-GO spec skips the gate: acknowledge the verdict in chat and stop — there is nothing to hand to `pi-plan`.

Only after that explicit approval: hand to `pi-plan`.

## Never

- Emit the whole spec in a single `write` — author incrementally (title + first section, then one `edit` per section), then re-read the saved file to self-check before the gate.
- Skip the post-write self-review re-read — with no synthesis subagent, that pass is yours to run; a spec that contradicts itself at the gate is the failure this catches.
- Hand off to `pi-plan` before the user explicitly approves the spec.
- Treat answers to design/clarification questions (or any `ask_user_question`) as spec approval, or declare the spec "approved" yourself — approval is a distinct, explicit user "yes" to the approval question (Report H run 5: the agent read three design-question answers as approval and skipped the gate).
- Batch the recon agents into one `subagent({ tasks: [...] })` call — on the current model a 2-element batch mis-serializes most of the time (Report H runs 5/7/8/9). Dispatch recon agents as single calls, and only the ones the change actually warrants — `scout` and `oracle` are conditional, not a mandatory pair (Report H H-14). (This is recon-specific; `pi-build`'s genuine worker task-group stays a `tasks:[...]` batch with gotcha-15 post-verify.)
- Reflexively dispatch `scout` + `oracle` on every feature — the default is inline recon + dialogue with the user; a subagent is the exception you reach for when it earns the round-trip (H-14).
- Skip persisting the spec file, even on the inline/prose path.
- Carry `model:` on a dispatch as the routing mechanism — routing lives in `agentOverrides`.

## Provenance

Methodology adapted from `github.com/obra/superpowers`; the native pi-subagents wiring lives in `references/role-wiring.md`.
