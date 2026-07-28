# model-ladder follow-ups — worktree-safe memory, upstream drift guard, tier reconciliation

**Date:** 2026-07-28
**Status:** Approved, not yet implemented
**Follows:** `2026-07-28-provider-aware-model-ladder-design.md` (merged as `c43ef0c`)
**Location:** `lib/ai-memory.ts`, `hooks/load-ai-memory.sh`,
`pi/extensions/model-ladder.ts`, `tests/ai-memory.test.mjs`,
`tests/load-ai-memory.test.sh`, `tests/model-ladder.test.mjs`,
`tests/explore-upstream-drift.test.mjs` (new), `tests/helpers/agent-md.mjs`
(new), `tests/run.sh`, `pi/README.md`, `.gitignore`

## Goal

Three parked follow-ups from the provider-aware model ladder. They share no
code and are sequenced by risk, cheapest and most enabling first. The handoff
brief numbered these 4, 2 and 3; this document renumbers them 1, 2 and 3 in
execution order and refers to them by the new numbers throughout:

1. **Worktree-safe project key.** `tests/run.sh` aborts inside any git worktree,
   which is why the ladder work ran on a branch in the main checkout. The test
   is brittle, but the code under it is *also* wrong in a worktree, and that
   silently drops project-scoped AI memory.
2. **Upstream drift guard.** `pi/agents/Explore.md` is a whole-object
   replacement of tintinweb's built-in, frozen at the version it was copied
   from. A README sentence asks for a manual diff on every package bump and
   nothing enforces it.
3. **Tier reconciliation.** The ladder's dispatch doctrine offers two rungs;
   its main consumer speaks in three and floors reviewers at *mid*. For the
   commonest case the two documents give opposite defaults.

A fourth candidate — hard enforcement of provider-correct dispatch — is
explicitly **out of scope** here and gets its own spec. Its analysis is
recorded in the appendix so it is not re-derived.

Non-goals: the statusline; the ladder's `CATALOGS` structure (unchanged);
adding providers; any behavior change to how `sliceHubForProject` matches
section names.

## Background

Everything below was verified against the installed sources and against real
git fixtures on 2026-07-28, not recalled. Versions: pi 0.82.1
(`@earendil-works/pi-coding-agent` and its bundled
`@earendil-works/pi-agent-core`), `@tintinweb/pi-subagents` 0.14.3,
`obra/superpowers` at `3dcbd5c`, git 2.55.0, Node v24.15.0.

### The worktree failure is two bugs, not one

`tests/run.sh` is `set -eu` and runs `ai-memory.test.mjs` second. Reproduced in
a real detached worktree: exactly **one** check fails —
`projectKey: git repo basename` (`tests/ai-memory.test.mjs:54`), which asserts
the checkout directory basename is the literal `"ai-stack"` — and the runner
aborts having reached 43 of 204 checks. `opencode-plugin`, `statusline` and
`model-ladder` never execute. Streams were captured separately; stderr was
empty.

That is the *test* bug. Underneath it, `gitRepoName`
(`lib/ai-memory.ts:29-37`) walks up to the nearest ancestor containing `.git`
and returns that directory's basename. In a linked worktree `.git` is a
**gitfile**, `fs.existsSync` returns true for it, and the function returns the
*worktree* directory name. So `projectKey` (`:40-42`) in a worktree named
`fruit-tracker-feature-x` normalizes to `fruittrackerfeaturex`, matches no hub
heading, and the `## [[Fruit Tracker]]` section silently stops being injected.

`hooks/load-ai-memory.sh:21-24` shares the defect by a different route:
`git rev-parse --show-toplevel` returns the *worktree* root, not the main
repository. So all three harnesses — the pi extension and the OpenCode plugin
via `lib/ai-memory.ts`, Claude Code via the awk hook — degrade identically.

**Live impact, stated precisely.** The hub currently carries sections for
`Klik App`, `Server Stack`, `Fruit Tracker`, `ZapBeam`, `weft`,
`Smart Water Meter`, `XLChecker`, `Electra`, `Other` and `Global`. There is
**no** `## [[AI Stack]]` section, so for this repo the effect today is nil —
only `Global` was ever going to load. It is live for any repo that *does* have
a section, `Fruit Tracker` foremost. Fixing only the test would leave that in
place, which is why the behavior fix is in scope.

### The two git shapes a gitfile can point at

Both were probed by constructing real fixtures, because the two cases differ in
a way that breaks a naive fix.

A **linked worktree** (`git worktree add`) writes an *absolute* gitdir:

```
gitdir: /var/home/user/Development/Projects/fiatcode/ai-stack/.git/worktrees/<name>
```

and that directory contains a `commondir` file whose bytes are `../..\n`,
resolving against the gitdir to the main repository's `.git`.

A **submodule** writes a *relative* gitdir:

```
gitdir: ../../.git/modules/vendor/mylib
```

and that directory has **no `commondir` file** — it holds `config`,
`description`, `HEAD`, `hooks`, `index`, `info`, `logs`, `objects`,
`packed-refs`, `refs`.

Two consequences that shape the fix:

- The gitdir path must be resolved **relative to the directory containing
  `.git`**. A fix that assumes the absolute form works on worktrees and breaks
  on submodules.
- The presence of `commondir` is what distinguishes a worktree from a
  submodule. That distinction matters because the correct answers differ: a
  worktree should report its *main repository's* name, a submodule its *own* —
  a submodule is a genuinely different project with a right to its own memory
  section.

### The shell must detect `commondir` too — approximating the TypeScript's results is not enough

**Superseded rule, recorded because it shipped and then had to be withdrawn.**
The first implementation read `git rev-parse --path-format=absolute
--git-common-dir` (`--path-format` needed because the flag alone returns a bare
`.git` in the main checkout; it requires git ≥ 2.31) and then applied a basename
rule: when `basename(common)` is `.git`, take `basename(dirname(common))`,
otherwise `basename(common)` with a trailing `.git` stripped. Probed values:

| context | `--path-format=absolute --git-common-dir` |
| --- | --- |
| main checkout | `/…/ai-stack/.git` |
| linked worktree | `/…/ai-stack/.git` |
| submodule | `/…/super/.git/modules/vendor/mylib` |
| superproject | `/…/super/.git` |

That rule agreed with the TypeScript on all seven originally probed cases, and
the spec recorded honestly that it did so *by a different mechanism* — the
TypeScript by finding no `commondir`, the shell by the basename rule. **Agreeing
by a different mechanism turned out to be the defect, not a footnote.** Two bugs
followed, both reproduced on git 2.55.0:

1. **`--git-common-dir` names the gitdir, and gitdir names do not track
   working-tree paths.** `.git/modules/<name>` is keyed by submodule *name*, not
   path. Three shapes disagree:

   | shape | TypeScript | superseded shell rule |
   | --- | --- | --- |
   | submodule added with `--name` ≠ path | `libfoo` | `weirdname` |
   | submodule moved with `git mv` | `newpath` | `oldpath` |
   | `git init --separate-git-dir` | `sepwork` | `elsewhere-foo` |

   `git mv` on a submodule is ordinary maintenance, and the split is permanent:
   Claude Code would inject one project's memory while pi and OpenCode inject
   another's. The original seven-case fixture set contained none of these three,
   which is why it passed.

2. **The git < 2.31 fallback was dead code that made things worse.**
   `git rev-parse` **echoes an unrecognized option and exits 0** — verified:
   `git rev-parse --nonsense-flag --git-common-dir` prints `--nonsense-flag`
   then the path, exit 0. So on old git `$common` is non-empty garbage, the
   `--show-toplevel` branch is unreachable, `basename` rejects a `--`-leading
   argument and writes `basename: unrecognized option` to **stderr on every
   session start** (the `2>/dev/null` covers only the `git` call), and `key` ends
   up empty — dropping the project section in *every* repo, not just worktrees.

The replacement mirrors the TypeScript's **mechanism**: read
`git rev-parse --absolute-git-dir`, then test for a `commondir` file inside it,
exactly as `mainRepoFromGitfile` does. A linked worktree has one and resolves
through it to the main repo; a submodule has none and falls through to
`--show-toplevel`, the working-tree root. The `-f` test is also what makes the
fallback genuinely reachable: a pre-2.13 git echoes `--absolute-git-dir`, which
fails the file test and falls through silently instead of poisoning `basename`.

Both implementations were then run against the same **nine** shapes and agreed on
every one: main checkout, worktree nested subdir, linked worktree, submodule with
name == path, submodule with `--name` ≠ path, submodule after `git mv`,
`--separate-git-dir`, worktree of a bare repo, and no repository at all.

### The upstream override is byte-identical today, and importable

`pi/agents/Explore.md` was compared field-by-field against the installed
built-in. `description`, `builtinToolNames`, the prompt body and `promptMode`
all match exactly at 0.14.3, and upstream still carries
`model: "anthropic/claude-haiku-4-5"` (`default-agents.ts:33-40`).

The guard does **not** need to parse TypeScript. Two probes settled the
mechanism:

- Importing `src/default-agents.ts` directly fails —
  `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`. Node refuses type-stripping
  for files under `node_modules`, so the trick the rest of this suite relies on
  is unavailable here.
- `dist/default-agents.js` is plain ESM and imports cleanly, yielding the real
  `DEFAULT_AGENTS` Map with all ten config keys intact.

So the guard imports the built artifact and compares real values. No regex over
a template literal, no reimplementation of upstream's shape.

The package root is resolved as
`${PI_CODING_AGENT_DIR:-~/.pi/agent}/npm/node_modules/@tintinweb/pi-subagents`,
honoring the same environment variable `custom-agents.ts:24` reads through
`getAgentDir()`.

### The doctrine and its consumer disagree about tiers

`doctrine()` (`pi/extensions/model-ladder.ts:65-68`) renders two rungs and says
"default it to the **cheapest tier that fits the job**".

Its main consumer is superpowers' `subagent-driven-development`, whose
"Model Selection" section (`SKILL.md:157-193`) is three-tier — cheap /
standard / most capable — and states at `:183-184`:

> Use a mid-tier model as the floor for reviewers and for implementers working
> from prose descriptions.

Unsatisfiable against two rungs. The reader must decide whether "mid" collapses
downward or upward, and the two documents currently imply opposite defaults for
the commonest dispatch there is.

The resolution turns on *why* SKILL.md sets that floor. Its stated rationale
(`:181-183`) is turn count: "the cheapest models routinely take 2-3× the turns
on multi-step work — costing more overall". That hazard belongs to
bottom-tier models. Neither of our cheap rungs is one: Z.ai positions `glm-4.7`
as "comparable to Claude Sonnet" and "recommended for daily development tasks"
(the table in the preceding spec, sourced from `docs.z.ai`).

So the correct reconciliation is not "this harness has two tiers, treat cheap
as mid" — which concedes that our cheap rung carries the hazard the floor
exists to avoid. The floor is satisfied **structurally**: nothing on the list
sits below the cheap rung, so a mid-tier floor cannot push a dispatch up to the
top rung. That framing is true by construction of `CATALOGS`, holds identically
for both providers, and — unlike asserting a capability class — requires no
positioning claim for `MiniMax-M2.7`, for which none is sourced.

The Z.ai evidence still matters, but as *supporting* material rather than the
mechanism: it is why resolving downward is right rather than a cost dodge, and
it belongs on the `zai` rung where it is sourced.

## Architecture

### 1. `lib/ai-memory.ts` — worktree-aware `gitRepoName`

`projectKey`, `hubPath`, `sliceHubForProject` and `memoryBlock` keep their
signatures and behavior. Only `gitRepoName` changes, plus one private helper:

```ts
/** Directory name of the nearest ancestor repo, or "". */
function gitRepoName(startDir: string): string;

/**
 * Main-repository name for a `.git` *file*, or null when the gitfile does not
 * describe a linked worktree (submodules have no `commondir`).
 */
function mainRepoFromGitfile(dir: string, marker: string): string | null;
```

`gitRepoName` walks up as today, but `statSync`s the `.git` marker instead of
`existsSync`. A directory returns `basename(dir)` — unchanged. A file delegates
to `mainRepoFromGitfile` and falls back to `basename(dir)` when that returns
null, so submodules and any unrecognized gitfile keep today's answer.

`mainRepoFromGitfile` parses `gitdir:`, resolves it with
`path.resolve(dir, …)` so both the absolute and relative forms work, looks for
`commondir`, and resolves that against the gitdir. It returns
`basename(dirname(common))` when `basename(common)` is `.git`, else
`basename(common)` with a trailing `.git` stripped — the bare-repo-worktree
case. Every failure path returns null rather than throwing; a malformed gitfile
must degrade to the current answer, never break session start.

No new imports: `fs` and `path` are already module-scope in this file, which is
plain runtime TypeScript rather than an extension entry point.

### 2. `hooks/load-ai-memory.sh` — the same rule in `sh`

Lines 21-24 become:

```sh
key="${WEFT_PROJECT:-}"
if [ -z "$key" ]; then
	gitdir=$(git rev-parse --absolute-git-dir 2>/dev/null)
	if [ -n "$gitdir" ] && [ -f "$gitdir/commondir" ]; then
		common=$(CDPATH= cd -- "$gitdir" 2>/dev/null && CDPATH= cd -- "$(cat commondir)" 2>/dev/null && pwd)
		# ".../<repo>/.git" -> "<repo>"; a bare "<repo>.git" -> "<repo>".
		if [ "$(basename "$common")" = ".git" ]; then
			key=$(basename "$(dirname "$common")")
		else
			key=$(basename "$common" .git)
		fi
	else
		top=$(git rev-parse --show-toplevel 2>/dev/null) && key=$(basename "$top")
	fi
fi
```

The `commondir` file test — not `--git-common-dir` — is the load-bearing choice,
for the two reasons recorded in the background section: gitdir names do not track
working-tree paths, and the `-f` test is what keeps the old-git fallback
reachable given that `git rev-parse` echoes unrecognized options and exits 0.
The `else` branch therefore serves both a submodule (no `commondir`, and its own
working-tree root is the right answer) and a pre-2.13 git, with no version
detection.

The header comment states what is true: a linked worktree resolves to its main
repository, a submodule keeps its own name, any other shape falls back to the
working-tree root. It claims **no** `--path-format`/2.31 requirement and no
graceful-fallthrough-to-worktree-blind behavior — neither survived.

### 3. `tests/helpers/agent-md.mjs` — shared frontmatter reader

Two test files now need to read `pi/agents/Explore.md`'s frontmatter, and a
subtly-diverging second parser is the failure mode this repo has already been
bitten by. One helper, first entry in a new `tests/helpers/` directory:

```js
/** { frontmatter: Record<string,string>, keys: string[], body: string } */
export function readAgentMd(filePath);
```

It splits on the `---` fences, drops blank lines and YAML comments, and
key-splits on the first `:`. `keys` preserves the raw non-comment lines so
`model-ladder.test.mjs` keeps its existing "no `model:` key" style of
assertion; `frontmatter` gives the drift guard values to compare; `body` is the
post-fence remainder, trimmed to match how `custom-agents.ts:76` derives
`systemPrompt`.

The helper is deliberately *not* a YAML parser. It returns raw string values and
leaves interpretation to callers, so it stays useful for both the
keys-present style and the value-comparison style of assertion.

The quoting assumption is asserted by the consumer that depends on it: the
drift guard checks that `description`'s raw value begins with `"` before
`JSON.parse`ing it, and fails with a message naming the reformat. A future
change to a YAML block scalar therefore goes red loudly instead of
mis-comparing in silence.

`model-ladder.test.mjs:92-107` is rewritten onto the helper with its
assertions unchanged in meaning.

### 4. `tests/explore-upstream-drift.test.mjs` — the guard

A separate file rather than an addition to `model-ladder.test.mjs`, because it
is the only suite member that can legitimately run zero checks, and mixing that
into another file's `n/n passed` line makes a skip indistinguishable from a
pass.

Resolve the package root; when `dist/default-agents.js` is absent, print a
one-line note explaining what was skipped and why, and exit 0. Otherwise
`await import()` it, take `DEFAULT_AGENTS.get("Explore")`, read our override
through the helper, and assert:

- upstream still **defines** an `Explore` agent at all — `DEFAULT_AGENTS.get`
  returned something. Checked first and hard-exits, because every assertion
  below dereferences it, and "upstream dropped Explore" leaves our override
  unanchored rather than merely drifted.
- `description` — exact match against upstream, preceded by a check that our raw
  value is still a JSON-quoted scalar, so a reformat to a YAML block scalar goes
  red loudly instead of comparing a mangled string.
- `tools` CSV, split and trimmed, equals upstream `builtinToolNames`
  element-wise and in order.
- `body` equals upstream `systemPrompt` exactly.
- `display_name` equals upstream `displayName`.
- `prompt_mode`, mapped the way `custom-agents.ts:77` maps it, equals upstream
  `promptMode`.
- upstream still grants `extensions: true` and `skills: true` (unscoped). Our
  override declares neither key, so both resolve through
  `inheritField(undefined)` → `true` (`custom-agents.ts:67,69`) and coincide with
  upstream only by luck. If upstream narrows either to a scoped list or `false`,
  our override silently keeps the permissive `true` — the same failure shape as
  the model pin, for tool and skill scoping instead of the model tier.
- upstream `model` is still exactly `"anthropic/claude-haiku-4-5"`.
- upstream's **defined key set** is exactly the eight compared fields plus
  `name` and `isDefault`. See below.

The `model` assertion is the one that earns the file. Every other value check
catches cosmetic drift; this one fires when upstream drops or repoints the pin,
which is the change that turns our override from a fix into pure liability and
makes every comment justifying it wrong. Its failure message says so.

The key-set assertion closes a class the named comparisons structurally cannot
cover: an **added** upstream field. `Explore` has exactly ten defined keys at
0.14.3, so the named checks are complete *now*, with nothing keeping them
complete. If 0.15 adds `thinking`, `maxTurns` or `disallowedTools`, whole-object
replacement resolves it to `undefined` in our override, the field is silently
lost, and every check above stays green. `name` and `isDefault` are the only
ignorable keys — `name` is the Map key Explore is looked up by, `isDefault` is
upstream bookkeeping — and the failure message names both remedies: compare the
new key, or add it to `IGNORED` with a reason. The `extensions`/`skills` checks
were this same bug found one instance at a time.

Drift **fails** rather than warns. The remedy is a re-copy plus a look at the
diff, and a warning in a 200-check suite is a warning nobody reads.

### 5. `pi/extensions/model-ladder.ts` — the tier clause

`CATALOGS`, `buildLadder`, the handler and the module header's ordering
rationale are untouched. Four text edits:

`doctrine()` gains a third paragraph, provider-independent so it renders
identically for both catalogs, inserted before the existing `Explore`
paragraph:

```
This harness exposes two rungs, not three. When a skill sets a *mid-tier floor*
— superpowers' subagent-driven-development floors reviewers and prose-driven
implementers there — the cheap rung satisfies it: nothing on this list sits
below it, so the floor cannot push you up to the top rung. Treat it as a floor
and not a ceiling — step up when the diff or the decision carries real risk,
not for every review.
```

This wording is the third draft, and the two it replaces were discarded by the
mandated read-it-as-the-model step rather than by review:

- Draft 1 asserted "the cheap rung is a **mid-tier** model, not a bottom-tier
  one". Rendered in place, it **contradicted the paragraph above it**, which
  says "step up a tier for review/reasoning" — one paragraph told the reader to
  escalate reviews, the next told them the cheap rung was fine for reviewers.
- Draft 2 fixed the contradiction with an explicit floor-not-ceiling sentence
  but kept the capability assertion, which on the `minimax` render became an
  unsourced claim about `MiniMax-M2.7`.

The third draft resolves both: it is structural, so it neither contradicts the
escalation advice nor claims a capability class. Recorded because substring
assertions would have passed on all three.

**Paragraph 2 is narrowed in place, and the new clause is not sufficient without
it.** Draft 1 was rejected for contradicting paragraph 2's "step up a tier for
review/reasoning"; the structural framing removes the *capability claim* but not
that contradiction. On a two-rung ladder "step up a tier" from the cheap rung
means the top rung, so read alone paragraph 2 still sends **every** review to the
strong model, while the new paragraph says the cheap rung satisfies the floor and
to step up "not for every review" — contradictory on the commonest dispatch there
is, in prompt text a model reads top to bottom. Exactly one substring changes:

```
from: and step up a tier for review/reasoning or when a cheaper tier gets stuck.
to:   and step up a tier for judgment-heavy work or when a cheaper tier gets stuck.
```

"judgment-heavy" is already the vocabulary of rung 1 in both catalogs, so this
adds no new concept. Both renders were re-read end to end after the change: the
categorical review trigger is gone, paragraph 4 governs review escalation alone,
the `minimax` render still makes no capability claim about `MiniMax-M2.7`, and
each render still ends with its own provider's cheap ref. A negative assertion in
`tests/model-ladder.test.mjs` — neither render contains `mid-tier model` — pins
the structural framing against a regression to the rejected drafts, which every
existing substring check would have accepted.

The module header gains a closing paragraph, since the header is what a future
editor reads before touching `CATALOGS` and the asymmetry below is otherwise
unexplained: the doctrine resolves the three-tier vocabulary onto two rungs
structurally, deliberately avoiding any capability claim, and only the `zai`
cheap rung carries one because only it has a source.

The `zai` cheap rung gains the sourced positioning claim:

```
2. `zai/glm-4.7` — cheap and fast, 1× plan quota; comparable to Claude Sonnet
   and Z.ai's own recommendation for routine development. Use for bulk
   implementation and mechanical work.
```

The `minimax` rungs are **unchanged**. There is no sourced positioning claim
for `MiniMax-M2.7` — the preceding spec records only that the registry lists M3
and M2.7 at identical token cost and that the user verified M2.7 as cheaper on
their plan. Asserting a capability class for it would be model recall, which is
what the module header forbids. The asymmetry is deliberate and only works
because the doctrine clause is structural: it carries the reconciliation for
both providers without claiming anything about either model, and only `zai`
carries sourced evidence for why resolving downward is sound.

### 6. Docs

`pi/README.md:75-76` — the "Diff it against upstream whenever
`@tintinweb/pi-subagents` is bumped" sentence names
`tests/explore-upstream-drift.test.mjs` and states that the guard skips when
the package is absent.

`pi/README.md:24-28` — the `ai-memory.ts` bullet notes that a linked worktree
resolves to its main repository, so a worktree keeps the parent project's
memory.

`tests/run.sh` — the new file is appended after `model-ladder.test.mjs`.

`.gitignore` — `.worktrees/` is ignored, so item 1's worktree verification (and
the follow-up work it enables) runs project-locally instead of from a sibling
checkout. Deliberately project-local rather than outside the tree: this repo is
symlinked into `~/.pi`, `~/.claude` and `~/.config/opencode`, so a sibling
checkout is easy to lose track of. The entry is what makes verification step 2
below routine rather than a one-off setup.

## Testing

TDD throughout, red first. Conventions unchanged: dependency-free Node, native
TS type-stripping for repo `.ts`, tab indentation, `check(name, cond)`.

### `tests/ai-memory.test.mjs`

Line 54's `=== "ai-stack"` assertion is **deleted**, not adjusted. Replacing a
hardcoded name with a computed one would be tautological. In its place, real
git fixtures built under `fs.mkdtempSync` in a `try`/`finally` that removes
them — the same shape `tests/load-ai-memory.test.sh:50-58` already uses, which
is why the shell suite passes in a worktree today.

Fixtures and expectations, mirroring the probe set:

- plain repo (`git init`) → own basename
- nested subdirectory of that repo → repo basename
- linked worktree (`git worktree add`, needs one `--allow-empty` commit first)
  → **main** repo basename
- nested subdirectory of the worktree → main repo basename
- submodule (`submodule add` with `protocol.file.allow=always`) → the
  submodule's own basename
- the superproject → superproject basename
- a worktree of a **bare** repo (`clone --bare` + `worktree add`) → the repo name
  with `.git` stripped, the only case reaching that branch of
  `mainRepoFromGitfile`
- a directory under no repository → `""`. Rooted at a directory the test creates
  inside the sandbox, **not** `os.tmpdir()` itself: asserting on an ambient path
  silently depends on `$TMPDIR` never sitting inside a repo, the same environment
  coupling as the hardcoded `"ai-stack"` this suite removes. The premise is
  asserted as its own check by walking up from the sandbox for a `.git`, so a
  sandbox that *does* sit inside a repo fails on the premise by name instead of
  looking like a behavior regression.
- `WEFT_PROJECT` still wins over all of the above

Fixtures are constructed by invoking real `git`, not by hand-writing gitfile
bytes, so the test exercises the shapes git actually produces. A malformed
gitfile case is hand-written, since git will not produce one: a `.git` file
whose contents are garbage must yield the containing directory's basename
rather than throwing.

### `tests/load-ai-memory.test.sh`

The existing temp-repo block gains a worktree case: commit, `git worktree add`
a directory named something *other* than the hub section it must match, run the
hook from inside it, and assert the parent project's section is present. Plus a
submodule case asserting the submodule keeps its own key, which is what pins
the shell rule against the `vendor`-instead-of-`mylib` regression.

Those two shapes are **not sufficient** — they are exactly what the superseded
rule also passed. Four more cases, each with the working tree at a directory
named `weft` and the gitdir under some other name, so a correct answer selects
`## [[weft]]` and a wrong one selects nothing at all: submodule added with
`--name` ≠ path, submodule relocated with `git mv`, `git init
--separate-git-dir`, and a worktree of a bare repo (`clone --bare` +
`worktree add`, the only shape reaching the `basename … .git` strip, uncovered in
both suites). The first three go red against the superseded rule and green
against the `commondir` one; the fourth passes under both and is pure coverage.

The fixture block also exports `GIT_CONFIG_GLOBAL=/dev/null` and
`GIT_CONFIG_SYSTEM=/dev/null`, matching what the TypeScript fixtures already
pass per invocation. The key under test is derived from git's own layout, so an
ambient `core.worktree` or init template could skew these on another machine.

### `tests/explore-upstream-drift.test.mjs`

Because the guard's whole purpose is to fail on drift, the red phase cannot be
"assert equality and watch it pass". Each assertion is proven live by mutating
one side in a scratch copy and confirming the guard goes red, then restoring —
the description, the tool list, one body character, and the upstream pin value.
The skip path is proven by pointing `PI_CODING_AGENT_DIR` at an empty
directory and confirming a printed note, zero checks, and exit 0.

### `tests/model-ladder.test.mjs`

New assertions for the tier clause, rendered for **both** providers: the clause
is present in each, and no `minimax` rung asserts a Sonnet-class claim. The
existing 31 checks keep passing unchanged.

Substring assertions are not sufficient on their own here. Per the definition
of done, both rendered ladders are printed in full and read end to end as the
receiving model would. That reading is a distinct, non-skippable step of the
item 3 task in the implementation plan, and the plan carries the full rendered
text for both providers so a later reader can see what was actually injected
rather than inferring it from `check` names.

### Running the suite

Verification is in three places, and the worktree one is the point of item 1:

1. `sh tests/run.sh` green in the main checkout. The count moves off 204 — item
   1 removes one check and adds several, item 2 adds a file — so the plan
   records the new number rather than carrying the old one forward.
2. `sh tests/run.sh` green inside a git worktree whose directory is **not**
   named `ai-stack`, verified by using such a name rather than by renaming a
   worktree afterwards.
3. Green in a fresh clone, with `PI_CODING_AGENT_DIR` pointed somewhere empty,
   to prove the drift guard's skip path does not fail a machine that has no
   `@tintinweb/pi-subagents` on disk.

## Live verification checklist

Not unit-testable; the user runs these.

1. In a worktree of a repo that **has** a hub section (e.g. `Fruit Tracker`),
   with the directory named something other than the repo, start a Claude Code
   session and confirm the injected memory carries that project's section. This
   is the awk hook path and the actual regression being fixed.
2. Same worktree, start a pi session and confirm the same section appears. This
   is the `lib/ai-memory.ts` path through `pi/extensions/ai-memory.ts`.
3. In a submodule checkout, confirm the key is the submodule's own name — i.e.
   the parent project's section does *not* leak in.
4. In a `zai/glm-5.2` pi session, dump the system prompt and read the ladder
   end to end: two rungs, the tier clause present, `glm-4.7` described as
   Sonnet-comparable.
5. `/model` to a `minimax/*` model mid-session and re-read: the tier clause is
   present and no Sonnet-class claim attaches to `MiniMax-M2.7`.
6. Run one superpowers `subagent-driven-development` task and confirm reviewers
   dispatch to the cheap rung rather than the top rung — the behavior change
   item 3 is buying.

## Alternatives considered and rejected

**Fix the test only, record the behavior bug in the weft backlog.** Smallest
diff and it does unblock worktree development. Rejected: the test failure is
what has been suppressing discovery of the memory drop, so fixing the test
alone actively removes the signal while leaving the defect. It is live for
`Fruit Tracker` today.

**Fix `lib/ai-memory.ts` only and leave the awk hook.** Rejected: the module
header names the hook as the third implementation of one contract and says to
keep them in step. Desyncing it deliberately, in the same change that fixes the
other two, is how the next reader gets misled.

**Resolve worktrees by string-stripping `/worktrees/<name>` from the gitdir.**
Rejected in favor of reading `commondir`, which is what git itself writes for
the purpose, and which additionally distinguishes worktrees from submodules for
free. String-stripping gets the submodule case wrong.

**Set `WEFT_PROJECT` per worktree as the escape hatch.** It already works and
needs no code. Rejected as the primary fix: it is manual per-worktree friction
on every new worktree in every repo, and silent when forgotten. It remains
available and its precedence is unchanged.

**Fold the drift guard into `model-ladder.test.mjs`.** Rejected: a
conditionally-skipping file inside another file's pass count makes "skipped"
and "passed" indistinguishable in the runner output.

**Parse `src/default-agents.ts` with a regex.** The brief's original
suggestion. Rejected once `dist/default-agents.js` proved importable — real
values beat a regex over a template literal, and Node refuses type-stripping
under `node_modules` anyway.

**Warn instead of failing on drift.** Rejected: a warning inside a 200-check
suite is not read, and the remedy (re-copy the built-in, look at the diff) is
cheap enough to be worth an interrupt.

**Reconcile item 3 as "two tiers only, treat the cheap rung as both cheap and
mid".** The brief's proposed clause. Rejected on reasoning rather than outcome:
it resolves to the same rung, but concedes that our cheap rung carries the
turn-count hazard SKILL.md's floor exists to avoid.

**Assert in the doctrine that the cheap rung is a mid-tier model.** The first
two drafts of the replacement clause. Rejected for the two defects recorded in
the architecture section above — a contradiction with the escalation advice one
paragraph up, and an unsourced capability claim on the `minimax` render. The
structural framing gets the same dispatch outcome with neither.

**Add a `mid` rung to both catalogs.** Rejected for `zai` by the preceding
spec's own analysis: `glm-5-turbo` deducts the same 2-3× as `glm-5.2`, so it is
not a cheaper rung and a rung that does not change the cost calculus is noise.
No candidate exists for `minimax`.

## Appendix — hard enforcement of provider-correct dispatch (deferred)

Recorded so the analysis survives; **not** implemented by this spec.

The guarantee the ladder provides is advisory. A controller that actively names
an off-provider model — `model: minimax/MiniMax-M2.7` from a `zai` session —
resolves successfully, because every authenticated provider resolves, and
reproduces the original cross-provider bug.

### `enabledModels` + `scopeModels` cannot express it

Verified. `enabledModels` is **pi core's own setting**, not a pi-subagents one:
`enabled-models.ts:41-46` reads `<cwd>/.pi/settings.json` then
`<agentDir>/settings.json` — the same files pi's `/scoped-models` picker
writes. It is a static array and therefore cannot express "only the currently
active provider's models". The three configurations are each self-defeating:

- zai-only → real enforcement, but the main loop can no longer `/model` to
  MiniMax, undoing what `c43ef0c` shipped.
- both providers → `/model` stays free, but both are in scope, so the scope
  check permits exactly the cross-provider dispatch that needed blocking. Zero
  enforcement gain, since the models it *would* block (`anthropic/*`,
  `openrouter/*`) already fail to resolve for want of auth.
- project-local `.pi/settings.json` → the only non-self-defeating variant, but
  per-repo and it does not generalize.

The scope check itself is at `index.ts:1105-1123`: caller-supplied
out-of-scope is a hard `textResult` error, frontmatter-pinned or
parent-inherited is warn-and-proceed. Currently inert here — the live
`~/.pi/agent/settings.json` has no `enabledModels`, and no `subagents.json`
exists, so `scopeModels` is false.

**A live trap worth knowing regardless.** pi core's scoping supports globs
(`zai/*`), bare ids and `:thinking` suffixes. pi-subagents' `resolveExact`
(`enabled-models.ts:161-178`) returns early on any pattern without a slash and
matches `provider/modelId` **exactly**, silently dropping the other forms —
its own docstring (`:11-22`) says so. A hand-written `zai/*` resolves to an
empty allowed set, and `if (allowed && …)` degrades the check to a no-op. Two
consumers of one setting disagree silently, in the direction of no
enforcement.

### A path that does work: the `tool_call` event

pi's `tool_call` fires before any tool executes, including pi-subagents'
`Agent` tool (registered under that exact name,
`agent-runner.ts:35-39`), and carries validated, mutable args
(`core/extensions/types.d.ts:678-684`). Returning
`{ block: true, reason }` (`:772-776`) becomes an **error tool result carrying
our reason string** — `pi-agent-core/dist/agent-loop.js:405-425` — so the
controller sees it and can retry. `ctx.model` and `ctx.modelRegistry` are both
on `ExtensionContext` (`:208-241`), making the check provider-aware and live.

That is the dynamic enforcement `enabledModels` structurally cannot provide:
no settings file, no per-repo scoping, no constraint on `/model`, roughly
twenty lines in an extension already owned here.

Known caveats for that spec to resolve: it would be **stricter than pi**,
since the `model` param also accepts fuzzy names like `"haiku"` which are not
verbatim catalog refs; it should enforce only when the live provider *has* a
catalog, mirroring the existing "say nothing rather than something wrong"
rule; and behavior under nested dispatch, where a subagent inherits extensions
and `ctx.model` is the subagent's own model, is unverified.

**Verification status: code paths read, end-to-end run not performed.** No
live session has been observed blocking a dispatch. That probe is the first
task of the follow-up spec, before any code is written.
