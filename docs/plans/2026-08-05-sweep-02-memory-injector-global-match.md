# Memory Injector Exact Global Match Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix two verified defects in the AI-memory session injector: (1) any hub section whose name merely *starts with* "Global" (e.g. `## [[Global Fruit]]`, `## Globalization Notes`) leaks into every session for every project, because both peer implementations use a prefix match; (2) when the hub is non-empty but no section matches, the shell hook emits a useless header-only context block, defeating the empty-content guard in the Claude Code session-start adapter.

**Architecture:** The injector is TWO intentional peer implementations of one slicing contract — `pi/extensions/ai-memory.ts` (TypeScript, pi harness) and `shared/hooks/load-ai-memory.sh` (POSIX sh + awk, consumed by `shared/hooks/claude-session-start.sh` for Claude Code). Neither is canonical; a behavior change in one is incomplete until the other matches, with a test in BOTH suites (`tests/ai-memory.test.mjs` and `tests/load-ai-memory.test.sh`). Defect 1 is fixed by replacing the `^Global` prefix test with an exact match: strip the `[[ ]]` brackets (both implementations already do), cut everything from the first em-dash (`—`, U+2014) onward, normalise (lowercase, alphanumerics only), and require the remainder to equal exactly `global`. Defect 2 is fixed in the shell hook by capturing the awk body and printing the header only when the body is non-empty; the TypeScript peer (`memoryBlock`) already trims the slice and returns `null` when it is empty, so on that side the behavior is pinned with a test, not changed.

**Tech Stack:** TypeScript loaded directly by Node's native type stripping (no build step — the test imports the `.ts` file), POSIX sh + POSIX awk, dependency-free Node test scripts (`.mjs`), POSIX sh test scripts. No new dependencies.

## Global Constraints

These apply to EVERY task. Read them before each one.

1. **Peers stay in step.** `pi/extensions/ai-memory.ts` and `shared/hooks/load-ai-memory.sh` are peer implementations of one slicing contract. Every behavior change in this plan lands in BOTH, inside the SAME commit, with a test in BOTH suites. Never commit a state where one peer has the fix and the other does not.
2. **Shared fixtures pin the peers together.** Both suites read the same fixture files under `tests/fixtures/graph*/pages/AI Memory.md`. New fixture content added for one suite is asserted by the other suite too.
3. **TypeScript style:** `.ts` files use TAB indentation. Keep the file's idiom: pure exported functions that are dependency-free and side-effect-free at import; only the default export touches pi. No new imports are needed for this plan.
4. **Shell style:** `shared/hooks/load-ai-memory.sh` is `#!/usr/bin/env sh` — strictly POSIX sh and POSIX awk. No bashisms (no `[[ ]]`, no arrays, no `local`), no gawk-only functions (no `gensub`, no `\y`). The file uses TAB indentation for continuation lines; keep that.
5. **Test style mirror:** `tests/ai-memory.test.mjs` is dependency-free and uses its own `check(name, cond)` helper with `ok   - ` / `FAIL - ` output. `tests/load-ai-memory.test.sh` uses its own `pass` / `fail` / `expect_has` / `expect_omit` helpers. Write new assertions in exactly those styles — do not introduce an assertion library or a new helper shape.
6. **Commands run from the repo root:** `/var/home/user/Development/Projects/fiatcode/ai-stack`.
7. **Green gate:** run `bash tests/run.sh` (the full suite) before EVERY commit and confirm every suite prints its PASS line.
8. **Commits:** Conventional Commits. Both commits in this plan use the `fix(memory)` type/scope, matching prior history (`fix(memory): key the project off commondir, not the gitdir name`).

## Background — Defect 1: project-scope leak via prefix match

The weft AI-memory hub is a single markdown page (`${WEFT_GRAPH}/pages/AI Memory.md`) split into `## ` sections: one Global section that must inject into every session, plus one `## [[Project]]` section per project that injects only when the current project matches. Both peers decide "is this the Global section" with a PREFIX match on the bracket-stripped heading name.

In `pi/extensions/ai-memory.ts`, function `sliceHubForProject`:

```ts
emit = /^Global/.test(name) || (nkey !== "" && norm(name) === nkey);
```

In `shared/hooks/load-ai-memory.sh`, inside the awk program:

```awk
emit = (name ~ /^Global/) || (nkey != "" && norm(name) == nkey)
```

Consequence: a hub section named `## [[Global Fruit]]` (a project that happens to start with the word "Global") or `## Globalization Notes` is injected into EVERY session for EVERY project — a scope leak. But a naive exact comparison against the literal string `Global` would break the real hub, whose live header is `## Global — workflow & preferences (apply everywhere, every tool)` (the test fixtures deliberately use this same descriptor form).

**Chosen rule (implement identically in both peers):** after stripping the `[[ ]]` brackets (already done), cut the heading name at the first em-dash (`—`, U+2014) if present, then normalise with the existing `norm` (which strips ALL non-alphanumerics — so surrounding whitespace vanishes — and lowercases), and require the result to equal exactly `global`.

- `## Global` → `global` → matches.
- `## Global — workflow & preferences (apply everywhere, every tool)` → cut at `—` → `Global ` → `global` → matches.
- `## [[Global Fruit]]` → `globalfruit` → does NOT match (still reachable as a normal project section when the project key is `global-fruit`).
- `## Globalization` → `globalization` → does NOT match.

**Peer-equivalence note (awk and UTF-8):** the TypeScript side uses `name.split("—")[0]` (in JavaScript's UTF-16 strings, `—` is the single code unit U+2014). The awk side uses `index(s, "—")` + `substr` rather than a regex. `index`/`substr` is the byte-for-byte (or, in a character-aware awk, character-for-character) equivalent of `split("—")[0]`: in byte-oriented awks (mawk, busybox awk, gawk in a C locale) the em-dash is the literal three-byte sequence `0xE2 0x80 0x94` and `index` finds it as a plain substring; in gawk under a UTF-8 locale it is one character and the result is identical. Using string search instead of a regex sidesteps any question of multibyte semantics inside the regex engine. The tests in both suites prove the equivalence on the same fixture content.

## Background — Defect 2: header-only context block when nothing matches

`shared/hooks/load-ai-memory.sh` currently prints its header UNCONDITIONALLY before running the awk slice:

```sh
printf '# Stored AI memory (from the weft AI memory hub — recall-memory skill for depth)\n\n'
```

When the hub file is non-empty but no section matches — no Global section and an unknown project — the awk emits nothing, so the hook's entire stdout is that one header line. The Claude Code adapter `shared/hooks/claude-session-start.sh` guards with:

```sh
CONTENT=$("$DIR/load-ai-memory.sh")
[ -z "$CONTENT" ] && exit 0
```

The header line makes `$CONTENT` non-empty, so the guard never fires and a pointless one-line context block is injected into the session.

**Fix (shell):** capture the awk output into a variable, exit 0 silently when it is empty, and print the header together with the body otherwise. (Command substitution strips trailing newlines, so a body consisting only of blank lines also collapses to empty — matching the TypeScript peer's `.trim()`.)

**TypeScript peer:** `memoryBlock` already handles this case — `sliceHubForProject` returns `out.join("\n").trim()`, and `memoryBlock` ends with ``return sliced ? `${MEMORY_HEADER}\n\n${sliced}` : null;`` — an all-unmatched hub trims to `""` and yields `null`. That correct behavior gets PINNED with a test (expected to pass immediately; it is a regression guard, not a red step).

---

### Task 1: Exact Global-section match in both peers

**Files:**
- Modify: `tests/fixtures/graph/pages/AI Memory.md` (append two leak-bait sections)
- Create: `tests/fixtures/graph-bare-global/pages/AI Memory.md` (bare `## Global` heading, no descriptor)
- Modify: `tests/ai-memory.test.mjs` (leak + bare-Global + reachability assertions)
- Modify: `tests/load-ai-memory.test.sh` (same assertions, shell style)
- Modify: `pi/extensions/ai-memory.ts` (add `isGlobalSection`, use it in `sliceHubForProject`)
- Modify: `shared/hooks/load-ai-memory.sh` (add awk `isglobal`, use it in the `emit` assignment)

**Interfaces:**
- `function isGlobalSection(name: string): boolean` — module-private (NOT exported; it is an implementation detail of `sliceHubForProject`, which stays the exported surface). True iff the bracket-stripped heading name, cut at the first `—`, normalises to exactly `"global"`.
- awk `function isglobal(s, i)` — same contract; `i` is an awk-idiom local parameter.
- The exported signatures `sliceHubForProject(content, key)`, `projectKey(cwd, env)`, `memoryBlock(env, cwd)`, and `MEMORY_HEADER` are unchanged.

#### Steps

- [ ] **1.1 — Extend the shared fixture with leak bait.** In `tests/fixtures/graph/pages/AI Memory.md`, append the following after the current final line (which reads exactly `- OTHER_MARK orphan memory with no project page`):

  ```markdown

  ## [[Global Fruit]]
  - GLOBALFRUIT_MARK project section whose name merely starts with the word Global

  ## Globalization
  - GLOBALIZATION_MARK section whose single-word name starts with Global
  ```

  (One blank line between the existing `OTHER_MARK` line and `## [[Global Fruit]]`, matching the blank-line-separated section style already in the file. Existing tests only assert on `GLOBAL_MARK` / `WEFT_MARK` / `FRUIT_MARK` / `OTHER_MARK`, so this append changes no existing check.)

- [ ] **1.2 — Create the bare-Global fixture.** Create `tests/fixtures/graph-bare-global/pages/AI Memory.md` with exactly this content:

  ```markdown
  AI memory hub — bare "## Global" heading fixture (no em-dash descriptor). The
  exact-match rule must inject this form, same as the descriptor form.

  ## Global
  - BAREGLOBAL_MARK bare Global heading memory

  ## [[weft]]
  - WEFT_MARK weft-scoped memory
  ```

- [ ] **1.3 — Write the failing TypeScript tests.** In `tests/ai-memory.test.mjs`, make two insertions.

  (a) Immediately after the line `check("weft: Other never injected", !s.includes("OTHER_MARK"));` add:

  ```js
  check("weft: Global Fruit leak fixture absent", !s.includes("GLOBALFRUIT_MARK"));
  check("weft: Globalization leak fixture absent", !s.includes("GLOBALIZATION_MARK"));
  ```

  (b) Immediately after the line `check("kebab override: fruit present", sliceHubForProject(hub, "fruit-tracker").includes("FRUIT_MARK"));` add:

  ```js
  // The exact-Global rule must not orphan Global-prefixed PROJECT sections:
  // they stay reachable by their own key, they just stop leaking everywhere.
  check(
  	"global-fruit key: Global-prefixed project reachable",
  	sliceHubForProject(hub, "global-fruit").includes("GLOBALFRUIT_MARK"),
  );

  // A bare "## Global" heading (no em-dash descriptor) must still inject —
  // pins the fix against a naive literal-equality-on-the-raw-name change.
  const bareHub = fs.readFileSync(path.join(here, "fixtures/graph-bare-global/pages/AI Memory.md"), "utf8");
  s = sliceHubForProject(bareHub, "nonesuch");
  check("bare Global heading: still injected", s.includes("BAREGLOBAL_MARK"));
  check("bare Global heading: weft absent", !s.includes("WEFT_MARK"));
  ```

  (Note: `s` is already declared with `let` at its first use; the descriptor form `## Global — workflow & preferences (…)` is already covered by the existing `check("weft: global present", …)` against the main fixture, whose Global header carries that exact descriptor. Indent with tabs, matching the file.)

- [ ] **1.4 — Run the TypeScript suite; expect FAIL.** Run:

  ```
  node tests/ai-memory.test.mjs
  ```

  Expected: exactly two red checks — `FAIL - weft: Global Fruit leak fixture absent` and `FAIL - weft: Globalization leak fixture absent` — because the current prefix match `/^Global/` emits both bait sections for every project. The other three new checks (`global-fruit key: …`, both `bare Global heading: …`) pass even before the fix (the key match and the prefix match both accept them); they are regression pins for the fix's edge cases. Exit status non-zero.

- [ ] **1.5 — Implement the TypeScript fix.** In `pi/extensions/ai-memory.ts`:

  (a) Immediately after the `norm` function (which reads verbatim):

  ```ts
  /** Lowercase, alphanumerics only — so "fruit-tracker" ⇔ "Fruit Tracker". */
  function norm(s: string): string {
  	return s.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
  }
  ```

  add:

  ```ts
  /**
   * True only for the hub's Global section: the heading name (brackets already
   * stripped by the caller), cut at the first em-dash descriptor, must
   * normalise to exactly "global". So "Global" and
   * "Global — workflow & preferences (…)" match; "Global Fruit" and
   * "Globalization" do not — those leaked under the old ^Global prefix test.
   * Peer: awk isglobal() in shared/hooks/load-ai-memory.sh.
   */
  function isGlobalSection(name: string): boolean {
  	return norm(name.split("—")[0]) === "global";
  }
  ```

  (b) In `sliceHubForProject`, replace the line that reads verbatim:

  ```ts
  			emit = /^Global/.test(name) || (nkey !== "" && norm(name) === nkey);
  ```

  with:

  ```ts
  			emit = isGlobalSection(name) || (nkey !== "" && norm(name) === nkey);
  ```

  (c) In the doc comment above `sliceHubForProject`, replace the sentence fragment that reads verbatim:

  ```
   * accepted for backward compatibility. The "## Global" section always emits;
   * everything else only on a name match. Mirrors the awk in
  ```

  with:

  ```
   * accepted for backward compatibility. The Global section (heading name, cut
   * at the first em-dash descriptor, normalising to exactly "global") always
   * emits; everything else only on a name match. Mirrors the awk in
  ```

- [ ] **1.6 — Run the TypeScript suite; expect PASS.** Run `node tests/ai-memory.test.mjs`. Expected: `PASS — <n> checks green`, zero FAIL lines.

- [ ] **1.7 — Write the failing shell tests.** In `tests/load-ai-memory.test.sh`, make two insertions.

  (a) Immediately after the line `expect_omit "weft override: Other never injected" OTHER_MARK "$out"` add:

  ```sh
  expect_omit "weft override: Global Fruit not leaked" GLOBALFRUIT_MARK "$out"
  expect_omit "weft override: Globalization not leaked" GLOBALIZATION_MARK "$out"
  ```

  (b) Immediately after the line `expect_has "kebab override: fruit tracker present" FRUIT_MARK "$out"` add:

  ```sh
  # exact-Global rule: a Global-prefixed PROJECT section stays reachable by its
  # own key — it just stops leaking into every other project's session
  out=$(WEFT_GRAPH="$FIXTURE" WEFT_PROJECT="global-fruit" sh "$HOOK")
  expect_has "global-fruit override: own section present" GLOBALFRUIT_MARK "$out"
  expect_omit "global-fruit override: weft absent" WEFT_MARK "$out"

  # exact-Global rule: a bare "## Global" heading (no em-dash descriptor) must
  # still inject — pins the fix against a naive literal-equality change
  out=$(WEFT_GRAPH="$HERE/fixtures/graph-bare-global" WEFT_PROJECT="nonesuch" sh "$HOOK")
  expect_has "bare Global heading: still injected" BAREGLOBAL_MARK "$out"
  expect_omit "bare Global heading: weft absent" WEFT_MARK "$out"
  ```

  (Indent nothing — the file's assertions sit at column 0; only awk/hook continuation lines use tabs.)

- [ ] **1.8 — Run the shell suite; expect FAIL.** Run:

  ```
  sh tests/load-ai-memory.test.sh
  ```

  Expected: exactly two red checks — `FAIL - weft override: Global Fruit not leaked` and `FAIL - weft override: Globalization not leaked` — plus `FAILED — 2 check(s) red` and exit status 1. The four other new checks pass before the fix, as regression pins (same reasoning as step 1.4).

- [ ] **1.9 — Implement the shell fix.** In `shared/hooks/load-ai-memory.sh`, inside the awk program, the two lines that read verbatim:

  ```awk
  	function norm(s) { gsub(/[^a-zA-Z0-9]/, "", s); return tolower(s) }
  	BEGIN { emit = 1; nkey = norm(key) }
  ```

  become (one line inserted between them — `i` is an awk local-variable parameter, and `index`/`substr` is the byte-for-byte peer of the TypeScript `split("—")[0]`, avoiding regex multibyte semantics entirely; awk passes scalars by value, so `s` is a local copy and the caller's `name` is untouched):

  ```awk
  	function norm(s) { gsub(/[^a-zA-Z0-9]/, "", s); return tolower(s) }
  	function isglobal(s, i) { i = index(s, "—"); if (i) s = substr(s, 1, i - 1); return norm(s) == "global" }
  	BEGIN { emit = 1; nkey = norm(key) }
  ```

  and the emit line that reads verbatim:

  ```awk
  		emit = (name ~ /^Global/) || (nkey != "" && norm(name) == nkey)
  ```

  becomes:

  ```awk
  		emit = isglobal(name) || (nkey != "" && norm(name) == nkey)
  ```

  Also update the header comment: the line that reads verbatim:

  ```
  # the current project. Always emits the page intro + the "## Global" section;
  ```

  becomes:

  ```
  # the current project. Always emits the page intro + the Global section
  # (heading name, cut at the first em-dash descriptor, must normalise to
  # exactly "global" — never a prefix match);
  ```

- [ ] **1.10 — Run the shell suite; expect PASS.** Run `sh tests/load-ai-memory.test.sh`. Expected: `PASS — all checks green`, exit 0.

- [ ] **1.11 — Run the full suite.** Run:

  ```
  bash tests/run.sh
  ```

  Every suite must print its PASS line.

- [ ] **1.12 — Commit.**

  ```
  git add pi/extensions/ai-memory.ts shared/hooks/load-ai-memory.sh tests/ai-memory.test.mjs tests/load-ai-memory.test.sh "tests/fixtures/graph/pages/AI Memory.md" "tests/fixtures/graph-bare-global/pages/AI Memory.md"
  git commit -m "fix(memory): match the Global hub section exactly, not by prefix"
  ```

---

### Task 2: No header-only block when nothing matches

**Files:**
- Create: `tests/fixtures/graph-unmatched/pages/AI Memory.md` (hub with only an unmatched section — no intro, no Global)
- Modify: `tests/ai-memory.test.mjs` (pin `memoryBlock === null` for the unmatched hub)
- Modify: `tests/load-ai-memory.test.sh` (hook emits nothing; `claude-session-start.sh` emits no JSON)
- Modify: `shared/hooks/load-ai-memory.sh` (capture awk body; print header only with a non-empty body)

**Interfaces:** none new. The stdout contract of `shared/hooks/load-ai-memory.sh` tightens: empty output (exit 0) not only when the hub is absent/empty, but also when the slice for the current project is empty. `pi/extensions/ai-memory.ts` is untouched — its `memoryBlock` already returns `null` in this case (see Background — Defect 2), and step 2.2 pins that.

#### Steps

- [ ] **2.1 — Create the unmatched-only fixture.** Create `tests/fixtures/graph-unmatched/pages/AI Memory.md` with exactly this content (deliberately NO intro line above the heading — intro text before the first heading always emits, which would defeat the fixture; the explanation lives inside the section body, which never emits because no test uses a project named "Other"):

  ```markdown
  ## [[Other]]
  - OTHER_MARK unmatched-only fixture: no intro above the heading, no Global section, and no test selects the project "Other" — a correct injector emits NOTHING for this hub.
  ```

- [ ] **2.2 — Pin the TypeScript peer (expected to pass immediately).** In `tests/ai-memory.test.mjs`, immediately after the check that reads verbatim:

  ```js
  check(
  	"memoryBlock: falls back to git repo name when no override",
  	memoryBlock({ WEFT_GRAPH: graph }, here).includes("GLOBAL_MARK"),
  );
  ```

  add:

  ```js
  // Peer pin for the shell hook's header-only fix: when the hub is non-empty
  // but NO section matches (no Global, unknown project), the slice trims to ""
  // and memoryBlock must return null — never a header-only block.
  check(
  	"memoryBlock: null when nothing matches (no Global, unknown project)",
  	memoryBlock({ WEFT_GRAPH: path.join(here, "fixtures/graph-unmatched"), WEFT_PROJECT: "nonesuch" }, here) === null,
  );
  ```

  Then run `node tests/ai-memory.test.mjs`. Expected: PASS immediately — this is a PIN, not a red step. `memoryBlock` already ends with ``return sliced ? `${MEMORY_HEADER}\n\n${sliced}` : null;`` and `sliceHubForProject` returns `out.join("\n").trim()`, so an all-unmatched hub yields `null` today. If this check is red instead, STOP: the TypeScript peer has drifted from the Background analysis and the plan needs revisiting, not a blind fix.

- [ ] **2.3 — Write the failing shell tests.** In `tests/load-ai-memory.test.sh`, in the `# --- degrade paths ---` section, immediately after the two lines that read verbatim:

  ```sh
  out=$(WEFT_GRAPH="$tmp/empty-graph" WEFT_PROJECT="weft" sh "$HOOK")
  expect_omit "missing hub: no output" GLOBAL_MARK "$out"
  ```

  add (note: the test file runs under `set -eu`, so a non-zero exit from either hook would abort the suite — exit status 0 is asserted implicitly by the command substitutions succeeding):

  ```sh
  # non-empty hub, but NO section matches (no Global, unknown project): the hook
  # must emit NOTHING — not a header-only block that defeats the adapter's
  # empty-content guard
  out=$(WEFT_GRAPH="$HERE/fixtures/graph-unmatched" WEFT_PROJECT="nonesuch" sh "$HOOK")
  if [ -z "$out" ]; then
  	pass "unmatched-only hub: hook emits nothing"
  else
  	fail "unmatched-only hub: hook emits nothing" "  output was: $out"
  fi

  # and the Claude Code adapter therefore emits no JSON at all
  out=$(WEFT_GRAPH="$HERE/fixtures/graph-unmatched" WEFT_PROJECT="nonesuch" sh "$HERE/../shared/hooks/claude-session-start.sh")
  if [ -z "$out" ]; then
  	pass "unmatched-only hub: claude-session-start emits no JSON"
  else
  	fail "unmatched-only hub: claude-session-start emits no JSON" "  output was: $out"
  fi
  ```

  (This is the same raw `pass`/`fail` if-form the suite already uses for its "unresolvable repo: nothing on stderr" check — `expect_omit` cannot express "stdout is completely empty". The adapter check needs `jq` on PATH to be meaningful: `claude-session-start.sh` exits 0 silently without `jq`, which would make that one check vacuously green — the dev machines and the hook's runtime both have `jq`, and the first check does not depend on it either way.)

- [ ] **2.4 — Run the shell suite; expect FAIL.** Run `sh tests/load-ai-memory.test.sh`. Expected: two red checks — `FAIL - unmatched-only hub: hook emits nothing` (output was the bare `# Stored AI memory …` header line) and `FAIL - unmatched-only hub: claude-session-start emits no JSON` (output was the JSON-wrapped header) — plus `FAILED — 2 check(s) red`, exit 1.

- [ ] **2.5 — Implement the shell fix.** In `shared/hooks/load-ai-memory.sh`, replace the tail of the file, which after Task 1 reads verbatim:

  ```sh
  printf '# Stored AI memory (from the weft AI memory hub — recall-memory skill for depth)\n\n'

  awk -v key="$key" '
  	function norm(s) { gsub(/[^a-zA-Z0-9]/, "", s); return tolower(s) }
  	function isglobal(s, i) { i = index(s, "—"); if (i) s = substr(s, 1, i - 1); return norm(s) == "global" }
  	BEGIN { emit = 1; nkey = norm(key) }
  	/^(- )?## / {
  		name = $0; sub(/^(- )?## /, "", name); gsub(/\[\[|\]\]/, "", name)
  		emit = isglobal(name) || (nkey != "" && norm(name) == nkey)
  	}
  	{ if (emit) print }
  ' "$HUB"
  ```

  with:

  ```sh
  # Slice first, print after: the header must only appear above a non-empty
  # body. A header-only block would defeat claude-session-start.sh's
  # empty-content guard and inject a pointless one-line context block. Command
  # substitution strips trailing newlines, so a body of only blank lines also
  # collapses to empty — matching the TypeScript peer, whose memoryBlock trims
  # the slice and returns null. (printf re-adds the final newline.)
  body=$(awk -v key="$key" '
  	function norm(s) { gsub(/[^a-zA-Z0-9]/, "", s); return tolower(s) }
  	function isglobal(s, i) { i = index(s, "—"); if (i) s = substr(s, 1, i - 1); return norm(s) == "global" }
  	BEGIN { emit = 1; nkey = norm(key) }
  	/^(- )?## / {
  		name = $0; sub(/^(- )?## /, "", name); gsub(/\[\[|\]\]/, "", name)
  		emit = isglobal(name) || (nkey != "" && norm(name) == nkey)
  	}
  	{ if (emit) print }
  ' "$HUB")
  [ -n "$body" ] || exit 0

  printf '%s\n\n%s\n' '# Stored AI memory (from the weft AI memory hub — recall-memory skill for depth)' "$body"
  ```

  Also extend the header comment: the sentence that reads verbatim:

  ```
  # Pure file read + git rev-parse — no graph engine, no network. Degrades
  # silently (exit 0, no output) if the hub is absent or empty (a missing
  ```

  becomes:

  ```
  # Pure file read + git rev-parse — no graph engine, no network. Degrades
  # silently (exit 0, no output) if the hub is absent or empty, or when no
  # section matches at all — never a header-only block (a missing
  ```

  (The only output-shape change for matching hubs is trailing-newline normalisation — command substitution strips the hub's trailing blank lines and `printf` re-adds exactly one `\n`. Both consumers are unaffected: the tests do substring matching, and `claude-session-start.sh` captures via `$( )`, which strips trailing newlines anyway.)

- [ ] **2.6 — Run the shell suite; expect PASS.** Run `sh tests/load-ai-memory.test.sh`. Expected: `PASS — all checks green`, exit 0.

- [ ] **2.7 — Run the full suite.** Run:

  ```
  bash tests/run.sh
  ```

  Every suite must print its PASS line.

- [ ] **2.8 — Commit.**

  ```
  git add shared/hooks/load-ai-memory.sh tests/ai-memory.test.mjs tests/load-ai-memory.test.sh "tests/fixtures/graph-unmatched/pages/AI Memory.md"
  git commit -m "fix(memory): suppress the header-only block when no hub section matches"
  ```
