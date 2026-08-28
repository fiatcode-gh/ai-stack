// Structural guard for the Claude-only skill tier under claude/skills/.
//
// The harness-neutrality guard (skills-content-guard.test.mjs) deliberately does
// NOT cover this tier. That guard forbids "Claude Code", "Skill tool" and the
// backticked editing-tool names because shared/skills/ serves Pi too; this tier
// exists precisely to permit that vocabulary. So this suite asserts the tier
// exists and is wired correctly — never that it is harness-neutral.
//
// Dependency-free. Run: node tests/ledger-skill.test.mjs
// tier: claude
import { existsSync, readFileSync, readlinkSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const SKILL = "ledger-driven-development";
const canonical = path.join(root, "claude/skills", SKILL);
const pluginDir = path.join(root, "claude/marketplace/plugins", SKILL);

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

// 1. Canonical source, with frontmatter the harness can parse.
const skillMd = path.join(canonical, "SKILL.md");
check("canonical SKILL.md exists", existsSync(skillMd));
const text = existsSync(skillMd) ? readFileSync(skillMd, "utf8") : "";
const fm = /^---\n([\s\S]*?)\n---/.exec(text);
check("frontmatter block present", fm !== null);
check(
	"frontmatter declares the skill name",
	fm !== null && new RegExp(`^name:\\s*${SKILL}\\s*$`, "m").test(fm[1]),
);
check(
	"frontmatter carries a description",
	fm !== null && /^description:\s*\S/m.test(fm[1]),
);

// 2. The marketplace consumes the canonical source in place. A copy would drift;
// an absolute link would break on any other checkout path.
const link = path.join(pluginDir, "skills", SKILL);
check("marketplace skill symlink exists", existsSync(link));
check(
	"symlink resolves to claude/skills/<skill>",
	existsSync(link) && realpathSync(link) === realpathSync(canonical),
);
check(
	"symlink is relative, not absolute",
	existsSync(link) && !path.isAbsolute(readlinkSync(link)),
);

// 3. Plugin manifest.
const manifestPath = path.join(pluginDir, ".claude-plugin/plugin.json");
check("plugin.json exists", existsSync(manifestPath));
const plugin = existsSync(manifestPath)
	? JSON.parse(readFileSync(manifestPath, "utf8"))
	: {};
check("plugin.json name matches the plugin directory", plugin.name === SKILL);
check(
	"plugin.json carries a description",
	typeof plugin.description === "string" && plugin.description.length > 0,
);

// 4. Marketplace registration — an unregistered plugin is not installable.
const mkt = JSON.parse(
	readFileSync(
		path.join(root, "claude/marketplace/.claude-plugin/marketplace.json"),
		"utf8",
	),
);
const entry = (mkt.plugins ?? []).find((p) => p.name === SKILL);
check("plugin registered in marketplace.json", entry !== undefined);
check(
	"marketplace entry points at ./plugins/<skill>",
	entry?.source === `./plugins/${SKILL}`,
);

// 5. Every reference the skill names must exist. A pointer to a missing file is
// worse than silence: the reader follows it and finds nothing.
const named = [...text.matchAll(/references\/([a-z0-9-]+\.md)/g)].map(
	(m) => m[1],
);
check("SKILL.md names at least one reference file", named.length > 0);
for (const ref of [...new Set(named)])
	check(
		`named reference exists: references/${ref}`,
		existsSync(path.join(canonical, "references", ref)),
	);

// 6. The shared handoff-protocol reference (experiment: harness-agnostic
// handoff — docs/specs/2026-08-28-ledger-harness-agnostic-handoff-design.md).
// Phrases are matched against whitespace-collapsed text so a prose re-flow
// cannot silently break them.
const collapse = (s) => s.replace(/\s+/g, " ");
const protoPath = path.join(
	root,
	"shared/skills/ledger-driven-development/references/handoff-protocol.md",
);
check("shared handoff-protocol.md exists", existsSync(protoPath));
const proto = existsSync(protoPath)
	? collapse(readFileSync(protoPath, "utf8"))
	: "";
check(
	"protocol names both mailbox files",
	proto.includes("architect.md") && proto.includes("worker.md"),
);
check("protocol keeps the build report", proto.includes("BUILD-REPORT.md"));
check(
	"protocol states the single-writer rule",
	proto.includes("one single-writer file per side"),
);
check("protocol has the bounded poll", proto.includes("-nt"));

// 7. The Claude-tier upgrades reference: a real file in the Claude-only tier,
// where session-launch vocabulary is permitted.
const upPath = path.join(canonical, "references/harness-upgrades.md");
check("claude harness-upgrades.md exists", existsSync(upPath));
const up = existsSync(upPath) ? collapse(readFileSync(upPath, "utf8")) : "";
check(
	"upgrades carry the named-session handshake",
	up.includes("claude -n <branch> --bg"),
);
check("upgrades carry the background watch", up.includes("run_in_background"));
check("upgrades keep the mailbox as the record", up.includes("worker.md"));

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
