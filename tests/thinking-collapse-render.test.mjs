// Measures the rolling thinking window against pi's REAL Markdown renderer.
//
// This is the suite that earns its keep: the window's height is not the number
// of lines handed to the renderer. Markdown collapses runs of blank lines, drops
// a leading one, and promotes an indented or marker-led line to a different kind
// of block — so a naive window renders one line shorter or four lines taller
// depending on what happens to be rolling through it, which shows up as the
// block twitching up and down while the model thinks. Unit tests over strings
// cannot see any of that; only the renderer can.
//
// Skips cleanly when pi is not installed, so a fresh clone on another machine
// still passes.
// Run: node tests/thinking-collapse-render.test.mjs
// tier: pi
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
	TAIL_LINES,
	thinkingKey,
	transformThinking,
} from "../pi/extensions/thinking-collapse.ts";

const RELATIVE_MARKDOWN = path.join(
	"@earendil-works",
	"pi-coding-agent",
	"node_modules",
	"@earendil-works",
	"pi-tui",
	"dist",
	"components",
	"markdown.js",
);

function findMarkdownModule() {
	if (process.env.PI_TUI_MARKDOWN) return process.env.PI_TUI_MARKDOWN;
	let globalRoot;
	try {
		globalRoot = execFileSync("npm", ["root", "-g"], {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
		}).trim();
	} catch {
		return undefined;
	}
	const candidate = path.join(globalRoot, RELATIVE_MARKDOWN);
	return fs.existsSync(candidate) ? candidate : undefined;
}

const markdownModule = findMarkdownModule();
if (!markdownModule) {
	console.log("SKIP - pi-tui not found; nothing to render against");
	console.log(`       looked for <npm root -g>/${RELATIVE_MARKDOWN}`);
	console.log("       (set PI_TUI_MARKDOWN to point at pi-tui's markdown.js)");
	process.exit(0);
}

const { Markdown } = await import(pathToFileURL(markdownModule).href);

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

// Mirrors modes/interactive/components/assistant-message.js: thinking renders as
// a Markdown component with outputPad=1, paddingY=0, italic, and the extension's
// transformer. The component derives its own content width, so this exercises
// the same width the extension is handed in a live session.
const identity = (t) => t;
const theme = {
	heading: identity,
	link: identity,
	linkUrl: identity,
	code: identity,
	codeBlock: identity,
	codeBlockBorder: identity,
	quote: identity,
	quoteBorder: identity,
	hr: identity,
	listBullet: identity,
	bold: identity,
	italic: identity,
	strikethrough: identity,
	underline: identity,
};
const TERMINAL_WIDTH = 80;
const collapsed = { expanded: false };

function renderThinking(text, isStreaming, state = collapsed) {
	return new Markdown(
		text,
		1,
		0,
		theme,
		{ italic: true },
		{
			transform: (markdown, availableWidth) =>
				transformThinking(
					markdown,
					{ messageType: "assistant-thinking", isStreaming, availableWidth },
					state,
				),
		},
	).render(TERMINAL_WIDTH);
}

const streamHeight = (text) => renderThinking(text, true).length;
// header + blank separator + the window itself
const EXPECTED_HEIGHT = TAIL_LINES + 2;

// --- 1. Every arrangement of blank lines in a full window.
{
	const heights = new Set();
	for (let mask = 0; mask < 1 << TAIL_LINES; mask++) {
		const lines = Array.from({ length: TAIL_LINES + 4 }, (_, i) =>
			i < TAIL_LINES && mask & (1 << i) ? "" : `line ${i}`,
		);
		heights.add(streamHeight(lines.join("\n")));
	}
	check(
		`window height is constant across all ${1 << TAIL_LINES} blank-line patterns`,
		heights.size === 1,
	);
	check(
		`that constant height is ${EXPECTED_HEIGHT}`,
		heights.size === 1 && [...heights][0] === EXPECTED_HEIGHT,
	);
}

// --- 2. A real stream, frame by frame, over text carrying every construct that
// changes markdown's block structure.
const pathological = [
	"The user wants the window to hold still.",
	"",
	"- a bullet",
	"1. numbered",
	"",
	"",
	"## a heading mid-thought",
	"",
	"```js",
	"const x = 1;",
	"```",
	"",
	"> a quoted aside long enough to wrap at the terminal width, which matters because wrapping moves the visual line count too",
	"",
	"    an indented block",
	"\ta tabbed line",
	"\t\ttwo tabs",
	"",
	"| a | b |",
	"---",
	"===",
	"___",
	"<thinking>",
	"",
	"A long paragraph without hard breaks, the shape most real thinking takes, so the wrap boundaries keep moving as more text arrives during streaming.",
	"",
	`${"x".repeat(200)}`,
	"",
	"Final short line.",
].join("\n");

{
	const heights = new Map();
	for (let end = 1; end <= pathological.length; end++) {
		const frame = pathological.slice(0, end);
		const height = streamHeight(frame);
		// Frames before the window fills render in full and are legitimately short.
		if (height < EXPECTED_HEIGHT && !frame.includes("\n\n")) continue;
		heights.set(height, (heights.get(height) ?? 0) + 1);
	}
	const settled = [...heights.entries()].filter(
		([height]) => height >= EXPECTED_HEIGHT,
	);
	check(
		"a full window never changes height while streaming",
		settled.length === 1 && settled[0][0] === EXPECTED_HEIGHT,
	);
	if (settled.length !== 1) {
		console.log(
			`       heights seen: ${settled.map(([h, c]) => `${h}x${c}`).join(" ")}`,
		);
	}
	check(
		"the streaming frames were actually exercised",
		(heights.get(EXPECTED_HEIGHT) ?? 0) > 100,
	);
}

// --- 3. The escapes that keep the height stable must not be visible.
{
	// The markers must sit inside the last TAIL_LINES lines, or the window drops
	// them and the assertion tests nothing.
	const lines = renderThinking(
		[
			"dropped one",
			"dropped two",
			"dropped three",
			"dropped four",
			"- bullet",
			"## heading",
			"> quote",
			"```js",
			"| a | b |",
			"<tag>",
			"---",
			"1. numbered",
			"more prose",
			"final",
		].join("\n"),
		true,
	);
	check(
		"no escape backslash reaches the screen",
		!lines.some((line) => line.includes("\\")),
	);
	check(
		"the escaped characters themselves survive",
		lines.some((line) => line.includes("- bullet")) &&
			lines.some((line) => line.includes("## heading")),
	);
}

// --- 4. A finished block keeps a tail, and expanding restores the full text.
{
	const finishedLines = renderThinking(pathological, false);
	const text = finishedLines.map((line) => line.trimEnd());
	check(
		"a finished block renders the label, the cue and the tail",
		finishedLines.length === TAIL_LINES + 2,
	);
	check(
		"the label leads",
		text[0].includes("Thinking") && text[0].includes("lines"),
	);
	check(
		"the cue names the expand key directly above the tail",
		text[1].includes("earlier") && text[1].includes("alt+t"),
	);
	check(
		"the tail is the end of the reasoning, not the start",
		text.at(-1).includes("Final short line."),
	);
	check(
		"the finished block carries no escape backslash either",
		!finishedLines.some((line) => line.includes("\\")),
	);

	// With a duration, the block gains a trailing paragraph and two lines.
	const timed = {
		expanded: false,
		durations: new Map([[thinkingKey(pathological), 12_340]]),
	};
	const timedLines = renderThinking(pathological, false, timed).map((line) =>
		line.trimEnd(),
	);
	check(
		"a timed block ends with a blank line then the duration",
		timedLines.length === TAIL_LINES + 4 &&
			timedLines.at(-2) === "" &&
			timedLines.at(-1).includes("Took 12.3s"),
	);

	const expandedLines = renderThinking(pathological, false, { expanded: true });
	check(
		"expanded restores the full block",
		expandedLines.length > EXPECTED_HEIGHT + 4,
	);
}

// --- 5. A block that already fits the window is left exactly as it is.
{
	const short = ["one", "two", "three"].join("\n");
	const lines = renderThinking(short, false).map((line) => line.trimEnd());
	check(
		"a short finished block is untouched",
		lines.length === 3 &&
			lines[0].includes("one") &&
			lines[2].includes("three"),
	);
	const timedShort = renderThinking(short, false, {
		expanded: false,
		durations: new Map([[thinkingKey(short), 400]]),
	}).map((line) => line.trimEnd());
	check(
		"a short block still gains its duration",
		timedShort.length === 5 && timedShort.at(-1).includes("Took 0.4s"),
	);
}

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
