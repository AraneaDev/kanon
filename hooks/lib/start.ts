/**
 * The start card as rows of the UI kit's cells, without drawing: the shape of
 * its data, which the CLI writes (`src/start.ts`), and its layout. Pure.
 */
import { clip, MARKS, SIGNS, sizeOf, spread, STATE_TONES } from '../kit/parts'
import { stripControl } from './control'
import { cells, fit, padEnd, pathParts, spaces } from './text'
import type { Action, Segment } from './types'

type Finding = { kind: 'foreign' | 'gone' | 'missing'; path: string; detail: string | null }
export type StartCard = { line: string; findings: Finding[]; more: number; counts: { origin: string; n: number }[] }

const TAGS = { foreign: 'foreign', gone: 'gone', missing: 'missing' } as const
/** The sign, the longest tag and a gap. */
const TAG_COLUMNS = 11
/** The card's coloured edge and the air at either side of its text. */
const EDGES = 5

export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const isFinding = (v: unknown): v is Finding =>
  isObject(v) && typeof v.kind === 'string' && v.kind in TAGS && typeof v.path === 'string' && (v.detail === null || typeof v.detail === 'string')
const isCount = (v: unknown): v is StartCard['counts'][number] => isObject(v) && typeof v.origin === 'string' && typeof v.n === 'number'

/** The card in a row's data, or null: rows from another version stay in a resumed transcript. */
export function asCard(v: unknown): StartCard | null {
  if (!isObject(v) || typeof v.line !== 'string' || typeof v.more !== 'number') return null
  if (!Array.isArray(v.findings) || !v.findings.every(isFinding) || !Array.isArray(v.counts) || !v.counts.every(isCount)) return null
  return v as StartCard
}

/** The columns the card leaves free at its right, and the fewest and most it takes. */
const CARD = { free: 2, min: 40, max: 110 }

/** What the card's one button stands for. It opens the pane, whatever a press carries. */
const OPEN: Action = { kind: 'card', group: 'instructions' }

/** The card as rows of the UI kit's cells: a clean start is one line; anything to look at is a panel with an amber edge, as wide as its content. */
export function startRows(card: StartCard, columns: number): Segment[][] {
  const line = stripControl(card.line).replace(/^KANON\s+/, '')
  const own: Segment[] = [{ text: MARKS.kanon, tone: 'accent' }, { text: '  ' }, { text: 'kanon', tone: 'text', bold: true }]
  if (card.findings.length === 0) return [[{ text: ' ' }, ...own, { text: '  ' }, { text: `${SIGNS.fine} `, tone: 'good' }, { text: line.replace(/^✓\s*/, ''), tone: 'quiet' }]]

  const status: Segment = { text: `${SIGNS.look} ${line.replace(/^!\s+/, '')}`, tone: 'look' }
  const counts = [...card.counts.map(c => `${c.n} ${stripControl(c.origin)}`), ...(card.more > 0 ? [`+${card.more} more`] : [])].join('   ')
  const foot: [Segment[], Segment[]] = [[{ text: counts, tone: 'quiet' }], [{ text: 'open the pane', tone: 'accent', press: OPEN, key: 'open' }]]
  const found = card.findings.map(f => ({ ...f, path: stripControl(f.path), detail: f.detail === null ? null : stripControl(f.detail) }))
  const widest = Math.max(sizeOf(own) + 4 + sizeOf([status]), sizeOf(foot[0]) + 4 + sizeOf(foot[1]), ...found.map(f => TAG_COLUMNS + Math.max(cells(f.path), cells(f.detail ?? ''))))
  const room = Math.max(1, Math.min(widest, Math.max(CARD.min, Math.min(CARD.max, columns - CARD.free)) - EDGES))
  const rows: Segment[][] = [
    [],
    sizeOf(own) + 2 + sizeOf([status]) <= room ? spread(own, [status], room) : clip([status], room),
    [],
    ...found.flatMap(f => {
      const state = f.kind === 'foreign' ? 'wrong' : 'look'
      const { dir, base } = pathParts(f.path, room - TAG_COLUMNS)
      return [
        [{ text: padEnd(`${SIGNS[state]} ${TAGS[f.kind]}`, TAG_COLUMNS), tone: STATE_TONES[state] }, { text: dir, tone: 'quiet' as const }, { text: base, tone: 'text' as const }],
        ...(f.detail === null ? [] : [[{ text: spaces(TAG_COLUMNS) }, { text: fit(f.detail, room - TAG_COLUMNS), tone: 'quiet' as const }]]),
      ]
    }),
    [],
    spread(foot[0], foot[1], room),
    [],
  ]
  return rows.map(row => {
    const inside = clip(row.filter(s => s.text !== ''), room)
    return [{ text: '▎', tone: 'look' as const }, { text: '  ' }, ...inside, { text: spaces(room - sizeOf(inside) + 2) }].map(s => ({ ...s, fill: 'panel' as const }))
  })
}
