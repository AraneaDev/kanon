import { PLAIN, stripControl, type Paint } from './colour'
import { driftIsEmpty, type FileDigest } from './drift'
import { short, shortCommand } from './paths'
import type { Steered } from './steering'
import type { Classified, Report, Skipped } from './types'

// Column widths pinned to the worked example in the original design write-up
// (no longer kept in this repository): the tag and path fields are padded and
// then concatenated with no extra separator, so the reason/verdict column lands
// at a fixed offset regardless of tag or path length.
const TAG_WIDTH = 11
const PATH_WIDTH = 37
// The HOOKS and SKILLS columns: a plugin name and a hook name, which are both wider
// than a tag and far narrower than a path.
const PLUGIN_WIDTH = 16
const HOOK_WIDTH = 22
// `×88` and two spaces; a count of five digits still keeps one.
const COUNT_WIDTH = 5

/**
 * Pad a value to a fixed column width, but never let it fuse into the next
 * column: a value that reaches or exceeds the width gets a single trailing
 * space instead of the usual padding, so there is always at least one space
 * of separation. Kanon's real paths routinely exceed PATH_WIDTH, so this is
 * the common case, not an edge case, for the path column.
 *
 * Every caller pads the *unstyled* string and applies paint to the result.
 * Padding a string that already carries escape sequences would count them
 * toward its length and collapse the pinned columns, so the order matters.
 */
function pad(value: string, width: number): string {
  return value.length < width ? value.padEnd(width) : `${value} `
}

/**
 * gitTracked is tri-state: true, false, or null when git could not answer
 * (e.g. the path is outside a repository). null must never be rendered as
 * "untracked" -- that would assert something git did not actually say -- so
 * it gets its own, honestly noncommittal, wording.
 */
function trackedNote(c: Classified): string {
  if (c.gitTracked === false) return 'untracked in this repo'
  if (c.gitTracked === true) return 'tracked in this repo'
  return 'tracked status unknown'
}

function loadedLine(c: Classified, root: string, paint: Paint): string {
  const tag = c.origin === 'foreign' ? 'FOREIGN' : c.origin
  const main = `  ${paint.origin(pad(tag, TAG_WIDTH), c.origin)}${paint.path(pad(short(c.path, root), PATH_WIDTH))}${paint.reason(c.reason)}`

  const notes: string[] = []
  if (c.viaImport) notes.push(`imported by ${short(c.viaImport, root)}`)
  if (c.origin === 'foreign') {
    // These two signals are only recorded for foreign loads (see origin.ts /
    // report.ts): a non-foreign file's git status isn't the point.
    notes.push(trackedNote(c))
    if (c.gitIgnored === true) notes.push('git-ignored')
  }

  return notes.length > 0 ? `${main}\n${' '.repeat(2 + TAG_WIDTH)}${paint.note(notes.join(', '))}` : main
}

/**
 * One drift row. The tag is padded to the same TAG_WIDTH as every other
 * section so the path column lands where the reader's eye already is, and
 * the padding is computed on the unstyled string before paint is applied.
 */
function driftLine(tag: string, f: FileDigest, root: string, paint: Paint): string {
  return `  ${paint.tag(pad(tag, TAG_WIDTH), 'drift')}${paint.path(pad(short(f.path, root), PATH_WIDTH))}${paint.reason(f.origin === 'foreign' ? 'FOREIGN' : f.origin)}`
}

/**
 * One STALE row. `gone` is the warning tone because Claude is told to ask
 * before relying on the item; `may-stale` is a note because it is worth a
 * second look and nothing more; an acknowledged item recedes like `quiet`,
 * a fact about the session rather than a fault. The evidence quotes a name
 * out of a file Kanon did not write, so it is stripped of control
 * characters before it reaches a terminal.
 */
function staleLine(s: Steered, root: string, paint: Paint): string {
  const path = paint.path(pad(short(s.path, root), PATH_WIDTH))
  if (s.acknowledged) return `  ${paint.tag(pad('ok', TAG_WIDTH), 'quiet')}${path}${paint.reason('acknowledged')}`
  const gone = s.verdict!.level === 'gone'
  const tag = gone ? paint.warning(pad('gone', TAG_WIDTH)) : paint.note(pad('may-stale', TAG_WIDTH))
  return `  ${tag}${path}${paint.reason(stripControl(s.verdict!.evidence))}`
}

/**
 * A hook command as a row shows it (shortCommand), cut to the path column.
 * The command is a settings file's or a plugin's text, so it is stripped too.
 */
function hookCommand(command: string, root: string): string {
  const text = shortCommand(stripControl(command), root)
  return text.length > PATH_WIDTH - 1 ? `${text.slice(0, PATH_WIDTH - 2)}…` : text
}

/** The first column of a HOOKS or SKILLS row: the plugin's name, else the scope. */
const scopeLabel = (x: { scope: string; plugin: string | null }): string => stripControl(x.plugin ?? x.scope)

/**
 * HOOKS rows: every configured hook in scope order, the event with its
 * matcher as the transcript writes it (`PreToolUse:Read`), the command, and
 * how many injections it made with their characters together. Injections no
 * configured hook explains close the list under the plugin attribution named.
 */
function hookLines(report: Report, paint: Paint): string[] {
  return report.inventory.hooks.map((h) => {
    const event = stripControl(h.matcher === null ? h.event : `${h.event}:${h.matcher}`)
    // `shared`: an injection under `other` may be this hook's, and the transcript cannot say whose.
    const mark = h.injected !== null ? `${pad(`×${h.injected.count}`, COUNT_WIDTH)}${paint.note(`${(h.injected.chars / 1000).toFixed(1)}k chars`)}` : h.shared ? paint.note('shared') : ''
    const line = `  ${pad(scopeLabel(h), PLUGIN_WIDTH)}${pad(event, HOOK_WIDTH)}${mark === '' ? hookCommand(h.command, report.root) : pad(hookCommand(h.command, report.root), PATH_WIDTH) + mark}`
    return line.trimEnd()
  })
}

/** SKILLS rows: every skill available, in scope order, `invoked` on the ones this run used. */
function skillLines(report: Report, paint: Paint): string[] {
  return report.inventory.skills.map((s) => `  ${pad(scopeLabel(s), PLUGIN_WIDTH)}${stripControl(s.name)}${s.invoked ? `  ${paint.note('invoked')}` : ''}`)
}

const kTokens = (n: number): string => `${Math.round(n / 1000)}k`

/**
 * Everything besides the instruction files that steered the session, each
 * section omitted when it has nothing to say.
 */
function steeringSections(report: Report, paint: Paint): string[] {
  const { root } = report
  const out: string[] = []
  const section = (heading: string, lines: string[]): void => {
    if (lines.length === 0) return
    out.push('', paint.heading(heading), ...lines)
  }
  section('STALE', report.steered.filter((s) => s.verdict !== null).map((s) => staleLine(s, root, paint)))
  section('MEMORY', [
    ...report.steered.filter((s) => s.kind === 'memory').map((s) => `  ${paint.path(short(s.path, root))}`),
    ...report.inventory.agentMemory.map((m) => `  ${paint.path(stripControl(short(m.path, root)))}  ${paint.note(stripControl(`agent ${m.agent}, ${m.scope}`))}`),
  ])
  section('HOOKS', hookLines(report, paint))
  section('SKILLS', skillLines(report, paint))
  section(
    'COMPACTION',
    report.compactions.map((c) => `  ${c.t.slice(11, 16)}  ${stripControl(c.trigger) || 'unknown'}  ${paint.note(`${kTokens(c.preTokens)} -> ${kTokens(c.postTokens)} tokens`)}`),
  )
  return out
}

/**
 * Only a `launch` candidate that never loaded is a fault ("missing"). An
 * on-demand or path-scoped candidate that never fired is just a fact about
 * this session, never a fault, so it must never share vocabulary with
 * "missing".
 */
function quietReason(label: string): string {
  switch (label) {
    case 'on-demand':
      return 'on-demand, not triggered'
    case 'path-scoped':
      return 'path-scoped, no match'
    default:
      return 'excluded by claudeMdExcludes'
  }
}

/** The short, scannable label for a skip, shown in the tag column and shorter than it. */
function skipTag(reason: Skipped['reason']): string {
  switch (reason) {
    case 'too-large':
      return 'too large'
    case 'unreadable':
      return 'unreadable'
    default:
      return 'not found'
  }
}

/**
 * A plain explanation of why a file never became a candidate, addressed to
 * the reader directly: this section exists precisely because a silent skip
 * leaves the report looking complete when it isn't, so the wording has to
 * tell you what to do about it, not just name the failure.
 */
function skipDetail(reason: Skipped['reason']): string {
  switch (reason) {
    case 'too-large':
      return 'over 4 MiB, the same limit Claude Code applies. Split it or shrink it if you want it loaded.'
    case 'unreadable':
      return 'could not be read. Check that you have permission to read it.'
    default:
      return 'the file an @import points to does not exist. Check the path, or remove the import if it is stale.'
  }
}

function skipLine(s: Skipped, root: string, paint: Paint): string {
  const main = `  ${paint.tag(pad(skipTag(s.reason), TAG_WIDTH), 'skip')}${paint.path(short(s.path, root))}`
  // A broken import is only actionable if you know where it came from, so
  // the importer -- when Kanon has one -- is named alongside the reason.
  const detail = s.importer ? `${skipDetail(s.reason)} Imported by ${short(s.importer, root)}.` : skipDetail(s.reason)
  return `${main}\n${' '.repeat(2 + TAG_WIDTH)}${paint.note(detail)}`
}

/**
 * The fixed-column report a human reads.
 *
 * `paint` defaults to PLAIN, which is the identity, so the default output is
 * byte-for-byte what it has always been. Only `report`'s stdout, and only
 * when that is an interactive terminal, is rendered with COLOUR; the
 * persisted report file and the piped `/kanon:report` path both keep the default.
 * See src/colour.ts for why.
 */
export function render(report: Report, paint: Paint = PLAIN): string {
  const { root, ruleset } = report
  const out: string[] = []

  // The "ruleset" label is pinned to column 36 in the worked example; that
  // holds for any root length as long as at least one space separates it
  // from the root.
  const gap = Math.max(1, 27 - root.length)
  out.push(`${paint.heading('SESSION')}  ${paint.path(root)}${' '.repeat(gap)}${paint.note(`ruleset ${ruleset}`)}`)
  out.push('')

  out.push(paint.heading('LOADED'))
  if (report.managedText) out.push(`  ${paint.origin(pad('managed', TAG_WIDTH), 'managed')}managed text, set in managed settings (no file)`)
  if (report.loaded.length === 0 && !report.managedText) out.push(`  ${paint.note('nothing recorded')}`)
  for (const c of report.loaded) out.push(loadedLine(c, root, paint))

  if (report.subagentLoads.length > 0) {
    out.push('')
    out.push(paint.heading('SUBAGENTS ONLY'))
    for (const c of report.subagentLoads) out.push(loadedLine(c, root, paint))
  }

  out.push(...steeringSections(report, paint))

  // After LOADED and what else steered the session, because it annotates
  // the loaded set. Omitted entirely when there is no baseline: silence,
  // rather than a claim that nothing changed.
  if (report.drift !== null && !driftIsEmpty(report.drift)) {
    out.push('')
    out.push(paint.heading('DRIFT'))
    // Not "since your last session": `appeared` now means never seen
    // governing this repository before, which spans every session Kanon has
    // recorded, while `changed` and `vanished` are relative to the last one.
    // Naming the comparison rather than a time window is true of all three.
    out.push(`  ${paint.note('compared with what has governed this repository before')}`)
    for (const f of report.drift.appeared) out.push(driftLine('appeared', f, root, paint))
    for (const f of report.drift.changed) out.push(driftLine('changed', f, root, paint))
    for (const f of report.drift.vanished) out.push(driftLine('vanished', f, root, paint))
  }

  if (report.missing.length > 0 || report.quiet.length > 0) {
    out.push('')
    out.push(paint.heading('NOT LOADED'))
    for (const c of report.missing) {
      out.push(`  ${paint.tag(pad('missing', TAG_WIDTH), 'missing')}${paint.path(pad(short(c.path, root), PATH_WIDTH))}${paint.reason('expected at launch')}`)
    }
    for (const c of report.quiet) {
      out.push(`  ${paint.tag(pad('quiet', TAG_WIDTH), 'quiet')}${paint.path(pad(short(c.path, root), PATH_WIDTH))}${paint.reason(quietReason(c.label))}`)
    }
  }

  if (report.config.length > 0) {
    out.push('')
    out.push(paint.heading('CONFIG CHANGED'))
    for (const e of report.config) {
      // The file is the useful half: `skills` alone does not say which skill
      // changed. Claude Code marks `file_path` optional, so a row may stop at
      // the source, and then it stops cleanly rather than with trailing spaces.
      const what = e.path === null ? '' : `  ${paint.path(short(e.path, root))}`
      out.push(`  ${e.t.slice(11, 16)}  ${e.source}${what}`)
    }
  }

  if (report.modelDisagrees.length > 0) {
    out.push('')
    out.push(paint.warning('NOTE  the reachability model disagrees with reality for:'))
    for (const p of report.modelDisagrees) out.push(`  ${paint.path(short(p, root))}`)
    out.push(`  ${paint.note('The NOT LOADED section is unreliable for this session.')}`)
  }

  if (report.originDisagrees.length > 0) {
    out.push('')
    // Separate from the reachability NOTE above on purpose: this one casts
    // doubt on an origin column, not on the NOT LOADED section.
    out.push(paint.warning('ORIGIN DISAGREEMENT'))
    for (const d of report.originDisagrees) {
      out.push(`  ${paint.path(pad(short(d.path, root), TAG_WIDTH + PATH_WIDTH))}${paint.note(`Claude Code says ${d.claimed}, Kanon inferred ${d.inferred}`)}`)
    }
  }

  if (report.skipped.length > 0) {
    out.push('')
    out.push(paint.heading('COULD NOT READ'))
    for (const s of report.skipped) out.push(skipLine(s, root, paint))
  }

  return out.join('\n')
}
