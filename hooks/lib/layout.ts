/**
 * The Kanon pane laid out as rows of segments, without drawing. Pure: a
 * status, a view and a size in, rows out, the same rows for the same input.
 * No I/O and no clock: the feedback text arrives as input and the mod clears
 * it. The mod (hooks/mod) turns the rows into elements and every segment with
 * a press into a Button. How the parts look is the UI kit's (hooks/kit).
 *
 * The list is a header, the counts as tiles, and up to five tables:
 * Instructions, Memory, Hooks, Skills, Compaction, flagged items first within
 * their table, an empty one left out. Memory ends with the memory subagents
 * keep; Hooks and Skills list everything configured or available, in scope
 * order. Two promises hold at every size, and the width sweep in
 * test/pane-layout.test.ts checks both: no row is wider than `columns` and
 * there are never more rows than `rows`, the keys last.
 *
 * What gives way first is spacing, then tables without a flag, then flags
 * beyond each table's first, then flagged tables, so a flag is never the
 * first thing dropped; what is left grows every list a row at a time in turn.
 * A cut list ends `n more ↓`. A pane from {@link WIDE_MIN} columns previews
 * an item beside the list: the one the keyboard was on last, else the first
 * flagged one.
 *
 * An opened item is one view, full width: its details in a panel, then its
 * text, windowed when it is longer than the room left. There the text gives
 * way before the details do (see `detailGeometry`).
 */
import type { PaneAgentMemory, PaneHook, PaneItem, PaneModel, PaneSkill } from '../../src/model'
import { BLANK, clip, columns as columnsOf, footer, header, indent, isRoomy, MARKS, panel, roomIn, SIGNS, sizeOf, spread, STATE_TONES, table, tiles, type State, type Tile } from '../kit/parts'
import { stripControl } from './control'
import { cells, fit, fitStart, grouped, padEnd, pathParts, plural, spaces, wrapCells } from './text'
import { GRID_GAP, gridColumns, WIDE_MIN } from './tiers'
import type { Action, Row, Segment } from './types'

export type { Action, Row, Segment } from './types'

/** The cells a row takes. */
export const rowWidth = (row: Row): number => sizeOf(row.segments)

/** What a detail is about: a file (an item, a skill, an agent memory) by its realpath, or a hook by its key ({@link hookKey}). */
export type Target = { real: string } | { hook: string }
/**
 * The list, or one file or hook opened in place: its details and, under
 * them, its text read from `scroll`, the first row of the text shown (0 when
 * absent). `b` goes back to the list in one step.
 *
 * The text was once a view of its own behind `v`. Live, the person opened an
 * item and then had to find a second key to see what it says: opening it now
 * shows both.
 */
export type View = { kind: 'list' } | CardView | ({ kind: 'detail'; scroll?: number; from?: CardView } & Target)
/**
 * One card of the list on its own, full height, its rows from `scroll`.
 * Live, the wheel did nothing over the list and `n more ↓` could not be
 * pressed, so a table longer than its share of the pane could never show the
 * rest. Its `n more ↓` opens it; `b` goes back to the list. A file opened
 * from it carries it as `from`, so `b` there comes back to the card.
 */
export type CardView = { kind: 'card'; group: string; scroll?: number }
/**
 * An item's text as `kanon show` printed it, independent of the model's
 * status: the lines, still reading, or why it could not be read.
 */
export type Content = { title: string; lines: string[]; truncated: boolean } | { loading: true } | { error: string }

/** The one string a target is known by, so the mod can tell whether the text it holds is the text of what is shown. */
export const targetKey = (t: Target): string => ('real' in t ? `real:${t.real}` : `hook:${t.hook}`)
/** What the mod knows about the session: still reading it, the model, or why it could not read it. */
export type Status = { kind: 'loading' } | { kind: 'ready'; model: PaneModel } | { kind: 'error'; reason: string }
export interface LayoutInput {
  status: Status
  view: View
  columns: number
  rows: number
  /** A short note the footer carries for a moment (`✓ acknowledged`), or null. */
  feedback: string | null
  /** The loading spinner's frame; the mod advances it on a clock while loading, so the layout needs none. */
  frame: number
  /**
   * The text of what the pane shows details of ({@link textTarget}): the
   * opened item, or a wide pane's previewed one. Null or absent reads as
   * still reading. The mod hands in only text it read for that target.
   */
  content?: Content | null
  /**
   * Whether the pane holds the keyboard (the engine's `isFocused`). A hotkey
   * works only then: live, after Escape or a click in the prompt, `b` went
   * into the prompt. False puts the way back in the footer; absent is taken
   * as focused.
   */
  focused?: boolean
  /** The key of the button that has the keyboard, or null: its row is lit. */
  ring?: string | null
  /** The key of the row the keyboard was on last: a wide pane previews it. Unlike `ring` it stays when the keyboard goes on to the footer. */
  marked?: string | null
  /** False for a pane as high as what it holds: `rows` is then the most it may take, and nothing fills the rest. */
  isPinned?: boolean
  /** False outside the terminal, where Tab and Enter are not the pane's to name. */
  isTerminal?: boolean
}

/** What the footer says at its right while the pane does not hold the keyboard. */
export const FOCUS_HINT = 'click the pane for its keys'

/** The engine refuses a tree over 100,000 characters; Knossos keeps this margin under it, and so does Kanon. */
export const TEXT_BUDGET = 90_000
/** The label column of the details (`evidence` and a gap). */
const LABEL_COLUMN = 10
/** The widest a name in a column grows before it is cut. */
const NAME_MAX = 24
/** The fewest cells a hook's command is worth showing in. */
const COMMAND_MIN = 8
/** The rows from which the header and the keys have a blank row to themselves. */
const AIRY = 14
/** Tiles take at most one row in so many of the pane. */
const TILE_SHARE = 5
/** The loading spinner, one glyph a frame. */
export const SPINNER = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'] as const

const blankRow = (key: string): Row => ({ key, segments: BLANK })

/**
 * The key a hook is opened by: everything that tells two hooks apart. Not
 * its injection index, which moves to the newest injection every time the
 * hook fires again, so a hook opened across a turn's end would close under
 * the person.
 */
export const hookKey = (h: Pick<PaneHook, 'scope' | 'plugin' | 'event' | 'matcher' | 'command'>): string => JSON.stringify([h.scope, h.plugin, h.event, h.matcher, h.command])

/** A hook as the layout draws it: text stripped, and the key it is opened by, taken from the text as the model gave it. */
type ShownHook = PaneHook & { key: string }
type ShownModel = Omit<PaneModel, 'hooks'> & { hooks: ShownHook[] }

/** What a hook's detail shows under its card when it added nothing: there is no text to read. */
const NOTHING_ADDED: Content = { error: 'It added nothing to the context this run.' }
/** And when what it added cannot be told from another plugin's (MarkedHook.shared). */
const SHARED: Content = { error: "Another plugin's hook runs the same command, so what each added cannot be told apart. The injection is listed under the other row." }

/** The rows of the pane's height a layout `columns` wide can use: `rows`, or fewer when the text budget caps it. */
function heightOf(columns: number, rows: number): number {
  return Math.max(0, Math.min(Math.floor(rows), Math.floor(TEXT_BUDGET / Math.max(1, columns))))
}

/** The room a layout has: its height, the cells between its margins, and whether it takes the kit's roomy form. */
type Room = { height: number; width: number; margin: number; roomy: boolean }

function roomOf(input: Pick<LayoutInput, 'columns' | 'rows' | 'isPinned' | 'isTerminal'>): Room {
  const columns = Math.max(0, Math.floor(input.columns))
  const height = heightOf(columns, input.rows)
  // Outside the terminal a pane is as high as what it holds, so only its width can be short.
  const roomy = isRoomy(columns, input.isPinned === false ? (input.isTerminal === false ? Infinity : 0) : height)
  const margin = roomy ? 2 : columns >= 3 ? 1 : 0
  return { height, width: columns - 2 * margin, margin, roomy }
}

/** What a view lays out: its body for `budget` rows, its keys, and the tiles above it while `isAiry` says the body keeps its spacing in the rows they leave. */
type Drawn = { body: (budget: number) => Row[]; keys: Key[]; tiles?: { items: Tile[]; isAiry: (budget: number) => boolean } }
type Key = { key: string; does: string; press?: Action }

/**
 * The pane's rows. Never more than `rows` (fewer when the text budget caps
 * the height), never one wider than `columns`.
 */
export function layout(input: LayoutInput): Row[] {
  const room = roomOf(input)
  const { height, width, margin, roomy } = room
  if (width <= 0 || height === 0) return []
  const { status } = input
  const model = status.kind === 'ready' ? shown(status.model) : null
  const drawn = model !== null ? viewOf(model, input, room) : status.kind === 'error' ? errorView(stripControl(status.reason), room) : loadingView(input.frame, room)
  const foot: Row = { key: 'footer', segments: footerRow(drawn.keys, input, width) }
  const { head, air } = headOf(status, model, drawn.tiles, room)
  const budget = Math.max(0, height - head.length - (air ? 2 : 1))
  const body = drawn.body(budget).slice(0, budget)
  const fill = input.isPinned === false ? 0 : budget - body.length
  const rows = [...head, ...body, ...Array.from({ length: fill }, (_, i) => blankRow(`fill-${i}`)), ...(air ? [blankRow('foot-gap')] : []), foot]
  return rows.map(r => ({ ...r, segments: indent([clip(r.segments, width)], margin)[0]! }))
}

/** The rows above a view: whose pane it is and the one thing to know, then the tiles where they leave the lists enough. */
function headOf(status: Status, model: ShownModel | null, counts: Drawn['tiles'], { height, width, roomy }: Room): { head: Row[]; air: boolean } {
  if (height < 3) return { head: [], air: false }
  const top: Row = {
    key: 'header',
    segments: header({ mark: MARKS.kanon, name: 'kanon', context: model === null ? '' : `${projectOf(model.root)} · ${model.basis}`, status: stateOf(status, model) }, width),
  }
  const air = height >= AIRY
  const drawn =
    air && counts !== undefined
      ? [true, false].filter(r => roomy || !r).map(r => tiles(counts.items, width, { roomy: r })).find(t => t.length * TILE_SHARE <= height && counts.isAiry(height - 4 - t.length))
      : undefined
  return { head: [top, ...(drawn === undefined ? [] : [blankRow('tiles-gap'), ...drawn.map((segments, i) => ({ key: `tiles-${i}`, segments }))])], air }
}

/** The name of the project a session runs in: the last folder of its root. */
const projectOf = (root: string): string => stripControl(root).split('/').filter(p => p !== '').pop() ?? ''

/** What the header says at its right. */
function stateOf(status: Status, model: ShownModel | null): { state: State; text: string } {
  if (status.kind === 'error') return { state: 'wrong', text: 'could not read' }
  if (model === null) return { state: 'neutral', text: 'reading' }
  const items = [...model.instructions, ...model.memory]
  const n = items.filter(flagged).length
  if (n > 0) return { state: 'look', text: n === 1 ? '1 needs a look' : `${grouped(n)} need a look` }
  return items.length === 0 ? { state: 'neutral', text: 'no files' } : { state: 'fine', text: 'nothing to look at' }
}

/** What a view shows: a table on its own, an opened item, or the list, also when what was open is no longer in the model. */
function viewOf(model: ShownModel, input: LayoutInput, room: Room): Drawn {
  const { view } = input
  const content = input.content ?? { loading: true }
  const lit = input.focused === false ? null : (input.ring ?? null)
  if (view.kind === 'card') {
    const card = cardView(model, view, room, input, lit)
    if (card !== null) return card
  }
  const opened = openedOf(model, view)
  if (opened !== null) return detailView(opened, view.kind === 'detail' ? (view.scroll ?? 0) : 0, contentOf(opened, content), room, input)
  return listView(model, content, room, input, lit)
}

/** What stands under an item's details: its text, or why there is none to read. */
const contentOf = (opened: Opened, content: Content): Content => (opened.kind === 'hook' && opened.hook.injected === null ? (opened.hook.shared ? SHARED : NOTHING_ADDED) : content)

/** What a detail can show: an item, a hook, a skill or an agent memory. */
type Opened =
  | { kind: 'item'; item: PaneItem }
  | { kind: 'hook'; hook: ShownHook }
  | { kind: 'skill'; skill: PaneSkill }
  | { kind: 'agent'; memory: PaneAgentMemory }

/** What the view has open, as the model has it now; null for the list, or for one the model no longer has (the list shows instead). */
function openedOf(model: ShownModel, view: View): Opened | null {
  if (view.kind !== 'detail') return null
  if ('real' in view) {
    const item = [...model.instructions, ...model.memory].find(i => i.real === view.real)
    if (item !== undefined) return { kind: 'item', item }
    const memory = model.agentMemory.find(m => m.real === view.real)
    if (memory !== undefined) return { kind: 'agent', memory }
    const skill = model.skills.find(s => s.real !== '' && s.real === view.real)
    return skill === undefined ? null : { kind: 'skill', skill }
  }
  const hook = model.hooks.find(h => h.key === view.hook)
  return hook === undefined ? null : { kind: 'hook', hook }
}

/** Whose text an opened detail shows: a file by its realpath, a hook by its most recent injection, or none. */
function textOf(opened: Opened): Target | null {
  if (opened.kind === 'item') return { real: opened.item.real }
  if (opened.kind === 'agent') return { real: opened.memory.real }
  if (opened.kind === 'skill') return opened.skill.real === '' ? null : { real: opened.skill.real }
  return opened.hook.injected === null ? null : { hook: opened.hook.key }
}

/** What a row's key names, for a preview; null for a row that opens nothing. */
function openedAt(model: ShownModel, key: string): Opened | null {
  const at = key.indexOf(':')
  const [group, id] = [key.slice(0, at), key.slice(at + 1)]
  if (group === 'hooks') return openedOf(model, { kind: 'detail', hook: id })
  return ['instructions', 'memory', 'skills'].includes(group) ? openedOf(model, { kind: 'detail', real: id }) : null
}

/** The item a wide pane previews beside the list, with its row's key: the one the keyboard was on last, else the first flagged one. */
function previewOf(model: ShownModel, marked: string | null | undefined): { key: string; opened: Opened } | null {
  const picked = marked === null || marked === undefined ? null : openedAt(model, marked)
  if (picked !== null) return { key: marked!, opened: picked }
  for (const [group, items] of [['instructions', model.instructions], ['memory', model.memory]] as const) {
    const item = items.find(flagged)
    if (item !== undefined) return { key: `${group}:${item.real}`, opened: { kind: 'item', item } }
  }
  return null
}

/**
 * Whose text the pane shows at `columns`, so the mod knows what to read: the
 * opened file or hook at any width, else in a wide pane the previewed item,
 * else none. The same decisions {@link layout} makes, from the same input, so
 * the two can never disagree about which text belongs where.
 */
export function textTarget(input: Pick<LayoutInput, 'status' | 'view' | 'columns' | 'marked'>): Target | null {
  if (input.status.kind !== 'ready') return null
  const model = shown(input.status.model)
  const opened = openedOf(model, input.view)
  if (opened !== null) return textOf(opened)
  // A table on its own previews nothing: it is all the pane shows.
  if (input.view.kind === 'card' || input.columns < WIDE_MIN) return null
  const previewed = previewOf(model, input.marked)
  return previewed === null ? null : textOf(previewed.opened)
}

/**
 * The model with every string the pane draws stripped of control characters
 * (see `control.ts`): paths, origins, kinds, reasons, evidence, plugin names,
 * hook events, matchers, commands and sources, skill and agent names,
 * compaction triggers and times, the basis. Stripped here, once, so no
 * display point can miss it. `real` is left exactly as given: it is the
 * action's key, never drawn, and `kanon ack` must receive it unchanged. So
 * is a hook's key, taken from the text as the model gave it.
 */
function shown(model: PaneModel): ShownModel {
  const item = (i: PaneItem): PaneItem => ({
    ...i,
    path: stripControl(i.path),
    origin: stripControl(i.origin) as PaneItem['origin'],
    kind: stripControl(i.kind) as PaneItem['kind'],
    reason: i.reason === null ? null : stripControl(i.reason),
    verdict: i.verdict === null ? null : { ...i.verdict, evidence: stripControl(i.verdict.evidence) },
  })
  return {
    ...model,
    basis: stripControl(model.basis) as PaneModel['basis'],
    instructions: model.instructions.map(item),
    memory: model.memory.map(item),
    hooks: model.hooks.map(h => ({
      ...h,
      key: hookKey(h),
      plugin: h.plugin === null ? null : stripControl(h.plugin),
      scope: stripControl(h.scope) as PaneHook['scope'],
      event: stripControl(h.event),
      matcher: h.matcher === null ? null : stripControl(h.matcher),
      command: stripControl(h.command),
      source: stripControl(h.source),
    })),
    skills: model.skills.map(s => ({ ...s, scope: stripControl(s.scope) as PaneSkill['scope'], plugin: s.plugin === null ? null : stripControl(s.plugin), name: stripControl(s.name), path: stripControl(s.path) })),
    agentMemory: model.agentMemory.map(m => ({ ...m, scope: stripControl(m.scope) as PaneAgentMemory['scope'], agent: stripControl(m.agent), path: stripControl(m.path) })),
    compactions: model.compactions.map(c => ({ ...c, t: stripControl(c.t), trigger: stripControl(c.trigger) })),
  }
}

function loadingView(frame: number, { roomy }: Room): Drawn {
  const n = Number.isFinite(frame) ? Math.abs(Math.floor(frame)) : 0
  const glyph = SPINNER[n % SPINNER.length]!
  const row: Row = { key: 'loading', segments: [{ text: spaces(roomy ? 3 : 2) }, { text: glyph, tone: 'accent' }, { text: ' Reading the session…', tone: 'text', bold: true }] }
  return { body: budget => (budget >= 2 ? [blankRow('loading-gap'), row] : [row]), keys: [] }
}

/** Why there is nothing to show, and the one thing to do about it. */
function errorView(reason: string, { width, roomy }: Room): Drawn {
  const setting = { roomy }
  const lines = wrap(reason, roomIn(width, setting)).map(text => ({ cells: [{ text, tone: 'quiet' as const }] }))
  return {
    body: budget => {
      const rows = panel<Action>({ title: 'Kanon could not read the session', rows: lines }, width, setting).map((segments, i): Row => ({ key: `error-${i}`, segments }))
      return rows.length < budget ? [blankRow('error-gap'), ...rows] : rows
    },
    keys: [{ key: 'r', does: 'retry', press: { kind: 'retry' } }],
  }
}

/**
 * The keys that work in this view and, at the right, the feedback while there
 * is one, or how to give the pane the keyboard. When both do not fit the
 * feedback wins and the hint loses. The kit leaves out the last keys of a
 * footer too narrow for all: `b` comes first wherever there is one, since a
 * view nobody can leave is worse than one with fewer shortcuts.
 */
function footerRow(keys: Key[], input: LayoutInput, width: number): Segment[] {
  const left = footer<Action>(keys, width, input.focused === false ? null : input.ring)
  const right: Segment[] = input.feedback !== null ? [{ text: input.feedback, tone: 'good' }] : input.focused === false ? [{ text: FOCUS_HINT, tone: 'quiet' }] : []
  if (right.length === 0) return left
  if (sizeOf(left) + 2 + sizeOf(right) <= width) return spread(left, right, width)
  return input.feedback !== null ? clip(right, width) : left
}

/** Tab walks the focus over the names and Enter presses the one it is on. Claude Code's own keys, so no buttons. */
const listKeys = (input: LayoutInput): Key[] => (input.isTerminal === false ? [] : [{ key: 'tab', does: 'move' }, { key: 'enter', does: 'open' }])
const BACK: Key = { key: 'b', does: 'back', press: { kind: 'back' } }
const pageKeys = ({ next, previous }: { next: boolean; previous: boolean }): Key[] => [
  ...(next ? [{ key: 'n', does: 'next', press: { kind: 'next' } } satisfies Key] : []),
  ...(previous ? [{ key: 'p', does: 'previous', press: { kind: 'previous' } } satisfies Key] : []),
]

/** `a: acknowledge`, for an item with a verdict not yet acknowledged; else nothing. */
const ackKey = (o: Opened): Key[] => (o.kind === 'item' && isOpen(o.item) ? [{ key: 'a', does: 'acknowledge', press: { kind: 'ack', real: o.item.real } }] : [])

/** What opening a row asks for; null for a skill with no file. */
function openAction(o: Opened): Action | null {
  if (o.kind === 'hook') return { kind: 'open', hook: o.hook.key }
  const real = o.kind === 'item' ? o.item.real : o.kind === 'agent' ? o.memory.real : o.skill.real
  return real === '' ? null : { kind: 'open', real }
}

/** A verdict not yet acknowledged. */
const isOpen = (item: PaneItem): boolean => item.verdict !== null && !item.acknowledged
/** Needs the person's eye: a verdict not yet acknowledged, or a file from a dependency. */
const flagged = (item: PaneItem): boolean => (item.verdict !== null && !item.acknowledged) || item.origin === 'foreign'
const sortFlagged = (items: PaneItem[]): PaneItem[] => [...items.filter(flagged), ...items.filter(i => !flagged(i))]

/** What an item needs from the person: an open verdict first, then where it comes from. */
function itemState(item: PaneItem): { state: State; word: string } {
  if (isOpen(item)) return { state: 'look', word: item.verdict!.level === 'gone' ? 'gone' : 'may be stale' }
  if (item.origin === 'foreign') return { state: 'wrong', word: 'foreign' }
  return { state: 'fine', word: item.verdict === null ? '' : 'acknowledged' }
}

const signOf = (state: State): Segment => ({ text: `${SIGNS[state]} `, tone: STATE_TONES[state] })

// ---------------------------------------------------------------- the list

/** One table of the list: how long it is, how many of it are flagged, its columns, and its first `limit` rows. */
type Group = {
  key: string
  title: string
  length: number
  flagged: number
  note: string
  heads: (room: number) => Segment[]
  rows: (room: number, limit: number) => Line[]
}
/** A row of a table before the table draws it. */
type Line = { key: string; cells: Segment[] }

/** The blank row before a table and the one under its title: the one under the title is given up first. */
type Density = { gap: boolean; under: boolean }
/** The spacing the tiles may not take: a blank row between the tables. */
const AIR: Density = { gap: true, under: false }
const densities = (roomy: boolean): Density[] => [...(roomy ? [{ gap: true, under: true }] : []), AIR, { gap: false, under: false }]

/** The list: what it counts as tiles, its tables and, in a wide pane, an item previewed beside them. */
function listView(model: ShownModel, content: Content, room: Room, input: LayoutInput, lit: string | null): Drawn {
  const { width, roomy } = room
  const isWide = input.columns >= WIDE_MIN
  const previewed = isWide ? previewOf(model, input.marked) : null
  const open = previewed === null ? null : openAction(previewed.opened)
  const groups = groupsOf(model)
  const isAiry = (budget: number): boolean => groups.reduce((n, g) => n + cost(g, Math.max(1, g.flagged), AIR), 0) <= budget
  return {
    tiles: { items: tilesOf(model), isAiry },
    keys: [
      ...(groups.some(g => g.key !== 'compaction') ? listKeys(input) : []),
      ...(open === null ? [] : [{ key: 'o', does: 'open', press: open }]),
      ...(previewed === null ? [] : ackKey(previewed.opened)),
    ],
    body: budget => {
      const empty = model.instructions.length + model.memory.length === 0
      const none = (w: number): Row[] => (empty ? [blankRow('empty-gap'), { key: 'empty', segments: [{ text: spaces(roomy ? 3 : 2) }, { text: fit('No instruction files in this session.', w), tone: 'quiet' }] }] : [])
      const list = (w: number, marked: string | null): Row[] => {
        const top = none(w)
        return [...top, ...listRows(groups, w, roomy, budget - top.length, marked)]
      }
      if (!isWide) return list(width, lit)
      const [left, right] = gridColumns(width)
      // A preview is read from its top: it has no keys to page it, so it never scrolls.
      const detail = previewed !== null ? detailBody(previewed.opened, 0, contentOf(previewed.opened, content), right, roomy, budget).rows : hintRows(right, roomy)
      return beside(list(left, previewed?.key ?? null), detail, left)
    },
  }
}

/** Two columns as one: every left row filled to its width, the right one after the gap. */
function beside(left: Row[], right: Row[], width: number): Row[] {
  return Array.from({ length: Math.max(left.length, right.length) }, (_, i) => {
    const own = left[i]?.segments ?? []
    return { key: `${left[i]?.key ?? `left-${i}`}|${right[i]?.key ?? ''}`, segments: [...own, { text: spaces(width - sizeOf(own) + GRID_GAP) }, ...(right[i]?.segments ?? [])] }
  })
}

/** A wide pane's right half with nothing to preview. */
function hintRows(width: number, roomy: boolean): Row[] {
  const text = fit('Nothing flagged. Move to a file to read it here.', roomIn(width, { roomy }))
  return [blankRow('hint-gap'), ...panel<Action>({ title: 'Preview', rows: [{ cells: [{ text, tone: 'quiet' }] }] }, width, { roomy }).map((segments, i) => ({ key: `hint-${i}`, segments }))]
}

/** What the session holds, as the figures the pane leads with. */
function tilesOf(model: ShownModel): Tile[] {
  const ofItems = (label: string, items: PaneItem[], more: number): Tile => {
    const states = items.map(itemState).filter(s => s.state !== 'fine')
    const words = [...new Set(states.map(s => s.word))].map(w => `${grouped(states.filter(s => s.word === w).length)} ${w.replace('may be ', '')}`)
    const state: State = states.some(s => s.state === 'wrong') ? 'wrong' : states.length > 0 ? 'look' : items.length > 0 ? 'fine' : 'neutral'
    const n = items.length + more
    return { label, figure: grouped(n), remark: words.length > 0 ? words.join(' · ') : n === 1 ? 'file' : 'files', state }
  }
  const injected = model.hooks.filter(h => h.injected !== null).length
  const invoked = model.skills.filter(s => s.invoked).length
  return [
    ofItems('Instructions', model.instructions, 0),
    ofItems('Memory', model.memory, model.agentMemory.length),
    { label: 'Hooks', figure: grouped(model.hooks.length), remark: `${grouped(injected)} added text`, state: 'neutral' },
    { label: 'Skills', figure: grouped(model.skills.length), remark: `${grouped(invoked)} invoked`, state: 'neutral' },
  ]
}

type Value = { text: string; tone?: Segment['tone']; bold?: boolean }
type Column<T> = { name: string; of: (x: T) => Value }

/** Right-hand columns as wide as what they hold, those with nothing in them left out. They take at most half the row, the last going first. */
function columnsFor<T>(list: readonly T[], defs: Column<T>[]) {
  const kept = defs.filter(d => list.some(x => d.of(x).text !== ''))
  const widths = kept.map(d => ({ name: d.name, width: 2 + Math.min(NAME_MAX, Math.max(cells(d.name), ...list.map(x => cells(d.of(x).text)))) }))
  const at = (room: number) => columnsOf(widths, Math.floor(room / 2))
  return {
    heads: (room: number): Segment[] => at(room).heads,
    /** A row: what `left` makes of the room beside the columns, then the columns. */
    row: (x: T, room: number, left: (room: number) => Segment[]): Segment[] => {
      const c = at(room)
      return spread(left(Math.max(1, room - c.width - (c.width > 0 ? 1 : 0))), c.cells(kept.map(d => d.of(x))), room)
    },
  }
}

/** The tables with something in them. */
function groupsOf(model: ShownModel): Group[] {
  const quiet = (text: string): Value => ({ text })
  const stateOfItem = (i: PaneItem): Value => {
    const { state, word } = itemState(i)
    return state === 'wrong' ? quiet('') : { text: word, ...(state === 'look' ? { tone: 'look' as const } : {}) }
  }
  const from = (x: { scope: string; plugin: string | null }): Value => quiet(whoOf(x))

  const instructions = sortFlagged(model.instructions)
  const ic = columnsFor(instructions, [{ name: 'State', of: stateOfItem }, { name: 'From', of: i => ({ text: i.origin, ...(i.origin === 'foreign' ? { tone: 'wrong' as const } : {}) }) }])

  // The project's memory, flagged first, then the memory each subagent keeps, which is never judged.
  type Kept = { item: PaneItem } | { agent: PaneAgentMemory }
  const memory: Kept[] = [...sortFlagged(model.memory).map(item => ({ item })), ...model.agentMemory.map(agent => ({ agent }))]
  const mc = columnsFor(memory, [{ name: 'State', of: m => ('item' in m ? stateOfItem(m.item) : quiet('')) }, { name: 'Agent', of: m => quiet('agent' in m ? m.agent.agent : '') }])

  const hc = columnsFor(model.hooks, [
    { name: 'Times', of: h => (h.injected !== null ? quiet(times(h.injected.count)) : quiet(h.shared ? 'shared' : '')) },
    { name: 'Chars', of: h => (h.injected === null ? quiet('') : { text: kilo(h.injected.chars), tone: 'text' }) },
    { name: 'From', of: from },
  ])
  const ew = Math.min(NAME_MAX, Math.max(0, ...model.hooks.map(h => cells(eventOf(h)))))

  const sc = columnsFor(model.skills, [{ name: 'State', of: s => ({ text: s.invoked ? 'invoked' : '', tone: 'good' }) }, { name: 'From', of: from }])
  const cc = columnsFor(model.compactions, [{ name: 'Before', of: c => quiet(grouped(c.preTokens)) }, { name: 'After', of: c => ({ text: grouped(c.postTokens), tone: 'text' }) }])

  const groups: Group[] = [
    {
      key: 'instructions',
      title: 'Instructions',
      length: instructions.length,
      flagged: instructions.filter(flagged).length,
      note: plural(instructions.length, 'file', 'files'),
      heads: ic.heads,
      rows: (room, limit) => instructions.slice(0, limit).map(i => ({ key: `instructions:${i.real}`, cells: ic.row(i, room, w => fileCells(itemState(i).state, i, w, `instructions:${i.real}`)) })),
    },
    {
      key: 'memory',
      title: 'Memory',
      length: memory.length,
      flagged: model.memory.filter(flagged).length,
      note: plural(memory.length, 'file', 'files'),
      heads: mc.heads,
      rows: (room, limit) =>
        memory.slice(0, limit).map(m => {
          const file = 'item' in m ? m.item : m.agent
          return { key: `memory:${file.real}`, cells: mc.row(m, room, w => fileCells('item' in m ? itemState(m.item).state : 'neutral', file, w, `memory:${file.real}`)) }
        }),
    },
    {
      key: 'hooks',
      title: 'Hooks',
      length: model.hooks.length,
      flagged: 0,
      note: grouped(model.hooks.length),
      heads: hc.heads,
      rows: (room, limit) =>
        kept(model.hooks, limit, h => h.injected !== null).map(h => {
          // The event is the button that opens the hook, as a file name opens a file.
          const left = (w: number): Segment[] => {
            const event = fit(eventOf(h), Math.min(ew, w))
            const name: Segment = { text: event, tone: 'text', press: { kind: 'open', hook: h.key }, key: `hooks:${h.key}` }
            const rest = w - ew - 2
            return h.command === '' || rest < COMMAND_MIN ? [name] : [name, { text: spaces(ew + 2 - cells(event)) }, { text: fit(h.command, rest), tone: 'quiet' }]
          }
          return { key: `hooks:${h.key}`, cells: hc.row(h, room, left) }
        }),
    },
    {
      key: 'skills',
      title: 'Skills',
      length: model.skills.length,
      flagged: 0,
      note: grouped(model.skills.length),
      heads: sc.heads,
      rows: (room, limit) =>
        kept(model.skills, limit, s => s.invoked).map(s => {
          const key = `skills:${s.real === '' ? s.name : s.real}`
          // A skill Claude Code ran that no directory explains has no file to open.
          return { key, cells: sc.row(s, room, w => [{ text: fit(s.name, w), tone: 'text', ...(s.real === '' ? {} : { press: { kind: 'open', real: s.real }, key }) }]) }
        }),
    },
    {
      key: 'compaction',
      title: 'Compaction',
      length: model.compactions.length,
      flagged: 0,
      note: 'in tokens',
      heads: cc.heads,
      rows: (room, limit) =>
        model.compactions.slice(0, limit).map((c, i) => {
          const time = /T(\d\d:\d\d)/.exec(c.t)?.[1]
          return { key: `compaction:${i}`, cells: cc.row(c, room, w => clip([{ text: fit(c.trigger, w), tone: 'text' }, ...(time === undefined ? [] : [{ text: `  ${time}`, tone: 'quiet' as const }])], w)) }
        }),
    },
  ]
  return groups.filter(g => g.length > 0)
}

/**
 * The first `limit` of `list` to show, in its own order. When the card is
 * cut, the rows that `acted` (a hook that injected, a skill that ran) are
 * kept before the quiet ones: in scope order the silent hooks came first, and
 * a pane 24 rows tall showed two of 45 hooks and none that had injected.
 */
function kept<T>(list: T[], limit: number, acted?: (x: T) => boolean): T[] {
  if (acted === undefined || limit >= list.length) return list.slice(0, limit)
  const loud = list.filter(acted).slice(0, limit)
  const quiet = new Set(list.filter(x => !acted(x)).slice(0, limit - loud.length))
  const keep = new Set(loud)
  return list.filter(x => keep.has(x) || quiet.has(x))
}

/** How many injections a hook's row stands for: `×88`. */
const times = (n: number): string => `×${grouped(n)}`

/** Where a hook or skill comes from: its plugin's name, else its scope. */
const whoOf = (x: { scope: string; plugin: string | null }): string => x.plugin ?? x.scope

/** A hook's event with its matcher, as the transcript writes it: `PreToolUse:Bash`. */
const eventOf = (h: Pick<PaneHook, 'event' | 'matcher'>): string => (h.matcher === null ? h.event : `${h.event}:${h.matcher}`)

/** `42` below a thousand, `9.1k` from there: in thousands, under 50 would read `0.0k`. */
const kilo = (n: number): string => (n < 1000 ? String(n) : `${(n / 1000).toFixed(1)}k`)

/** A file's row: its sign, then its path cut in the folders, the file name a button that opens it. */
function fileCells(state: State, file: { path: string; real: string }, room: number, key: string): Segment[] {
  return [signOf(state), ...pathSegments(file.path, file.real, room - 2, key)]
}

/** A path cut in its folders to `room`, the file name a button that opens the file at `real`. */
function pathSegments(path: string, real: string, room: number, key: string): Segment[] {
  const { dir, base } = pathParts(path, room)
  return [...(dir === '' ? [] : [{ text: dir, tone: 'quiet' as const }]), ...(base === '' ? [] : [{ text: base, tone: 'text' as const, press: { kind: 'open' as const, real }, key }])]
}

/** A table's rows at a density: the blank row before it and the one under its title only where the density keeps them. */
function tableRows(g: Pick<Group, 'key' | 'title' | 'note' | 'heads'>, lines: Line[], width: number, roomy: boolean, density: Density, lit: string | null): Row[] {
  const drawn = table<Action>({ title: g.title, note: g.note, heads: g.heads(roomIn(width, { roomy })) as never, rows: lines.map(l => ({ cells: l.cells, selected: l.key === lit })) }, width, { roomy })
  return [
    ...(density.gap ? [blankRow(`gap-${g.key}`)] : []),
    { key: `${g.key}-head`, segments: drawn[0]! },
    ...(density.under ? [blankRow(`${g.key}-under`)] : []),
    ...drawn.slice(drawn.length - lines.length).map((segments, i) => ({ key: lines[i]!.key, segments })),
  ]
}

function listRows(groups: Group[], width: number, roomy: boolean, budget: number, lit: string | null): Row[] {
  const room = roomIn(width, { roomy })
  const { shown, limits, density } = allocate(groups, budget, roomy)
  return groups.flatMap((g, i) => (shown[i] ? tableRows(g, [...g.rows(room, limits[i]!), ...moreLine(g, limits[i]!)], width, roomy, density, lit) : []))
}

/** `n more ↓` under a table cut short, a button that opens the table on its own; nothing when it is whole. */
function moreLine(g: Group, limit: number): Line[] {
  if (limit >= g.length) return []
  const key = `${g.key}-more`
  return [{ key, cells: [{ text: `${grouped(g.length - limit)} more ↓`, tone: 'quiet', press: { kind: 'card', group: g.key }, key }] }]
}

/** The rows {@link tableRows} gives a group shown `limit` long, counted without building them. */
const cost = (g: Group, limit: number, d: Density): number => (d.gap ? 1 : 0) + 1 + (d.under ? 1 : 0) + limit + (limit < g.length ? 1 : 0)

/**
 * Which tables show, how long each list is, and at what density, in `budget`
 * rows. The order of what gives way is the order of what matters least:
 * spacing first, then tables without a flag (from the last), then flagged
 * items beyond each table's first, then flagged tables (from the last). So a
 * table with a flag shows every flag before a plain one keeps a single row,
 * and none shows its title with nothing under it. Whatever is left grows
 * every list a row at a time in turn.
 */
function allocate(groups: Group[], budget: number, roomy: boolean): { shown: boolean[]; limits: number[]; density: Density } {
  const limits = groups.map(g => Math.max(1, g.flagged))
  const shown = groups.map(() => true)
  const all = densities(roomy)
  const total = (d: Density) => groups.reduce((n, g, i) => n + (shown[i] ? cost(g, limits[i]!, d) : 0), 0)
  let density = all.find(d => total(d) <= budget)
  if (density === undefined) {
    const d = all[all.length - 1]!
    density = d
    const fits = () => total(d) <= budget
    const last = [...groups.keys()].reverse()
    for (const i of last.filter(i => groups[i]!.flagged === 0)) {
      if (fits()) break
      shown[i] = false
    }
    // Flags beyond the first of each table, one at a time from the last table, until they fit.
    while (!fits()) {
      const i = last.find(i => shown[i] && limits[i]! > 1)
      if (i === undefined) break
      limits[i]! -= 1
    }
    for (const i of last) {
      if (fits()) break
      shown[i] = false
    }
  }
  const d = density
  const open = new Set([...groups.keys()].filter(i => shown[i]))
  while (open.size > 0) {
    for (const i of [...open]) {
      if (limits[i]! >= groups[i]!.length) {
        open.delete(i)
        continue
      }
      limits[i]! += 1
      if (total(d) > budget) {
        limits[i]! -= 1
        open.delete(i)
      }
    }
  }
  return { shown, limits, density: d }
}

// -------------------------------------------------------------- the detail

/** The name shown for an item: its file name. */
const baseName = (path: string): string => path.slice(path.lastIndexOf('/') + 1)

/** An opened item's details: what it is, its name, its labelled rows, and what its text is called. */
type Details = { title: string; name: string; text: string; lines: Line[] }

function detailsOf(opened: Opened, room: number): Details {
  const value = Math.max(1, room - LABEL_COLUMN)
  const field = (key: string, label: string, segments: Segment[]): Line => ({ key: `detail-${key}`, cells: [{ text: padEnd(label, LABEL_COLUMN), tone: 'quiet' }, ...segments] })
  const plain = (text: string): Segment[] => [{ text, tone: 'text' }]
  const quiet = (text: string): Segment[] => [{ text, tone: 'quiet' }]
  const path = (p: string): Segment[] => {
    const { dir, base } = pathParts(p, value)
    return [...(dir === '' ? [] : quiet(dir)), { text: base, tone: 'text', bold: true }]
  }
  if (opened.kind === 'hook') {
    // Whose it is, what it runs and where that is set, then how often it
    // injected and how much; when more than once, the text under it is its
    // most recent.
    const h = opened.hook
    const i = h.injected
    const many = i !== null && i.count > 1
    return {
      title: 'Hook',
      name: eventOf(h),
      text: 'What it added',
      lines: [
        field('from', 'from', plain(whoOf(h))),
        ...wrap(h.command, value).map((line, n) => field(`command-${n}`, n === 0 ? 'command' : '', plain(line))),
        ...(h.source === '' ? [] : [field('source', 'source', quiet(fitStart(h.source, value)))]),
        field('count', 'injected', i === null ? quiet(h.shared ? 'cannot be told apart' : 'nothing this run') : plain(many ? `${grouped(i.count)} times` : 'once')),
        ...(i === null ? [] : [field('size', 'size', [...plain(grouped(i.chars)), ...quiet(many ? ' chars in total' : ' chars')])]),
        ...(many ? [field('shown', 'shown', plain(`most recent of ${grouped(i.count)}`))] : []),
      ],
    }
  }
  if (opened.kind === 'skill') {
    const s = opened.skill
    return {
      title: 'Skill',
      name: s.name,
      text: 'Contents',
      lines: [
        field('from', 'from', plain(whoOf(s))),
        ...(s.real === '' ? [] : [field('path', 'path', path(s.path))]),
        field('invoked', 'invoked', s.invoked ? [{ text: 'this run', tone: 'good' }] : quiet('not this run')),
      ],
    }
  }
  if (opened.kind === 'agent') {
    const m = opened.memory
    return { title: 'Agent memory', name: baseName(m.path), text: 'Contents', lines: [field('agent', 'agent', plain(m.agent)), field('scope', 'scope', plain(m.scope)), field('path', 'path', path(m.path))] }
  }
  // What the item is, where it came from, and for a flag its evidence and whether it was acknowledged.
  const item = opened.item
  const lines = [
    field('path', 'path', path(item.path)),
    field('origin', 'origin', item.origin === 'foreign' ? [signOf('wrong'), { text: 'foreign', tone: 'wrong' }] : plain(item.origin)),
    field('reason', 'reason', item.reason === null ? quiet('not observed') : plain(item.reason)),
  ]
  if (item.verdict === null) {
    lines.push(field('verdict', 'verdict', quiet('none')))
  } else {
    lines.push(field('verdict', 'verdict', [signOf('look'), { text: item.verdict.level === 'gone' ? 'gone' : 'may be stale', tone: 'look' }]))
    wrap(item.verdict.evidence, value).forEach((line, i) => lines.push(field(`evidence-${i}`, i === 0 ? 'evidence' : '', plain(line))))
    lines.push(field('state', 'state', item.acknowledged ? [signOf('fine'), ...plain('acknowledged, still holds')] : quiet('not acknowledged')))
  }
  return { title: item.kind === 'memory' ? 'Memory' : 'Instruction', name: baseName(item.path), text: 'Contents', lines }
}

/** The fewest rows of text a detail keeps before it gives up its spacing. */
const TEXT_MIN = 3

/** The text as rows: each line cut into rows of `width` cells, each row remembering the line it came from; or the quiet rows that stand in for it. */
type TextRows = { kind: 'lines'; all: Array<{ text: string; line: number }>; of: number; truncated: boolean } | { kind: 'note'; rows: Array<{ key: string; text: string }> }

function textRowsOf(content: Content, width: number): TextRows {
  if ('lines' in content) {
    if (content.lines.length === 0) return { kind: 'note', rows: [{ key: 'text-empty', text: 'nothing to show' }] }
    const all = content.lines.flatMap((l, line) => {
      const parts = wrapCells(stripControl(l), width)
      return (parts.length === 0 ? [''] : parts).map(text => ({ text, line }))
    })
    return { kind: 'lines', all, of: content.lines.length, truncated: content.truncated }
  }
  if ('error' in content) return { kind: 'note', rows: wrap(stripControl(content.error), width).map((text, i) => ({ key: `text-error-${i}`, text })) }
  return { kind: 'note', rows: [{ key: 'text-loading', text: 'Reading…' }] }
}

/**
 * How a detail spends `budget` rows `width` wide: its spacing, and how many
 * rows are left for the text under its heading (`page`, what `n` and `p` move
 * by).
 *
 * The text gives way first. The spacing goes before the text drops under
 * {@link TEXT_MIN} rows; past that the text shrinks, then goes with its
 * heading, and only then are the details themselves cut. A finding's evidence
 * is never pushed off the pane to make room for the file it is about.
 */
function detailGeometry(opened: Opened, content: Content, width: number, roomy: boolean, budget: number) {
  const inner = roomIn(width, { roomy })
  const details = detailsOf(opened, inner)
  const text = textRowsOf(content, inner)
  const need = text.kind === 'lines' ? text.all.length : text.rows.length
  // The panel's own blank rows (above and under its title, and its last) go with the one under the text's heading.
  const roomAt = (d: Density) => budget - (d.gap ? 2 : 0) - (d.under ? 4 : 0) - 1 - details.lines.length - 1
  const all = densities(roomy)
  const density = all.find(d => roomAt(d) >= Math.min(need, TEXT_MIN)) ?? all[all.length - 1]!
  const page = Math.min(need, Math.max(0, roomAt(density)))
  return { details, text, density, page, total: text.kind === 'lines' ? text.all.length : 0 }
}

/** `scroll` held inside a text `total` rows long shown `page` at a time: never before its first row, never so far that the last page is not full. */
const clampScroll = (scroll: number, total: number, page: number): number => (page <= 0 ? 0 : Math.min(Math.max(0, Math.floor(scroll) || 0), Math.max(0, total - page)))

/** `lines 41–80 of 212`, `line 3 of 8`, `rows 1–9 of 40`. */
const position = (one: string, first: number, last: number, of: number): string => (first === last ? `${one} ${grouped(first)} of ${grouped(of)}` : `${one}s ${grouped(first)}–${grouped(last)} of ${grouped(of)}`)

/**
 * A detail's rows: its details, then its text from `scroll` under a heading
 * that says, when the text is cut, where in it the rows are (by the lines of
 * the text, not by the rows). With whether there is more text after (`next`)
 * and before (`previous`) what shows.
 */
function detailBody(opened: Opened, scroll: number, content: Content, width: number, roomy: boolean, budget: number): { rows: Row[]; next: boolean; previous: boolean } {
  const { details, text, density, page, total } = detailGeometry(opened, content, width, roomy, budget)
  const drawn = panel<Action>({ title: details.title, note: details.name, rows: details.lines.map(l => ({ cells: l.cells })) }, width, { roomy })
  const lead = roomy ? 3 : 1
  const fields = details.lines.map((l, i): Row => ({ key: l.key, segments: drawn[lead + i]! }))
  const card: Row[] = density.under
    ? [{ key: 'detail-top', segments: drawn[0]! }, { key: 'detail-head', segments: drawn[1]! }, { key: 'detail-under', segments: drawn[2]! }, ...fields, { key: 'detail-end', segments: drawn.at(-1)! }]
    : [{ key: 'detail-head', segments: drawn[roomy ? 1 : 0]! }, ...fields]
  const rows = density.gap ? [blankRow('gap-detail'), ...card] : card
  if (page === 0) return { rows: rows.slice(0, budget), next: false, previous: false }

  const line = (key: string, value: string, tone: 'text' | 'quiet'): Row => ({ key, segments: [{ text: spaces(roomy ? 3 : 2) }, { text: value, tone }] })
  let under: Row[]
  let note = ''
  let start = 0
  if (text.kind === 'lines') {
    start = clampScroll(scroll, total, page)
    const shown = text.all.slice(start, start + page)
    under = shown.map((r, i) => line(`text-${start + i}`, r.text, 'text'))
    note = page < total ? position('line', shown[0]!.line + 1, shown.at(-1)!.line + 1, text.of) : plural(text.of, 'line', 'lines')
    if (text.truncated) note += ' · truncated'
  } else {
    under = text.rows.slice(0, page).map(r => line(r.key, r.text, 'quiet'))
  }
  const heading = tableRows({ key: 'content', title: details.text, note, heads: () => [] }, [], width, roomy, density, null)
  return { rows: [...rows, ...heading, ...under], next: start + page < total, previous: start > 0 }
}

/**
 * An item or injection opened in place, full width at every size: reading
 * wants the room more than it wants the list beside it. The footer offers
 * `n` and `p` only where they move the text, and `a` for an open flag.
 */
function detailView(opened: Opened, scroll: number, content: Content, room: Room, input: LayoutInput): Drawn {
  const at = (budget: number) => detailBody(opened, scroll, content, room.width, room.roomy, budget)
  return { keys: [BACK, ...pageKeys(at(bodyRows(room))), ...ackKey(opened)], body: budget => at(budget).rows }
}

/** The rows a view without tiles has between its header and its keys. */
const bodyRows = ({ height }: Room): number => Math.max(0, height - (height < 3 ? 0 : 1) - (height >= AIRY ? 2 : 1))

// ----------------------------------------------------------- a table alone

/**
 * How a table shown on its own spends the pane: its spacing, and how many
 * rows of its list show (`page`, what `n` and `p` move by). Null when the
 * model has no such table, or it is empty: the list shows instead.
 */
function cardGeometry(model: ShownModel, key: string, room: Room) {
  const g = groupsOf(model).find(x => x.key === key)
  if (g === undefined) return null
  const budget = bodyRows(room)
  const roomAt = (d: Density) => budget - (d.gap ? 1 : 0) - 1 - (d.under ? 1 : 0)
  const all = densities(room.roomy)
  const density = all.find(d => roomAt(d) >= Math.min(g.length, TEXT_MIN)) ?? all[all.length - 1]!
  return { g, density, page: Math.min(g.length, Math.max(0, roomAt(density))), total: g.length }
}

/** A table on its own: its rows from `scroll`, where they are when cut, and the keys that move them. */
function cardView(model: ShownModel, view: CardView, room: Room, input: LayoutInput, lit: string | null): Drawn | null {
  const geo = cardGeometry(model, view.group, room)
  if (geo === null) return null
  const { g, density, page, total } = geo
  const start = clampScroll(view.scroll ?? 0, total, page)
  const lines = page <= 0 ? [] : g.rows(roomIn(room.width, { roomy: room.roomy }), total).slice(start, start + page)
  const note = page > 0 && page < total ? position('row', start + 1, start + page, total) : g.note
  return {
    keys: [BACK, ...pageKeys({ next: start + page < total, previous: start > 0 }), ...listKeys(input)],
    body: () => tableRows({ ...g, note }, lines, room.width, room.roomy, density, lit),
  }
}

/** The input the text's paging depends on: what the mod keeps, at the size it last drew. */
type PagingInput = Pick<LayoutInput, 'status' | 'view' | 'columns' | 'rows' | 'isPinned' | 'isTerminal'> & { content: Content | null }

/** How the opened detail's text, or a table on its own, is paged at the drawn size; null where nothing is. */
function pagingOf(input: PagingInput): { page: number; total: number } | null {
  if (input.status.kind !== 'ready') return null
  const model = shown(input.status.model)
  const room = roomOf(input)
  if (input.view.kind === 'card') return cardGeometry(model, input.view.group, room)
  const opened = openedOf(model, input.view)
  if (opened === null) return null
  return detailGeometry(opened, contentOf(opened, input.content ?? { loading: true }), room.width, room.roomy, bodyRows(room))
}

/** The rows an open detail's text, or a table on its own, shows at once at the drawn size: what `n` and `p` page by. */
export const contentPage = (input: PagingInput): number => Math.max(1, pagingOf(input)?.page ?? 1)

/**
 * `scroll` held inside the open detail's text, as the layout holds it. The
 * mod stores only what this returns, so `p` after scrolling past the end
 * moves at once.
 */
export function contentScroll(input: PagingInput, scroll: number): number {
  const at = pagingOf(input)
  return at === null ? 0 : clampScroll(scroll, at.total, at.page)
}

/** `text` in lines of at most `width` cells, broken between words; a word too long alone is cut, a path from its front. */
function wrap(text: string, width: number): string[] {
  if (width <= 0) return []
  const out: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const word of para.split(/\s+/).filter(w => w !== '')) {
      const next = line === '' ? word : `${line} ${word}`
      if (cells(next) <= width) {
        line = next
        continue
      }
      if (line !== '') out.push(line)
      line = cells(word) <= width ? word : word.includes('/') ? fitStart(word, width) : fit(word, width)
    }
    if (line !== '') out.push(line)
  }
  return out
}
