# Codex CLI Adapter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Codex CLI full doctrine, skill, and scoped-memory parity while consolidating Codex, OpenCode, and Pi skill discovery under `~/.agents/skills/`.

**Architecture:** Keep `agents/GLOBAL.md`, `skills/`, and `hooks/load-ai-memory.sh` canonical. Add one POSIX-shell Codex `SessionStart` protocol adapter, then migrate OpenCode and Pi documentation/configuration to their native shared Agent Skills discovery path while leaving Claude Code on its local marketplace.

**Tech Stack:** POSIX shell, `jq`, JSON lifecycle hooks, Markdown, Node.js test runner already used by the repository

## Global Constraints

- `agents/`, `skills/`, and the existing memory loader remain canonical sources.
- Codex-specific code only translates Codex native interfaces to shared artifacts.
- Codex, OpenCode, and Pi use `~/.agents/skills/`; Claude Code remains marketplace-based.
- OpenCode exposes canonical bare skill names and retires its `weft-*` aliases.
- Missing `jq`, malformed hook input, an unusable `cwd`, or unavailable memory must exit zero with no stdout.
- Do not add an installer, Codex plugin, copied skill tree, fallback graph path, or duplicate memory slicer.
- Users merge Codex hook configuration and explicitly trust it through `/hooks`; documentation must not suggest overwriting unrelated configuration.

---

### Task 1: Codex SessionStart adapter

**Files:**
- Create: `hooks/codex-session-start.sh`
- Create: `tests/codex-session-start.test.sh`
- Modify: `tests/run.sh`

**Interfaces:**
- Consumes: Codex `SessionStart` JSON on stdin with string field `cwd`; `hooks/load-ai-memory.sh`; inherited `WEFT_GRAPH` and optional `WEFT_PROJECT`
- Produces: either no stdout with exit status zero, or `{"hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":"..."}}`

- [ ] **Step 1: Write the failing adapter test**

Create `tests/codex-session-start.test.sh`:

```sh
#!/usr/bin/env sh
set -eu

HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
HOOK="$HERE/../hooks/codex-session-start.sh"
FIXTURE="$HERE/fixtures/graph"

fails=0
pass() { printf 'ok   - %s\n' "$1"; }
fail() { printf 'FAIL - %s\n%s\n' "$1" "$2"; fails=$((fails + 1)); }
expect_empty() {
	if [ -z "$2" ]; then pass "$1"; else fail "$1" "  expected no output"; fi
}
expect_jq() {
	name=$1
	filter=$2
	expected=$3
	json=$4
	actual=$(printf '%s' "$json" | jq -r "$filter")
	if [ "$actual" = "$expected" ]; then
		pass "$name"
	else
		fail "$name" "  expected: $expected\n  actual: $actual"
	fi
}

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/fruit tracker"
git -C "$tmp/fruit tracker" init -q

input=$(jq -nc --arg cwd "$tmp/fruit tracker" \
	'{session_id:"session-1",cwd:$cwd,hook_event_name:"SessionStart",source:"startup"}')
out=$(printf '%s' "$input" | WEFT_GRAPH="$FIXTURE" sh "$HOOK")

expect_jq "event name" \
	'.hookSpecificOutput.hookEventName' "SessionStart" "$out"
context=$(printf '%s' "$out" | jq -r '.hookSpecificOutput.additionalContext')
case "$context" in *GLOBAL_MARK*) pass "global memory present";;
	*) fail "global memory present" "  GLOBAL_MARK missing";; esac
case "$context" in *FRUIT_MARK*) pass "cwd with spaces selects project";;
	*) fail "cwd with spaces selects project" "  FRUIT_MARK missing";; esac
case "$context" in *WEFT_MARK*) fail "unrelated project omitted" "  WEFT_MARK present";;
	*) pass "unrelated project omitted";; esac

out=$(printf '%s' "$input" |
	WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="weft" sh "$HOOK")
context=$(printf '%s' "$out" | jq -r '.hookSpecificOutput.additionalContext')
case "$context" in *WEFT_MARK*) pass "WEFT_PROJECT overrides cwd";;
	*) fail "WEFT_PROJECT overrides cwd" "  WEFT_MARK missing";; esac
case "$context" in *FRUIT_MARK*) fail "override omits cwd project" "  FRUIT_MARK present";;
	*) pass "override omits cwd project";; esac

out=$(printf '%s' '{bad json' | WEFT_GRAPH="$FIXTURE" sh "$HOOK")
expect_empty "malformed input is silent" "$out"

out=$(printf '%s' '{"hook_event_name":"SessionStart"}' |
	WEFT_GRAPH="$FIXTURE" sh "$HOOK")
expect_empty "missing cwd is silent" "$out"

input=$(jq -nc --arg cwd "$tmp/missing" \
	'{cwd:$cwd,hook_event_name:"SessionStart",source:"startup"}')
out=$(printf '%s' "$input" | WEFT_GRAPH="$FIXTURE" sh "$HOOK")
expect_empty "unusable cwd is silent" "$out"

input=$(jq -nc --arg cwd "$tmp/fruit tracker" \
	'{cwd:$cwd,hook_event_name:"SessionStart",source:"startup"}')
out=$(printf '%s' "$input" | WEFT_GRAPH="$tmp/no-graph" sh "$HOOK")
expect_empty "missing memory hub is silent" "$out"

out=$(printf '%s' "$input" |
	env PATH=/nonexistent WEFT_GRAPH="$FIXTURE" /bin/sh "$HOOK")
expect_empty "missing jq is silent" "$out"

printf '\n'
if [ "$fails" -eq 0 ]; then
	printf 'PASS — all checks green\n'
else
	printf 'FAILED — %d check(s) red\n' "$fails"
	exit 1
fi
```

- [ ] **Step 2: Run the adapter test to verify it fails**

Run:

```bash
sh tests/codex-session-start.test.sh
```

Expected: FAIL because `hooks/codex-session-start.sh` does not exist.

- [ ] **Step 3: Implement the minimal Codex adapter**

Create `hooks/codex-session-start.sh`:

```sh
#!/usr/bin/env sh
# Codex SessionStart adapter. Reads Codex hook JSON from stdin, runs the
# harness-neutral memory loader in the session cwd, and emits additionalContext.
# Optional context must never prevent a session from starting: every missing or
# invalid prerequisite is a silent successful no-op.
command -v jq >/dev/null 2>&1 || exit 0

INPUT=$(cat) || exit 0
CWD=$(printf '%s' "$INPUT" | jq -er '.cwd | select(type == "string" and length > 0)') ||
	exit 0
[ -d "$CWD" ] || exit 0

DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd) || exit 0
CONTENT=$(cd -- "$CWD" && "$DIR/load-ai-memory.sh") || exit 0
[ -n "$CONTENT" ] || exit 0

printf '%s' "$CONTENT" |
	jq -Rs '{hookSpecificOutput:{hookEventName:"SessionStart",additionalContext:.}}'
```

- [ ] **Step 4: Wire the test into the repository runner**

Add immediately after `load-ai-memory.test.sh` in `tests/run.sh`:

```sh
printf '\n'
sh "$HERE/codex-session-start.test.sh"
```

- [ ] **Step 5: Run focused and full tests**

Run:

```bash
sh tests/codex-session-start.test.sh
sh tests/run.sh
```

Expected: both commands exit zero; the new suite ends with `PASS — all checks green`, and every existing suite still passes.

- [ ] **Step 6: Commit the adapter**

```bash
git add hooks/codex-session-start.sh tests/codex-session-start.test.sh tests/run.sh
git commit -m "feat: add Codex session memory adapter"
```

### Task 2: Shared Agent Skills discovery migration

**Files:**
- Create: `tests/shared-skills-config.test.sh`
- Modify: `tests/run.sh`
- Modify: `pi/settings.example.json`
- Modify: `pi/README.md`
- Modify: `README.md`

**Interfaces:**
- Consumes: canonical skill directories under `skills/`
- Produces: one documented `~/.agents/skills/<canonical-name>` link per skill, discovered by Codex, OpenCode, and Pi; Pi settings without a redundant `skills` entry; OpenCode bare invocation names

- [ ] **Step 1: Write the failing shared-discovery contract test**

Create `tests/shared-skills-config.test.sh`:

```sh
#!/usr/bin/env sh
set -eu

HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ROOT="$HERE/.."
fails=0
pass() { printf 'ok   - %s\n' "$1"; }
fail() { printf 'FAIL - %s\n' "$1"; fails=$((fails + 1)); }

if node -e '
const value = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
if (Object.hasOwn(value, "skills")) process.exit(1);
' "$ROOT/pi/settings.example.json"; then
	pass "Pi settings rely on native shared skill discovery"
else
	fail "Pi settings still contain a skills entry"
fi

for file in "$ROOT/README.md" "$ROOT/pi/README.md"; do
	if grep -Fq '~/.agents/skills/' "$file"; then
		pass "$(basename "$file") documents shared skill discovery"
	else
		fail "$(basename "$file") omits shared skill discovery"
	fi
done

if grep -Eq '^- `weft-(journal-update|find-todo|retrofit|memory-update|recall-memory)`' \
	"$ROOT/README.md"; then
	fail "README still advertises an OpenCode weft-* alias"
else
	pass "README advertises canonical OpenCode skill names"
fi

if grep -Eq 'ln -s.*~/\\.config/opencode/skills/' "$ROOT/README.md"; then
	fail "README still installs skills into the OpenCode-specific directory"
else
	pass "README removes OpenCode-specific skill installation"
fi

printf '\n'
if [ "$fails" -eq 0 ]; then
	printf 'PASS — all checks green\n'
else
	printf 'FAILED — %d check(s) red\n' "$fails"
	exit 1
fi
```

- [ ] **Step 2: Wire and run the contract test to verify it fails**

Add after the Codex adapter suite in `tests/run.sh`:

```sh
printf '\n'
sh "$HERE/shared-skills-config.test.sh"
```

Run:

```bash
sh tests/shared-skills-config.test.sh
```

Expected: FAIL because Pi still has an explicit `skills` entry and the README still documents OpenCode-specific links and aliases.

- [ ] **Step 3: Remove Pi's redundant explicit skill source**

Delete this property from `pi/settings.example.json`, preserving valid JSON:

```json
"skills": [
  "~/Development/Projects/fiatcode/ai-stack/skills"
],
```

In `pi/README.md`, replace the `skills` settings bullet with:

```md
- **Skills** — discovered natively from `~/.agents/skills/`, shared with Codex
  and OpenCode. The links in that directory point back to ai-stack's canonical
  `skills/` directories.
```

Change “Plus two symlinks” to “Plus the shared skill links and two Pi-specific symlinks”, and add before the existing Pi symlink commands:

```sh
mkdir -p ~/.agents/skills
for skill in ~/Development/Projects/fiatcode/ai-stack/skills/*; do
  ln -sfn "$skill" "$HOME/.agents/skills/$(basename "$skill")"
done
```

Change the “Not a pi package” paragraph to say Pi consumes skills through native `~/.agents/skills/` discovery and consumes extensions through settings.

- [ ] **Step 4: Replace OpenCode's aliases with the shared discovery contract**

In the top-level `README.md`, replace the OpenCode skill names with canonical bare names:

```md
- `journal-update`
- `find-todo`
- `retrofit`
- `memory-update`
- `recall-memory`
- `memory-gc`
- `frontend-design`
- `blog-post`
- `forgejo`
```

Replace the OpenCode-specific link block with a shared section before the tenant-specific sections:

````md
### Shared skills — Codex, OpenCode, and Pi

All three harnesses natively discover user skills from `~/.agents/skills/`.
Link each canonical skill there so unrelated cross-agent skills can coexist:

```sh
mkdir -p ~/.agents/skills
for skill in ~/Development/Projects/fiatcode/ai-stack/skills/*; do
  ln -sfn "$skill" "$HOME/.agents/skills/$(basename "$skill")"
done
```

Claude Code remains on the local marketplace below; it does not currently
document `~/.agents/skills/` as a discovery source.
````

Add this migration note to the OpenCode section:

```md
Earlier installations used `~/.config/opencode/skills/weft-*` aliases. Remove
those obsolete links after installing the shared links; OpenCode now exposes
the canonical bare names listed above. The AI-memory plugin remains
OpenCode-specific.
```

Include explicit, non-recursive removal commands for the five known obsolete links:

```sh
rm ~/.config/opencode/skills/weft-journal-update
rm ~/.config/opencode/skills/weft-find-todo
rm ~/.config/opencode/skills/weft-retrofit
rm ~/.config/opencode/skills/weft-memory-update
rm ~/.config/opencode/skills/weft-recall-memory
```

- [ ] **Step 5: Update overview language for four harnesses**

Update the layout and single-source-of-truth paragraphs in `README.md` so:

- `agents/GLOBAL.md` lists all four harness-native doctrine targets.
- `lib/ai-memory.ts` is described as shared slicing used by Pi and OpenCode while the shell loader is used by Claude and Codex.
- `hooks/` mentions Claude and Codex session-start adapters plus the shared loader.
- skills are described as marketplace-linked for Claude and `~/.agents/skills/`-linked for Codex, OpenCode, and Pi.
- “both harnesses” and “all three harnesses” statements become accurate four-harness wording.

- [ ] **Step 6: Run the focused contract test**

Run:

```bash
sh tests/shared-skills-config.test.sh
```

Expected: `PASS — all checks green`.

- [ ] **Step 7: Commit the discovery migration**

```bash
git add README.md pi/README.md pi/settings.example.json tests/shared-skills-config.test.sh tests/run.sh
git commit -m "docs: share skills across agent harnesses"
```

### Task 3: Codex installation guide and harness-neutral wording

**Files:**
- Modify: `README.md`
- Modify: `skills/blog-post/SKILL.md`
- Modify: `skills/journal-update/SKILL.md`
- Modify: `skills/recall-memory/SKILL.md`
- Modify: `skills/memory-update/references/memory-schema.md`

**Interfaces:**
- Consumes: `hooks/codex-session-start.sh` from Task 1 and shared skill links from Task 2
- Produces: complete Codex doctrine/hook setup, trust and verification instructions, and skill wording accurate across four harnesses

- [ ] **Step 1: Add the Codex tenant documentation**

Add a `### Codex CLI` section to `README.md` that documents:

```sh
mkdir -p ~/.codex
ln -sf ~/Development/Projects/fiatcode/ai-stack/agents/GLOBAL.md ~/.codex/AGENTS.md
```

Document this mergeable `~/.codex/hooks.json` fragment:

```json
{
  "description": "Personal ai-stack lifecycle hooks.",
  "hooks": {
    "SessionStart": [
      {
        "matcher": "startup|resume|clear|compact",
        "hooks": [
          {
            "type": "command",
            "command": "sh ~/Development/Projects/fiatcode/ai-stack/hooks/codex-session-start.sh",
            "statusMessage": "Loading scoped AI memory"
          }
        ]
      }
    ]
  }
}
```

State explicitly:

- Merge the fragment when `~/.codex/hooks.json` already exists.
- Do not overwrite unrelated hooks.
- `WEFT_GRAPH` must be exported before starting Codex.
- Start a new Codex session after changing discovery/configuration.
- Open `/hooks` and trust the exact new or changed hook definition.
- The hook runs on startup, resume, clear, and compact.
- Missing memory prerequisites silently skip injection; `recall-memory` remains available.

- [ ] **Step 2: Add Codex verification commands**

Document:

```sh
codex --ask-for-approval never "Summarize the active global instructions and list the available ai-stack skills."
```

Then instruct the user to open `/hooks`, confirm the `SessionStart` handler is trusted, start Codex inside a repository whose basename has a matching AI Memory section, and ask it to summarize stored project memory without invoking `recall-memory`.

- [ ] **Step 3: Make canonical skills harness-neutral**

In `skills/blog-post/SKILL.md`, replace the two named tool examples with:

```md
your agent harness's native skill mechanism
```

In `skills/journal-update/SKILL.md`, replace “Log just-finished Claude Code work” with:

```md
Log just-finished agent work
```

In `skills/recall-memory/SKILL.md`, replace:

```md
The session-start hook (Claude Code) and the pi extension inject a
```

with:

```md
The session-start adapters (Claude Code and Codex), OpenCode plugin, and Pi
extension inject a
```

In `skills/memory-update/references/memory-schema.md`, replace the sentence naming only the session-start hook and Pi extension with wording that names the Claude/Codex adapters, OpenCode plugin, and Pi extension.

- [ ] **Step 4: Run wording and full-suite verification**

Run:

```bash
rg -n 'Log just-finished Claude Code work|names both Claude Code|all three harnesses|both harnesses|^- `weft-(journal-update|find-todo|retrofit|memory-update|recall-memory)`' README.md skills pi/README.md
sh tests/run.sh
git diff --check
```

Expected: `rg` returns no stale compatibility statements or OpenCode aliases except the migration paragraph/removal commands that deliberately identify retired names; all test suites pass; `git diff --check` exits zero.

- [ ] **Step 5: Review the documented hook against the implementation**

Confirm manually:

- README matcher is exactly `startup|resume|clear|compact`.
- README command points to `hooks/codex-session-start.sh`.
- Adapter output field is exactly `hookSpecificOutput.additionalContext`.
- README shared skill directory is exactly `~/.agents/skills/`.
- Claude documentation still uses marketplace installation and `weft:*` names.

- [ ] **Step 6: Commit documentation and compatibility cleanup**

```bash
git add README.md skills/blog-post/SKILL.md skills/journal-update/SKILL.md skills/recall-memory/SKILL.md skills/memory-update/references/memory-schema.md
git commit -m "docs: add Codex CLI installation"
```

### Task 4: Final verification

**Files:**
- Verify only; modify a prior task's files only if a verification failure exposes a defect

**Interfaces:**
- Consumes: all deliverables from Tasks 1–3
- Produces: evidence that the complete four-harness integration satisfies the approved design

- [ ] **Step 1: Run all automated checks from a clean command**

Run:

```bash
sh tests/run.sh
git diff --check
git status --short
```

Expected: every suite passes; `git diff --check` emits nothing; status contains no uncommitted task files (the pre-existing untracked `.worktrees/` directory may remain).

- [ ] **Step 2: Inspect commit and file coverage**

Run:

```bash
git log --oneline -6
git show --stat --oneline HEAD~2..HEAD
```

Expected: separate commits cover the Codex adapter, shared discovery migration, and Codex documentation/wording cleanup; every file named in this plan appears in the appropriate commit.

- [ ] **Step 3: Perform the spec coverage audit**

Check the implementation against `docs/superpowers/specs/2026-07-28-codex-cli-adapter-design.md` and confirm:

- doctrine, skills, and memory parity are all represented,
- shared discovery covers Codex, OpenCode, and Pi only,
- OpenCode bare-name migration and Pi settings cleanup are documented,
- Claude remains marketplace-based,
- hook no-op behavior and compaction reinjection are tested or documented, and
- no installer, plugin, copied skill tree, or duplicate slicer was added.
