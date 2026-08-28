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
