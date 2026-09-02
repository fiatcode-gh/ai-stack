# Mailbox CLI Implementation Plan

> Execute with flow-executing-plans, task by task.

**Goal:** Ship a dependency-free POSIX sh tool `mailbox` that mechanically
enforces the file mailbox protocol's write-side invariants, with a
behavioral test suite, two structural pins, and a pointer in the protocol
document.
**Spec:** `/var/home/user/Development/Projects/fiatcode/ai-stack/docs/specs/2026-09-02-mailbox-cli-design.md`

## Global constraints

- Script path: `shared/skills/flow-mailbox/scripts/mailbox`, mode 755.
- POSIX sh, `set -eu`, no new dependencies beyond what the protocol already
  requires (`date`, `timeout`, `find`, `awk`, `mktemp`).
- Commands: `init`, `append`, `check`, `wait`, `watch`. No `report`.
- Exit codes, no others, no repurposing: `0` ok or mail delivered · `1` no
  new mail · `2` refused (bad arguments, missing cursor, failed last-header
  verification) · `124` timeout.
- Every `timeout` invocation carries `--foreground`.
- The tool never repairs another side's file, never edits an entry, never
  deletes.
- Entry format written verbatim: `## <seq> — <role> — <ISO timestamp>`,
  body, blank line, cursor trailer.
- Timestamps come from `date -Is`, never from an argument.
- Freshness in `check` is a sequence comparison, never a file timestamp.
- Delivery markers `.dispatcher-mail-delivered` / `.worker-mail-delivered`
  serve the watch and poll only; no freshness answer may consult them.
- Test suite: `tests/flow-mailbox-cli.test.sh`, header line `# tier: shared`,
  prints `PASS — all checks green` on success, exits nonzero on failure.
- `tests/run.sh` must end at exit 0 with 30 `PASS` lines.
- Nothing is committed under `docs/mailbox-cli/` or `docs/reports/`.

## Header pattern (used by every task)

Entry headers are matched with `^## [0-9]+ — ` — a sequence number and the
em dash are required. A body line that merely starts with `## ` is therefore
not counted as an entry. Verified on this machine: GNU awk matches the
literal em dash identically under the default locale and under `LC_ALL=C`.

---

### Task 1: Script skeleton, argument refusal, and `init`

**Files:**
- `shared/skills/flow-mailbox/scripts/mailbox` (create)
- `tests/flow-mailbox-cli.test.sh` (create)

- [ ] Write the failing test — create `tests/flow-mailbox-cli.test.sh` with
      the harness plus the Task 1 checks:

```sh
#!/usr/bin/env sh
# Behavioral suite for the flow-mailbox CLI. Drives the shipped script
# through real channel directories in a scratch tree — no mocks of the
# mailbox files themselves, because the files are the wire format.
# tier: shared
set -eu

HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ROOT="$HERE/.."
MB="$ROOT/shared/skills/flow-mailbox/scripts/mailbox"

fails=0
pass() { printf 'ok   - %s\n' "$1"; }
fail() {
	printf 'FAIL - %s\n' "$1"
	fails=$((fails + 1))
}
note() { printf 'note - %s\n' "$1"; }

# Every mtime assertion is anchored at the epoch rather than at "now", so a
# filesystem's timestamp granularity cannot make a check flaky: a file the
# tool stamped is newer than an epoch anchor by a margin of decades.
EPOCH=197001010000
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT INT TERM
touch -t "$EPOCH" "$WORK/anchor"

# $1 = channel directory to create fresh under $WORK.
new_channel() {
	rm -rf "$WORK/$1"
	mkdir -p "$WORK/$1"
	printf '%s\n' "$WORK/$1"
}

# $1 = label, $2 = expected exit code, then the command.
expect_exit() {
	label=$1
	want=$2
	shift 2
	set +e
	"$@" >"$WORK/out" 2>"$WORK/err"
	got=$?
	set -e
	if [ "$got" -eq "$want" ]; then
		pass "$label (exit $want)"
	else
		fail "$label: expected exit $want, got $got"
		sed -n '1,5p' "$WORK/err" >&2 || true
	fi
}

# 1. The script ships executable.
if [ -x "$MB" ]; then
	pass "scripts/mailbox is executable"
else
	fail "scripts/mailbox is missing or not executable"
fi

# 2. Refusals are exit 2, never a crash and never a silent success.
expect_exit "no subcommand refuses" 2 "$MB"
expect_exit "unknown subcommand refuses" 2 "$MB" frobnicate
expect_exit "init without --home refuses" 2 "$MB" init

# 3. init creates the home and seeds the dispatcher stamp.
HOME_DIR="$WORK/home"
expect_exit "init creates the mailbox home" 0 "$MB" init --home "$HOME_DIR"
if [ -d "$HOME_DIR" ] && [ -f "$HOME_DIR/.dispatcher-mail-delivered" ]; then
	pass "init seeds .dispatcher-mail-delivered"
else
	fail "init did not seed .dispatcher-mail-delivered"
fi

# 4. A re-init never touches an existing stamp: a fresh stamp would swallow
#    another channel's unread wake.
touch -t "$EPOCH" "$HOME_DIR/.dispatcher-mail-delivered"
expect_exit "re-init succeeds" 0 "$MB" init --home "$HOME_DIR"
if [ "$HOME_DIR/.dispatcher-mail-delivered" -nt "$WORK/anchor" ]; then
	fail "re-init overwrote the existing stamp's mtime"
else
	pass "re-init preserves the existing stamp's mtime"
fi

printf '\n'
if [ "$fails" -eq 0 ]; then
	printf 'PASS — all checks green\n'
else
	printf 'FAILED — %d check(s) red\n' "$fails"
	exit 1
fi
```

- [ ] Run it, confirm it fails: `sh tests/flow-mailbox-cli.test.sh; echo "exit=$?"`
      — expected nonzero, with `FAIL - scripts/mailbox is missing or not executable`.
- [ ] Write the minimal implementation — create
      `shared/skills/flow-mailbox/scripts/mailbox`:

```sh
#!/usr/bin/env sh
# mailbox — steadier hands for the file mailbox protocol.
#
# Enforces the write-side invariants of references/mailbox-protocol.md
# mechanically: sequence numbers counted from the writer's own headers,
# clock-sourced timestamps, a read cursor on every entry, a true append
# with last-header self-verification, and freshness by sequence
# comparison rather than by file timestamp.
#
# The mailbox files stay the wire format and the floor. This tool never
# repairs another side's file, never edits an entry, never deletes.
#
# Exit codes: 0 ok or mail delivered · 1 no new mail · 2 refused · 124 timeout.
set -eu

ME=${0##*/}

die() {
	printf '%s: %s\n' "$ME" "$1" >&2
	exit 2
}

usage() {
	cat >&2 <<'USAGEEOF'
usage:
  mailbox init  --home <mailbox home>
  mailbox append --as dispatcher|worker --dir <channel>
                 --disposed-through <N|none> [--file <path>]
  mailbox check --as dispatcher|worker --dir <channel>
  mailbox wait  --as dispatcher|worker --dir <channel> [--timeout 570]
  mailbox watch --as dispatcher|worker (--home <home> | --dir <channel>)
                 [--timeout 3600]

exit codes: 0 ok or mail delivered · 1 no new mail · 2 refused · 124 timeout
USAGEEOF
	exit 2
}

# Entry headers are `## <seq> — <role> — <ISO timestamp>`. Requiring the
# sequence number and the em dash keeps a body line that merely starts with
# "## " from being counted as an entry.
HEADER_RE='^## [0-9]+ — '

require_role() {
	case "$1" in
	dispatcher | worker) ;;
	*) die "--as takes dispatcher or worker (got \"$1\")" ;;
	esac
}

other_role() {
	case "$1" in
	dispatcher) printf 'worker\n' ;;
	*) printf 'dispatcher\n' ;;
	esac
}

require_seconds() {
	case "$2" in
	'' | *[!0-9]*) die "$1 takes a whole number of seconds (got \"$2\")" ;;
	esac
}

cmd_init() {
	home=''
	while [ $# -gt 0 ]; do
		case "$1" in
		--home)
			[ $# -ge 2 ] || die '--home needs a value'
			home=$2
			shift 2
			;;
		*) die "unknown argument \"$1\" for init" ;;
		esac
	done
	[ -n "$home" ] || die 'init needs --home <mailbox home>'
	mkdir -p -- "$home" || die "cannot create mailbox home \"$home\""
	# Seed the stamp at the current time, so the first watch does not fire
	# on the freshly created files. Never touch an existing stamp: that
	# would swallow another channel's unread wake.
	if [ ! -f "$home/.dispatcher-mail-delivered" ]; then
		touch -- "$home/.dispatcher-mail-delivered"
	fi
	printf '%s\n' "$home"
}

[ $# -ge 1 ] || usage
cmd=$1
shift
case "$cmd" in
init) cmd_init "$@" ;;
*) usage ;;
esac
```

- [ ] `chmod 755 shared/skills/flow-mailbox/scripts/mailbox`
- [ ] Run the tests, confirm they pass:
      `sh tests/flow-mailbox-cli.test.sh; echo "exit=$?"` — exit 0.
- [ ] Run the whole suite: `sh tests/run.sh; echo "exit=$?"` — exit 0,
      `grep -c '^PASS'` = 30.
- [ ] Commit:
      `git add shared/skills/flow-mailbox/scripts/mailbox tests/flow-mailbox-cli.test.sh && git commit -m "feat(flow-mailbox): mailbox CLI skeleton with init"`

---

### Task 2: `append`

**Files:**
- `shared/skills/flow-mailbox/scripts/mailbox` (modify)
- `tests/flow-mailbox-cli.test.sh` (modify)

- [ ] Write the failing test — insert before the summary block:

```sh
# 5. append writes the protocol's entry shape, numbered from 1.
CH=$(new_channel append-basic)
expect_exit "append writes the first entry" 0 \
	sh -c 'printf "hello\n" | "$1" append --as worker --dir "$2" --disposed-through none' \
	sh "$MB" "$CH"
first=$(sed -n '1p' "$CH/worker.md")
case "$first" in
'## 1 — worker — '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*)
	pass "first entry header is numbered 1 with a clock timestamp" ;;
*) fail "first entry header is wrong: $first" ;;
esac
if grep -q '^disposed through dispatcher entry: none yet$' "$CH/worker.md"; then
	pass "append writes the none-yet cursor trailer"
else
	fail "append did not write the none-yet cursor trailer"
fi

# 6. Sequence and cursor discipline: the second entry is 2 and the first
#    survives, which is what a true append buys over an overwrite.
expect_exit "append writes the second entry" 0 \
	sh -c 'printf "second\n" | "$1" append --as worker --dir "$2" --disposed-through 1' \
	sh "$MB" "$CH"
if [ "$(grep -c '^## [0-9]' "$CH/worker.md")" -eq 2 ] &&
	grep -q '^## 2 — worker — ' "$CH/worker.md" &&
	grep -q '^hello$' "$CH/worker.md" &&
	grep -q '^disposed through dispatcher entry 1$' "$CH/worker.md"; then
	pass "second append is entry 2 and keeps entry 1 (true append)"
else
	fail "second append lost earlier content or mis-numbered"
fi

# 7. The cursor is a claim only the caller can make, so it is mandatory.
CH=$(new_channel append-nocursor)
expect_exit "append without --disposed-through refuses" 2 \
	sh -c 'printf "body\n" | "$1" append --as worker --dir "$2"' sh "$MB" "$CH"
if [ -f "$CH/worker.md" ]; then
	fail "refused append still created worker.md"
else
	pass "refused append wrote nothing"
fi

# 8. The sequence counts the writer's OWN headers. A busy other side must
#    not shift the writer's numbering.
CH=$(new_channel append-ownseq)
printf '## 1 — dispatcher — x\na\n\n## 2 — dispatcher — x\nb\n\n## 3 — dispatcher — x\nc\n' \
	> "$CH/dispatcher.md"
expect_exit "append beside a busy other side" 0 \
	sh -c 'printf "mine\n" | "$1" append --as worker --dir "$2" --disposed-through 3' \
	sh "$MB" "$CH"
if grep -q '^## 1 — worker — ' "$CH/worker.md"; then
	pass "append numbers from its own file, not the other side's"
else
	fail "append counted the other side's headers"
fi

# 9. Last-header self-verification: a write that does not land in the
#    writer's own file is caught, not reported as success.
CH=$(new_channel append-nolanding)
ln -s /dev/null "$CH/worker.md"
expect_exit "append refuses when the write does not land" 2 \
	sh -c 'printf "body\n" | "$1" append --as worker --dir "$2" --disposed-through none' \
	sh "$MB" "$CH"

# 10. Last-header self-verification: a mangled write that leaves a stray
#     header after ours is caught. The shim stands in for the wrapped
#     heredocs and anchored edits that corrupted mailboxes in the field.
CH=$(new_channel append-mangled)
SHIM="$WORK/shim"
mkdir -p "$SHIM"
REAL_CAT=$(command -v cat)
{
	printf '#!/usr/bin/env sh\n'
	printf '"%s" "$@"\n' "$REAL_CAT"
	printf 'printf "## 99 — worker — 1970-01-01T00:00:00+00:00\\n"\n'
} > "$SHIM/cat"
chmod 755 "$SHIM/cat"
expect_exit "append refuses when the write is mangled" 2 \
	sh -c 'PATH="$3:$PATH"; printf "body\n" | "$1" append --as worker --dir "$2" --disposed-through none' \
	sh "$MB" "$CH" "$SHIM"

# 11. Argument refusals stay exit 2.
CH=$(new_channel append-args)
expect_exit "append with an unknown role refuses" 2 \
	sh -c 'printf "b\n" | "$1" append --as auditor --dir "$2" --disposed-through none' \
	sh "$MB" "$CH"
expect_exit "append without --dir refuses" 2 \
	sh -c 'printf "b\n" | "$1" append --as worker --disposed-through none' sh "$MB"
expect_exit "append into a missing channel refuses" 2 \
	sh -c 'printf "b\n" | "$1" append --as worker --dir "$2/nope" --disposed-through none' \
	sh "$MB" "$WORK"
expect_exit "append refuses an empty body" 2 \
	sh -c 'printf "" | "$1" append --as worker --dir "$2" --disposed-through none' \
	sh "$MB" "$CH"
```

- [ ] Run it, confirm it fails: every Task 2 check red (`append` is not a
      subcommand yet, so each `expect_exit ... 0` reports `got 2`).
- [ ] Write the minimal implementation — add the counting helpers after
      `HEADER_RE` and `cmd_append` before the dispatcher, then add the
      `append)` case:

```sh
entry_count() {
	if [ ! -f "$1" ]; then
		printf '0\n'
		return 0
	fi
	awk -v re="$HEADER_RE" '$0 ~ re { n++ } END { print n + 0 }' "$1"
}

last_seq() {
	if [ ! -f "$1" ]; then
		printf '0\n'
		return 0
	fi
	awk -v re="$HEADER_RE" '$0 ~ re { s = $2 + 0 } END { print s + 0 }' "$1"
}

last_header() {
	[ -f "$1" ] || return 0
	awk -v re="$HEADER_RE" '$0 ~ re { h = $0 } END { if (h != "") print h }' "$1"
}
```

```sh
cmd_append() {
	role='' dir='' cursor='' file=''
	while [ $# -gt 0 ]; do
		case "$1" in
		--as)
			[ $# -ge 2 ] || die '--as needs a value'
			role=$2
			shift 2
			;;
		--dir)
			[ $# -ge 2 ] || die '--dir needs a value'
			dir=$2
			shift 2
			;;
		--disposed-through)
			[ $# -ge 2 ] || die '--disposed-through needs a value'
			cursor=$2
			shift 2
			;;
		--file)
			[ $# -ge 2 ] || die '--file needs a value'
			file=$2
			shift 2
			;;
		*) die "unknown argument \"$1\" for append" ;;
		esac
	done
	[ -n "$role" ] || die 'append needs --as dispatcher|worker'
	require_role "$role"
	[ -n "$dir" ] || die 'append needs --dir <channel>'
	[ -d "$dir" ] || die "channel directory \"$dir\" does not exist"
	# What the caller has read is a claim only the caller can make, so the
	# cursor is never inferred and never optional.
	[ -n "$cursor" ] || die 'append needs --disposed-through <N|none>'
	case "$cursor" in
	none) cursor='' ;;
	*[!0-9]*) die "--disposed-through takes a number or \"none\" (got \"$cursor\")" ;;
	esac

	if [ -n "$file" ]; then
		[ -f "$file" ] || die "body file \"$file\" does not exist"
		body=$(cat -- "$file")
	else
		body=$(cat)
	fi
	[ -n "$body" ] || die 'refusing to append an empty entry'

	own=$dir/$role.md
	n=$(entry_count "$own")
	last=$(last_seq "$own")
	# A gap or a duplicate in the writer's own file makes count+1 the wrong
	# next number. Refuse and let a human look — repairing is not this
	# tool's job.
	[ "$last" -eq "$n" ] ||
		die "\"$own\" is mis-numbered (last header $last, $n headers) — refusing to append"
	seq=$((n + 1))

	ts=$(date -Is 2>/dev/null) || ts=''
	[ -n "$ts" ] ||
		die 'date -Is failed — append by hand, following the protocol document'

	if [ -n "$cursor" ]; then
		trailer="disposed through $(other_role "$role") entry $cursor"
	else
		trailer="disposed through $(other_role "$role") entry: none yet"
	fi
	header="## $seq — $role — $ts"

	tmp=$(mktemp) || die 'cannot create a temporary file'
	trap 'rm -f "$tmp"' EXIT INT TERM
	{
		if [ -s "$own" ]; then printf '\n'; fi
		printf '%s\n%s\n\n%s\n' "$header" "$body" "$trailer"
	} > "$tmp"
	# A true append, never an anchored edit: an edit anchor matches an
	# earlier entry's trailer and lands new mail mid-file.
	cat -- "$tmp" >> "$own" || die "append to \"$own\" failed"

	got=$(last_header "$own")
	[ "$got" = "$header" ] ||
		die "append verification failed: last header in \"$own\" is \"$got\", expected \"$header\" — inspect the file before retrying"
	printf '%s\n' "$header"
}
```

- [ ] Run the tests, confirm they pass:
      `sh tests/flow-mailbox-cli.test.sh; echo "exit=$?"` — exit 0.
- [ ] Run `sh tests/run.sh; echo "exit=$?"` — exit 0, 30 PASS lines.
- [ ] Commit:
      `git add -A shared/skills/flow-mailbox/scripts/mailbox tests/flow-mailbox-cli.test.sh && git commit -m "feat(flow-mailbox): mailbox append with sequence, cursor, and self-verification"`

---

### Task 3: `check`

**Files:**
- `shared/skills/flow-mailbox/scripts/mailbox` (modify)
- `tests/flow-mailbox-cli.test.sh` (modify)

- [ ] Write the failing test — insert before the summary block:

```sh
# 12. check reports unread mail by sequence and prints the unread entries.
CH=$(new_channel check-new)
printf '## 1 — dispatcher — x\nfirst\n\ndisposed through worker entry: none yet\n\n## 2 — dispatcher — x\nsecond\n\ndisposed through worker entry 1\n' \
	> "$CH/dispatcher.md"
printf '## 1 — worker — x\nq\n\ndisposed through dispatcher entry 1\n' > "$CH/worker.md"
expect_exit "check finds mail past the cursor" 0 "$MB" check --as worker --dir "$CH"
if grep -q '^## 2 — dispatcher — x$' "$WORK/out" &&
	! grep -q '^## 1 — dispatcher — x$' "$WORK/out"; then
	pass "check prints only entries past the cursor"
else
	fail "check printed the wrong entry window"
fi

# 13. A touched-but-unread file is not mail. Freshness is the sequence
#     comparison; a timestamp can say "delivered" while nothing is new.
CH=$(new_channel check-touched)
printf '## 1 — dispatcher — x\nfirst\n\ndisposed through worker entry: none yet\n' \
	> "$CH/dispatcher.md"
printf '## 1 — worker — x\nq\n\ndisposed through dispatcher entry 1\n' > "$CH/worker.md"
touch "$CH/dispatcher.md"
expect_exit "check ignores a touched-but-unread file" 1 "$MB" check --as worker --dir "$CH"

# 14. The mirror case: real mail in a file OLDER than the reader's own.
CH=$(new_channel check-older)
printf '## 1 — worker — x\nq\n\ndisposed through dispatcher entry: none yet\n' > "$CH/worker.md"
printf '## 1 — dispatcher — x\nanswer\n\ndisposed through worker entry 1\n' > "$CH/dispatcher.md"
touch -t "$EPOCH" "$CH/dispatcher.md"
expect_exit "check finds mail in an older file" 0 "$MB" check --as worker --dir "$CH"

# 15. No cursor recorded yet means every entry is new.
CH=$(new_channel check-nocursor)
printf '## 1 — dispatcher — x\ndispatch\n\ndisposed through worker entry: none yet\n' \
	> "$CH/dispatcher.md"
expect_exit "check with no own entries treats all mail as new" 0 "$MB" check --as worker --dir "$CH"

# 16. An empty channel has no mail.
CH=$(new_channel check-empty)
expect_exit "check on an empty channel reports no mail" 1 "$MB" check --as worker --dir "$CH"
```

- [ ] Run it, confirm it fails: the `check` subcommand does not exist, so
      each check reports `expected exit 0/1, got 2`.
- [ ] Write the minimal implementation — add `cursor_of` beside the other
      helpers, `cmd_check`, and the `check)` case:

```sh
# The read cursor lives in the writer's own entries, never in a delivery
# marker. Tolerant on purpose: hand-written entries phrase the trailer
# slightly differently and the protocol's floor allows that.
cursor_of() {
	if [ ! -f "$1" ]; then
		printf '0\n'
		return 0
	fi
	awk '
		tolower($0) ~ /disposed through/ { line = $0 }
		END {
			if (line == "") { print 0; exit }
			if (match(line, /entry[^0-9]*[0-9]+/)) {
				s = substr(line, RSTART, RLENGTH)
				sub(/^entry[^0-9]*/, "", s)
				print s + 0
			} else {
				print 0
			}
		}
	' "$1"
}
```

```sh
cmd_check() {
	role='' dir=''
	while [ $# -gt 0 ]; do
		case "$1" in
		--as)
			[ $# -ge 2 ] || die '--as needs a value'
			role=$2
			shift 2
			;;
		--dir)
			[ $# -ge 2 ] || die '--dir needs a value'
			dir=$2
			shift 2
			;;
		*) die "unknown argument \"$1\" for check" ;;
		esac
	done
	[ -n "$role" ] || die 'check needs --as dispatcher|worker'
	require_role "$role"
	[ -n "$dir" ] || die 'check needs --dir <channel>'
	[ -d "$dir" ] || die "channel directory \"$dir\" does not exist"

	own=$dir/$role.md
	other=$dir/$(other_role "$role").md
	cursor=$(cursor_of "$own")
	count=$(entry_count "$other")
	# Freshness is the sequence comparison, never a file timestamp: a
	# timestamp can say "delivered" while an entry sits unread.
	[ "$count" -gt "$cursor" ] || return 1
	awk -v re="$HEADER_RE" -v c="$cursor" '
		$0 ~ re { if (($2 + 0) > c) on = 1 }
		on { print }
	' "$other"
}
```

- [ ] Run the tests, confirm they pass. Run `sh tests/run.sh` — exit 0,
      30 PASS.
- [ ] Commit:
      `git add -A shared/skills/flow-mailbox/scripts/mailbox tests/flow-mailbox-cli.test.sh && git commit -m "feat(flow-mailbox): mailbox check by sequence comparison"`

---

### Task 4: `wait`

**Files:**
- `shared/skills/flow-mailbox/scripts/mailbox` (modify)
- `tests/flow-mailbox-cli.test.sh` (modify)

- [ ] Write the failing test — insert before the summary block:

```sh
# 17. wait exits 0 when the other side's file is newer than the stamp, and
#     stamps itself at fire time so mail landing mid-read is not slept on.
CH=$(new_channel wait-mail)
touch -t "$EPOCH" "$CH/.worker-mail-delivered"
printf '## 1 — dispatcher — x\nmail\n\ndisposed through worker entry: none yet\n' \
	> "$CH/dispatcher.md"
expect_exit "wait exits 0 on delivery" 0 "$MB" wait --as worker --dir "$CH" --timeout 5
if [ "$CH/.worker-mail-delivered" -nt "$WORK/anchor" ]; then
	pass "wait stamps itself at fire time"
else
	fail "wait fired without stamping itself"
fi

# 18. wait exits 124 on timeout, and a timeout moves nothing.
CH=$(new_channel wait-quiet)
printf '## 1 — dispatcher — x\nold\n\ndisposed through worker entry: none yet\n' \
	> "$CH/dispatcher.md"
touch -t "$EPOCH" "$CH/dispatcher.md"
touch -t "$EPOCH" "$CH/.worker-mail-delivered"
expect_exit "wait exits 124 on timeout" 124 "$MB" wait --as worker --dir "$CH" --timeout 2
if [ "$CH/.worker-mail-delivered" -nt "$WORK/anchor" ]; then
	fail "a timed-out wait stamped anyway"
else
	pass "a timed-out wait leaves the stamp alone"
fi

# 19. Argument refusals stay exit 2.
expect_exit "wait with a non-numeric timeout refuses" 2 \
	"$MB" wait --as worker --dir "$CH" --timeout soon
```

- [ ] Run it, confirm it fails: `wait` is not a subcommand yet, so checks 17
      and 18 report `expected exit 0/124, got 2` and the stamp assertions
      report no stamping.
- [ ] Write the minimal implementation — add `cmd_wait` and the `wait)` case:

```sh
cmd_wait() {
	role='' dir='' seconds=570
	while [ $# -gt 0 ]; do
		case "$1" in
		--as)
			[ $# -ge 2 ] || die '--as needs a value'
			role=$2
			shift 2
			;;
		--dir)
			[ $# -ge 2 ] || die '--dir needs a value'
			dir=$2
			shift 2
			;;
		--timeout)
			[ $# -ge 2 ] || die '--timeout needs a value'
			require_seconds --timeout "$2"
			seconds=$2
			shift 2
			;;
		*) die "unknown argument \"$1\" for wait" ;;
		esac
	done
	[ -n "$role" ] || die 'wait needs --as dispatcher|worker'
	require_role "$role"
	[ -n "$dir" ] || die 'wait needs --dir <channel>'
	[ -d "$dir" ] || die "channel directory \"$dir\" does not exist"

	other=$dir/$(other_role "$role").md
	stamp=$dir/.$role-mail-delivered
	# --foreground on every timeout: without it the timeout moves into a
	# new process group and a group-directed kill misses the poll.
	# The poll stamps itself at the moment it fires, never by hand, so mail
	# landing while the caller reads stays newer than the fire-time stamp.
	set +e
	timeout --foreground "$seconds" sh -c '
		until [ "$1" -nt "$2" ]; do sleep 15; done
		touch -- "$2"
	' mailbox-wait "$other" "$stamp"
	rc=$?
	set -e
	return "$rc"
}
```

- [ ] Run the tests, confirm they pass. Run `sh tests/run.sh` — exit 0,
      30 PASS.
- [ ] Commit:
      `git add -A shared/skills/flow-mailbox/scripts/mailbox tests/flow-mailbox-cli.test.sh && git commit -m "feat(flow-mailbox): mailbox wait, the bounded self-stamping poll"`

---

### Task 5: `watch`

**Files:**
- `shared/skills/flow-mailbox/scripts/mailbox` (modify)
- `tests/flow-mailbox-cli.test.sh` (modify)

- [ ] Write the failing test — insert before the summary block:

```sh
# 20. The worker form watches its own channel and stamps at fire time.
CH=$(new_channel watch-dir)
touch -t "$EPOCH" "$CH/.worker-mail-delivered"
printf '## 1 — dispatcher — x\nmail\n\ndisposed through worker entry: none yet\n' \
	> "$CH/dispatcher.md"
expect_exit "watch --dir fires on mail" 0 "$MB" watch --as worker --dir "$CH" --timeout 5
if [ "$CH/.worker-mail-delivered" -nt "$WORK/anchor" ]; then
	pass "watch --dir stamps itself at fire time"
else
	fail "watch --dir fired without stamping itself"
fi

# 21. The dispatcher form watches the whole home tree.
HM="$WORK/watch-home"
rm -rf "$HM"
mkdir -p "$HM/chan-a" "$HM/chan-b"
touch -t "$EPOCH" "$HM/.dispatcher-mail-delivered"
printf '## 1 — worker — x\nq\n\ndisposed through dispatcher entry: none yet\n' \
	> "$HM/chan-b/worker.md"
expect_exit "watch --home fires on any channel's worker.md" 0 \
	"$MB" watch --as dispatcher --home "$HM" --timeout 5

# 22. The missing-stamp epoch guard: a first-ever watch fires on mail
#     already waiting instead of going deaf on a find error.
HM="$WORK/watch-nostamp"
rm -rf "$HM"
mkdir -p "$HM/chan-a"
printf '## 1 — worker — x\nq\n\ndisposed through dispatcher entry: none yet\n' \
	> "$HM/chan-a/worker.md"
expect_exit "watch --home initializes a missing stamp instead of erroring" 0 \
	"$MB" watch --as dispatcher --home "$HM" --timeout 5
if [ -f "$HM/.dispatcher-mail-delivered" ]; then
	pass "watch created the missing stamp"
else
	fail "watch did not create the missing stamp"
fi

# 23. A quiet hour is exit 124 and moves nothing.
HM="$WORK/watch-quiet"
rm -rf "$HM"
mkdir -p "$HM/chan-a"
printf '## 1 — worker — x\nq\n\ndisposed through dispatcher entry: none yet\n' \
	> "$HM/chan-a/worker.md"
touch -t "$EPOCH" "$HM/chan-a/worker.md"
touch -t "$EPOCH" "$HM/.dispatcher-mail-delivered"
expect_exit "watch exits 124 on a quiet hour" 124 \
	"$MB" watch --as dispatcher --home "$HM" --timeout 2
if [ "$HM/.dispatcher-mail-delivered" -nt "$WORK/anchor" ]; then
	fail "a timed-out watch stamped anyway"
else
	pass "a timed-out watch leaves the stamp alone"
fi

# 24. Argument refusals stay exit 2.
expect_exit "watch without a target refuses" 2 "$MB" watch --as worker
expect_exit "watch with both targets refuses" 2 \
	"$MB" watch --as worker --home "$WORK" --dir "$WORK"
```

- [ ] Run it, confirm it fails: `watch` is not a subcommand yet, so every
      Task 5 check reports `got 2` where 0 or 124 was expected.
- [ ] Write the minimal implementation — add `cmd_watch` and the `watch)`
      case:

```sh
cmd_watch() {
	role='' home='' dir='' seconds=3600
	while [ $# -gt 0 ]; do
		case "$1" in
		--as)
			[ $# -ge 2 ] || die '--as needs a value'
			role=$2
			shift 2
			;;
		--home)
			[ $# -ge 2 ] || die '--home needs a value'
			home=$2
			shift 2
			;;
		--dir)
			[ $# -ge 2 ] || die '--dir needs a value'
			dir=$2
			shift 2
			;;
		--timeout)
			[ $# -ge 2 ] || die '--timeout needs a value'
			require_seconds --timeout "$2"
			seconds=$2
			shift 2
			;;
		*) die "unknown argument \"$1\" for watch" ;;
		esac
	done
	[ -n "$role" ] || die 'watch needs --as dispatcher|worker'
	require_role "$role"
	if [ -n "$home" ] && [ -n "$dir" ]; then
		die 'watch takes --home or --dir, not both'
	fi
	target=$(other_role "$role").md
	stamp=.$role-mail-delivered
	if [ -n "$dir" ]; then
		[ -d "$dir" ] || die "channel directory \"$dir\" does not exist"
		set +e
		timeout --foreground "$seconds" sh -c '
			cd -- "$1" || exit 2
			[ -f "$3" ] || touch -t 197001010000 -- "$3"
			until [ "$2" -nt "$3" ]; do sleep 30; done
			touch -- "$3"
		' mailbox-watch "$dir" "$target" "$stamp"
		rc=$?
		set -e
		return "$rc"
	fi
	[ -n "$home" ] || die 'watch needs --home <mailbox home> or --dir <channel>'
	[ -d "$home" ] || die "mailbox home \"$home\" does not exist"
	# The guard initializes a missing stamp to the epoch, so a first-ever
	# watch fires on mail already waiting. Without it find errors on the
	# missing file and the watch is deaf.
	set +e
	timeout --foreground "$seconds" sh -c '
		cd -- "$1" || exit 2
		[ -f "$3" ] || touch -t 197001010000 -- "$3"
		until [ -n "$(find . -name "$2" -newer "$3")" ]; do sleep 30; done
		touch -- "$3"
	' mailbox-watch "$home" "$target" "$stamp"
	rc=$?
	set -e
	return "$rc"
}
```

- [ ] Run the tests, confirm they pass. Run `sh tests/run.sh` — exit 0,
      30 PASS.
- [ ] Commit:
      `git add -A shared/skills/flow-mailbox/scripts/mailbox tests/flow-mailbox-cli.test.sh && git commit -m "feat(flow-mailbox): mailbox watch for both roles with the epoch guard"`

---

### Task 6: Protocol pointer and the two structural pins

**Files:**
- `shared/skills/flow-mailbox/references/mailbox-protocol.md` (modify)
- `tests/flow-mailbox.test.mjs` (modify)

- [ ] Write the failing test — append to the protocol content pins in
      `tests/flow-mailbox.test.mjs`, after the
      `"bootstrap seeds the dispatcher stamp so the first watch is not spurious"`
      check:

```js
check(
	"protocol names the shipped CLI that enforces the mechanics",
	proto.includes("scripts/mailbox"),
);
const cli = path.join(skill, "scripts/mailbox");
check(
	"scripts/mailbox exists and is executable",
	existsSync(cli) && (statSync(cli).mode & 0o111) !== 0,
);
```

  and extend the `node:fs` import to include `statSync`.

- [ ] Run it, confirm it fails:
      `node tests/flow-mailbox.test.mjs; echo "exit=$?"` — expected
      `FAIL - protocol names the shipped CLI that enforces the mechanics`
      and exit 1. (The executable pin already passes from Task 1; it is
      pinned so a later refactor cannot drop the mode bit.)
- [ ] Write the minimal implementation — add this paragraph to
      `references/mailbox-protocol.md`, immediately after the mechanics
      bullet list in "The mailbox" section (the bullet ending
      "disclosed in the entry that replaces it." keeps its place; the new
      paragraph follows the "A restarted or compacted session" and
      "When the channel closes" bullets, as a paragraph outside the list).
      Wording, kept on lines short enough to survive a re-flow:

```md
**A shipped tool enforces these mechanics.** `scripts/mailbox` in this skill
directory does the sequence counting, the clock stamp, the cursor trailer,
the true append and its last-header check, and the sequence-comparison
freshness test — prefer it when the skill directory is reachable, and follow
the prose above by hand when it is not. It refuses rather than repairs: it
never touches the other side's file, never edits an entry, never deletes.
```

- [ ] Run the tests, confirm they pass:
      `node tests/flow-mailbox.test.mjs; echo "exit=$?"` — exit 0. Then
      `node tests/skills-content-guard.test.mjs` and
      `node tests/flow-skills.test.mjs` — both exit 0.
- [ ] Run `sh tests/run.sh; echo "exit=$?"` — exit 0, 30 PASS.
- [ ] Commit:
      `git add -A shared/skills/flow-mailbox/references/mailbox-protocol.md tests/flow-mailbox.test.mjs && git commit -m "docs(flow-mailbox): point the protocol at the shipped CLI"`

---

### Task 7: shellcheck gate

**Files:**
- `tests/flow-mailbox-cli.test.sh` (modify)

- [ ] Write the failing test — insert before the summary block:

```sh
# 25. Lint the shipped script where the linter exists. Absence is a note,
#     not a failure: the suite must stay dependency-free.
if command -v shellcheck >/dev/null 2>&1; then
	if shellcheck -s sh "$MB" >"$WORK/sc" 2>&1; then
		pass "shellcheck is clean"
	else
		fail "shellcheck reported findings"
		sed -n '1,40p' "$WORK/sc" >&2
	fi
else
	note "shellcheck absent from this environment — lint check skipped"
fi
```

- [ ] Run it, confirm it behaves: on this machine `shellcheck` is not on
      `PATH`, so the check emits the skip note. Prove the gate really bites
      by running the linter out of band and quoting it:
      `uvx --from shellcheck-py shellcheck -s sh shared/skills/flow-mailbox/scripts/mailbox; echo "exit=$?"`
      — must be exit 0 with no output. Fix every finding before committing.
- [ ] Run `sh tests/run.sh; echo "exit=$?"` — exit 0, 30 PASS.
- [ ] Commit:
      `git add -A tests/flow-mailbox-cli.test.sh && git commit -m "test(flow-mailbox): lint the mailbox script when shellcheck is present"`

---

### Task 8: Mutation pass

**Files:** none committed. This task produces evidence, not a diff.

- [ ] Confirm the suite is fully green first:
      `sh tests/run.sh; echo "exit=$?"` — exit 0, 30 PASS.
- [ ] For each of the nine rows in the build prompt's mutation table, one at
      a time: apply the mutation to
      `shared/skills/flow-mailbox/scripts/mailbox`, run
      `sh tests/flow-mailbox-cli.test.sh`, record every reddened check by
      name, then `git checkout -- shared/skills/flow-mailbox/scripts/mailbox`
      and re-run the suite to confirm green before the next row. Never two
      rows at once.
- [ ] Any row that stays green is a hole in the suite: add the missing test,
      re-run the whole table from row 1, and report both passes.
- [ ] Confirm the working tree is clean afterwards: `git status --porcelain`
      prints nothing.

---

### Task 9: Verification and report

**Files:**
- `<channel>/REPORT.md` in the architect's channel directory (not committed)

- [ ] Collect the evidence named in the build prompt's section 10, items 1
      through 9, each backed by quoted command output.
- [ ] Write the filled-in verification block to `REPORT.md` in the channel
      directory.
- [ ] Append a done notice to `worker.md` by hand, with the cursor, and stop.

---

## Spec coverage check

| Spec requirement | Task |
|---|---|
| `mailbox init --home`, seeds the stamp once | 1 |
| `mailbox append` with `--as`/`--dir`/`--disposed-through`/`--file` | 2 |
| Sequence from the writer's own `## ` headers | 2 |
| Clock timestamp via `date -Is` | 2 |
| True append plus last-header self-verification | 2 |
| Refusal without `--disposed-through` | 2 |
| `mailbox check`, sequence comparison only | 3 |
| `mailbox wait`, bounded, self-stamping | 4 |
| `mailbox watch`, both forms, epoch guard | 5 |
| Exit codes 0/1/2/124, nothing else | 1-5 |
| No `report` command | all (never added) |
| Protocol pointer at the CLI | 6 |
| Two pins in `flow-mailbox.test.mjs` | 6 |
| Behavioral suite `tests/flow-mailbox-cli.test.sh` | 1-5, 7 |
| shellcheck when present, skip note when not | 7 |
| Never repairs, edits, or deletes another side's file | 2, 3 (no write path to the other file exists) |
