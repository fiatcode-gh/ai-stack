// Tests for pi/extensions/ai-memory.ts scope-aware slicing — one of two peer
// implementations of the contract, the other being the awk in
// hooks/load-ai-memory.sh (see load-ai-memory.test.sh).
// Dependency-free: Node's native TS type-stripping loads the .ts module
// directly (the only import is `import type`, which is erased).
// Run: node tests/ai-memory.test.mjs
// tier: pi
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
	sliceHub,
	projectKey,
	memoryBlock,
	MEMORY_HEADER,
	HARNESS,
} from "../pi/extensions/ai-memory.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const graph = path.join(here, "fixtures/graph");
const hub = fs.readFileSync(path.join(graph, "pages/AI Memory.md"), "utf8");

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

let s = sliceHub(hub, "weft", "");
check("weft: global present", s.includes("GLOBAL_MARK"));
check("weft: weft section present", s.includes("WEFT_MARK"));
check("weft: fruit tracker absent", !s.includes("FRUIT_MARK"));
check("weft: Other never injected", !s.includes("OTHER_MARK"));
check("weft: Global Fruit leak fixture absent", !s.includes("GBLFRT_MARK"));
check(
	"weft: Globalization leak fixture absent",
	!s.includes("GLOBALIZATION_MARK"),
);

check(
	"spaced override: fruit present",
	sliceHub(hub, "Fruit Tracker", "").includes("FRUIT_MARK"),
);
check(
	"kebab override: fruit present",
	sliceHub(hub, "fruit-tracker", "").includes("FRUIT_MARK"),
);

// The exact-Global rule must not orphan Global-prefixed PROJECT sections:
// they stay reachable by their own key, they just stop leaking everywhere.
check(
	"global-fruit key: Global-prefixed project reachable",
	sliceHub(hub, "global-fruit", "").includes("GBLFRT_MARK"),
);

// A bare "## Global" heading (no em-dash descriptor) must still inject —
// pins the fix against a naive literal-equality-on-the-raw-name change.
const bareHub = fs.readFileSync(
	path.join(here, "fixtures/graph-bare-global/pages/AI Memory.md"),
	"utf8",
);
s = sliceHub(bareHub, "nonesuch", "");
check("bare Global heading: still injected", s.includes("BAREGLOBAL_MARK"));
check("bare Global heading: weft absent", !s.includes("WEFT_MARK"));

s = sliceHub(hub, "nonesuch", "");
check("unknown: global present", s.includes("GLOBAL_MARK"));
check("unknown: weft absent", !s.includes("WEFT_MARK"));
check("unknown: fruit absent", !s.includes("FRUIT_MARK"));

s = sliceHub(hub, "", "");
check("empty key: global present", s.includes("GLOBAL_MARK"));
check("empty key: weft absent", !s.includes("WEFT_MARK"));

// backward compat: legacy bulleted "- ## " headings still slice
const bulleted =
	"- intro\n- ## Global\n- GLOBAL_MARK g\n- ## [[weft]]\n- WEFT_MARK w\n- ## [[Fruit Tracker]]\n- FRUIT_MARK f\n";
s = sliceHub(bulleted, "weft", "");
check("bulleted headings: global present", s.includes("GLOBAL_MARK"));
check("bulleted headings: weft present", s.includes("WEFT_MARK"));
check("bulleted headings: fruit absent", !s.includes("FRUIT_MARK"));

check(
	"projectKey: override wins",
	projectKey("/nowhere", { WEFT_PROJECT: "weft" }) === "weft",
);
check(
	"projectKey: empty override falls through",
	projectKey("/", { WEFT_PROJECT: "" }) === "",
);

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
		env: {
			...process.env,
			GIT_CONFIG_GLOBAL: "/dev/null",
			GIT_CONFIG_SYSTEM: "/dev/null",
		},
	});

const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "ai-stack-gitfix-"));
try {
	// plain repo named "solo"
	const solo = path.join(sandbox, "solo");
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

	check(
		"projectKey: plain repo -> own basename",
		projectKey(solo, {}) === "solo",
	);
	check(
		"projectKey: nested subdir -> repo basename",
		projectKey(path.join(solo, "nested", "deep"), {}) === "solo",
	);

	// linked worktree, deliberately NOT named after the repo
	const wt = path.join(sandbox, "solo-feature-x");
	git(solo, "worktree", "add", "--detach", "-q", wt, "HEAD");
	fs.mkdirSync(path.join(wt, "nested"), { recursive: true });

	check(
		"projectKey: linked worktree -> main repo basename",
		projectKey(wt, {}) === "solo",
	);
	check(
		"projectKey: worktree subdir -> main repo basename",
		projectKey(path.join(wt, "nested"), {}) === "solo",
	);
	check(
		"projectKey: WEFT_PROJECT still wins inside a worktree",
		projectKey(wt, { WEFT_PROJECT: "weft" }) === "weft",
	);

	// submodule keeps its own name — a submodule is a different project
	const superp = path.join(sandbox, "superproj");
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

	check(
		"projectKey: submodule -> own basename",
		projectKey(path.join(superp, "vendor", "mylib"), {}) === "mylib",
	);
	check(
		"projectKey: superproject -> own basename",
		projectKey(superp, {}) === "superproj",
	);

	// Worktree of a BARE repo — the only shape that reaches the `.git`-suffix
	// strip in mainRepoFromGitfile, because commondir resolves to "<repo>.git"
	// rather than "<repo>/.git". Both implementations carry that branch and
	// neither suite exercised it.
	const bareRepo = path.join(sandbox, "mybare.git");
	git(sandbox, "clone", "--bare", "-q", solo, bareRepo);
	const bareWt = path.join(sandbox, "bare-checkout");
	git(bareRepo, "worktree", "add", "--detach", "-q", bareWt, "HEAD");

	check(
		"projectKey: bare-repo worktree -> main repo name minus .git",
		projectKey(bareWt, {}) === "mybare",
	);

	// a malformed gitfile must degrade to the containing directory's name,
	// never throw. git will not produce this, so it is hand-written.
	const broken = path.join(sandbox, "broken-repo");
	fs.mkdirSync(broken, { recursive: true });
	fs.writeFileSync(path.join(broken, ".git"), "this is not a gitfile\n");
	check(
		"projectKey: malformed gitfile -> own basename",
		projectKey(broken, {}) === "broken-repo",
	);

	// no repository anywhere above -> "". Rooted at a directory this test creates
	// rather than at os.tmpdir() itself: asserting on an ambient path silently
	// depends on $TMPDIR never sitting inside a repo, which is the same
	// environment coupling as the hardcoded "ai-stack" assertion this suite
	// removed. The premise is asserted rather than assumed, so a sandbox that
	// does have a repo above it fails on the premise with a readable name
	// instead of making this check look like a behavior regression.
	const orphan = path.join(sandbox, "not-a-repo", "deep");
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
		"projectKey fixture premise: the sandbox has no repo above it",
		!repoAbove,
	);
	check("projectKey: outside any repo -> empty", projectKey(orphan, {}) === "");
} finally {
	fs.rmSync(sandbox, { recursive: true, force: true });
}

// memoryBlock — the harness-neutral "read hub, slice, format or bail" step
const env = { WEFT_GRAPH: graph, WEFT_PROJECT: "weft" };
const block = memoryBlock(env, here, "");
check(
	"memoryBlock: carries the shared header",
	block.startsWith(MEMORY_HEADER),
);
check("memoryBlock: global present", block.includes("GLOBAL_MARK"));
check("memoryBlock: scoped project present", block.includes("WEFT_MARK"));
check("memoryBlock: other project absent", !block.includes("FRUIT_MARK"));

check(
	"memoryBlock: null when WEFT_GRAPH unset",
	memoryBlock({}, here, "") === null,
);
check(
	"memoryBlock: null when hub missing",
	memoryBlock(
		{ WEFT_GRAPH: path.join(here, "fixtures/nonesuch") },
		here,
		"",
	) === null,
);
check(
	"memoryBlock: falls back to git repo name when no override",
	memoryBlock({ WEFT_GRAPH: graph }, here, "").includes("GLOBAL_MARK"),
);

// Peer pin for the shell hook's header-only fix: when the hub is non-empty
// but NO section matches (no Global, unknown project), the slice trims to ""
// and memoryBlock must return null — never a header-only block.
check(
	"memoryBlock: null when nothing matches (no Global, unknown project)",
	memoryBlock(
		{
			WEFT_GRAPH: path.join(here, "fixtures/graph-unmatched"),
			WEFT_PROJECT: "nonesuch",
		},
		here,
		"",
	) === null,
);

// Peer pin: a whitespace-only intro (blank text, spanning more than one line,
// above a heading that never matches) trims to "" via sliceHub's
// .trim(), so memoryBlock must return null — never a header carrying a blank
// body. The shell hook's raw slice does NOT trim on its own; this is what its
// whitespace-stripping guard exists to catch, for whitespace of any shape
// (single line, multiple lines joined by a newline the slice didn't strip).
check(
	"memoryBlock: null when the only emitted content is whitespace",
	memoryBlock(
		{
			WEFT_GRAPH: path.join(here, "fixtures/graph-whitespace-only"),
			WEFT_PROJECT: "nonesuch",
		},
		here,
		"",
	) === null,
);

// --- harness axis ---------------------------------------------------------

let h = sliceHub(hub, "weft", "claude");
check(
	"harness claude: own harness section present",
	h.includes("CLAUDEHARNESS_MARK"),
);
check(
	"harness claude: other harness section absent",
	!h.includes("PIHARNESS_MARK"),
);
check("harness claude: global still present", h.includes("GLOBAL_MARK"));
check("harness claude: project still present", h.includes("WEFT_MARK"));

h = sliceHub(hub, "weft", "pi");
check("harness pi: own harness section present", h.includes("PIHARNESS_MARK"));
check(
	"harness pi: other harness section absent",
	!h.includes("CLAUDEHARNESS_MARK"),
);

h = sliceHub(hub, "weft", "");
check(
	"empty harness key: no harness section",
	!h.includes("CLAUDEHARNESS_MARK"),
);
check(
	"empty harness key: no other harness section",
	!h.includes("PIHARNESS_MARK"),
);
check("empty harness key: global unaffected", h.includes("GLOBAL_MARK"));

// norm() strips whitespace, so a whitespace-only key must behave as absent —
// not match a section literally named "## Harness:".
h = sliceHub(hub, "weft", "   ");
check(
	"whitespace-only harness key: behaves as absent",
	!h.includes("CLAUDEHARNESS_MARK"),
);

// The two axes cannot collide: "Harness: Claude" normalises to
// "harnessclaude", which can never equal norm("claude").
h = sliceHub(hub, "claude", "");
check(
	"project key claude: pulls the project section",
	h.includes("CLAUDEPROJ_MARK"),
);
check(
	"project key claude: does not pull the harness section",
	!h.includes("CLAUDEHARNESS_MARK"),
);

h = sliceHub(hub, "nonesuch", "claude");
check(
	"harness key claude: pulls the harness section",
	h.includes("CLAUDEHARNESS_MARK"),
);
check(
	"harness key claude: does not pull the project section",
	!h.includes("CLAUDEPROJ_MARK"),
);

// Normalisation applies to the harness key too, both sides of the match.
check(
	"harness key normalises: CLAUDE",
	sliceHub(hub, "nonesuch", "CLAUDE").includes("CLAUDEHARNESS_MARK"),
);

check("HARNESS constant is pi", HARNESS === "pi");

const hblock = memoryBlock(
	{ WEFT_GRAPH: graph, WEFT_PROJECT: "weft" },
	here,
	HARNESS,
);
check(
	"memoryBlock: harness section present for its own harness",
	hblock.includes("PIHARNESS_MARK"),
);
check(
	"memoryBlock: other harness section absent",
	!hblock.includes("CLAUDEHARNESS_MARK"),
);

console.log("");
if (fails === 0) console.log(`PASS — ${n} checks green`);
else {
	console.log(`FAILED — ${fails} check(s) red`);
	process.exit(1);
}
