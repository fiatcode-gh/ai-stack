// Injects the flow-using-skills bootstrap at session start and after
// compaction. The flow-* workflow set and the harness-agnostic shared
// skills live together in shared/skills/, registered through pi's native
// settings.json `skills` array (see pi/settings.example.json) — so no
// extension code registers them, and a broken extension costs only the
// bootstrap, not the skills.
// Modeled on obra/superpowers' .pi extension, simplified.
//
// harness-bound: registers on pi's session-start and post-compaction
// extension events. Claude Code's peer is the flow plugin's SessionStart
// hook (claude/hooks/flow-session-start.sh), held byte-identical by
// tests/flow-bootstrap-parity.test.mjs. omp ([[oh-my-pi]]) shares this file
// through the symlink omp/extensions/flow-skills.ts: its event surface is
// API-identical to pi's, the type-only import never resolves at runtime
// (transpilers erase it), and both extension dirs sit at the same
// <tenant>/extensions depth, so ../../shared/skills resolves identically
// whichever path imports the file.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const BOOTSTRAP_MARKER = "flow-using-skills bootstrap";

const extensionDir = dirname(fileURLToPath(import.meta.url));
export const skillsDir = resolve(extensionDir, "../../shared/skills");
const bootstrapSkillPath = resolve(skillsDir, "flow-using-skills", "SKILL.md");

let cachedBootstrap: string | undefined;
let warnedReadFailure = false;

/** Test-only: clears the memoized bootstrap so the next call re-reads. */
export function resetBootstrapCache(): void {
	cachedBootstrap = undefined;
	warnedReadFailure = false;
}

export function stripFrontmatter(content: string): string {
	const match = content.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n([\s\S]*)$/);
	return (match ? match[1] : content).trim();
}

export function getBootstrapContent(
	skillPath: string = bootstrapSkillPath,
): string | null {
	if (cachedBootstrap !== undefined) return cachedBootstrap;
	try {
		// Substitute the placeholder with the real directory. Other skill
		// trees (settings.json roots elsewhere) sit in the same session,
		// so a bootstrap that merely points at "its" directory could be
		// resolved to the wrong one.
		const body = stripFrontmatter(readFileSync(skillPath, "utf8")).replaceAll(
			"<skills-dir>",
			skillsDir,
		);
		cachedBootstrap = `<EXTREMELY_IMPORTANT>
${BOOTSTRAP_MARKER}

The flow-using-skills skill is loaded below. Follow it now. Do not load
flow-using-skills again.

${body}

Skills directory: ${skillsDir}
</EXTREMELY_IMPORTANT>`;
	} catch {
		// Cache only success. A transient failure (mid-`git checkout`) must
		// not disable the bootstrap for the rest of the process — return
		// null for this event and let the next context event retry.
		if (!warnedReadFailure) {
			warnedReadFailure = true;
			console.error(
				`flow-skills: could not read ${skillPath}; retrying on the next context event`,
			);
		}
		return null;
	}
	return cachedBootstrap;
}

function messageContainsBootstrap(message: unknown): boolean {
	if (message == null) return false;
	const content = (message as { content?: unknown }).content;
	if (typeof content === "string") return content.includes(BOOTSTRAP_MARKER);
	if (!Array.isArray(content)) return false;
	return content.some(
		(part) =>
			part &&
			typeof part === "object" &&
			(part as { type?: unknown }).type === "text" &&
			typeof (part as { text?: unknown }).text === "string" &&
			(part as { text: string }).text.includes(BOOTSTRAP_MARKER),
	);
}

function firstNonCompactionSummaryIndex(messages: unknown[]): number {
	let index = 0;
	while (
		(messages[index] as { role?: unknown } | undefined)?.role ===
		"compactionSummary"
	) {
		index += 1;
	}
	return index;
}

export default function flowSkillsExtension(pi: ExtensionAPI) {
	let injectBootstrap = true;

	pi.on("session_start", async () => {
		injectBootstrap = true;
	});
	pi.on("session_compact", async () => {
		injectBootstrap = true;
	});
	pi.on("agent_end", async () => {
		injectBootstrap = false;
	});

	pi.on("context", async (event) => {
		if (!injectBootstrap) return;
		if (event.messages.some(messageContainsBootstrap)) return;
		const bootstrap = getBootstrapContent();
		if (!bootstrap) return;

		const bootstrapMessage = {
			role: "user" as const,
			content: [{ type: "text" as const, text: bootstrap }],
			timestamp: Date.now(),
		};
		const insertAt = firstNonCompactionSummaryIndex(event.messages);
		return {
			messages: [
				...event.messages.slice(0, insertAt),
				bootstrapMessage,
				...event.messages.slice(insertAt),
			],
		};
	});
}
