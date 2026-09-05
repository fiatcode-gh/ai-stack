// Structural contracts for flow-reviewing-prs and its concise references.
// Dependency-free. Run: node tests/flow-reviewing-prs.test.mjs
// tier: shared
import { existsSync, readFileSync } from "node:fs";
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

const lensesPath = path.join(
	skillsDir,
	"flow-reviewing-prs/references/review-lenses.md",
);
const lenses = load(lensesPath);

const forgePath = path.join(
	skillsDir,
	"flow-reviewing-prs/references/forge-operations.md",
);
const forge = load(forgePath);

const authPath = path.join(
	skillsDir,
	"flow-reviewing-prs/references/forge-auth.md",
);
const forgeAuth = load(authPath);

const skillPath = path.join(skillsDir, "flow-reviewing-prs/SKILL.md");
const usingPath = path.join(skillsDir, "flow-using-skills/SKILL.md");
const skill = load(skillPath);
const usingSkills = load(usingPath);

check("review lenses reference exists", lenses.length > 0);
for (const heading of [
	"Shared contract",
	"Applicability",
	"Correctness (COR) — always",
	"Tests and contracts (TTC) — conditional",
	"Craft (CRF) — conditional",
])
	check(`lenses include ${heading}`, has(lenses, `## ${heading}`));

// Retired per-lens headings from the pre-consolidation contract.
for (const retired of [
	"General — always",
	"Silent failures",
	"Comments",
	"Types and DDD",
	"Simplicity and clean code",
])
	check(`lenses retire ${retired}`, !has(lenses, `## ${retired}`));

for (const phrase of [
	"Review is read-only",
	"Confidence: 0-100",
	"file:line",
	"new executable code or changed behavior",
	"existing behavioral test",
	"Do not infer test-first chronology",
	"Domain-Driven Design",
	"Never impose DDD",
	"comments explain why",
	"unnecessary inline comments",
	"no rigid line-count threshold",
])
	check(`lenses contain ${phrase}`, has(lenses, phrase));

check("forge operations reference exists", forge.length > 0);
for (const phrase of [
	"github.com",
	"git.fiatcode.dev",
	"gh api user",
	"gh repo view",
	"head_oid=$(jq",
	"author,baseRefName",
	"pr_author=$(jq",
	"refs/pull/$number/head",
	"canonical base-repository ref first",
	'git fetch "$head_clone_url"',
	"head_clone_url",
	"reviewThreads",
	"collect-forgejo-context.sh",
	".head.ref",
	"statuses.json",
	"thread resolution is unknown",
	"REQUEST_REVIEW",
	"recheck every prior finding",
	"git fetch --prune",
	"switch --detach",
	"review worktree is dirty",
	"headRefOid",
	".head.sha",
	"gh pr checks",
	"branch_protections",
	"APPROVE",
	"APPROVED",
	"REQUEST_CHANGES",
	"new_position",
	"start_line",
	"`side`",
	"`position` is deprecated",
	"second head check",
	"never retry blindly",
	"is a main checkout, not a worktree",
	"belongs to another repository",
	// Both directory probes take the absolute flag or the recipe
	// refuses a valid worktree as "belongs to another repository": a
	// plain --git-dir prints .git in a main checkout and an absolute
	// path in a worktree. The backslash continuation splits the line,
	// so this is a fragment of the whitespace-collapsed text.
	"rev-parse --path-format=absolute --git-dir",
	// biome-ignore-start lint/suspicious/noTemplateCurlyInString: shell parameter expansion inside an asserted phrase, not a JS template.
	// The probe resolves the path and refuses a nonexistent one before
	// any git call, so a bad path refuses with its own reason.
	'cd -- "${review_dir:?}" && pwd',
	// Every git use of $review_dir is guarded: run line-by-line an unset
	// variable makes `git -C ""` probe the current directory and exit 0.
	'git -C "${review_dir:?}"',
	// The intermediates too - unset, `test "" != ""` fires the
	// main-checkout refusal for a perfectly valid worktree.
	'"${wt_git:?}"',
	// biome-ignore-end lint/suspicious/noTemplateCurlyInString: end of the shell-phrase block.
	// The reset must not run on a failed switch: unchained, a failed
	// switch leaves the worktree on its branch and the reset moves that
	// branch, while both equality proofs still pass.
	'switch --detach "$review_ref" &&',
	// The session's own worktree is refused by name.
	"is the worktree this session runs in",
])
	check(`forge operations contain ${phrase}`, has(forge, phrase));
check(
	"forge operations do not infer unresolved replies",
	!has(forge, ".resolver == null"),
);
check(
	"forge operations embed no generic Forgejo pager",
	!has(forge, "fetch_forgejo_pages"),
);

check("review skill exists", skill.length > 0);
// Strip the trailing newline before counting, exactly as
// tests/flow-skills.test.mjs does, so both 120-line caps mean the same
// thing: without it a 119-line file measures 120 here.
check(
	"review skill stays within 120 lines",
	skill.replace(/\n$/, "").split("\n").length <= 120,
);
check(
	"review skill frontmatter name matches",
	has(skill, "name: flow-reviewing-prs"),
);
check(
	"review skill description starts with Use when",
	/^---\n[\s\S]*description: Use when/m.test(skill),
);
check(
	"review skill links both references",
	has(skill, "references/review-lenses.md") &&
		has(skill, "references/forge-operations.md"),
);
check(
	"flow-using-skills lists review skill",
	has(usingSkills, "flow-reviewing-prs"),
);
for (const phrase of [
	"existing pull request",
	"forge-status retrieval",
	"exact head",
	"The Correctness lens (COR) always runs",
	"in parallel",
	"model ladder when one is injected",
	"never dispatch above this session's model",
	"stronger model",
	"Agent reports are claims",
	"submitted verdict",
	"thread resolution is unknown",
	"force-push",
	"Future follow-ups",
	"failing required check",
	"request changes",
	"explicit approval",
	"head moved",
	"authentication",
	"pre-publication",
	"journal-update",
])
	check(`review skill contains ${phrase}`, has(skill, phrase));
check(
	"review skill hard-codes no model",
	!/(openai-codex|gpt-\d|opus|sonnet|haiku|minimax|qwen)/i.test(skill),
);

check("forge auth reference exists", forgeAuth.length > 0);
for (const phrase of [
	"github.com",
	"git.fiatcode.dev",
	"gh auth status",
	"gh api user",
	"tea login list --output json",
	"tea api /user",
	"never read, print, or copy a token",
])
	check(`forge auth contains ${phrase}`, has(forgeAuth, phrase));
check(
	"forge operations link the shared auth reference",
	has(forge, "forge-auth.md"),
);
check(
	"forge operations no longer inline the credential rule",
	!has(forge, "gh auth status"),
);

check(
	"review skill points retrieval at the receiving skill",
	has(skill, "flow-receiving-pr-reviews"),
);

// Field-trial findings, 2026-08-24 (PRs 477 and 478).
for (const phrase of [
	"exit code alone cannot decide",
	"leaves the output file empty",
])
	check(`forge operations contain ${phrase}`, has(forge, phrase));
for (const phrase of [
	"three independent `Critical` or `Important` findings",
	"never blocks the finished review",
	// Step 1.2 states the recipe's order: verification comes first.
	"verify it, then fetch with pruning",
	// Lost in an earlier re-wrap.
	"report what cleanup fails to remove",
])
	check(`review skill contains ${phrase}`, has(skill, phrase));

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
