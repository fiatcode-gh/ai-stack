// Tests for pi/extensions/thinking-collapse.ts. Dependency-free: Node's native
// TS type-stripping loads the .ts directly (only import type is erased).
// Run: node tests/thinking-collapse.test.mjs
// tier: pi
import thinkingCollapse, {
	createThinkingTimer,
	estimateVisualLines,
	formatCollapsedLabel,
	formatDuration,
	formatHiddenHeader,
	formatTruncationCue,
	sanitizeWindowLine,
	TAIL_LINES,
	thinkingKey,
	thinkingRunTexts,
	transformThinking,
	wrapToVisualLines,
} from "../pi/extensions/thinking-collapse.ts";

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

check("default export is a function", typeof thinkingCollapse === "function");

// --- wrapToVisualLines: the count must reflect scroll cost, not source lines.
check(
	"a short line stays one visual line",
	wrapToVisualLines("hello", 80).length === 1,
);
check(
	"a long line wraps on word boundaries",
	JSON.stringify(wrapToVisualLines("aaa bbb ccc", 7)) ===
		JSON.stringify(["aaa bbb", "ccc"]),
);
check(
	"a single paragraph reports its wrapped cost, not 1",
	estimateVisualLines("word ".repeat(60).trim(), 40) > 5,
);
check(
	"an unbreakable token is hard-split",
	JSON.stringify(wrapToVisualLines("abcdefghij", 4)) ===
		JSON.stringify(["abcd", "efgh", "ij"]),
);
check(
	"blank source lines are preserved",
	JSON.stringify(wrapToVisualLines("a\n\nb", 10)) ===
		JSON.stringify(["a", "", "b"]),
);
check(
	"a non-positive width falls back to source lines",
	wrapToVisualLines("a\nb", 0).length === 2,
);
check(
	"estimateVisualLines agrees with wrapToVisualLines",
	estimateVisualLines("aaa bbb ccc", 7) === 2,
);

// --- Labels carry a shape marker, not just a color: thinking text is already
// dim italic, so the folded state must be readable in greyscale.
check(
	"the collapsed label marks the fold with a shape",
	formatCollapsedLabel(42).startsWith("▸"),
);
check(
	"the collapsed label names the total line count",
	formatCollapsedLabel(42).includes("42 lines"),
);
check(
	"the hidden header names the hidden line count",
	formatHiddenHeader(31).includes("31 lines hidden"),
);
check(
	"the hidden header is singular for one line",
	formatHiddenHeader(1).includes("1 line hidden"),
);

// --- sanitizeWindowLine: one window line must cost exactly one rendered line,
// or the window's height moves as content rolls through it.
const NBSP = String.fromCharCode(0xa0);
check(
	"a blank line becomes a non-breaking space, which markdown cannot collapse",
	sanitizeWindowLine("") === NBSP && sanitizeWindowLine("   ") === NBSP,
);
check(
	"the stand-in is one character, not an escape sequence left as text",
	sanitizeWindowLine("").length === 1,
);
check(
	"plain prose is untouched",
	sanitizeWindowLine("just prose") === "just prose",
);
check(
	"a bullet is escaped, not turned into a list",
	sanitizeWindowLine("- a bullet") === "\\- a bullet",
);
// A markdown escape only applies to punctuation, so a numbered item takes the
// backslash on its delimiter — in front of the digit it would render as a
// visible backslash instead of escaping anything.
check(
	"a numbered item escapes its delimiter",
	sanitizeWindowLine("1. numbered") === "1\\. numbered",
);
check(
	"a parenthesised item escapes its delimiter",
	sanitizeWindowLine("2) paren") === "2\\) paren",
);
check(
	"a heading is escaped",
	sanitizeWindowLine("## heading") === "\\## heading",
);
check("a quote is escaped", sanitizeWindowLine("> quoted") === "\\> quoted");
check("a fence is escaped", sanitizeWindowLine("```js") === "\\```js");
check(
	"a table row is escaped",
	sanitizeWindowLine("| a | b |") === "\\| a | b |",
);
check("a rule is escaped", sanitizeWindowLine("---") === "\\---");
check(
	"an HTML-ish line is escaped",
	sanitizeWindowLine("<thinking>") === "\\<thinking>",
);
check(
	"indentation is clamped below the code-block threshold",
	sanitizeWindowLine("        deep") === "   deep",
);
check(
	"tabs are expanded the way pi expands them",
	sanitizeWindowLine("\tone tab") === "   one tab",
);
check(
	"a hyphen inside a sentence is not markup",
	sanitizeWindowLine("well-formed prose") === "well-formed prose",
);

// --- transformThinking
const collapsed = { expanded: false };
const wide = 80;
const streaming = (markdown, state = collapsed) =>
	transformThinking(
		markdown,
		{
			messageType: "assistant-thinking",
			isStreaming: true,
			availableWidth: wide,
		},
		state,
	);
const finished = (markdown, state = collapsed) =>
	transformThinking(
		markdown,
		{
			messageType: "assistant-thinking",
			isStreaming: false,
			availableWidth: wide,
		},
		state,
	);

const longBlock = Array.from({ length: 14 }, (_, i) => `line ${i + 1}`).join(
	"\n",
);
const shortBlock = "line 1\nline 2";

check(
	"assistant text is left alone",
	transformThinking(
		longBlock,
		{ messageType: "assistant", isStreaming: false, availableWidth: wide },
		collapsed,
	) === longBlock,
);
check(
	"user text is left alone",
	transformThinking(
		longBlock,
		{ messageType: "user", isStreaming: false, availableWidth: wide },
		collapsed,
	) === longBlock,
);

// Streaming: a rolling window so the conversation stays on screen, and so the
// newest thinking is always the last thing rendered.
const rolling = streaming(longBlock);
check(
	"streaming keeps only the tail lines",
	rolling.split("\n").filter((l) => l.startsWith("line ")).length ===
		TAIL_LINES,
);
check("streaming keeps the newest line last", rolling.endsWith("line 14"));
check(
	"streaming drops the oldest line",
	!rolling.includes("line 1\n") && !rolling.includes("line 4\n"),
);
check(
	"streaming reports how many lines are hidden",
	rolling.startsWith(formatHiddenHeader(14 - TAIL_LINES)),
);
check(
	"the header is its own paragraph, not glued to the tail",
	rolling.split("\n")[1] === "",
);
check(
	"streaming leaves a block that already fits",
	streaming(shortBlock) === shortBlock,
);
// The window must hand the renderer exactly TAIL_LINES payload lines whatever
// the content is, including blank lines, or the height moves as they roll past.
const withBlanks = [
	"para one",
	"",
	"- bullet",
	"",
	"",
	"## heading",
	"more prose",
	"",
	"    indented",
	"tail one",
	"tail two",
	"tail three",
	"tail four",
].join("\n");
const blankWindow = streaming(withBlanks);
check(
	"the window payload is always TAIL_LINES lines",
	blankWindow.split("\n").slice(2).length === TAIL_LINES,
);
check(
	"no payload line is blank to markdown",
	blankWindow
		.split("\n")
		.slice(2)
		.every((l) => l.trim() !== "" || l === NBSP),
);

// Finished: a total, a cue naming the key that expands it, then the same tail —
// the conclusion of the reasoning is the part worth keeping on screen.
const folded = finished(longBlock).split("\n");
check(
	"a finished block leads with the total",
	folded[0] === formatCollapsedLabel(14),
);
check(
	"the second line is the truncation cue",
	folded[1] === formatTruncationCue(14 - TAIL_LINES),
);
check("the cue names the expand key", folded[1].includes("alt+t"));
check("a finished block keeps its tail", folded.slice(2).length === TAIL_LINES);
check("the tail ends on the newest line", folded.at(-1) === "line 14");
check(
	"a finished short block is left alone",
	finished(shortBlock) === shortBlock,
);
check(
	"a block that exactly fills the window is left alone",
	finished(
		Array.from({ length: TAIL_LINES }, (_, i) => `l${i}`).join("\n"),
	).includes("l0"),
);
check(
	"no duration line when the block was never timed",
	!finished(longBlock).includes("Took"),
);

// With a measured duration, it trails the block as its own paragraph.
const timed = {
	expanded: false,
	durations: new Map([[thinkingKey(longBlock), 12_340]]),
};
check(
	"a timed finished block ends with the duration",
	finished(longBlock, timed).endsWith("\n\nTook 12.3s"),
);
check(
	"a timed short block keeps its text and gains the duration",
	finished(shortBlock, {
		expanded: false,
		durations: new Map([[thinkingKey(shortBlock), 400]]),
	}) === `${shortBlock}\n\nTook 0.4s`,
);
check(
	"streaming never shows a duration, since it is not known yet",
	!streaming(longBlock, timed).includes("Took"),
);

const expanded = { expanded: true };
check(
	"expanded passes finished blocks through",
	finished(longBlock, expanded) === longBlock,
);
check(
	"expanded passes streaming blocks through",
	streaming(longBlock, expanded) === longBlock,
);
check(
	"expanded keeps the duration",
	finished(longBlock, { expanded: true, durations: timed.durations }) ===
		`${longBlock}\n\nTook 12.3s`,
);

// --- formatDuration
check(
	"sub-minute durations read in seconds",
	formatDuration(1500) === "Took 1.5s",
);
check("a zero span is honest, not hidden", formatDuration(0) === "Took 0.0s");
check(
	"just under a minute stays seconds",
	formatDuration(59_900) === "Took 59.9s",
);
check(
	"past a minute the minutes split out",
	formatDuration(64_200) === "Took 1m 4.2s",
);
check("a negative span cannot print", formatDuration(-5) === "Took 0.0s");

// --- thinkingKey: the transformer is handed text and nothing else, so the text
// has to be the lookup key.
check("the digest is stable", thinkingKey("abc") === thinkingKey("abc"));
check(
	"different text gives a different digest",
	thinkingKey("abc") !== thinkingKey("abd"),
);
check(
	"the digest carries the length",
	thinkingKey("abc").startsWith("3:") && thinkingKey("").startsWith("0:"),
);

// --- thinkingRunTexts must reproduce pi's own grouping, or the duration lands
// under a key the transformer never asks for.
check(
	"adjacent thinking parts join as one run, blank-line separated",
	JSON.stringify(
		thinkingRunTexts({
			content: [
				{ type: "thinking", thinking: " one " },
				{ type: "thinking", thinking: "two" },
			],
		}),
	) === JSON.stringify(["one\n\ntwo"]),
);
check(
	"anything else closes the run",
	JSON.stringify(
		thinkingRunTexts({
			content: [
				{ type: "thinking", thinking: "one" },
				{ type: "toolCall" },
				{ type: "thinking", thinking: "two" },
			],
		}),
	) === JSON.stringify(["one", "two"]),
);
check(
	"an empty thinking part is skipped without splitting the run",
	JSON.stringify(
		thinkingRunTexts({
			content: [
				{ type: "thinking", thinking: "one" },
				{ type: "thinking", thinking: "   " },
				{ type: "thinking", thinking: "two" },
			],
		}),
	) === JSON.stringify(["one\n\ntwo"]),
);
check(
	"a message with no content yields no runs",
	thinkingRunTexts({}).length === 0,
);
check("a null message does not throw", thinkingRunTexts(null).length === 0);

// --- createThinkingTimer
{
	let clock = 0;
	const timer = createThinkingTimer(() => clock);
	timer.startMessage();
	clock = 100;
	timer.onDelta("thinking_delta");
	clock = 900;
	timer.onDelta("thinking_delta");
	clock = 950;
	timer.onDelta("text_delta");
	timer.finishMessage({
		content: [
			{ type: "thinking", thinking: "abc" },
			{ type: "text", text: "hi" },
		],
	});
	check(
		"one run is timed from its first delta to its last",
		timer.durations.get(thinkingKey("abc")) === 800,
	);
}
{
	let clock = 0;
	const timer = createThinkingTimer(() => clock);
	timer.startMessage();
	timer.onDelta("thinking_delta");
	clock = 200;
	timer.onDelta("thinking_delta");
	timer.onDelta("tool_call_delta");
	clock = 500;
	timer.onDelta("thinking_delta");
	clock = 1000;
	timer.onDelta("thinking_delta");
	timer.finishMessage({
		content: [
			{ type: "thinking", thinking: "one" },
			{ type: "toolCall" },
			{ type: "thinking", thinking: "two" },
		],
	});
	check(
		"two runs are timed separately, in order",
		timer.durations.get(thinkingKey("one")) === 200 &&
			timer.durations.get(thinkingKey("two")) === 500,
	);
}
{
	let clock = 0;
	const timer = createThinkingTimer(() => clock);
	timer.startMessage();
	timer.onDelta("thinking_delta");
	clock = 300;
	timer.onDelta("thinking_delta");
	timer.finishMessage({
		content: [
			{ type: "thinking", thinking: "one" },
			{ type: "toolCall" },
			{ type: "thinking", thinking: "two" },
		],
	});
	check(
		"a span/run mismatch stores nothing, since a wrong number is worse than none",
		timer.durations.size === 0,
	);
}
{
	let clock = 0;
	const timer = createThinkingTimer(() => clock);
	timer.startMessage();
	timer.onDelta("thinking_delta");
	clock = 100;
	timer.onDelta("thinking_delta"); // first span: 100ms
	timer.onDelta("text_delta"); // interrupted
	clock = 200;
	timer.onDelta("thinking_delta");
	clock = 500;
	timer.onDelta("thinking_delta"); // second span: 300ms
	timer.finishMessage({ content: [{ type: "thinking", thinking: "solo" }] });
	check(
		"several spans over one rendered run sum to the run's total",
		timer.durations.get(thinkingKey("solo")) === 400,
	);
}
{
	let clock = 0;
	const timer = createThinkingTimer(() => clock);
	timer.startMessage();
	clock = 50;
	timer.onDelta("thinking_delta");
	timer.startMessage();
	timer.finishMessage({ content: [{ type: "thinking", thinking: "abc" }] });
	check(
		"a new message drops the previous message's open span",
		timer.durations.size === 0,
	);
}

// --- Wiring: the transformer, the alt+t toggle, the repaint lever, and the
// timing events that carry a duration from the stream to the renderer.
let transformer;
const shortcuts = {};
const handlers = {};
thinkingCollapse({
	registerMarkdownTransformer: (fn) => {
		transformer = fn;
	},
	registerShortcut: (key, opts) => {
		shortcuts[key] = opts;
	},
	on: (event, fn) => {
		handlers[event] = fn;
	},
});
check("registers a markdown transformer", typeof transformer === "function");
check("binds alt+t", typeof shortcuts["alt+t"]?.handler === "function");
check(
	"the alt+t binding is described",
	typeof shortcuts["alt+t"]?.description === "string",
);
check(
	"subscribes to the message lifecycle for timing",
	typeof handlers.message_start === "function" &&
		typeof handlers.message_update === "function" &&
		typeof handlers.message_end === "function",
);

const thinkingCtx = {
	messageType: "assistant-thinking",
	isStreaming: false,
	availableWidth: wide,
};
check(
	"a session starts collapsed",
	transformer(longBlock, thinkingCtx).startsWith(formatCollapsedLabel(14)),
);

const repaints = [];
const notices = [];
const fakeCtx = {
	ui: {
		setHiddenThinkingLabel: (label) => repaints.push(label),
		notify: (message) => notices.push(message),
	},
};

await shortcuts["alt+t"].handler(fakeCtx);
check(
	"alt+t expands the transcript",
	transformer(longBlock, thinkingCtx) === longBlock,
);
check(
	"alt+t repaints, since Markdown caches by text and width",
	repaints.length === 1,
);
check(
	"alt+t reports the new state",
	notices.some((m) => m.includes("expanded")),
);

await shortcuts["alt+t"].handler(fakeCtx);
check(
	"alt+t collapses again",
	transformer(longBlock, thinkingCtx).startsWith(formatCollapsedLabel(14)),
);
check("the second toggle repaints too", repaints.length === 2);
check(
	"the second toggle reports collapsed",
	notices.some((m) => m.includes("collapsed")),
);

// End to end through the events: a streamed message's thinking picks up its
// duration, and the finished block is repainted so the line actually appears.
await handlers.message_start({ message: { role: "assistant" } });
await handlers.message_update({
	assistantMessageEvent: { type: "thinking_delta" },
});
await handlers.message_update({
	assistantMessageEvent: { type: "thinking_delta" },
});
await handlers.message_update({
	assistantMessageEvent: { type: "text_delta" },
});
const streamedMessage = {
	role: "assistant",
	content: [
		{ type: "thinking", thinking: longBlock },
		{ type: "text", text: "done" },
	],
};
const repaintsBefore = repaints.length;
await handlers.message_end({ message: streamedMessage }, fakeCtx);
check(
	"a streamed block carries a duration afterwards",
	transformer(longBlock, thinkingCtx).includes("Took "),
);
check(
	"message_end repaints, since the finished block may already be cached without it",
	repaints.length === repaintsBefore + 1,
);
check(
	"a user message neither times nor repaints",
	(await handlers.message_start({ message: { role: "user" } })) === undefined &&
		(await handlers.message_end({ message: { role: "user" } }, fakeCtx)) ===
			undefined &&
		repaints.length === repaintsBefore + 1,
);

// A thrown transformer would cost the whole chain, so odd input must not throw.
let threw = false;
try {
	transformer("", {
		messageType: "assistant-thinking",
		isStreaming: true,
		availableWidth: 0,
	});
	transformer("x", {
		messageType: "assistant-thinking",
		isStreaming: false,
		availableWidth: -5,
	});
} catch {
	threw = true;
}
check("degenerate width does not throw", !threw);

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
