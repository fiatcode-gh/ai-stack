/**
 * ai-stack — ai-memory extension (pi adapter for the weft AI memory hub)
 *
 * Reads ${WEFT_GRAPH}/pages/AI Memory.md and appends it to the system prompt on
 * every turn, sliced on two flat, independent axes: always the page intro + the
 * "## Global" section, plus the one "## [[Project]]" section matching the current
 * project, plus the one "## Harness: [[Name]]" section matching the harness that
 * is running (this one — see HARNESS below). Other projects' and other harnesses'
 * sections load on demand via the recall-memory skill.
 *
 * IMPORTANT — this file is one of TWO peer implementations of that slicing
 * contract, not the definition of it. The other is the awk in
 * hooks/load-ai-memory.sh, which serves Claude Code and Codex through their
 * session-start adapters. Neither is canonical; they must stay in step, and a
 * change to the slice rules here is incomplete until the awk matches. That
 * obligation covers BOTH axes — project and harness — not just the project one
 * the contract started with. The shell
 * side mirrors this file's *mechanism*, not just its results — see the
 * worktree-vs-submodule note on mainRepoFromGitfile below, which
 * hooks/load-ai-memory.sh reproduces deliberately.
 *
 * The slicing logic lived in lib/ai-memory.ts while pi and an OpenCode plugin
 * both consumed it. OpenCode is retired, so it folded in here alongside its only
 * remaining consumer — matching model-ladder.ts and statusline.ts, which also
 * keep their logic and their extension entry point in one directly-tested file.
 *
 * The exported functions are dependency-free and side-effect-free at import — no
 * I/O happens until one is called, so tests drive them with fixtures. Only the
 * default export touches pi.
 *
 * Idempotent: no-op when $WEFT_GRAPH is unset, the hub is missing, unreadable,
 * or empty (matches the shell hook's "a missing tool must not break the session,
 * only forgo the baseline" contract — applied to any I/O fault, not just absent
 * files).
 *
 * harness-bound: subscribes to pi's before_agent_start event and mutates the
 * system prompt through pi's extension object. The peer implementation for
 * other harnesses is shared/hooks/load-ai-memory.sh.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

/** Header the injected block always carries — identical across harnesses. */
export const MEMORY_HEADER =
	"# Stored AI memory (from the weft AI memory hub — recall-memory skill for depth)";

/** This extension is only ever loaded by pi, so it names itself. */
export const HARNESS = "pi";

/** Lowercase, alphanumerics only — so "fruit-tracker" ⇔ "Fruit Tracker". */
function norm(s: string): string {
	return s.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
}

/**
 * True only for the hub's Global section: the heading name (brackets already
 * stripped by the caller), cut at the first em-dash descriptor, must
 * normalise to exactly "global". So "Global" and
 * "Global — workflow & preferences (…)" match; "Global Fruit" and
 * "Globalization" do not — those leaked under the old ^Global prefix test.
 * Peer: awk isglobal() in shared/hooks/load-ai-memory.sh.
 */
function isGlobalSection(name: string): boolean {
	return norm(name.split("—")[0]) === "global";
}

/**
 * Main-repository name for a `.git` *file*, or null when that file does not
 * describe a linked worktree.
 *
 * `git worktree add` writes an absolute `gitdir:` whose target holds a
 * `commondir` file pointing back at the main repo's .git; a submodule writes a
 * *relative* `gitdir:` and no `commondir`. Hence both `path.resolve` (to accept
 * either form) and the `commondir` test (to tell the two apart): a worktree
 * must report the parent project so it keeps that project's memory, while a
 * submodule is a different project and keeps its own name.
 *
 * Every failure path returns null so the caller degrades to the directory
 * basename. A malformed gitfile must never break session start.
 */
function mainRepoFromGitfile(dir: string, marker: string): string | null {
	try {
		const m = /^gitdir:\s*(.+?)\s*$/m.exec(fs.readFileSync(marker, "utf8"));
		if (!m) return null;
		const gitdir = path.resolve(dir, m[1]);
		const commondir = path.join(gitdir, "commondir");
		if (!fs.existsSync(commondir)) return null; // submodule, not a worktree
		const common = path.resolve(
			gitdir,
			fs.readFileSync(commondir, "utf8").trim(),
		);
		// ".../<repo>/.git" -> "<repo>"; a bare "<repo>.git" -> "<repo>".
		return path.basename(common) === ".git"
			? path.basename(path.dirname(common))
			: path.basename(common).replace(/\.git$/, "");
	} catch {
		return null;
	}
}

/**
 * Directory name of the nearest ancestor repo, or "". A linked worktree
 * resolves to its main repository (see mainRepoFromGitfile); everything else,
 * submodules included, reports its own directory name.
 */
function gitRepoName(startDir: string): string {
	let dir = startDir;
	for (;;) {
		const marker = path.join(dir, ".git");
		let stat: fs.Stats | null;
		try {
			stat = fs.statSync(marker);
		} catch {
			stat = null;
		}
		if (stat) {
			if (stat.isDirectory()) return path.basename(dir);
			return mainRepoFromGitfile(dir, marker) ?? path.basename(dir);
		}
		const parent = path.dirname(dir);
		if (parent === dir) return "";
		dir = parent;
	}
}

/**
 * Project key: $WEFT_PROJECT wins, else the git repo dir name (a linked
 * worktree resolves to its main repo), else "".
 */
export function projectKey(cwd: string, env: NodeJS.ProcessEnv): string {
	return env.WEFT_PROJECT?.trim() || gitRepoName(cwd);
}

/**
 * Hub path for the given env, or null when $WEFT_GRAPH is unset. Internal:
 * memoryBlock is the only caller, and callers outside this file want the block,
 * not the path.
 */
function hubPath(env: NodeJS.ProcessEnv): string | null {
	const graph = env.WEFT_GRAPH?.trim();
	return graph ? path.join(graph, "pages", "AI Memory.md") : null;
}

/**
 * Slice the hub to the intro + "## Global" section, plus the one
 * "## [[Project]]" section matching `projectKey`, plus the one
 * "## Harness: [[Name]]" section matching `harnessKey`. Section headers are
 * bare markdown headings ("## "), with legacy Logseq bulleted headings
 * ("- ## ") still accepted for backward compatibility. The Global section
 * (heading name, cut at the first em-dash descriptor, normalising to exactly
 * "global") always emits; the other two only on a name match.
 *
 * The three scopes are flat and independent — there is no project-by-harness
 * intersection.
 *
 * A harness section is matched as "harness" + norm(key), so a project
 * directory named "claude" can never pull "## Harness: [[Claude]]": the two
 * normalise to "claude" and "harnessclaude" respectively. That is why the
 * prefix is part of the format rather than decoration, and why no explicit
 * collision check is needed.
 *
 * Both keys are guarded on their NORMALISED form, not their raw one. norm()
 * strips whitespace along with every other non-alphanumeric, so a blank or
 * whitespace-only key normalises to "" and matches nothing. A raw != ""
 * test would let a whitespace-only harness key through to match a section
 * named "## Harness:".
 *
 * Mirrors the awk in shared/hooks/load-ai-memory.sh.
 */
export function sliceHub(
	content: string,
	projectKey: string,
	harnessKey: string,
): string {
	const nkey = norm(projectKey);
	const nharness = norm(harnessKey);
	let emit = true; // page intro (before the first header) always emits
	const out: string[] = [];
	for (const line of content.split("\n")) {
		if (/^(- )?## /.test(line)) {
			const name = line.replace(/^(- )?## /, "").replace(/\[\[|\]\]/g, "");
			const nname = norm(name);
			emit =
				isGlobalSection(name) ||
				(nkey !== "" && nname === nkey) ||
				(nharness !== "" && nname === `harness${nharness}`);
		}
		if (emit) out.push(line);
	}
	return out.join("\n").trim();
}

/**
 * The full injectable block — header plus the project-scoped slice — or null
 * when there is nothing to inject. Null covers every degraded path: $WEFT_GRAPH
 * unset, hub absent, unreadable, or empty after slicing. A missing graph must
 * forgo the baseline, never break the session.
 */
export function memoryBlock(
	env: NodeJS.ProcessEnv,
	cwd: string,
	harness: string,
): string | null {
	const hub = hubPath(env);
	if (!hub) return null;
	let content: string;
	try {
		content = fs.readFileSync(hub, "utf8");
	} catch {
		return null;
	}
	const sliced = sliceHub(content, projectKey(cwd, env), harness);
	return sliced ? `${MEMORY_HEADER}\n\n${sliced}` : null;
}

export default function (pi: ExtensionAPI) {
	pi.on("before_agent_start", async (event) => {
		const block = memoryBlock(process.env, process.cwd(), HARNESS);
		if (!block) return;
		return { systemPrompt: `${event.systemPrompt}\n\n${block}\n` };
	});
}
