/**
 * ai-stack — normalize-tool-args extension (pi tool-call carriage-return
 * stripper)
 *
 * Problem: glm-5.3-flash (ollama-cloud) intermittently emits carriage-return
 * bytes inside tool-call string arguments. pi passes tool arguments through
 * unnormalized. Two observed failures on 2026-08-29 in the residuum epic:
 *
 * - `\r` interleaved into prose written through edit/bash arguments corrupted
 *   ledger files (`\n\r\r\n` sequences rendered as stray blank lines; a later
 *   session spent a work unit repairing them).
 * - An ask_user_question call whose options carried command-flag strings was
 *   saturated with `\r` (`"m\r3\r-quests"`, `"claude\r \r-\r-bg\r"`); the
 *   widget rendered but could not be answered ("(no input)").
 *
 * Policy: remove ALL `\r` bytes from every string value in a tool call's
 * arguments — CRLF becomes LF, a lone CR is deleted. A CRLF-preserving rule
 * (strip `\r` only when not immediately followed by `\n`) was considered and
 * rejected: the observed glitch includes `\r\r\n`, which such a rule turns
 * into `\n\r\n` — exactly the blank-line damage seen in the field. Stripping
 * unconditionally instead collapses `\r\r\n` to `\n\n`, which is inert.
 *
 * Trade-off, accepted: a deliberately CRLF-encoded file written through the
 * `write` tool loses its CRs, because the string argument is normalized
 * before the tool runs. This environment is POSIX-only, so that trade-off
 * costs nothing in practice; a `printf '\r'` escape in a bash command is two
 * ordinary characters (backslash, r) and is unaffected — only an actual CR
 * byte inside a string argument is touched. The same applies to the `edit`
 * tool one symptom over: tool results are untouched, so a model editing a
 * genuinely CRLF file echoes real CR bytes into `oldText`, this strips them,
 * and the edit fails to match — a loud failure rather than a silent
 * conversion.
 *
 * Cut: no per-model or per-provider gating (CR in tool arguments has no
 * legitimate use here); no UI surface; tool *results* and assistant text are
 * not touched, arguments only.
 *
 * harness-bound: guards a glm-5.3-flash / ollama-cloud artifact that only
 * pi routes to in this setup, through pi's tool_call extension event; the
 * claude tier's hooks are shell scripts and cannot load a TypeScript module.
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

/**
 * Recursively walks objects and arrays, replacing every `\r` in every string
 * value with "". Mutates containers (object properties, array elements) in
 * place — a bare string argument cannot be mutated in place by a caller, so
 * this function only rewrites strings reachable as a property or element of
 * something else. Non-string, non-container leaves (numbers, booleans, null,
 * undefined) are left untouched. Returns the number of strings changed.
 *
 * Recursion is unbounded and a throw here blocks the tool (pi treats
 * tool_call errors as fail-safe blocks); both are acceptable because tool
 * arguments are JSON-decoded values — acyclic and of bounded depth.
 */
export function stripCarriageReturns(value: unknown): number {
	let count = 0;

	function walk(container: Record<PropertyKey, unknown>): void {
		for (const key of Object.keys(container)) {
			const v = container[key];
			if (typeof v === "string") {
				if (v.includes("\r")) {
					container[key] = v.replace(/\r/g, "");
					count++;
				}
			} else if (v !== null && typeof v === "object") {
				walk(v as Record<PropertyKey, unknown>);
			}
		}
	}

	if (value !== null && typeof value === "object") {
		walk(value as Record<PropertyKey, unknown>);
	}

	return count;
}

export default function (pi: ExtensionAPI) {
	pi.on("tool_call", (event) => {
		stripCarriageReturns(event.input);
	});
}
