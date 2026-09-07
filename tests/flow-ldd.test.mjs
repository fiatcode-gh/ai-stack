// Structural guard for flow-ldd: the ledger-driven-development skill
// folded into the flow plugin as a pure shared skill. The standalone
// plugin, its marketplace entry, and the whole claude/skills tier are
// retired; nothing composes this skill from symlinks any more. The
// handoff channel's own pins live in tests/flow-mailbox.test.mjs.
// Dependency-free. Run: node tests/flow-ldd.test.mjs
// tier: cross
import { existsSync, lstatSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const shared = path.join(root, "shared/skills/flow-ldd");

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

// 1. Canonical, pure shared source.
const skillMd = path.join(shared, "SKILL.md");
check("shared SKILL.md exists", existsSync(skillMd));
const text = existsSync(skillMd) ? readFileSync(skillMd, "utf8") : "";
const fm = /^---\n([\s\S]*?)\n---/.exec(text);
check(
	"frontmatter declares name: flow-ldd",
	fm !== null && /^name:\s*flow-ldd\s*$/m.test(fm[1]),
);
for (const ref of [
	"architect-handoff.md",
	"build-prompt.md",
	"ledger-skeleton.md",
	"recon-and-spec.md",
	"verification-doctrine.md",
])
	check(
		`reference is a real file: ${ref}`,
		existsSync(path.join(shared, "references", ref)) &&
			!lstatSync(path.join(shared, "references", ref)).isSymbolicLink(),
	);

// 2. The old homes are gone.
check(
	"claude/skills tier is deleted",
	!existsSync(path.join(root, "claude/skills")),
);
check(
	"standalone plugin is deleted",
	!existsSync(
		path.join(root, "claude/marketplace/plugins/ledger-driven-development"),
	),
);
const mkt = JSON.parse(
	readFileSync(
		path.join(root, "claude/marketplace/.claude-plugin/marketplace.json"),
		"utf8",
	),
);
check(
	"marketplace has no ledger-driven-development entry",
	!(mkt.plugins ?? []).some((p) => p.name === "ledger-driven-development"),
);

// 3. The skill delegates the channel and keeps its LDD-bound pins.
const body = collapse(text);
check("SKILL.md names flow-mailbox", body.includes("flow-mailbox"));
check(
	"phase-5 row carries the per-dispatch harness question",
	body.includes("asked per dispatch"),
);
check(
	"phase-5 row orders both references read before writing",
	body.includes("Read both references before writing the prompt"),
);
const skeleton = collapse(
	readFileSync(path.join(shared, "references/ledger-skeleton.md"), "utf8"),
);
check(
	"ledger keeps the fold-on-close rule",
	skeleton.includes(
		"merged chronologically into the ledger's `Handoff history`",
	),
);
check(
	"ledger keeps the decision-promotion rule",
	skeleton.includes("promoted to a ledger decision entry"),
);
check(
	"ledger keeps the pre-protocol epic migration clause",
	skeleton.includes("Epics that predate this protocol"),
);
const buildPrompt = collapse(
	readFileSync(path.join(shared, "references/build-prompt.md"), "utf8"),
);
check(
	"build prompt forbids templating the channel from an old prompt",
	buildPrompt.includes("not the template for the channel"),
);
check(
	"build prompt restates the dispatch checklist",
	buildPrompt.includes("ask the user which harness runs this worker"),
);
check(
	"build prompt orders the protocol read in full",
	buildPrompt.includes("read it in full before writing the prompt"),
);
check(
	"build prompt copies the worker watch unconditionally",
	buildPrompt.includes("capability condition included"),
);
check(
	"build prompt carries the code standard",
	buildPrompt.includes("flow-reviewing-prs/references/review-lenses.md"),
);
check(
	"build prompt makes the watch condition the worker's to evaluate",
	buildPrompt.includes(
		"the worker evaluates that condition against its own tool list",
	) && buildPrompt.includes("never resolves it for the worker"),
);
check(
	"build prompt orders the watch block placed before the spec section",
	buildPrompt.includes("Place the watch block before the spec section"),
);
check(
	"build prompt copy-list carries the entry format and the write rule",
	buildPrompt.includes("the entry format it writes") &&
		buildPrompt.includes("only-the-tool-") &&
		buildPrompt.includes("exit-124 branch"),
);
check(
	"build prompt copy-list carries the blocked-wait branch",
	buildPrompt.includes("end the turn under a verified-alive watch"),
);
check(
	"build prompt copy-list carries the liveness duty and the closing rule",
	buildPrompt.includes("boundary liveness duty") &&
		buildPrompt.includes("closing rule"),
);
check(
	"build prompt copy-list carries the shipped mailbox tool",
	buildPrompt.includes("scripts/mailbox"),
);
check(
	"dispatch note states the tool's absolute path for the worker",
	buildPrompt.includes("state its absolute path in that entry"),
);
check(
	"build prompt carries commands, never shell blocks",
	buildPrompt.includes("carries commands, never shell blocks"),
);
check(
	"build prompt states the worktree already exists and is the user's",
	buildPrompt.includes("already created — do NOT create it") &&
		buildPrompt.includes("never remove it"),
);
check(
	"build prompt drops the create-it alternative",
	!buildPrompt.includes('or "**create it**"'),
);
check(
	"no harness lore survives in the skill",
	!body.includes("harness-upgrades") &&
		!buildPrompt.includes("harness-upgrades") &&
		!body.includes("claude -n") &&
		!buildPrompt.includes("--bg"),
);

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
