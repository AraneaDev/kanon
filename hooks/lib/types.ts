/** What the layout hands to the drawing: rows of the UI kit's segments, and what a press asks for. Types only. */
import type { Segment as KitSegment } from '../kit/parts'

/** What pressing a button of the pane asks for. */
export type Action =
  | { kind: 'open'; real: string }
  | { kind: 'open'; hook: string }
  | { kind: 'card'; group: string }
  | { kind: 'back' }
  | { kind: 'ack'; real: string }
  | { kind: 'retry' }
  | { kind: 'next' }
  | { kind: 'previous' }

/** A run of cells in one look. One with a `press` is a button, `key` its address. */
export type Segment = KitSegment<Action>

/** One line of the pane. */
export type Row = { key: string; segments: Segment[] }
