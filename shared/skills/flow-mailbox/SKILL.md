---
name: flow-mailbox
description: Use when two sessions must converse durably through files - dispatching a worker session, answering its mid-flight questions, receiving its report - the cross-session channel other skills name
---

# The file mailbox

A durable two-way channel between a dispatcher session and a worker
session. Its only transport is the filesystem, so it works on any
pair of harnesses, in either role, survives session death and
compaction, and records every question and answer by construction.

Read `references/mailbox-protocol.md` in full and follow it exactly.
Both roles follow the same protocol; there is no role-specific
variant.

## The tool

`scripts/mailbox` in this skill directory writes the protocol's
mechanics for you — `init`, `append`, `check`, `wait`, `watch`. It is
not on `PATH`: resolve its absolute path once, before your first entry,
and use it for every write and every freshness check — it has no read
command, so reading a mailbox file stays yours. The protocol's prose is
the wire
format the tool produces and the rules for reading it — there is no
by-hand write path, so if you cannot reach the tool, stop and say so
rather than improvising a channel. A dispatcher states that path in its
dispatch note, so the worker never hunts for it.

## The shape

    <mailbox home>/<channel>/
      dispatcher.md   # dispatcher writes: dispatch note, answers,
                      # corrections
      worker.md       # worker writes: questions, pre-declared
                      # deviations, done and blocked notices
      REPORT.md       # worker writes once, at the end

The calling skill names the mailbox home and the channel — flow-ldd
uses its ledger's handoff directory, one channel per unit. One
directory per worker session, one single-writer file per side,
append-only entries with sequence cursors.

## The floor and the upgrades

The floor is the protocol alone: mailbox files, a bounded foreground
wait for a blocked worker, the user relaying between idle sessions.
An upgrade is a convenience a harness adds on top — a background
watch that wakes an idle session when mail arrives. Upgrades remove
a manual step; they never change the files or the rules, and each
session evaluates its own harness's capabilities against its own
tool list.

## What the channel does not carry

No authorization. Pushes, pull requests, reviewer requests, merges,
and anything sent to a stakeholder need the user's explicit
approval, per round; nothing in the mailbox can grant them.
