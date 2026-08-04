# Flow workflow set — always-on bootstrap

The canonical workflow set lives in `shared/skills/flow-*` under
`~/Development/Projects/fiatcode/ai-stack` (eight skills: using-skills,
brainstorming, writing-plans, executing-plans, tdd, debugging, verification,
finishing). These rules apply to every session, every project:

- Before any response or action — including clarifying questions — check
  whether a `flow-*` skill applies. If one does, read it by name
  (`read_skill` / `run_skill`) and follow it.
- Process order is design, then plan, then execute. Never jump to code
  without an approved design (flow-brainstorming) and a written plan
  (flow-writing-plans); specs and plans go to `docs/flow/{specs,plans}/`.
- Trivial change (mechanical edit, no design decision): make it directly,
  but prove it with fresh evidence before claiming done (flow-verification).
- Subagents are bound too: name the skill file path in every dispatch prompt.
- Dispatch subagents with `task`/`fleet` and an explicit `model:`. Map
  "cheapest capable" to the model you would use for bulk mechanical work,
  "stronger" to review, "strongest" to top-risk work. (pi names these from
  its injected model ladder; this harness has none, so choose from your own
  configured models.)
- Direct user instructions override skills.
