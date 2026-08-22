// Keeps thinking blocks skimmable while they stream, then trims them down to a
// tail once the message is done, so scrolling back through the session thread is
// short without losing where the reasoning landed.
//
// pi ships one binary switch (ctrl+t / `hideThinkingBlock`): thinking is either
// fully visible or replaced by a static label, live and past alike. This splits
// that along the axis that actually matters — a block being written is worth
// reading, a block already written is worth its conclusion — using pi's public
// markdown transformer hook, so no pi internals are patched.
//
// While streaming: the last TAIL_LINES visual lines under a header naming how
// many are hidden. The height stays fixed, so the conversation above stays on
// screen and the newest thinking is always the last thing drawn.
//
// Once finished (and for restored history): a total, a truncation cue naming the
// key that expands it, the same tail, then how long the thinking took:
//
//     ▸ Thinking · 42 lines
//     ... 32 earlier lines hidden, alt+t to expand
//     <the last 10 lines>
//
//     Took 12.3s
//
// A block that already fits the window is left alone, with only the duration
// added. alt+t expands everything, alt+t again re-folds it.
//
// Display-only. pi applies transformers at render time, so the session file and
// the model's context keep the full thinking text.
//
// harness-bound: rewrites thinking-block rendering through pi's
// message-render extension point, replacing pi's single binary
// hideThinkingBlock switch.
import type {
	ExtensionAPI,
	ExtensionContext,
	MarkdownTransformContext,
} from "@earendil-works/pi-coding-agent";

/**
 * Visual lines of a thinking block left visible — the streaming window, and the
 * tail a finished block keeps. A block at or under this length is untouched.
 */
export const TAIL_LINES = 10;

/** The key the truncation cue tells the reader about. */
const EXPAND_KEY = "alt+t";

/** Shape, not hue: thinking text is already dim italic, so the fold marker has
 * to survive greyscale. */
const FOLD_MARKER = "▸";

/**
 * Stand-in for a blank window line. Markdown collapses a run of blank lines
 * into one and drops a leading one, so a real blank line makes the window
 * render shorter than the number of lines it was given — the height then moves
 * by one as blanks roll through, which reads as the window twitching.
 * A non-breaking space is not blank to the parser, so it costs exactly one
 * rendered line.
 *
 * Built from its code point on purpose. A literal non-breaking space is
 * invisible in an editor and silently degrades to a plain space, which restores
 * the bug — that happened once while writing this.
 */
const BLANK_STAND_IN = String.fromCharCode(0xa0);

/**
 * Leading markup that would turn a window line into a different kind of block
 * (list, heading, quote, fence, table, rule, HTML) and so change its rendered
 * height. Escaped rather than removed: pi normalizes backslash escapes away, so
 * the reader still sees the original characters.
 */
const BLOCK_MARKUP =
	/^(?:[-*+]\s|#{1,6}\s|>|`{3,}|~{3,}|\||<|-{2,}$|={2,}$|_{2,}$)/;

/**
 * Ordered lists need the escape on the delimiter (`1\. `) rather than in front.
 * A markdown escape only applies to punctuation, so a leading backslash before a
 * digit is not an escape at all — it renders as a visible backslash.
 */
const ORDERED_LIST_MARKUP = /^(\d+)([.)])(\s)/;

/** Indent that stays prose. Four spaces would become an indented code block. */
const MAX_INDENT = 3;

export interface ThinkingCollapseState {
	expanded: boolean;
	/** Thinking-run digest to measured thinking time. See createThinkingTimer. */
	durations?: Map<string, number>;
}

function pluralLines(count: number): string {
	return count === 1 ? "1 line" : `${count} lines`;
}

/** First line of a folded, finished block: what it is and how long it ran. */
export function formatCollapsedLabel(totalLines: number): string {
	return `${FOLD_MARKER} Thinking · ${pluralLines(totalLines)}`;
}

/** Header above the rolling tail of a streaming block. */
export function formatHiddenHeader(hiddenLines: number): string {
	return `${FOLD_MARKER} Thinking · ${pluralLines(hiddenLines)} hidden`;
}

/**
 * Truncation cue for a finished block, sitting directly above the tail it
 * truncates so the elision is visible where it happens.
 */
export function formatTruncationCue(hiddenLines: number): string {
	const lines = hiddenLines === 1 ? "line" : "lines";
	return `... ${hiddenLines} earlier ${lines} hidden, ${EXPAND_KEY} to expand`;
}

/**
 * How long the thinking streamed. Seconds carry one decimal, which is the
 * resolution the number is worth; past a minute the minutes are split out so the
 * line stays readable.
 */
export function formatDuration(milliseconds: number): string {
	const seconds = Math.max(0, milliseconds) / 1000;
	if (seconds < 60) return `Took ${seconds.toFixed(1)}s`;
	const minutes = Math.floor(seconds / 60);
	return `Took ${minutes}m ${(seconds - minutes * 60).toFixed(1)}s`;
}

/**
 * Wraps text the way the terminal will, so line counts measure scroll cost
 * rather than source structure. One long paragraph is a single source line but
 * forty lines of scrolling, and the label has to say forty.
 *
 * Greedy word wrap at `width`, hard-splitting any single token longer than the
 * width. pi hands the transformer the same width it renders at, so slicing here
 * survives the re-render intact.
 */
export function wrapToVisualLines(text: string, width: number): string[] {
	if (!Number.isFinite(width) || width <= 0) return text.split("\n");
	const wrapped: string[] = [];
	for (const source of text.split("\n")) {
		if (source.length <= width) {
			wrapped.push(source);
			continue;
		}
		let line = "";
		for (const word of source.split(" ")) {
			if (line === "") {
				line = word;
			} else if (line.length + 1 + word.length <= width) {
				line += ` ${word}`;
				continue;
			} else {
				wrapped.push(line);
				line = word;
			}
			while (line.length > width) {
				wrapped.push(line.slice(0, width));
				line = line.slice(width);
			}
		}
		wrapped.push(line);
	}
	return wrapped;
}

/** Visual line count of `text` at `width`. */
export function estimateVisualLines(text: string, width: number): number {
	return wrapToVisualLines(text, width).length;
}

/**
 * Makes one window line cost exactly one rendered line, so the rolling window
 * keeps a fixed height while it streams.
 *
 * The window is a slice of prose, not a document: it can start mid-list, open a
 * code fence it never closes, or land on a blank line. Each of those changes the
 * block structure markdown infers, and every structure change moves the height.
 * Tabs are expanded the way pi expands them, so the width measured here is the
 * width rendered.
 */
export function sanitizeWindowLine(line: string): string {
	const expanded = line.replaceAll("\t", "   ");
	if (expanded.trim() === "") return BLANK_STAND_IN;
	const body = expanded.replace(/^\s+/, "");
	const indent = " ".repeat(
		Math.min(expanded.length - body.length, MAX_INDENT),
	);
	if (ORDERED_LIST_MARKUP.test(body)) {
		return `${indent}${body.replace(ORDERED_LIST_MARKUP, "$1\\$2$3")}`;
	}
	return BLOCK_MARKUP.test(body) ? `${indent}\\${body}` : `${indent}${body}`;
}

/**
 * Digest of a thinking run's text, used to carry a measured duration from the
 * stream to the renderer. The transformer is handed text and nothing else — no
 * message, no id — so the text itself has to be the key. FNV-1a with the length
 * mixed in keeps the map's cost flat instead of holding every block twice.
 */
export function thinkingKey(text: string): string {
	let hash = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) {
		hash ^= text.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return `${text.length}:${(hash >>> 0).toString(36)}`;
}

/**
 * The thinking text of each run in a message, exactly as pi will hand it to the
 * transformer: consecutive thinking parts, trimmed, empties dropped, joined by a
 * blank line (assistant-message.js groups adjacent thinking blocks into one
 * Markdown section). Anything else in the content closes the run.
 */
export function thinkingRunTexts(message: unknown): string[] {
	const content = (message as { content?: unknown } | undefined)?.content;
	if (!Array.isArray(content)) return [];
	const runs: string[] = [];
	let current: string[] = [];
	for (const part of content) {
		const isThinking =
			part !== null &&
			typeof part === "object" &&
			(part as { type?: unknown }).type === "thinking";
		if (isThinking) {
			const thinking = (part as { thinking?: unknown }).thinking;
			const text = typeof thinking === "string" ? thinking.trim() : "";
			if (text) current.push(text);
			continue;
		}
		if (current.length > 0) {
			runs.push(current.join("\n\n"));
			current = [];
		}
	}
	if (current.length > 0) runs.push(current.join("\n\n"));
	return runs;
}

/**
 * Measures how long each thinking run streamed, since pi renders no timing of
 * its own anywhere in the TUI.
 *
 * A contiguous sequence of `thinking_delta` events is one span; any other delta
 * closes it, as does the end of the message. That measures the thinking stream
 * itself — not the wait before the first token, which is prefill and queue time
 * rather than thinking.
 *
 * On finish, spans are matched to runs in order. A count mismatch stores
 * nothing: no duration reads better than a wrong one.
 */
export function createThinkingTimer(now: () => number = Date.now) {
	const durations = new Map<string, number>();
	let spans: number[] = [];
	let open: { start: number; last: number } | undefined;

	function closeSpan(): void {
		if (!open) return;
		spans.push(Math.max(0, open.last - open.start));
		open = undefined;
	}

	return {
		durations,
		startMessage(): void {
			spans = [];
			open = undefined;
		},
		onDelta(type: string | undefined): void {
			if (type !== "thinking_delta") {
				closeSpan();
				return;
			}
			const at = now();
			if (open) open.last = at;
			else open = { start: at, last: at };
		},
		finishMessage(message: unknown): void {
			closeSpan();
			const runs = thinkingRunTexts(message);
			if (runs.length === spans.length) {
				runs.forEach((text, index) => {
					durations.set(thinkingKey(text), spans[index]);
				});
			} else if (runs.length === 1 && spans.length > 1) {
				// One rendered section, several interrupted spans: the total is
				// still the honest answer for that section.
				durations.set(
					thinkingKey(runs[0]),
					spans.reduce((total, span) => total + span, 0),
				);
			}
			spans = [];
		},
	};
}

/** The transformer body, kept pure so the fold rules are testable. */
export function transformThinking(
	markdown: string,
	context: MarkdownTransformContext,
	state: ThinkingCollapseState,
): string {
	if (context.messageType !== "assistant-thinking") return markdown;

	// One column is reserved: an escaped line is one character longer, and a line
	// that outgrows the width would wrap into two and move the height.
	const usableWidth = Math.max(1, context.availableWidth - 1);

	if (context.isStreaming) {
		if (state.expanded) return markdown;
		const lines = wrapToVisualLines(markdown, usableWidth);
		if (lines.length <= TAIL_LINES) return markdown;
		// Blank line after the header: a single newline is a soft break, which
		// would glue the header onto the first tail line as one paragraph.
		return `${formatHiddenHeader(lines.length - TAIL_LINES)}\n\n${lines
			.slice(-TAIL_LINES)
			.map(sanitizeWindowLine)
			.join("\n")}`;
	}

	const duration = state.durations?.get(thinkingKey(markdown));
	const withDuration = (body: string) =>
		duration === undefined ? body : `${body}\n\n${formatDuration(duration)}`;

	if (state.expanded) return withDuration(markdown);

	const lines = wrapToVisualLines(markdown, usableWidth);
	if (lines.length <= TAIL_LINES) return withDuration(markdown);
	return withDuration(
		[
			formatCollapsedLabel(lines.length),
			formatTruncationCue(lines.length - TAIL_LINES),
			...lines.slice(-TAIL_LINES).map(sanitizeWindowLine),
		].join("\n"),
	);
}

export default function thinkingCollapseExtension(pi: ExtensionAPI) {
	const timer = createThinkingTimer();
	// Per process, not persisted: every session should start folded, which is
	// the whole point of the extension.
	const state: ThinkingCollapseState = {
		expanded: false,
		durations: timer.durations,
	};

	pi.registerMarkdownTransformer((markdown, context) =>
		transformThinking(markdown, context, state),
	);

	// Repaint lever. pi's Markdown component caches rendered lines by
	// (text, width), so a change the transformer would make differently is not
	// picked up on its own. setHiddenThinkingLabel() is the one public API that
	// walks every assistant message component and rebuilds its content, which
	// re-runs this transformer. Called with no argument so pi keeps its own
	// default label — this extension does not own the hidden-thinking label, it
	// only needs the rebuild.
	const repaint = (ctx: ExtensionContext) => ctx.ui.setHiddenThinkingLabel();

	pi.on("message_start", (event) => {
		if (event.message?.role === "assistant") timer.startMessage();
	});

	pi.on("message_update", (event) => {
		timer.onDelta(event.assistantMessageEvent?.type);
	});

	pi.on("message_end", (event, ctx) => {
		if (event.message?.role !== "assistant") return;
		timer.finishMessage(event.message);
		// The duration is only known now, and the finished block may already be
		// rendered and cached without it. Rebuild so the line appears.
		repaint(ctx);
	});

	pi.registerShortcut(EXPAND_KEY, {
		description: "Expand or collapse assistant thinking",
		handler: (ctx: ExtensionContext) => {
			state.expanded = !state.expanded;
			repaint(ctx);
			ctx.ui.notify(
				`Thinking: ${state.expanded ? "expanded" : "collapsed"}`,
				"info",
			);
		},
	});
}
