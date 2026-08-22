# Sweep 2026-08-05 — Plan 09: open findings + deferred-minor backlog clearance

Closes the two open findings and the worth-doing slice of the deferred-minor
backlog recorded across the plan 05-08 ledgers.

## Global Constraints

- `scripts/ai-stack` is POSIX sh with `set -eu`. No bashisms. No hardcoded
  checkout path — `ROOT` derives from the script's own location.
- `tests/install.test.sh` and `shared/hooks/load-ai-memory.sh` are POSIX sh too.
- Every commit uses Conventional Commits. One commit per task.
- `bash tests/run.sh` must exit 0 with all 13 suites PASS at the end of every
  task. `scripts/ai-stack verify` must exit 0.
- Baseline assertion counts to preserve or grow: install.test 101 assertions;
  statusline.test.mjs 270 checks; load-ai-memory.test.sh all green.
- Test-hygiene changes must be proven to still DISCRIMINATE, not merely stay
  green: for each change, run a negative control (plant the violation the
  assertion is supposed to catch, confirm it goes red and the runner exits
  non-zero). Prove the mutation diff is non-empty and the mutated code still
  runs before reading any test result.
- Never measure byte-level claims through `$( )` on both sides — write both
  sides to files and `cmp`.
- Use `grep -F` for literal code checks. `grep -E` with parens and `$` has
  misreported matches on this repo.
- When a claim in this plan conflicts with the live files, the files win —
  report the conflict, do not silently comply or silently deviate.

## Task 1: correct three stale prose/test-hygiene items

Three independent edits, bundled because each is small. One commit.

### 1a — `scripts/ai-stack` header documents the `node` dependency

The header comment (lines 2-7) documents only the GNU `readlink -f`
assumption. `node` is a hard dependency of the pi settings merge and check:
it is invoked at `scripts/ai-stack:168` (`install`, via `node - ... <<'JS'`)
and `scripts/ai-stack:256` (`verify`). Both call sites are guarded —
`need_node` at :46-:74 for install, an explicit `fail "node not found (needed
to check settings merge)"` at :252-:253 for verify — so this is a
documentation gap only, not a bug.

Add one comment line to the header block recording that `node` is required
for the pi `settings.json` merge/check, and that both call sites guard for it.
Keep the existing `readlink -f` line. Do not change any code.

### 1b — `tests/install.test.sh` FAKEBIN list and its comment

Current state at `tests/install.test.sh:200-206`:

```sh
# A PATH directory containing every tool the script needs EXCEPT node.
FAKEBIN="$TMP/fakebin"
mkdir -p "$FAKEBIN"
for t in sh dirname mkdir ln cp cmp cat readlink sed awk grep; do
  ln -s "$(command -v "$t")" "$FAKEBIN/$t"
done
```

Two problems, both verified against the live script:

1. **`sed` AND `grep` are both dead entries.** `scripts/ai-stack` invokes
   neither. (The one `grep -F sed` hit in the script is the substring "sed"
   inside the word "used" on comment line 40. `grep` has zero occurrences of
   any kind.) The backlog note recorded only `sed`; `grep` is a second
   instance of the same staleness. Drop both.
2. **The comment's completeness claim is false in a second way.** The script
   also invokes `mktemp` and `rm` (the `ensure_tmp` / `cleanup_tmp` pair), and
   neither is in FAKEBIN. The list is green only because `need_node`
   hard-exits before those are reached on this code path. So the list is
   "the tools this code path reaches before the node guard fires", not "every
   tool the script needs".

Do both: remove `sed` and `grep` from the loop, and replace the comment with
one that states what the list actually is and why `mktemp`/`rm` are absent.

Before implementing, establish empirically which entries are load-bearing:
remove each entry from the list one at a time, run the two FAKEBIN assertions
(`install --pi without node fails before any mutation` and `verify --pi
without node names node in the FAIL line`), and record which removals turn
them red. Report the resulting table. `sh` is expected to be load-bearing —
the script's `#!/usr/bin/env sh` shebang makes `env` look `sh` up on the
overridden PATH — confirm rather than assume.

Negative control for the final state: add `node` to the FAKEBIN list and
confirm both assertions go red and `tests/install.test.sh` exits non-zero.
That proves the assertions still discriminate on node's absence after the
list shrank.

### 1c — `pi/docs/FIELD-TEST-REPORT-I.md` I-1 mechanism is wrong

In the `- **I-1 (not a skill bug) ...**` bullet (line 49), this passage is
factually wrong:

> ...and re-runs that replay on `session_start`, `session_compact`, **and
> `session_tree`**. A subagent (`Agent`) dispatch creates a session-tree node
> → pi fires `session_tree` → `replayFromBranch` walks a child-branch view
> that lacks the parent's `todo` results → returns `EMPTY_STATE` → the store
> is wiped.

Verified against the installed `@earendil-works/pi-coding-agent` (0.83.0 when this plan was written; pi upgraded to 0.84.0 mid-execution and every claim below was re-verified against 0.84.0, where the cited line numbers shift):
`session_tree` has exactly ONE emission site, at
`dist/core/agent-session.js:2452-2458`, inside `async navigateTree()`
(declared at :2306) — i.e. `/tree` navigation only. `@tintinweb/pi-subagents`
references neither `session_tree` nor `sessionManager.branch()`. Subagent
dispatch does not fire the event.

Replace the wrong passage with a dated correction that:

- states the recorded mechanism is wrong, and cites the verification (single
  emission site inside `navigateTree()`, `/tree` only);
- offers the probable real mechanism as explicitly UNVERIFIED: a subagent runs
  under its own session, whose `session_start` replay finds no `todo` result on
  that branch and clobbers 1.20.0's single global state cell. This is
  consistent with every other fact the bullet already records (the global
  cell, the per-sid fix, the empirical wipe) but cannot be confirmed here
  because rpiv-todo is no longer installed. Do not present it as established.
- preserves, unchanged, everything in the bullet that IS empirically
  established: the store was wiped after subagent dispatch, and `main`'s
  per-sid isolation (`d05c1cd1`) fixed it end-to-end when overlaid.

Do not rewrite the rest of the bullet. Do not change any other bullet. This
is the doc's only `session_tree` mention — confirm that with `grep -F` before
and after.

## Task 2: extract `make_fixture_repo()` in `tests/install.test.sh`

Four near-duplicate fixture-repo scaffolds exist, each building a copied-script
fixture repo so `ROOT` derives from the fixture rather than the real checkout:

| name | line | dirs created | chmod +x | files |
|---|---|---|---|---|
| `RXFIX` / `FIXTURE_REPO` | ~265 | `scripts`, `reasonix`, `shared/agents`, `shared/skills` | yes | `reasonix/REASONIX.md` = `fixture REASONIX`, `reasonix/settings.example.json` = `{}`, `shared/agents/GLOBAL.md` = `fixture GLOBAL` |
| `HASH_REPO` | ~318 | `scripts`, `shared/agents`, `shared/skills`, `reasonix` | **no** | `shared/agents/GLOBAL.md` = `# fixture GLOBAL.md`, `reasonix/REASONIX.md` = `# fixture REASONIX.md`, `reasonix/settings.example.json` = `{}` |
| `FR` | ~335 | `scripts`, `pi/agents`, `shared/agents`, `reasonix` | **no** | `shared/agents/GLOBAL.md` = `# fixture GLOBAL.md`, `pi/web-search.example.json` = `{}`, `pi/settings.example.json` = a specific extensions JSON |
| `LEAKFR` | ~364 | `scripts`, `reasonix`, `shared/agents` | yes | `reasonix/REASONIX.md` = `fixture REASONIX`, `reasonix/settings.example.json` = `{}`, `shared/agents/GLOBAL.md` = `fixture GLOBAL` |

Add one `make_fixture_repo()` helper near the other test helpers and route all
four sites through it. Requirements:

- The common core is: `mkdir -p <dir>/scripts`, `cp "$SCRIPT"
  <dir>/scripts/ai-stack`, `chmod +x` it, and a `shared/agents/GLOBAL.md`.
- The per-site variance that is REAL must stay expressible: the reasonix
  bundle (`reasonix/REASONIX.md` + `reasonix/settings.example.json`), the
  `shared/skills` directory, and the pi bundle (`pi/agents` dir +
  `pi/web-search.example.json`). Model these as opt-in keyword arguments, not
  as four boolean positional parameters.
- `FR`'s `pi/settings.example.json` content is unique to that site — leave it
  written at the call site, not in the helper.
- The variance that is NOT real must be unified, with the unification noted in
  a comment: the `chmod +x` (`cp` already preserves the source's executable
  bit, so all four work today — the helper does it explicitly so the
  invocation-by-path technique is self-evident) and the two GLOBAL.md /
  REASONIX.md content spellings. Before unifying the file contents, prove no
  assertion depends on either spelling.
- `RXFIX`'s symlinked-`$HOME` layout (`ln -s "var_home/u" "$RXFIX/home_u"`) is
  load-bearing for the `home_canon` canonicalisation assertion. It is NOT part
  of the repo scaffold — leave it at the call site, above the helper call.

This is a refactor with no intended behaviour change, so the proof is
discrimination-preservation, not a new red test:

- `tests/install.test.sh` still reports 101 assertions, all passing.
- Negative control per fixture site: for each of the four, break the fixture
  the helper now builds (e.g. remove the copied script's executable bit, or
  delete `reasonix/REASONIX.md`) and confirm that site's assertions go red.
  A helper that silently builds a WRONG repo while every assertion still
  passes is the failure mode this control exists to catch.
- Print the mutation diff for each control and confirm it is non-empty before
  reading any test result.

## Task 3: `statusline.ts` footer interval hardening + dispose-comment correction

Two small changes in `pi/extensions/statusline.ts`, one commit.

Context, verified against the installed pi 0.83.0 before this task was written, and re-verified against 0.84.0 during execution after pi upgraded mid-session (line numbers below are the 0.83.0 ones; on 0.84.0 setExtensionFooter is :1731 and rpc setFooter :137, with the dispose ORDERING unchanged) — the numbers were current when this task was
written: `ctx.ui.setFooter(factory)` routes to `setExtensionFooter`
(`dist/modes/interactive/interactive-mode.js:1578`), whose FIRST action is
`if (this.customFooter?.dispose) this.customFooter.dispose();` — the old
footer is disposed BEFORE the new factory runs. RPC mode's `setFooter` is a
no-op (`dist/modes/rpc/rpc-mode.js:136`). So the double-mount interval leak
recorded as an open finding in the plan 07 ledger is UNREACHABLE on this pi:
`poll`, `tick`, and `unsubBranch` are always cleared before a replacement
footer exists. Do NOT build teardown machinery for it.

### 3a — `tick` needs a `.catch`

At `pi/extensions/statusline.ts:935-936`:

```ts
const poll = setInterval(() => void refreshQuota().then(() => tui.requestRender()).catch(() => {}), POLL_MS);
const tick = setInterval(() => tui.requestRender(), TICK_MS);
```

`poll` swallows a throwing `tui.requestRender()`; `tick` does not. A throw
inside a `setInterval` callback is an unhandled exception — this applies to
the LIVE footer, not only a stale one, so it is worth fixing on its own.
Wrap `tick`'s body so a throwing `requestRender` is swallowed the same way
`poll`'s is. Keep the 30s `TICK_MS` interval and the `clearInterval(tick)` in
`dispose()` exactly as they are.

Pin it with a test: the statusline suite already exercises the footer; add a
check that a `requestRender` which throws does not propagate out of the tick
callback. If the existing harness cannot reach the interval callback, pin the
smallest honest thing instead and say so in the report — do not fake a test
that asserts nothing.

### 3b — the dispose-ownership comment describes an impossible ordering

At `pi/extensions/statusline.ts:942-945`:

```ts
// Only release the handle THIS footer installed: a stale
// dispose (old footer torn down after a new one mounted)
// must not kill the fresh footer's re-renders.
if (requestRender === mine) requestRender = null;
```

Keep the guard — it is one comparison and cheap insurance if a host ever
disposes late. Correct the comment: on the installed pi `setExtensionFooter` disposes
old-before-new, so the "old footer torn down after a new one mounted" ordering
has no code path; the guard is defence-in-depth against a host that reorders,
not a fix for observed behaviour. Cite the verification the way the
`session_tree` comment at :983-:988 already does.

Suite must stay at 270 checks or grow, and `bash tests/run.sh` must exit 0.

## Assessed and deliberately NOT changed

Recorded here so a later sweep does not re-litigate them:

- **`--dry-run` link preview** — human partner's ruling: leave as-is. A
  faithful preview would duplicate `link()`'s three-way logic just to echo it.
- **`isPlainObject` duplicated across the two `node -` heredocs** — YAGNI. The
  two copies are byte-identical and one line; revisit only if they drift.
- **`load-ai-memory.sh`'s whitespace-only guard** — provably redundant after
  the body trim, but its comment (lines 122-135) already says so and argues
  for keeping it as an independent regression check on the trim. Replacing
  `tr -d '[:space:]'` with `[ -z "$body" ]` would delete that check and save
  nothing measurable. Keep, unchanged.
- The remaining cosmetic minors in the 05-08 ledgers (awk local hoisting,
  `${WEFT_GRAPH}` vs `$WEFT_GRAPH` spelling split, `HERE` left
  uncanonicalised, Task 9's shared-`$HOME` test block, the various
  imprecise-but-legitimate guard comments).
