// Structural and content guard for the flow-mailbox skill: the
// cross-session file mailbox, pure shared, no harness tier. The content
// pins port the battle-tested handoff-protocol pins from the retired
// ledger-skill suite, re-voweled to dispatcher/worker/channel.
// Dependency-free. Run: node tests/flow-mailbox.test.mjs
// tier: shared
import {
	existsSync,
	lstatSync,
	readFileSync,
	readdirSync,
	statSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const skill = path.join(root, "shared/skills/flow-mailbox");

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

// 1. Pure shared skill: real files, no symlinked composition, no tier.
for (const f of ["SKILL.md", "references/mailbox-protocol.md"]) {
	const p = path.join(skill, f);
	check(`${f} is a real file`, existsSync(p) && !lstatSync(p).isSymbolicLink());
}
check(
	"no Claude tier exists for flow-mailbox",
	!existsSync(path.join(root, "claude/skills/flow-mailbox")),
);

// 2. No harness-upgrades file anywhere under shared/skills.
const walk = (dir) =>
	readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
		const p = path.join(dir, d.name);
		return d.isDirectory() ? walk(p) : [p];
	});
check(
	"no harness-upgrades.md under shared/skills",
	!walk(path.join(root, "shared/skills")).some((p) =>
		p.endsWith("harness-upgrades.md"),
	),
);

// 3. Protocol content pins, whitespace-collapsed so a prose re-flow
// cannot silently break them.
const proto = collapse(
	existsSync(path.join(skill, "references/mailbox-protocol.md"))
		? readFileSync(path.join(skill, "references/mailbox-protocol.md"), "utf8")
		: "",
);
check(
	"protocol names both mailbox files",
	proto.includes("dispatcher.md") && proto.includes("worker.md"),
);
check("protocol keeps the report file", proto.includes("REPORT.md"));
check(
	"protocol states the single-writer rule",
	proto.includes("one single-writer file per side"),
);
check("protocol rejects brokers outright", proto.includes("any broker daemon"));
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
	"protocol makes the worker-watch condition the worker's to evaluate",
	proto.includes("is the worker's to evaluate"),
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
	"protocol closes a watch by expiry, never by trusting a kill",
	proto.includes("stop restarting and let the final instance expire") &&
		proto.includes("the kill's confirmed result"),
);
check(
	"every protocol timeout carries --foreground",
	proto.split("timeout --foreground").length - 1 >= 3 &&
		!/timeout \d/.test(proto.replace(/timeout --foreground \d+/g, "")),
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
		proto.includes("-n <channel>"),
);
check(
	"protocol hands the pointer prompt over between plain fences",
	proto.includes("between two `---` fence lines"),
);
check(
	"protocol carries the standing mailbox watch for waking harnesses",
	proto.includes("as part of every dispatch") &&
		proto.includes(".dispatcher-mail-delivered"),
);
check(
	"watch and poll scripts stamp themselves at fire time",
	proto.includes("done; touch .dispatcher-mail-delivered") &&
		proto.includes("done; touch .worker-mail-delivered") &&
		proto.includes("never stamp by hand"),
);
check(
	"wake handler reads every open channel",
	proto.includes("read **every** open channel's `worker.md`"),
);
check(
	"watch script guards against a missing stamp",
	proto.includes("[ -f .dispatcher-mail-delivered ] || touch -t 197001010000"),
);
check(
	"worker runs a standing watch on dispatcher.md too",
	proto.includes("The worker's watch") &&
		proto.includes(
			"until [ dispatcher.md -nt .worker-mail-delivered ]; do sleep 30; done; touch .worker-mail-delivered",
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
	"entries are appended with a true append primitive",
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
	proto.includes(
		"Dispatch is not complete until your standing watch is running",
	) && proto.includes("my watch: running since"),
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
	"bootstrap seeds the dispatcher stamp so the first watch is not spurious",
	proto.includes(
		"[ -f .dispatcher-mail-delivered ] || touch .dispatcher-mail-delivered",
	),
);

check(
	"protocol names the shipped CLI that enforces the mechanics",
	proto.includes("scripts/mailbox"),
);
const cli = path.join(skill, "scripts/mailbox");
check(
	"scripts/mailbox exists and is executable",
	existsSync(cli) && (statSync(cli).mode & 0o111) !== 0,
);

// 3b. The shipped tool is the default hand, not a footnote: the skill names
// it, the protocol leads with it and demotes the prose to a fallback, and
// every mechanic carries its command.
const skillMd = collapse(readFileSync(path.join(skill, "SKILL.md"), "utf8"));
check("SKILL.md names the shipped tool", skillMd.includes("scripts/mailbox"));
check(
	"SKILL.md orders the tool's path resolved once",
	skillMd.includes("resolve its absolute path once"),
);
check(
	"protocol makes the tool the default hand",
	proto.includes("Use it wherever it is reachable"),
);
check(
	"protocol demotes the by-hand prose to a fallback",
	proto.includes("by hand only where the tool is not reachable"),
);
check(
	"protocol orders the tool's path resolved once, and says it is not on PATH",
	proto.includes("resolve its absolute path once") &&
		proto.includes("not on `PATH`"),
);
check(
	"protocol carries a command for every mechanic",
	["init", "append", "check", "wait", "watch"].every((c) =>
		proto.includes(`mailbox ${c}`),
	),
);
check(
	"protocol carries the tool's exit contract",
	proto.includes("1 no new mail") && proto.includes("2 refused"),
);
check(
	"a refusal is never worked around by hand",
	proto.includes("never work around it by hand"),
);
check(
	"the dispatch note carries the tool's path for the worker",
	proto.includes("states the tool's absolute path in the dispatch note"),
);

// 4. Generalization is complete: no LDD or harness vocabulary survives.
for (const bad of [
	"architect",
	"ledger",
	"epic",
	"BUILD-REPORT",
	"harness-upgrades",
])
	check(
		`protocol carries no "${bad}"`,
		!proto.toLowerCase().includes(bad.toLowerCase()),
	);
check("protocol carries no bare 'unit'", !/\bunit\b/i.test(proto));

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
