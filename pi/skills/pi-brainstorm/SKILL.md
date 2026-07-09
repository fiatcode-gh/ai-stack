---
name: pi-brainstorm
description: Auto-invoke before any feature/change work to turn intent into a spec — light recon (investigate inline, dispatching a read-only Explore scan only when it pays), shape the design with the user in prose, then write the spec inline and incrementally at docs/specs/<feature>.md. Stops for user approval before planning. Trigger on "let's build/design X", feature ideas, or feature requests whether vague OR already concrete — a well-specified request still gets a persisted spec; "it's not vague" is not a reason to skip. Reads references/role-wiring.md for role/model wiring.
---

# pi-brainstorm — intent to spec

> **Load first:** [`references/role-wiring.md`](references/role-wiring.md) — the `Agent`-tool dispatch idiom and the agents available. `pi-brainstorm` writes the spec **inline**; it dispatches a subagent only for optional recon (a read-only `Explore` scan). Never carry `model:` as a routing mechanism.

## Your segment

You are the first pipeline segment: intent → spec. The user arrives with an idea, feature request, or vague requirement; you turn it into a durable spec at `docs/specs/<feature>.md` and stop for approval. `pi-plan` reads that spec next — decomposing it into tasks is its job, not yours.

Skip this segment (go straight to `pi-plan`, or to prose discussion) when a spec file already exists or the change is a one-line fix — no spec file is needed for those. When the design has instead already converged in this session's chat, persist the spec file before handing off (see "Stop for approval"). A concrete, well-specified multi-step feature request is **not** a skip condition — its clarity just makes the spec faster to write; it still gets one, and the pipeline still runs.

## Recon (main-agent first; dispatch only when it pays)

Default: **you (the controller) do the recon inline** — read the code you need, note the conventions, and form the design *in conversation with the user*. Brainstorming's value is that dialogue; keep the thinking in your own head, the way superpowers does. A recon subagent is the exception, not the default step — dispatch one only when it genuinely earns the round-trip:

- **Codebase scan — conditional.** For a large or unfamiliar area whose exploration would flood your context with file reads, dispatch tintinweb's read-only **`Explore`** agent — it returns findings, not a pile of file reads. For a small or familiar change, read the files yourself.

  ```
  Agent({ subagent_type: "Explore", description: "Recon <feature>",
    prompt: "Does <feature> already exist? What patterns/conventions apply? Where would it fit? "
          + "Report findings with file:line evidence; propose no design." })
  ```

- **Assumption-challenge — situational, inline.** An adversarial read of the design (contradictions, unstated constraints, hidden dependencies) is thinking you do *with the user*, not fire-and-forget. Do it inline; a separate read is worth a `general-purpose` dispatch only for a genuinely risky or contested design.

- **External facts — when the design names a library/API/tool/version.** Verify current docs / API / version compatibility inline with your own web tools (`web_search`, `fetch_content` from the optional `pi-web-access` extension); skip if that extension isn't installed — don't block waiting for it.

## Shape the design with the user (before writing)

Brainstorming's payoff is co-developing the design, not presenting a finished one. **Before you write the spec**, shape it in dialogue:

1. Give an **opinionated prose read** of the design shape — the approach you'd take and *why*, the key decisions and their tradeoffs, what the recon changes, the open questions. Lead with a recommendation, not a menu.
2. **Invite changes explicitly** — end with "here's the shape; what would you change?" and let the user react in their own words. Iterate in prose until the shape holds. This is where the design actually gets made; don't rush past it.
3. Only *after* the shape holds, use `ask_user_question` to converge any remaining discrete choices (a default value, an included/excluded edge case) — reserve the multiple-choice for converging, never lead with it.

Do **not** jump from your own read straight to a finished spec: a spec written before the user has shaped the design is a monologue persisted as a decision — the miss this segment exists to prevent (Report I, I-2).

## Write the spec (inline)

**You (the controller) write the spec yourself — no `planner` dispatch.** Once you've shaped the design with the user (above) and the shape holds, the design is settled; authoring is just serializing that decision into a structured artifact. You already hold the recon in context, so a fresh subagent would only re-read the project redundantly.

Write `docs/specs/<feature>.md` with these sections: **Intent, Design space, Decision, Constraints, Open questions, References.** Write NO-GO instead of Decision if the recon (and any oracle challenge) indicate the feature shouldn't be built.

**Author incrementally — never one shot.** A full spec is a large document; emitting it in a single `write` risks hitting the response output limit mid-generation, and then nothing is saved. Create the file with the title + first section, then `edit`-append each subsequent section, a section or two per turn.

**Then self-review.** After the last section, **re-read the whole saved file** and fix any internal inconsistency — a mismatched example, a constraint that contradicts the decision, a stale figure — before the gate. This re-read is the second-set-of-eyes pass a separate synthesis agent would otherwise give; own it now that authoring is inline.

## Stop for approval

Always persist `docs/specs/<feature>.md`. Skipping the file because the design converged in chat and "felt sufficient" is a legacy-artifact habit, not a shortcut (role-wiring gotcha 14).

The approval gate is a **separate, final step** — distinct from the design-shaping dialogue above. The design choices were settled there; this gate is the written spec's sign-off. Approval is a distinct user "yes" to the approval question below — you do **not** infer it from the shaping answers, and you never declare the spec approved yourself.

After the file is written:

1. Present the decision summary in chat: chosen direction, key constraints, open questions.
2. Ask explicitly, as its own step: **"Spec written to `docs/specs/<feature>.md`. Approve to hand off to `pi-plan`, or tell me what to change?"**
3. Wait for explicit approval — silence, a topic change, or an answer to some *other* question is not approval. On requested changes, revise the spec yourself (incrementally, then re-read) and re-present.
4. A NO-GO spec skips the gate: acknowledge the verdict in chat and stop — there is nothing to hand to `pi-plan`.

Only after that explicit approval: hand to `pi-plan`.

## Never

- Emit the whole spec in a single `write` — author incrementally (title + first section, then one `edit` per section), then re-read the saved file to self-check before the gate.
- Skip the post-write self-review re-read — with no synthesis subagent, that pass is yours to run; a spec that contradicts itself at the gate is the failure this catches.
- Jump from your own read straight to a finished spec — shape the design *with* the user first (prose read → invite changes → converge), or you persist a monologue (Report I, I-2).
- Hand off to `pi-plan` before the user explicitly approves the spec.
- Treat answers to design/clarification questions (or any `ask_user_question`) as spec approval, or declare the spec "approved" yourself — approval is a distinct, explicit user "yes" to the approval question (Report H run 5: the agent read three design-question answers as approval and skipped the gate).
- Reflexively dispatch a recon agent on every feature — inline recon + dialogue is the default; reach for a read-only `Explore` scan only when the codebase question is large enough that reading it yourself would flood your context (H-14). Do the assumption-challenge inline, not as a reflex dispatch.
- Skip persisting the spec file, even on the inline/prose path.

## Provenance

Methodology adapted from `github.com/obra/superpowers`; the native pi-subagents wiring lives in `references/role-wiring.md`.
