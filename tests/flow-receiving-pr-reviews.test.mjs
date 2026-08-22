// Structural contracts for flow-receiving-pr-reviews and its references.
// Dependency-free. Run: node tests/flow-receiving-pr-reviews.test.mjs
// tier: shared
import { existsSync, lstatSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const skillsDir = path.resolve(here, "../shared/skills");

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

function load(file) {
	return existsSync(file) ? readFileSync(file, "utf8") : "";
}

function has(text, phrase) {
	const flat = text.replace(/\s+/g, " ").toLowerCase();
	return flat.includes(phrase.toLowerCase());
}

const authorPath = path.join(
	skillsDir,
	"flow-receiving-pr-reviews/references/author-operations.md",
);
const author = load(authorPath);

const skillPath = path.join(
	skillsDir,
	"flow-receiving-pr-reviews/SKILL.md",
);
const usingPath = path.join(skillsDir, "flow-using-skills/SKILL.md");
const skill = load(skillPath);
const usingSkills = load(usingPath);

const linkedAuthPath = path.join(
	skillsDir,
	"flow-receiving-pr-reviews/references/forge-auth.md",
);
const sharedAuthPath = path.join(
	skillsDir,
	"flow-reviewing-prs/references/forge-auth.md",
);

check("author operations reference exists", author.length > 0);
check(
	"shared auth reference is symlinked, not copied",
	existsSync(linkedAuthPath) && lstatSync(linkedAuthPath).isSymbolicLink(),
);
check(
	"the symlink resolves to the reviewing skill's auth reference",
	existsSync(linkedAuthPath) &&
		existsSync(sharedAuthPath) &&
		realpathSync(linkedAuthPath) === realpathSync(sharedAuthPath),
);

for (const phrase of [
	"forge-auth.md",
	"pull request author",
	"git fetch --prune",
	"never reset",
	"gh pr view",
	"headRefOid",
	"reviewThreads",
	"isResolved",
	"isOutdated",
	"addPullRequestReviewThreadReply",
	"pullRequestReviewThreadId",
	"resolveReviewThread",
	"threadId",
	"gh pr edit",
	"--add-reviewer",
	"gh pr checks",
	"collect-forgejo-context.sh",
	"previous-review-context.json",
	"no thread identifier",
	"issues/$number/comments",
	"requested_reviewers",
	"team_reviewers",
	"second head check",
	"never retry blindly",
])
	check(`author operations contain ${phrase}`, has(author, phrase));

check(
	"author operations never reset the author's branch",
	!has(author, "reset --hard"),
);
check(
	"author operations claim no Forgejo thread resolution",
	!/forgejo[^.]*resolve(s|d)? (a |the )?thread/i.test(
		author.replace(/\s+/g, " "),
	),
);

check("receiving skill exists", skill.length > 0);
check(
	"receiving skill stays within 120 lines",
	skill.split("\n").length <= 120,
);
check(
	"receiving skill frontmatter name matches",
	has(skill, "name: flow-receiving-pr-reviews"),
);
check(
	"receiving skill description starts with Use when",
	/^---\n[\s\S]*description: Use when/m.test(skill),
);
check(
	"receiving skill links both references",
	has(skill, "references/author-operations.md") &&
		has(skill, "references/forge-auth.md"),
);
check(
	"flow-using-skills lists the receiving skill",
	has(usingSkills, "flow-receiving-pr-reviews"),
);
for (const phrase of [
	"pull request author",
	"flow-reviewing-prs",
	"fetch and compare",
	"source class",
	"already addressed",
	"obsolete",
	"factual claim",
	"judgment call",
	"disproved",
	"needs clarification",
	"first gate",
	"second gate",
	"flow-tdd",
	"thread identifier",
	"consolidated comment",
	"re-request",
	"moved head",
	"unlocatable",
	"never retry blindly",
	"journal-update",
])
	check(`receiving skill contains ${phrase}`, has(skill, phrase));
check(
	"receiving skill never resets the author's branch",
	!has(skill, "reset --hard"),
);
check(
	"receiving skill hard-codes no model",
	!/(openai-codex|gpt-\d|opus|sonnet|haiku|minimax|qwen)/i.test(skill),
);

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
