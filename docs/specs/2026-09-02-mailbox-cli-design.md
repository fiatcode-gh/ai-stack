# Mailbox CLI: steadier hands for the flow-mailbox protocol

Date: 2026-09-02. Approved by the user in session. Companion to
`docs/specs/2026-09-01-flow-ldd-merge-design.md` (which created
flow-mailbox); changes nothing about the protocol's floor.

## Decision context

Roughly half the field lessons in
`shared/skills/flow-mailbox/references/mailbox-protocol.md` are shell-fumble
scars: anchored-edit corruption, mangled heredocs, hand-typed drifting
timestamps, cursor bookkeeping mistakes. A tool can enforce those invariants
mechanically. An MCP server was considered and deferred (see "Deferred"
below): it cannot wake an idle session on any current harness, it adds a
registration burden to both harnesses, and by the protocol's own vocabulary
it is an upgrade tier. The chosen shape is a CLI whose contract doubles as
the seam for a future MCP veneer.

## Scope

One dependency-free POSIX sh tool, `mailbox`, shipped inside the skill at
`shared/skills/flow-mailbox/scripts/mailbox`, shellcheck-clean.

- The mailbox files stay the wire format and the floor. A session without
  the tool follows the prose exactly as today. The CLI is the preferred
  hands, never a requirement — harness-agnosticism is untouched.
- The tool never repairs another side's file, never edits an entry, never
  deletes. Repair stays governed by the protocol's existing sanction.

## Commands

Channel directory always passed explicitly; role always named.

- `mailbox init --home <mailbox home>` — create the home, seed the
  dispatcher stamp guard once (`[ -f .dispatcher-mail-delivered ] || touch
  .dispatcher-mail-delivered`).
- `mailbox append --as dispatcher|worker --dir <channel>
  --disposed-through <N|none>` — body from stdin or `--file <path>`.
  Computes the next sequence number by counting its own file's `## `
  headers, stamps from the clock (`date -Is`), writes header + body +
  cursor trailer with a true append (`>>`), then verifies its own header is
  the last in the file. Refuses to run without `--disposed-through`: what
  the caller has read is a claim only the caller can make.
- `mailbox check --as <role> --dir <channel>` — prints the other side's
  entries whose sequence number exceeds the caller's last recorded
  disposed-through cursor. Sequence comparison only, never timestamps.
- `mailbox wait --as <role> --dir <channel> [--timeout 570]` — the bounded
  foreground poll, self-stamping at fire time.
- `mailbox watch --as <role> (--home <mailbox home> | --dir <channel>)
  [--timeout 3600]` — the standing watch loop with the missing-stamp epoch
  guard built in; the dispatcher form watches the home tree, the worker
  form watches its channel. Launched by the agent as a background task,
  exactly as the protocol says today.

No `report` command: `REPORT.md` is one plain file write.

Exit codes are the contract (and the future MCP seam): 0 ok or mail
delivered · 1 no new mail · 2 refused (bad arguments, missing cursor,
failed last-header verification) · 124 timeout.

## Protocol document changes

`references/mailbox-protocol.md` stays normative and complete for the file
format (it is the floor). The mechanics rules gain a short pointer that the
shipped CLI enforces them — prefer it when the skill directory is
reachable. Field-lesson wording and its test pins stay verbatim.

## Testing

- `tests/flow-mailbox-cli.test.sh`, in the repo's `.test.sh` pattern,
  behavioral: sequence and cursor discipline on append; refusal without a
  cursor (exit 2); last-header verification catches a mangled write; check
  detects mail by sequence, including a touched-but-unread file; wait exits
  0 on delivery and 124 on timeout with correct self-stamping (short
  timeouts in the test); watch fires on mail and initializes a missing
  stamp to the epoch instead of erroring.
- `tests/flow-mailbox.test.mjs` gains a pin that the protocol names the
  CLI, and one that `scripts/mailbox` exists and is executable.
- shellcheck over the script if shellcheck is available in the environment;
  the test skips with a note when it is not.

## Deferred: the MCP veneer

Recorded, not designed: a stdio MCP server whose tools map one-to-one onto
the CLI commands and shell out to them, packaged only if a shell-less
harness ever joins the stack. It must stay a per-session subprocess with
all state in the mailbox files — the protocol's broker rejection stands.
The CLI's exit-code/stdout contract above is the seam; nothing in the CLI
may grow MCP-specific behavior ahead of that need.

## Out of scope

- Any change to the mailbox file format or the protocol's rules.
- Waking an idle session by any new mechanism.
- A `report` command, message encryption, locking, or multi-writer support.

## As built (2026-09-02, post-review)

The build kept every contract above. Approved refinements, decided in the
epic's decision log rather than by silent edit:

- Entry headers are matched as `## <seq> — ` (sequence number and em dash
  required), so a body line starting with `## ` alone never counts.
- `append` also refuses (exit 2): a mis-numbered own file (last header's
  number != header count), an empty body, a missing channel directory, and
  a body line shaped like an entry header (refused before anything is
  written — an escape does not exist in the wire format, so quote headers
  indented).
- `check`'s exit gate and its printed window ask the same question: new
  mail exists exactly when some entry's sequence number passes the cursor.
- `--timeout` must be greater than zero (GNU timeout reads 0 as unbounded).
- `wait` and `watch` refuse (exit 2) when the environment's `timeout` does
  not support `--foreground`, rather than exiting 1 and impersonating a
  quiet mailbox. The flag is never dropped.
- `date -Is` failure is a refusal with an append-by-hand message, never a
  fallback to another timestamp shape.
- The cursor trailer is written canonically (`disposed through <other side>
  entry N` / `entry: none yet`) and parsed tolerantly on read.

## Adoption fix (2026-09-02, after the field)

Two sessions ran channels by hand after the tool shipped. Three layers, none
of them the tool itself:

- Its only mention was one hedged paragraph at the end of the protocol's
  mechanics section — no path, no command, no imperative — surrounded by
  300 lines of copy-ready plain shell.
- A build session structurally never saw it: `build-prompt.md` states that
  the worker reads the prompt, not the references, and its copy-verbatim
  list enumerated the prose mechanics without the tool.
- The pins asserted only that the string appeared and the file was
  executable, so adoption could be zero with a green suite.

The by-hand prose stays as the floor — the floor/upgrade doctrine requires
every mechanic to survive an unreachable skill directory — and the tool now
comes first wherever it applies:

- A `## The shipped tool` section, met before any by-hand mechanic, with the
  imperative, the not-on-`PATH` resolution rule, the command list, and the
  0/1/2/124 exit contract.
- Every mechanic names its command inline: `append` at the entry format,
  `check` at the freshness bullet, `wait` at the blocked poll, `watch` and
  `init` at the standing watch.
- The dispatcher states the tool's absolute path in entry 1 of
  `dispatcher.md`, and the build prompt's copy-verbatim list carries the
  command list at its head — the worker cannot discover either on its own.
- Pins in both suites now cover the imperative, the path rule, one command
  per mechanic, the exit contract, and the build prompt's two duties.
