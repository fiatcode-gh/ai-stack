# Flow Plugin for Claude Code Implementation Plan

> Execute with flow-executing-plans, task by task.

**Goal:** Expose the shared `flow-*` workflow set to Claude Code through a
new fiatcode marketplace plugin with a SessionStart bootstrap hook, so the
user can uninstall the official superpowers and pr-review-toolkit plugins.
**Spec:** `docs/specs/2026-08-28-flow-plugin-claude-design.md`

## Global constraints

- No `SKILL.md` content changes anywhere. `tests/skills-content-guard.test.mjs`
  must stay green untouched.
- Repo formatting is biome pure defaults (tabs). Run
  `npx biome check --write <touched .ts/.mjs files>` before each commit.
- Conventional Commits.
- New hook script needs a `harness-bound:` comment with a reason of 30+
  characters (`tests/tier-boundary.test.mjs`).
- New test suites need a tier line in the header comment
  (`// tier: shared` or `// tier: cross`); `tests/run.sh` auto-discovers.
- Every task ends with `bash tests/run.sh all` green and
  `scripts/ai-stack verify --claude` green, plus its own commit.
- Working tree starts clean at `docs: approve flow plugin spec` (`91b755b`).

## Task 1: flow plugin — marketplace wiring

**Files:**
- `tests/flow-skills.test.mjs` (modify)
- `tests/install.test.sh` (modify)
- `claude/marketplace/.claude-plugin/marketplace.json` (modify)
- `claude/marketplace/plugins/flow/.claude-plugin/plugin.json` (create)
- `claude/marketplace/plugins/flow/skills/{13 symlinks}` (create)
- `scripts/ai-stack` (modify, `install_claude`)

- [x] Add to `tests/flow-skills.test.mjs`: extend the `node:fs` import line
  to `import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs";`,
  then insert before the final summary block:

```js
// Claude Code delivery: the fiatcode marketplace exposes every flow-*
// skill through the flow plugin. Completeness both ways — a flow-*
// directory without a link never reaches Claude Code, and the plugin
// carries nothing else. (Hook wiring is pinned in
// tests/flow-bootstrap-parity.test.mjs.)
const marketDir = path.resolve(here, "../claude/marketplace");
const mkt = JSON.parse(
	readFileSync(path.join(marketDir, ".claude-plugin/marketplace.json"), "utf8"),
);
const listed = (mkt.plugins ?? []).find((p) => p.name === "flow");
check("marketplace.json lists the flow plugin", Boolean(listed));
check("flow plugin source is ./plugins/flow", listed?.source === "./plugins/flow");

const pluginDir = path.join(marketDir, "plugins/flow");
const pluginSkills = path.join(pluginDir, "skills");
check(
	"flow plugin.json exists",
	existsSync(path.join(pluginDir, ".claude-plugin/plugin.json")),
);
check("flow plugin skills directory exists", existsSync(pluginSkills));

const flowDirs = readdirSync(skillsDir, { withFileTypes: true })
	.filter((d) => d.isDirectory() && d.name.startsWith("flow-"))
	.map((d) => d.name)
	.sort();
const linked = existsSync(pluginSkills) ? readdirSync(pluginSkills).sort() : [];
check(
	"flow plugin exposes exactly the flow-* skill dirs",
	JSON.stringify(linked) === JSON.stringify(flowDirs),
);
for (const name of flowDirs) {
	const link = path.join(pluginSkills, name);
	check(
		`flow plugin: ${name} is a symlink`,
		existsSync(link) && lstatSync(link).isSymbolicLink(),
	);
	check(
		`flow plugin: ${name} resolves into shared/skills`,
		existsSync(link) &&
			realpathSync(link) === realpathSync(path.join(skillsDir, name)),
	);
}
```

- [x] Add to `tests/install.test.sh`, directly after the existing
  `assert "install --claude prints the /plugin instructions"` block:

```sh
assert "install --claude prints the flow plugin install step" \
  grep -q '/plugin install flow@fiatcode' "$TMP/claude-dry.out"
```

- [x] Run `bash tests/run.sh all` — the new flow-plugin checks must FAIL
  (plugin absent), everything else green. Confirm red.
- [x] Create the plugin manifest
  `claude/marketplace/plugins/flow/.claude-plugin/plugin.json`:

```json
{
	"name": "flow",
	"description": "The flow-* workflow set — the check-for-a-skill-first bootstrap plus brainstorming, planning, execution, TDD, debugging, verification, workspace, handover, codebase audit, and pull-request review/receive skills, shared with pi from shared/skills/. A SessionStart hook injects the flow-using-skills bootstrap.",
	"author": {
		"name": "fiatcode",
		"email": "103254895+fiatcode-gh@users.noreply.github.com"
	}
}
```

- [x] Create the 13 skill symlinks (same relative depth as the weft
  plugin's links):

```sh
cd /var/home/user/Development/Projects/fiatcode/ai-stack
mkdir -p claude/marketplace/plugins/flow/.claude-plugin \
         claude/marketplace/plugins/flow/skills
for s in flow-auditing-codebases flow-brainstorming flow-debugging \
         flow-executing-plans flow-finishing flow-handover \
         flow-receiving-pr-reviews flow-reviewing-prs flow-tdd \
         flow-using-skills flow-verification flow-workspace \
         flow-writing-plans; do
  ln -s "../../../../../shared/skills/$s" \
        "claude/marketplace/plugins/flow/skills/$s"
done
```

- [x] Append to the `plugins` array in
  `claude/marketplace/.claude-plugin/marketplace.json`, after the
  `ledger-driven-development` entry:

```json
		{
			"name": "flow",
			"description": "The flow-* workflow set — the check-for-a-skill-first bootstrap plus brainstorming, planning, execution, TDD, debugging, verification, workspace, handover, codebase audit, and pull-request review/receive skills, shared with pi from shared/skills/.",
			"author": {
				"name": "fiatcode",
				"email": "103254895+fiatcode-gh@users.noreply.github.com"
			},
			"category": "developer-tools",
			"source": "./plugins/flow"
		}
```

- [x] In `scripts/ai-stack`, `install_claude()`, replace:

```sh
  info ""
  info "run these two inside Claude Code (a shell cannot):"
  info "  /plugin marketplace add $MARKETPLACE"
  info "  /plugin install weft@fiatcode"
  info "then /reload-plugins after any SKILL.md edit."
```

with:

```sh
  info ""
  info "run these inside Claude Code (a shell cannot):"
  info "  /plugin marketplace add $MARKETPLACE"
  info "  /plugin install weft@fiatcode"
  info "  /plugin install flow@fiatcode"
  info "then /reload-plugins after any SKILL.md edit."
```

- [x] Run `npx biome check --write tests/flow-skills.test.mjs`, then
  `bash tests/run.sh all` — green — and `scripts/ai-stack verify --claude`
  — green (the new plugin's symlinks and manifest are picked up by the
  existing globs).
- [x] Commit:

```sh
git add -A && git commit -m "feat(claude): flow plugin exposes the shared flow-* skills"
```

## Task 2: bootstrap parity test + SessionStart hook

**Files:**
- `tests/flow-bootstrap-parity.test.mjs` (create)
- `claude/hooks/flow-session-start.sh` (create, executable)
- `claude/marketplace/plugins/flow/hooks/hooks.json` (create)
- `claude/marketplace/plugins/flow/hooks/flow-session-start.sh` (symlink)

- [x] Create `tests/flow-bootstrap-parity.test.mjs`:

```js
// Parity test: pi/extensions/flow-skills.ts (pi) and
// claude/hooks/flow-session-start.sh (Claude Code) are two independent
// renderers of ONE bootstrap contract: read flow-using-skills/SKILL.md,
// strip frontmatter, substitute <skills-dir>, wrap in the
// EXTREMELY_IMPORTANT block. Each side's own suite can drift green
// independently; this file drives BOTH against the same real skill file
// and compares the rendered text byte-for-byte, never trimmed — the
// memory-injector-parity discipline. A fixture cannot serve: the
// extension's seam is the skill path, but it always substitutes the real
// skillsDir, so the hook is pointed at the same real directory and the
// failure contract is exercised through FLOW_SKILLS_DIR instead.
//
// Dependency-free. Run: node tests/flow-bootstrap-parity.test.mjs
// tier: cross
import { spawnSync } from "node:child_process";
import {
	existsSync,
	lstatSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	getBootstrapContent,
	resetBootstrapCache,
	skillsDir,
} from "../pi/extensions/flow-skills.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const HOOK = path.resolve(here, "../claude/hooks/flow-session-start.sh");

let n = 0;
let fails = 0;
function check(name, cond) {
	n++;
	if (cond) console.log(`ok   - ${name}`);
	else {
		fails++;
		console.log(`FAIL - ${name}`);
	}
}

// 1. Byte parity on the real flow-using-skills/SKILL.md.
resetBootstrapCache();
const expected = getBootstrapContent();
resetBootstrapCache();
check(
	"pi extension renders the bootstrap",
	typeof expected === "string" && expected.length > 0,
);

const res = spawnSync(HOOK, {
	env: { ...process.env, FLOW_SKILLS_DIR: skillsDir },
	encoding: "utf8",
});
check("hook exits 0", !res.error && res.status === 0);
let hookText = null;
try {
	hookText = JSON.parse(res.stdout).hookSpecificOutput.additionalContext;
} catch {}
check(
	"hook emits the SessionStart additionalContext envelope",
	typeof hookText === "string",
);
check(
	"byte parity: hook output equals pi extension output",
	typeof hookText === "string" &&
		typeof expected === "string" &&
		Buffer.from(hookText).equals(Buffer.from(expected)),
);

// 2. Substitution: the placeholder never survives either renderer, and
// the real skills directory is named on both sides.
check("pi output has no <skills-dir> left", !expected.includes("<skills-dir>"));
check(
	"pi output names the skills directory",
	typeof expected === "string" &&
		expected.includes(`Skills directory: ${skillsDir}`),
);
check(
	"hook output has no <skills-dir> left",
	typeof hookText === "string" && !hookText.includes("<skills-dir>"),
);

// 3. Failure contract: a missing skill file forgoes the injection —
// exit 0, no stdout, session never broken.
const empty = mkdtempSync(path.join(tmpdir(), "flow-bootstrap-missing-"));
const missing = spawnSync(HOOK, {
	env: { ...process.env, FLOW_SKILLS_DIR: empty },
	encoding: "utf8",
});
rmSync(empty, { recursive: true, force: true });
check("missing skill file: exits 0", !missing.error && missing.status === 0);
check("missing skill file: no output", (missing.stdout ?? "") === "");

// 4. Failure contract: no jq on PATH also forgoes the injection.
const noJq = spawnSync(HOOK, {
	env: { ...process.env, PATH: "/nonexistent", FLOW_SKILLS_DIR: skillsDir },
	encoding: "utf8",
});
check("no jq: exits 0", !noJq.error && noJq.status === 0);
check("no jq: no output", (noJq.stdout ?? "") === "");

// 5. Hook wiring: the plugin's hooks.json invokes the adapter, and the
// adapter is a real executable file in claude/hooks/, reached through a
// symlink from the plugin (weft pattern).
const hooksJsonPath = path.resolve(
	here,
	"../claude/marketplace/plugins/flow/hooks/hooks.json",
);
check("flow plugin hooks.json exists", existsSync(hooksJsonPath));
if (existsSync(hooksJsonPath)) {
	let hooks = null;
	try {
		hooks = JSON.parse(readFileSync(hooksJsonPath, "utf8"));
	} catch {}
	check(
		"hooks.json registers a SessionStart hook",
		Array.isArray(hooks?.hooks?.SessionStart) &&
			hooks.hooks.SessionStart.length > 0,
	);
	check(
		"hooks.json invokes the flow-session-start.sh adapter",
		typeof hooks?.hooks?.SessionStart?.[0]?.hooks?.[0]?.command === "string" &&
			hooks.hooks.SessionStart[0].hooks[0].command.includes(
				"flow-session-start.sh",
			),
	);
}
const hookReal = path.resolve(here, "../claude/hooks/flow-session-start.sh");
check("hook adapter exists in claude/hooks", existsSync(hookReal));
check(
	"hook adapter is executable",
	(() => {
		try {
			return (statSync(hookReal).mode & 0o111) !== 0;
		} catch {
			return false;
		}
	})(),
);
check(
	"plugin hook path is a symlink resolving to the adapter",
	(() => {
		const p = path.resolve(
			here,
			"../claude/marketplace/plugins/flow/hooks/flow-session-start.sh",
		);
		try {
			return (
				lstatSync(p).isSymbolicLink() &&
				realpathSync(p) === realpathSync(hookReal)
			);
		} catch {
			return false;
		}
	})(),
);

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
```

- [x] Run `node tests/flow-bootstrap-parity.test.mjs` — must FAIL (hook
  absent: spawn error, envelope parse fails). Confirm red.

- [x] Create `claude/hooks/flow-session-start.sh` (mode 755):

```sh
#!/usr/bin/env sh
# Claude Code SessionStart adapter — injects the flow-using-skills
# bootstrap. Renders shared/skills/flow-using-skills/SKILL.md exactly as
# pi/extensions/flow-skills.ts does (frontmatter stripped, <skills-dir>
# substituted, same EXTREMELY_IMPORTANT wrapper text);
# tests/flow-bootstrap-parity.test.mjs holds the two peers byte-identical.
# Any failure — jq missing, skill file missing or unreadable, empty
# content — exits 0 with no output: the injection is forgone, the session
# is never broken.
# harness-bound: Claude Code's SessionStart contract requires stdout to
# be a hookSpecificOutput.additionalContext JSON envelope; no other
# harness consumes that shape. The rendered text itself is
# harness-neutral: both peers read the same shared/skills source.
command -v jq >/dev/null 2>&1 || exit 0
SCRIPT=$(readlink -f -- "$0") || exit 0
ROOT=$(CDPATH= cd -- "$(dirname -- "$SCRIPT")/../.." && pwd) || exit 0
SKILLS_DIR=${FLOW_SKILLS_DIR:-"$ROOT/shared/skills"}
FILE="$SKILLS_DIR/flow-using-skills/SKILL.md"
[ -f "$FILE" ] || exit 0
# Strip only the FIRST frontmatter block, then leading blank lines — the
# byte-equivalent of the TS peer's stripFrontmatter + trim ($(...) already
# drops trailing newlines).
BODY=$(awk 'NR==1 && $0=="---" {f=1; next} f==1 && $0=="---" {f=2; next} f!=1 {print}' "$FILE" | sed '/./,$!d')
[ -n "$BODY" ] || exit 0
OUT=$(printf '%s\n' "$BODY" | awk -v dir="$SKILLS_DIR" '{ gsub(/<skills-dir>/, dir); print }')
[ -n "$OUT" ] || exit 0
RENDERED=$(printf '<EXTREMELY_IMPORTANT>\nflow-using-skills bootstrap\n\nThe flow-using-skills skill is loaded below. Follow it now. Do not load\nflow-using-skills again.\n\n%s\n\nSkills directory: %s\n</EXTREMELY_IMPORTANT>' "$OUT" "$SKILLS_DIR")
[ -n "$RENDERED" ] || exit 0
printf '%s' "$RENDERED" | jq -Rs '{hookSpecificOutput:{hookEventName:"SessionStart",additionalContext:.}}'
```

- [x] Create `claude/marketplace/plugins/flow/hooks/hooks.json`:

```json
{
	"hooks": {
		"SessionStart": [
			{
				"hooks": [
					{
						"type": "command",
						"command": "\"${CLAUDE_PLUGIN_ROOT}/hooks/flow-session-start.sh\""
					}
				]
			}
		]
	}
}
```

- [x] Create the plugin-side symlink (five levels up from
  `plugins/flow/hooks/` to the repo root, same depth as the weft plugin's
  hook link):

```sh
cd /var/home/user/Development/Projects/fiatcode/ai-stack
mkdir -p claude/marketplace/plugins/flow/hooks
chmod 755 claude/hooks/flow-session-start.sh
ln -s "../../../../../claude/hooks/flow-session-start.sh" \
      "claude/marketplace/plugins/flow/hooks/flow-session-start.sh"
```

- [x] Run `node tests/flow-bootstrap-parity.test.mjs` — green (byte parity
  included) — then `bash tests/run.sh all` — green — and
  `scripts/ai-stack verify --claude` — green (the hook symlink joins the
  existing `plugins/*/hooks/*` glob check).
- [x] Commit:

```sh
git add -A && git commit -m "feat(claude): SessionStart hook injects the flow bootstrap"
```

## Task 3: docs, comments, and the stale-claims sweep

**Files:**
- `README.md` (modify)
- `pi/extensions/flow-skills.ts` (modify — comments only)
- `pi/README.md` (modify)

- [x] In the `README.md` layout diagram, replace:

```
│   ├── plugins/frontend-design/
│   │   └── skills/          symlinks back into ../../../../../shared/skills/
│   ├── plugins/blog-post/
│   │   └── skills/          symlinks back into ../../../../../shared/skills/
│   └── plugins/forgejo/
│       └── skills/          symlinks back into ../../../../../shared/skills/
```

with:

```
│   ├── plugins/frontend-design/
│   │   └── skills/          symlinks back into ../../../../../shared/skills/
│   ├── plugins/blog-post/
│   │   └── skills/          symlinks back into ../../../../../shared/skills/
│   ├── plugins/forgejo/
│   │   └── skills/          symlinks back into ../../../../../shared/skills/
│   └── plugins/flow/
│       ├── skills/          symlinks back into ../../../../../shared/skills/
│       └── hooks/           SessionStart hook (flow bootstrap injection)
```

- [x] In `README.md`, replace the paragraph:

```
`shared/skills/` is the single source of truth — including the `flow-*`
workflow set (slim superpowers-derived skills for cheap models, used by Pi;
Claude Code keeps its full superpowers plugin instead). Claude
Code's marketplace paths inside this repo
(`claude/marketplace/plugins/<plugin>/skills/<name>`) symlink back to them,
while Pi reads the whole directory in place through the settings.json `skills`
array. Edits happen in `shared/skills/`; every harness picks up the change.
```

with:

```
`shared/skills/` is the single source of truth — including the `flow-*`
workflow set, which is the workflow layer on BOTH harnesses: pi reads the
whole directory in place through the settings.json `skills` array, and
Claude Code consumes it through the `flow` marketplace plugin
(`claude/marketplace/plugins/flow/skills/<name>` symlinks back into it).
Each harness injects the `flow-using-skills` bootstrap its own way — pi
through `pi/extensions/flow-skills.ts`, Claude Code through the flow
plugin's SessionStart hook — kept byte-identical by
`tests/flow-bootstrap-parity.test.mjs`. Edits happen in `shared/skills/`;
every harness picks up the change.
```

- [x] In `README.md`, insert a new tenant section between the
  `### Claude Code — forgejo plugin` section and the
  `### Claude Code — ledger-driven-development plugin` section:

```markdown
### Claude Code — `flow` plugin

The `flow-*` workflow set — the same files pi runs, symlinked from
`shared/skills/`: the check-for-a-skill-first rule, brainstorming,
planning, workspace, plan execution, TDD, debugging, verification,
handover, codebase audit, and pull-request review both ways (reviewing
and receiving). A `SessionStart` hook injects the `flow-using-skills`
bootstrap at session start and after compaction — Claude Code's peer of
pi's `flow-skills.ts`, byte-identical by test.

Install:

```sh
/plugin install flow@fiatcode
```

This plugin replaces the official `superpowers` and `pr-review-toolkit`
plugins as the workflow layer on Claude Code; both are uninstalled.
```

- [x] In `README.md`, replace in the `### Claude Code — weft plugin`
  section, nothing changes; in the `### Shared skills` section replace:

```
No install step. The `skills` array in `pi/settings.example.json` registers
`shared/skills/` in place through native discovery, so a new directory under
`shared/skills/` — including the `flow-*` workflow set — is live on the next
session with nothing to re-link. The `flow-skills.ts` extension only injects
its bootstrap (the always-on "check for a skill first" rule) at pi session
start and after compaction.
```

with:

```
No install step on either harness. The `skills` array in
`pi/settings.example.json` registers `shared/skills/` in place through pi's
native discovery, and Claude Code reads the same directories through the
`flow` plugin's symlinks, so a new directory under `shared/skills/` is live
on the next session with nothing to re-link — provided it is a `flow-*`
skill, which `tests/flow-skills.test.mjs` requires to be linked into the
plugin. Each harness injects the flow bootstrap itself: the
`flow-skills.ts` extension at pi session start and after compaction, the
flow plugin's SessionStart hook on Claude Code.
```

- [x] In `pi/extensions/flow-skills.ts`, replace the final comment block:

```
// Modeled on obra/superpowers' .pi extension, simplified.
//
// harness-bound: registers on pi's session-start and post-compaction
// extension events. Claude Code loads the equivalent always-on rule from the
// superpowers plugin instead of the flow-* set.
```

with:

```
// Modeled on obra/superpowers' .pi extension, simplified.
//
// harness-bound: registers on pi's session-start and post-compaction
// extension events. Claude Code's peer is the flow plugin's SessionStart
// hook (claude/hooks/flow-session-start.sh), held byte-identical by
// tests/flow-bootstrap-parity.test.mjs.
```

- [x] In `pi/README.md`, replace the intro sentence fragment:

```
provider the session is on; the daily driver is superpowers on Claude Code.
```

with:

```
provider the session is on; Claude Code runs the same flow set through the
flow plugin (`/plugin install flow@fiatcode`).
```

- [x] In `pi/README.md`, replace in the Install section:

```
  in place through pi's native discovery, so a new skill directory —
  including the `flow-*` workflow set — is live next session with no
  re-linking. Claude Code reads the same `../shared/skills/` sources through
  its local marketplace. The former `~/.agents/skills/` symlink farm is
```

with:

```
  in place through pi's native discovery, so a new skill directory —
  including the `flow-*` workflow set — is live next session with no
  re-linking. Claude Code reads the same `../shared/skills/` sources through
  its local marketplace (the `flow` plugin for the workflow set). The former
  `~/.agents/skills/` symlink farm is
```

  (The bullet's opening lines and the retired-farm sentence stay as they
  are; only the "Claude Code reads" sentence gains the plugin name.)

- [x] Historical records stay untouched: `pi/docs/FIELD-TEST-REPORT-I.md`,
  everything under `docs/specs/` and `docs/plans/`, and the
  `.superpowers/` scratch directory.

- [x] Run `npx biome check --write pi/extensions/flow-skills.ts
  tests/`, then `bash tests/run.sh all` — green — and
  `scripts/ai-stack verify --all` — green.

- [x] Grep for stale claims; all three must return nothing:

```sh
grep -rn "full superpowers plugin" README.md pi/ claude/ shared/ scripts/ tests/
grep -rn "daily driver is superpowers" README.md pi/
grep -rn "keeps its full superpowers" .
```

- [x] Commit:

```sh
git add -A && git commit -m "docs: flow-* is the workflow layer on both harnesses"
```

## Task 4: handover to the user (no repo changes, no commit)

- [x] Run `bash tests/run.sh all` and `scripts/ai-stack verify --all` one
  final time; both green.
- [x] Run `scripts/ai-stack install --claude` and read its printed steps.
- [ ] Report to the user that the repo side is done and give them the
  inside-Claude-Code steps from the spec:

```
/plugin install flow@fiatcode
/plugin uninstall superpowers@claude-plugins-official
/plugin uninstall pr-review-toolkit@claude-plugins-official
/reload-plugins
```

plus the optional local cleanup `rm -rf .superpowers/`, and the field-trial
expectation: a fresh Claude Code session should announce
`flow-using-skills` from the injected bootstrap; stability is judged over
two or three clean sessions.

## Execution log

### Minor findings recorded (never loop)

- Pre-existing, found during Task 1 review: `blog-post`'s description in
  `claude/marketplace/.claude-plugin/marketplace.json` is not byte-identical
  to `claude/marketplace/plugins/blog-post/.claude-plugin/plugin.json`
  (marketplace says "for fiatcode.dev"; plugin says "for the user's site at
  fiatcode.dev" plus a trailing sentence). Existed before this branch;
  deserves the same alignment treatment the flow entries got. Not in scope.
- Task 1 review Important finding adjudication: the plan itself carried two
  different `flow` descriptions (plugin.json with the SessionStart sentence,
  marketplace.json without). Resolved in favor of byte-identical descriptions
  with the sentence kept — it becomes true when Task 2 lands on this branch,
  and matches the weft precedent of describing the hook in the description.
  Fixed in `a32ddbb`.
- Implementer incident, local-only: pi-lens's global formatter (immediate
  mode) shfmt-reformats any touched shell file, which re-mangled
  `tests/install.test.sh` mid-task. The repo retired the `.pi-lens.json`
  opt-out on 2026-08-28 in favor of biome.json — but biome does not cover
  shell, so the formatter still reaches shell files. An untracked
  `.pi-lens.json` (`{"format":{"enabled":false}}`, listed in
  `.git/info/exclude`) was created locally to stop it. NOT part of the
  branch; the user decides at handover whether to keep it, track it, or
  solve it globally.

### Task 2 review minors (recorded, never loop)

- `claude/hooks/flow-session-start.sh` awk `gsub` is not literal for
  replacement metacharacters (`&` expands, `-v` interprets backslashes) —
  latent only: the real repo path has neither, and any environment where it
  bites fails the byte-parity suite loudly. Fix only if a
  path-metacharacter environment becomes plausible (index/substr split
  instead of gsub).
- The three new text files (hook script, parity test, hooks.json) lack
  trailing newlines; all three checked siblings have them. Cosmetic.
- `tests/flow-bootstrap-parity.test.mjs` — `hookReal` recomputes the path
  already held in `HOOK`. Dead-code-adjacent duplication only.
- Shebang deviation ACCEPTED: `#!/bin/sh` instead of the plan's
  `#!/usr/bin/env sh` — the no-jq failure probe runs with `PATH=/nonexistent`,
  where `env` cannot resolve `sh` (exit 127) and the "any failure exits 0"
  contract would be untestable. `/bin/sh` is absolute and PATH-independent.

### Task 3 review minors (recorded, never loop)

- `README.md` flow tenant section names 12 of the 13 set members —
  `flow-finishing` is missing from the colon-list (plan text omitted it).
  One-word docs fix for the final fix round.
- Pre-existing: `pi/README.md` "What runs the workflow" still says
  "(nine slim skills)" — the set has 13 directories. Out of Task 3's
  two-edit scope by design; candidate for the final fix round.
- Environmental note (outside the repo): `verify --all` initially failed
  because live `~/.pi/agent/settings.json` had dropped
  `npm:pi-cache-optimizer` while `pi/settings.example.json` lists it.
  Fixed via `pi install npm:pi-cache-optimizer` — sanctioned mechanism,
  no repo file changed. Disclosed by the implementer.

### Final whole-branch review (decd263..HEAD)

APPROVED. One spec-letter deviation noted, no action: the hook-wiring checks
the spec placed in flow-skills.test.mjs live in
tests/flow-bootstrap-parity.test.mjs section 5 instead — same gate, better
cohesion. Final fix round `428b6a1` applied the three FIX triage items
(flow-finishing added to the README list; "(nine slim skills)" ->
"(thirteen slim skills)"; trailing newlines on the hook script, hooks.json
and the parity test). Defers: awk gsub metacharacters (latent, parity-guarded),
hookReal duplication (test-only), blog-post description mismatch
(pre-existing). Gates after the fix: 21/21 suites PASS, verify --all 33/0.

Deviation from the skill's fix-round ceremony, deliberate: the three FIX
items were mechanical byte-level changes with reviewer-supplied exact
instructions, applied directly by the orchestrator under the trivial-edit
doctrine; the re-review was the full gate suite rather than a reviewer
re-dispatch.
