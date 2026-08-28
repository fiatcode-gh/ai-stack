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
// Cases 1-11 below all pin WEFT_PROJECT, so they never exercise git
// derivation. The git-fixture section near the end of this file (search
// "git-derived") extends the same raw-output parity check to the derivation
// half of the contract: WEFT_PROJECT absent on both sides, against the same
// git shapes (plain repo, worktree, submodule, bare-repo worktree,
// separate-git-dir, no-repo) that load-ai-memory.test.sh and
// ai-memory.test.mjs already build and check against their OWN hard-coded
// expectations -- this is the first place the two are compared to each
// other, not just to themselves.
//
// Dependency-free: only node:fs, node:os, node:path, node:child_process,
// node:url. No test framework -- same local check() helper the sibling .mjs
// suites use.
// Run: node tests/memory-injector-parity.test.mjs
// tier: cross
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const HOOK = path.join(here, "../shared/hooks/load-ai-memory.sh");
const EXTENSION_URL = new URL("../pi/extensions/ai-memory.ts", import.meta.url);
const { memoryBlock, projectKey } = await import(EXTENSION_URL.href);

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
const sandbox = fs.mkdtempSync(
	path.join(os.tmpdir(), "ai-stack-memory-parity-"),
);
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
function runShell(graph, key, harness) {
	const env = { ...process.env };
	if (graph === undefined) delete env.WEFT_GRAPH;
	else env.WEFT_GRAPH = graph;
	if (key === undefined) delete env.WEFT_PROJECT;
	else env.WEFT_PROJECT = key;
	// `harness` of undefined means "invoke with NO argument at all", which is a
	// different input from an empty-string argument. Both must pair with a ""
	// harness key on the TypeScript side, and both are asserted below.
	const args = harness === undefined ? [HOOK] : [HOOK, harness];
	const res = spawnSync("sh", args, { env, encoding: "buffer" });
	if (res.error) throw res.error;
	return { stdout: res.stdout, status: res.status };
}

// Runs the TypeScript side in-process with a minimal env object -- only the
// two keys memoryBlock actually reads.
function runTs(graph, key, harness) {
	const env = {};
	if (graph !== undefined) env.WEFT_GRAPH = graph;
	if (key !== undefined) env.WEFT_PROJECT = key;
	// The TypeScript peer has no "absent argument" state — a missing harness
	// is the empty key, which is exactly what the shell does with no $1.
	return memoryBlock(env, sandbox, harness ?? "");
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
	const expected = Buffer.concat([
		Buffer.from(tsBlock, "utf8"),
		Buffer.from("\n"),
	]);
	check(
		`${name}: shell raw stdout === ts block + "\\n"`,
		shellResult.stdout.equals(expected),
	);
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
	const hub =
		"   \t  \n\t\n## [[Something]]\n- LEAK_MARK should never appear\n";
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
	const hub =
		"- intro line\n- ## Global — workflow\n- GLOBAL_MARK g\n- ## [[Fruit Tracker]]\n- FRUIT_MARK f\n";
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
	if (exactBlock !== null)
		check(
			"case10: kebab key matches Fruit Tracker",
			exactBlock.includes("FRUIT_MARK"),
		);

	// "FRUIT!!Tracker" strips to the same "fruittracker" as "Fruit Tracker"
	// under norm() (non-alnum stripped, lowercased) -- differs from the
	// canonical key only in normalisation-irrelevant characters.
	const variantResult = runShell(graph, "FRUIT!!Tracker");
	const variantBlock = runTs(graph, "FRUIT!!Tracker");
	assertParity(
		"case10 normalisation-irrelevant variant key",
		variantResult,
		variantBlock,
	);
	if (variantBlock !== null)
		check(
			"case10: variant key also matches Fruit Tracker",
			variantBlock.includes("FRUIT_MARK"),
		);
}

// case11: a BARE "## Global" heading, with no em-dash descriptor at all.
// Every other Global fixture above carries an em-dash, so the em-dash cut
// (shell: index(s,"—") then substr; TS: split("—")[0]) was only ever exercised
// as a side effect of a heading that also had to match. A cut that mishandled
// the no-dash case would slip through all of them. Both sides agree today, so
// this is a pin on behaviour nothing else covers, not a red driver.
{
	const hub =
		"intro prose.\n\n## Global\n- GLOBAL_MARK\n\n## [[Other Thing]]\n- LEAK_MARK\n";
	const graph = writeHub("case11-global-no-dash", hub);
	const shellResult = runShell(graph, "nomatch");
	const tsBlock = runTs(graph, "nomatch");
	assertParity("case11 bare '## Global' with no em-dash", shellResult, tsBlock);
	if (tsBlock !== null) {
		check(
			"case11: bare Global section is emitted",
			tsBlock.includes("GLOBAL_MARK"),
		);
		check(
			"case11: the unmatched project section is still excluded",
			!tsBlock.includes("LEAK_MARK"),
		);
	}
}

// --- git-derived case: WEFT_PROJECT UNSET, both sides derive the key ---------
//
// Everything above pins WEFT_PROJECT, so the derivation half of the contract
// (git rev-parse in the shell hook; gitRepoName/mainRepoFromGitfile in the
// TypeScript) has never been checked for AGREEMENT between the two -- only
// for self-consistency, inside each peer's own suite. This section builds
// the same git shapes both peers already build -- same invocations, same
// hermetic env -- so it inherits their portability workarounds rather than
// inventing new git plumbing, then diffs RAW output (assertParity, exactly
// as above) with WEFT_PROJECT deleted (not set to "") from the env on BOTH
// sides. A derivation divergence here means the wrong project section gets
// injected, or Global-only when a section exists -- a content-correctness
// bug neither peer suite could ever catch on its own.
//
// Hermetic git, matching both peers: an ambient global/system config
// (core.worktree, an init template, a submodule setting) could skew the
// derivation under test, which is exactly the git layout being probed.
const GIT_ENV = {
	...process.env,
	GIT_CONFIG_GLOBAL: "/dev/null",
	GIT_CONFIG_SYSTEM: "/dev/null",
};
function git(cwd, ...args) {
	execFileSync("git", args, {
		cwd,
		stdio: ["ignore", "pipe", "pipe"],
		env: GIT_ENV,
	});
}

// Sibling to runShell, not an added parameter on it: every existing call site
// above wants the sandbox root as cwd and a pinned key, so folding a cwd
// override into runShell would make each of those calls pass an extra
// always-identical argument. WEFT_PROJECT is deleted, never set to "" -- an
// empty value still falls through to git derivation on both sides, but
// absent is the honest shape of "the user never overrode this", and it is
// what the brief requires be tested.
function runShellCwd(cwd, graph) {
	const env = { ...GIT_ENV };
	if (graph === undefined) delete env.WEFT_GRAPH;
	else env.WEFT_GRAPH = graph;
	delete env.WEFT_PROJECT;
	const res = spawnSync("sh", [HOOK], { cwd, env, encoding: "buffer" });
	if (res.error) throw res.error;
	return { stdout: res.stdout, status: res.status };
}

// Sibling to runTs: memoryBlock takes cwd explicitly, and the minimal env
// object built here simply never gains a WEFT_PROJECT key -- there is
// nothing to delete, since each call starts from an empty object.
function runTsCwd(cwd, graph) {
	const env = {};
	if (graph !== undefined) env.WEFT_GRAPH = graph;
	return memoryBlock(env, cwd, "");
}

// Hub carrying Global, the ONE project section expected to match, and a
// decoy "## [[Wrong Project]]" section with a LEAK_MARK, so a fixture whose
// derivation lands on "matches nothing" cannot pass by accident: parity
// alone would still hold (both sides silently agree on Global-only), but the
// explicit "no leak" assertion below still needs a mark that could have
// leaked and did not.
function writeGitHub(name, expectedKey) {
	const hub =
		"Intro prose above every heading. Not real memories.\n" +
		"\n" +
		"## Global — workflow & preferences\n" +
		"- GLOBAL_MARK always-injected\n" +
		"\n" +
		`## [[${expectedKey}]]\n` +
		`- EXPECTED_MARK project section for ${expectedKey}\n` +
		"\n" +
		"## [[Wrong Project]]\n" +
		"- LEAK_MARK decoy section, must never appear\n";
	return writeHub(name, hub);
}

// Primary check: raw-output parity (assertParity, exactly as every other
// case in this file). Secondary check: both sides' DERIVED key equals
// `expectedKey`, asserted through the TypeScript's exported `projectKey` --
// named in the check so a mismatch is legible without re-deriving it by
// hand. The shell has no equivalent export to call out-of-band; that
// asymmetry is exactly why raw-output parity, not this secondary check,
// stays the one that can actually catch the shell diverging from the
// TypeScript.
function assertGitParity(name, cwd, graph, expectedKey) {
	const shellResult = runShellCwd(cwd, graph);
	const tsBlock = runTsCwd(cwd, graph);
	assertParity(name, shellResult, tsBlock);
	check(
		`${name}: ts-derived key === "${expectedKey}"`,
		projectKey(cwd, {}) === expectedKey,
	);
	if (tsBlock !== null) {
		check(`${name}: global present`, tsBlock.includes("GLOBAL_MARK"));
		check(
			`${name}: decoy Wrong Project never leaks`,
			!tsBlock.includes("LEAK_MARK"),
		);
	}
}

const gitSandbox = path.join(sandbox, "gitfix");
fs.mkdirSync(gitSandbox, { recursive: true });

{
	// shapes 1+2: plain repo, and a nested subdirectory of it -- same key.
	const solo = path.join(gitSandbox, "solo");
	fs.mkdirSync(path.join(solo, "nested", "deep"), { recursive: true });
	git(solo, "init", "-q", "-b", "main");
	git(
		solo,
		"-c",
		"user.email=t@t",
		"-c",
		"user.name=t",
		"commit",
		"-q",
		"--allow-empty",
		"-m",
		"init",
	);

	const soloGraph = writeGitHub("gitfix-solo-hub", "solo");
	assertGitParity("git-derived: plain repo", solo, soloGraph, "solo");
	assertGitParity(
		"git-derived: nested subdir of plain repo",
		path.join(solo, "nested", "deep"),
		soloGraph,
		"solo",
	);

	// shapes 3+4: linked worktree, deliberately NOT named after the repo, and
	// a subdirectory inside it -- both must resolve to the MAIN repo's
	// basename, because a worktree keeps the parent project's memory.
	const wt = path.join(gitSandbox, "solo-feature-x");
	git(solo, "worktree", "add", "--detach", "-q", wt, "HEAD");
	fs.mkdirSync(path.join(wt, "nested"), { recursive: true });

	assertGitParity(
		"git-derived: linked worktree (unrelated dirname)",
		wt,
		soloGraph,
		"solo",
	);
	assertGitParity(
		"git-derived: subdir inside that worktree",
		path.join(wt, "nested"),
		soloGraph,
		"solo",
	);

	// shapes 5+6: a submodule keeps its OWN basename (a different project);
	// the superproject keeps its own basename too.
	const superp = path.join(gitSandbox, "superproj");
	fs.mkdirSync(superp, { recursive: true });
	git(superp, "init", "-q", "-b", "main");
	git(
		superp,
		"-c",
		"user.email=t@t",
		"-c",
		"user.name=t",
		"commit",
		"-q",
		"--allow-empty",
		"-m",
		"init",
	);
	git(
		superp,
		"-c",
		"protocol.file.allow=always",
		"-c",
		"user.email=t@t",
		"-c",
		"user.name=t",
		"submodule",
		"add",
		"-q",
		solo,
		"vendor/mylib",
	);

	const submodGraph = writeGitHub("gitfix-submodule-hub", "mylib");
	assertGitParity(
		"git-derived: submodule",
		path.join(superp, "vendor", "mylib"),
		submodGraph,
		"mylib",
	);

	const superGraph = writeGitHub("gitfix-superproj-hub", "superproj");
	assertGitParity("git-derived: superproject", superp, superGraph, "superproj");

	// shape 7: worktree of a BARE repo -- the only shape that reaches the
	// `basename … .git` strip, since commondir resolves to "<repo>.git"
	// rather than "<repo>/.git".
	const bareRepo = path.join(gitSandbox, "mybare.git");
	git(gitSandbox, "clone", "-q", "--bare", solo, bareRepo);
	const bareWt = path.join(gitSandbox, "bare-checkout");
	git(bareRepo, "worktree", "add", "--detach", "-q", bareWt, "HEAD");

	const bareGraph = writeGitHub("gitfix-bare-hub", "mybare");
	assertGitParity(
		"git-derived: bare-repo worktree",
		bareWt,
		bareGraph,
		"mybare",
	);

	// shape 8: `git init --separate-git-dir` -- the gitdir lives elsewhere and
	// carries no commondir, so this is NOT a worktree; the working-tree name
	// wins.
	const sepDir = path.join(gitSandbox, "sep-repo");
	fs.mkdirSync(sepDir, { recursive: true });
	git(
		gitSandbox,
		"init",
		"-q",
		"--separate-git-dir",
		path.join(gitSandbox, "sep-gitdir-elsewhere"),
		sepDir,
	);

	const sepGraph = writeGitHub("gitfix-sepgitdir-hub", "sep-repo");
	assertGitParity(
		"git-derived: separate-git-dir",
		sepDir,
		sepGraph,
		"sep-repo",
	);
}

// shape 9: not a git repo at all -- empty key, so Global-only, and no
// project section may appear at all (there is no "expected" project section
// in this hub -- only Global and the decoy). Rooted at a directory this test
// creates fresh under `sandbox` (not at os.tmpdir() itself), with an explicit
// premise check that no ".git" exists at any ancestor: asserting on an
// ambient path would silently depend on $TMPDIR never sitting inside a repo,
// the same coupling ai-memory.test.mjs's own "orphan" fixture guards against.
{
	const orphan = path.join(sandbox, "gitfix-not-a-repo", "deep");
	fs.mkdirSync(orphan, { recursive: true });
	let ancestor = sandbox;
	let repoAbove = false;
	for (;;) {
		if (fs.existsSync(path.join(ancestor, ".git"))) {
			repoAbove = true;
			break;
		}
		const parent = path.dirname(ancestor);
		if (parent === ancestor) break;
		ancestor = parent;
	}
	check(
		"git-derived: not-a-repo fixture premise (no repo above the sandbox)",
		!repoAbove,
	);

	const hub =
		"Intro prose above every heading. Not real memories.\n" +
		"\n" +
		"## Global — workflow & preferences\n" +
		"- GLOBAL_MARK always-injected\n" +
		"\n" +
		"## [[Wrong Project]]\n" +
		"- LEAK_MARK decoy section, must never appear\n";
	const graph = writeHub("gitfix-notrepo-hub", hub);

	const shellResult = runShellCwd(orphan, graph);
	const tsBlock = runTsCwd(orphan, graph);
	assertParity("git-derived: not a git repo at all", shellResult, tsBlock);
	check(
		'git-derived: not a git repo -- ts-derived key === ""',
		projectKey(orphan, {}) === "",
	);
	if (tsBlock !== null) {
		check(
			"git-derived: not a git repo -- global present",
			tsBlock.includes("GLOBAL_MARK"),
		);
		check(
			"git-derived: not a git repo -- decoy Wrong Project never leaks",
			!tsBlock.includes("LEAK_MARK"),
		);
	}
}

// --- whitespace-only / padded WEFT_PROJECT, and padded/whitespace-only
// WEFT_GRAPH (task-12) --------------------------------------------------
//
// pi/extensions/ai-memory.ts:118 does `env.WEFT_PROJECT?.trim() || …` and
// :127 does `env.WEFT_GRAPH?.trim()` -- a whitespace-only or padded value is
// treated as trimmed-away on the TypeScript side (WEFT_PROJECT then falls
// through to git derivation; WEFT_GRAPH then falls through to "no hub" when
// the trimmed result is empty). The shell hook's `[ -z "$key" ]` and its
// verbatim `"${WEFT_GRAPH}/pages/AI Memory.md"` do not do this trimming, so a
// whitespace-only/padded value is treated as SET and used literally. Every
// fixture below that reads a real hub still carries a decoy LEAK_MARK
// section, so a vacuous match cannot pass.

// Runs the shell hook with an explicit cwd AND an explicit (possibly
// whitespace) WEFT_PROJECT -- sibling to runShellCwd above, which always
// deletes WEFT_PROJECT to exercise pure git derivation. These cases need
// WEFT_PROJECT actually SET to a whitespace value, with derivation only
// reachable if trimming makes it fall through -- so the two knobs (cwd, key)
// must vary independently of runShellCwd's fixed "always unset" shape.
function runShellCwdKey(cwd, graph, key) {
	const env = { ...GIT_ENV };
	if (graph === undefined) delete env.WEFT_GRAPH;
	else env.WEFT_GRAPH = graph;
	if (key === undefined) delete env.WEFT_PROJECT;
	else env.WEFT_PROJECT = key;
	const res = spawnSync("sh", [HOOK], { cwd, env, encoding: "buffer" });
	if (res.error) throw res.error;
	return { stdout: res.stdout, status: res.status };
}
function runTsCwdKey(cwd, graph, key) {
	const env = {};
	if (graph !== undefined) env.WEFT_GRAPH = graph;
	if (key !== undefined) env.WEFT_PROJECT = key;
	return memoryBlock(env, cwd, "");
}

// Shared git fixture for ws-1/ws-2: a real repo whose derived key
// ("ws-repo") matches a hub section, so an effectively-unset WEFT_PROJECT
// must fall through to derivation and find it -- not silently degrade to
// Global-only.
const wsRepo = path.join(gitSandbox, "ws-repo");
fs.mkdirSync(wsRepo, { recursive: true });
git(wsRepo, "init", "-q", "-b", "main");
git(
	wsRepo,
	"-c",
	"user.email=t@t",
	"-c",
	"user.name=t",
	"commit",
	"-q",
	"--allow-empty",
	"-m",
	"init",
);
const wsGraph = writeHub(
	"ws-hub",
	"Intro.\n\n" +
		"## Global — workflow\n" +
		"- GLOBAL_MARK g\n\n" +
		"## [[Ws Repo]]\n" +
		"- WS_MARK matches the derived key\n\n" +
		"## [[Wrong Project]]\n" +
		"- LEAK_MARK decoy section, must never appear\n",
);

// ws-1: WEFT_PROJECT is a single space -- must behave as unset (fall
// through to git derivation), not as a literal (and non-matching) key.
{
	const shellResult = runShellCwdKey(wsRepo, wsGraph, " ");
	const tsBlock = runTsCwdKey(wsRepo, wsGraph, " ");
	assertParity("ws-1 WEFT_PROJECT is a single space", shellResult, tsBlock);
	if (tsBlock !== null) {
		check(
			"ws-1: falls through to derived key, project section present",
			tsBlock.includes("WS_MARK"),
		);
		check("ws-1: decoy never leaks", !tsBlock.includes("LEAK_MARK"));
	}
}

// ws-2: WEFT_PROJECT is mixed whitespace (tab, space, an embedded newline)
// -- same expectation as ws-1, covering more than the single-space shape.
{
	const shellResult = runShellCwdKey(wsRepo, wsGraph, "\t \n");
	const tsBlock = runTsCwdKey(wsRepo, wsGraph, "\t \n");
	assertParity("ws-2 WEFT_PROJECT is mixed whitespace", shellResult, tsBlock);
	if (tsBlock !== null) {
		check(
			"ws-2: falls through to derived key, project section present",
			tsBlock.includes("WS_MARK"),
		);
		check("ws-2: decoy never leaks", !tsBlock.includes("LEAK_MARK"));
	}
}

// ws-3: WEFT_PROJECT is a real key padded with leading/trailing whitespace
// -- both sides must still match the Fruit Tracker section. The task-12
// brief predicts this MAY already agree even before any shell fix, because
// awk's/JS's `norm()` strips ALL non-alphanumeric characters (not just the
// ends) before matching -- so padding is absorbed as a side effect of
// normalisation on both sides, independent of whether the raw key was
// trimmed first. Kept as a fixture regardless: that is a fact to verify by
// running it, not assume.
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
		"- LEAK_MARK decoy section, must never appear\n";
	const graph = writeHub("ws-3-padded-key", hub);
	const shellResult = runShell(graph, "  fruit-tracker  ");
	const tsBlock = runTs(graph, "  fruit-tracker  ");
	assertParity("ws-3 WEFT_PROJECT padded real key", shellResult, tsBlock);
	if (tsBlock !== null) {
		check(
			"ws-3: padded key still matches Fruit Tracker",
			tsBlock.includes("FRUIT_MARK"),
		);
		check("ws-3: decoy never leaks", !tsBlock.includes("LEAK_MARK"));
	}
}

// ws-4: WEFT_GRAPH has a trailing space but otherwise points at a real hub
// -- both sides must find it and emit identical output.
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
		"- LEAK_MARK decoy section, must never appear\n";
	const graph = writeHub("ws-4-padded-graph", hub);
	const shellResult = runShell(`${graph} `, "fruit-tracker");
	const tsBlock = runTs(`${graph} `, "fruit-tracker");
	assertParity("ws-4 WEFT_GRAPH trailing space", shellResult, tsBlock);
	if (tsBlock !== null) {
		check("ws-4: fruit tracker present", tsBlock.includes("FRUIT_MARK"));
		check("ws-4: decoy never leaks", !tsBlock.includes("LEAK_MARK"));
	}
}

// ws-5: WEFT_GRAPH is whitespace only -- both sides must no-op. No decoy
// hub applies here: the whitespace-only value never resolves to a real,
// readable hub path on either side (the shell's verbatim concatenation
// yields a bogus relative path; the TypeScript's `.trim()` yields "", which
// short-circuits hubPath() before any file is even considered), so there is
// no location a leak could come FROM. assertParity's null-branch already
// asserts two independent facts (shell stdout is literally empty, and ts
// returns null) rather than collapsing them into one boolean, which is the
// same anti-vacuous-pass protection the decoy sections give the other
// cases. The task-12 brief predicts this MAY already agree even before any
// shell fix -- verified below, not assumed.
{
	const shellResult = runShell("   ", "fruit-tracker");
	const tsBlock = runTs("   ", "fruit-tracker");
	assertParity("ws-5 WEFT_GRAPH whitespace only", shellResult, tsBlock);
}

// --- harness axis parity -----------------------------------------------------
// The two peers each have their own green suite, so this is the only place
// the harness axis is checked for AGREEMENT rather than for correctness.
{
	const hub =
		"Intro prose above every heading. Not real memories.\n" +
		"\n" +
		"## Global — workflow & preferences\n" +
		"- GLOBAL_MARK always-injected\n" +
		"\n" +
		"## Harness: [[Claude]]\n" +
		"- CLAUDEHARNESS_MARK one harness only\n" +
		"\n" +
		"## Harness: [[pi]]\n" +
		"- PIHARNESS_MARK another harness only\n" +
		"\n" +
		"## [[claude]]\n" +
		"- CLAUDEPROJ_MARK project section colliding with a harness key\n";
	const graph = writeHub("harness-axis", hub);

	// matching harness key
	assertParity(
		"harness claude",
		runShell(graph, "nonesuch", "claude"),
		runTs(graph, "nonesuch", "claude"),
	);
	assertParity(
		"harness pi",
		runShell(graph, "nonesuch", "pi"),
		runTs(graph, "nonesuch", "pi"),
	);

	// no argument on the shell side pairs with "" on the TypeScript side
	assertParity(
		"harness absent",
		runShell(graph, "nonesuch"),
		runTs(graph, "nonesuch"),
	);

	// an explicitly empty argument must behave identically to no argument
	assertParity(
		"harness empty string",
		runShell(graph, "nonesuch", ""),
		runTs(graph, "nonesuch", ""),
	);

	// whitespace-only: norm() collapses it to "" on both sides
	assertParity(
		"harness whitespace only",
		runShell(graph, "nonesuch", "   "),
		runTs(graph, "nonesuch", "   "),
	);

	// the two axes must not collide, identically on both sides
	assertParity(
		"project key claude, no harness",
		runShell(graph, "claude"),
		runTs(graph, "claude"),
	);
	assertParity(
		"harness claude, unmatched project",
		runShell(graph, "nonesuch", "claude"),
		runTs(graph, "nonesuch", "claude"),
	);

	// both axes matching at once
	assertParity(
		"project and harness both match",
		runShell(graph, "claude", "claude"),
		runTs(graph, "claude", "claude"),
	);
}

console.log("");
if (fails === 0) console.log(`PASS — ${n} checks green`);
else {
	console.log(`FAILED — ${fails} check(s) red`);
	process.exit(1);
}
