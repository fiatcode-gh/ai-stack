# model-ladder follow-ups Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the test suite and the weft AI-memory lookup worktree-safe, add an
automated guard against upstream drift in `pi/agents/Explore.md`, and reconcile
the model ladder's two-rung doctrine with its three-tier consumer.

**Architecture:** Three independent changes, sequenced cheapest-and-most-enabling
first. Task 1 teaches `gitRepoName` and the awk hook to resolve a linked worktree
back to its main repository (via the `commondir` file / `--git-common-dir`) while
leaving submodules on their own name, and replaces a hardcoded-checkout-name
assertion with real git fixtures. Task 2 adds a skip-when-absent test that
imports upstream's built `default-agents.js` and compares it field-by-field
against our override. Task 3 is a text-only edit to the ladder's dispatch
doctrine. Tasks 2 and 3 share a new frontmatter helper introduced in Task 2.

**Tech Stack:** POSIX `sh`, `awk`, `git` ≥ 2.31, Node v24 (native TypeScript
type-stripping, no transpiler), zero third-party dependencies.

**Spec:** `docs/superpowers/specs/2026-07-28-model-ladder-followups-design.md`

## Global Constraints

- **No new dependencies.** Node built-ins and POSIX tools only. There is no
  `package.json`, no `tsc`, no linter, and no CI in this repo.
- **No typecheck exists.** The pi API surface is verifiable only by reading
  installed typings at
  `/var/home/user/.fnm/node-versions/v24.15.0/installation/lib/node_modules/@earendil-works/pi-coding-agent/dist/`
  and the engine source at
  `~/.pi/agent/npm/node_modules/@tintinweb/pi-subagents/src/`. Do not trust
  model recall about either.
- **Extension module scope must contain only `import type`.** The test harness
  loads `.ts` files directly via Node's type-stripping with no `node_modules`
  present. This constraint binds `pi/extensions/*.ts`. It does **not** bind
  `lib/ai-memory.ts`, which already imports `node:fs` and `node:path` at module
  scope and is loaded the same way (Node built-ins resolve fine).
- **Tabs** for indentation in `.ts`, `.mjs` and `.sh`.
- **Conventional Commits.** Work happens on branch
  `follow-up/model-ladder-hardening`, already created off `main`. Do not commit
  to `main`.
- **Never run `ln` against anything under `~/.pi/`.** `~/.pi/agent/agents` is a
  directory symlink into this repo; per-file linking there operates on tracked
  files. No task in this plan needs `ln`.
- **Never create a git worktree of the ai-stack repo from inside a test.** All
  worktree and submodule fixtures are built inside `mktemp`/`mkdtemp`
  directories from throwaway repos created in that same directory.
- Tests live in `tests/`, run via `sh tests/run.sh`, and use the existing
  `check(name, cond)` / `expect_has` harnesses. `tests/model-ladder.test.mjs`
  and `tests/statusline.test.mjs` are the patterns to copy.
- **Verified baseline:** `sh tests/run.sh` is green at 204 checks on `main` in
  the main checkout, and aborts after 43 checks inside a git worktree.

---

## File Structure

**Task 1 — worktree-safe project key**
- Modify: `lib/ai-memory.ts:28-42` — `gitRepoName` gains a gitfile branch; new
  private `mainRepoFromGitfile` helper. Public API unchanged.
- Modify: `hooks/load-ai-memory.sh:9-24` — header comment + project-key block.
- Modify: `tests/ai-memory.test.mjs:54` — delete the `"ai-stack"` literal
  assertion; add a real-git-fixture block.
- Modify: `tests/load-ai-memory.test.sh:48-57` — add worktree + submodule cases.
- Modify: `pi/README.md:24-28` — note the worktree resolution on the
  `ai-memory.ts` bullet.

**Task 2 — upstream drift guard**
- Create: `tests/helpers/agent-md.mjs` — shared agent-`.md` frontmatter reader.
- Create: `tests/explore-upstream-drift.test.mjs` — the guard.
- Modify: `tests/run.sh` — append the new file.
- Modify: `tests/model-ladder.test.mjs:92-107` — rewrite onto the helper.
- Modify: `pi/README.md:73-76` — point the drift note at the guard.

**Task 3 — tier clause**
- Modify: `pi/extensions/model-ladder.ts:57,65-68` — `zai` cheap rung text and
  `doctrine()`.
- Modify: `tests/model-ladder.test.mjs` — clause assertions for both providers.

---

## Task 1: Worktree-safe project key

**Files:**
- Modify: `lib/ai-memory.ts:28-42`
- Modify: `hooks/load-ai-memory.sh:9-24`
- Modify: `pi/README.md:24-28`
- Test: `tests/ai-memory.test.mjs:54` (replace), `tests/load-ai-memory.test.sh:48-57` (extend)

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: no new public API. `projectKey(cwd: string, env: NodeJS.ProcessEnv): string`,
  `hubPath`, `sliceHubForProject` and `memoryBlock` keep their exact current
  signatures and behavior. Only the value `projectKey` returns inside a linked
  worktree changes.

### Background the implementer needs

`lib/ai-memory.ts` is shared by three consumers: `pi/extensions/ai-memory.ts:15`,
`opencode/plugin/ai-memory.ts:23`, and — as an independent awk reimplementation
of the same contract — `hooks/load-ai-memory.sh`. The module header says to keep
them in step. This task changes two of the three; the OpenCode plugin picks the
change up for free because it imports the shared module.

A `.git` **file** (rather than directory) means one of two things, and they need
opposite answers:

| shape | `gitdir:` contents | has `commondir`? | correct project key |
| --- | --- | --- | --- |
| linked worktree | **absolute** path, e.g. `/…/ai-stack/.git/worktrees/wt-shape` | yes, bytes `../..\n` | the **main** repo's name |
| submodule | **relative** path, e.g. `../../.git/modules/vendor/mylib` | no | the **submodule's own** name |

Two traps, both confirmed by probe:

1. The gitdir path must be resolved **relative to the directory containing
   `.git`**, because submodules write the relative form. A fix that assumes the
   absolute form works on worktrees and silently breaks submodules.
2. In `sh`, `git rev-parse --git-common-dir` returns a bare `.git` in the main
   checkout, so `--path-format=absolute` is required (git ≥ 2.31).

### Steps

- [ ] **Step 1: Write the failing test for the TypeScript side**

In `tests/ai-memory.test.mjs`, **delete** line 54 entirely:

```js
check("projectKey: git repo basename", projectKey(here, {}) === "ai-stack");
```

Add these imports at the top, alongside the existing ones:

```js
import os from "node:os";
import { execFileSync } from "node:child_process";
```

Then append this block immediately after the two surviving `projectKey` checks
(the `override wins` / `empty override falls through` pair):

```js
// projectKey's git-repo-name path, against real git fixtures. Asserting the
// checkout's own basename would fail in any worktree and would only ever
// restate the directory the suite happens to live in, so the shapes are built
// here instead. A linked worktree must resolve to its MAIN repo (the whole
// point: a worktree keeps the parent project's memory); a submodule must keep
// its own name, because it is a different project.
const git = (cwd, ...args) =>
	execFileSync("git", args, {
		cwd,
		stdio: ["ignore", "pipe", "pipe"],
		env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" },
	});

const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "ai-stack-gitfix-"));
try {
	// plain repo named "solo"
	const solo = path.join(sandbox, "solo");
	fs.mkdirSync(path.join(solo, "nested", "deep"), { recursive: true });
	git(solo, "init", "-q", "-b", "main");
	git(solo, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "init");

	check("projectKey: plain repo -> own basename", projectKey(solo, {}) === "solo");
	check(
		"projectKey: nested subdir -> repo basename",
		projectKey(path.join(solo, "nested", "deep"), {}) === "solo",
	);

	// linked worktree, deliberately NOT named after the repo
	const wt = path.join(sandbox, "solo-feature-x");
	git(solo, "worktree", "add", "--detach", "-q", wt, "HEAD");
	fs.mkdirSync(path.join(wt, "nested"), { recursive: true });

	check("projectKey: linked worktree -> main repo basename", projectKey(wt, {}) === "solo");
	check(
		"projectKey: worktree subdir -> main repo basename",
		projectKey(path.join(wt, "nested"), {}) === "solo",
	);
	check("projectKey: WEFT_PROJECT still wins inside a worktree", projectKey(wt, { WEFT_PROJECT: "weft" }) === "weft");

	// submodule keeps its own name — a submodule is a different project
	const superp = path.join(sandbox, "superproj");
	fs.mkdirSync(superp, { recursive: true });
	git(superp, "init", "-q", "-b", "main");
	git(superp, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "init");
	git(
		superp, "-c", "protocol.file.allow=always", "-c", "user.email=t@t", "-c", "user.name=t",
		"submodule", "add", "-q", solo, "vendor/mylib",
	);

	check("projectKey: submodule -> own basename", projectKey(path.join(superp, "vendor", "mylib"), {}) === "mylib");
	check("projectKey: superproject -> own basename", projectKey(superp, {}) === "superproj");

	// a malformed gitfile must degrade to the containing directory's name,
	// never throw. git will not produce this, so it is hand-written.
	const broken = path.join(sandbox, "broken-repo");
	fs.mkdirSync(broken, { recursive: true });
	fs.writeFileSync(path.join(broken, ".git"), "this is not a gitfile\n");
	check("projectKey: malformed gitfile -> own basename", projectKey(broken, {}) === "broken-repo");

	// no repository anywhere above -> ""
	check("projectKey: outside any repo -> empty", projectKey(os.tmpdir(), {}) === "");
} finally {
	fs.rmSync(sandbox, { recursive: true, force: true });
}
```

Note on the last check: `os.tmpdir()` is `/tmp`, which is not inside a
repository. `sandbox` lives under it but the check passes the tmpdir root, not
the sandbox.

- [ ] **Step 2: Run it and confirm the worktree checks fail**

Run: `node tests/ai-memory.test.mjs`

Expected: FAIL on exactly `projectKey: linked worktree -> main repo basename`
and `projectKey: worktree subdir -> main repo basename`, both returning
`"solo-feature-x"` instead of `"solo"`. Every other new check passes already —
they pin current-correct behavior against the regression risk in Step 3. Exit
code 1.

- [ ] **Step 3: Implement the TypeScript fix**

In `lib/ai-memory.ts`, replace the whole `gitRepoName` function (lines 28-37):

```ts
/** Directory name of the nearest ancestor containing `.git`, or "". */
function gitRepoName(startDir: string): string {
	let dir = startDir;
	for (;;) {
		if (fs.existsSync(path.join(dir, ".git"))) return path.basename(dir);
		const parent = path.dirname(dir);
		if (parent === dir) return "";
		dir = parent;
	}
}
```

with:

```ts
/**
 * Main-repository name for a `.git` *file*, or null when that file does not
 * describe a linked worktree.
 *
 * `git worktree add` writes an absolute `gitdir:` whose target holds a
 * `commondir` file pointing back at the main repo's .git; a submodule writes a
 * *relative* `gitdir:` and no `commondir`. Hence both `path.resolve` (to accept
 * either form) and the `commondir` test (to tell the two apart): a worktree
 * must report the parent project so it keeps that project's memory, while a
 * submodule is a different project and keeps its own name.
 *
 * Every failure path returns null so the caller degrades to the directory
 * basename. A malformed gitfile must never break session start.
 */
function mainRepoFromGitfile(dir: string, marker: string): string | null {
	try {
		const m = /^gitdir:\s*(.+?)\s*$/m.exec(fs.readFileSync(marker, "utf8"));
		if (!m) return null;
		const gitdir = path.resolve(dir, m[1]);
		const commondir = path.join(gitdir, "commondir");
		if (!fs.existsSync(commondir)) return null; // submodule, not a worktree
		const common = path.resolve(gitdir, fs.readFileSync(commondir, "utf8").trim());
		// ".../<repo>/.git" -> "<repo>"; a bare "<repo>.git" -> "<repo>".
		return path.basename(common) === ".git"
			? path.basename(path.dirname(common))
			: path.basename(common).replace(/\.git$/, "");
	} catch {
		return null;
	}
}

/**
 * Directory name of the nearest ancestor repo, or "". A linked worktree
 * resolves to its main repository (see mainRepoFromGitfile); everything else,
 * submodules included, reports its own directory name.
 */
function gitRepoName(startDir: string): string {
	let dir = startDir;
	for (;;) {
		const marker = path.join(dir, ".git");
		let stat: fs.Stats | null;
		try {
			stat = fs.statSync(marker);
		} catch {
			stat = null;
		}
		if (stat) {
			if (stat.isDirectory()) return path.basename(dir);
			return mainRepoFromGitfile(dir, marker) ?? path.basename(dir);
		}
		const parent = path.dirname(dir);
		if (parent === dir) return "";
		dir = parent;
	}
}
```

Also update the `projectKey` docstring on line 39 to name the new behavior:

```ts
/**
 * Project key: $WEFT_PROJECT wins, else the git repo dir name (a linked
 * worktree resolves to its main repo), else "".
 */
```

- [ ] **Step 4: Run the TypeScript test and confirm green**

Run: `node tests/ai-memory.test.mjs`
Expected: PASS, all checks green including the two that failed in Step 2.

- [ ] **Step 5: Write the failing test for the shell hook**

In `tests/load-ai-memory.test.sh`, insert after the existing `no repo` block
(after line 62, before the `backward compat` section):

```sh
# worktree: a linked worktree must resolve to its MAIN repo, so a worktree
# whose directory is NOT named after the project still gets that project's
# section. This is the regression that made the suite unusable in a worktree.
git -C "$tmp/weft" -c user.email=t@t -c user.name=t commit -q --allow-empty -m init
git -C "$tmp/weft" worktree add --detach -q "$tmp/weft-feature-x" HEAD

out=$(cd "$tmp/weft-feature-x" && WEFT_GRAPH="$FIXTURE" env -u WEFT_PROJECT sh "$HOOK")
expect_has  "worktree: parent project section present" WEFT_MARK "$out"
expect_omit "worktree: ft absent"                      FRUIT_MARK "$out"

# submodule: a submodule is a different project and keeps its OWN name. Pins
# the rule against a naive --git-common-dir fix, which yields the parent of the
# modules path ("vendor") instead of the submodule name ("weft").
mkdir -p "$tmp/superproj"
git -C "$tmp/superproj" init -q
git -C "$tmp/superproj" -c user.email=t@t -c user.name=t commit -q --allow-empty -m init
git -C "$tmp/superproj" -c protocol.file.allow=always -c user.email=t@t -c user.name=t \
	submodule add -q "$tmp/weft" vendor/weft

out=$(cd "$tmp/superproj/vendor/weft" && WEFT_GRAPH="$FIXTURE" env -u WEFT_PROJECT sh "$HOOK")
expect_has  "submodule: own project section present" WEFT_MARK "$out"
```

The fixture repo at `$tmp/weft` and the worktree both live under the
`mktemp -d` that line 51's `trap` removes on exit, so nothing touches the
ai-stack repository.

- [ ] **Step 6: Run it and confirm the worktree case fails**

Run: `sh tests/load-ai-memory.test.sh`

Expected: FAIL on `worktree: parent project section present` — the hook derives
key `weft-feature-x`, which matches no heading, so `WEFT_MARK` is absent. The
`submodule: own project section present` check passes already (it pins Step 7
against the naive fix). Exit code 1.

- [ ] **Step 7: Implement the shell fix**

In `hooks/load-ai-memory.sh`, replace lines 21-24:

```sh
key="${WEFT_PROJECT:-}"
if [ -z "$key" ]; then
	top=$(git rev-parse --show-toplevel 2>/dev/null) && key=$(basename "$top")
fi
```

with:

```sh
key="${WEFT_PROJECT:-}"
if [ -z "$key" ]; then
	# --git-common-dir resolves a linked worktree back to its main repo, so a
	# worktree keeps the parent project's memory. --path-format=absolute is
	# required because the flag alone returns a bare ".git" in the main
	# checkout; it needs git >= 2.31, and older git falls through to the
	# worktree-blind toplevel rather than emitting an empty key.
	common=$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)
	if [ -n "$common" ]; then
		# ".../<repo>/.git" -> "<repo>". Anything else is a submodule's
		# .git/modules/<path>, whose basename is already the submodule name.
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

And amend the header comment at lines 9-11 to read:

```sh
# Project key: $WEFT_PROJECT wins (per-repo escape hatch), else the git repo
# directory name — resolving a linked worktree back to its main repository, so a
# worktree keeps the parent project's memory, while a submodule keeps its own —
# else empty (⇒ Global-only). Matching is normalised (lowercase, alphanumerics
# only) on both sides, so "fruit-tracker" ⇔ "## [[Fruit Tracker]]".
```

- [ ] **Step 8: Run the shell test and confirm green**

Run: `sh tests/load-ai-memory.test.sh`
Expected: PASS — all checks green.

- [ ] **Step 9: Prove the two implementations agree**

They are independent implementations of one contract that reach the submodule
answer by different mechanisms, so agreement is asserted, not assumed. Run both
suites and confirm the worktree and submodule checks are green in each:

```sh
node tests/ai-memory.test.mjs | grep -E "worktree|submodule|superproject"
sh tests/load-ai-memory.test.sh | grep -E "worktree|submodule"
```

Expected: every matched line begins `ok   -`.

- [ ] **Step 10: Run the whole suite in the main checkout**

Run: `sh tests/run.sh`
Expected: PASS end to end, reaching `model-ladder.test.mjs`. Record the new
total check count — this task removes one check and adds nine to
`ai-memory.test.mjs` plus three to `load-ai-memory.test.sh`, so the total rises
from 204.

- [ ] **Step 10b: Update the `ai-memory.ts` bullet in `pi/README.md`**

The bullet at lines 24-28 describes the project slice but not the worktree
property. Extend its parenthetical so it reads:

```markdown
- **`extensions/ai-memory.ts`** — injects the weft AI Memory hub into the system
  prompt each turn, sliced to the current project (the `## Global` section plus
  the `## [[Project]]` section matching `$WEFT_PROJECT`/the git repo name — a pi
  port of the Claude Code SessionStart hook). A linked worktree resolves to its
  main repository, so working in a worktree keeps the parent project's memory;
  a submodule keeps its own. Silent no-op when `$WEFT_GRAPH` is unset, missing,
  or empty.
```

- [ ] **Step 11: Commit**

```bash
git add lib/ai-memory.ts hooks/load-ai-memory.sh tests/ai-memory.test.mjs tests/load-ai-memory.test.sh pi/README.md
git commit -m "fix(memory): resolve a linked worktree to its main repo for the project key

A linked worktree's .git is a gitfile, so gitRepoName returned the worktree
directory name and the awk hook's --show-toplevel did the same. Any worktree
therefore silently dropped its project's AI-memory section, and the suite's
hardcoded \"ai-stack\" assertion aborted tests/run.sh before it reached the
later files. Submodules keep their own name — they are different projects."
```

Use a real double-quoted `"ai-stack"` in the message; the escaping above is an
artifact of this document.

- [ ] **Step 12: Run the whole suite inside a git worktree — the actual fix**

**This must come after the commit, not before.** `git worktree add … HEAD`
checks out the *committed* tree, so running it on uncommitted edits verifies
stale code — during execution this produced a spurious failure from the old
hardcoded assertion still present in the previous HEAD.

Verify the way the definition of done requires: a worktree whose directory is
**not** named `ai-stack`. Do not rename a worktree afterwards.

```sh
WT=$(mktemp -d)/ladder-followups
git worktree add --detach "$WT" HEAD
sh "$WT/tests/run.sh"; echo "exit=$?"
```

Expected: `exit=0`, and the run reaches `model-ladder.test.mjs` instead of
aborting after `ai-memory.test.mjs`. Then clean up:

```sh
git worktree remove --force "$WT"
git worktree list   # only the pre-existing worktrees remain
```

---

## Task 2: Upstream drift guard for `pi/agents/Explore.md`

**Files:**
- Create: `tests/helpers/agent-md.mjs`
- Create: `tests/explore-upstream-drift.test.mjs`
- Modify: `tests/run.sh`
- Modify: `tests/model-ladder.test.mjs:92-107`
- Modify: `pi/README.md:73-76`

**Interfaces:**
- Consumes: nothing from Task 1.
- Produces: `readAgentMd(filePath: string) => { frontmatter: Record<string,string>, keys: string[], body: string }`
  from `tests/helpers/agent-md.mjs`. `frontmatter` maps each non-comment key to
  its **raw, unparsed** value string. `keys` is the array of raw trimmed
  non-comment, non-blank frontmatter lines (for `startsWith`-style assertions).
  `body` is everything after the closing fence, `.trim()`ed. Task 3 does not use
  it; `tests/model-ladder.test.mjs` does.

### Background the implementer needs

`registerAgents` (`agent-types.ts:40-54`) seeds `DEFAULT_AGENTS` then overlays
user agents with whole-object replacement — no field merge. So
`pi/agents/Explore.md` carries a frozen copy of the built-in's description,
tools and prompt body, and drifts as upstream evolves. `pi/README.md:75-76`
asks for a manual diff on every package bump; nothing enforces it.

**Do not parse `src/default-agents.ts`.** Two probes settled this:

- `await import()` of `src/default-agents.ts` fails with
  `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`. Node refuses type-stripping for
  files under `node_modules`, so the trick the rest of the suite uses is
  unavailable.
- `dist/default-agents.js` is plain ESM and imports cleanly, yielding the real
  `DEFAULT_AGENTS` Map. Use it.

Verified at `@tintinweb/pi-subagents` 0.14.3: `description`,
`builtinToolNames`, `systemPrompt` and `promptMode` all match our override
exactly, and upstream still carries `model: "anthropic/claude-haiku-4-5"`. The
guard is green on arrival; the red phase is Step 5, which mutates each side to
prove each assertion actually fires.

Field name mapping between the two representations:

| our `.md` frontmatter | upstream object |
| --- | --- |
| `description` (JSON-quoted string) | `description` |
| `tools` (CSV) | `builtinToolNames` (array) |
| `display_name` | `displayName` |
| `prompt_mode` | `promptMode` (`"append"` iff literally `append`, else `"replace"` — `custom-agents.ts:77`) |
| body after the fence, trimmed | `systemPrompt` (`custom-agents.ts:76`) |

### Steps

- [ ] **Step 1: Create the shared frontmatter helper**

Create `tests/helpers/agent-md.mjs`:

```js
// Minimal reader for pi agent-definition .md files (frontmatter + body), shared
// by the tests that assert on pi/agents/*.md.
//
// Deliberately NOT a YAML parser: it returns raw value strings and leaves
// interpretation to the caller, so one file can assert "no `model:` key" while
// another compares values against upstream. pi itself parses these with the
// `yaml` package via parseFrontmatter (custom-agents.ts:56); this reader covers
// only the flat `key: value` + `#` comment subset our own files use. Callers
// that depend on a value's shape must assert that shape themselves.
import { readFileSync } from "node:fs";

export function readAgentMd(filePath) {
	const lines = readFileSync(filePath, "utf8").split("\n");
	if (lines[0] !== "---") throw new Error(`${filePath}: no opening frontmatter fence`);
	const end = lines.indexOf("---", 1);
	if (end < 0) throw new Error(`${filePath}: unterminated frontmatter`);

	// YAML comments are not keys; pi's parser drops them and so do we.
	const keys = lines
		.slice(1, end)
		.map((l) => l.trim())
		.filter((l) => l !== "" && !l.startsWith("#"));

	const frontmatter = {};
	for (const line of keys) {
		const i = line.indexOf(":");
		if (i > 0) frontmatter[line.slice(0, i).trim()] = line.slice(i + 1).trim();
	}

	return { frontmatter, keys, body: lines.slice(end + 1).join("\n").trim() };
}
```

- [ ] **Step 2: Write the drift guard**

Create `tests/explore-upstream-drift.test.mjs`:

```js
// Guards pi/agents/Explore.md against drift from the built-in it replaces.
//
// registerAgents does whole-object replacement with no field merge
// (agent-types.ts:40-54), so our override freezes upstream's description, tools
// and prompt at the version they were copied from. This compares them against
// the installed package and fails on any difference.
//
// It also asserts upstream STILL PINS a model. That is the assertion that earns
// this file: if upstream drops or repoints the pin, our override stops being a
// fix and becomes pure liability, and every comment justifying it becomes wrong.
//
// Dependency-free, and skips cleanly when the package is not on disk so a fresh
// clone on another machine still passes.
// Run: node tests/explore-upstream-drift.test.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readAgentMd } from "./helpers/agent-md.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const agentDir = process.env.PI_CODING_AGENT_DIR || path.join(os.homedir(), ".pi", "agent");
const upstreamPath = path.join(
	agentDir, "npm", "node_modules", "@tintinweb", "pi-subagents", "dist", "default-agents.js",
);

if (!fs.existsSync(upstreamPath)) {
	console.log("SKIP - @tintinweb/pi-subagents not installed; nothing to diff against");
	console.log(`       looked for ${upstreamPath}`);
	console.log("       (set PI_CODING_AGENT_DIR to point at a pi agent dir)");
	process.exit(0);
}

let n = 0;
let fails = 0;
function check(name, cond, detail) {
	n++;
	if (cond) console.log(`ok   - ${name}`);
	else {
		fails++;
		console.log(`FAIL - ${name}`);
		if (detail) console.log(detail);
	}
}

const { DEFAULT_AGENTS } = await import(upstreamPath);
const up = DEFAULT_AGENTS.get("Explore");
const { frontmatter: fm, body } = readAgentMd(path.join(here, "../pi/agents/Explore.md"));

check("upstream still defines an Explore agent", up !== undefined);
if (!up) {
	console.log("\nupstream dropped Explore entirely — our override is now unanchored");
	process.exit(1);
}

// The reader hands back raw values, so the JSON-quoted shape this file relies on
// is asserted here rather than assumed. A reformat to a YAML block scalar would
// otherwise compare a mangled string and could pass or fail for the wrong reason.
check(
	"our description is still a JSON-quoted scalar",
	fm.description?.startsWith('"'),
	"  reformatted away from a quoted scalar — teach this guard the new shape",
);

const ourDescription = fm.description?.startsWith('"') ? JSON.parse(fm.description) : fm.description;
check(
	"description matches upstream",
	ourDescription === up.description,
	`  ours:     ${JSON.stringify(ourDescription)}\n  upstream: ${JSON.stringify(up.description)}`,
);

const ourTools = (fm.tools ?? "").split(",").map((t) => t.trim()).filter(Boolean);
check(
	"tools match upstream builtinToolNames, in order",
	JSON.stringify(ourTools) === JSON.stringify(up.builtinToolNames),
	`  ours:     ${JSON.stringify(ourTools)}\n  upstream: ${JSON.stringify(up.builtinToolNames)}`,
);

check(
	"display_name matches upstream",
	fm.display_name === up.displayName,
	`  ours: ${fm.display_name} / upstream: ${up.displayName}`,
);

// custom-agents.ts:77 — "append" only when literally "append", else "replace".
const ourPromptMode = fm.prompt_mode === "append" ? "append" : "replace";
check(
	"prompt_mode matches upstream promptMode",
	ourPromptMode === up.promptMode,
	`  ours: ${ourPromptMode} / upstream: ${up.promptMode}`,
);

check(
	"prompt body matches upstream systemPrompt",
	body === up.systemPrompt,
	`  ours ${body.length} chars, upstream ${up.systemPrompt.length} chars — re-copy the built-in body`,
);

// The load-bearing one. Our override exists ONLY to strip this pin.
check(
	"upstream still pins anthropic/claude-haiku-4-5",
	up.model === "anthropic/claude-haiku-4-5",
	`  upstream model is now ${JSON.stringify(up.model)}.\n` +
		"  If the pin is gone, pi/agents/Explore.md no longer strips anything and is\n" +
		"  pure liability — every comment in it and in the ladder spec justifying it is\n" +
		"  now wrong. Re-read invocation-config.ts before changing this assertion.",
);

console.log(`\n${n - fails}/${n} passed`);
if (fails > 0) process.exit(1);
```

- [ ] **Step 3: Wire it into the runner**

Append to `tests/run.sh`:

```sh

printf '\n'
node "$HERE/explore-upstream-drift.test.mjs"
```

- [ ] **Step 4: Red phase — break the file first, then watch the guard fail**

A drift guard compares our copy against upstream, and they match today, so it
would pass the moment it is written. Writing it and running it green proves
nothing. Drive a real red phase by breaking the input **before** the first green
run:

```sh
cp pi/agents/Explore.md /tmp/Explore.md.bak
sed -i 's/Fast read-only search agent/Fast read-only SEARCH agent/' pi/agents/Explore.md
node tests/explore-upstream-drift.test.mjs; echo "exit=$? (want 1)"
```

Expected: FAIL on `description matches upstream`, printing both strings, exit 1.
If it passes here, the guard is vacuous — fix the guard, not the fixture.

Then restore and confirm green:

```sh
cp /tmp/Explore.md.bak pi/agents/Explore.md
git diff --stat pi/agents/Explore.md   # MUST be empty
node tests/explore-upstream-drift.test.mjs; echo "exit=$? (want 0)"
```

Expected: PASS, `8/8 passed` (the seven field checks plus the Explore-exists
check), exit 0. Green-on-arrival after restoring is correct — the override was
byte-identical to upstream at 0.14.3.

- [ ] **Step 5: Prove every *other* assertion also fires**

One red proves the harness works; it does not prove the remaining assertions are
wired to anything. Mutate each remaining field in turn, confirm red, restore.
Never leave a mutation behind.

A guard that has never gone red is not a guard. Mutate one side at a time in a
**scratch copy**, confirm red, then restore. Never leave a mutation behind.

`/tmp/Explore.md.bak` from Step 4 is the restore source; re-create it if gone.

```sh
cp pi/agents/Explore.md /tmp/Explore.md.bak

# 1. description drift — already proven in Step 4, not repeated here.

# 2. tool list drift
sed -i 's/^tools: read, bash, grep, find, ls$/tools: read, bash, grep, find/' pi/agents/Explore.md
node tests/explore-upstream-drift.test.mjs; echo "exit=$? (want 1)"
cp /tmp/Explore.md.bak pi/agents/Explore.md

# 3. one body character
sed -i 's/^You are a file search specialist\./You are a file search specialist!/' pi/agents/Explore.md
node tests/explore-upstream-drift.test.mjs; echo "exit=$? (want 1)"
cp /tmp/Explore.md.bak pi/agents/Explore.md

# 4. description reformatted away from a quoted scalar
sed -i 's/^description: "/description: /' pi/agents/Explore.md
node tests/explore-upstream-drift.test.mjs; echo "exit=$? (want 1)"
cp /tmp/Explore.md.bak pi/agents/Explore.md

git diff --stat pi/agents/Explore.md   # MUST be empty
```

Expected: `exit=1` on all three, each naming the specific failed check, and an
empty `git diff` at the end.

The upstream pin assertion cannot be mutated by editing our file. Prove it
against a doctored copy of upstream instead, leaving the installed package
untouched:

```sh
FAKE=$(mktemp -d)
mkdir -p "$FAKE/npm/node_modules/@tintinweb/pi-subagents/dist"
sed 's|"anthropic/claude-haiku-4-5"|undefined|' \
	~/.pi/agent/npm/node_modules/@tintinweb/pi-subagents/dist/default-agents.js \
	> "$FAKE/npm/node_modules/@tintinweb/pi-subagents/dist/default-agents.js"
PI_CODING_AGENT_DIR="$FAKE" node tests/explore-upstream-drift.test.mjs; echo "exit=$? (want 1)"
rm -rf "$FAKE"
```

Expected: `exit=1`, failing `upstream still pins anthropic/claude-haiku-4-5`
and printing the liability warning.

- [ ] **Step 6: Prove the skip path**

Run: `PI_CODING_AGENT_DIR=$(mktemp -d) node tests/explore-upstream-drift.test.mjs; echo "exit=$?"`

Expected: the three `SKIP` lines, no `ok`/`FAIL` lines, no `n/n passed` line,
and `exit=0`. This is what keeps a fresh clone on a machine without
`@tintinweb/pi-subagents` green.

- [ ] **Step 7: Rewrite `model-ladder.test.mjs` onto the shared helper**

Replace lines 92-107 of `tests/model-ladder.test.mjs` — from
`const exploreSrc = readFileSync(...)` through the `prompt_mode: replace`
check — with:

```js
const explorePath = path.join(here, "../pi/agents/Explore.md");
const { keys: exploreKeys } = readAgentMd(explorePath);
const exploreSrc = readFileSync(explorePath, "utf8");

check("Explore.md declares no model", !exploreKeys.some((l) => l.startsWith("model:")));
check("Explore.md keeps its description", exploreKeys.some((l) => l.startsWith("description:")));
check("Explore.md keeps its read-only tool list", exploreKeys.some((l) => l.startsWith("tools:")));
check("Explore.md keeps prompt_mode: replace", exploreKeys.some((l) => l === "prompt_mode: replace"));
```

`readAgentMd` throws on a missing or unterminated fence, which is what the two
deleted structural checks (`opens with frontmatter`, `frontmatter is
terminated`) asserted — so the fence contract is still enforced, by exception
rather than by check. The final `explains the missing model` check on line 108
is unchanged and still needs `exploreSrc`.

Add the helper import next to the existing imports:

```js
import { readAgentMd } from "./helpers/agent-md.mjs";
```

- [ ] **Step 8: Run both files and the full suite**

```sh
node tests/model-ladder.test.mjs
node tests/explore-upstream-drift.test.mjs
sh tests/run.sh
```

Expected: all PASS. `model-ladder.test.mjs` drops from 31 to 29 checks (the two
fence checks became exceptions); the suite total accounts for that plus the new
file's 8.

- [ ] **Step 9: Update `pi/README.md`**

Replace the blockquote at lines 73-76:

```markdown
  > pi-subagents registers custom agents as whole-object replacements — no
  > field-level merge — so this file carries a full copy of the built-in's
  > description, tools and prompt. Diff it against upstream whenever
  > `@tintinweb/pi-subagents` is bumped.
```

with:

```markdown
  > pi-subagents registers custom agents as whole-object replacements — no
  > field-level merge — so this file carries a full copy of the built-in's
  > description, tools and prompt. `tests/explore-upstream-drift.test.mjs`
  > diffs it against the installed package's `dist/default-agents.js` on every
  > run and fails on any difference, including upstream dropping or repointing
  > the `haiku` pin this override exists to strip. It skips with a printed note
  > when the package is not on disk, so a fresh clone stays green.
```

- [ ] **Step 10: Commit**

```bash
git add tests/helpers/agent-md.mjs tests/explore-upstream-drift.test.mjs tests/run.sh tests/model-ladder.test.mjs pi/README.md
git commit -m "test(pi): guard pi/agents/Explore.md against upstream drift

registerAgents does whole-object replacement, so our override freezes the
built-in's description, tools and prompt at the version they were copied from
and a README sentence was the only thing asking anyone to re-diff. The guard
imports the installed dist/default-agents.js and compares every copied field,
plus asserts upstream still pins the haiku model the override exists to strip.
Skips with a note when the package is absent."
```

---

## Task 3: Reconcile the two-rung doctrine with its three-tier consumer

**Files:**
- Modify: `pi/extensions/model-ladder.ts:57` (the `zai` cheap rung) and `:65-68` (`doctrine`)
- Test: `tests/model-ladder.test.mjs`

**Interfaces:**
- Consumes: nothing. Does not use `readAgentMd`.
- Produces: no API change. `CATALOGS`, the `Catalog` interface, `buildLadder`
  and the default export keep their exact shapes. Text only.

### Background the implementer needs

`doctrine()` renders two rungs and says "default it to the **cheapest tier that
fits the job**". Its main consumer, superpowers'
`subagent-driven-development/SKILL.md:157-193`, is three-tier and says at
`:183-184`: "Use a mid-tier model as the floor for reviewers and for
implementers working from prose descriptions." Unsatisfiable against two rungs,
and the two documents currently imply opposite defaults for the commonest
dispatch there is.

The clause below is the **third** draft. The first two were discarded by
rendering the ladder and reading it end to end — the step Step 4 requires —
and the reasons are worth knowing, because substring assertions passed on all
three:

- Draft 1 ("the cheap rung is a **mid-tier** model, not a bottom-tier one")
  contradicted the paragraph directly above it, which says "step up a tier for
  review/reasoning". One paragraph said escalate reviews; the next said the
  cheap rung was fine for reviewers.
- Draft 2 fixed that with an explicit floor-not-ceiling sentence but kept the
  capability assertion, which on the `minimax` render became an unsourced claim
  about `MiniMax-M2.7`. The module header forbids exactly that kind of recall.

The shipped draft is **structural**: nothing on the list sits below the cheap
rung, so a mid-tier floor cannot push a dispatch upward. True by construction of
`CATALOGS`, identical for both providers, no capability claim. Keep it that way.

### Steps

- [ ] **Step 1: Write the failing tests**

Append to `tests/model-ladder.test.mjs`, before the final `console.log`:

```js
// The ladder's two rungs vs. superpowers' three tiers. SKILL.md floors
// reviewers and prose-driven implementers at "mid", which a two-rung ladder
// cannot name, so the doctrine resolves it explicitly. The resolution is
// STRUCTURAL — nothing sits below the cheap rung — precisely so it needs no
// capability claim about either provider's cheap model.
for (const [provider, ladder] of [["zai", zai], ["minimax", mmx]]) {
	check(`${provider}: doctrine names the two-rung shape`, ladder.includes("two rungs, not three"));
	check(`${provider}: doctrine resolves a mid-tier floor`, ladder.includes("mid-tier floor"));
	check(
		`${provider}: doctrine says the cheap rung satisfies the floor`,
		ladder.includes("nothing on this list sits below it"),
	);
	check(`${provider}: doctrine reads the floor as not a ceiling`, ladder.includes("not a ceiling"));
}

// Sourced claims only. Z.ai publishes glm-4.7 as Sonnet-comparable; there is no
// published positioning for MiniMax-M2.7, so the minimax rungs must not assert
// a capability class. See the module header: do not "correct" this from recall.
check("zai cheap rung carries the sourced Sonnet comparison", zai.includes("comparable to Claude Sonnet"));
check("minimax claims no Sonnet-class capability", !mmx.includes("Sonnet"));
check("minimax rungs stay unchanged", mmx.includes("2. `minimax/MiniMax-M2.7` — cheap and fast. Use for bulk implementation and mechanical work."));
```

- [ ] **Step 2: Run and confirm it fails**

Run: `node tests/model-ladder.test.mjs`
Expected: FAIL on **nine** of the eleven new checks — the four clause checks
(`two rungs, not three`, `mid-tier floor`, `nothing on this list sits below it`,
`not a ceiling`) for each of the two providers, plus
`zai cheap rung carries the sourced Sonnet comparison`. The remaining two,
`minimax claims no Sonnet-class capability` and `minimax rungs stay unchanged`,
pass already — they are regression pins against Step 3 touching the MiniMax
catalog. Exit code 1.

- [ ] **Step 3: Implement both text edits**

In `pi/extensions/model-ladder.ts`, the `zai` cheap rung on line 57. Replace:

```ts
			"2. `zai/glm-4.7` — cheap and fast, 1× plan quota; Z.ai's own recommendation for routine development. Use for bulk implementation and mechanical work.",
```

with:

```ts
			"2. `zai/glm-4.7` — cheap and fast, 1× plan quota; comparable to Claude Sonnet and Z.ai's own recommendation for routine development. Use for bulk implementation and mechanical work.",
```

Leave the `minimax` rungs alone.

Then `doctrine()` at lines 65-68. Insert a new paragraph between the existing
first and second paragraphs, i.e. immediately before ``This includes the
`Explore` search agent``:

```ts
const doctrine = (cheapest: string): string =>
	`When you dispatch a subagent, default it to the **cheapest tier that fits the job** and step up a tier for review/reasoning or when a cheaper tier gets stuck. Subagents here inherit no per-role model, so pass the chosen model explicitly on the dispatch (\`model:\`). Dispatch only models from this list — naming anything else bills a second provider account.

This harness exposes two rungs, not three. When a skill sets a *mid-tier floor* — superpowers' subagent-driven-development floors reviewers and prose-driven implementers there — the cheap rung satisfies it: nothing on this list sits below it, so the floor cannot push you up to the top rung. Treat it as a floor and not a ceiling — step up when the diff or the decision carries real risk, not for every review.

This includes the \`Explore\` search agent, which carries no model of its own: dispatch it with \`model: ${cheapest}\` unless the search genuinely needs a stronger tier. Omitting \`model:\` makes it inherit this session's model, which may be a tier you did not want to spend on grep work.`;
```

Add a sentence to the module header's final paragraph (the one beginning "Edit
CATALOGS when the available models change"), so the asymmetry is not "corrected"
later:

```
 * The dispatch doctrine resolves superpowers' three-tier vocabulary onto these
 * two rungs structurally — nothing sits below the cheap rung, so a mid-tier
 * floor cannot escalate — deliberately avoiding any capability claim. Only the
 * zai cheap rung carries one, sourced from Z.ai's published positioning; there
 * is no equivalent for MiniMax-M2.7, so do not add one.
```

- [ ] **Step 4: Render both ladders and read them as the receiving model**

Substring assertions are necessary but **not sufficient** — they passed on all
three drafts, two of which were defective. This step is not skippable.

```sh
node --input-type=module -e '
const { buildLadder } = await import("./pi/extensions/model-ladder.ts");
for (const p of ["zai", "minimax"]) {
  console.log("######## " + p + " ########");
  console.log(buildLadder(p));
  console.log("");
}
'
```

Read each rendering top to bottom and confirm all four:

1. No paragraph contradicts another about reviewers. Rung 1 says "Use for
   review… judgment-heavy" and paragraph 2 says "step up a tier for
   review/reasoning"; paragraph 3 must *refine* those into risk-scaled
   escalation, not reverse them.
2. The `minimax` rendering makes **no** capability claim about `MiniMax-M2.7` —
   no "mid-tier", no "Sonnet", no tier-class adjective anywhere in its rungs or
   in the clause.
3. The `zai` rendering's Sonnet comparison reads as supporting evidence on the
   rung, not as the mechanism resolving the floor.
4. Both renderings end with the correct provider's cheap ref in the `Explore`
   paragraph (`zai/glm-4.7` and `minimax/MiniMax-M2.7`).

> **Superseded after execution.** The reference output below is what this task
> shipped. Two later commits changed the rendered text and the references were
> deliberately not rewritten, so do not diff current output against them:
> `38e9a4e` narrowed the dispatch paragraph's `review/reasoning` trigger to
> `judgment-heavy work`, and `eb362e4` changed both top rungs from
> `Use for review, planning, …` to `Use for planning, design synthesis,
> high-risk review, …`. Both followed from a final-review finding that the
> paragraph and the rung still told the model to escalate every review while the
> new floor clause told it not to. The four properties above still hold and are
> still the check that matters; render the ladder and read it rather than
> comparing bytes.

Expected reference output for `zai`:

```
# Models on this harness (most capable / most expensive → cheapest)

1. `zai/glm-5.2` — strongest reasoning. Use for review, planning, design synthesis, and any judgment-heavy or stuck work. Costs 2–3× the plan quota of `zai/glm-4.7` (3× during peak hours, 14:00–18:00 UTC+8; 2× off-peak).
2. `zai/glm-4.7` — cheap and fast, 1× plan quota; comparable to Claude Sonnet and Z.ai's own recommendation for routine development. Use for bulk implementation and mechanical work.

When you dispatch a subagent, default it to the **cheapest tier that fits the job** and step up a tier for review/reasoning or when a cheaper tier gets stuck. Subagents here inherit no per-role model, so pass the chosen model explicitly on the dispatch (`model:`). Dispatch only models from this list — naming anything else bills a second provider account.

This harness exposes two rungs, not three. When a skill sets a *mid-tier floor* — superpowers' subagent-driven-development floors reviewers and prose-driven implementers there — the cheap rung satisfies it: nothing on this list sits below it, so the floor cannot push you up to the top rung. Treat it as a floor and not a ceiling — step up when the diff or the decision carries real risk, not for every review.

This includes the `Explore` search agent, which carries no model of its own: dispatch it with `model: zai/glm-4.7` unless the search genuinely needs a stronger tier. Omitting `model:` makes it inherit this session's model, which may be a tier you did not want to spend on grep work.
```

And for `minimax`:

```
# Models on this harness (most capable / most expensive → cheapest)

1. `minimax/MiniMax-M3` — strongest reasoning. Use for review, planning, design synthesis, and any judgment-heavy or stuck work.
2. `minimax/MiniMax-M2.7` — cheap and fast. Use for bulk implementation and mechanical work.

When you dispatch a subagent, default it to the **cheapest tier that fits the job** and step up a tier for review/reasoning or when a cheaper tier gets stuck. Subagents here inherit no per-role model, so pass the chosen model explicitly on the dispatch (`model:`). Dispatch only models from this list — naming anything else bills a second provider account.

This harness exposes two rungs, not three. When a skill sets a *mid-tier floor* — superpowers' subagent-driven-development floors reviewers and prose-driven implementers there — the cheap rung satisfies it: nothing on this list sits below it, so the floor cannot push you up to the top rung. Treat it as a floor and not a ceiling — step up when the diff or the decision carries real risk, not for every review.

This includes the `Explore` search agent, which carries no model of its own: dispatch it with `model: minimax/MiniMax-M2.7` unless the search genuinely needs a stronger tier. Omitting `model:` makes it inherit this session's model, which may be a tier you did not want to spend on grep work.
```

If the actual output differs from these in any way other than deliberate
improvement, the edit is wrong — fix the code, not the reference.

- [ ] **Step 5: Run the tests and confirm green**

```sh
node tests/model-ladder.test.mjs
sh tests/run.sh
```

Expected: both PASS.

- [ ] **Step 6: Update `pi/README.md`**

The `model-ladder.ts` bullet (lines 29-41) describes the catalog but not the
tier reconciliation. Append to that bullet, after the sentence ending "changes
the catalog with no restart." and before "Provider-specific knowledge":

```markdown
  The dispatch doctrine also reconciles superpowers' three-tier vocabulary with
  these two rungs: it states that nothing sits below the cheap rung, so a
  skill's mid-tier floor for reviewers is satisfied there rather than
  escalating to the top rung. The resolution is structural on purpose — it
  makes no capability claim, because only `glm-4.7` has published positioning
  to support one.
```

- [ ] **Step 7: Commit**

```bash
git add pi/extensions/model-ladder.ts tests/model-ladder.test.mjs pi/README.md
git commit -m "feat(pi): reconcile the ladder's two rungs with superpowers' three tiers

subagent-driven-development floors reviewers and prose-driven implementers at a
mid tier the two-rung ladder cannot name, so for the commonest dispatch the two
documents gave opposite defaults. The doctrine now resolves it structurally —
nothing sits below the cheap rung, so the floor cannot escalate — which avoids
asserting a capability class for MiniMax-M2.7, where none is published."
```

---

## Definition of Done

- [ ] `sh tests/run.sh` green in the main checkout; the new total check count is
      recorded in the final report (it will not be 204).
- [ ] `sh tests/run.sh` green inside a git worktree whose directory is **not**
      named `ai-stack`, verified with such a name rather than by renaming.
- [ ] `PI_CODING_AGENT_DIR=$(mktemp -d) sh tests/run.sh` green — proves the
      drift guard's skip path keeps a fresh clone passing.
- [ ] Both ladder renderings read end to end (Task 3 Step 4), not merely
      substring-asserted.
- [ ] Each drift-guard assertion proven to fire (Task 2 Step 5), with
      `git diff pi/agents/Explore.md` empty afterwards.
- [ ] `git status` clean: no stray worktrees (`git worktree list` shows only the
      main checkout), no leftover temp fixtures, no mutated `Explore.md`.
- [ ] Docs updated in the same commits as the code, not deferred.

## Live verification checklist (the user runs these)

Not unit-testable. Items 1-3 are the Task 1 regression; 4-6 are Task 3.

1. In a **worktree of a repo that has a hub section** (`Fruit Tracker` is the
   live case), with the worktree directory named something other than the repo,
   start a Claude Code session and confirm the injected memory carries that
   project's section. This is the awk hook path.
2. Same worktree, start a `pi` session and confirm the same section appears.
   This is the `lib/ai-memory.ts` path via `pi/extensions/ai-memory.ts`.
3. In a submodule checkout, confirm the key is the submodule's own name — the
   parent project's section must **not** leak in.
4. In a `zai/glm-5.2` pi session, dump the system prompt and read the ladder end
   to end: two rungs, the floor clause present, `glm-4.7` described as
   Sonnet-comparable.
5. `/model` to a `minimax/*` model mid-session and re-read: the clause is
   present and **no** Sonnet-class claim attaches to `MiniMax-M2.7`.
6. Run one superpowers `subagent-driven-development` task and confirm reviewers
   dispatch to the cheap rung rather than the top rung on a low-risk diff —
   that is the behavior change Task 3 buys.

Note on verifying in this repo: ai-stack has **no** `## [[AI Stack]]` section in
the hub, so a worktree here loads `Global` only and would look identical before
and after the fix. Items 1-2 must be run in a repo that has a section.
