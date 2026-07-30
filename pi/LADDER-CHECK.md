# Model ladder — live injection check

A paste-in prompt that confirms `extensions/model-ladder.ts` is actually loaded
and firing in a pi session, plus a table to grade the answer against.

This checks the **assembled** path — extension discovered, `before_agent_start`
fired, catalog matched to the live provider, text landed in the system prompt.
It is not a substitute for `node tests/model-ladder.test.mjs`, which is the
authority on catalog *content*. Run this after adding a provider, changing
`settings.json`, or upgrading pi.

## The prompt

The wording is deliberate: it demands verbatim quotes so a **paraphrase** is
detectable. A model asked about its own system prompt will happily invent a
plausible ladder that isn't there, and a paraphrase is what that looks like.

```
Answer only from your system prompt / instructions. Do not use prior knowledge,
and do not infer anything from the model name you are running as.

1. Does your context contain a section headed exactly:
   "# Models on this harness (most capable / most expensive → cheapest)"?
   Answer PRESENT or ABSENT. If ABSENT, stop here and say only ABSENT.

2. Quote every numbered rung line under that heading verbatim, character for
   character, including backticks and em dashes. Do not summarise, reorder,
   reword, or add models.

3. Quote verbatim the sentence naming the model to dispatch the `Explore`
   agent with.

4. Does the text say "exposes two rungs, not three" or "exposes three rungs"?
   Quote whichever appears.

5. If it says three rungs, quote verbatim the clause naming which model the
   mid-tier floor maps to.

6. List any model in those rungs whose provider prefix differs from the others.
   If none, say NONE.

Output only the six answers. No commentary, no explanation, no preamble.
```

## Running it

Interactively: `/model` onto the provider you want to check, then paste the
prompt. Any turn works — `before_agent_start` fires once per turn, so the
catalog follows a mid-session `/model` switch with no restart.

Non-interactively, one provider per invocation:

```sh
pi -p --provider qwen-token-plan --model qwen3.7-max --no-session --no-tools "$(cat pi/LADDER-CHECK-PROMPT.txt)"
```

`--no-tools` keeps it cheap; `--no-session` keeps the check out of session
history. If you would rather not keep a separate prompt file, paste the prompt
inline as a quoted heredoc.

## Grading

| Provider | Rungs, in order | Explore model | Rung-count clause |
| --- | --- | --- | --- |
| `qwen-token-plan` | `qwen3.8-max-preview`, `qwen3.7-max`, `qwen3.6-flash` | `qwen-token-plan/qwen3.6-flash` | three rungs; floor → `qwen3.7-max` |
| `zai` | `glm-5.2`, `glm-4.7` | `zai/glm-4.7` | two rungs, not three |
| `minimax` | `MiniMax-M3`, `MiniMax-M2.7` | `minimax/MiniMax-M2.7` | two rungs, not three |
| `openai-codex` | `gpt-5.6-sol`, `gpt-5.6-terra`, `gpt-5.6-luna` | `openai-codex/gpt-5.6-luna` | three rungs; floor → `gpt-5.6-terra` |
| anything else | — | — | `ABSENT` is the **correct** answer |

Step 6 must always be `NONE`. A mixed provider prefix is the one failure that
matters — it silently dispatches subagents onto a provider the session is not
spending on, billing a second account.

The negative case is worth running whenever you happen to be authenticated on a
provider with no catalog: it must answer `ABSENT` rather than improvise a
ladder, which is the "say nothing rather than something wrong" rule holding.
With only the four catalogued providers logged in there is nothing to point it
at — `buildLadder` returning `null` for `openrouter` and `anthropic` is asserted
by the unit test instead, so nothing is left unverified.

> This table duplicates `CATALOGS` in `extensions/model-ladder.ts`. It is a
> human checklist, not an asserted fixture — update it when the catalog
> changes. `tests/model-ladder.test.mjs` byte-pins the real rung strings, so
> the code is the authority and this table is the convenience.

## Reading the answer

**A pass looks byte-exact in prose.** Em dashes survive as `—`, and the
distinctive tails reproduce (`Thinking cannot be disabled on this model.`,
`the flash tier: cheap and fast`). That exactness is the signal — a
confabulating model gets the model *names* right and the wording wrong.

**Missing backticks and renumbered rungs are rendering artifacts, not
failures.** Interactively, pi renders markdown, so `` `qwen3.6-flash` ``
displays as styled inline code and the backticks vanish when you copy plain
text out of the TUI; the model also tends to fold the rungs into its own answer
numbering. Neither is evidence of a paraphrase — judge the *prose* instead.
The `-p` form above sidesteps this entirely: it prints raw text, and a passing
run reproduces the backticks and the `1. `/`2. `/`3. ` prefixes byte-exact. Use
it when you want a copy-paste you can diff against `CATALOGS` directly.

**`ABSENT` on a provider that should have a catalog** means the extension is
not loaded, not that the catalog is wrong. Check `pi list`, then the
`extensions` array in `~/.pi/agent/settings.json` against
`pi/settings.example.json`.

## Provider notes

`qwen-token-plan` grants six text models while pi's bundled catalog lists
fifteen, so a manual `/model` pick can land on a model the plan does not
entitle and fail at the API. The ladder's "Dispatch only models from this list"
clause is what keeps *subagent dispatch* inside the entitlement — it cannot
constrain your own `/model` choice. See the Qwen Token Plan specifics note in
[README.md](README.md).
