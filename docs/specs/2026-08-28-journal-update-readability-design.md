# journal-update readability redesign

Date: 2026-08-28
Status: approved
Scope: the `journal-update` skill — `SKILL.md` plus its three shared references (`voice.md`, `conventions.md`, `page-archetypes.md`). No code. The references are symlinked into the sibling weft skills, so `retrofit` and the others pick the changes up automatically.

## Problem

The daily journal has become unreadable for its owner. 2026-08-27 ran to about 4,700 words. Single DONE bullets carry 10–13 sub-bullets of 40–80 words each. The register is compressed literary English — aphorisms, inversions, dropped subjects — which a non-native reader must decode sentence by sentence. The owner can only use the journal by asking an AI to re-explain it.

Root causes, all in the skill's own text:

1. `SKILL.md` Step 2 tells the model to capture enough that "a future-you can reconstruct the work without re-reading the diff". That is an archive mandate. It puts no ceiling on sub-bullet count or length, so all depth pools there.
2. `voice.md` says "terse" and shows clever examples, so the model optimizes for density and wit — harder to read than plain prose, especially for a non-native reader.
3. Entries narrate the AI session's machinery as if it were the owner's day: "all three lenses converged", "overrode the tests lens", agent codenames like COR/TTC/CRF.
4. The skill itself is heavy: 8,217 words across four files, with several rules stated in two or three places. The owner's entire 13-skill flow set is 6,382 words.

## Decisions

### 1. Purpose: journal, not archive

The journal answers, at a glance, what happened and why it mattered. The archive is git, the PR, and the commit message; the journal links to them and never duplicates them. Replace the "reconstruct without re-reading the diff" sentence in `SKILL.md` Step 2 with this purpose.

Dropped from journal content entirely: verification evidence, measurements, per-finding enumerations, dead-ends, mid-work reversals, process notes.

### 2. Hard cap

- At most **3 sub-bullets per DONE**. No exceptions — not for multi-round reviews, not for epic closes. Choosing which 3 is the skill's main distillation job. Priority order: the most important finding or fix, then why it mattered, then a lesson or TODO that clears the bar.
- Each sub-bullet is **1–2 plain sentences**, at most 2 rendered lines.
- The headline rule ("one breath", about 30 words) stays unchanged.
- Follow-up `TODO` bullets remain separate top-level bullets and do not count against the cap.

### 3. Plain voice

Rewrite the tone section of `voice.md`:

- Short sentences with subject, verb, object. Boring on purpose: if a sentence sounds quotable, rewrite it until it does not.
- Banned: aphorisms, inversions, dropped subjects, idioms, literary vocabulary ("moot", "vacuous", "earns its keep").
- Exact technical names stay exact. Jargon that names a real thing (`setState`, LFS, luma) is fine; jargon that decorates is not.
- Kept: lowercase casual register, `DONE`/`TODO` bullet anatomy, role prefixes (`fix —`, `why:`, `lesson:`, used loosely), wiki-links, one em-dash for trailing context.
- Severity emoji (🔴/🟡/⚠️/🚩) are dropped from the spec. With 3 one-line sub-bullets, order carries importance. (They were also hue-coded, which the owner's color vision reads poorly.)
- The plain-voice rules apply graph-wide — journal entries and pages alike — since `voice.md` is shared with `retrofit`.

### 4. Human point of view, work facts only

New rule in `voice.md`, alongside the existing first-person rules:

- The journal narrates what the owner did, found, and decided. AI agents, lenses, verifier passes, severity labels, and their codenames are how a session produced a finding — never part of the finding.
- Process observations are cut entirely, even when they say something real about the work (for example "my solo approve did not survive a second pass"). If removing the tooling leaves nothing, the sentence was process, not work.
- A sentence whose translation reduces to a plain work fact keeps the fact and loses the machinery: "three lenses converged on X" becomes "X"; "overrode two lenses' Important down to follow-up" becomes "filed both as follow-ups, not blockers — display-only paths".
- Exception: an entry whose subject is the tooling itself (for example `[[AI Stack]]` work on the review skills) may name lenses and agents, because there they are the work.

### 5. Lesson bar

The three tests (Surprise, Generalize, Recognize) stay. One addition: a lesson must be phrased as a plain instruction ("build the reviewer's fix before trusting it"), never as an aphorism ("a suggestion is still a hypothesis").

### 6. Slim all four files

Every rule gets exactly one home; other files point to it instead of restating. Rationale paragraphs, origin stories, and retired-rule history are deleted; the rule itself survives as one or two lines.

| File | Now | Target | What changes |
|---|---|---|---|
| `SKILL.md` | 3,078 w | ~700 w | Steps survive as short rules. The insertion-point logic (Step 5b), the env-var check, the date/timezone rule, and the diff-and-confirm step all stay — without their justification essays. Step 4's tag table and archetype list become a pointer to `page-archetypes.md`. |
| `voice.md` | 2,636 w | ~550 w | Rewritten around decisions 2–5. The sub-bullet role taxonomy, default orderings, bundling tests, and multi-part-intro trap shrink to a few lines — the hard cap does the work they used to do. A few verbatim good examples stay. |
| `conventions.md` | 1,028 w | ~450 w | All rules kept: never commit/sync, 2-space indentation, headings house style (now the single home for it), scan exclusions, AI-stock phrase blocklist, backtick-literal links, pattern substance bar. The retired `#NN` rule paragraph and Logseq history are deleted. |
| `page-archetypes.md` | 1,475 w | ~300 w | Scaffolds and tone notes deleted. What remains: one table — archetype, when to use it, tag prefix + lead-line pattern, and an exemplar page in the graph to mimic (Project/Service → `Authelia.md`, How-to → `Logseq Sync Using Git.md`, Evaluation → `Hermes Agent.md`, Person → `Jimmy.md`, stub → `Fedora Kinoite.md`, capture → `Inbox.md`). The real graph is the template; the skill already requires reading the closest pages before creating one. File naming and casing rules stay here as their single home. As built: the Project/Service exemplar is `Authelia.md`, not `OpenClaw.md` — review found `OpenClaw.md` and `Server Stack.md` are untagged root pages, so they contradicted the row's tagged lead-line pattern; the row now also notes that roots stay untagged. |

Hard ceiling: no file larger than 850 words (the largest flow skill). Targets above are guidance.

After the rewrite, grep the sibling weft skills' `SKILL.md` files for restatements that now contradict the shared references, and fix only the contradictions.

### 7. Out of scope

- Rewriting past journal days. That is a later `retrofit` job, after the new voice proves itself on a few fresh entries (the two-to-three clean field uses rule).
- The weft graph itself — no page or journal is edited by this change.
- `find-todo` and `retrofit` behavior beyond what the shared references carry automatically.

## Target example (approved)

This session, written under the new rules:

```markdown
## [[AI Stack]]
- DONE rewrote [[weft]]'s `journal-update` voice and cut its depth — a single day had grown to 4,700 words and I could no longer read my own journal
  - why: the skill told the model to write enough to "reconstruct the work without re-reading the diff". that made the journal a second archive, but the archive already exists in git and the PRs
  - fix — hard cap of 3 sub-bullets per DONE, each 1–2 plain sentences. plain English only: no aphorisms, no idioms, no AI process narration ("three lenses converged" is out), no severity emoji
  - TODO retrofit old journal days to the new voice once it has proven itself on a few fresh entries
```

## As built (2026-08-28)

Final word counts: SKILL.md 847, voice.md 737, conventions.md 441, page-archetypes.md 401 — 2,426 total, down from 8,217. Two small additions beyond the letter of the decisions, both from review rounds: the guard test's emoji check covers near-miss substitutes (🟠🟢✅❌ and the bare ⚠) rather than only the four named emoji, and voice.md's Formatting section points at `conventions.md` for indentation and the banned-phrase list so the write path still surfaces both rules. The sibling sweep also updated three stale section citations in `retrofit/SKILL.md` and aligned its process-bullet rule with decision 4.

## Success criteria

1. A day's journal is readable by the owner in one pass, without AI re-explanation.
2. No DONE bullet exceeds 3 sub-bullets; no sub-bullet exceeds 2 rendered lines.
3. No AI/tooling actors appear in project entries.
4. Each of the four files is at or under 850 words.
5. Every operational rule from the old files (env var, date pinning, insertion point, never commit, indentation, headings, backtick links, substance bar) still appears exactly once across the set.
