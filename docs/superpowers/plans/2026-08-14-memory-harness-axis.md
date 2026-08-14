# AI Memory Harness Axis Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a harness axis to the weft AI memory hub so a memory that is true
only inside one AI harness stops being injected into every other harness.

**Architecture:** The hub is sliced at session start by two peer
implementations of one contract — awk in `shared/hooks/load-ai-memory.sh` and
TypeScript in `pi/extensions/ai-memory.ts`. Today they slice on one axis
(project). This adds a second, flat axis: a `## Harness: [[Name]]` section
emits only when the adapter's harness key matches. The key reaches the shell
peer as a positional argument and the TypeScript peer as a function parameter —
never an environment variable.

**Tech Stack:** POSIX sh + awk, TypeScript (Node native type-stripping, no
build step), dependency-free test suites run by `tests/run.sh`.

**Spec:** `docs/superpowers/specs/2026-08-14-memory-harness-axis-design.md`

## Global Constraints

- **Peer parity is the gate.** `shared/hooks/load-ai-memory.sh` and
  `pi/extensions/ai-memory.ts` are two implementations of one contract. A
  behaviour change is not done until both sides carry it and
  `tests/memory-injector-parity.test.mjs` covers it.
- **Matching rule** (both peers, verbatim): a section matches the harness key
  when `norm(harnessKey)` is non-empty **and**
  `norm(sectionName) == "harness" + norm(harnessKey)`.
- **Guard on the normalised key, never the raw one.** `norm()` strips
  whitespace, so a blank or whitespace-only key normalises to `""` and matches
  nothing. No `trim_ws` treatment for the harness key.
- **Degrade, never break.** Every new path must exit 0 / return null rather
  than error. No argument means no harness section, not a failure.
- **`shared/skills/` prose must never contain the literal string
  `Claude Code`** — `tests/skills-content-guard.test.mjs` forbids it. A bare
  `[[Claude]]` is fine, and so is `pi`.
- **Content assertions match whitespace-collapsed text**, or use a phrase short
  enough to survive a manual re-wrap. A required-phrase test over hard-wrapped
  prose otherwise asserts the wrap, not the phrase, and fails silently.
- **Commit convention:** Conventional Commits (`feat:`, `fix:`, `test:`,
  `docs:`, `refactor:`, `chore:`).
- **Full suite command:** `sh tests/run.sh` from the repository root.
- **Never commit or sync the weft graph** (Task 5 operates there).

---

## File Structure

| File | Responsibility | Task |
|---|---|---|
| `pi/extensions/ai-memory.ts` | TypeScript peer: `sliceHub`, `memoryBlock`, `HARNESS` | 1 |
| `tests/fixtures/graph/pages/AI Memory.md` | Shared fixture hub — gains harness + collision sections | 1 |
| `tests/ai-memory.test.mjs` | TypeScript peer's own suite | 1 |
| `shared/hooks/load-ai-memory.sh` | Shell peer: `$1` harness key, awk match | 2 |
| `shared/hooks/claude-session-start.sh` | Claude adapter: passes `claude` | 2 |
| `tests/load-ai-memory.test.sh` | Shell peer's own suite | 2 |
| `tests/memory-injector-parity.test.mjs` | Cross-peer byte-for-byte gate | 3 |
| `README.md` | Layer + loader documentation | 4 |
| `shared/skills/memory-update/references/memory-schema.md` | The shared scope schema | 4 |
| `shared/skills/memory-update/SKILL.md` | Scope choice at write time | 4 |
| `shared/skills/memory-gc/SKILL.md` | Misfile audit + doctrine promotion | 4 |
| `shared/skills/recall-memory/SKILL.md` | On-demand harness section pull | 4 |
| `${WEFT_GRAPH}/pages/AI Memory.md` | User data — content migration | 5 |

The fixture hub is shared by Tasks 1, 2 and 3. Task 1 adds the sections; Tasks
2 and 3 only read them.

---

### Task 1: TypeScript peer — harness axis and pi wiring

**Files:**
- Modify: `pi/extensions/ai-memory.ts:140-179`
- Modify: `tests/fixtures/graph/pages/AI Memory.md`
- Modify: `tests/ai-memory.test.mjs:12,29-69,170-209`
- Modify: `tests/memory-injector-parity.test.mjs:88` (call-site repair only)

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces:
  - `export const HARNESS = "pi"`
  - `export function sliceHub(content: string, projectKey: string, harnessKey: string): string`
  - `export function memoryBlock(env: NodeJS.ProcessEnv, cwd: string, harness: string): string | null`
  - `sliceHubForProject` no longer exists — the rename is breaking, on purpose.
  - Fixture markers `CLAUDEHARNESS_MARK`, `PIHARNESS_MARK`, `CLAUDEPROJ_MARK`,
    consumed by Tasks 2 and 3.

- [ ] **Step 1: Add harness and collision sections to the shared fixture hub**

Replace `tests/fixtures/graph/pages/AI Memory.md` with this content. The two
harness sections sit after `## Global` and before the first project section,
modelling the convention the skills will document in Task 4. `## [[claude]]`
is the collision fixture: its name normalises to `claude`, the same word as
the Claude harness key.

```markdown
AI memory hub — fixture graph for load-ai-memory tests. Not real memories.

## Global — workflow & preferences (apply everywhere, every tool)
- GLOBAL_MARK always-injected global memory (via [[Site]])

## Harness: [[Claude]]
- CLAUDEHARNESS_MARK memory true only in one harness

## Harness: [[pi]]
- PIHARNESS_MARK memory true only in another harness

## [[weft]]
- WEFT_MARK weft-scoped memory (via [[weft]])

## [[Fruit Tracker]]
- FRUIT_MARK fruit-tracker-scoped memory (via [[peekseq]])

## [[claude]]
- CLAUDEPROJ_MARK project section whose name collides with a harness key

## Other
- OTHER_MARK orphan memory with no project page

## [[Global Fruit]]
- GBLFRT_MARK project section whose name merely starts with the word Global

## Globalization
- GLOBALIZATION_MARK section whose single-word name starts with Global
```

- [ ] **Step 2: Write the failing tests**

In `tests/ai-memory.test.mjs`, change the import on line 12 to:

```js
import { sliceHub, projectKey, memoryBlock, MEMORY_HEADER, HARNESS } from "../pi/extensions/ai-memory.ts";
```

Then rename every existing `sliceHubForProject(hub, X)` call to
`sliceHub(hub, X, "")` — there are eight, on lines 29, 37, 38, 44, 50, 54, 59
and 66. Add `, ""` as the third argument to each; do not change their
assertions.

Update all six existing `memoryBlock(...)` calls (lines 172, 180, 184, 188,
196 and 207) to pass a third argument of `""`.

Now append this block immediately before the `console.log("")` summary at
line 211:

```js
// --- harness axis ---------------------------------------------------------

let h = sliceHub(hub, "weft", "claude");
check("harness claude: own harness section present", h.includes("CLAUDEHARNESS_MARK"));
check("harness claude: other harness section absent", !h.includes("PIHARNESS_MARK"));
check("harness claude: global still present", h.includes("GLOBAL_MARK"));
check("harness claude: project still present", h.includes("WEFT_MARK"));

h = sliceHub(hub, "weft", "pi");
check("harness pi: own harness section present", h.includes("PIHARNESS_MARK"));
check("harness pi: other harness section absent", !h.includes("CLAUDEHARNESS_MARK"));

h = sliceHub(hub, "weft", "");
check("empty harness key: no harness section", !h.includes("CLAUDEHARNESS_MARK"));
check("empty harness key: no other harness section", !h.includes("PIHARNESS_MARK"));
check("empty harness key: global unaffected", h.includes("GLOBAL_MARK"));

// norm() strips whitespace, so a whitespace-only key must behave as absent —
// not match a section literally named "## Harness:".
h = sliceHub(hub, "weft", "   ");
check("whitespace-only harness key: behaves as absent", !h.includes("CLAUDEHARNESS_MARK"));

// The two axes cannot collide: "Harness: Claude" normalises to
// "harnessclaude", which can never equal norm("claude").
h = sliceHub(hub, "claude", "");
check("project key claude: pulls the project section", h.includes("CLAUDEPROJ_MARK"));
check("project key claude: does not pull the harness section", !h.includes("CLAUDEHARNESS_MARK"));

h = sliceHub(hub, "nonesuch", "claude");
check("harness key claude: pulls the harness section", h.includes("CLAUDEHARNESS_MARK"));
check("harness key claude: does not pull the project section", !h.includes("CLAUDEPROJ_MARK"));

// Normalisation applies to the harness key too, both sides of the match.
check("harness key normalises: CLAUDE", sliceHub(hub, "nonesuch", "CLAUDE").includes("CLAUDEHARNESS_MARK"));

check("HARNESS constant is pi", HARNESS === "pi");

const hblock = memoryBlock({ WEFT_GRAPH: graph, WEFT_PROJECT: "weft" }, here, HARNESS);
check("memoryBlock: harness section present for its own harness", hblock.includes("PIHARNESS_MARK"));
check("memoryBlock: other harness section absent", !hblock.includes("CLAUDEHARNESS_MARK"));
```

- [ ] **Step 3: Repair the parity suite's call site**

`tests/memory-injector-parity.test.mjs:88` calls `memoryBlock(env, sandbox)`.
The third parameter is required, so change that line to:

```js
	return memoryBlock(env, sandbox, "");
```

Task 3 replaces this properly. This step only keeps the suite runnable — an
empty harness key matches nothing, which is exactly what the shell peer does
today with no argument, so parity still holds.

- [ ] **Step 4: Run the tests to verify they fail**

Run: `node tests/ai-memory.test.mjs`
Expected: FAIL — `SyntaxError` or `TypeError` about `sliceHub` not being an
export. The import itself is the first failure; that is the correct red.

- [ ] **Step 5: Implement the axis**

In `pi/extensions/ai-memory.ts`, add the constant just below `MEMORY_HEADER`:

```ts
/** This extension is only ever loaded by pi, so it names itself. */
export const HARNESS = "pi";
```

Replace `sliceHubForProject` (lines 140-152) with:

```ts
/**
 * Slice the hub to the intro + "## Global" section, plus the one
 * "## [[Project]]" section matching `projectKey`, plus the one
 * "## Harness: [[Name]]" section matching `harnessKey`. Section headers are
 * bare markdown headings ("## "), with legacy Logseq bulleted headings
 * ("- ## ") still accepted for backward compatibility. The Global section
 * (heading name, cut at the first em-dash descriptor, normalising to exactly
 * "global") always emits; the other two only on a name match.
 *
 * The three scopes are flat and independent — there is no project-by-harness
 * intersection.
 *
 * A harness section is matched as "harness" + norm(key), so a project
 * directory named "claude" can never pull "## Harness: [[Claude]]": the two
 * normalise to "claude" and "harnessclaude" respectively. That is why the
 * prefix is part of the format rather than decoration, and why no explicit
 * collision check is needed.
 *
 * Both keys are guarded on their NORMALISED form, not their raw one. norm()
 * strips whitespace along with every other non-alphanumeric, so a blank or
 * whitespace-only key normalises to "" and matches nothing. A raw != ""
 * test would let a whitespace-only harness key through to match a section
 * named "## Harness:".
 *
 * Mirrors the awk in shared/hooks/load-ai-memory.sh.
 */
export function sliceHub(content: string, projectKey: string, harnessKey: string): string {
	const nkey = norm(projectKey);
	const nharness = norm(harnessKey);
	let emit = true; // page intro (before the first header) always emits
	const out: string[] = [];
	for (const line of content.split("\n")) {
		if (/^(- )?## /.test(line)) {
			const name = line.replace(/^(- )?## /, "").replace(/\[\[|\]\]/g, "");
			const nname = norm(name);
			emit =
				isGlobalSection(name) ||
				(nkey !== "" && nname === nkey) ||
				(nharness !== "" && nname === `harness${nharness}`);
		}
		if (emit) out.push(line);
	}
	return out.join("\n").trim();
}
```

Replace `memoryBlock` (lines 160-171) with:

```ts
export function memoryBlock(env: NodeJS.ProcessEnv, cwd: string, harness: string): string | null {
	const hub = hubPath(env);
	if (!hub) return null;
	let content: string;
	try {
		content = fs.readFileSync(hub, "utf8");
	} catch {
		return null;
	}
	const sliced = sliceHub(content, projectKey(cwd, env), harness);
	return sliced ? `${MEMORY_HEADER}\n\n${sliced}` : null;
}
```

Update the default export at the bottom of the file:

```ts
export default function (pi: ExtensionAPI) {
	pi.on("before_agent_start", async (event) => {
		const block = memoryBlock(process.env, process.cwd(), HARNESS);
		if (!block) return;
		return { systemPrompt: `${event.systemPrompt}\n\n${block}\n` };
	});
}
```

Finally, extend the file's top-of-file peer comment (lines 10-16). It
currently declares the *project* slicing contract as the thing that must stay
in step. Add a sentence naming the harness axis as part of that same contract,
so a future reader cannot conclude the peer obligation covers only projects.

- [ ] **Step 6: Run the tests to verify they pass**

Run: `node tests/ai-memory.test.mjs`
Expected: PASS — all checks green, including the new harness block.

Run: `node tests/memory-injector-parity.test.mjs`
Expected: PASS — unchanged behaviour, the call site repaired.

- [ ] **Step 7: Run the full suite**

Run: `sh tests/run.sh`
Expected: PASS for every suite. `load-ai-memory.test.sh` still passes because
the fixture change is purely additive — it asserts on markers, and no existing
marker moved.

- [ ] **Step 8: Commit**

```bash
git add pi/extensions/ai-memory.ts tests/ai-memory.test.mjs \
        tests/memory-injector-parity.test.mjs \
        "tests/fixtures/graph/pages/AI Memory.md"
git commit -m "feat: add a harness axis to the pi memory injector"
```

---

### Task 2: Shell peer — harness axis and Claude adapter wiring

**Files:**
- Modify: `shared/hooks/load-ai-memory.sh:95-104`
- Modify: `shared/hooks/claude-session-start.sh:9`
- Modify: `tests/load-ai-memory.test.sh`

**Interfaces:**
- Consumes: fixture markers `CLAUDEHARNESS_MARK`, `PIHARNESS_MARK`,
  `CLAUDEPROJ_MARK` from Task 1.
- Produces: `load-ai-memory.sh [harness]` — the harness key as `$1`, optional.
  Consumed by Task 3's parity cases.

- [ ] **Step 1: Write the failing tests**

Append to `tests/load-ai-memory.test.sh`, immediately before its final
PASS/FAIL summary block:

```sh
# --- harness axis -----------------------------------------------------------

out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="weft" sh "$HOOK" claude)
expect_has "harness claude: own harness section present" CLAUDEHARNESS_MARK "$out"
expect_omit "harness claude: other harness section absent" PIHARNESS_MARK "$out"
expect_has "harness claude: global still present" GLOBAL_MARK "$out"
expect_has "harness claude: project still present" WEFT_MARK "$out"

out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="weft" sh "$HOOK" pi)
expect_has "harness pi: own harness section present" PIHARNESS_MARK "$out"
expect_omit "harness pi: other harness section absent" CLAUDEHARNESS_MARK "$out"

# no argument at all -> no harness section, everything else unchanged
out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="weft" sh "$HOOK")
expect_omit "no harness arg: no harness section" CLAUDEHARNESS_MARK "$out"
expect_omit "no harness arg: no other harness section" PIHARNESS_MARK "$out"
expect_has "no harness arg: global unaffected" GLOBAL_MARK "$out"

# empty and whitespace-only arguments both normalise to "" and match nothing —
# never a section literally named "## Harness:"
out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="weft" sh "$HOOK" "")
expect_omit "empty harness arg: behaves as absent" CLAUDEHARNESS_MARK "$out"

out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="weft" sh "$HOOK" "   ")
expect_omit "whitespace-only harness arg: behaves as absent" CLAUDEHARNESS_MARK "$out"

# the two axes cannot collide
out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="claude" sh "$HOOK")
expect_has "project key claude: pulls the project section" CLAUDEPROJ_MARK "$out"
expect_omit "project key claude: does not pull the harness section" CLAUDEHARNESS_MARK "$out"

out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="nonesuch" sh "$HOOK" claude)
expect_has "harness key claude: pulls the harness section" CLAUDEHARNESS_MARK "$out"
expect_omit "harness key claude: does not pull the project section" CLAUDEPROJ_MARK "$out"

# normalisation applies to the harness key too
out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="nonesuch" sh "$HOOK" CLAUDE)
expect_has "harness key normalises: CLAUDE" CLAUDEHARNESS_MARK "$out"
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `sh tests/load-ai-memory.test.sh`
Expected: FAIL — the `harness claude: own harness section present` check and
its siblings fail, because `$1` is currently ignored and no harness section is
ever emitted. The `no harness arg` and `project key claude` checks pass
already; that is correct, they are regression pins.

- [ ] **Step 3: Implement the axis in the loader**

In `shared/hooks/load-ai-memory.sh`, add this immediately after the
`WEFT_GRAPH=$(trim_ws "${WEFT_GRAPH:-}")` line (line 52), before `HUB=` is
built:

```sh
# Harness key: supplied by the adapter as $1 ("claude", "pi", "codex"), never
# derived and never read from the environment. Unlike $WEFT_PROJECT there is
# nothing to derive and therefore nothing to correct, so an env override would
# only add an invisible second place for a known-correct value to go wrong.
# Absent or empty means "no harness section" — which is what keeps this script
# honest as the harness-neutral loader its header claims to be.
#
# No trim_ws here, deliberately: norm() inside the awk strips whitespace along
# with every other non-alphanumeric, so a whitespace-only key normalises to ""
# and matches nothing. Guarding the NORMALISED key is what makes that true on
# both sides of the peer contract — see the matching note in the awk below.
harness="${1:-}"
```

Then replace the `body=$(awk ...)` block (lines 95-104) with:

```sh
body=$(awk -v key="$key" -v harness="$harness" '
	function norm(s) { gsub(/[^a-zA-Z0-9]/, "", s); return tolower(s) }
	function isglobal(s, i) { i = index(s, "—"); if (i) s = substr(s, 1, i - 1); return norm(s) == "global" }
	BEGIN { emit = 1; nkey = norm(key); nharness = norm(harness) }
	/^(- )?## / {
		name = $0; sub(/^(- )?## /, "", name); gsub(/\[\[|\]\]/, "", name)
		nname = norm(name)
		# Three flat, independent scopes. A harness section is matched as
		# "harness" concatenated with the normalised key, so a project named
		# "claude" (norm "claude") can never pull "## Harness: [[Claude]]"
		# (norm "harnessclaude"). The prefix IS the collision check.
		emit = isglobal(name) \
			|| (nkey != "" && nname == nkey) \
			|| (nharness != "" && nname == "harness" nharness)
	}
	{ if (emit) print }
' "$HUB")
```

Note `"harness" nharness` — juxtaposition is string concatenation in awk.
`harness` is passed through `-v`, inheriting the same backslash-escape
processing the existing `key` already carries; harness keys are literal
lowercase words, so this changes nothing in practice.

Extend the file's header comment to document the new argument and the harness
axis, so the peer declaration covers both axes rather than only the project
one.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `sh tests/load-ai-memory.test.sh`
Expected: PASS — every check green.

- [ ] **Step 5: Wire the Claude adapter**

In `shared/hooks/claude-session-start.sh`, change line 9 from:

```sh
CONTENT=$("$DIR/load-ai-memory.sh")
```

to:

```sh
CONTENT=$("$DIR/load-ai-memory.sh" claude)
```

No packaging work follows: `claude/marketplace/plugins/weft/hooks/*.sh` are
symlinks into `shared/hooks/`, so the marketplace copy tracks this
automatically.

- [ ] **Step 6: Verify the adapter end to end and confirm no packaging drift**

Run:

```bash
ls -l claude/marketplace/plugins/weft/hooks/
WEFT_GRAPH="$PWD/tests/fixtures/graph" WEFT_PROJECT=weft sh shared/hooks/claude-session-start.sh
```

Expected: both hook entries are symlinks into `shared/hooks/`; the second
command prints one line of `additionalContext` JSON whose text contains
`CLAUDEHARNESS_MARK` and `GLOBAL_MARK` but not `PIHARNESS_MARK`.

Then confirm the packaging script needs no change:

Run: `grep -n "load-ai-memory\|session-start" scripts/ai-stack`
Expected: no hit that hardcodes an invocation. If a hit does hardcode one,
update it and say so in the commit body — the spec flagged this as
verify-rather-than-assume.

- [ ] **Step 7: Run the full suite**

Run: `sh tests/run.sh`
Expected: PASS for every suite.

- [ ] **Step 8: Commit**

```bash
git add shared/hooks/load-ai-memory.sh shared/hooks/claude-session-start.sh \
        tests/load-ai-memory.test.sh
git commit -m "feat: add a harness axis to the shell memory loader"
```

---

### Task 3: Parity suite across the harness axis

**Files:**
- Modify: `tests/memory-injector-parity.test.mjs:76-90` and its case list

**Interfaces:**
- Consumes: `memoryBlock(env, cwd, harness)` from Task 1;
  `load-ai-memory.sh [harness]` from Task 2.
- Produces: nothing consumed downstream.

This is the highest-value file in the plan. Each peer's own suite passes
independently, so without this the two can drift green apart.

- [ ] **Step 1: Extend the two runners to carry a harness key**

Replace `runShell` (lines 76-86) with:

```js
function runShell(graph, key, harness) {
	const env = { ...process.env };
	if (graph === undefined) delete env.WEFT_GRAPH;
	else env.WEFT_GRAPH = graph;
	if (key === undefined) delete env.WEFT_PROJECT;
	else env.WEFT_PROJECT = key;
	// `harness` of undefined means "invoke with NO argument at all", which is a
	// different input from an empty-string argument. Both must pair with a ""
	// harness key on the TypeScript side, and both are asserted below.
	const args = harness === undefined ? [HOOK] : [HOOK, harness];
	const res = spawnSync("sh", args, { env, encoding: "buffer" });
	if (res.error) throw res.error;
	return { stdout: res.stdout, status: res.status };
}
```

Replace `runTs` (lines 88-94, as repaired in Task 1 Step 3) with:

```js
function runTs(graph, key, harness) {
	const env = {};
	if (graph !== undefined) env.WEFT_GRAPH = graph;
	if (key !== undefined) env.WEFT_PROJECT = key;
	// The TypeScript peer has no "absent argument" state — a missing harness
	// is the empty key, which is exactly what the shell does with no $1.
	return memoryBlock(env, sandbox, harness ?? "");
}
```

Every existing `runShell(...)` / `runTs(...)` call site keeps working
unchanged: omitting the third argument yields `undefined`, which means "no
argument" on the shell side and `""` on the TypeScript side — the pairing the
comment above asserts.

- [ ] **Step 2: Write the failing parity cases**

Append this before the file's final summary block:

```js
// --- harness axis parity -----------------------------------------------------
// The two peers each have their own green suite, so this is the only place
// the harness axis is checked for AGREEMENT rather than for correctness.
{
	const hub =
		"Intro prose above every heading. Not real memories.\n" +
		"\n" +
		"## Global — workflow & preferences\n" +
		"- GLOBAL_MARK always-injected\n" +
		"\n" +
		"## Harness: [[Claude]]\n" +
		"- CLAUDEHARNESS_MARK one harness only\n" +
		"\n" +
		"## Harness: [[pi]]\n" +
		"- PIHARNESS_MARK another harness only\n" +
		"\n" +
		"## [[claude]]\n" +
		"- CLAUDEPROJ_MARK project section colliding with a harness key\n";
	const graph = writeHub("harness-axis", hub);

	// matching harness key
	assertParity("harness claude", runShell(graph, "nonesuch", "claude"), runTs(graph, "nonesuch", "claude"));
	assertParity("harness pi", runShell(graph, "nonesuch", "pi"), runTs(graph, "nonesuch", "pi"));

	// no argument on the shell side pairs with "" on the TypeScript side
	assertParity("harness absent", runShell(graph, "nonesuch"), runTs(graph, "nonesuch"));

	// an explicitly empty argument must behave identically to no argument
	assertParity("harness empty string", runShell(graph, "nonesuch", ""), runTs(graph, "nonesuch", ""));

	// whitespace-only: norm() collapses it to "" on both sides
	assertParity("harness whitespace only", runShell(graph, "nonesuch", "   "), runTs(graph, "nonesuch", "   "));

	// the two axes must not collide, identically on both sides
	assertParity("project key claude, no harness", runShell(graph, "claude"), runTs(graph, "claude"));
	assertParity("harness claude, unmatched project", runShell(graph, "nonesuch", "claude"), runTs(graph, "nonesuch", "claude"));

	// both axes matching at once
	assertParity("project and harness both match", runShell(graph, "claude", "claude"), runTs(graph, "claude", "claude"));
}
```

- [ ] **Step 3: Run the parity suite**

Run: `node tests/memory-injector-parity.test.mjs`
Expected: PASS. Both peers already carry the axis from Tasks 1 and 2, so this
suite goes green immediately — it is a drift gate, not a driver.

If any case fails, the two implementations disagree and **that is the bug**.
Fix the peer that deviates from the Global Constraints matching rule; do not
adjust the assertion to accommodate it.

- [ ] **Step 4: Run the full suite**

Run: `sh tests/run.sh`
Expected: PASS for every suite.

- [ ] **Step 5: Commit**

```bash
git add tests/memory-injector-parity.test.mjs
git commit -m "test: pin harness-axis parity between the two memory injectors"
```

---

### Task 4: Documentation — README and the three memory skills

**Files:**
- Modify: `README.md:59,83,179-180`
- Modify: `shared/skills/memory-update/references/memory-schema.md:16-26,53-64`
- Modify: `shared/skills/memory-update/SKILL.md:74-79`
- Modify: `shared/skills/memory-gc/SKILL.md`
- Modify: `shared/skills/recall-memory/SKILL.md:39-58`

**Interfaces:**
- Consumes: the finished contract from Tasks 1-3.
- Produces: nothing consumed downstream.

**The constraint that will break this task if ignored:**
`tests/skills-content-guard.test.mjs` scans every `SKILL.md` and
`references/*.md` under `shared/skills/` and fails on the literal string
`Claude Code`. Write "the harness you are running in", or name the section as
`## Harness: [[Claude]]`. `README.md` is *not* scanned, so it may use the
phrase freely.

- [ ] **Step 1: Add the harness scope to the shared schema**

In `shared/skills/memory-update/references/memory-schema.md`, add a third
bullet to the scope list (after the `## [[Project]]` bullet, before
`## Other`):

```markdown
- `## Harness: [[Name]]` — memories true only inside one AI harness: a tool
  quirk, a plugin that only exists there, a setting in that tool's own config.
  The header is a wiki-link to that harness's page (`[[Claude]]`, `[[pi]]`).
  Injected only when that harness is the one running.
```

Then replace the `## Scope-sliced injection` section body with:

```markdown
Every harness's session-start memory injection (the Claude hook adapter, the
Pi extension) doesn't inject the whole hub — it slices it on **two flat,
independent axes**:

- always the intro + the `## Global` section;
- plus the one `## [[Project]]` section matching the working directory
  (`$WEFT_PROJECT`, else the git repo directory name; normalised match, so
  `fruit-tracker` resolves `## [[Fruit Tracker]]`);
- plus the one `## Harness: [[Name]]` section matching the harness that is
  running.

The axes are flat, not crossed: there is no "in harness X, on project Y"
scope. A memory that would need one goes in the project section with an inline
qualifier.

The two axes cannot collide. `## Harness: [[Claude]]` normalises to
`harnessclaude`, which can never equal the normalised project key `claude`, so
a repository directory named `claude` pulls only its own project section.

Other projects' and other harnesses' sections load on demand via
`recall-memory`. Practical consequence for writing: **put a memory under the
right section, or it won't be injected where it's needed** — a project fact
filed under `## Global` bloats every session; a global preference filed under a
project never loads elsewhere; and a tool quirk filed under `## Global` is
injected into harnesses where it is false.
```

- [ ] **Step 2: Add the scope-choice rule to `memory-update`**

In `shared/skills/memory-update/SKILL.md`, replace the first paragraph of
`### Step 3 — Compose the bullet` (lines 74-79) with:

```markdown
Match the schema. **Pick the section = scope**, choosing between three:
`## Global` for a fact that applies everywhere; `## Harness: [[Name]]` for a
fact that is only true inside the harness you are running in; else the
`## [[Project]]` section.

The Global-versus-Harness call has one rule:

> **File it under the harness** when the fact is *about the tool* — its
> bundled binaries, its config file, its plugins, its subagent behaviour.
> **Keep it Global and reword it** when the *practice* travels and only the
> name is local — describe the practice, and keep the tool's name as a
> parenthetical example.

Check `ls "${WEFT_GRAPH}/pages/"` so the project or harness name matches an
existing page (don't fork it); if the section doesn't exist yet, you'll add a
bare heading in Step 5. Getting the section right matters — injection is
scope-sliced, so a misfiled memory won't load where it's needed, and a tool
quirk filed under `## Global` loads where it is false.
```

In `### Step 5 — Write`, extend the section-creation sentence so it also
covers harness sections, and state the insertion point: harness sections go
after `## Global` and before the first `## [[Project]]` section.

- [ ] **Step 3: Add the two audits to `memory-gc`**

In `shared/skills/memory-gc/SKILL.md`, under `## Where the budget is — Global
first`, add these two audits. They are proposals under the skill's existing
per-bullet consent model — never silent edits.

```markdown
Two audits belong in every Global pass, alongside the five verdicts:

- **Misfiled harness facts.** A Global bullet that is only true inside one
  harness — naming that tool's config file, bundled binaries, plugins, or
  subagent behaviour — belongs under `## Harness: [[Name]]`. Propose the move.
  If the *practice* travels and only the tool's name is local, propose a
  reword that keeps it Global instead.
- **Hardened doctrine.** A Global bullet that has become a stable, always-apply
  rule the user follows on every machine is doctrine, not memory. It belongs
  in `shared/agents/GLOBAL.md` — the promotion path documented in that repo's
  README, which nothing enforces automatically. Propose promoting it and
  dropping the bullet. Do not edit the doctrine file from this skill; hand the
  user the exact text to add.
```

- [ ] **Step 4: Teach `recall-memory` about harness sections**

In `shared/skills/recall-memory/SKILL.md`, update the `## When to use`
paragraph describing the scope-sliced baseline (lines 39-58) so it names all
three scopes, and state what is therefore *not* injected and worth pulling on
demand: other projects' sections, `## Other`, and **other harnesses'
sections**. The existing single-section `awk`/`sed` pull recipe already works
on a `## Harness: [[Name]]` header — say so explicitly, so a reader does not
assume a new recipe is needed.

- [ ] **Step 5: Update the README**

Three edits, and this file may use the phrase `Claude Code` freely:

1. Line 59 — the doctrine-versus-memory paragraph. Its rule of thumb is now
   three-way: a rule you always follow on any machine goes to `GLOBAL.md`; a
   fact the agent learned about you or a project goes to AI Memory; a fact
   true only inside one harness goes to that harness's section of AI Memory.
2. Line 83 — the SessionStart hook paragraph. It says the adapter "wraps the
   harness-neutral `shared/hooks/load-ai-memory.sh` output". Still true, but
   now incomplete: the adapter passes its harness name as the first argument,
   and the loader is harness-neutral precisely *because* the key is an
   argument rather than something it derives.
3. Lines 179-180 — the pi extension paragraph. Same addition: the extension
   names itself via the exported `HARNESS` constant.

- [ ] **Step 6: Verify the prose guard and the full suite**

Run: `grep -rn "Claude Code" shared/skills/`
Expected: no output. Any hit fails the guard.

Run: `sh tests/run.sh`
Expected: PASS for every suite, `skills-content-guard.test.mjs` included.

- [ ] **Step 7: Commit**

```bash
git add README.md shared/skills/
git commit -m "docs: document the harness scope in the memory skills and README"
```

---

### Task 5: Migrate the hub content

**Files:**
- Modify: `${WEFT_GRAPH}/pages/AI Memory.md` (user data, outside this repo)

**Interfaces:**
- Consumes: the shipped axis from Tasks 1-4.
- Produces: nothing consumed downstream.

This task edits the user's personal graph, not `ai-stack`. It follows the
`memory-update` consent model: **show the diff, wait for approval, then
write.** Never commit and never sync the graph.

Line numbers below refer to the hub as of 2026-08-14; re-read the file first
and match on bullet text, not on line number.

- [ ] **Step 1: Confirm the graph path**

Run: `[ -n "${WEFT_GRAPH:-}" ] && [ -d "${WEFT_GRAPH}" ] && echo "ok: ${WEFT_GRAPH}" || echo "MISSING"`
Expected: `ok: /home/user/Documents/fiat-codex`. If `MISSING`, stop and ask.

- [ ] **Step 2: Create the harness section**

Insert after the last `## Global` bullet and before the first
`## [[Project]]` section (`## [[Klik App]]`):

```markdown
## Harness: [[Claude]]
```

- [ ] **Step 3: Move four bullets verbatim under that heading**

Cut these four from `## Global` and paste them under `## Harness: [[Claude]]`,
text unchanged. Identify them by their opening words:

1. `for PR code review, use the pr-review-toolkit plugin …`
2. `dispatching subagents into a git worktree: force an explicit …`
3. `Claude Code Bash sandbox (\`sandbox.excludedCommands\` …`
4. `inside Claude Code's Bash tool \`find\` is a shim to its bundled …`

Each is a fact about the tool: which plugin exists, how its subagent shell
behaves, what its config file matches, which binary it bundles.

- [ ] **Step 4: Reword four bullets that stay Global**

The practice travels in each of these; only the name is local. Replace the
bullet text as shown, keeping the trailing `(via [[…]])` provenance intact.

`prefers discussing approach + principles in prose …` — replace
`reserve AskUserQuestion for converging *after*` with:

```
reserve the structured multiple-choice prompt (`AskUserQuestion` in Claude Code, `rpiv-ask-user-question` in pi) for converging *after*
```

`subagent-driven-development: run both reviews (spec then quality) per task …`
— replace the leading `subagent-driven-development:` with:

```
when delegating a task to a subagent, run both reviews (spec then quality) per task
```

`persist durable project state/backlog/conventions …` — replace
`NOT in Claude Code project-memory files (\`.claude/projects/**/memory/*.md\`)`
with:

```
NOT in harness-native project-memory files (e.g. `.claude/projects/**/memory/*.md`)
```

`handoff/session prompts must embed the full execution workflow …` — replace
the parenthetical `(writing-plans → subagent-driven-development → TDD)` with:

```
(plan → delegate-and-review → TDD; `writing-plans` → `subagent-driven-development` → `test-driven-development` where those skills exist)
```

**Deliberate deviation from the spec.** Spec section 6.3 groups a fifth bullet
into this reword list — `…but scale subagent ceremony to task size …`. On
inspection it names no harness-local tool: "subagent ceremony" and
"implementer+2-reviewer dance" are already practice-level wording. It is left
unchanged. Four rewordings, not five.

- [ ] **Step 5: Show the diff and get approval**

Run: `cd "${WEFT_GRAPH}" && git diff "pages/AI Memory.md"`

Show the user the full diff. Ask: "Apply this migration?" Wait for the green
light. If they push back on any bullet's scope or wording, fix it before
proceeding. Do not commit; do not sync.

- [ ] **Step 6: Verify the slice end to end**

With the migration applied, confirm the axis does what it was built for:

```bash
cd ~/Development/Projects/fiatcode/ai-stack
sh shared/hooks/load-ai-memory.sh claude | grep -c "pr-review-toolkit"
sh shared/hooks/load-ai-memory.sh pi     | grep -c "pr-review-toolkit"
```

Expected: `1` then `0`. The Claude session sees the plugin routing memory; the
pi session does not.

---

## Self-Review

**Spec coverage.** Section 3.1 format → Task 5 Step 2 and Task 1 Step 1
fixture. Section 3.2 keys → Tasks 1, 2. Section 3.3 matching → Tasks 1, 2
Global Constraints. Section 3.4 flat → documented in Task 4 Step 1. Section 4
contract → Tasks 1, 2. Section 4.1 breaking-import note → Task 1 Steps 2-3.
Section 5 plumbing and README → Task 2 Step 5, Task 4 Step 5. Section 6
migration → Task 5. Section 7 skills and the `Claude Code` constraint →
Task 4. Section 8 testing → Tasks 1-3, with `install.test.sh` covered by
Task 2 Step 6's `grep` of `scripts/ai-stack` and the full-suite runs.
Section 9 risks → the parity gate (Task 3) and the prose grep (Task 4 Step 6).
Section 10 is explicitly out of scope and has no task, correctly.

**Deviation recorded.** Task 5 Step 4 documents one deliberate departure from
spec section 6.3: four rewordings rather than five, because the fifth bullet
was verified to contain no harness-local name.

**Type consistency.** `sliceHub(content, projectKey, harnessKey)` and
`memoryBlock(env, cwd, harness)` are used with those exact arities in Task 1
(implementation and tests), Task 1 Step 3 (parity repair) and Task 3
(`runTs`). `HARNESS` is defined in Task 1 and consumed in Task 1's default
export and its own test. The shell side takes `$1` in Task 2 and is invoked
with one positional argument in Task 2 and Task 3's `runShell`. Fixture
markers `CLAUDEHARNESS_MARK`, `PIHARNESS_MARK` and `CLAUDEPROJ_MARK` are
defined in Task 1 Step 1 and consumed in Tasks 1, 2 and 3.
