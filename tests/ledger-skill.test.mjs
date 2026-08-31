// Structural guard for the ledger-driven-development skill across tiers.
//
// The skill's canonical content lives in shared/skills/ (harness-neutral,
// consumed in place by Pi). The Claude tier at claude/skills/ keeps one real
// file — the harness-upgrades reference — plus HARNESS-BOUND, and composes the
// full skill directory out of relative symlinks, so the Claude plugin ships
// the shared content plus the upgrades file. Never assert harness-neutrality
// here: skills-content-guard.test.mjs owns that for the shared side.
//
// Dependency-free. Run: node tests/ledger-skill.test.mjs
// tier: cross
import {
	existsSync,
	lstatSync,
	readFileSync,
	readlinkSync,
	realpathSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const SKILL = "ledger-driven-development";
const shared = path.join(root, "shared/skills", SKILL);
const claude = path.join(root, "claude/skills", SKILL);
const pluginDir = path.join(root, "claude/marketplace/plugins", SKILL);

const SHARED_REFS = [
	"architect-handoff.md",
	"build-prompt.md",
	"handoff-protocol.md",
	"ledger-skeleton.md",
	"recon-and-spec.md",
	"verification-doctrine.md",
];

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
const collapse = (s) => s.replace(/\s+/g, " ");
const relSymlinkTo = (link, target) => {
	try {
		return (
			lstatSync(link).isSymbolicLink() &&
			!path.isAbsolute(readlinkSync(link)) &&
			realpathSync(link) === realpathSync(target)
		);
	} catch {
		return false;
	}
};

// 1. Canonical source in shared/, with frontmatter the harness can parse.
const skillMd = path.join(shared, "SKILL.md");
check("shared SKILL.md exists", existsSync(skillMd));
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

// 2. Shared references: all real files. The upgrades file must never leak into
// the tree Pi reads in place.
for (const ref of SHARED_REFS) {
	const p = path.join(shared, "references", ref);
	check(
		`shared reference is a real file: ${ref}`,
		existsSync(p) && !lstatSync(p).isSymbolicLink(),
	);
}
check(
	"harness-upgrades.md is NOT under shared/",
	!existsSync(path.join(shared, "references/harness-upgrades.md")),
);

// 3. The Claude tier composes shared content plus the upgrades reference.
check(
	"claude SKILL.md is a relative symlink to shared",
	relSymlinkTo(path.join(claude, "SKILL.md"), skillMd),
);
for (const ref of SHARED_REFS)
	check(
		`claude references/${ref} is a relative symlink to shared`,
		relSymlinkTo(
			path.join(claude, "references", ref),
			path.join(shared, "references", ref),
		),
	);
const upPath = path.join(claude, "references/harness-upgrades.md");
check(
	"claude harness-upgrades.md is a real file",
	existsSync(upPath) && !lstatSync(upPath).isSymbolicLink(),
);

// 4. The marketplace consumes the composed Claude directory in place.
const link = path.join(pluginDir, "skills", SKILL);
check("marketplace skill symlink exists", existsSync(link));
check(
	"symlink resolves to claude/skills/<skill>",
	existsSync(link) && realpathSync(link) === realpathSync(claude),
);
check(
	"symlink is relative, not absolute",
	existsSync(link) && !path.isAbsolute(readlinkSync(link)),
);

// 5. Plugin manifest and marketplace registration.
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

// 6. Every reference the shared SKILL.md names resolves in the COMPOSED Claude
// directory — the superset a Claude session actually reads. (Pi reads the
// shared tree, where harness-upgrades.md is deliberately absent; SKILL.md may
// only mention it conditionally, which Task 4 introduces.)
const named = [...text.matchAll(/references\/([a-z0-9-]+\.md)/g)].map(
	(m) => m[1],
);
check("SKILL.md names at least one reference file", named.length > 0);
for (const ref of [...new Set(named)])
	check(
		`named reference resolves in composed dir: references/${ref}`,
		existsSync(path.join(claude, "references", ref)),
	);

// 7. Handoff-protocol content pins (experiment:
// docs/specs/2026-08-28-ledger-harness-agnostic-handoff-design.md). Matched
// whitespace-collapsed so a prose re-flow cannot silently break them.
const proto = collapse(
	readFileSync(path.join(shared, "references/handoff-protocol.md"), "utf8"),
);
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
check(
	"protocol makes the worker's harness a per-dispatch choice",
	proto.includes("the user's choice, made at each dispatch"),
);
check(
	"protocol demotes recorded launch commands to history",
	proto.includes("a history of past choices, never policy"),
);
check(
	"protocol carries the pre-protocol epic migration clause",
	proto.includes("Epics that predate this protocol"),
);

// 8. Upgrades-reference content pins.
const up = collapse(readFileSync(upPath, "utf8"));
check(
	"upgrades carry the named-session handshake",
	up.includes("claude -n <branch> --bg"),
);
check("upgrades carry the background watch", up.includes("run_in_background"));
check("upgrades keep the mailbox as the record", up.includes("worker.md"));

// 9. Neutrality pins the content guard cannot express: session-launch
// vocabulary lives only in the upgrades reference, and the shared skill
// points at the protocol.
const buildPrompt = readFileSync(
	path.join(shared, "references/build-prompt.md"),
	"utf8",
);
for (const [name, body] of [
	["SKILL.md", text],
	["build-prompt.md", buildPrompt],
]) {
	check(
		`shared ${name} does not name the claude launch command`,
		!body.includes("claude -n"),
	);
	check(`shared ${name} does not name the --bg flag`, !body.includes("--bg"));
}
check(
	"SKILL.md points at handoff-protocol.md",
	text.includes("references/handoff-protocol.md"),
);
check(
	"SKILL.md mentions harness-upgrades.md (conditional pointer)",
	text.includes("harness-upgrades.md"),
);
const buildPromptCollapsed = collapse(buildPrompt);
check(
	"SKILL.md phase-5 row carries the per-dispatch harness question",
	collapse(text).includes("asked per dispatch"),
);
check(
	"build prompt reference forbids templating the channel from an old prompt",
	buildPromptCollapsed.includes("not the template for the channel"),
);
check(
	"build prompt reference restates the dispatch checklist",
	buildPromptCollapsed.includes("ask the user which harness runs this worker"),
);
check(
	"SKILL.md phase-5 row orders both references read before writing",
	collapse(text).includes("Read both references before writing the prompt"),
);
check(
	"build prompt reference orders the protocol read in full",
	buildPromptCollapsed.includes("read it in full before writing the prompt"),
);
check(
	"build prompt reference copies the worker watch unconditionally",
	buildPromptCollapsed.includes("capability condition included"),
);
check(
	"build prompt reference makes the watch condition the worker's to evaluate",
	buildPromptCollapsed.includes(
		"the worker evaluates that condition against its own tool list",
	) && buildPromptCollapsed.includes("never resolves it for the worker"),
);
check(
	"build prompt reference drops the architect-side watch-copy gate",
	!buildPromptCollapsed.includes(
		"when the worker's harness offers agent-launched background tasks",
	),
);
check(
	"protocol makes the worker-watch condition the worker's to evaluate",
	proto.includes("is the worker's to evaluate"),
);
check(
	"build prompt reference orders the watch block placed before the spec section",
	buildPromptCollapsed.includes("Place the watch block before the spec section"),
);
check(
	"build prompt reference copy-list carries the timestamp and append rules",
	buildPromptCollapsed.includes("clock-sourced timestamp rule") &&
		buildPromptCollapsed.includes("true-append rule"),
);
check(
	"protocol blocked-wait branches on watch liveness",
	proto.includes("is your standing watch verifiably alive"),
);
check(
	"protocol drops the permissive end-turn clause",
	!proto.includes("may simply end its turn"),
);
check(
	"build prompt copy-list carries the blocked-wait branch",
	buildPromptCollapsed.includes("end the turn under a verified-alive watch"),
);
check(
	"build prompt copy-list carries the liveness duty and the closing rule",
	buildPromptCollapsed.includes("boundary liveness duty") &&
		buildPromptCollapsed.includes("closing rule"),
);
check(
	"protocol closes a watch by expiry, never by trusting a kill",
	proto.includes("stop restarting and let the final instance expire") &&
		proto.includes("the kill's confirmed result"),
);
check(
	"every protocol timeout carries --foreground (watches and poll)",
	proto.split("timeout --foreground").length - 1 >= 3 &&
		!/timeout \d/.test(proto.replace(/timeout --foreground \d+/g, "")),
);
check(
	"upgrades watch template carries --foreground",
	up.includes("timeout --foreground"),
);
check(
	"protocol keeps launch commands out of structured ask options",
	proto.includes("Options carry plain harness names only"),
);
check(
	"protocol states no background mode is required on the floor",
	proto.includes("No background mode is required"),
);
check(
	"protocol carries the literal launch-gesture template",
	proto.includes("copy it, never construct one") &&
		proto.includes("<session command>"),
);
check(
	"protocol forbids gesture furniture but sanctions the session name",
	proto.includes("no multiplexer, no detach flag, no prompt baked into") &&
		proto.includes("-n <unit>"),
);
check(
	"protocol hands the pointer prompt over between plain fences",
	proto.includes("between two `---` fence lines"),
);
check(
	"protocol carries the standing mailbox watch for waking harnesses",
	proto.includes("as part of every dispatch") &&
		proto.includes(".architect-mail-delivered"),
);
check(
	"watch and poll scripts stamp themselves at fire time",
	proto.includes("done; touch .architect-mail-delivered") &&
		proto.includes("done; touch .worker-mail-delivered") &&
		proto.includes("never stamp by hand"),
);
check(
	"wake handler reads every open unit",
	proto.includes("read **every** open unit's `worker.md`"),
);
check(
	"watch script guards against a missing stamp (find -newer errors on it)",
	proto.includes("[ -f .architect-mail-delivered ] || touch -t 197001010000"),
);
check(
	"worker runs a standing watch on architect.md too (two-way channel)",
	proto.includes("The worker's watch") &&
		proto.includes(
			"until [ architect.md -nt .worker-mail-delivered ]; do sleep 30; done; touch .worker-mail-delivered",
		),
);
check(
	"worker wake has a disposition rule",
	proto.includes("stop and adjust") && proto.includes("keep building"),
);
check(
	"floor gives the worker a task-boundary check",
	proto.includes("at every task boundary"),
);
check(
	"wakes restart the watch before processing",
	proto.includes("restart it first, before reading anything") &&
		proto.includes("restart the watch first, then read"),
);
check(
	"worker arms its watch before recon or work",
	proto.includes("before reading the spec, before recon"),
);
check(
	"mailbox entries are append-only",
	proto.includes("a correction is a new entry"),
);
check(
	"entries carry the disposed-through read cursor",
	proto.includes("disposed through") && proto.includes("sequence comparison"),
);
check(
	"entries are appended with a true append primitive, never an anchored edit",
	proto.includes("never an anchored edit") &&
		proto.includes("last header in the file"),
);
check(
	"entry timestamps come from the clock",
	proto.includes("never type it from memory"),
);
check(
	"claimed watches carry a liveness duty at boundaries",
	proto.includes("A claimed watch carries a liveness duty"),
);
check(
	"failed-append repair is sanctioned and bounded",
	proto.includes("Repairing your own failed append is not an edit"),
);
check(
	"dispatch requires the watch and a status line in the handover",
	proto.includes("Dispatch is not complete until your standing watch is running") &&
		proto.includes("my watch: running since"),
);
check(
	"poll doc names the silent harness-cap kill",
	proto.includes("far earlier than the timeout you asked for"),
);
check(
	"delivery markers are dedup only, never a freshness authority",
	proto.includes("No boundary check, no freshness question"),
);
check(
	"bootstrap seeds the architect stamp so the first watch is not spurious",
	proto.includes("[ -f .architect-mail-delivered ] || touch .architect-mail-delivered"),
);
const upSelfStamp = collapse(
	readFileSync(path.join(claude, "references/harness-upgrades.md"), "utf8"),
);
check(
	"claude overlay watch script stamps itself too",
	upSelfStamp.includes("done; touch .architect-mail-delivered"),
);
check(
	"claude overlay watch carries the same guard",
	upSelfStamp.includes("[ -f .architect-mail-delivered ] || touch -t 197001010000"),
);

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
