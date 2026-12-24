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

import type { ColourSet } from '../kit/colours'
import { asCard, isObject, startRows, type StartCard } from '../lib/start'
import { runCli } from './cli'
import { drawCells } from './draw'
import type { Port } from './port'

const CLAIM_TIMEOUT_MS = 2_000
const TAKE_TIMEOUT_MS = 3_000
const LOST = 'KANON  could not draw the start message, see /kanon'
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

/** Draws the start card in the transcript. */
export function drawStart(ui: Elements['terminal'], card: StartCard, columns: number, set: ColourSet, onOpen: () => void): RenderElement {
  const { Box } = ui
  return (
    <Box flexDirection="column" marginTop={1} marginBottom={1}>
      {startRows(card, columns).map(row => (
        <Box flexDirection="row" height={1}>
          {drawCells(ui, row, { set, mono: false }, onOpen)}
        </Box>
      ))}
    </Box>
  )
}
