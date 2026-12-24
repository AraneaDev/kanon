import { attention, type BriefInput, type Excerpt } from './brief'
import { stripControl } from './colour'
import { short } from './paths'
import type { Origin } from './types'

/**
 * The start message the user reads. `brief.ts` writes the other half, for
 * Claude: the same findings, with directions on how to treat them. Showing
 * the user those directions buried two useful lines under a paragraph and a
 * shell command that were never meant for them.
 */
export interface StartFinding {
  kind: 'foreign' | 'gone' | 'missing'
  path: string
  detail: string | null
}

export interface StartModel {
  /** Complete on its own: where a card is not drawn, this may be all that shows. */
  line: string
  /** At most MAX_ROWS, foreign first, then gone, then missing. */
  findings: StartFinding[]
  /** Findings left out of `findings`. */
  more: number
  counts: Array<{ origin: Origin; n: number }>
}

const MAX_ROWS = 3
/** Together with the tag and the gaps these keep a row within 120 columns. */
const MAX_PATH = 48
const MAX_DETAIL = 56
const TAGS = { foreign: 'FOREIGN', gone: 'gone', missing: 'missing' } as const
const TAG_WIDTH = 9
const ORIGINS: Origin[] = ['managed', 'project', 'local', 'user', 'foreign']

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`
const files = (n: number): string => plural(n, 'instruction file', 'instruction files')

/** Cut the folders out of the middle, never the file name unless it alone is too long. */
export function shortenMiddle(path: string, max: number): string {
  if (path.length <= max) return path
  const name = path.slice(path.lastIndexOf('/') + 1)
  const head = max - name.length - 2
  if (head >= 1) return `${path.slice(0, head)}…/${name}`
  return `…${path.slice(path.length - (max - 1))}`
}

function cut(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`
}

/** Pure, like `brief()`: `cli.ts` supplies the input and the excerpts. */
export function startModel(input: BriefInput, excerpt: Excerpt = () => null): StartModel {
  const { root, steered } = input
  const { foreign, gone, missing } = attention(input)

  const counts = ORIGINS.map((origin) => ({ origin, n: input.files.filter((f) => f.origin === origin).length })).filter((c) => c.n > 0)

  // One file can be both foreign and gone. That is two rows but one file to look at.
  const paths = new Set([...foreign, ...gone, ...missing].map((x) => x.path))
  if (paths.size === 0) {
    const memories = steered.filter((s) => s.kind === 'memory').length
    const parts = [
      ...(input.files.length > 0 ? [files(input.files.length)] : []),
      ...(memories > 0 ? [plural(memories, 'memory', 'memories')] : []),
    ]
    return { line: parts.length > 0 ? `KANON  ✓ ${parts.join(', ')}` : 'KANON  no instruction files found', findings: [], more: 0, counts }
  }

  // "2 of 3" only makes sense when every finding is one of those three: a
  // memory is not an instruction file, and a missing file was never counted.
  const verb = paths.size === 1 ? 'needs' : 'need'
  const mixed = missing.length > 0 || gone.some((s) => s.kind === 'memory')
  const line = mixed
    ? `KANON  ! ${plural(paths.size, 'item', 'items')} ${verb} a look`
    : `KANON  ! ${paths.size} of ${files(input.files.length)} ${verb} a look`

  const name = (path: string): string => stripControl(short(path, root))
  const all: StartFinding[] = [
    ...foreign.map((f): StartFinding => {
      const quote = excerpt(f.path)
      return { kind: 'foreign', path: name(f.path), detail: quote ? `"${cut(stripControl(quote), MAX_DETAIL - 2)}"` : null }
    }),
    ...gone.map((s): StartFinding => ({ kind: 'gone', path: name(s.path), detail: stripControl(s.verdict!.evidence).replaceAll('`', '') })),
    ...missing.map((c): StartFinding => ({ kind: 'missing', path: name(c.path), detail: 'expected, did not load' })),
  ]
  return { line, findings: all.slice(0, MAX_ROWS), more: Math.max(0, all.length - MAX_ROWS), counts }
}

export function startText(model: StartModel): string {
  if (model.findings.length === 0) return model.line
  const rows = model.findings.map((f) => ({ tag: TAGS[f.kind], path: shortenMiddle(f.path, MAX_PATH), detail: f.detail }))
  const width = Math.max(...rows.map((r) => r.path.length))
  return [
    model.line,
    ...rows.map((r) => {
      // The tag already says it is gone, so the row only has to name what.
      const detail = r.detail === null ? null : cut(r.detail.replace(/, which no longer exists$/, ''), MAX_DETAIL)
      return `  ${r.tag.padEnd(TAG_WIDTH)}${detail === null ? r.path : `${r.path.padEnd(width)}   ${detail}`}`
    }),
    ...(model.more > 0 ? [`  +${model.more} more`] : []),
    '  /kanon for details',
  ].join('\n')
}
