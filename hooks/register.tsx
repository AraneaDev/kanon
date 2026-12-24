/**
 * The hooks module: the engine port the mod's modules reach the engine
 * through (see `mod/port.ts` for why), and the events, each wired to what
 * `mod/` does. The engine loads this file and every file it imports from the
 * plugin. A hook here never lets a throw escape into the session.
 */
import type { EngineInterface, Register } from 'claude-code'

import { chooseForPane } from './kit/colours'
import { frameOf, readLook } from './kit/look'
import type { LookPort } from './kit/look'
import { layout } from './lib/layout'
import { asCard } from './lib/start'
import type { Action } from './lib/types'
import { reportText } from './mod/cli'
import { drawRows } from './mod/draw'
import type { Port } from './mod/port'
import { act, adoptOpenPane, endTurn, focused, openPane, scrollContent, startRegistration, textFor, toggle } from './mod/session'
import { claimStart, drawStart, showStart } from './mod/start'
import { mod, PANE, paneClosed } from './mod/state'

/** The pane's height when the surface names none. */
const DEFAULT_ROWS = 40

/**
 * What the look is read from. An older Claude Code refuses a module that hands
 * `$` itself to an imported function, and one that reads a variable by a name
 * it cannot list, so each call is spelled out here.
 */
const lookPort = ($: EngineInterface): LookPort => ({
  config: { list: () => $.config.list() },
  env: {
    get: async (name: string) => {
      switch (name) {
        case 'COLORTERM':
          return $.env.get('COLORTERM')
        case 'TERM':
          return $.env.get('TERM')
        case 'WT_SESSION':
          return $.env.get('WT_SESSION')
        case 'TMUX':
          return $.env.get('TMUX')
        case 'CLAUDE_CODE_TMUX_TRUECOLOR':
          return $.env.get('CLAUDE_CODE_TMUX_TRUECOLOR')
        default:
          return undefined
      }
    },
  },
  session: { version: () => $.session.version() },
})

/**
 * The engine as the mod's modules reach it, from this dispatch's `$`. The
 * engine follows `$` only into functions of this file, so every call the
 * modules make is spelled out once here.
 */
function portOf($: EngineInterface): Port {
  return {
    look: () => readLook(lookPort($)),
    clock: { after: (ms, run) => $.clock.after(ms, run), every: (ms, run) => $.clock.every(ms, run) },
    ui: {
      open: args => $.ui.open(args),
      close: args => $.ui.close(args),
      panes: () => $.ui.panes(),
      invalidate: event => $.ui.invalidate(event),
      // An older Claude Code may not have it: the person tabs there.
      focus: async key => {
        try {
          return (await $.ui.focus({ requestId: 'kanon', key })).deny === undefined
        } catch {
          return false
        }
      },
      log: (text, options) => $.ui.log(text, options),
      toast: text => void $.ui.toast(text),
    },
    session: {
      id: () => $.session.id(),
      cwd: () => $.session.cwd(),
      surfaces: () => $.session.surfaces(),
      appendStart: async (text, data) => {
        // The name is a literal for the validator, and `data` is what the CLI printed as JSON.
        const answer = await $.session.append({ message: { type: 'system', name: 'kanon.start', content: [{ type: 'text', text }], data: data as never } })
        return !('deny' in answer)
      },
    },
    process: { run: (argv, options) => $.process.run(argv, options) },
    command: { register: args => $.command.register(args) },
    env: { home: () => $.env.get('HOME') },
    plugin: { root: $.plugin.root },
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    // A refused registration (no session bound yet, after a hot reload) is retried on the clock; the hook goes on regardless.
    const io = portOf($)
    mod.look = await io.look()
    await startRegistration(io).catch(() => undefined)
    // A pane left on screen across a hot reload reads the model now, not at the next turn's end.
    await adoptOpenPane(io).catch(() => undefined)
    return next(e)
  })

  // A subagent's own start is not the user's: the brief stays silent to them there, and so does this.
  on('classic.SessionStart', async ($, e, next) => {
    const io = portOf($)
    const claim = e.agent_id === undefined ? await claimStart(io, e.session_id) : 'none'
    try {
      return await next(e)
    } finally {
      await showStart(io, e.session_id, claim).catch(() => undefined)
    }
  })

  on('ui.render', { plugin: 'kanon', component: 'start' }, ($, e, next) => {
    const card = asCard(e.props.data)
    if (card === null || e.surface !== 'terminal') return next(e)
    return drawStart($.ui.resolve(e), card, e.viewport?.columns ?? 80, chooseForPane({ theme: mod.look.theme, surface: e.surface, depth: mod.look.depth }), () => void openPane(portOf($)).catch(() => undefined))
  }).catch(($, e, next) => next(e))

  // Where the session draws nowhere (`claude -p`, the SDK) there is no pane to toggle: the report is the answer.
  on('command.run', { command: 'kanon' }, async $ => {
    const io = portOf($)
    const surfaces = await $.session.surfaces().catch(() => [])
    if (surfaces.length === 0) return { text: await reportText(io) }
    await toggle(io).catch(() => undefined)
    return {}
  }).catch(() => ({}))

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    await endTurn(portOf($), e.agentId, e.isAborted).catch(() => undefined)
    return result
  })

  // The person's close mark, an unload, or the command: the pane's timers stop and nothing about it is kept.
  on('ui.close', async ($, e, next) => {
    const closed = await next(e)
    if (e.id === PANE && (closed as { deny?: unknown } | undefined)?.deny === undefined) paneClosed()
    return closed
  })

  // The person's wheel over a detail scrolls its text (the details stay put), over a card on its own its rows; over the list the pane scrolls as it would.
  // The literal is PANE, as below.
  on('ui.scroll', { component: 'Pane', requestId: 'kanon' }, async ($, e, next) => {
    if (e.origin.kind !== 'person' || mod.view.kind === 'list') return next(e)
    // The layout never draws more rows than the pane has, so there is no page behind the text to hand the wheel to.
    scrollContent(portOf($), (mod.view.scroll ?? 0) + e.by)
    return {}
  }).catch(($, e, next) => (next.called ? {} : next(e)))

  // Which row to light. A person's move names the element, a `$.ui.focus` call may name it `key`,
  // and focus can also land on something the engine drew, which has no address.
  on('ui.focus', { requestId: 'kanon' }, async ($, e, next) => {
    const done = await next(e)
    if (done.deny === undefined) focused(portOf($), e.element ?? (e as { key?: string }).key ?? null)
    return done
  })

  // A theme picked while the pane is open.
  on('config.set', { key: 'theme' }, async ($, e, next) => {
    const done = await next(e)
    if (done.deny === undefined && typeof done.value === 'string') {
      mod.look = { ...mod.look, theme: done.value }
      $.ui.invalidate('ui.render')
    }
    return done
  })

  // The literal is PANE: the validator reads a matcher only when it is spelled out.
  on('ui.render', { component: 'Pane', requestId: 'kanon' }, async ($, e) => {
    const io = portOf($)
    const onAction = (action: Action, key: string) => void act(io, action, key).catch(() => undefined)
    const columns = e.props.bodyColumns
    const isTerminal = e.surface === 'terminal'
    const rows = e.props.scroll.bodyRows || DEFAULT_ROWS
    const isPinned = frameOf(e.surface, e.props, 1).height !== null
    // What `n`, `p` and the wheel page by, and what a preview's read is chosen at: the size this render lays out for.
    mod.drawn = { columns, rows, isPinned, isTerminal }
    const style = { columns, set: chooseForPane({ theme: mod.look.theme, surface: e.surface, depth: mod.look.depth }), mono: !isTerminal && mod.look.canScroll }
    const { ring, marked } = mod.focus
    const frame = {
      view: mod.view,
      ...mod.drawn,
      ring,
      marked,
      feedback: mod.feedback,
      frame: mod.frame,
      // The text of what this frame shows details of, only ever that item's; a read is asked for when it is not held.
      content: textFor(io, { status: mod.status, view: mod.view, columns, marked }),
      // A hotkey works only while the pane holds the keyboard; the footer says when it does not.
      focused: e.props.isFocused,
    }
    // A model with a field missing can make the layout throw, and a skipped
    // render draws nothing at all. The error view says so instead, and its
    // retry reads the model again.
    try {
      return drawRows($.ui.resolve(e), layout({ ...frame, status: mod.status }), style, onAction)
    } catch {
      const failed = layout({ ...frame, status: { kind: 'error', reason: 'kanon could not draw the pane' } })
      return drawRows($.ui.resolve(e), failed, style, onAction)
    }
  })
}
