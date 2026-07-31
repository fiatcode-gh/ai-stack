---
name: pi-brainstorming
description: Use when the user wants to create or change features or behavior and no approved design exists - turns an idea into an approved spec
---

# Brainstorming

Turn an idea into an approved design before any code exists.

HARD GATE: no implementation, no scaffolding, no code until the user
approves the design. This applies to every project, however simple.

## Steps

1. Explore the project first: `ls`, read relevant files, `git log --oneline -15`.
2. Ask clarifying questions ONE at a time. Cover purpose, constraints,
   and success criteria. Prefer multiple-choice questions.
3. Propose 2-3 approaches with trade-offs. Name your recommendation and why.
4. Present the design in short sections. Ask after each section whether
   it is right. Cover: architecture, components, data flow, error
   handling, testing.
5. Cut everything not needed now.
6. On approval, write the spec to
   `docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md` and commit it.
7. Self-check the spec: no TBD or TODO, no contradictions, no requirement
   that can be read two ways. Fix problems inline.
8. Ask the user to review the spec file. Wait for approval.
9. Then read pi-writing-plans and follow it.

## Rules

- One question per message.
- Do not start designing while requirements are unclear.
- Simple projects still get a design; it may be a few sentences.
