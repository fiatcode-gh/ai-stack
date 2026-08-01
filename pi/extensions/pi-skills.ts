// Registers both skill trees ai-stack owns — the slim pi-* workflow set
// (pi/skills/) and the harness-agnostic shared skills (shared/skills/) — and
// injects the pi-using-skills bootstrap at session start and after compaction.
// Registering here replaces the retired ~/.agents/skills/ symlink farm: that
// path was the Agent Skills standard location shared with Codex and OpenCode,
// and once both were dropped it was a single-consumer indirection that also had
// to be re-linked by hand whenever shared/skills/ gained a directory.
// Modeled on obra/superpowers' .pi extension, simplified.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const BOOTSTRAP_MARKER = "pi-using-skills bootstrap";

const extensionDir = dirname(fileURLToPath(import.meta.url));
export const skillsDir = resolve(extensionDir, "../skills");
export const sharedSkillsDir = resolve(extensionDir, "../../shared/skills");
const bootstrapSkillPath = resolve(skillsDir, "pi-using-skills", "SKILL.md");

let cachedBootstrap: string | null | undefined;

export function stripFrontmatter(content: string): string {
  const match = content.match(/^---\n[\s\S]*?\n---\n([\s\S]*)$/);
  return (match ? match[1] : content).trim();
}

export function getBootstrapContent(): string | null {
  if (cachedBootstrap !== undefined) return cachedBootstrap;
  try {
    // Substitute the placeholder with the real directory. Two registered trees
    // sit side by side (pi/skills/ and shared/skills/), so a bootstrap that
    // merely points at "its" directory gets resolved to the wrong one.
    const body = stripFrontmatter(
      readFileSync(bootstrapSkillPath, "utf8"),
    ).replaceAll("<skills-dir>", skillsDir);
    cachedBootstrap = `<EXTREMELY_IMPORTANT>
${BOOTSTRAP_MARKER}

The pi-using-skills skill is loaded below. Follow it now. Do not load
pi-using-skills again.

${body}

Skills directory: ${skillsDir}
</EXTREMELY_IMPORTANT>`;
  } catch {
    cachedBootstrap = null;
  }
  return cachedBootstrap;
}

function messageContainsBootstrap(message: unknown): boolean {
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

export default function piSkillsExtension(pi: ExtensionAPI) {
  let injectBootstrap = true;

  pi.on("resources_discover", async () => ({
    skillPaths: [skillsDir, sharedSkillsDir],
  }));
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
