// Parity test: shared/hooks/load-ai-memory.sh (POSIX sh) and
// pi/extensions/ai-memory.ts (the pi port) are two independent
// implementations of the SAME weft-AI-memory-hub slicing contract. Each has
// its own green suite (tests/load-ai-memory.test.sh, tests/ai-memory.test.mjs)
// but neither suite checks that the two AGREE with each other -- so both can
// drift green independently. This file drives BOTH sides against the SAME
// hub fixture and the SAME pinned project key, and compares their RAW
// (never trimmed) stdout/return value byte-for-byte. Trimming either side
// before comparing would hide exactly the class of bug this file exists to
// catch (a past CRLF divergence between the two).
//
// Git-derived project keys are out of scope here: every fixture below pins
// WEFT_PROJECT, so neither side ever falls back to deriving the key from
// git. Each peer suite already exercises its own git-derivation logic in
// depth (worktree/submodule fixtures in load-ai-memory.test.sh; projectKey
// fixtures in ai-memory.test.mjs) -- re-deriving from git here would only add
// flakiness for no additional coverage of the one thing neither peer checks.
//
// Dependency-free: only node:fs, node:os, node:path, node:child_process,
// node:url. No test framework -- same local check() helper the sibling .mjs
// suites use.
// Run: node tests/memory-injector-parity.test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const HOOK = path.join(here, "../shared/hooks/load-ai-memory.sh");
const EXTENSION_URL = new URL("../pi/extensions/ai-memory.ts", import.meta.url);
const { memoryBlock } = await import(EXTENSION_URL.href);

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

// Every fixture lives under a mkdtempSync temp dir, removed at the end. The
// real $WEFT_GRAPH is never read: the shell child process gets WEFT_GRAPH
// pointed at a fixture path (or deleted from its env), and the TypeScript
// side is called with a minimal {WEFT_GRAPH, WEFT_PROJECT} object, not
// process.env, so a real value there could not leak in even by accident.
const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "ai-stack-memory-parity-"));
// Cleanup on exit rather than as a trailing statement: runShell() rethrows a
// spawnSync error, and an uncaught throw would skip a trailing rmSync and leak
// the sandbox. `exit` handlers still run after an uncaught exception.
process.on("exit", () => fs.rmSync(sandbox, { recursive: true, force: true }));

function writeHub(name, content) {
	const graph = path.join(sandbox, name);
	fs.mkdirSync(path.join(graph, "pages"), { recursive: true });
	fs.writeFileSync(path.join(graph, "pages", "AI Memory.md"), content);
	return graph;
}

// Runs the shell hook in a child process. `graph`/`key` of `undefined` means
// "unset the env var", not "set it to empty" -- the two are different inputs
// on both sides (an empty WEFT_PROJECT still falls through to git
// derivation; omitting it here just means this fixture doesn't care, since
// every case below pins a real key or deliberately tests the unset-graph
// path). Captures $? directly off the unpiped spawnSync result -- there is no
// pipeline here to obscure it.
function runShell(graph, key) {
	const env = { ...process.env };
	if (graph === undefined) delete env.WEFT_GRAPH;
	else env.WEFT_GRAPH = graph;
	if (key === undefined) delete env.WEFT_PROJECT;
	else env.WEFT_PROJECT = key;
	const res = spawnSync("sh", [HOOK], { env, encoding: "buffer" });
	if (res.error) throw res.error;
	return { stdout: res.stdout, status: res.status };
}

// Runs the TypeScript side in-process with a minimal env object -- only the
// two keys memoryBlock actually reads.
function runTs(graph, key) {
	const env = {};
	if (graph !== undefined) env.WEFT_GRAPH = graph;
	if (key !== undefined) env.WEFT_PROJECT = key;
	return memoryBlock(env, sandbox);
}

// --- the empirically-determined formatting relationship ---------------------
//
// Determined empirically (not assumed): ran both sides against
// tests/fixtures/graph with WEFT_PROJECT=weft and diffed raw bytes.
// Result: shellStdout === tsBlock + "\n", exactly. The trailing "\n" is the
// hook's own closing `printf '%s\n\n%s\n' header body`, which always ends in
// a newline; memoryBlock returns a plain string with no trailing newline.
// That is the one and only byte this comparison allows to differ, and it is
// asserted as an exact equality on top of the raw bytes -- never a `.trim()`
// on either side, which would also swallow a real divergence in the body.
function assertParity(name, shellResult, tsBlock) {
	check(`${name}: shell exits 0`, shellResult.status === 0);
	if (tsBlock === null) {
		// No-output case: assert the pairing explicitly (two separate facts)
		// rather than coercing "shell empty" and "ts null" into one boolean,
		// which could hide a shell that errored out with empty stdout for the
		// wrong reason.
		check(`${name}: shell stdout is empty`, shellResult.stdout.length === 0);
		check(`${name}: ts returns null`, tsBlock === null);
		return;
	}
	check(`${name}: ts does not return null`, tsBlock !== null);
	const expected = Buffer.concat([Buffer.from(tsBlock, "utf8"), Buffer.from("\n")]);
	check(`${name}: shell raw stdout === ts block + "\\n"`, shellResult.stdout.equals(expected));
}

// --- case 1: normal hub ------------------------------------------------------
// intro + Global + one matching project section + one non-matching section.
{
	const hub =
		"Intro prose above every heading. Not real memories.\n" +
		"\n" +
		"## Global — workflow & preferences\n" +
		"- GLOBAL_MARK always-injected\n" +
		"\n" +
		"## [[Fruit Tracker]]\n" +
		"- FRUIT_MARK fruit-tracker-scoped\n" +
		"\n" +
		"## [[Other Thing]]\n" +
		"- OTHER_MARK never injected for fruit-tracker\n";
	const graph = writeHub("case1-normal", hub);
	const shellResult = runShell(graph, "fruit-tracker");
	const tsBlock = runTs(graph, "fruit-tracker");
	assertParity("case1 normal hub", shellResult, tsBlock);
	if (tsBlock !== null) {
		check("case1: global present", tsBlock.includes("GLOBAL_MARK"));
		check("case1: fruit tracker present", tsBlock.includes("FRUIT_MARK"));
		check("case1: other thing absent", !tsBlock.includes("OTHER_MARK"));
	}
}

// --- case 2: CRLF hub ---------------------------------------------------------
// Same content as case 1, \r\n line endings throughout. This is the shape
// that let a divergence escape before, so it is the most important case: if
// this reddens, that is a genuine finding, not a bug in this test (see the
// task-9 report for what this case actually found).
{
	const lfHub =
		"Intro prose above every heading. Not real memories.\n" +
		"\n" +
		"## Global — workflow & preferences\n" +
		"- GLOBAL_MARK always-injected\n" +
		"\n" +
		"## [[Fruit Tracker]]\n" +
		"- FRUIT_MARK fruit-tracker-scoped\n" +
		"\n" +
		"## [[Other Thing]]\n" +
		"- OTHER_MARK never injected for fruit-tracker\n";
	const hub = lfHub.split("\n").join("\r\n");
	const graph = writeHub("case2-crlf", hub);
	const shellResult = runShell(graph, "fruit-tracker");
	const tsBlock = runTs(graph, "fruit-tracker");
	assertParity("case2 CRLF hub", shellResult, tsBlock);
	if (tsBlock !== null) {
		check("case2: global present", tsBlock.includes("GLOBAL_MARK"));
		check("case2: fruit tracker present", tsBlock.includes("FRUIT_MARK"));
		check("case2: other thing absent", !tsBlock.includes("OTHER_MARK"));
	}
}

// --- case 3: global-only ------------------------------------------------------
// Same hub as case 1, but the key matches no project section at all.
{
	const hub =
		"Intro prose above every heading. Not real memories.\n" +
		"\n" +
		"## Global — workflow & preferences\n" +
		"- GLOBAL_MARK always-injected\n" +
		"\n" +
		"## [[Fruit Tracker]]\n" +
		"- FRUIT_MARK fruit-tracker-scoped\n" +
		"\n" +
		"## [[Other Thing]]\n" +
		"- OTHER_MARK never injected for fruit-tracker\n";
	const graph = writeHub("case3-global-only", hub);
	const shellResult = runShell(graph, "unrelated-project");
	const tsBlock = runTs(graph, "unrelated-project");
	assertParity("case3 global-only", shellResult, tsBlock);
	if (tsBlock !== null) {
		check("case3: global present", tsBlock.includes("GLOBAL_MARK"));
		check("case3: fruit tracker absent", !tsBlock.includes("FRUIT_MARK"));
		check("case3: other thing absent", !tsBlock.includes("OTHER_MARK"));
	}
}

// --- case 4: no match at all --------------------------------------------------
// A hub with only a non-Global, non-matching section and no intro.
{
	const hub = "## [[Something Else]]\n- LEAK_MARK should never appear\n";
	const graph = writeHub("case4-no-match", hub);
	const shellResult = runShell(graph, "fruit-tracker");
	const tsBlock = runTs(graph, "fruit-tracker");
	assertParity("case4 no match at all", shellResult, tsBlock);
}

// --- case 5: whitespace-only body ---------------------------------------------
// The sliced body is nothing but blank lines -- MORE THAN ONE, deliberately:
// a single whitespace line is the one shape a naive guard already handles,
// so a fixture with just one line would pass even with the bug this guard
// exists to catch still present. Two distinct whitespace-only lines (a
// spaces-and-tab line, then a bare-tab line) joined by an interior newline
// that command substitution does not strip is the shape that actually
// exercises the guard.
{
	const hub = "   \t  \n\t\n## [[Something]]\n- LEAK_MARK should never appear\n";
	const graph = writeHub("case5-whitespace-only", hub);
	const shellResult = runShell(graph, "fruit-tracker");
	const tsBlock = runTs(graph, "fruit-tracker");
	assertParity("case5 whitespace-only body", shellResult, tsBlock);
}

// --- case 6: missing hub -------------------------------------------------------
// $WEFT_GRAPH points at a real directory that has no pages/AI Memory.md.
{
	const graph = path.join(sandbox, "case6-missing-hub");
	fs.mkdirSync(graph, { recursive: true });
	const shellResult = runShell(graph, "fruit-tracker");
	const tsBlock = runTs(graph, "fruit-tracker");
	assertParity("case6 missing hub", shellResult, tsBlock);
}

// --- case 7: unset $WEFT_GRAPH -------------------------------------------------
{
	const shellResult = runShell(undefined, "fruit-tracker");
	const tsBlock = runTs(undefined, "fruit-tracker");
	assertParity("case7 unset WEFT_GRAPH", shellResult, tsBlock);
}

// --- case 8: prefix-match trap --------------------------------------------------
// "## Globalization notes" must never be treated as the Global section by
// either side -- norm("Globalization notes") != norm("Global").
{
	const hub = "## Globalization notes\n- LEAK_MARK should never appear\n";
	const graph = writeHub("case8-prefix-trap", hub);
	const shellResult = runShell(graph, "fruit-tracker");
	const tsBlock = runTs(graph, "fruit-tracker");
	assertParity("case8 prefix-match trap", shellResult, tsBlock);
}

// --- case 9: legacy bulleted form ----------------------------------------------
// Logseq-style "- ## " headings. The shell's awk accepts an optional
// "(- )?" prefix on heading lines; this pins that the TS regex accepts the
// same prefix, so the two behave identically on this legacy shape rather
// than one silently keeping compatibility the other dropped.
{
	const hub = "- intro line\n- ## Global — workflow\n- GLOBAL_MARK g\n- ## [[Fruit Tracker]]\n- FRUIT_MARK f\n";
	const graph = writeHub("case9-bulleted", hub);
	const shellResult = runShell(graph, "fruit-tracker");
	const tsBlock = runTs(graph, "fruit-tracker");
	assertParity("case9 legacy bulleted form", shellResult, tsBlock);
	if (tsBlock !== null) {
		check("case9: global present", tsBlock.includes("GLOBAL_MARK"));
		check("case9: fruit tracker present", tsBlock.includes("FRUIT_MARK"));
	}
}

// --- case 10: project-name normalisation -----------------------------------
// Same hub, two keys: the canonical kebab form, and a key that differs from
// it only by normalisation-irrelevant characters (case, punctuation). Both
// must normalise to "fruittracker" on BOTH sides identically -- the point of
// this case is not "does it match" but "do the two sides agree on the
// normalisation", which the raw-byte parity check enforces either way.
{
	const hub =
		"Intro.\n" +
		"\n" +
		"## Global — workflow\n" +
		"- GLOBAL_MARK g\n" +
		"\n" +
		"## [[Fruit Tracker]]\n" +
		"- FRUIT_MARK f\n";
	const graph = writeHub("case10-normalisation", hub);

	const exactResult = runShell(graph, "fruit-tracker");
	const exactBlock = runTs(graph, "fruit-tracker");
	assertParity("case10 exact kebab key", exactResult, exactBlock);
	if (exactBlock !== null) check("case10: kebab key matches Fruit Tracker", exactBlock.includes("FRUIT_MARK"));

	// "FRUIT!!Tracker" strips to the same "fruittracker" as "Fruit Tracker"
	// under norm() (non-alnum stripped, lowercased) -- differs from the
	// canonical key only in normalisation-irrelevant characters.
	const variantResult = runShell(graph, "FRUIT!!Tracker");
	const variantBlock = runTs(graph, "FRUIT!!Tracker");
	assertParity("case10 normalisation-irrelevant variant key", variantResult, variantBlock);
	if (variantBlock !== null) check("case10: variant key also matches Fruit Tracker", variantBlock.includes("FRUIT_MARK"));
}

// case11: a BARE "## Global" heading, with no em-dash descriptor at all.
// Every other Global fixture above carries an em-dash, so the em-dash cut
// (shell: index(s,"—") then substr; TS: split("—")[0]) was only ever exercised
// as a side effect of a heading that also had to match. A cut that mishandled
// the no-dash case would slip through all of them. Both sides agree today, so
// this is a pin on behaviour nothing else covers, not a red driver.
{
	const hub = "intro prose.\n\n## Global\n- GLOBAL_MARK\n\n## [[Other Thing]]\n- LEAK_MARK\n";
	const graph = writeHub("case11-global-no-dash", hub);
	const shellResult = runShell(graph, "nomatch");
	const tsBlock = runTs(graph, "nomatch");
	assertParity("case11 bare '## Global' with no em-dash", shellResult, tsBlock);
	if (tsBlock !== null) {
		check("case11: bare Global section is emitted", tsBlock.includes("GLOBAL_MARK"));
		check("case11: the unmatched project section is still excluded", !tsBlock.includes("LEAK_MARK"));
	}
}

console.log("");
if (fails === 0) console.log(`PASS — ${n} checks green`);
else {
	console.log(`FAILED — ${fails} check(s) red`);
	process.exit(1);
}
