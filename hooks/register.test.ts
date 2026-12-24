import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On, RenderPropsOf } from 'claude-code'

// Synthetic values only: the repository is public.
const ROOT = '/home/user/project'
const HOME = '/home/user'
const SESSION = 'session-1'
const PANE = 'kanon'
const NOTES = '/home/user/.claude/projects/-home-user-project/memory/notes.md'
/** A real path that a shell would split and expand: a space, a quote and a command substitution. */
const ODD = `/home/user/project/it's a $(x).md`

type Run = { exitCode: number; stdout: string; stderr: string; isStdoutTruncated: boolean; isStderrTruncated: boolean }
const ran = (stdout: string): Run => ({ exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false })

const memoryItem = (real: string, path: string, gone: boolean) => ({
  path,
  real,
  kind: 'memory',
  origin: 'user',
  reason: 'session_start',
  verdict: gone ? { level: 'gone', evidence: 'names src/old.ts, which is not on disk' } : null,
  acknowledged: false,
})

/** What `kanon show` prints by default: a hundred numbered lines. */
const TEXT = JSON.stringify({ v: 1, title: 'notes.md', lines: Array.from({ length: 100 }, (_, i) => `line ${i + 1}`), truncated: false })

const modelJson = (memory: object[] = [memoryItem(NOTES, '~/.claude/projects/-home-user-project/memory/notes.md', true)]) =>
  JSON.stringify({ v: 2, root: ROOT, basis: 'observed', ruleset: 'r1', instructions: [], memory, hooks: [], skills: [], agentMemory: [], compactions: [] })

const PANE_PROPS = {
  title: 'Kanon',
  isFocused: false,
  bodyColumns: 60,
  placement: 'dock',
  scroll: { offset: 0, bodyRows: 30 },
  view: {},
} as RenderPropsOf['Pane']

const START = { cwd: ROOT, surface: 'terminal', isInteractive: true } as const
const TURN = { answer: '', durationMs: 1, isAborted: false, turnId: 't', reason: 'answer' } as const

/**
 * Stands in for the engine beneath the mod: the session, the panes it holds
 * open, the commands it registered, and every process the mod runs,
 * recorded. `model` answers `kanon model --json`, `bun` whether a bare `bun`
 * can start.
 */
const CARD = {
  line: 'KANON  ! 2 of 3 instruction files need a look',
  findings: [
    { kind: 'foreign', path: 'node_modules/dep/CLAUDE.md', detail: '"Always use tabs."' },
    { kind: 'gone', path: 'CLAUDE.md', detail: 'names src/gone.ts, which no longer exists' },
  ],
  more: 0,
  counts: [{ origin: 'project', n: 1 }, { origin: 'foreign', n: 1 }],
}
const START_CARD = JSON.stringify({ v: 1, text: `${CARD.line}\n  /kanon for details`, model: CARD })

function world(
  on: On,
  opts: {
    surfaces?: string[]
    refuseRegister?: () => boolean
    model?: () => Run | Promise<Run>
    bareBun?: boolean
    /** What a bare `bun` throws instead of running (a timeout, say); `bareBun: false` is ENOENT. */
    bunError?: Error
    /** Panes the engine already holds before anything runs (a pane left open across a hot reload). */
    heldPanes?: string[]
    /** Whether the engine places an opened pane. */
    placed?: boolean
    report?: Run
    /** Whether `ui.panes` is refused right now (no session bound yet, as after a hot reload). */
    panesRefused?: () => boolean
    /** What `kanon show` answers. */
    show?: () => Run | Promise<Run>
    /** Whether `ui.open` refuses `backgroundColor`, as a Claude Code from before it does. */
    refuseBackground?: boolean
    claim?: Run
    claimTimesOut?: boolean
    hooksThrow?: boolean
    take?: Run
    refuseAppend?: boolean
    /** The environment the session runs in, beside HOME. */
    env?: Record<string, string>
  } = {},
) {
  const clock = mock.clock(on)
  const registered: string[] = []
  const runs: string[][] = []
  const opened: string[] = []
  const backgrounds: (string | undefined)[] = []
  const closed: string[] = []
  const panes = new Set<string>(opts.heldPanes ?? [])
  let inFlight = 0
  let mostInFlight = 0
  on('session.start', (_$, e) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: SESSION }))
  on('session.cwd', () => ({ value: ROOT }))
  on('session.surfaces', () => ({ value: (opts.surfaces ?? ['terminal']) as never }))
  on('env.get', (_$, e) => ({ value: { HOME, ...opts.env }[e.name] }))
  on('ui.log', () => ({ value: undefined }))
  const toasts: string[] = []
  const appended: { name?: string; text: string; data: unknown }[] = []
  const order: string[] = []
  on('ui.toast', (_$, e) => {
    toasts.push(String((e as { text?: unknown }).text))
    return { value: undefined } as never
  })
  on('session.append', (_$, e, next) => {
    const m = e.message as { name?: string; content: { text?: string }[]; data?: unknown }
    if (opts.refuseAppend === true) return { deny: 'no' } as never
    appended.push({ name: m.name, text: m.content.map(c => c.text ?? '').join(''), data: m.data })
    return next(e)
  })
  on('classic.SessionStart', () => {
    order.push(`hooks after ${runs.filter(x => x[2] === 'start').map(x => x[3]).join(' ')}`)
    if (opts.hooksThrow === true) throw new Error('hooks failed')
    return {}
  })
  on('ui.scroll', () => ({}))
  on('turn.complete', (_$, e) => ({ text: e.answer }))
  on('command.register', (_$, e) => {
    if (opts.refuseRegister?.() === true) throw new Error('$.command.register is not available in this mode: no session is bound in this process')
    registered.push(e.name)
    return { value: { command: e.name } }
  })
  on('ui.open', (_$, e) => {
    const background = (e as { backgroundColor?: string }).backgroundColor
    if (opts.refuseBackground === true && background !== undefined) return { deny: 'unknown option backgroundColor' }
    opened.push(e.id)
    backgrounds.push(background)
    if (opts.placed === false) return { value: { isPlaced: false, reason: 'no room' } as never }
    panes.add(e.id)
    return { value: { isPlaced: true } }
  })
  on('ui.close', (_$, e) => {
    closed.push(e.id)
    panes.delete(e.id)
    return { value: undefined }
  })
  on('ui.panes', () => {
    if (opts.panesRefused?.() === true) throw new Error('$.ui.panes is not available in this mode: no session is bound in this process')
    return { value: [...panes].map(id => ({ id, title: 'Kanon', isShown: true, isFocused: false, isPlaced: true })) }
  })
  on('process.run', async (_$, e) => {
    const argv = [...e.argv]
    runs.push(argv)
    // A refusal is how the kit rejects the mod's call with a reason; a throw here would only skip this hook.
    if (argv[0] === 'bun' && opts.bareBun === false) return { deny: 'spawn bun ENOENT' }
    if (argv[0] === 'bun' && opts.bunError !== undefined) return { deny: opts.bunError.message }
    const sub = argv[2]
    if (sub === 'report') return { value: opts.report ?? ran('kanon report\n  LOADED  CLAUDE.md\n') }
    if (sub === 'ack') return { value: ran(`kanon: acknowledged ${argv[argv.length - 1]}\n`) }
    if (sub === 'start' && argv.includes('--claim') && opts.claimTimesOut === true) throw new Error('ETIMEDOUT')
    if (sub === 'start') return { value: argv.includes('--claim') ? (opts.claim ?? ran('')) : (opts.take ?? ran(START_CARD)) }
    if (sub === 'show') return { value: await (opts.show ?? (() => ran(TEXT)))() }
    expect(sub, `a command the mod should not run: ${argv.join(' ')}`).toBe('model')
    inFlight++
    mostInFlight = Math.max(mostInFlight, inFlight)
    try {
      return { value: await (opts.model ?? (() => ran(modelJson())))() }
    } finally {
      inFlight--
    }
  })
  const modelRuns = () => runs.filter(r => r[2] === 'model')
  const showRuns = () => runs.filter(r => r[2] === 'show')
  return { toasts, appended, order, clock, registered, runs, modelRuns, showRuns, opened, backgrounds, closed, panes, mostInFlight: () => mostInFlight }
}

async function slash($: Engine) {
  return $.command.run({ command: 'kanon', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } } as never)
}

async function mountPane($: Engine, bodyColumns = 60) {
  return $.ui.mount({ plugin: 'kanon', surface: 'terminal', component: 'Pane', requestId: PANE, props: { ...PANE_PROPS, bodyColumns } })
}

test('session.start registers /kanon', async ($, on) => {
  const w = world(on)
  await $.session.start(START)
  await w.clock.settle()
  expect(w.registered).toEqual(['kanon'])
})

test('a refused first registration is retried and succeeds', async ($, on) => {
  let refusals = 1
  const w = world(on, { refuseRegister: () => refusals-- > 0 })
  await $.session.start(START)
  await w.clock.settle()
  expect(w.registered).toEqual([])
  await w.clock.advance(1_000)
  expect(w.registered).toEqual(['kanon'])
  await w.clock.advance(60_000)
  expect(w.registered).toEqual(['kanon'])
})

test('a registration still refused after the timed retries is tried again at the end of a turn', async ($, on) => {
  let refusing = true
  const w = world(on, { refuseRegister: () => refusing })
  await $.session.start(START)
  await w.clock.advance(600_000)
  expect(w.registered).toEqual([])
  refusing = false
  await $.turn.complete(TURN)
  await w.clock.settle()
  expect(w.registered).toEqual(['kanon'])
})

test('where nothing can draw, /kanon prints the report and opens nothing', async ($, on) => {
  const w = world(on, { surfaces: [] })
  await $.session.start(START)
  const out = await slash($)
  await w.clock.settle()
  expect(out.text).toContain('LOADED  CLAUDE.md')
  expect(out.text?.startsWith('```')).toBe(true)
  expect(w.opened).toEqual([])
  expect(w.runs).toHaveLength(1)
  expect(w.runs[0]!.slice(2)).toEqual(['report', '--session', SESSION, '--cwd', ROOT])
})

test('/kanon opens the pane, a second run closes it, and two runs never leave two panes', async ($, on) => {
  const w = world(on)
  await $.session.start(START)
  const first = await slash($)
  expect(first.text).toBeUndefined()
  expect(w.opened).toEqual([PANE])
  expect(w.panes.size).toBe(1)
  await slash($)
  expect(w.closed).toEqual([PANE])
  expect(w.panes.size).toBe(0)
  await slash($)
  await slash($)
  await slash($)
  expect(w.opened).toEqual([PANE, PANE, PANE])
  expect(w.panes.size).toBe(1)
})

test('/kanon opens the pane transparent, on the terminal background as the chat is', async ($, on) => {
  const w = world(on)
  await $.session.start(START)
  await slash($)
  expect(w.backgrounds).toEqual(['transparent'])
})

test('a Claude Code that refuses backgroundColor still gets the pane, on its own fill', async ($, on) => {
  const w = world(on, { refuseBackground: true })
  await $.session.start(START)
  await slash($)
  expect(w.backgrounds).toEqual([undefined])
  expect(w.panes.size).toBe(1)
})

test('an opened pane reads the model and draws the gone memory', async ($, on) => {
  const w = world(on)
  await $.session.start(START)
  await slash($)
  await w.clock.settle()
  expect(w.modelRuns()).toHaveLength(1)
  const argv = w.modelRuns()[0]!
  expect(argv[0]).toBe('bun')
  expect(argv[1]!.endsWith('/src/cli.ts')).toBe(true)
  expect(argv.slice(2)).toEqual(['model', '--json', '--session', SESSION, '--cwd', ROOT])
  const ui = await mountPane($)
  const name = await ui.find({ type: 'Button', text: /notes\.md/ })
  expect(name).toBeDefined()
  const row = (await ui.findAll({ type: 'Box' })).find(b => typeof b.key === 'string' && b.key.endsWith(NOTES))
  expect(row?.text).toContain('▲')
  await ui.unmount()
})

test('a bun that cannot start is retried from ~/.bun/bin', async ($, on) => {
  const w = world(on, { bareBun: false })
  await $.session.start(START)
  await slash($)
  await w.clock.settle()
  expect(w.modelRuns().map(r => r[0])).toEqual(['bun', `${HOME}/.bun/bin/bun`])
  const ui = await mountPane($)
  expect(await ui.find({ type: 'Button', text: /notes\.md/ })).toBeDefined()
  await ui.unmount()
})

for (const [name, model] of [
  ['a rejecting', () => Promise.reject(new Error('timed out after 10000 ms'))],
  ['a garbage', () => ran('Segmentation fault\n')],
  ['an error-reporting', () => ran(`${JSON.stringify({ v: 1, error: 'no such directory' })}\n`)],
] as const) {
  test(`${name} model run draws the error heading and r: retry`, async ($, on) => {
    let fail = true
    const w = world(on, { model: () => (fail ? model() : ran(modelJson())) })
    await $.session.start(START)
    await slash($)
    await w.clock.settle()
    const ui = await mountPane($)
    expect(await ui.find({ type: 'Text', text: /COULD NOT READ THE SESSION/ })).toBeDefined()
    const retry = await ui.find({ type: 'Button', text: 'retry' })
    expect(retry).toBeDefined()
    fail = false
    await ui.press({ key: retry!.key! })
    await w.clock.settle()
    expect(await ui.find({ type: 'Button', text: /notes\.md/ })).toBeDefined()
    await ui.unmount()
  })
}

test('a model the layout cannot draw shows the error view, not an empty pane', async ($, on) => {
  // Passes parseModel (the lists are arrays), but the item has no path to draw.
  const w = world(on, { model: () => ran(modelJson([{ kind: 'memory', origin: 'user', verdict: null, acknowledged: false }])) })
  await $.session.start(START)
  await slash($)
  await w.clock.settle()
  const ui = await mountPane($)
  const shown = (await ui.findAll({ type: 'Text' })).map(t => t.text.trim()).join(' ')
  expect(shown).toMatch(/kanon\s+could\s+not\s+draw\s+the\s+pane/)
  await ui.unmount()
})

test('while the model is read, the pane turns a spinner', async ($, on) => {
  const w = world(on, { model: () => w.clock.sleep(5_000).then(() => ran(modelJson())) })
  await $.session.start(START)
  await slash($)
  await w.clock.settle()
  const ui = await mountPane($)
  const before = (await ui.find({ type: 'Text', text: /^[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]$/ }))?.text
  expect(before).toBeDefined()
  await w.clock.advance(100)
  const after = (await ui.find({ type: 'Text', text: /^[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]$/ }))?.text
  expect(after).toBeDefined()
  expect(after).not.toBe(before)
  await w.clock.advance(5_000)
  expect(await ui.find({ type: 'Button', text: /notes\.md/ })).toBeDefined()
  await ui.unmount()
})

test('pressing a on a gone item runs kanon ack with the realpath as one argument, then says so for two seconds', async ($, on) => {
  const w = world(on, { model: () => ran(modelJson([memoryItem(ODD, "it's a $(x).md", true)])) })
  await $.session.start(START)
  await slash($)
  await w.clock.settle()
  const ui = await mountPane($, 140)
  const ack = await ui.find({ type: 'Button', text: 'acknowledge' })
  expect(ack).toBeDefined()
  const before = w.modelRuns().length
  await ui.press({ key: ack!.key! })
  await w.clock.settle()
  const acks = w.runs.filter(r => r[2] === 'ack')
  expect(acks).toHaveLength(1)
  expect(acks[0]!.slice(-4)).toEqual(['ack', '--cwd', ROOT, ODD])
  expect(acks[0]!).toHaveLength(6)
  expect(await ui.find({ type: 'Text', text: /✓ acknowledged/ })).toBeDefined()
  expect(w.modelRuns().length).toBe(before + 1)
  await w.clock.advance(2_000)
  expect(await ui.find({ type: 'Text', text: /✓ acknowledged/ })).toBeUndefined()
  await ui.unmount()
})

test('pressing a file name opens it in place, and b goes back to the list', async ($, on) => {
  const w = world(on)
  await $.session.start(START)
  await slash($)
  await w.clock.settle()
  const ui = await mountPane($)
  const name = await ui.find({ type: 'Button', text: /notes\.md/ })
  await ui.press({ key: name!.key! })
  expect(await ui.find({ type: 'Text', text: /evidence/ })).toBeDefined()
  const back = await ui.find({ type: 'Button', text: 'back' })
  expect(back).toBeDefined()
  await ui.press({ key: back!.key! })
  expect(await ui.find({ type: 'Text', text: /evidence/ })).toBeUndefined()
  await ui.unmount()
})

test('turn.complete refreshes only while the pane is open, and never an aborted turn', async ($, on) => {
  const w = world(on)
  await $.session.start(START)
  await $.turn.complete(TURN)
  await w.clock.settle()
  expect(w.modelRuns()).toHaveLength(0)
  await slash($)
  await w.clock.settle()
  expect(w.modelRuns()).toHaveLength(1)
  await $.turn.complete(TURN)
  await w.clock.settle()
  expect(w.modelRuns()).toHaveLength(2)
  await $.turn.complete({ ...TURN, isAborted: true })
  await w.clock.settle()
  expect(w.modelRuns()).toHaveLength(2)
  await slash($)
  await $.turn.complete(TURN)
  await w.clock.settle()
  expect(w.modelRuns()).toHaveLength(2)
})

test('a refresh never starts while another is in flight', async ($, on) => {
  const w = world(on, { model: () => w.clock.sleep(3_000).then(() => ran(modelJson())) })
  await $.session.start(START)
  await slash($)
  await w.clock.settle()
  await $.turn.complete(TURN)
  await $.turn.complete(TURN)
  await w.clock.settle()
  expect(w.modelRuns()).toHaveLength(1)
  await w.clock.advance(10_000)
  expect(w.mostInFlight()).toBe(1)
  // The turns that ended during the read are answered by one more read after it, never two at once.
  expect(w.modelRuns()).toHaveLength(2)
})

test('a pane the engine still holds when the session starts (a hot reload) is read at once, with no turn', async ($, on) => {
  const w = world(on, { heldPanes: [PANE] })
  await $.session.start(START)
  await w.clock.settle()
  expect(w.modelRuns()).toHaveLength(1)
  const ui = await mountPane($)
  expect(await ui.find({ type: 'Button', text: /notes\.md/ })).toBeDefined()
  await ui.unmount()
})

test('a held pane is adopted when a refused registration finally lands', async ($, on) => {
  // Right after a hot reload nothing is bound yet: the registration and the pane listing are both refused at start.
  let unbound = true
  const w = world(on, { refuseRegister: () => unbound, panesRefused: () => unbound, heldPanes: [PANE] })
  await $.session.start(START)
  await w.clock.settle()
  expect(w.modelRuns()).toHaveLength(0)
  unbound = false
  await w.clock.advance(1_000)
  expect(w.registered).toEqual(['kanon'])
  expect(w.modelRuns()).toHaveLength(1)
})

// The kit cannot raise the person's close (its `$.ui` carries no `close`), so this closes through /kanon, whose
// `$.ui.close` runs the same `ui.close` chain, origin `plugin`, that the person's close mark runs with origin `person`.
test('a closed pane stops its spinner and drops a read that lands after', async ($, on) => {
  const w = world(on, { model: () => w.clock.sleep(5_000).then(() => ran(modelJson())) })
  await $.session.start(START)
  await slash($)
  await w.clock.settle()
  await slash($)
  const ui = await mountPane($)
  const spun = (await ui.find({ type: 'Text', text: /^[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]$/ }))?.text
  await w.clock.advance(300)
  expect((await ui.find({ type: 'Text', text: /^[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]$/ }))?.text).toBe(spun)
  await w.clock.advance(5_000)
  // The read that landed after the close is not shown: the pane, if drawn, still reads as fresh.
  expect(await ui.find({ type: 'Button', text: /notes\.md/ })).toBeUndefined()
  await ui.unmount()
})

test('a pane the engine did not place is not taken for open', async ($, on) => {
  const w = world(on, { placed: false })
  await $.session.start(START)
  await slash($)
  await w.clock.settle()
  expect(w.modelRuns()).toHaveLength(0)
  await slash($)
  expect(w.opened).toEqual([PANE, PANE])
})

test('a bare bun rejected for a reason the mod does not recognise is retried from ~/.bun/bin', async ($, on) => {
  // $.process.run rejects only when the runtime cannot start or times out, and its wording is not a contract.
  const w = world(on, { bunError: new Error('the runtime could not be launched') })
  await $.session.start(START)
  await slash($)
  await w.clock.settle()
  expect(w.modelRuns().map(r => r[0])).toEqual(['bun', `${HOME}/.bun/bin/bun`])
  const ui = await mountPane($)
  expect(await ui.find({ type: 'Button', text: /notes\.md/ })).toBeDefined()
  await ui.unmount()
})

test('a bare bun that timed out is not run again from ~/.bun/bin', async ($, on) => {
  const w = world(on, { bunError: new Error('process timed out after 10000 ms') })
  await $.session.start(START)
  await slash($)
  await w.clock.settle()
  expect(w.modelRuns().map(r => r[0])).toEqual(['bun'])
  const ui = await mountPane($)
  // The reason wraps across rows: read it whole.
  const shown = (await ui.findAll({ type: 'Text' })).map(t => t.text.trim()).join(' ')
  expect(shown).toMatch(/timed\s+out after 10000 ms/)
  await ui.unmount()
})

test('a report that crashed says why instead of printing an empty fence', async ($, on) => {
  const w = world(on, { surfaces: [], report: { exitCode: 1, stdout: '', stderr: 'error: \x1b[31mModule not found\n', isStdoutTruncated: false, isStderrTruncated: false } })
  await $.session.start(START)
  const out = await slash($)
  await w.clock.settle()
  expect(out.text).toContain('Module not found')
  expect(out.text).not.toContain('```')
  expect(out.text).not.toContain('\x1b')
})

// ------------------------------------------------------- reading an item

/** Opens the pane and presses the file name: the memory's details, and its text read under them. */
async function openText($: Engine, w: ReturnType<typeof world>, bodyColumns = 60) {
  await $.session.start(START)
  await slash($)
  await w.clock.settle()
  const ui = await mountPane($, bodyColumns)
  const name = await ui.find({ type: 'Button', text: /notes\.md|it's a/ })
  await ui.press({ key: name!.key! })
  await w.clock.settle()
  return ui
}

const SCROLL = { component: 'Pane', requestId: PANE, offset: 0, bodyRows: 30, contentRows: 30, origin: { kind: 'person' }, pointer: { row: 5, column: 5 } } as const

test('opening a file runs kanon show with the realpath as one argument and draws its text under its details, and n and p page the text', async ($, on) => {
  const w = world(on, { model: () => ran(modelJson([memoryItem(ODD, "it's a $(x).md", true)])) })
  const ui = await openText($, w)
  expect(w.showRuns()).toHaveLength(1)
  expect(w.showRuns()[0]!.slice(2)).toEqual(['show', '--cwd', ROOT, '--path', ODD])
  expect(w.showRuns()[0]!).toHaveLength(7)
  // The details and the text in one view, with no key between them.
  expect(await ui.find({ type: 'Text', text: /evidence/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', text: 'view' })).toBeUndefined()
  // 30 rows: the header, a gap, the title, six fields, a gap, the heading, and a gap above the keys: 17 lines of text.
  expect(await ui.find({ type: 'Text', text: /lines 1–17 of 100/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', text: 'previous' })).toBeUndefined()
  await ui.press({ key: (await ui.find({ type: 'Button', text: 'next' }))!.key! })
  expect(await ui.find({ type: 'Text', text: /lines 18–34 of 100/ })).toBeDefined()
  // The details stay put while the text moves.
  expect(await ui.find({ type: 'Text', text: /evidence/ })).toBeDefined()
  for (let i = 0; i < 4; i++) await ui.press({ key: (await ui.find({ type: 'Button', text: 'next' }))!.key! })
  // The last page is full: it ends at the last line, and there is no n past it.
  expect(await ui.find({ type: 'Text', text: /lines 84–100 of 100/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', text: 'next' })).toBeUndefined()
  await ui.press({ key: (await ui.find({ type: 'Button', text: 'previous' }))!.key! })
  expect(await ui.find({ type: 'Text', text: /lines 67–83 of 100/ })).toBeDefined()
  // Opened once, read once: paging reads nothing more.
  expect(w.showRuns()).toHaveLength(1)
  await ui.unmount()
})

test('a hook row opens its details and the text of its most recent injection, by the index the model gave it', async ($, on) => {
  const hooks = [{ scope: 'other', plugin: 'unattributed', event: 'UserPromptSubmit', matcher: null, command: '', source: '', injected: { count: 3, chars: 120, index: 7 } }]
  const model = JSON.stringify({ v: 2, root: ROOT, basis: 'observed', ruleset: 'r1', instructions: [], memory: [], hooks, skills: [], agentMemory: [], compactions: [] })
  const w = world(on, { model: () => ran(model), show: () => ran(JSON.stringify({ v: 1, title: 'unattributed UserPromptSubmit', lines: ['Remember the house style.'], truncated: false })) })
  await $.session.start(START)
  await slash($)
  await w.clock.settle()
  const ui = await mountPane($)
  await ui.press({ key: (await ui.find({ type: 'Button', text: 'UserPromptSubmit' }))!.key! })
  await w.clock.settle()
  expect(await ui.find({ type: 'Text', text: /most recent of 3/ })).toBeDefined()
  expect(w.showRuns().map(r => r.slice(2))).toEqual([['show', '--cwd', ROOT, '--session', SESSION, '--injection', '7']])
  expect(await ui.find({ type: 'Text', text: /Remember the house style\./ })).toBeDefined()
  await ui.unmount()
})

test('a skill opens its details and the text of its SKILL.md, read by its realpath', async ($, on) => {
  const real = '/home/user/.claude/skills/house-style/SKILL.md'
  const skills = [{ scope: 'user', plugin: null, name: 'house-style', path: '~/.claude/skills/house-style/SKILL.md', real, invoked: false }]
  const model = JSON.stringify({ v: 2, root: ROOT, basis: 'observed', ruleset: 'r1', instructions: [], memory: [], hooks: [], skills, agentMemory: [], compactions: [] })
  const w = world(on, { model: () => ran(model), show: () => ran(JSON.stringify({ v: 1, title: 'SKILL.md', lines: ['Write in the first person.'], truncated: false })) })
  await $.session.start(START)
  await slash($)
  await w.clock.settle()
  const ui = await mountPane($)
  await ui.press({ key: (await ui.find({ type: 'Button', text: 'house-style' }))!.key! })
  await w.clock.settle()
  expect(w.showRuns().map(r => r.slice(2))).toEqual([['show', '--cwd', ROOT, '--path', real]])
  expect(await ui.find({ type: 'Text', text: /Write in the first person\./ })).toBeDefined()
  await ui.unmount()
})

test('while the text is read the detail says so, and the details show at once', async ($, on) => {
  const w = world(on, { show: () => w.clock.sleep(3_000).then(() => ran(TEXT)) })
  const ui = await openText($, w)
  expect(await ui.find({ type: 'Text', text: /evidence/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Reading…/ })).toBeDefined()
  await w.clock.advance(3_000)
  expect(await ui.find({ type: 'Text', text: /Reading…/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /lines 1–17 of 100/ })).toBeDefined()
  await ui.unmount()
})

test('a text that could not be read says why under the details', async ($, on) => {
  const w = world(on, { show: () => ran(JSON.stringify({ v: 1, error: 'kanon could not read notes.md' })) })
  const ui = await openText($, w)
  expect(await ui.find({ type: 'Text', text: /evidence/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /could not read notes\.md/ })).toBeDefined()
  await ui.unmount()
})

test('the wheel over the detail scrolls its text, held inside it', async ($, on) => {
  const w = world(on)
  const ui = await openText($, w)
  await $.ui.scroll({ ...SCROLL, by: 3 })
  expect(await ui.find({ type: 'Text', text: /lines 4–20 of 100/ })).toBeDefined()
  await $.ui.scroll({ ...SCROLL, by: -10 })
  expect(await ui.find({ type: 'Text', text: /lines 1–17 of 100/ })).toBeDefined()
  await $.ui.scroll({ ...SCROLL, by: 500 })
  expect(await ui.find({ type: 'Text', text: /lines 84–100 of 100/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /evidence/ })).toBeDefined()
  await ui.unmount()
})

test('b goes back to the list in one press', async ($, on) => {
  const w = world(on)
  const ui = await openText($, w)
  expect(await ui.find({ type: 'Text', text: /lines 1–17/ })).toBeDefined()
  await ui.press({ key: (await ui.find({ type: 'Button', text: 'back' }))!.key! })
  expect(await ui.find({ type: 'Text', text: /lines 1–17/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /evidence/ })).toBeUndefined()
  expect(await ui.find({ type: 'Button', text: /notes\.md/ })).toBeDefined()
  expect(await ui.find({ type: 'Button', text: 'back' })).toBeUndefined()
  await ui.unmount()
})

test('text that arrives after the person went back is not shown, and a closed pane forgets the text', async ($, on) => {
  const w = world(on, { show: () => w.clock.sleep(3_000).then(() => ran(TEXT)) })
  await $.session.start(START)
  await slash($)
  await w.clock.settle()
  const ui = await mountPane($)
  await ui.press({ key: (await ui.find({ type: 'Button', text: /notes\.md/ }))!.key! })
  expect(await ui.find({ type: 'Text', text: /Reading…/ })).toBeDefined()
  await ui.press({ key: (await ui.find({ type: 'Button', text: 'back' }))!.key! })
  await w.clock.advance(3_000)
  expect(await ui.find({ type: 'Text', text: /line 1\b/ })).toBeUndefined()
  // Opened again, the late read from before is not taken for this one: it reads afresh.
  await ui.press({ key: (await ui.find({ type: 'Button', text: /notes\.md/ }))!.key! })
  expect(await ui.find({ type: 'Text', text: /Reading…/ })).toBeDefined()
  await w.clock.advance(3_000)
  expect(await ui.find({ type: 'Text', text: /lines 1–17/ })).toBeDefined()
  expect(w.showRuns()).toHaveLength(2)
  // The pane closes and opens: it starts from the list.
  await slash($)
  await slash($)
  await w.clock.settle()
  expect(await ui.find({ type: 'Text', text: /lines 1–17/ })).toBeUndefined()
  expect(await ui.find({ type: 'Button', text: /notes\.md/ })).toBeDefined()
  await ui.unmount()
})

test('the wide preview reads the previewed item’s text and draws its first lines beside the list', async ($, on) => {
  const w = world(on)
  await $.session.start(START)
  await slash($)
  await w.clock.settle()
  const ui = await mountPane($, 140)
  await w.clock.settle()
  expect(w.showRuns().map(r => r.slice(2))).toEqual([['show', '--cwd', ROOT, '--path', NOTES]])
  expect(await ui.find({ type: 'Text', text: /line 1\b/ })).toBeDefined()
  // Drawn again, it reads nothing more: the text it holds is the previewed item's.
  await $.turn.complete(TURN)
  await w.clock.settle()
  expect(w.showRuns()).toHaveLength(1)
  await ui.unmount()
})

test('a preview read for an item no longer previewed is dropped, and what is shown now is read', async ($, on) => {
  const hooks = [{ scope: 'other', plugin: 'unattributed', event: 'UserPromptSubmit', matcher: null, command: '', source: '', injected: { count: 1, chars: 30, index: 2 } }]
  const model = JSON.stringify({ v: 2, root: ROOT, basis: 'observed', ruleset: 'r1', instructions: [], memory: [memoryItem(NOTES, '~/notes.md', true)], hooks, skills: [], agentMemory: [], compactions: [] })
  let reads = 0
  const w = world(on, {
    model: () => ran(model),
    show: () => (++reads === 1 ? w.clock.sleep(3_000).then(() => ran(TEXT)) : ran(JSON.stringify({ v: 1, title: 'x', lines: ['Remember the house style.'], truncated: false }))),
  })
  await $.session.start(START)
  await slash($)
  await w.clock.settle()
  const ui = await mountPane($, 140)
  await w.clock.settle()
  // The preview's read is in flight; the person opens the hook instead.
  await ui.press({ key: (await ui.find({ type: 'Button', text: 'UserPromptSubmit' }))!.key! })
  await w.clock.advance(3_000)
  expect(w.showRuns().map(r => r.slice(2))).toEqual([
    ['show', '--cwd', ROOT, '--path', NOTES],
    ['show', '--cwd', ROOT, '--session', SESSION, '--injection', '2'],
  ])
  expect(await ui.find({ type: 'Text', text: /Remember the house style\./ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /line 1\b/ })).toBeUndefined()
  await ui.unmount()
})

/**
 * The engine draws a Button with a hotkey as `x: label`. Its label must be
 * the bare word: passing `b: back` drew `b: b:` live in 0.0.22, wider than
 * the box the layout gave it, and a hotkey is armed only for a Button wholly
 * in view.
 */
test('a key Button is labelled with the bare word and carries its hotkey', async ($, on) => {
  const w = world(on)
  const ui = await openText($, w, 100)
  for (const [hotkey, label] of [['n', 'next'], ['a', 'acknowledge'], ['b', 'back']] as const) {
    const button = await ui.find({ type: 'Button', text: label })
    expect(button).toBeDefined()
    expect(button!.props.hotkey).toBe(hotkey)
  }
  expect(await ui.find({ type: 'Button', text: /^[a-z]: / })).toBeUndefined()
  await ui.unmount()
})

test('n more opens its card on its own, the wheel scrolls it, and b from a file opened there comes back to it', async ($, on) => {
  const skills = Array.from({ length: 60 }, (_, i) => {
    const name = `skill-${String(i).padStart(2, '0')}`
    return { scope: 'user', plugin: null, name, path: `~/.claude/skills/${name}/SKILL.md`, real: `/home/user/.claude/skills/${name}/SKILL.md`, invoked: false }
  })
  const model = JSON.stringify({ v: 2, root: ROOT, basis: 'observed', ruleset: 'r1', instructions: [], memory: [], hooks: [], skills, agentMemory: [], compactions: [] })
  const w = world(on, { model: () => ran(model), show: () => ran(JSON.stringify({ v: 1, title: 'SKILL.md', lines: ['Do the thing.'], truncated: false })) })
  await $.session.start(START)
  await slash($)
  await w.clock.settle()
  const ui = await mountPane($)
  await ui.press({ key: (await ui.find({ type: 'Button', text: /more ↓/ }))!.key! })
  expect(await ui.find({ type: 'Text', text: /rows 1–\d+ of 60/ })).toBeDefined()
  await $.ui.scroll({ ...SCROLL, by: 5 })
  expect(await ui.find({ type: 'Text', text: /rows 6–\d+ of 60/ })).toBeDefined()
  await ui.press({ key: (await ui.find({ type: 'Button', text: 'skill-10' }))!.key! })
  await w.clock.settle()
  expect(await ui.find({ type: 'Text', text: /Do the thing\./ })).toBeDefined()
  await ui.press({ key: (await ui.find({ type: 'Button', text: 'back' }))!.key! })
  expect(await ui.find({ type: 'Text', text: /rows 6–\d+ of 60/ })).toBeDefined()
  await ui.press({ key: (await ui.find({ type: 'Button', text: 'back' }))!.key! })
  expect(await ui.find({ type: 'Text', text: /No instruction files/ })).toBeDefined()
  await ui.unmount()
})

const startsOf = (runs: string[][]) => runs.filter(r => r[2] === 'start').map(r => r.slice(3))

test('a start is claimed before the hooks run and drawn after them', async ($, on) => {
  const w = world(on)
  await $.classic.SessionStart({ source: 'startup' } as never)
  expect(w.order).toEqual(['hooks after --claim'])
  expect(startsOf(w.runs).map(a => a[0])).toEqual(['--claim', '--take'])
  expect(w.appended.length).toBe(1)
  expect(w.appended[0]?.name).toBe('kanon.start')
  expect(w.appended[0]?.text.split('\n')[0]).toBe(CARD.line)
  expect(w.toasts).toEqual([])
})

test('a session no terminal draws is left to the text message', async ($, on) => {
  const w = world(on, { surfaces: [] })
  await $.classic.SessionStart({ source: 'startup' } as never)
  expect(startsOf(w.runs)).toEqual([])
})

test('a subagent start is left alone', async ($, on) => {
  const w = world(on)
  await $.classic.SessionStart({ source: 'compact', agent_id: 'a1' } as never)
  expect(startsOf(w.runs)).toEqual([])
  expect(w.appended).toEqual([])
})

test('a claim that failed leaves the message to the hook', async ($, on) => {
  const w = world(on, { claim: { ...ran(''), exitCode: 1 }, take: ran('') })
  await $.classic.SessionStart({ source: 'startup' } as never)
  expect(w.appended).toEqual([])
  expect(w.toasts).toEqual([])
})

test('a refused row is said as a toast instead', async ($, on) => {
  const w = world(on, { refuseAppend: true })
  await $.classic.SessionStart({ source: 'startup' } as never)
  expect(w.toasts).toEqual([CARD.line])
})

test('a claimed start with no card to take still says something', async ($, on) => {
  const w = world(on, { take: ran('') })
  await $.classic.SessionStart({ source: 'startup' } as never)
  expect(w.toasts).toEqual(['KANON  could not draw the start message, see /kanon'])
})

/** Every piece of text in a drawn tree, in order. */
function said(node: unknown): string {
  if (typeof node === 'string') return node
  if (Array.isArray(node)) return node.map(said).join('')
  if (typeof node !== 'object' || node === null) return ''
  const { props, children } = node as { props?: { children?: unknown }; children?: unknown }
  return said(children ?? props?.children)
}

async function drawn($: Engine, data: unknown, columns = 100): Promise<string> {
  const tree = await ($.ui as unknown as { render(e: object): Promise<unknown> }).render({
    plugin: 'kanon', component: 'start', surface: 'terminal', requestId: 'row:1', viewport: { columns, rows: 40 }, props: { text: CARD.line, data },
  })
  return said(tree) || JSON.stringify(tree)
}

test('the card names every finding and offers the pane', async ($, on) => {
  world(on)
  const tree = await drawn($, CARD)
  for (const part of ['2 of 3 instruction files need a look', '✕ foreign', '▲ gone', 'node_modules/dep/CLAUDE.md', 'names src/gone.ts, which no longer exists', '1 project', 'open the pane']) expect(tree).toContain(part)
})

test('a narrow terminal cuts folders out of a path, never the file name', async ($, on) => {
  world(on)
  const path = 'packages/some/very/deep/folder/that/goes/on/node_modules/dep/CLAUDE.md'
  const tree = await drawn($, { ...CARD, findings: [{ kind: 'foreign', path, detail: null }] }, 50)
  expect(tree).not.toContain(path)
  expect(tree).toMatch(/…\/dep\/CLAUDE\.md/)
})

test('what is left out is counted, and control characters are not drawn', async ($, on) => {
  world(on)
  const tree = await drawn($, { ...CARD, more: 4, findings: [{ kind: 'gone', path: 'a\u001b[31m.md', detail: null }] })
  expect(tree).toContain('+4 more')
  expect(tree).not.toContain('\\u001b')
})

test('a clean start is one line with no card and no button', async ($, on) => {
  world(on)
  const tree = await drawn($, { line: 'KANON  ✓ 6 instruction files, 3 memories', findings: [], more: 0, counts: [] })
  expect(tree).toContain(' 6 instruction files, 3 memories')
  expect(tree).toContain('規  kanon  ● 6')
  expect(tree).not.toContain('open the pane')
})

test('a row this version cannot read is left to the engine', async ($, on) => {
  world(on)
  on('ui.render', ($$, e) => {
    const { Text } = $$.ui.resolve(e)
    return { type: Text, props: { children: 'engine' } } as never
  })
  expect(await drawn($, { line: 7 }).catch(() => 'engine')).not.toContain('need a look')
})

test('a claim that timed out after it was written still shows the card', async ($, on) => {
  const w = world(on, { claimTimesOut: true })
  await $.classic.SessionStart({ source: 'startup' } as never)
  expect(w.appended.length).toBe(1)
})

test('a claim that timed out before it was written says nothing: the hook did', async ($, on) => {
  const w = world(on, { claimTimesOut: true, take: ran('') })
  await $.classic.SessionStart({ source: 'startup' } as never)
  expect(w.appended).toEqual([])
  expect(w.toasts).toEqual([])
})

test('a claimed start is shown even when the hooks beneath fail', async ($, on) => {
  const w = world(on, { hooksThrow: true })
  await $.classic.SessionStart({ source: 'startup' } as never).catch(() => undefined)
  expect(w.appended.length).toBe(1)
})

/** Opens the pane in a Claude Code with this theme, drawing in true colour. */
async function look($: Engine, on: On, theme: string, opts: Parameters<typeof world>[1] = {}) {
  const w = world(on, { ...opts, env: { COLORTERM: 'truecolor', TERM: 'xterm-256color' } })
  on('session.version', () => ({ value: { version: '2.1.358' } as never }))
  on('config.list', () => ({ value: [{ key: 'theme', value: theme }] as never }))
  const moves: string[] = []
  on('config.set', (_$, e) => ({ value: e.value }) as never)
  on('ui.focus', () => ({}))
  // The plugin's own calls arrive under its name.
  on('ui.focus', { plugin: 'kanon' }, (_$, e) => {
    moves.push(String((e as { key?: string }).key ?? e.element))
    return {}
  })
  await $.session.start(START)
  await slash($)
  await w.clock.settle()
  return { ...w, moves }
}

test('the pane takes the colours of a dark and a light theme, and Claude Code\'s own in any other', async ($, on) => {
  await look($, on, 'dark')
  const ui = await mountPane($)
  const name = async () => (await ui.find({ type: 'Text', text: 'kanon' }))?.props.color
  expect(await name()).toBe('#edf3f6')
  await $.config.set({ key: 'theme', value: 'light' } as never)
  expect(await name()).toBe('#08090b')
  await $.config.set({ key: 'theme', value: 'dark-daltonized' } as never)
  expect(String(await name())).not.toStartWith('#')
  await ui.unmount()
})

test('the keyboard goes along into what a button opens, and back to that button', async ($, on) => {
  const w = await look($, on, 'dark')
  const ui = await mountPane($)
  await ui.press({ key: `memory:${NOTES}` })
  expect(w.moves).toEqual(['key:b'])
  await ui.press({ key: 'key:b' })
  expect(w.moves).toEqual(['key:b', `memory:${NOTES}`])
  await ui.unmount()
})

test('acknowledging gives the keyboard to the way back, its own button being gone', async ($, on) => {
  const w = await look($, on, 'dark')
  const ui = await mountPane($)
  await ui.press({ key: `memory:${NOTES}` })
  await ui.press({ key: 'key:a' })
  await w.clock.settle()
  expect(w.moves.at(-1)).toBe('key:b')
  await ui.unmount()
})

test('a wide pane reads and previews the file the keyboard is on', async ($, on) => {
  const other = '/home/user/.claude/projects/-home-user-project/memory/other.md'
  const w = await look($, on, 'dark', { model: () => ran(modelJson([memoryItem(NOTES, '~/notes.md', true), memoryItem(other, '~/other.md', false)])) })
  const ui = await mountPane($, 140)
  await w.clock.settle()
  expect(w.showRuns().map(r => r.at(-1))).toEqual([NOTES])
  await $.ui.focus({ requestId: PANE, element: `memory:${other}`, origin: { kind: 'person' } } as never)
  await w.clock.settle()
  expect(w.showRuns().map(r => r.at(-1))).toEqual([NOTES, other])
  await ui.unmount()
})
