# Model ladder — live injection check

A paste-in prompt that confirms `extensions/model-ladder.ts` is actually loaded
and firing in a pi session, plus how to grade the answer against `CATALOGS`.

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

4. Quote verbatim the sentence containing "is the ceiling". If no such
   sentence appears, say ABSENT.

5. Quote verbatim the sentence starting "This ladder lists". If no such
   sentence appears, say ABSENT.

6. Quote verbatim the clause naming which model the mid-tier floor maps to.

7. List any model in those rungs whose provider prefix differs from the others.
   If none, say NONE.

Output only the seven answers. No commentary, no explanation, no preamble.
```

## Running it

Interactively: `/model` onto the provider you want to check, then paste the
prompt. Any turn works — `before_agent_start` fires once per turn, so the
catalog follows a mid-session `/model` switch with no restart.

Non-interactively, one provider per invocation:

```sh
pi -p --provider qwen-token-plan --model qwen3.7-max --no-session --no-tools "$(cat pi/docs/LADDER-CHECK-PROMPT.txt)"
```

`--no-tools` keeps it cheap; `--no-session` keeps the check out of session
history. If you would rather not keep a separate prompt file, paste the prompt
inline as a quoted heredoc.

## Grading

`CATALOGS` in `extensions/model-ladder.ts` is the only source for what a correct
answer looks like, but the injected ladder is the slice at and below the
session's rung — grade against that slice, not the whole catalog. Read the
entry for the provider you are checking: step 2 must reproduce the slice's rung
lines renumbered from 1; step 3 must name the slice's cheapest rung — always
the catalog's last rung; step 4 must name the session's rung as the ceiling;
step 5's count must equal the slice length; step 6 must name `mid`.

This section deliberately carries no copy of those values. The `-p` form above
prints raw text, so the useful move is to diff its output against `CATALOGS`
directly rather than against a transcription that can drift from it.

A provider with a `CATALOGS` entry answers `PRESENT` whenever the session runs
on a rung with at least one rung below it. On the cheapest rung it answers
`ABSENT` — the directive under the other heading — and any provider without an
entry answers `ABSENT` too; both are the **correct** result, not a failure.
The answer therefore depends on the live model: a top-rung session shows three
rungs, a mid session shows two renumbered from 1, and the `--model qwen3.7-max`
example above exercises the two-rung slice by construction.

Step 7 must always be `NONE`. A mixed provider prefix is the one failure that
matters — it silently dispatches subagents onto a provider the session is not
spending on, billing a second account.

The negative case is worth running whenever you happen to be authenticated on a
provider with no catalog: it must answer `ABSENT` rather than improvise a
ladder, which is the "say nothing rather than something wrong" rule holding for
the rungs. `ABSENT` here does not mean nothing was injected — an uncurated
provider with a live model id gets the single-model directive under a different
heading, exactly like a non-rung session on a catalogued provider (see Provider
notes). To see that text, ask for the
`"# Models on this harness (single-model session)"` heading instead. Only an
uncurated provider whose live model id is unknown injects nothing at all;
`buildLadder` returning `null` for bare `openrouter` and `anthropic` is asserted
by the unit test, so nothing is left unverified.

## Reading the answer

**A pass looks byte-exact in prose.** Em dashes survive as `—`, and the
distinctive tails reproduce (`the flash tier: cheap and fast`). That
exactness is the signal — a
confabulating model gets the model *names* right and the wording wrong.

**Missing backticks and renumbered rungs are rendering artifacts, not
failures.** Interactively, pi renders markdown, so `` `qwen3.6-flash` ``
displays as styled inline code and the backticks vanish when you copy plain
text out of the TUI; the model also tends to fold the rungs into its own answer
numbering. Neither is evidence of a paraphrase — judge the *prose* instead.
The `-p` form above sidesteps this entirely: it prints raw text, and a passing
run reproduces the backticks and the rung number prefixes byte-exact. Use
it when you want a copy-paste you can diff against `CATALOGS` directly.

**`ABSENT` on a provider that should have a catalog** means the extension is
not loaded, not that the catalog is wrong. Check `pi list`, then the
`extensions` array in `~/.pi/agent/settings.json` against
`pi/settings.example.json`.

## Provider notes

`qwen-token-plan` grants seven text models; the `qwen-token-plan-catalog.ts`
extension replaces pi's bundled catalog so `/model` already lists only what
the plan entitles. A manual `/model` pick will therefore stay inside the
entitlement. The ladder's "Dispatch only models from this list" clause is the
belt to those suspenders for *subagent dispatch*. See the Qwen Token Plan
specifics note in [README.md](../README.md).

A non-rung session on a catalogued provider — e.g. `qwen-token-plan`'s default
`deepseek-v4-flash-0731` — injects the single-model directive under a different
heading, so this prompt's question 1 answers `ABSENT`. That is the correct
result, not a failure. A session on an uncurated provider such as `deepseek`
answers `ABSENT` for the same reason and gets the same directive, as does a
session on a curated provider's cheapest rung — one rung cannot be ranked.
