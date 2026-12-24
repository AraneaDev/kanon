/**
 * The laid-out rows (hooks/lib/layout.ts) as elements: each row a Box exactly
 * the pane's width that clips at its edge, each run of cells a Text, and
 * neighbouring cells with one press together a Button. Drawing acts on
 * nothing: what a press does is handed in.
 *
 * JSX compiles to the engine's `h` and `Fragment` globals; neither is
 * imported, and no variable here is named `h`.
 */
import type { Elements, RenderElement, RenderSurface } from 'claude-code'

import type { ColourSet } from '../kit/colours'
import { paint } from '../kit/paint'
import { groups } from '../kit/parts'
import type { Action, Row, Segment } from '../lib/types'

type Ui = Elements[RenderSurface]

/** How the rows are drawn: their width, the colours, and whether a font of equal widths has to be asked for (outside the terminal). */
export type Style = { columns: number; set: ColourSet; mono: boolean }

/** One row's cells as Texts and Buttons. */
export function drawCells({ Text, Button }: Pick<Ui, 'Text' | 'Button'>, cells: Segment[], { set, mono }: Pick<Style, 'set' | 'mono'>, press: (action: Action, key: string) => void) {
  // Claude Code refuses `mono` on a Box in older versions, and then draws nothing at all.
  const face = mono ? { mono: true } : {}
  return groups(cells).map(({ segments, press: action, key, hotkey }) => {
    const pieces = segments.map(s => (
      <Text wrap="truncate-end" {...face} {...paint(s, set)}>
        {s.text}
      </Text>
    ))
    if (action === undefined) return pieces
    const address = key ?? JSON.stringify(action)
    return (
      <Button key={address} plain {...(hotkey === undefined ? {} : { hotkey })} onPress={() => press(action, address)}>
        {pieces}
      </Button>
    )
  })
}

/** The pane's rows as one column. */
export function drawRows(ui: Ui, rows: Row[], style: Style, press: (action: Action, key: string) => void): RenderElement {
  const { Box } = ui
  return (
    <Box key="kanon" flexDirection="column" width={style.columns} overflow="hidden">
      {rows.map(row => (
        <Box key={row.key} flexDirection="row" width={style.columns} height={1} flexShrink={0} overflow="hidden">
          {drawCells(ui, row.segments, style, press)}
        </Box>
      ))}
    </Box>
  )
}
