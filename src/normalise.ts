import type { Event } from './types'

interface Wrapped {
  t?: string
  hook?: string
  raw?: Record<string, unknown> | null
  unparsed?: string
}

/**
 * The lines belonging to the most recent run in a session log.
 *
 * A log is named for the session id, and a resumed session reuses that id, so
 * one file can hold several runs. Worse, a resume can happen in a different
 * directory: entering a worktree does exactly that, and then the earlier run's
 * loads sit in the same file recorded against a different cwd. Reading the
 * whole file attributes those to the current run and classifies them against
 * the wrong root, which is how a project's own CLAUDE.md was once reported
 * FOREIGN (2026-09-07).
 *
 * `record.sh` already runs on SessionStart, so every run opens with one of
 * those lines and the current run is everything from the last one onward. It
 * is ordered before the brief's own hook, so at brief time the marker is
 * present and no loads follow it yet -- which is what makes the brief fall
 * back to prediction instead of claiming to have observed a previous run.
 *
 * A subagent's SessionStart is not a boundary. A subagent that compacts fires
 * one into the session's log, and only `agent_id` tells it apart: 52 of them
 * were found in real logs on 2026-12-24, all with source `compact`. The
 * session's own files do not load again after it, so cutting there reported
 * every one of them missing.
 *
 * A log with no marker at all yields every line, which is the behaviour that
 * predates this function. No session gets worse than it was.
 */
export function currentRun(lines: string[]): string[] {
  let start = 0
  for (const [i, line] of lines.entries()) {
    const text = cleanLine(line)
    if (!text) continue
    try {
      const w = JSON.parse(text) as Wrapped
      if (w.hook === 'SessionStart' && agentIdOf(w.raw) === null) start = i
    } catch {
      // A line that will not parse cannot be trusted to mark a boundary.
    }
  }
  return lines.slice(start)
}

/** The subagent a payload belongs to, or null for the main session. */
function agentIdOf(raw: Record<string, unknown> | null | undefined): string | null {
  const id = raw?.agent_id
  return typeof id === 'string' && id !== '' ? id : null
}

/**
 * A log line as it can be parsed: NUL padding at either edge removed, then
 * trimmed.
 *
 * An unclean shutdown (seen under WSL, 2026-09-02) can zero-fill the tail of
 * an appended block, so a line arrives prefixed with NULs that record.sh
 * never wrote. `trim()` leaves `\0` alone, so such a line read as unparsed
 * and a damaged SessionStart stopped marking where its run began.
 *
 * NULs inside a line are left in place on purpose. A zero-fill overwrites
 * bytes rather than inserting them, so a NUL mid-line may stand where a
 * character was: removing it could turn "/repo/CLAUDE.md" into
 * "/reCLAUDE.md", a path outside the root read as FOREIGN. Left in, it keeps
 * the line unparseable, which is the safe answer.
 */
export function cleanLine(line: string): string {
  return line.trim().replace(/^\u0000+|\u0000+$/g, '').trim()
}

/**
 * Turn recorder lines into events.
 *
 * `file_path`, `load_reason` and `memory_type` are the InstructionsLoaded
 * field names, confirmed against a live session on 2026-08-27 (see
 * test/fixtures/payloads/). ConfigChange's are `source` and an optional
 * `file_path`, confirmed on 2026-10-23; the `config_source` and
 * `changed_keys` the documentation once suggested never occur. SessionStart's
 * are `source` and `transcript_path`. This function
 * is the only place in the codebase that names them, so if Anthropic renames
 * one, this is a one-place edit.
 */
export function normalise(lines: string[]): Event[] {
  const out: Event[] = []
  for (const line of lines) {
    const text = cleanLine(line)
    if (!text) continue

    let w: Wrapped
    try {
      w = JSON.parse(text) as Wrapped
    } catch {
      out.push({ t: '', ev: 'unparsed', raw: text })
      continue
    }

    const t = typeof w.t === 'string' ? w.t : ''
    const raw = w.raw

    if (!raw || typeof raw !== 'object') {
      // The recorder wraps a payload that wasn't JSON as
      // `{ t, hook: 'unknown', raw: null, unparsed: "<original>" }`. Recover
      // the original text from `unparsed` when it's there; fall back to the
      // whole line only if the shape is something we don't recognise.
      const original = typeof w.unparsed === 'string' ? w.unparsed : text
      out.push({ t, ev: 'unparsed', raw: original })
      continue
    }

    if (w.hook === 'InstructionsLoaded') {
      const path = raw.file_path
      if (typeof path !== 'string') {
        out.push({ t, ev: 'unparsed', raw: text })
        continue
      }
      const reason = typeof raw.load_reason === 'string' ? raw.load_reason : 'unknown'
      const memoryType = typeof raw.memory_type === 'string' ? raw.memory_type : null
      const agentId = agentIdOf(raw)
      out.push({ t, ev: 'loaded', path, reason, memoryType, ...(agentId === null ? {} : { agentId }) })
      continue
    }

    if (w.hook === 'ConfigChange') {
      const source = typeof raw.source === 'string' ? raw.source : 'unknown'
      const path = typeof raw.file_path === 'string' ? raw.file_path : null
      out.push({ t, ev: 'config', source, path })
      continue
    }

    if (w.hook === 'SessionStart') {
      const source = typeof raw.source === 'string' ? raw.source : 'unknown'
      const transcript = typeof raw.transcript_path === 'string' ? raw.transcript_path : null
      out.push({ t, ev: 'start', source, transcript, agentId: agentIdOf(raw) })
      continue
    }

    out.push({ t, ev: 'unparsed', raw: text })
  }
  return out
}

/** The transcript path named by the session's own last start event that carries one. */
export function transcriptOf(events: Event[]): string | null {
  let found: string | null = null
  for (const e of events) if (e.ev === 'start' && e.agentId === null && e.transcript) found = e.transcript
  return found
}

/** How many times the session's own context was compacted: its start events with source `compact`. */
export function compactions(events: Event[]): number {
  return events.filter((e) => e.ev === 'start' && e.agentId === null && e.source === 'compact').length
}
