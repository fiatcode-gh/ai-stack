/**
 * ai-stack — pi-bootstrap extension
 *
 * Mirrors the mechanism of upstream superpowers' `.pi/extensions/superpowers.ts`:
 * auto-injects a bootstrap message on session_start and session_compact, wrapped
 * in <EXTREMELY_IMPORTANT> markers, so the model always consults the pi-* skills
 * before responding.
 *
 * The upstream's superpowers.ts loads the using-superpowers skill body as the
 * bootstrap. We don't have a using-superpowers equivalent (we explicitly retired
 * the .claude/projects/ memory pattern it would re-introduce), so the bootstrap
 * content is a separate markdown file: `_bootstrap.md` in this directory.
 * Edit that file to change the injected content; the extension code doesn't need
 * to change.
 *
 * Unlike upstream's superpowers.ts, this extension does NOT register skill
 * paths via `resources_discover`. Skill discovery is owned entirely by
 * `settings.json#skills[]` (which lists `pi/skills`), so this extension stays
 * single-purpose: injecting the bootstrap message. Do not re-add a
 * `resources_discover` handler here — it would just duplicate a path pi already
 * dedupes, and split registration across two files.
 *
 * Lifecycle: "armed" means "inject at the next context event, then disarm until
 * re-armed." We arm at every session boundary AND at the start of every agent run
 * (before_agent_start), and inject at most once per arm. Arming on before_agent_start
 * is what makes this robust: a new session started inside an already-running pi
 * process re-arms on its first run, so it can't be stranded by a stale flag. (The
 * earlier design disarmed on agent_end and only re-armed on session_start, which does
 * not reliably re-fire for an in-process restart — that stranded a run so the workflow
 * skills never loaded. See FIELD-TEST-REPORT-H run 3.)
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const EXTREMELY_IMPORTANT_MARKER = "<EXTREMELY_IMPORTANT>";
const BOOTSTRAP_MARKER = "ai-stack:pi-bootstrap for pi-* workflow skills";

const extensionDir = dirname(fileURLToPath(import.meta.url));
const bootstrapPath = resolve(extensionDir, "_bootstrap.md");

let cachedBootstrap: string | null | undefined;

export default function piBootstrapExtension(pi: ExtensionAPI) {
	let armed = true;

	const arm = async () => {
		armed = true;
	};

	pi.on("session_start", arm);
	pi.on("session_compact", arm);
	pi.on("before_agent_start", arm);

	pi.on("context", async (event) => {
		if (!armed) return;
		if (event.messages.some(messageContainsBootstrap)) return;

		const bootstrap = getBootstrapContent();
		if (!bootstrap) return;

		armed = false;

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

function getBootstrapContent(): string | null {
	if (cachedBootstrap !== undefined) return cachedBootstrap;

	try {
		const raw = readFileSync(bootstrapPath, "utf8").trim();
		cachedBootstrap = `${EXTREMELY_IMPORTANT_MARKER}
${BOOTSTRAP_MARKER}

${raw}
</EXTREMELY_IMPORTANT>`;
		return cachedBootstrap;
	} catch {
		cachedBootstrap = null;
		return null;
	}
}

function messageContainsBootstrap(message: unknown): boolean {
	const content = (message as { content?: unknown }).content;
	if (typeof content === "string") return content.includes(BOOTSTRAP_MARKER);
	if (!Array.isArray(content)) return false;
	return content.some((part) => {
		return (
			part &&
			typeof part === "object" &&
			(part as { type?: unknown }).type === "text" &&
			typeof (part as { text?: unknown }).text === "string" &&
			(part as { text: string }).text.includes(BOOTSTRAP_MARKER)
		);
	});
}

function firstNonCompactionSummaryIndex(messages: unknown[]): number {
	let index = 0;
	while ((messages[index] as { role?: unknown } | undefined)?.role === "compactionSummary") {
		index += 1;
	}
	return index;
}