// Tests for pi/extensions/normalize-tool-args.ts. Dependency-free: Node's
// native TS type-stripping loads the .ts directly (only import type is
// erased).
// Run: node tests/normalize-tool-args.test.mjs
// tier: pi
import normalizeToolArgs, {
	stripCarriageReturns,
} from "../pi/extensions/normalize-tool-args.ts";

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

// Field fixture 1: ask_user_question option string saturated with \r.
{
	const input = { s: "m\r3\r-quests" };
	const count = stripCarriageReturns(input);
	check("field fixture: m\\r3\\r-quests -> m3-quests", input.s === "m3-quests");
	check("field fixture: reports count 1", count === 1);
}

// Field fixture 2: \r\r\n collapses to \n\n, not \n\r\n (the rejected
// CRLF-preserving alternative would reproduce the blank-line damage).
{
	const input = { s: "a\n\r\r\nb" };
	stripCarriageReturns(input);
	check("field fixture: a\\n\\r\\r\\nb -> a\\n\\nb", input.s === "a\n\nb");
}

// Nested objects and arrays are walked; non-string leaves pass through
// untouched.
{
	const input = { q: [{ label: "claude\r --bg", n: 3, ok: true, nil: null }] };
	const count = stripCarriageReturns(input);
	check("nested: label cleaned", input.q[0].label === "claude --bg");
	check("nested: count is 1", count === 1);
	check("nested: number untouched", input.q[0].n === 3);
	check("nested: boolean untouched", input.q[0].ok === true);
	check("nested: null untouched", input.q[0].nil === null);
}

// Top-level array: Object.keys covers arrays too (string indices assign
// correctly), so a bare array container is walked the same as an object.
{
	const a = ["a\rb", "c"];
	const count = stripCarriageReturns(a);
	check(
		"top-level array: count 1, a[0] cleaned, a[1] untouched",
		count === 1 && a[0] === "ab" && a[1] === "c",
	);
}

// Bare string: documented no-op. A string primitive cannot be mutated in
// place, so a top-level string argument passes through unchanged.
{
	const count = stripCarriageReturns("x\ry");
	check("bare string: no-op, count is 0", count === 0);
}

// Clean input reports zero changes; idempotence on a second pass.
{
	const input = { a: "clean", b: ["also clean"], c: 1, d: null };
	const first = stripCarriageReturns(input);
	check("clean input -> count 0", first === 0);
	const second = stripCarriageReturns(input);
	check("idempotent: second pass over cleaned input -> count 0", second === 0);
}

// Default export registers a tool_call handler on a fake pi object.
{
	check(
		"default export is a function",
		typeof normalizeToolArgs === "function",
	);

	const fakePi = {
		handlers: {},
		on(name, fn) {
			this.handlers[name] = fn;
		},
	};
	normalizeToolArgs(fakePi);
	check(
		"registers a tool_call handler",
		typeof fakePi.handlers.tool_call === "function",
	);

	const event = {
		toolName: "ask_user_question",
		toolCallId: "x",
		input: { questions: [{ question: "Which\r harness\r?" }] },
	};
	fakePi.handlers.tool_call(event);
	check(
		"handler mutates event.input in place",
		event.input.questions[0].question === "Which harness?",
	);
}

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
