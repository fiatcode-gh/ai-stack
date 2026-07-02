# PROMPT — Upstream sync for the pi adapter

Run this when obra/superpowers, pi-subagents, or pi itself may have moved. Analysis first, edits second; report before committing. Two upstreams drift under this port, with different failure modes: superpowers drifts in METHODOLOGY (skill content), pi plugins drift in ASSUMPTIONS (role prompts, dispatch defaults, extension API).

## 0. Read pinned state

Read the "Sync state" table at the end of `pi/PORT-PLAN.md`. It pins the superpowers commit, pi-subagents version, and pi version this port was last verified against.

## 1. Superpowers content drift

    cd ~/Development/Projects/_temp/superpowers
    git fetch origin && git log --oneline <pinned-sha>..origin/main

If empty: no methodology drift, go to step 2. Otherwise:

    git diff --stat <pinned-sha>..origin/main -- skills/ .pi/

Map every changed file through PORT-PLAN.md's Coverage map (upstream skill → pi-* skill). For each mapped change decide: **adopt** (port the delta into the pi-* skill, applying the standard adaptation vocabulary — roles for Task-tool names, pi-* for superpowers:* citations), **adapt** (the idea applies but the mechanism differs on pi — write the pi version), or **skip** (Claude-Code-only concern; record why). Changes to upstream `.pi/extensions/superpowers.ts` diff directly against `pi/extensions/pi-bootstrap.ts`.

## 2. pi plugin version drift

    jq -r .version ~/.pi/agent/npm/node_modules/pi-subagents/package.json
    pi --version   # or: check lastChangelogVersion in ~/.pi/agent/settings.json

Compare against the pins. If pi-subagents moved, read its CHANGELOG.md between the versions, then run step 3 regardless of what the changelog claims. If pi moved, run step 4.

## 3. pi-subagents assumption checklist (the step that catches silent breakage)

The pi-* skills make these assertions about the installed plugin. Re-verify each against the actual files — do NOT trust the skills' own text:

- [ ] Roles: `ls ~/.pi/agent/npm/node_modules/pi-subagents/agents/` still matches the role list in `pi-sdd/SKILL.md` and `sdd-role-mapping.md`.
- [ ] `agents/worker.md` still does NOT carry TDD / commit cadence / self-review — the port supplies these via `pi-sdd/references/implementer-prompt.md`. If the role gained them, deduplicate (trim the template, not the role).
- [ ] `agents/reviewer.md` still has edit/write tools and still suggests corrective edits — the port counters this with explicit no-edit lines in both reviewer templates. If the role went read-only, the counter-lines can soften.
- [ ] Dispatch defaults in the pi-subagents README parameter table: `worktree: false`, `async: false`, packaged-role `defaultContext` values. `pi-parallel` and the role-mapping doc state these — fix them if the defaults changed.
- [ ] The `subagent` tool still accepts every parameter the skills use: agent, task, tasks, context, async, model, output, outputMode, concurrency, worktree, chain, expand, collect, maxItems.

## 4. pi extension API check

Verify `pi/extensions/pi-bootstrap.ts` and `pi/extensions/ai-memory.ts` against the installed types (`.../pi-coding-agent/dist/core/extensions/types.d.ts`): event names (`resources_discover`, `session_start`, `session_compact`, `agent_end`, `context`, `before_agent_start`), handler return shapes, and that `compactionSummary` is still a message role. Then `/reload` in a live pi session and confirm the startup header lists all skills and the bootstrap injects once.

## 5. Apply + verify

Make the decided edits. Then run the citation sweep — hits are acceptable only in Provenance footers, PORT-PLAN's history notes, and prose that describes lineage (e.g. "the well-known subagent-driven-development process contract"). Any hit that ROUTES the reader to an upstream skill — a REQUIRED SUB-SKILL line, a hand-off, a "use X" — is a failure:

    grep -rnE "superpowers:|finishing-a-development-branch|subagent-driven-development|dispatching-parallel-agents|requesting-code-review|receiving-code-review|using-git-worktrees|using-superpowers|writing-plans/SKILL" pi/skills/*/SKILL.md

And the frontmatter lint: every `pi/skills/*/SKILL.md` has `name:` matching its directory and a `description:` under 1024 chars.

## 6. Close the loop

Update PORT-PLAN.md's Sync state table (new SHAs/versions + today's date) and add a dated note describing what drifted and what was decided. Commit: `chore(pi): sync against superpowers <sha> / pi-subagents <ver>`. If any skill body changed behaviorally, queue a field re-test (PROMPT-TEST-E/F pattern) before marking the change stable.
