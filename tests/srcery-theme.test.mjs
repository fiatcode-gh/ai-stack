import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const themePath = path.join(here, "../pi/themes/srcery.json");
let checks = 0;
let failures = 0;
function check(name, condition) {
	checks++;
	if (condition) console.log(`ok   - ${name}`);
	else {
		failures++;
		console.log(`FAIL - ${name}`);
	}
}

let theme;
try {
	theme = JSON.parse(readFileSync(themePath, "utf8"));
} catch (error) {
	check("theme file parses", false);
	console.error(error.message);
	process.exit(1);
}
check("theme file parses", true);
const themeObject = theme && typeof theme === "object" ? theme : {};
const colors =
	themeObject.colors && typeof themeObject.colors === "object"
		? themeObject.colors
		: {};
const vars =
	themeObject.vars && typeof themeObject.vars === "object"
		? themeObject.vars
		: {};

const requiredTokens = [
	"accent",
	"border",
	"borderAccent",
	"borderMuted",
	"success",
	"error",
	"warning",
	"muted",
	"dim",
	"text",
	"thinkingText",
	"selectedBg",
	"userMessageBg",
	"userMessageText",
	"customMessageBg",
	"customMessageText",
	"customMessageLabel",
	"toolPendingBg",
	"toolSuccessBg",
	"toolErrorBg",
	"toolTitle",
	"toolOutput",
	"mdHeading",
	"mdLink",
	"mdLinkUrl",
	"mdCode",
	"mdCodeBlock",
	"mdCodeBlockBorder",
	"mdQuote",
	"mdQuoteBorder",
	"mdHr",
	"mdListBullet",
	"toolDiffAdded",
	"toolDiffRemoved",
	"toolDiffContext",
	"syntaxComment",
	"syntaxKeyword",
	"syntaxFunction",
	"syntaxVariable",
	"syntaxString",
	"syntaxNumber",
	"syntaxType",
	"syntaxOperator",
	"syntaxPunctuation",
	"thinkingOff",
	"thinkingMinimal",
	"thinkingLow",
	"thinkingMedium",
	"thinkingHigh",
	"thinkingXhigh",
	"bashMode",
];

const srceryVars = {
	black: "#121110",
	red: "#EF2F27",
	green: "#519F50",
	yellow: "#FBB829",
	blue: "#2C78BF",
	magenta: "#E02C6D",
	cyan: "#0AAEB3",
	white: "#C5B088",
	brightBlack: "#917E6B",
	brightRed: "#F75341",
	brightGreen: "#98BC37",
	brightBlue: "#68A8E4",
	brightMagenta: "#FF5C8F",
	brightCyan: "#2BE4D0",
	brightWhite: "#FCE8C3",
	darkGreen: "#294229",
	darkRed: "#4F2321",
	darkBlue: "#1E5181",
	gray1: "#1C1B19",
	gray2: "#262522",
	gray3: "#312F2C",
	gray4: "#3B3935",
	gray5: "#45433E",
	gray6: "#504D47",
};

check("theme name is srcery", themeObject.name === "srcery");
check(
	"theme declares Pi schema",
	themeObject.$schema ===
		"https://raw.githubusercontent.com/earendil-works/pi/main/packages/coding-agent/src/modes/interactive/theme/theme-schema.json",
);
check(
	"theme includes every required color token",
	requiredTokens.every((token) => Object.hasOwn(colors, token)),
);
check(
	"theme explicitly maps thinkingMax",
	colors.thinkingMax === "brightMagenta",
);

const srcerySemanticColors = {
	accent: "yellow",
	muted: "brightBlack",
	thinkingText: "brightBlack",
	selectedBg: "gray5",
	userMessageBg: "gray4",
	toolPendingBg: "gray3",
	toolSuccessBg: "gray2",
	toolErrorBg: "darkRed",
	toolOutput: "brightWhite",
	syntaxKeyword: "red",
	syntaxFunction: "yellow",
	syntaxVariable: "brightWhite",
	syntaxType: "brightBlue",
	syntaxOperator: "white",
};

for (const [token, color] of Object.entries(srcerySemanticColors)) {
	check(`${token} follows Srcery semantics`, colors[token] === color);
}

check(
	"theme variables exactly match Srcery",
	JSON.stringify(vars) === JSON.stringify(srceryVars),
);
check(
	"every color is a declared variable, hex, or default",
	Object.values(colors).every(
		(color) =>
			color === "" ||
			/^#[0-9A-F]{6}$/.test(color) ||
			Object.hasOwn(vars, color),
	),
);

console.log(`\n${checks - failures}/${checks} passed`);
if (failures > 0) process.exit(1);
