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
/** Collapsed slice from `start` up to `end`, for section-anchored pins. */
const between = (text, start, end) => {
	const i = text.indexOf(start);
	if (i === -1) return "";
	const j = text.indexOf(end, i + start.length);
	return text.slice(i, j === -1 ? text.length : j);
};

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
check(
	"the blocked wait names its command in its own section",
	between(
		proto,
		"**No watch, or dead or unverifiable:**",
		"The dispatcher answers by appending",
	).includes("mailbox wait --as worker"),
);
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
// No raw shell survives for a mechanic the tool performs: a fence is the
// strongest thing on the page, and two sessions copied one and ran it by
// hand. The scripts' own behaviour is pinned in flow-mailbox-cli.test.sh —
// the epoch guard (check 22), fire-time stamping (17, 20), the
// --foreground refusal (30), bounded timeouts (29).
for (const [what, raw] of [
	["timeout blocks", "timeout --foreground"],
	["append redirections", ">>"],
	["clock invocations", "date -Is"],
	["file-timestamp tests", "-nt"],
	["stamp seeding", "touch -t 197001010000"],
])
	check(`protocol carries no raw ${what}`, !proto.includes(raw));
check(
	"protocol keeps the --foreground doctrine as the tool's promise",
	proto.includes("never drops `--foreground`"),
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
	"the liveness tick carries a number an agent can check",
	proto.includes("one watch tick") && proto.includes("30 seconds"),
);
check(
	"init seeds the dispatcher's own marker, named",
	proto.includes("seeds `.dispatcher-mail-delivered`"),
);
check(
	"the missing-stamp epoch guard keeps its rationale",
	proto.includes("treats it as the epoch"),
);
check(
	"the floor is the filesystem plus the tool, not prose",
	proto.includes("the filesystem and the shipped tool"),
);
check(
	"the command list carries the default windows",
	proto.includes("--timeout 570") && proto.includes("--timeout 3600"),
);
check(
	"--file keeps the heredoc lesson that motivates it",
	proto.includes("mangles multi-line standard input"),
);
check(
	"the tool stamps at fire time and nobody stamps by hand",
	proto.includes("stamps at fire time") &&
		proto.includes("never stamp one by hand"),
);
check(
	"wake handler reads every open channel",
	proto.includes("read **every** open channel's `worker.md`"),
);
check(
	"the bootstrap is the tool's own command, stated with the mailbox",
	between(proto, "## The mailbox", "## Dispatch").includes(
		"mailbox init --home",
	),
);
check(
	"only the tool writes, but a directory is not a write",
	proto.includes("creating a directory is not a mailbox write") &&
		proto.includes("a channel directory that does not exist"),
);
check(
	"worker runs a standing watch on dispatcher.md too",
	between(proto, "**The worker's watch**", "**A claimed watch carries").includes(
		"mailbox watch --as worker",
	),
);
check(
	"wait is the worker's instrument, never the dispatcher's",
	proto.includes("`wait` belongs to the worker"),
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
	"the entry format shows the cursor trailer in both its forms",
	proto.includes("disposed through <other side> entry <N>") &&
		proto.includes("entry: none yet"),
);
check(
	"the header's em dashes are named load-bearing, with the refusal",
	proto.includes("em dashes are load-bearing") &&
		proto.includes("refuses, on both sides"),
);
check(
	"entries carry the disposed-through read cursor",
	proto.includes("disposed through") && proto.includes("sequence comparison"),
);
check(
	"nothing but the tool ever writes a mailbox file",
	proto.includes("never an anchored edit") &&
		proto.includes("only the tool writes"),
);
check(
	"entry timestamps come from the clock, never from a hand",
	proto.includes("never hand-type"),
);
check(
	"claimed watches carry a liveness duty at boundaries",
	proto.includes("A claimed watch carries a liveness duty"),
);
check(
	"a corrupt mailbox is a stop, never a hand-repair",
	proto.includes("do not repair it by hand"),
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
	"SKILL.md carries the no-by-hand-write-path doctrine",
	skillMd.includes("no by-hand write path"),
);
check(
	"SKILL.md orders the tool's path resolved once",
	skillMd.includes("resolve its absolute path once"),
);
check(
	"protocol makes the tool the only hand",
	proto.includes("Every write goes through it"),
);
check(
	"protocol has no by-hand write path, and stops instead of improvising",
	proto.includes("no by-hand write path") && proto.includes("Stop and say so"),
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
