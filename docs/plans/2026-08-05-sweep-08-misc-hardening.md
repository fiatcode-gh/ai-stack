# Miscellaneous Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix six small, verified robustness defects: three in `pi/extensions/flow-skills.ts` (a transient read failure cached forever, a CRLF-blind frontmatter stripper, a crash on a `null` transcript entry), one in `pi/extensions/model-ladder.ts` (provider-prefixed model ids silently degrade curated sessions to the single-model directive), one in `tests/run.sh` (hardcoded fail-fast suite list), and one in the weft plugin's `hooks.json` (a non-schema `args` field and an unquoted path expansion).

**Architecture:** The two pi extensions follow one idiom: pure exported functions carry all logic and are tested directly by dependency-free `.mjs` scripts (Node's native TypeScript type-stripping loads the `.ts` files, so there is no build step); only the default export touches the `pi` extension API. Every extension fix here lands as a pure-function change pinned by the existing suites `tests/flow-skills-extension.test.mjs` and `tests/model-ladder.test.mjs`. The `tests/run.sh` task rewrites the runner itself (glob discovery, run-all with a summary), so it is verified by direct execution rather than TDD. The `hooks.json` task is JSON hygiene verified with `jq` — no test suite covers that file.

**Tech Stack:** TypeScript (tab-indented, no build — Node type-stripping), Node `.mjs` test scripts with a local `check(name, cond)` helper, POSIX `sh` for `tests/run.sh`, `jq` for JSON validation. No new dependencies.

## Global Constraints

- All `.ts` files use **tab indentation**. The `.mjs` test files also use tabs. Code blocks in this plan use tabs — copy them as-is.
- Idiom: **pure exported functions; only the default export touches `pi`**. New logic must be an exported pure function; no I/O outside what `flow-skills.ts` already does (its cached file read).
- `tests/run.sh` stays **POSIX sh** (`#!/usr/bin/env sh`) — no bashisms (no `[[`, no arrays).
- **No new dependencies.** Test scripts stay dependency-free.
- **Conventional Commits** with a scope, matching repo history (`fix(pi): …`, `fix(tests): …`).
- Run the **full suite** (`sh tests/run.sh`) and see it green before **every** commit.
- Line numbers cited below are as of commit `e157bc9` and WILL have drifted — earlier sweep plans (01–07) may have shifted these files, and `tests/run.sh` in particular may carry extra hardcoded entries added by sweep plans 03 and 04 beyond the version quoted in Task 5. Anchor on **function names and the verbatim quotes**, not line numbers. If a quoted snippet no longer matches byte-for-byte, re-read the file and adapt; the defect description defines intent. Task 5's glob rewrite absorbs any hand-added runner entries automatically.
- Each task is independently committable, but do Tasks 1–3 before Task 5: they add tests that the rewritten runner must discover and run.

---

### Task 1: flow-skills.ts — stop caching a transient bootstrap read failure

**Files:** `pi/extensions/flow-skills.ts`, `tests/flow-skills-extension.test.mjs`

**Interfaces:**
- `getBootstrapContent(skillPath?: string): string | null` — gains an optional path parameter (defaults to the real `flow-using-skills/SKILL.md` path) so tests can exercise the failure path; production callers keep calling it with no arguments.
- New export `resetBootstrapCache(): void` — test-only cache reset, documented as such.

**Background.** `pi/extensions/flow-skills.ts` injects the flow-using-skills bootstrap into the context at session start and after compaction. The bootstrap text is read from `SKILL.md` once and memoized in a module-level variable declared as `let cachedBootstrap: string | null | undefined;`. `getBootstrapContent()` short-circuits on `if (cachedBootstrap !== undefined) return cachedBootstrap;`, and its `catch` block (lines 46–48 as of `e157bc9`) is:

```ts
	} catch {
		cachedBootstrap = null;
	}
```

That caches **failure** with the same permanence as success: if `SKILL.md` is briefly unreadable when the first `context` event fires (for example mid-`git checkout`, when the file is momentarily absent), `cachedBootstrap` becomes `null` and every later session in this process gets **no bootstrap, silently, forever**. The fix: cache only success. On failure, return `null` for this event but leave the cache unset so the next `context` event retries — and emit **one** warning line so the absence is not silent. The extension has no logging surface of its own (it only registers `pi.on(...)` handlers), so a single `console.error`, guarded by a module-level flag to fire at most once per process, is the minimal surface.

- [ ] **Write the failing test.** In `tests/flow-skills-extension.test.mjs`, extend the imports. The import block at the top of the file currently reads:

```js
import path from "node:path";
import { fileURLToPath } from "node:url";
import flowSkills, {
	getBootstrapContent,
	skillsDir,
	stripFrontmatter,
} from "../pi/extensions/flow-skills.ts";
```

Change it to:

```js
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import flowSkills, {
	getBootstrapContent,
	resetBootstrapCache,
	skillsDir,
	stripFrontmatter,
} from "../pi/extensions/flow-skills.ts";
```

Then insert the following block **immediately before** the line `const bootstrap = getBootstrapContent();` (the check named `"bootstrap loads"` follows it). It must run before any other `getBootstrapContent()` call so the cache is genuinely empty, and it ends with a reset so the pre-existing checks still read the real `SKILL.md`:

```js
// A transient SKILL.md read failure (e.g. mid-`git checkout`) must not be
// cached: null is returned for THIS event only, one warning is logged, and
// the next context event retries.
const tmpSkillDir = mkdtempSync(path.join(tmpdir(), "flow-skills-test-"));
const tmpSkill = path.join(tmpSkillDir, "SKILL.md");
resetBootstrapCache();
const readWarnings = [];
const realConsoleError = console.error;
console.error = (...args) => readWarnings.push(args.join(" "));
const whileMissing = getBootstrapContent(tmpSkill);
getBootstrapContent(tmpSkill); // second failure: no second warning
console.error = realConsoleError;
check("unreadable SKILL.md -> null for this event", whileMissing === null);
check("read failure warns exactly once", readWarnings.length === 1);
writeFileSync(tmpSkill, "---\nname: x\n---\nrecovered body");
const recovered = getBootstrapContent(tmpSkill);
check(
	"read failure is not cached: next event retries and loads",
	typeof recovered === "string" && recovered.includes("recovered body"),
);
rmSync(tmpSkillDir, { recursive: true, force: true });
resetBootstrapCache();
```

- [ ] **Run and expect FAIL:** `node tests/flow-skills-extension.test.mjs` — expect the run to fail. Initially it dies at import time (`SyntaxError: The requested module ... does not provide an export named 'resetBootstrapCache'`), which is the red state: the retry surface does not exist yet. (To see the behavioral red specifically, you may first add the two exports with the `catch` still assigning `cachedBootstrap = null` — then `"read failure is not cached: next event retries and loads"` and `"read failure warns exactly once"` are the checks that fail.)

- [ ] **Minimal implementation.** In `pi/extensions/flow-skills.ts`, change the cache declaration — currently `let cachedBootstrap: string | null | undefined;` — and replace `getBootstrapContent` entirely. The template string is byte-identical to the current one (its body lines stay at column 0 inside the backticks); only the `catch` behavior, the parameter, the cache type, the warn flag, and the reset export change:

```ts
let cachedBootstrap: string | undefined;
let warnedReadFailure = false;

/** Test-only: clears the memoized bootstrap so the next call re-reads. */
export function resetBootstrapCache(): void {
	cachedBootstrap = undefined;
	warnedReadFailure = false;
}

export function getBootstrapContent(
	skillPath: string = bootstrapSkillPath,
): string | null {
	if (cachedBootstrap !== undefined) return cachedBootstrap;
	try {
		// Substitute the placeholder with the real directory. Other skill
		// trees (settings.json roots elsewhere) sit in the same session,
		// so a bootstrap that merely points at "its" directory could be
		// resolved to the wrong one.
		const body = stripFrontmatter(
			readFileSync(skillPath, "utf8"),
		).replaceAll("<skills-dir>", skillsDir);
		cachedBootstrap = `<EXTREMELY_IMPORTANT>
${BOOTSTRAP_MARKER}

The flow-using-skills skill is loaded below. Follow it now. Do not load
flow-using-skills again.

${body}

Skills directory: ${skillsDir}
</EXTREMELY_IMPORTANT>`;
	} catch {
		// Cache only success. A transient failure (mid-`git checkout`) must
		// not disable the bootstrap for the rest of the process — return
		// null for this event and let the next context event retry.
		if (!warnedReadFailure) {
			warnedReadFailure = true;
			console.error(
				`flow-skills: could not read ${skillPath}; retrying on the next context event`,
			);
		}
		return null;
	}
	return cachedBootstrap;
}
```

- [ ] **Run and expect PASS:** `node tests/flow-skills-extension.test.mjs` — all checks green, including every pre-existing one (the trailing `resetBootstrapCache()` in the new block guarantees the later real-path checks re-read the real file).
- [ ] **Full suite:** `sh tests/run.sh` — green.
- [ ] **Commit:** `fix(pi): stop caching transient flow-skills bootstrap read failures`

---

### Task 2: flow-skills.ts — strip CRLF frontmatter

**Files:** `pi/extensions/flow-skills.ts`, `tests/flow-skills-extension.test.mjs`

**Interfaces:** `stripFrontmatter(content: string): string` — signature unchanged; behavior extended to CRLF line endings.

**Background.** `stripFrontmatter` in `pi/extensions/flow-skills.ts` currently matches LF-only frontmatter:

```ts
export function stripFrontmatter(content: string): string {
	const match = content.match(/^---\n[\s\S]*?\n---\n([\s\S]*)$/);
	return (match ? match[1] : content).trim();
}
```

A `SKILL.md` saved with CRLF line endings (`---\r\n…\r\n---\r\nbody`) does not match, so the whole file — YAML frontmatter included — passes through and would be injected verbatim into the model's context. The fix is `\r?\n` at each newline position in the regex.

- [ ] **Write the failing test.** In `tests/flow-skills-extension.test.mjs`, add directly after the check named `"stripFrontmatter passes plain text through"`:

```js
check(
	"stripFrontmatter drops CRLF frontmatter",
	stripFrontmatter("---\r\na: b\r\n---\r\nbody") === "body",
);
```

- [ ] **Run and expect FAIL:** `node tests/flow-skills-extension.test.mjs` — expect exactly `FAIL - stripFrontmatter drops CRLF frontmatter` (the unmatched input passes through `.trim()`ed, so the result is the whole CRLF string, not `"body"`).

- [ ] **Minimal implementation.** In `stripFrontmatter`, replace the regex line

```ts
	const match = content.match(/^---\n[\s\S]*?\n---\n([\s\S]*)$/);
```

with

```ts
	const match = content.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n([\s\S]*)$/);
```

- [ ] **Run and expect PASS:** `node tests/flow-skills-extension.test.mjs` — green, including the pre-existing LF check `"stripFrontmatter drops frontmatter"`.
- [ ] **Full suite:** `sh tests/run.sh` — green.
- [ ] **Commit:** `fix(pi): strip CRLF frontmatter in flow-skills bootstrap`

---

### Task 3: flow-skills.ts — do not throw on a null transcript entry

**Files:** `pi/extensions/flow-skills.ts`, `tests/flow-skills-extension.test.mjs`

**Interfaces:** none exported — `messageContainsBootstrap(message: unknown): boolean` is module-private; the behavior is pinned through the registered `context` handler.

**Background.** The `context` handler runs `event.messages.some(messageContainsBootstrap)` over the whole transcript. `messageContainsBootstrap` begins with an unguarded property access (line 53 as of `e157bc9`):

```ts
function messageContainsBootstrap(message: unknown): boolean {
	const content = (message as { content?: unknown }).content;
```

If any entry in the messages array is `null`, that access throws `TypeError: Cannot read properties of null`, killing the handler. The function's own sibling code already guards array parts with `part && typeof part === "object" &&` — the top of the function needs the same discipline. A `null` entry simply does not contain the bootstrap: return `false` for it, scan the rest, inject as normal.

- [ ] **Write the failing test.** In `tests/flow-skills-extension.test.mjs`, add at the end of the handler section, after the check named `"re-arms after session_start"`. Use a fresh handler registration so the arm/disarm state of the earlier block cannot interfere:

```js
// A null transcript entry must not crash the bootstrap scan.
const nullSafeHandlers = {};
flowSkills({ on: (event, fn) => (nullSafeHandlers[event] = fn) });
let nullMsgResult = null;
let nullMsgThrew = false;
try {
	nullMsgResult = await nullSafeHandlers.context({
		messages: [null, { role: "user", content: "hi" }],
	});
} catch {
	nullMsgThrew = true;
}
check("null message entry does not throw", !nullMsgThrew);
check(
	"bootstrap still injected past the null entry",
	nullMsgResult != null &&
		nullMsgResult.messages.length === 3 &&
		nullMsgResult.messages[0].content[0].text.includes(
			"flow-using-skills bootstrap",
		),
);
```

- [ ] **Run and expect FAIL:** `node tests/flow-skills-extension.test.mjs` — expect `FAIL - null message entry does not throw` and `FAIL - bootstrap still injected past the null entry` (the async handler rejects with the `TypeError`, which the `try` captures).

- [ ] **Minimal implementation.** In `messageContainsBootstrap`, guard before the property access:

```ts
function messageContainsBootstrap(message: unknown): boolean {
	if (message == null) return false;
	const content = (message as { content?: unknown }).content;
```

(`== null` covers both `null` and `undefined`; property access on other primitives does not throw in JavaScript, so this is the whole guard — matching the minimal style of the sibling `part &&` guard below it.)

- [ ] **Run and expect PASS:** `node tests/flow-skills-extension.test.mjs` — green.
- [ ] **Full suite:** `sh tests/run.sh` — green.
- [ ] **Commit:** `fix(pi): skip null transcript entries in flow-skills bootstrap scan`

---

### Task 4: model-ladder.ts — normalize provider-prefixed model ids

**Files:** `pi/extensions/model-ladder.ts`, `tests/model-ladder.test.mjs`

**Interfaces:**
- New export `normalizeModelId(id: string): string` — strips everything up to and including the **last** `/`; an id with no slash passes through unchanged.
- `buildLadder(provider, modelId)` — signature unchanged; internally compares and renders the normalized id. `CATALOGS[*].rungIds` stay bare.

**Background.** `buildLadder` in `pi/extensions/model-ladder.ts` decides between the full ladder and the single-model directive by rung membership (lines 189–191 as of `e157bc9`):

```ts
	if (modelId && !catalog.rungIds.includes(modelId)) {
		return singleModelDirective(provider, modelId);
	}
```

`rungIds` are deliberately bare (`"qwen3.8-max"`, not `"qwen-token-plan/qwen3.8-max"`), and today pi's `ctx.model?.id` is bare too. But if pi ever returns provider-prefixed ids (`qwen-token-plan/qwen3.8-max`), the `includes` check fails for every rung, so **every curated session silently degrades to the single-model directive** — subagent dispatch loses the whole ladder with nothing in the transcript marking it. The fix: normalize the incoming id once at the top of `buildLadder` and use the bare id both for the `rungIds` lookup and inside `singleModelDirective`. The latter matters because the directive renders `` `${provider}/${modelId}` ``, and a prefixed id would otherwise produce a doubled, undispatchable ref like `deepseek/deepseek/deepseek-v4-flash`. `rungIds` themselves stay bare and untouched. An uncurated provider's prefixed id still gets the single-model directive (now with a correctly single-prefixed ref).

- [ ] **Write the failing tests.** In `tests/model-ladder.test.mjs`, add `normalizeModelId` to the extension import:

```js
import modelLadder, {
	CATALOGS,
	buildLadder,
	normalizeModelId,
} from "../pi/extensions/model-ladder.ts";
```

Insert the pure-function block directly after the check named `"an unknown provider is not special-cased to deepseek"` (end of the uncurated-directive block):

```js
// normalizeModelId: pi's ctx.model.id is bare today, but a provider-prefixed
// id (`qwen-token-plan/qwen3.8-max`) must not silently degrade every curated
// session to the single-model directive — the rungIds stay bare, so the
// incoming id is normalized before the membership check.
check(
	"normalizeModelId strips a provider prefix",
	normalizeModelId("qwen-token-plan/qwen3.8-max") === "qwen3.8-max",
);
check(
	"normalizeModelId keeps a bare id unchanged",
	normalizeModelId("qwen3.8-max") === "qwen3.8-max",
);
check(
	"normalizeModelId strips up to the LAST slash",
	normalizeModelId("a/b/qwen3.8-max") === "qwen3.8-max",
);
check(
	"prefixed qwen rung id still gets the ladder",
	buildLadder("qwen-token-plan", "qwen-token-plan/qwen3.8-max").includes(
		"This harness exposes three rungs",
	),
);
check(
	"prefixed codex rung id still gets the ladder",
	buildLadder("openai-codex", "openai-codex/gpt-5.6-terra").includes(
		"This harness exposes three rungs",
	),
);
check(
	"prefixed NON-rung id still gets the directive",
	buildLadder("qwen-token-plan", "qwen-token-plan/deepseek-v4-pro").includes(
		"single-model session",
	),
);
const prefixedUncurated = buildLadder("deepseek", "deepseek/deepseek-v4-flash");
check(
	"uncurated provider's prefixed id still gets the directive",
	prefixedUncurated?.includes("single-model session"),
);
check(
	"directive built from a prefixed id does not double the prefix",
	prefixedUncurated.includes("`deepseek/deepseek-v4-flash`") &&
		!prefixedUncurated.includes("deepseek/deepseek/"),
);
```

And insert the composed check directly after the check named `"mid-session switch swaps the injection"` (it needs `runHandler`, which is defined just above that block):

```js
const prefixedRungRun = await runHandler({
	provider: "qwen-token-plan",
	id: "qwen-token-plan/qwen3.8-max",
});
check(
	"composed prefixed rung id injects the ladder, not the directive",
	prefixedRungRun.result.systemPrompt.includes(
		"`qwen-token-plan/qwen3.8-max`",
	) && !prefixedRungRun.result.systemPrompt.includes("single-model session"),
);
```

- [ ] **Run and expect FAIL:** `node tests/model-ladder.test.mjs` — expect the run to fail. Initially it dies at import time (`normalizeModelId` is not exported). Once the export exists but before `buildLadder` uses it, the failing checks are exactly: `"prefixed qwen rung id still gets the ladder"`, `"prefixed codex rung id still gets the ladder"`, `"directive built from a prefixed id does not double the prefix"`, and `"composed prefixed rung id injects the ladder, not the directive"`. (The two prefixed-directive checks pass even on current code — a non-rung id already gets the directive — they are pins, not red drivers.)

- [ ] **Minimal implementation.** In `pi/extensions/model-ladder.ts`, add above `buildLadder`:

```ts
/**
 * The bare model id: strips a provider prefix ("qwen-token-plan/qwen3.8-max"
 * -> "qwen3.8-max"), taking everything after the LAST slash; an id with no
 * slash passes through unchanged. pi's ctx.model.id is bare today, but a
 * provider-prefixed id would otherwise fail the rungIds membership check and
 * silently degrade every curated session to the single-model directive.
 */
export function normalizeModelId(id: string): string {
	const slash = id.lastIndexOf("/");
	return slash === -1 ? id : id.slice(slash + 1);
}
```

Then normalize once at entry and use the bare id throughout — replace the body of `buildLadder` with:

```ts
	if (!provider) return null;
	const bareId = modelId === undefined ? undefined : normalizeModelId(modelId);
	const catalog = CATALOGS[provider];
	if (!catalog) {
		return bareId ? singleModelDirective(provider, bareId) : null;
	}
	if (bareId && !catalog.rungIds.includes(bareId)) {
		return singleModelDirective(provider, bareId);
	}
	return `${HEADING}\n\n${catalog.rungs}\n\n${doctrine(catalog.cheapest, catalog.mid)}`;
```

`rungIds`, `CATALOGS`, `singleModelDirective`, and the default export are untouched.

- [ ] **Run and expect PASS:** `node tests/model-ladder.test.mjs` — green, including every pre-existing bare-id check (bare ids pass through `normalizeModelId` unchanged).
- [ ] **Full suite:** `sh tests/run.sh` — green.
- [ ] **Commit:** `fix(pi): compare bare model ids for ladder rung membership`

---

### Task 5: tests/run.sh — glob discovery, run all, summarize

**Files:** `tests/run.sh`

**Interfaces:** the runner's CLI contract — `sh tests/run.sh` exits `0` iff every suite passed; it prints each suite's own output as today, followed by a summary of one `PASS <file>` / `FAIL <file>` line per suite.

**Background.** `tests/run.sh` as of `e157bc9` is a hardcoded, fail-fast list — quoted in full (sweep plans 03 and 04 may have appended more entries by the time you read it; the rewrite below replaces the whole list, so extra entries are absorbed):

```sh
#!/usr/bin/env sh
# Runs every ai-stack test suite. Run before committing hook/extension changes.
set -eu
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)

sh "$HERE/load-ai-memory.test.sh"
printf '\n'
sh "$HERE/shared-skills-config.test.sh"
printf '\n'
sh "$HERE/install.test.sh"
printf '\n'
node "$HERE/ai-memory.test.mjs"

printf '\n'
node "$HERE/statusline.test.mjs"

printf '\n'
node "$HERE/model-ladder.test.mjs"

printf '\n'
node "$HERE/qwen-token-plan-catalog.test.mjs"

printf '\n'
node "$HERE/explore-upstream-drift.test.mjs"

printf '\n'
node "$HERE/flow-skills.test.mjs"

printf '\n'
node "$HERE/flow-skills-extension.test.mjs"
```

Two defects. First, a new `tests/*.test.mjs` or `tests/*.test.sh` file is **silently skipped** until someone remembers to hand-add it. Second, with `set -eu` the first failing suite aborts the run, hiding the state of every suite after it. The fix: discover suites by glob, run **all** of them collecting a failure count, print a per-suite summary, and exit nonzero if any failed. Suite output style stays as today (each suite prints its own lines, blank line between suites). Each suite is a self-contained script (each `.mjs` resolves its own paths from `import.meta.url`, each `.sh` computes its own directory), so glob-alphabetical order within each extension group is safe; `.sh` suites keep running before `.mjs` suites as today. `tests/fixtures/` and `tests/helpers/` do not match the globs, so they stay excluded. This task rewrites the runner itself, so verification is direct execution with a scratch failing suite rather than TDD.

- [ ] **Replace `tests/run.sh` in full with:**

```sh
#!/usr/bin/env sh
# Runs every ai-stack test suite. Run before committing hook/extension changes.
# Suites are discovered by glob — drop a *.test.sh or *.test.mjs file into
# tests/ and it runs, nothing is hand-listed. Every suite runs even when an
# earlier one fails: failures are counted, a PASS/FAIL summary prints at the
# end, and the exit status is nonzero if any suite failed.
set -eu
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)

failures=0
summary=""

# $1 = suite path, $2 = interpreter (sh or node). The suite runs inside the
# `if`, so a failing suite does not trip `set -e` — it is counted instead.
run_suite() {
	name=$(basename -- "$1")
	if "$2" "$1"; then
		summary="${summary}PASS ${name}\n"
	else
		failures=$((failures + 1))
		summary="${summary}FAIL ${name}\n"
	fi
	printf '\n'
}

for f in "$HERE"/*.test.sh; do
	[ -e "$f" ] || continue
	run_suite "$f" sh
done
for f in "$HERE"/*.test.mjs; do
	[ -e "$f" ] || continue
	run_suite "$f" node
done

printf '%b' "$summary"
[ "$failures" -eq 0 ]
```

Notes: `[ -e "$f" ] || continue` guards the POSIX no-match case where the glob stays a literal string; `printf '%b'` expands the `\n` sequences accumulated in `summary` and is POSIX; the final `[ "$failures" -eq 0 ]` is the script's exit status.

- [ ] **Verify discovery and run-all with a scratch failing suite.** Create it and run — three things must hold: it was discovered without editing the runner, the other suites still ran after it failed, and the exit status is nonzero:

```sh
printf 'console.log("FAIL - scratch: deliberate");\nprocess.exit(1);\n' > tests/zz-scratch.test.mjs
sh -c 'sh tests/run.sh; echo "exit=$?"'
```

Expect: the summary contains `FAIL zz-scratch.test.mjs`, every real suite still appears in the summary (as `PASS <name>`), and the last output line is `exit=1`.

- [ ] **Remove the scratch suite and verify green:**

```sh
rm tests/zz-scratch.test.mjs
sh -c 'sh tests/run.sh; echo "exit=$?"'
```

Expect: every suite listed as `PASS`, last line `exit=0`. Confirm with `git status` that `tests/zz-scratch.test.mjs` is gone — it must not be committed.

- [ ] **Full suite:** `sh tests/run.sh` — green (same command as above; run once more after any final touch-up).
- [ ] **Commit:** `fix(tests): glob-discover suites in run.sh and run all before failing`

---

### Task 6: weft hooks.json — drop the non-schema `args` field, quote the path

**Files:** `claude/marketplace/plugins/weft/hooks/hooks.json`

**Interfaces:** Claude Code plugin hook schema — a `SessionStart` hook entry carries `type` and `command` (plus optionals like `timeout`); there is no `args` field.

**Background.** The weft plugin's hook manifest as of `e157bc9` is exactly:

```json
{
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "${CLAUDE_PLUGIN_ROOT}/hooks/claude-session-start.sh",
            "args": []
          }
        ]
      }
    ]
  }
}
```

Two defects. First, `"args": []` is not a field in Claude Code's hook schema — dead weight implying a pass-arguments contract that does not exist. Second, Claude Code executes the `command` string through a shell (`sh`), expanding `${CLAUDE_PLUGIN_ROOT}` at run time; unquoted, a plugin root containing spaces word-splits the path and the hook breaks. The fix: delete `args` and wrap the expansion in shell-level double quotes inside the JSON string. **No test suite covers `hooks.json`**, so verification is `jq` parsing plus a grep for the quoted expansion — there is no red/green cycle for this task.

- [ ] **Replace the file content with** (keep the file's 2-space JSON indentation — the tab rule is for `.ts` only):

```json
{
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "\"${CLAUDE_PLUGIN_ROOT}/hooks/claude-session-start.sh\""
          }
        ]
      }
    ]
  }
}
```

- [ ] **Verify it parses and carries the quoted expansion:**

```sh
jq . claude/marketplace/plugins/weft/hooks/hooks.json
jq -r '.hooks.SessionStart[0].hooks[0].command' claude/marketplace/plugins/weft/hooks/hooks.json
```

Expect: `jq .` prints the object (valid JSON); the second command prints exactly `"${CLAUDE_PLUGIN_ROOT}/hooks/claude-session-start.sh"` **including** the surrounding double quotes — those are the shell-level quotes the hook runner's `sh` sees, which keep a space-containing plugin root as one word.

- [ ] **Verify `args` is gone and the quoting survives a raw grep** (run in a POSIX shell; the leading `!` negates the grep):

```sh
! grep -q '"args"' claude/marketplace/plugins/weft/hooks/hooks.json
grep -F '\"${CLAUDE_PLUGIN_ROOT}' claude/marketplace/plugins/weft/hooks/hooks.json
```

Expect: the first command succeeds silently (no `args` anywhere in the file); the second prints the `command` line, confirming the escaped quote sits immediately before the expansion in the raw file.

- [ ] **Full suite:** `sh tests/run.sh` — green (nothing here is covered by it, but the constraint is: full suite before every commit).
- [ ] **Commit:** `fix(weft): quote SessionStart hook path and drop non-schema args field`
