#!/bin/sh
# Cold path. Renders the report, or leaves the raw log if it cannot.
set -u
# CLAUDE_PLUGIN_ROOT is set by Claude Code for a plugin hook, but `set -u`
# turns an unset one into an abort carrying a non-zero status, and it aborts
# before the `exit 0` at the foot of this file can run. That is precisely the
# "a hook must never fail a session" invariant these scripts exist to keep, so
# it is read defensively and the hook leaves quietly instead.
root=${CLAUDE_PLUGIN_ROOT:-}
[ -n "$root" ] || exit 0
payload=$(cat 2>/dev/null) || exit 0
sid=$(printf '%s' "$payload" | sed -n 's/.*"session_id"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1)
cwd=$(printf '%s' "$payload" | sed -n 's/.*"cwd"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1)
[ -z "$sid" ] && exit 0
command -v bun >/dev/null 2>&1 || exit 0
# --commit-state is passed here and nowhere else. This is the only moment at
# which the session's observed load set becomes the baseline the next
# session's drift is measured against; /kanon:report runs the same command without
# it, so asking for a report mid-session never destroys that baseline.
#
# The report runs detached. Claude Code cancels SessionEnd hooks that are still
# running while it shuts down, well inside the declared timeout, and a cancelled
# run never commits the snapshot. The payload is already read, so the hook can
# return at once; src/atomic.ts keeps a write cut short from leaving a
# truncated file. setsid, where it exists, moves bun out of the process group
# that the shutdown signals.
if command -v setsid >/dev/null 2>&1; then
  setsid bun "$root/src/cli.ts" report --session "$sid" --cwd "${cwd:-$PWD}" --commit-state </dev/null >/dev/null 2>&1 &
else
  nohup bun "$root/src/cli.ts" report --session "$sid" --cwd "${cwd:-$PWD}" --commit-state </dev/null >/dev/null 2>&1 &
fi
exit 0
