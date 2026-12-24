/**
 * The mod's module state and the transitions that keep it consistent: what
 * the pane shows (status, view, feedback, the spinner's frame), the timers
 * that move it on, and the registration's retry generation.
 *
 * Module variables, not session atoms: they live for one load of the module
 * and reset on a hot reload, which is what the pane wants. It never
 * remembers being open, so a fresh load starting from "closed" is correct.
 */
import { NO_LOOK, type Look } from '../kit/look'
import type { Content, Status, Target, View } from '../lib/layout'
import type { Port, Timer } from './port'

/** The pane's id, and the `requestId` its render hook matches. */
export const PANE = 'kanon'
/** One spinner frame. */
const SPIN_MS = 100
/** How long the footer carries a feedback note (`✓ acknowledged`). */
const FEEDBACK_MS = 2_000

export const mod = {
  status: { kind: 'loading' } as Status,
  view: { kind: 'list' } as View,
  feedback: null as string | null,
  frame: 0,
  /**
   * The text the pane shows under a detail (the opened item, or the wide
   * tier's previewed one): whose it is (`key`, by `targetKey`), and
   * `kanon show`'s answer, still reading, or why it could not.
   */
  text: {
    key: null as string | null,
    target: null as Target | null,
    content: null as Content | null,
    /**
     * Bumped whenever the text wanted changes (open, back, another preview,
     * close): a `show` that lands under another number belongs to text
     * nobody is reading any more, and is dropped.
     */
    ticket: 0,
    /** Single flight: one `show` at a time; whatever is wanted when it lands is read next. */
    running: false,
  },
  /** The pane's size at its last render: what `n`, `p` and the wheel page and clamp by. */
  drawn: { columns: 60, rows: 40, isPinned: true, isTerminal: true },
  /** What decides the pane's colours, read at the session's start and when the pane opens. */
  look: NO_LOOK as Look,
  /** Where the keyboard is and was: the button that has it, and the row of the list it was on last, which a wide pane previews. */
  focus: { ring: null as string | null, marked: null as string | null },
  /** The buttons that opened what the pane shows, the last one last: `b` gives the keyboard back to it. */
  from: [] as string[],
  /** Whether the pane is open, as this module last saw it opened or closed. */
  open: false,
  /**
   * Bumped on every open and close: a read that lands under another number
   * belongs to a pane that has since closed (or closed and opened again), so
   * its answer is never shown as this pane's.
   */
  generation: 0,
  timers: { spinner: null as Timer | null, feedback: null as Timer | null },
  /** Single flight: one read at a time; a request during it asks for one more read after it. */
  refresh: { running: false, again: false },
  /** The runtime that started last time: `bun`, or `~/.bun/bin/bun` once a bare `bun` could not. */
  bun: null as string | null,
  registration: { registered: false, failureLogged: false, timer: null as Timer | null, generation: 0 },
}

/** Sets what the pane shows and redraws it; the spinner turns exactly while the status is loading. */
export function setStatus(io: Port, status: Status): void {
  mod.status = status
  if (status.kind === 'loading') startSpinner(io)
  else stopSpinner()
  io.ui.invalidate('ui.render')
}

/** Sets the view (the list, or one item opened in place) and redraws. */
export function setView(io: Port, view: View): void {
  mod.view = view
  io.ui.invalidate('ui.render')
}

function startSpinner(io: Port): void {
  if (mod.timers.spinner !== null) return
  try {
    mod.timers.spinner = io.clock.every(SPIN_MS, () => {
      // A status that left loading by a path that did not stop it stops it here.
      if (mod.status.kind !== 'loading' || !mod.open) return stopSpinner()
      mod.frame += 1
      io.ui.invalidate('ui.render')
    })
  } catch {
    // No clock (the session torn down): the spinner stands still, and nothing else is lost.
    mod.timers.spinner = null
  }
}

function stopSpinner(): void {
  mod.timers.spinner?.cancel()
  mod.timers.spinner = null
}

/** The footer of an open pane carries `text` for two seconds, then lets it go; a newer note replaces an older one and its timer. */
export function say(io: Port, text: string): void {
  // Said to a closed pane, it would start a timer nobody sees and greet the next open with stale news.
  if (!mod.open) return
  mod.timers.feedback?.cancel()
  mod.feedback = text
  io.ui.invalidate('ui.render')
  try {
    mod.timers.feedback = io.clock.after(FEEDBACK_MS, () => {
      mod.timers.feedback = null
      mod.feedback = null
      io.ui.invalidate('ui.render')
    })
  } catch {
    // Without a clock a note that stayed would lie about when it happened: drop it now instead.
    mod.timers.feedback = null
    mod.feedback = null
  }
}

/** The pane opened: it starts from the list, reading, with nothing said. */
export function paneOpened(io: Port): void {
  mod.generation += 1
  mod.open = true
  mod.view = { kind: 'list' }
  mod.focus = { ring: null, marked: null }
  mod.from = []
  mod.feedback = null
  forgetText()
  setStatus(io, { kind: 'loading' })
}

/** The pane closed, by the command or the person: every timer stops, and nothing about it is kept. */
export function paneClosed(): void {
  mod.generation += 1
  mod.open = false
  stopSpinner()
  mod.timers.feedback?.cancel()
  mod.timers.feedback = null
  mod.feedback = null
  mod.status = { kind: 'loading' }
  mod.view = { kind: 'list' }
  forgetText()
  mod.refresh.again = false
}

/** No text wanted any more: what is held goes, and a read in flight lands under an old ticket. */
export function forgetText(): void {
  mod.text.key = null
  mod.text.target = null
  mod.text.content = null
  mod.text.ticket += 1
}
