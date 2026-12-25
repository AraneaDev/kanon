/**
 * Draws the Kanon pane as an SVG card for the README, from a real
 * `kanon model --json`.
 *
 * The pane is a terminal UI that only Claude Code can run, so pyte cannot
 * capture it the way screenshots.py captures the CLI. What can be captured is
 * the pane's own pure layout: `layout()` from hooks/lib/layout.ts, the code the
 * mod draws, given the model the real CLI printed. Every row in the image is a
 * row `layout()` returned, unedited; this file only paints them.
 *
 * With `--chat`, a Claude Code session sits to the left of the pane: the
 * start card (from a real `kanon brief` run that left it for the mod, passed as a
 * file), then a short scripted exchange showing what the pane is for. The
 * exchange is synthetic and says so here: no session produced it. The prompt
 * box and the mode line sit under both, as in the terminal.
 *
 * The colours are the UI kit's (hooks/kit), the ones the pane has in Claude
 * Code's dark theme, or its light one with `--theme light`: an SVG cannot
 * follow a terminal's theme, so each has its own image.
 * One `<text>` per line, its runs as `<tspan>`s, and every character placed on
 * its own cell: a sign from a fallback font has another width than the rest,
 * and would push what follows it out of its column.
 *
 * With `--detail`, one item is opened in place, as a press on its name opens
 * it; `--content` is what a real `kanon show` printed for it, the text the
 * detail draws under the item's details.
 *
 * Usage: bun tools/screenshots/pane-svg.ts <model.json> <out.svg>
 *          [--columns 96] [--rows 34] [--chat brief.txt] [--detail <real>] [--content show.json]
 *          [--theme light]
 */
import { layout, type Content, type Row, type Segment, type View } from '../../hooks/lib/layout'
import { cells } from '../../hooks/lib/text'
import { paint as painted } from '../../hooks/kit/paint'
import { joined, placed, rectSvg, type Rect } from '../../hooks/kit/svg'
import { asCard, startRows } from '../../hooks/lib/start'
import type { PaneModel } from '../../src/model'

const THEME = process.argv[process.argv.indexOf('--theme') + 1] === 'light' ? 'light' : 'dark'
const { ground: GROUND, body: BODY, frame: FRAME } = {
  dark: { ground: '#08090b', body: '#b8c0cb', frame: '#3a4553' },
  light: { ground: '#fbfcfd', body: '#3b4450', frame: '#c5ccd4' },
}[THEME]
/** The coloured edge of a block, a quarter of a cell wide: drawn as a rectangle, since fonts leave gaps between the rows. */
const EDGE = '▎'

const FONT_SIZE = 13
const LINE_HEIGHT = 19
const CHAR_WIDTH = FONT_SIZE * 0.6
const PAD = 22
const FONT = 'ui-monospace, SFMono-Regular, &#34;SF Mono&#34;, Menlo, Consolas, &#34;DejaVu Sans Mono&#34;, monospace'

/** The chat column's width, and the rule between it and the pane. */
const CHAT = 62
const GAP = 3

/** A drawn line: runs of text in the pane's own segment shape. */
type Line = { runs: Segment[] }

const argv = process.argv.slice(2)
const [modelPath, out] = argv
const option = (name: string): string | undefined => {
  const i = argv.indexOf(`--${name}`)
  return i === -1 ? undefined : argv[i + 1]
}
if (modelPath === undefined || out === undefined) {
  throw new Error('usage: pane-svg.ts <model.json> <out.svg> [--columns n] [--rows n] [--chat card.json] [--start card.json] [--detail real] [--content show.json]')
}
const columns = Number(option('columns') ?? 96)
const rows = Number(option('rows') ?? 34)
const chatFile = option('chat')
/** Draw the start card by itself, without the pane. */
const startFile = option('start')
const detail = option('detail')
const contentFile = option('content')

const model = JSON.parse(await Bun.file(modelPath).text()) as PaneModel & { error?: string }
if (model.error !== undefined) throw new Error(`kanon model failed: ${model.error}`)
const view: View = detail === undefined ? { kind: 'list' } : { kind: 'detail', real: detail }
/** `kanon show`'s JSON as the pane holds it (hooks/mod/cli.ts parseContent): the lines, or why they could not be read. */
async function contentOf(file: string): Promise<Content> {
  const shown = JSON.parse(await Bun.file(file).text()) as { title?: string; lines?: string[]; truncated?: boolean; error?: string }
  if (shown.error !== undefined) throw new Error(`kanon show failed: ${shown.error}`)
  return { title: shown.title ?? '', lines: shown.lines ?? [], truncated: shown.truncated === true }
}
const content = contentFile === undefined ? null : await contentOf(contentFile)
const pane: Row[] = layout({ status: { kind: 'ready', model }, view, columns, rows, feedback: null, frame: 0, content })
if (detail !== undefined && !pane.some((r) => r.key === 'detail-path')) throw new Error(`no item with real ${detail} in the model`)
if (content !== null && !pane.some((r) => r.key.startsWith('text-'))) throw new Error('the text did not fit under the details: give the pane more rows')

/** Words wrapped to `width`, the first line led by `lead` and the rest indented to match. */
function wrap(text: string, width: number, lead: Segment, rest: Omit<Segment, 'text'> = {}): Line[] {
  const room = width - cells(lead.text)
  const lines: Line[] = []
  let line = ''
  const push = () => lines.push({ runs: [lines.length === 0 ? lead : { text: ' '.repeat(cells(lead.text)) }, { ...rest, text: line }] })
  for (const word of text.replace(/\s+/g, ' ').trim().split(' ')) {
    if (line === '') line = word
    else if (cells(line) + 1 + cells(word) <= room) line = `${line} ${word}`
    else {
      push()
      line = word
    }
  }
  if (line !== '') push()
  return lines
}

/** The start card's rows, by the code that draws them in Claude Code, from what `kanon start --take` printed. */
async function startCard(file: string, max: number): Promise<Line[]> {
  const card = asCard((JSON.parse(await Bun.file(file).text()) as { model?: unknown }).model)
  if (card === null || card.findings.length === 0) throw new Error('the planted session has nothing to look at, so there is no card')
  return startRows(card, max + 2).map((runs) => ({ runs }))
}

/**
 * The scripted exchange: the moment the pane exists for. Claude is about to
 * act on a memory, the pane has flagged that memory gone, and Claude asks
 * before following it instead of running a script that is not there.
 */
async function chatLines(): Promise<Line[]> {
  if (chatFile === undefined) return []
  const prompt = (text: string): Line[] => [...wrap(text, CHAT, { text: '> ', tone: 'quiet' }, { tone: 'quiet' }), { runs: [] }]
  const reply = (text: string): Line[] => [...wrap(text, CHAT, { text: '● ' }), { runs: [] }]
  return [
    ...(await startCard(chatFile, CHAT)),
    { runs: [] },
    { runs: [] },
    ...prompt('cut a release'),
    ...reply('Before I follow memory/release-flow.md: it names scripts/release.sh, which no longer exists. Does it still hold?'),
    ...prompt('no, we use release-please now'),
    ...reply("Then I'll update that memory to say releases go through release-please, and drop the script."),
  ]
}
const chat = startFile === undefined ? await chatLines() : await startCard(startFile, 76)
const withChat = startFile === undefined && chat.length > 0

const escapeXml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** One run's colour and weight as SVG attributes, in the colours hooks/mod/draw.tsx gives a Text. */
function paint(s: Segment): string {
  return [`fill="${s.tone === undefined ? BODY : (painted(s, THEME).color ?? BODY)}"`, s.bold === true ? 'font-weight="bold"' : ''].filter(Boolean).join(' ')
}

const chatCols = withChat ? CHAT + GAP : 0
const footerRows = withChat ? 4 : 0
const width = Math.ceil((startFile === undefined ? chatCols + columns : Math.max(...chat.map((l) => l.runs.reduce((n, s) => n + cells(s.text), 0)))) * CHAR_WIDTH + PAD * 2)
const height = (startFile === undefined ? rows + footerRows : chat.length) * LINE_HEIGHT + PAD * 2
const y = (row: number): number => PAD + LINE_HEIGHT * (row + 1) - 5
const x = (col: number): number => PAD + col * CHAR_WIDTH

const drawn: string[] = []
const grounds: Rect[] = []
const edges: Rect[] = []
const text = (line: Line, row: number, col: number) => {
  // A segment's background (the marked row's tint) is laid under exactly the cells it covers.
  let at = col
  for (const s of line.runs) {
    const w = cells(s.text)
    const fill = painted(s, THEME).backgroundColor
    const ground = (width: number, colour: string): Rect => ({ x: x(at), y: y(row) - LINE_HEIGHT + 6, width: width * CHAR_WIDTH, height: LINE_HEIGHT, fill: colour })
    if (fill !== undefined) grounds.push(ground(w, fill))
    if (s.text === EDGE) edges.push(ground(1 / 4, painted(s, THEME).color ?? BODY))
    at += w
  }
  at = col
  const spans = line.runs.filter((s) => s.text !== '').map((s) => {
    const span = `<tspan x="${placed(s.text, x(at), CHAR_WIDTH)}" ${paint(s)}>${escapeXml(s.text === EDGE ? ' ' : s.text)}</tspan>`
    at += cells(s.text)
    return span
  }).join('')
  if (spans !== '') drawn.push(`  <text x="${x(col)}" y="${y(row)}" xml:space="preserve">${spans}</text>`)
}

chat.slice(0, rows).forEach((line, i) => text(line, i, 0))
if (startFile === undefined) pane.forEach((row, i) => text({ runs: row.segments }, i, chatCols))
if (withChat) {
  // The rule between the chat and the pane, as the terminal draws a docked pane.
  const ruleX = x(CHAT + 1) + CHAR_WIDTH / 2
  drawn.push(`  <line x1="${ruleX}" y1="${PAD}" x2="${ruleX}" y2="${y(rows - 1) + 6}" stroke="${FRAME}" stroke-width="1"/>`)
  // The prompt box and the mode line under both columns.
  const boxTop = y(rows) - LINE_HEIGHT + 10
  drawn.push(`  <rect x="${PAD}" y="${boxTop}" width="${(chatCols + columns) * CHAR_WIDTH}" height="${LINE_HEIGHT * 2}" rx="6" fill="none" stroke="${FRAME}"/>`)
  text({ runs: [{ text: '> ', tone: 'quiet' }] }, rows + 1, 1)
  text({ runs: [{ text: '? for shortcuts', tone: 'quiet' }] }, rows + 3, 1)
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${FONT}" font-size="${FONT_SIZE}">
  <rect width="${width}" height="${height}" rx="8" fill="${GROUND}"/>
${[...joined(grounds), ...joined(edges)].map((r) => `  ${rectSvg(r)}`).join('\n')}
${drawn.join('\n')}
</svg>
`

await Bun.write(out, svg)
console.log(`wrote ${out}  ${width}x${height}  pane ${columns}x${rows}, ${pane.length} rows${withChat ? `, chat ${chat.length} lines` : ''}`)
