/**
 * The start card: the user's half of a session start, drawn. The findings and
 * every word come from the CLI (`src/start.ts`); this lays them out.
 *
 * Kanon's SessionStart hook and this mod cannot see each other, so the mod
 * claims the start before the hooks run and takes the data the brief left
 * after them (`claimCard` in `src/state.ts`). That order was checked live on
 * 2026-12-24 (2.1.358), on startup, /clear and resume.
 */
import type { Elements, RenderElement } from 'claude-code'

import { stripControl } from '../lib/control'
import { runCli } from './cli'
import type { Port } from './port'

type Finding = { kind: 'foreign' | 'gone' | 'missing'; path: string; detail: string | null }
export type StartCard = { line: string; findings: Finding[]; more: number; counts: { origin: string; n: number }[] }

const CLAIM_TIMEOUT_MS = 2_000
const TAKE_TIMEOUT_MS = 3_000
const LOST = 'KANON  could not draw the start message, see /kanon'
const TAGS = { foreign: 'FOREIGN', gone: 'gone', missing: 'missing' } as const
/** The dot, the longest tag and a gap. */
const TAG_COLUMNS = 12
/** What the border, the padding and the tag take from a row. */
const FRAME_COLUMNS = 6 + TAG_COLUMNS

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const isFinding = (v: unknown): v is Finding =>
  isObject(v) && typeof v.kind === 'string' && v.kind in TAGS && typeof v.path === 'string' && (v.detail === null || typeof v.detail === 'string')
const isCount = (v: unknown): v is StartCard['counts'][number] => isObject(v) && typeof v.origin === 'string' && typeof v.n === 'number'

/** The card in a row's data, or null: rows from another version stay in a resumed transcript. */
export function asCard(v: unknown): StartCard | null {
  if (!isObject(v) || typeof v.line !== 'string' || typeof v.more !== 'number') return null
  if (!Array.isArray(v.findings) || !v.findings.every(isFinding) || !Array.isArray(v.counts) || !v.counts.every(isCount)) return null
  return v as StartCard
}

/** `unsure`: the claim failed or timed out, but it may have been written all the same. */
export type Claim = 'none' | 'made' | 'unsure'

/** Claims this start's message. `none` where no terminal draws, and the text message then stands. */
export async function claimStart(io: Port, session: string): Promise<Claim> {
  try {
    if (!(await io.session.surfaces()).includes('terminal')) return 'none'
  } catch {
    return 'none'
  }
  try {
    return (await runCli(io, ['start', '--claim', '--session', session], CLAIM_TIMEOUT_MS)).exitCode === 0 ? 'made' : 'unsure'
  } catch {
    return 'unsure'
  }
}

/**
 * Puts the claimed message in the transcript. Whatever fails, the user is
 * told something, except when an unsure claim left nothing to take: then the
 * brief saw no claim and has spoken itself.
 */
export async function showStart(io: Port, session: string, claim: Claim): Promise<void> {
  if (claim === 'none') return
  let line = LOST
  try {
    const { stdout } = await runCli(io, ['start', '--take', '--session', session], TAKE_TIMEOUT_MS)
    if (claim === 'unsure' && stdout.trim() === '') return
    const taken: unknown = JSON.parse(stdout)
    const card = isObject(taken) ? asCard(taken.model) : null
    if (card === null || !isObject(taken) || typeof taken.text !== 'string') throw new Error('no card')
    line = card.line
    if (await io.session.appendStart(taken.text, card)) return
  } catch {
    // Said below: a claim that ends in silence would lose an alarm.
  }
  io.ui.toast(line)
}

function middle(path: string, max: number): string {
  if (path.length <= max) return path
  const name = path.slice(path.lastIndexOf('/') + 1)
  const head = max - name.length - 2
  return head >= 1 ? `${path.slice(0, head)}…/${name}` : `…${path.slice(path.length - (max - 1))}`
}

/** A clean start is one line; anything to look at is a card as wide as its content. */
export function drawStart(ui: Elements['terminal'], card: StartCard, columns: number, onOpen: () => void): RenderElement {
  const { Box, Text, Button } = ui
  const line = stripControl(card.line)
  if (card.findings.length === 0) {
    const [head = '', ...rest] = line.split('✓')
    return (
      <Box marginTop={1} marginBottom={1} paddingX={1}>
        <Text>
          <Text bold>{head.trimEnd()}</Text>
          {rest.length > 0 ? <Text color="success">{'  ✓'}</Text> : null}
          {rest.join('✓')}
        </Text>
      </Box>
    )
  }
  const room = Math.max(20, columns - FRAME_COLUMNS)
  return (
    <Box flexDirection="column" gap={1} marginTop={1} marginBottom={1} paddingX={2} borderStyle="round" borderColor="warning" alignSelf="flex-start">
      <Box justifyContent="space-between" gap={6}>
        <Text bold>KANON</Text>
        <Text color="warning">{line.replace(/^KANON\s+!\s+/, '')}</Text>
      </Box>
      <Box flexDirection="column">
        {card.findings.map(f => (
          <Box>
            <Box width={TAG_COLUMNS}>
              <Text color={f.kind === 'foreign' ? 'error' : 'warning'}>● {TAGS[f.kind]}</Text>
            </Box>
            <Box flexDirection="column">
              <Text>{middle(stripControl(f.path), room)}</Text>
              {f.detail === null ? null : <Text dimColor>{stripControl(f.detail)}</Text>}
            </Box>
          </Box>
        ))}
      </Box>
      <Box justifyContent="space-between" gap={6}>
        <Text dimColor>
          {[...card.counts.map(c => `${c.n} ${stripControl(c.origin)}`), ...(card.more > 0 ? [`+${card.more} more`] : [])].join('   ')}
        </Text>
        <Button key="open" label="Open" onPress={onOpen} />
      </Box>
    </Box>
  )
}
