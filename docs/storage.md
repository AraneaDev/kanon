# Hooks, local data and rulesets

## The hooks Kanon installs

| Event | What it does |
| --- | --- |
| `InstructionsLoaded`, `ConfigChange` | Appends the raw payload to the session log. One `sed`, one append. |
| `SessionStart` | Emits the brief. |
| `SessionEnd` | Renders the report and commits the snapshot drift is measured against. Reuses the session start's stale verdicts and never judges again. |
| `UserPromptSubmit` | Delivers a notice when a foreign file, or a rule or nested `CLAUDE.md` flagged stale, loaded since the last prompt. |
| `PreToolUse` (`Read`) | Warns when Claude reads a memory that names something gone, once per compaction. |

`UserPromptSubmit` runs on **every prompt**, which deserves saying plainly for a tool whose whole pitch
is that it stays out of the way. It exists because `InstructionsLoaded` has no decision control:
Claude Code discards that event's output, so the hook that detects a mid-session load cannot tell
anyone about it. Delivery has to happen somewhere that can speak.

What it costs on a normal turn is one `wc -l`. The script compares the session log's line count
against a watermark and exits without starting Bun unless the log actually grew, which on most
turns it has not. And it never blocks: it returns context, or nothing. `UserPromptSubmit` *can*
reject a prompt, and Kanon declines to, the same way it declines to block a `ConfigChange`.

The `Read` hook runs before every file Claude reads, so it bails in `sh` first: unless the path sits
in a folder named `memory` and a steering cache exists, it never starts Bun. (A custom
`autoMemoryDirectory` with another name is judged and reported, but its reads bring no warning.) When it does, Bun only reads
that cache. A memory that names something gone gets a warning asking Claude to check with you
before relying on it; one that may be stale gets a one-line note. Like the others, it adds context
and never allows, asks or denies.

If the item still holds, the warning carries the command that says so:

```bash
bun '<plugin>/src/cli.ts' ack --cwd '<repo>' '<path>'
```

`kanon ack` takes the path as the brief shows it, relative to the repository, under `~/`, or
absolute. The flag stays quiet until the item, or a file it names, changes.

## Where the data lives

Everything sits under `~/.kanon/`, and Kanon never writes anywhere else. It reads `~/.claude/` and
never writes to it.

| Path | What is in it |
| --- | --- |
| `~/.kanon/sessions/<id>.jsonl` | One append-only line per hook event, raw |
| `~/.kanon/reports/<id>.txt` | The rendered report, written when the session ends |
| `~/.kanon/state/<digest>.json` | The instruction files that governed this repository's last session, and a digest of each |
| `~/.kanon/state/<id>.turn` | How much of a session's log has already been examined for notices |
| `~/.kanon/state/<digest>.steer.json` | What steers this repository, with Kanon's verdict on each, for the hooks to read |
| `~/.kanon/state/<digest>.ack.json` | The flags you acknowledged with `kanon ack` |
| `~/.kanon/state/<id>.warned` | Which items a session has already been warned about, and since which compaction |

Records older than 90 days are pruned on the next run. Point `KANON_HOME` somewhere else if you
want the data to live elsewhere.

## The ruleset

Every report carries a `ruleset` stamp, currently `2026-12`. Kanon has to model how Claude Code
resolves instruction files in order to say what it expected, and that behaviour belongs to
Anthropic and can change. The stamp is there so a stale model is visible rather than silent.

If Kanon's expectations and reality disagree, it tells you and stops trusting its own NOT LOADED
section for that session. What it observed loading is never in doubt, because that half needs no
model at all.
