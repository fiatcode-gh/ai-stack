/**
 * ai-stack — shared weft AI-memory slicing (harness-neutral).
 *
 * Single source of truth for the scope-aware slice that every harness adapter
 * applies to ${WEFT_GRAPH}/pages/AI Memory.md: always the page intro + the
 * "## Global" section, plus the one "## [[Project]]" section matching the
 * current project. Other projects load on demand via the recall-memory skill.
 *
 * Consumers: pi/extensions/ai-memory.ts (pi), opencode/plugin/ai-memory.ts
 * (OpenCode). Claude Code has its own awk implementation of the same contract
 * in hooks/load-ai-memory.sh — keep the two in step.
 *
 * Dependency-free and side-effect-free at import: no I/O happens until a
 * function is called, so tests can drive it with fixtures.
 */
import * as fs from "node:fs";
import * as path from "node:path";

/** Header the injected block always carries — identical across harnesses. */
export const MEMORY_HEADER =
	"# Stored AI memory (from the weft AI memory hub — recall-memory skill for depth)";

/** Lowercase, alphanumerics only — so "fruit-tracker" ⇔ "Fruit Tracker". */
function norm(s: string): string {
	return s.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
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
		const common = path.resolve(gitdir, fs.readFileSync(commondir, "utf8").trim());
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

/** Hub path for the given env, or null when $WEFT_GRAPH is unset. */
export function hubPath(env: NodeJS.ProcessEnv): string | null {
	const graph = env.WEFT_GRAPH?.trim();
	return graph ? path.join(graph, "pages", "AI Memory.md") : null;
}

/**
 * Slice the hub to the intro + "## Global" section, plus the one
 * "## [[Project]]" section matching `key`. Section headers are bare markdown
 * headings ("## "), with legacy Logseq bulleted headings ("- ## ") still
 * accepted for backward compatibility. The "## Global" section always emits;
 * everything else only on a name match. Mirrors the awk in
 * hooks/load-ai-memory.sh.
 */
export function sliceHubForProject(content: string, key: string): string {
	const nkey = norm(key);
	let emit = true; // page intro (before the first header) always emits
	const out: string[] = [];
	for (const line of content.split("\n")) {
		if (/^(- )?## /.test(line)) {
			const name = line.replace(/^(- )?## /, "").replace(/\[\[|\]\]/g, "");
			emit = /^Global/.test(name) || (nkey !== "" && norm(name) === nkey);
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
export function memoryBlock(env: NodeJS.ProcessEnv, cwd: string): string | null {
	const hub = hubPath(env);
	if (!hub) return null;
	let content: string;
	try {
		content = fs.readFileSync(hub, "utf8");
	} catch {
		return null;
	}
	const sliced = sliceHubForProject(content, projectKey(cwd, env));
	return sliced ? `${MEMORY_HEADER}\n\n${sliced}` : null;
}
