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
# Tolerant reads below: a broken command must not abort the suite through
# `set -e` and hide every later check.
touch -t "$EPOCH" "$HOME_DIR/.dispatcher-mail-delivered" 2>/dev/null || true
expect_exit "re-init succeeds" 0 "$MB" init --home "$HOME_DIR"
if [ "$HOME_DIR/.dispatcher-mail-delivered" -nt "$WORK/anchor" ]; then
	fail "re-init overwrote the existing stamp's mtime"
else
	pass "re-init preserves the existing stamp's mtime"
fi

# 5. append writes the protocol's entry shape, numbered from 1.
CH=$(new_channel append-basic)
expect_exit "append writes the first entry" 0 \
	sh -c 'printf "hello\n" | "$1" append --as worker --dir "$2" --disposed-through none' \
	sh "$MB" "$CH"
first=$(sed -n '1p' "$CH/worker.md" 2>/dev/null || true)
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
# Mangle only the append, never the body read. The tool reads the body with
# a bare `cat` and appends with `cat -- <file>`, so keying on the presence of
# arguments keeps this test aimed at the POST-WRITE last-header check rather
# than at the pre-flight body scan, which would otherwise catch it first.
{
	printf '#!/usr/bin/env sh\n'
	printf '"%s" "$@"\n' "$REAL_CAT"
	printf '[ "$#" -gt 0 ] || exit 0\n'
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
# The gap must be decades wide, not sub-second: `-nt` compares whole
# seconds here, so two files written in the same instant look equal and
# the check would pass without proving anything.
touch -t "$EPOCH" "$CH/worker.md"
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

# 26. The exit gate and the printed window must answer the same question.
#     A duplicated sequence number inflates the header COUNT past the cursor
#     while no entry actually sits past it: the gate must not claim mail the
#     filter cannot print.
CH=$(new_channel check-duplicate)
printf '## 1 — dispatcher — x\nfirst\n\ndisposed through worker entry: none yet\n\n## 1 — dispatcher — x\nagain\n\ndisposed through worker entry: none yet\n' \
	> "$CH/dispatcher.md"
printf '## 1 — worker — x\nq\n\ndisposed through dispatcher entry 1\n' > "$CH/worker.md"
expect_exit "check reports no mail when no sequence passes the cursor" 1 \
	"$MB" check --as worker --dir "$CH"

# 27. The mirror failure, and the dangerous one: a gap makes the header count
#     lag the sequence, so counting would report "no mail" while a real entry
#     sits unread. Missed mail is the failure the protocol exists to prevent.
CH=$(new_channel check-gap)
printf '## 1 — dispatcher — x\nfirst\n\ndisposed through worker entry: none yet\n\n## 3 — dispatcher — x\nurgent\n\ndisposed through worker entry 1\n' \
	> "$CH/dispatcher.md"
printf '## 1 — worker — x\nq\n\ndisposed through dispatcher entry 2\n' > "$CH/worker.md"
expect_exit "check finds mail past the cursor across a gap" 0 \
	"$MB" check --as worker --dir "$CH"
if grep -q '^## 3 — dispatcher — x$' "$WORK/out"; then
	pass "check prints the entry sitting past a gap"
else
	fail "check did not print the unread entry past the gap"
fi

# 28. A body line shaped like an entry header must be refused BEFORE the
#     write. Caught only afterwards, the bad entry has already landed: the
#     verification dies, every later append refuses as mis-numbered, and the
#     channel is wedged with no sanctioned repair.
CH=$(new_channel append-fakeheader)
expect_exit "append refuses a body line shaped like a header" 2 \
	sh -c 'printf "quoting you:\n## 7 — worker — x\n" | "$1" append --as worker --dir "$2" --disposed-through none' \
	sh "$MB" "$CH"
if [ -f "$CH/worker.md" ]; then
	fail "the refused append still wrote to worker.md"
else
	pass "the refused append wrote nothing"
fi
expect_exit "the channel still takes a normal append afterwards" 0 \
	sh -c 'printf "ordinary body\n" | "$1" append --as worker --dir "$2" --disposed-through none' \
	sh "$MB" "$CH"
if [ "$(grep -c '^## [0-9]' "$CH/worker.md")" -eq 1 ]; then
	pass "the channel is not wedged: exactly one entry landed"
else
	fail "the channel is wedged or holds a stray header"
fi

# 29. --timeout 0 means NO timeout to GNU timeout, which would make these
#     commands unbounded. The spec calls them bounded, so zero is refused.
CH=$(new_channel timeout-zero)
# Bounded from the outside on purpose: if the guard is ever removed these
# commands do not fail, they hang — and a hung suite reports nothing at all.
# The outer timeout turns that regression into a plain red check.
expect_exit "wait refuses --timeout 0" 2 \
	timeout 5 "$MB" wait --as worker --dir "$CH" --timeout 0
expect_exit "watch refuses --timeout 0" 2 \
	timeout 5 "$MB" watch --as worker --dir "$CH" --timeout 0

# 30. A timeout without --foreground must fail loudly. Dropping the flag is
#     not an option — it is what keeps a group-directed kill from missing the
#     watch — and exiting 1 would be worse than useless here, because on this
#     contract 1 reads as "no new mail": a missing capability would
#     impersonate a quiet mailbox.
CH=$(new_channel timeout-noforeground)
touch -t "$EPOCH" "$CH/.worker-mail-delivered"
printf '## 1 — dispatcher — x\nmail\n\ndisposed through worker entry: none yet\n' \
	> "$CH/dispatcher.md"
TSHIM="$WORK/tshim"
mkdir -p "$TSHIM"
REAL_TIMEOUT=$(command -v timeout)
{
	printf '#!/usr/bin/env sh\n'
	printf 'case "$1" in --foreground)\n'
	printf '\tprintf "timeout: unrecognized option: foreground\\n" >&2; exit 1 ;;\n'
	printf 'esac\n'
	printf 'exec "%s" "$@"\n' "$REAL_TIMEOUT"
} > "$TSHIM/timeout"
chmod 755 "$TSHIM/timeout"
expect_exit "wait refuses a timeout without --foreground" 2 \
	sh -c 'PATH="$3:$PATH"; "$1" wait --as worker --dir "$2" --timeout 5' \
	sh "$MB" "$CH" "$TSHIM"
if grep -q 'foreground' "$WORK/err"; then
	pass "wait names --foreground in its refusal"
else
	fail "wait refused without naming --foreground"
fi
expect_exit "watch refuses a timeout without --foreground" 2 \
	sh -c 'PATH="$3:$PATH"; "$1" watch --as worker --dir "$2" --timeout 5' \
	sh "$MB" "$CH" "$TSHIM"

# 31. A header this tool cannot read means the numbering cannot be trusted.
#     Reproduced in the field: a channel whose older entries use hyphens
#     instead of em dashes. The counter skips those headers, so append
#     writes a SECOND "## 1", and the other side's check then reports "no
#     new mail" over an unread entry — missed mail, the failure the whole
#     protocol exists to prevent. Refuse instead, on both sides.
CH=$(new_channel foreign-header)
printf '## 1 - worker - 2026-01-01T00:00:00+07:00\nold shape\n\ndisposed through dispatcher entry: none yet\n' \
	> "$CH/worker.md"
before=$(cat "$CH/worker.md")
expect_exit "append refuses a file holding an unreadable header" 2 \
	sh -c 'printf "new\n" | "$1" append --as worker --dir "$2" --disposed-through none' \
	sh "$MB" "$CH"
if [ "$(cat "$CH/worker.md")" = "$before" ]; then
	pass "the refused append left the file untouched"
else
	fail "the refused append wrote into the file anyway"
fi
if grep -q 'cannot read' "$WORK/err"; then
	pass "append names the unreadable header in its refusal"
else
	fail "append refused without naming the unreadable header"
fi

# 32. The mirror, and the dangerous direction: the reader must refuse too,
#     because a silent exit 1 here IS the missed mail.
printf '## 1 — dispatcher — 2026-01-01T00:00:00+07:00\nq\n\ndisposed through worker entry: none yet\n' \
	> "$CH/dispatcher.md"
expect_exit "check refuses when the other side holds an unreadable header" 2 \
	"$MB" check --as dispatcher --dir "$CH"

# 33. The write guard must refuse every line shape the reader refuses, not
#     only a canonically-shaped one. Reproduced in the field: a body line
#     reading "## Findings" passed the write, and from then on every append
#     and every check on that channel refused as unreadable — entry 1 already
#     on disk, no sanctioned repair, the channel wedged. Sections 31 and 32
#     are the reader; this is the writer asking the same question.
CH=$(new_channel append-prose-heading)
expect_exit "append refuses a body line the reader would call unreadable" 2 \
	sh -c 'printf "here is what i found:\n## Findings\nall good\n" | "$1" append --as worker --dir "$2" --disposed-through none' \
	sh "$MB" "$CH"
if [ -f "$CH/worker.md" ]; then
	fail "the refused prose-heading append still wrote to worker.md"
else
	pass "the refused prose-heading append wrote nothing"
fi
expect_exit "the channel still takes a normal append afterwards" 0 \
	sh -c 'printf "ordinary body\n" | "$1" append --as worker --dir "$2" --disposed-through none' \
	sh "$MB" "$CH"
expect_exit "and the other side can still read that channel" 0 \
	"$MB" check --as dispatcher --dir "$CH"

# 34. A deeper heading is prose to the reader, so the writer must let it
#     through. Refusing it would push writers into the indent escape for a
#     line that was never ambiguous.
CH=$(new_channel append-deep-heading)
expect_exit "append accepts a level-three heading in the body" 0 \
	sh -c 'printf "### Findings\nall good\n" | "$1" append --as worker --dir "$2" --disposed-through none' \
	sh "$MB" "$CH"
expect_exit "the other side reads the entry carrying it" 0 \
	"$MB" check --as dispatcher --dir "$CH"

# 35. A missing delivery marker must make the first wait fire at once, the
#     same crash net watch has. Without the guard this rests on `-nt`
#     treating an absent operand as true, which POSIX does not define: where
#     it does not, the floor's blocked wait silently burns its whole window.
CH=$(new_channel wait-no-stamp)
printf '## 1 — dispatcher — x\nmail\n\ndisposed through worker entry: none yet\n' \
	> "$CH/dispatcher.md"
rm -f "$CH/.worker-mail-delivered"
expect_exit "wait fires at once when its marker is missing" 0 \
	timeout 20 "$MB" wait --as worker --dir "$CH" --timeout 8
if [ -f "$CH/.worker-mail-delivered" ]; then
	pass "the fired wait created its delivery marker"
else
	fail "the fired wait left no delivery marker"
fi

# 36. wait belongs to the worker. A dispatcher that blocks cannot answer, and
#     its wait would stamp the channel marker while its watch stamps the
#     home's — two markers, one role, and a wake lost between them.
expect_exit "wait refuses --as dispatcher" 2 \
	"$MB" wait --as dispatcher --dir "$CH" --timeout 2

printf '\n'
if [ "$fails" -eq 0 ]; then
	printf 'PASS — all checks green\n'
else
	printf 'FAILED — %d check(s) red\n' "$fails"
	exit 1
fi
