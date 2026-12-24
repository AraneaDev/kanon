import { describe, expect, it } from 'bun:test'
import { contentPage, contentScroll, hookKey, layout, rowWidth, textTarget, type LayoutInput, type Row, type Status, type View } from '../hooks/lib/layout'
import type { PaneHook, PaneItem, PaneModel, PaneSkill } from '../src/model'

const text = (row: Row): string => row.segments.map(s => s.text).join('')

const item = (over: Partial<PaneItem> & Pick<PaneItem, 'path' | 'real'>): PaneItem => ({
  kind: 'instruction',
  origin: 'project',
  reason: 'session_start',
  verdict: null,
  acknowledged: false,
  ...over,
})

const NOTES = '/home/user/.claude/projects/-home-user-app/memory/notes.md'
const gone = item({
  path: '~/.claude/projects/-home-user-app/memory/notes.md',
  real: NOTES,
  kind: 'memory',
  origin: 'user',
  verdict: { level: 'gone', evidence: 'names scripts/deploy.sh, which no longer exists' },
})

const hook = (over: Partial<PaneHook> = {}): PaneHook => ({
  scope: 'plugin',
  plugin: 'example',
  event: 'SessionStart',
  matcher: null,
  command: 'hooks/start.sh',
  source: '~/.claude/plugins/cache/market/example/1.0.0/hooks/hooks.json',
  injected: { count: 1, chars: 9100, index: 0 },
  shared: false,
  ...over,
})
const START = hook()

const skill = (over: Partial<PaneSkill> & Pick<PaneSkill, 'name'>): PaneSkill => ({
  scope: 'user',
  plugin: null,
  path: `~/.claude/skills/${over.name}/SKILL.md`,
  real: `/home/user/.claude/skills/${over.name}/SKILL.md`,
  invoked: false,
  ...over,
})

const small: PaneModel = {
  v: 2,
  root: '/home/user/app',
  basis: 'observed',
  ruleset: 'test',
  instructions: [
    item({ path: 'CLAUDE.md', real: '/home/user/app/CLAUDE.md' }),
    item({ path: 'node_modules/pkg/CLAUDE.md', real: '/home/user/app/node_modules/pkg/CLAUDE.md', origin: 'foreign', reason: 'nested_traversal' }),
  ],
  memory: [gone],
  hooks: [START],
  skills: [],
  agentMemory: [],
  compactions: [{ t: '2026-01-01T10:00:00.000Z', trigger: 'auto', preTokens: 160000, postTokens: 40000 }],
}

const ready = (model: PaneModel): Status => ({ kind: 'ready', model })
const LIST: View = { kind: 'list' }
const run = (over: Partial<LayoutInput> & { model?: PaneModel }): Row[] => {
  const { model = small, ...rest } = over
  return layout({ status: ready(model), view: LIST, columns: 100, rows: 40, feedback: null, frame: 0, ...rest })
}

/** The rows as text, without the margin and what fills a row to its end. */
const lines = (rows: Row[]): string[] => rows.map(r => text(r).trim())
/** A table row: what stands at its left and at its right, whatever the room between them. */
const across = (rows: Row[], left: string): string => lines(rows).find(l => l.startsWith(left))?.replace(/\s{2,}/g, '  ') ?? `no row starts with ${left}`
const keysOf = (rows: Row[]) => rows.at(-1)!.segments.filter(s => s.press !== undefined && s.text === `${s.hotkey}: `).map(s => [s.hotkey, s.press])
const buttons = (rows: Row[]) => rows.flatMap(r => r.segments).filter(s => s.press !== undefined && s.hotkey === undefined)

describe('the list', () => {
  it('leads with whose pane it is, what needs a look and the counts, then a table for each group', () => {
    const rows = run({ rows: 44 })
    expect(across(rows, '規')).toBe('規  kanon  app · observed  ▲ 2 need a look')
    expect(across(rows, '▎  INSTRUCTIONS')).toBe('▎  INSTRUCTIONS  ▎  MEMORY  ▎  HOOKS  ▎  SKILLS')
    expect(across(rows, '▎  2')).toBe('▎  2  ▎  1  ▎  1  ▎  0')
    expect(across(rows, '▎  1 foreign')).toBe('▎  1 foreign  ▎  1 gone  ▎  1 added text  ▎  0 invoked')
    const at = lines(rows).findIndex(l => l.startsWith('INSTRUCTIONS'))
    expect(lines(rows).slice(at, at + 16).map(l => l.replace(/\s{2,}/g, '  '))).toEqual([
      'INSTRUCTIONS  2 files  FROM',
      '',
      '✕ node_modules/pkg/CLAUDE.md  foreign',
      '● CLAUDE.md  project',
      '',
      'MEMORY  1 file  STATE',
      '',
      '▲ ~/.claude/projects/-home-user-app/memory/notes.md  gone',
      '',
      'HOOKS  1  TIMES  CHARS  FROM',
      '',
      'SessionStart  hooks/start.sh  ×1  9.1k  example',
      '',
      'COMPACTION  in tokens  BEFORE  AFTER',
      '',
      'auto  10:00  160,000  40,000',
    ])
    expect(rows).toHaveLength(44)
    expect(lines(rows).at(-1)).toBe('tab move   enter open')
    expect(lines(rows).at(-2)).toBe('')
  })

  it('leaves a group with nothing in it to its tile', () => {
    expect(run({}).some(r => r.key.startsWith('skills'))).toBe(false)
  })

  it('says so when nothing needs a look, and when there is nothing', () => {
    expect(lines(run({ model: { ...small, instructions: [small.instructions[0]!], memory: [] } }))[0]).toEndWith('● nothing to look at')
    const none = run({ model: { ...small, instructions: [], memory: [] } })
    expect(lines(none)).toContain('No instruction files in this session.')
  })

  it('goes without tiles where they would crowd the lists out, and takes the tight form in a low pane', () => {
    expect(run({ rows: 24, columns: 60 }).some(r => r.key.startsWith('tiles'))).toBe(false)
    expect(run({ rows: 24 }).filter(r => /^tiles-\d/.test(r.key))).toHaveLength(2)
    expect(run({ rows: 44 }).filter(r => /^tiles-\d/.test(r.key))).toHaveLength(6)
  })

  it('gives up its tiles before the blank rows between its tables', () => {
    const many = { ...big(30), instructions: big(30).instructions.slice(-3) }
    for (const rows of [22, 24, 26, 30, 34]) {
      const keys = run({ model: many, rows }).map(r => r.key)
      if (keys.some(k => k.startsWith('tiles'))) expect(keys).toContain('gap-memory')
    }
    const low = run({ model: many, rows: 24 }).map(r => r.key)
    expect(low.some(k => k.startsWith('tiles'))).toBe(false)
    for (const group of ['instructions', 'memory', 'hooks', 'skills', 'compaction']) expect(low).toContain(`gap-${group}`)
  })

  it('counts an injection under 1,000 characters as itself, and from 1,000 in thousands with one decimal', () => {
    for (const [chars, shown] of [
      [42, '42'],
      [999, '999'],
      [1000, '1.0k'],
      [9100, '9.1k'],
    ] as const)
      expect(across(run({ model: { ...small, hooks: [hook({ injected: { count: 1, chars, index: 0 } })] } }), 'SessionStart')).toBe(`SessionStart  hooks/start.sh  ×1  ${shown}  example`)
  })

  it('lines hooks up in columns: the event with its matcher, the command, what it added, whose it is', () => {
    const hooks = [
      hook({ scope: 'user', plugin: null, event: 'PreToolUse', matcher: 'Bash', command: '~/.claude/hooks/guard.sh', injected: null }),
      hook({ injected: { count: 1, chars: 900, index: 0 } }),
      hook({ scope: 'other', plugin: 'unattributed', event: 'UserPromptSubmit', command: '', source: '', injected: { count: 88, chars: 3520, index: 97 } }),
    ]
    const rows = run({ model: { ...small, hooks } })
    expect(across(rows, 'PreToolUse')).toBe('PreToolUse:Bash  ~/.claude/hooks/guard.sh  user')
    expect(across(rows, 'SessionStart')).toBe('SessionStart  hooks/start.sh  ×1  900  example')
    expect(across(rows, 'UserPrompt')).toBe('UserPromptSubmit  ×88  3.5k  unattributed')
    const ends = rows.filter(r => r.key.startsWith('hooks:')).map(r => text(r).trimEnd().length)
    expect(new Set(ends).size).toBe(1)
  })

  it('lists every skill with where it comes from, the invoked ones marked', () => {
    const skills = [skill({ name: 'house-style' }), skill({ scope: 'plugin', plugin: 'example', name: 'example:brainstorming', invoked: true })]
    const rows = run({ model: { ...small, skills }, rows: 50 })
    expect(across(rows, 'house-style')).toBe('house-style  user')
    expect(across(rows, 'example:brainstorming')).toBe('example:brainstorming  invoked  example')
  })

  it('lists each agent memory under Memory, after the project memory, with its agent', () => {
    const agentMemory = [{ scope: 'project' as const, agent: 'reviewer', path: '.claude/agent-memory/reviewer/MEMORY.md', real: '/home/user/app/.claude/agent-memory/reviewer/MEMORY.md' }]
    const rows = run({ model: { ...small, agentMemory }, rows: 50 }).filter(r => r.key.startsWith('memory'))
    expect(lines(rows).filter(l => l !== '').map(l => l.replace(/\s{2,}/g, '  '))).toEqual([
      'MEMORY  2 files  STATE  AGENT',
      '▲ ~/.claude/projects/-home-user-app/memory/notes.md  gone',
      '● .claude/agent-memory/reviewer/MEMORY.md  reviewer',
    ])
  })

  it('makes each file name, hook event and skill name a button that opens it, found by its row', () => {
    const skills = [skill({ name: 'house-style' })]
    const agentMemory = [{ scope: 'user' as const, agent: 'reviewer', path: '~/.claude/agent-memory/reviewer/MEMORY.md', real: '/home/user/.claude/agent-memory/reviewer/MEMORY.md' }]
    for (const columns of [60, 100]) {
      const rows = run({ model: { ...small, skills, agentMemory }, rows: 60, columns })
      expect(buttons(rows).map(s => [s.text, s.press])).toEqual([
        ['CLAUDE.md', { kind: 'open', real: '/home/user/app/node_modules/pkg/CLAUDE.md' }],
        ['CLAUDE.md', { kind: 'open', real: '/home/user/app/CLAUDE.md' }],
        ['notes.md', { kind: 'open', real: NOTES }],
        ['MEMORY.md', { kind: 'open', real: '/home/user/.claude/agent-memory/reviewer/MEMORY.md' }],
        ['SessionStart', { kind: 'open', hook: hookKey(START) }],
        ['house-style', { kind: 'open', real: '/home/user/.claude/skills/house-style/SKILL.md' }],
      ])
      for (const b of buttons(rows)) expect(rows.find(r => r.key === b.key)?.segments).toContain(b)
      expect(keysOf(rows)).toEqual([])
    }
  })

  it('lights the row the keyboard is on, and none while the pane does not have it', () => {
    const key = `memory:${NOTES}`
    const lit = (over: Partial<LayoutInput>) => run(over).filter(r => r.segments.some(s => s.fill === 'selected')).map(r => r.key)
    expect(lit({ ring: key })).toEqual([key])
    expect(lit({ ring: key, focused: false })).toEqual([])
    expect(lit({})).toEqual([])
  })

  it('draws the signs in the colours of their states', () => {
    const seg = (sign: string) => run({}).slice(1).flatMap(r => r.segments).find(s => s.text === `${sign} `)
    expect(seg('✕')?.tone).toBe('wrong')
    expect(seg('▲')?.tone).toBe('look')
    expect(seg('●')?.tone).toBe('good')
  })

  it('cuts a long path in its folders and keeps the file name', () => {
    const deep = item({ path: 'packages/example/very/deep/folder/structure/rules/CLAUDE.md', real: '/home/user/app/deep/CLAUDE.md', origin: 'foreign' })
    const line = across(run({ columns: 44, model: { ...small, instructions: [deep] } }), '✕')
    expect(line).toContain('…/')
    expect(line).toContain('CLAUDE.md')
  })

  it('names in the footer only keys that work here', () => {
    const foot = (over: Partial<LayoutInput> & { model?: PaneModel }) => lines(run(over)).at(-1)!
    expect(foot({ columns: 60 })).toBe('tab move   enter open')
    // A list with nothing to open names no key for it; a hook or a skill alone can be opened.
    expect(foot({ model: { ...small, instructions: [], memory: [], hooks: [] } })).toBe('')
    expect(foot({ model: { ...small, instructions: [], memory: [], hooks: [], skills: [skill({ name: 's' })] } })).toContain('enter open')
    expect(foot({ isTerminal: false })).toBe('')
  })

  it('puts feedback in the footer and keeps its keys', () => {
    const footer = lines(run({ feedback: '✓ acknowledged', view: { kind: 'detail', real: NOTES } })).at(-1)!
    expect(footer).toStartWith('b: back')
    expect(footer).toEndWith('✓ acknowledged')
  })

  it('falls back to the list when the opened item is no longer in the model', () => {
    const rows = run({ view: { kind: 'detail', real: '/home/user/app/missing.md' } })
    expect(text(rows.at(-1)!)).not.toContain('b: back')
    expect(rows.some(r => r.key === 'instructions-head')).toBe(true)
  })

  it('is no higher than what it holds where the pane is not', () => {
    const rows = run({ isPinned: false, isTerminal: false, rows: 60 })
    expect(rows.length).toBeLessThan(40)
    expect(rows.some(r => r.key.startsWith('fill'))).toBe(false)
  })
})

const numbered = (n: number): string[] => Array.from({ length: n }, (_, i) => `line ${i + 1}`)
const textOf = (lines: string[], truncated = false) => ({ title: 'notes.md', lines, truncated })

describe('the detail view', () => {
  const detail = (model: PaneModel, real: string, over: Partial<LayoutInput> = {}) => run({ model, view: { kind: 'detail', real }, rows: 20, content: textOf(numbered(5)), ...over })
  const CARD = [
    '',
    'MEMORY  notes.md',
    'path      ~/.claude/projects/-home-user-app/memory/notes.md',
    'origin    user',
    'reason    session_start',
    'verdict   ▲ gone',
    'evidence  names scripts/deploy.sh, which no longer exists',
    'state     not acknowledged',
    '',
  ]
  const body = (rows: Row[]) => lines(rows).slice(1, -1)

  it('shows the details, then the whole text when it fits, under a heading that counts it', () => {
    const rows = detail(small, NOTES)
    expect(body(rows)).toEqual([...CARD, 'CONTENTS  5 lines', ...numbered(5), '', '', ''])
    expect(keysOf(rows)).toEqual([['b', { kind: 'back' }], ['a', { kind: 'ack', real: NOTES }]])
    expect(lines(rows).at(-1)).toBe('b: back   a: acknowledge')
  })

  it('has more air in a pane with room for it', () => {
    const rows = lines(detail(small, NOTES, { rows: 40 }))
    const at = rows.indexOf('CONTENTS  5 lines')
    expect(rows[at + 1]).toBe('')
    expect(rows[at + 2]).toBe('line 1')
  })

  it('windows a long text under the details, says where it is, and offers n', () => {
    const rows = detail(small, NOTES, { content: textOf(numbered(100)) })
    expect(body(rows)).toEqual([...CARD, 'CONTENTS  lines 1–7 of 100', ...numbered(7), ''])
    expect(keysOf(rows).map(k => k[0])).toEqual(['b', 'n', 'a'])
  })

  it('pages the text within its bounds while the details stay put', () => {
    const at = (scroll: number) => run({ view: { kind: 'detail', real: NOTES, scroll }, rows: 20, content: textOf(numbered(100)) })
    const middle = at(7)
    expect(body(middle)).toEqual([...CARD, 'CONTENTS  lines 8–14 of 100', ...numbered(14).slice(7), ''])
    expect(keysOf(middle).map(k => k[0])).toEqual(['b', 'n', 'p', 'a'])
    const end = at(10_000)
    expect(body(end)).toEqual([...CARD, 'CONTENTS  lines 94–100 of 100', ...numbered(100).slice(93), ''])
    expect(keysOf(end).map(k => k[0])).toEqual(['b', 'p', 'a'])
    expect(body(at(-5))[10]).toBe('line 1')
  })

  it('agrees with the mod about the page and the bounds', () => {
    const input = { status: ready(small), view: { kind: 'detail', real: NOTES } as View, content: textOf(numbered(100)), columns: 100, rows: 20 }
    expect(contentPage(input)).toBe(7)
    expect(contentScroll(input, 10_000)).toBe(93)
    expect(contentScroll(input, -3)).toBe(0)
    expect(contentScroll({ ...input, content: { loading: true } }, 5)).toBe(0)
    expect(contentScroll({ ...input, content: textOf(numbered(5)) }, 5)).toBe(0)
  })

  it('says it is reading, or why it could not, under the details', () => {
    const loading = detail(small, NOTES, { content: { loading: true } })
    expect(body(loading).slice(0, 11)).toEqual([...CARD, 'CONTENTS', 'Reading…'])
    expect(body(detail(small, NOTES, { content: { error: 'kanon could not read notes.md' } }))[10]).toBe('kanon could not read notes.md')
    // Absent text reads as still reading, never as an empty file.
    expect(body(detail(small, NOTES, { content: null }))[10]).toBe('Reading…')
  })

  it('wraps a long line within the width and counts the lines of the text, not the rows', () => {
    const long = Array.from({ length: 40 }, (_, i) => `word${i}`).join(' ')
    const rows = detail(small, NOTES, { columns: 60, rows: 30, content: textOf(['short', long, 'end'], true) })
    for (const r of rows) expect(rowWidth(r)).toBeLessThanOrEqual(60)
    const shown = lines(rows)
    const first = shown.indexOf('short')
    const last = shown.indexOf('end')
    expect(first).toBeGreaterThan(0)
    expect(shown.slice(first + 1, last).join(' ').replace(/\s+/g, ' ')).toBe(long)
    expect(shown).toContain('CONTENTS  3 lines · truncated')
    const cut = lines(detail(small, NOTES, { columns: 60, rows: 16, content: textOf(['short', long, 'end'], true) }))
    expect(cut.some(l => /^CONTENTS {2}lines 1–\d of 3 · truncated$/.test(l))).toBe(true)
  })

  it('strips control characters from the text', () => {
    const rows = detail(small, NOTES, { content: textOf(['bad\x1b[31m\rline']) })
    // eslint-disable-next-line no-control-regex
    for (const r of rows) expect(/[\u0000-\u001F\u007F-\u009F]/.test(text(r))).toBe(false)
  })

  it('offers no acknowledge for an acknowledged item, or one with no verdict', () => {
    const acked = detail({ ...small, memory: [{ ...gone, acknowledged: true }] }, NOTES)
    expect(lines(acked)).toContain('state     ● acknowledged, still holds')
    expect(lines(acked).at(-1)).toBe('b: back')
    expect(lines(detail(small, '/home/user/app/node_modules/pkg/CLAUDE.md')).at(-1)).toBe('b: back')
  })

  it('opens full width at every size, the list gone', () => {
    for (const columns of [60, 100, 140]) {
      const rows = detail(small, NOTES, { columns })
      expect(rows.some(r => r.key.startsWith('instructions'))).toBe(false)
      expect(lines(rows)).toContain('MEMORY  notes.md')
      expect(lines(rows)).toContain('line 5')
    }
  })
})

describe('the wide preview', () => {
  const wide = (over: Partial<LayoutInput> & { model?: PaneModel } = {}) => run({ columns: 140, rows: 34, ...over })
  const right = (rows: Row[]) => rows.map(r => text(r).slice(64).trim())

  it('shows the first flagged item beside the list, its row lit, with the first lines of its text', () => {
    const rows = wide({ content: { title: 'CLAUDE.md', lines: numbered(100), truncated: false } })
    expect(right(rows)).toContain('INSTRUCTION  CLAUDE.md')
    expect(right(rows)).toContain('origin    ✕ foreign')
    expect(right(rows)).toContain('line 1')
    expect(right(rows).some(l => /^CONTENTS {2}lines 1–\d+ of 100$/.test(l))).toBe(true)
    expect(rows.filter(r => r.segments.some(s => s.fill === 'selected')).map(r => r.key.split('|')[0])).toEqual(['instructions:/home/user/app/node_modules/pkg/CLAUDE.md'])
    // A preview is read, not paged: its footer offers no n or p.
    expect(keysOf(rows)).toEqual([['o', { kind: 'open', real: '/home/user/app/node_modules/pkg/CLAUDE.md' }]])
  })

  it('previews the row the keyboard was on last, and keeps it when the keyboard goes on to the keys', () => {
    for (const ring of [`memory:${NOTES}`, 'key:o']) {
      const rows = wide({ marked: `memory:${NOTES}`, ring })
      expect(right(rows)).toContain('MEMORY  notes.md')
      expect(keysOf(rows)).toEqual([['o', { kind: 'open', real: NOTES }], ['a', { kind: 'ack', real: NOTES }]])
    }
    expect(right(wide({ marked: `hooks:${hookKey(START)}` }))).toContain('HOOK  SessionStart')
    // A row that is gone from the model gives way to the first flagged one.
    expect(right(wide({ marked: 'memory:/gone.md' }))).toContain('INSTRUCTION  CLAUDE.md')
  })

  it('says what the preview is for when nothing is flagged', () => {
    const rows = wide({ model: { ...small, instructions: [small.instructions[0]!], memory: [] } })
    expect(right(rows)).toContain('Nothing flagged. Move to a file to read it here.')
    expect(keysOf(rows)).toEqual([])
  })

  it('says it is reading while the previewed text has not arrived', () => {
    expect(right(wide({ content: null }))).toContain('Reading…')
  })

  it('names the text it shows: the opened item at any width, the previewed item in the wide list, else none', () => {
    const at = (view: View, columns: number, marked: string | null = null) => textTarget({ status: ready(small), view, columns, marked })
    expect(at(LIST, 140)).toEqual({ real: '/home/user/app/node_modules/pkg/CLAUDE.md' })
    expect(at(LIST, 140, `memory:${NOTES}`)).toEqual({ real: NOTES })
    expect(at(LIST, 140, `hooks:${hookKey(START)}`)).toEqual({ hook: hookKey(START) })
    expect(at(LIST, 100)).toBeNull()
    expect(at({ kind: 'detail', real: NOTES }, 60)).toEqual({ real: NOTES })
    expect(at({ kind: 'detail', real: NOTES }, 140)).toEqual({ real: NOTES })
    expect(at({ kind: 'detail', hook: hookKey(START) }, 100)).toEqual({ hook: hookKey(START) })
    // A hook that injected nothing has no text to read.
    const quietHook = hook({ injected: null })
    expect(textTarget({ status: ready({ ...small, hooks: [quietHook] }), view: { kind: 'detail', hook: hookKey(quietHook) }, columns: 100 })).toBeNull()
    // A skill and an agent memory are read as files.
    const withSkill = { ...small, skills: [skill({ name: 's' })] }
    expect(textTarget({ status: ready(withSkill), view: { kind: 'detail', real: withSkill.skills[0]!.real }, columns: 100 })).toEqual({ real: withSkill.skills[0]!.real })
    // An item no longer in the model falls back to the list, and so does its text.
    expect(at({ kind: 'detail', real: '/home/user/app/missing.md' }, 100)).toBeNull()
    expect(at({ kind: 'detail', real: '/home/user/app/missing.md' }, 140)).toEqual({ real: '/home/user/app/node_modules/pkg/CLAUDE.md' })
    expect(textTarget({ status: { kind: 'loading' }, view: { kind: 'detail', real: NOTES }, columns: 100 })).toBeNull()
    expect(textTarget({ status: ready({ ...small, instructions: [small.instructions[0]!], memory: [] }), view: LIST, columns: 140 })).toBeNull()
  })
})

describe('loading and errors', () => {
  const at = (over: Partial<LayoutInput>) => layout({ status: { kind: 'loading' }, view: LIST, columns: 80, rows: 24, feedback: null, frame: 0, ...over })

  it('reads as loading, never as an error, and turns a spinner by frame', () => {
    expect(lines(at({}))[0]).toEndWith('● reading')
    expect(lines(at({}))).toContain('⠋ Reading the session…')
    expect(lines(at({ frame: 1 }))).toContain('⠙ Reading the session…')
    expect(lines(at({ frame: 10 }))).toEqual(lines(at({})))
  })

  it('says why it could not read, with one retry', () => {
    const rows = at({ status: { kind: 'error', reason: 'bun could not start' } })
    expect(lines(rows)[0]).toEndWith('✕ could not read')
    expect(lines(rows)).toContain('bun could not start')
    expect(keysOf(rows)).toEqual([['r', { kind: 'retry' }]])
  })

  it('keeps the retry in a pane one row tall', () => {
    expect(lines(at({ status: { kind: 'error', reason: 'x' }, columns: 40, rows: 1 }))).toEqual(['r: retry'])
  })
})

/** Many items, the flagged ones last in their input order, so only the sort can bring them up. */
function big(n: number): PaneModel {
  const instructions = Array.from({ length: n }, (_, i) =>
    item({ path: `.claude/rules/topic-${i}/rule-${i}.md`, real: `/home/user/app/.claude/rules/topic-${i}/rule-${i}.md` }),
  )
  instructions.push(item({ path: 'node_modules/example/CLAUDE.md', real: '/home/user/app/node_modules/example/CLAUDE.md', origin: 'foreign' }))
  instructions.push(item({ path: '.claude/rules/old.md', real: '/home/user/app/.claude/rules/old.md', verdict: { level: 'may-be-stale', evidence: '3 commits since' } }))
  const memory = Array.from({ length: n }, (_, i) =>
    item({ path: `~/.claude/projects/app/memory/note-${i}.md`, real: `/home/user/.claude/projects/app/memory/note-${i}.md`, kind: 'memory', origin: 'user' }),
  )
  memory.push({ ...gone, real: '/home/user/.claude/projects/app/memory/gone.md', path: '~/.claude/projects/app/memory/gone.md' })
  return {
    ...small,
    instructions,
    memory,
    hooks: Array.from({ length: Math.min(n, 25) }, (_, i) =>
      hook({ plugin: `plugin-${i}`, command: `hooks/scripts/a-rather-long-script-name-${i}.sh --with flags`, injected: i % 3 === 0 ? null : { count: i, chars: 1000 * i, index: i } }),
    ),
    skills: Array.from({ length: Math.min(n, 60) }, (_, i) => skill({ scope: i % 2 ? 'user' : 'plugin', plugin: i % 2 ? null : 'example', name: `example:skill-${i}`, invoked: i % 7 === 0 })),
    agentMemory: Array.from({ length: Math.min(n, 3) }, (_, i) => ({ scope: 'project' as const, agent: `agent-${i}`, path: `.claude/agent-memory/agent-${i}/MEMORY.md`, real: `/home/user/app/.claude/agent-memory/agent-${i}/MEMORY.md` })),
    compactions: [{ t: '2026-01-01T10:00:00.000Z', trigger: 'auto', preTokens: 1000, postTokens: 100 }],
  }
}


describe('the width sweep', () => {
  const model = big(30)
  const flagged = {
    instructions: model.instructions.filter(i => i.origin === 'foreign' || i.verdict !== null).map(i => i.real),
    memory: model.memory.filter(i => i.verdict !== null).map(i => i.real),
  }
  const many = { title: 'CLAUDE.md', lines: Array.from({ length: 300 }, (_, i) => `${'long words here '.repeat(i % 12)}${i}`), truncated: true }
  const views: View[] = [
    LIST,
    { kind: 'detail', real: '/home/user/.claude/projects/app/memory/gone.md' },
    { kind: 'detail', hook: hookKey(model.hooks[4]!) },
    { kind: 'detail', real: model.skills[3]!.real },
    { kind: 'detail', real: model.agentMemory[1]!.real },
  ]
  const contents = [many, { loading: true as const }, { error: 'kanon could not read the file' }]
  /** The field rows of a detail: everything its card holds above the rule. */
  const fields = (view: View): string[] =>
    layout({ status: ready(model), view, columns: 200, rows: 200, feedback: null, frame: 0, content: { loading: true } })
      .map(r => r.key)
      .filter(k => k.startsWith('detail-') && !['detail-top', 'detail-head', 'detail-under', 'detail-end'].includes(k))
  for (const columns of [40, 60, 80, 100, 130, 140, 200])
    for (const height of [8, 24, 60])
      for (const view of views)
        it(`${columns}x${height} ${view.kind}`, () => {
          const expected = view.kind === 'detail' ? fields(view) : []
          for (const content of contents)
            for (const scroll of [0, 50, 10_000]) {
              const v = view.kind === 'detail' ? { ...view, scroll } : view
              const rows = layout({ status: ready(model), view: v, columns, rows: height, feedback: null, frame: 0, content })
              for (const r of rows) expect(rowWidth(r)).toBeLessThanOrEqual(columns)
              expect(rows.length).toBeLessThanOrEqual(height)
              expect(rows.at(-1)!.key).toBe('footer')
              if (view.kind === 'detail') {
                expect(text(rows.at(-1)!)).toContain('b: back')
                // The text gives way first: a row of it shows only under every field of the card.
                if (rows.some(r => r.key.startsWith('text-'))) for (const k of expected) expect(rows.some(r => r.key === k)).toBe(true)
              }
              for (const [group, reals] of Object.entries(flagged)) {
                const shown = rows.some(r => r.key.includes(`${group}-head`) || r.key.includes(`${group}:`))
                if (shown) expect(rows.some(r => reals.some(real => r.key.includes(`${group}:${real}`)))).toBe(true)
              }
            }
        })
})


describe('a short, narrow pane', () => {
  /** 15 plain instructions, one foreign, one may be stale; 15 plain memories, one gone. */
  const crowded: PaneModel = (() => {
    const m = big(15)
    return { ...m, hooks: m.hooks.slice(0, 1), skills: m.skills.slice(0, 2) }
  })()
  const rows = layout({ status: ready(crowded), view: LIST, columns: 41, rows: 9, feedback: null, frame: 0 })

  it('shows every flagged item of every group it shows, dropping plain cards first', () => {
    for (const group of ['instructions', 'memory'] as const) {
      const shown = rows.some(r => r.key.startsWith(`${group}-head`) || r.key.startsWith(`${group}:`))
      expect(shown).toBe(true)
      for (const it of crowded[group].filter(i => i.origin === 'foreign' || i.verdict !== null)) expect(rows.some(r => r.key === `${group}:${it.real}`)).toBe(true)
    }
    expect(rows.length).toBeLessThanOrEqual(9)
  })

  it('says in the header how many need a look', () => {
    expect(text(rows[0]!)).toContain('▲ 3 need a look')
  })

  it('gives up the detail spacing before its content', () => {
    const detail = layout({ status: ready(crowded), view: { kind: 'detail', real: '/home/user/app/.claude/rules/old.md' }, columns: 41, rows: 9, feedback: null, frame: 0 }).map(text)
    expect(detail.some(t => t.includes('state'))).toBe(true)
  })
})

describe('the text budget', () => {
  it('stays under 90,000 characters for a 2,000-item model, however tall the pane', () => {
    const model = big(1000)
    for (const height of [60, 2000]) {
      const rows = layout({ status: ready(model), view: LIST, columns: 200, rows: height, feedback: null, frame: 0 })
      expect(rows.reduce((n, r) => n + text(r).length, 0)).toBeLessThanOrEqual(90000)
    }
  })
})

describe('text Kanon did not write', () => {
  // eslint-disable-next-line no-control-regex
  const CONTROL = /[\u0000-\u001F\u007F-\u009F]/
  const EVIL_REAL = '/home/user/app/\x1b[31mevil\r.md'
  const evil: PaneModel = {
    ...small,
    instructions: [
      item({
        path: '\x1b[31mevil\r.md',
        real: EVIL_REAL,
        origin: 'foreign',
        reason: 'nested\x1b[2K_traversal',
        verdict: { level: 'gone', evidence: 'names \x1b[31mscripts/x.sh\r, which \x07is gone' },
      }),
    ],
    hooks: [hook({ plugin: 'ex\x1bample', event: 'Session\rStart', matcher: 'Ba\x07sh', command: 'rm\x1b[2K -rf', source: '/x/\x1bhooks.json' })],
    skills: [skill({ name: 'sk\x1b[0mill', path: '~/.claude/skills/\x1bx/SKILL.md' })],
    agentMemory: [{ scope: 'user', agent: 're\rviewer', path: '~/.claude/agent-memory/\x1bx/MEMORY.md', real: '/home/user/.claude/agent-memory/x/MEMORY.md' }],
    compactions: [{ t: '2026-01-01T10:00:00.000Z', trigger: 'au\rto', preTokens: 1, postTokens: 1 }],
  }

  for (const columns of [40, 100, 160]) {
    for (const view of [
      LIST,
      { kind: 'detail', real: EVIL_REAL } as View,
      { kind: 'detail', hook: hookKey(evil.hooks[0]!) } as View,
      { kind: 'detail', real: evil.skills[0]!.real } as View,
      { kind: 'detail', real: evil.agentMemory[0]!.real } as View,
    ]) {
      it(`reaches no row with a control character, and widths hold (${columns}, ${view.kind})`, () => {
        const rows = run({ model: evil, columns, view })
        for (const r of rows) {
          expect(CONTROL.test(text(r))).toBe(false)
          expect(rowWidth(r)).toBeLessThanOrEqual(columns)
        }
      })
    }
  }

  it('keeps the realpath exact in the action a button carries', () => {
    const rows = run({ model: evil, columns: 160 })
    const actions = rows.flatMap(r => r.segments.flatMap(s => (s.press !== undefined && 'real' in s.press ? [s.press.real] : [])))
    expect(actions).toContain(EVIL_REAL)
  })

  it('strips an error reason', () => {
    const rows = layout({ status: { kind: 'error', reason: 'boom\x1b[2K\rfine' }, view: LIST, columns: 60, rows: 10, feedback: null, frame: 0 })
    for (const r of rows) expect(CONTROL.test(text(r))).toBe(false)
  })
})


describe('a card cut short', () => {
  it('keeps the hooks that injected and the skills that ran, still in scope order', () => {
    const quiet = Array.from({ length: 12 }, (_, i) => hook({ scope: 'user', plugin: null, event: `Quiet${i}`, injected: null }))
    const loud = hook({ plugin: 'zed', event: 'Loud' })
    const skills = [...Array.from({ length: 12 }, (_, i) => skill({ name: `quiet-${i}` })), skill({ scope: 'plugin', plugin: 'zed', name: 'zed:ran', invoked: true })]
    const m: PaneModel = { ...small, instructions: [], memory: [], compactions: [], hooks: [...quiet, loud], skills }
    const rows = run({ model: m, rows: 22 }).map(text)
    const at = (needle: string) => rows.findIndex(t => t.includes(needle))
    expect(at('Loud')).toBeGreaterThan(-1)
    expect(at('zed:ran')).toBeGreaterThan(-1)
    // The quiet rows that are kept come first, as their scope does.
    expect(at('Quiet0')).toBeGreaterThan(-1)
    expect(at('Quiet0')).toBeLessThan(at('Loud'))
    expect(rows.some(t => t.includes('more ↓'))).toBe(true)
  })
})

describe('the hook, skill and agent memory details', () => {
  const prompt = hook({ scope: 'other', plugin: 'unattributed', event: 'UserPromptSubmit', command: '', source: '', injected: { count: 88, chars: 3520, index: 97 } })
  const once = hook({ injected: { count: 1, chars: 900, index: 0 } })
  const quiet = hook({ scope: 'user', plugin: null, event: 'PreToolUse', matcher: 'Bash', command: '~/.claude/hooks/guard.sh', source: '~/.claude/settings.json', injected: null })
  const model: PaneModel = { ...small, hooks: [prompt, once, quiet] }
  const said = { title: 'unattributed UserPromptSubmit', lines: ['Remember the house style.'], truncated: false }

  it('names who, how often and how much, which one it shows, then its text, with b to go back', () => {
    const rows = run({ model, view: { kind: 'detail', hook: hookKey(prompt) }, rows: 13, content: said })
    expect(lines(rows).slice(1)).toEqual([
      '',
      'HOOK  UserPromptSubmit',
      'from      unattributed',
      'injected  88 times',
      'size      3,520 chars in total',
      'shown     most recent of 88',
      '',
      'WHAT IT ADDED  1 line',
      'Remember the house style.',
      '',
      '',
      'b: back',
    ])
    expect(keysOf(rows)).toEqual([['b', { kind: 'back' }]])
  })

  it('names a configured hook’s command and the file it was set in', () => {
    const single = lines(run({ model, view: { kind: 'detail', hook: hookKey(once) }, rows: 14, content: said }))
    for (const l of ['from      example', 'command   hooks/start.sh', 'source    ~/.claude/plugins/cache/market/example/1.0.0/hooks/hooks.json', 'injected  once', 'size      900 chars']) expect(single).toContain(l)
    expect(single.some(l => l.includes('most recent'))).toBe(false)
  })

  it('says a hook that injected nothing added nothing, with its matcher in the title', () => {
    const rows = lines(run({ model, view: { kind: 'detail', hook: hookKey(quiet) }, rows: 14, content: null }))
    for (const l of ['HOOK  PreToolUse:Bash', 'injected  nothing this run', 'It added nothing to the context this run.']) expect(rows).toContain(l)
    expect(rows.some(l => l.startsWith('size') || l.includes('Reading'))).toBe(false)
  })

  it('opens a skill with where it comes from, its file, whether it ran, then its text', () => {
    const s = skill({ scope: 'plugin', plugin: 'example', name: 'example:brainstorming', invoked: true })
    const rows = lines(run({ model: { ...small, skills: [s] }, view: { kind: 'detail', real: s.real }, rows: 14, content: { title: 'SKILL.md', lines: ['Ask before building.'], truncated: false } }))
    for (const l of ['SKILL  example:brainstorming', 'from      example', 'path      ~/.claude/skills/example:brainstorming/SKILL.md', 'invoked   this run', 'Ask before building.']) expect(rows).toContain(l)
  })

  it('opens an agent memory with its agent and scope', () => {
    const m = { scope: 'project' as const, agent: 'reviewer', path: '.claude/agent-memory/reviewer/MEMORY.md', real: '/home/user/app/.claude/agent-memory/reviewer/MEMORY.md' }
    const rows = lines(run({ model: { ...small, agentMemory: [m] }, view: { kind: 'detail', real: m.real }, rows: 14, content: null }))
    for (const l of ['AGENT MEMORY  MEMORY.md', 'agent     reviewer', 'scope     project', 'path      .claude/agent-memory/reviewer/MEMORY.md']) expect(rows).toContain(l)
  })

  it('says a hook whose command another plugin shares cannot be told apart, rather than that it added nothing', () => {
    const shared = hook({ plugin: 'one', command: 'sh "s.sh"', injected: null, shared: true })
    const m = { ...small, hooks: [shared] }
    expect(across(run({ model: m }), 'SessionStart')).toBe('SessionStart  sh "s.sh"  shared  one')
    const rows = lines(run({ model: m, view: { kind: 'detail', hook: hookKey(shared) }, rows: 14, content: null }))
    expect(rows).toContain('injected  cannot be told apart')
    expect(rows.some(l => l.includes('It added nothing'))).toBe(false)
    expect(rows.some(l => l.includes('runs the same command'))).toBe(true)
  })

  it('falls back to the list when the hook is no longer in the model', () => {
    expect(run({ model, view: { kind: 'detail', hook: hookKey(hook({ event: 'Stop' })) } }).some(r => r.key === 'instructions-head')).toBe(true)
  })
})

/**
 * A hotkey works only while the pane holds the keyboard. Live, after Escape
 * or a click in the prompt, `b` went into the prompt and the pane seemed not
 * to go back at all. The footer says so.
 */
describe('focus', () => {
  it('a pane without the keyboard says how to give it, beside its keys', () => {
    const view: View = { kind: 'detail', real: NOTES }
    expect(lines(run({ focused: false, view })).at(-1)).toMatch(/^b: back .*click the pane for its keys$/)
    expect(lines(run({ focused: true, view })).at(-1)).not.toContain('click the pane')
    expect(lines(run({ view })).at(-1)).not.toContain('click the pane')
    // Where both do not fit, the way back stays.
    expect(lines(run({ focused: false, view, columns: 34 })).at(-1)).toStartWith('b: back')
  })
})

/**
 * Live, the wheel did nothing over the list and `n more ↓` could not be
 * pressed: a long card had no way to show the rest of itself. Pressing it
 * opens that one card full height, and the wheel and n/p scroll its rows.
 */
describe('a card opened on its own', () => {
  const skills = Array.from({ length: 40 }, (_, i) => skill({ name: `skill-${String(i).padStart(2, '0')}` }))
  const m: PaneModel = { ...small, skills }
  const card = (scroll = 0, rows = 20, columns = 100) => run({ model: m, view: { kind: 'card', group: 'skills', scroll }, rows, columns })

  it('makes the more row a button that opens its card', () => {
    const more = run({ model: m, rows: 30 }).flatMap(r => r.segments).find(s => /more ↓/.test(s.text))
    expect(more?.press).toEqual({ kind: 'card', group: 'skills' })
  })

  it('shows only that card, its rows from the top, where they are, and n and b', () => {
    const rows = card().map(text)
    expect(rows.some(t => t.includes('INSTRUCTIONS'))).toBe(false)
    expect(rows[2]!.trim()).toStartWith('SKILLS  rows 1–')
    expect(rows.some(t => t.includes('skill-00'))).toBe(true)
    expect(rows.some(t => /rows 1–\d+ of 40/.test(t))).toBe(true)
    const footer = card().at(-1)!
    expect(keysOf(card()).map(k => k[0])).toEqual(['b', 'n'])
    expect(text(footer)).toContain('enter: open')
  })

  it('scrolls by its rows, held inside them', () => {
    const later = card(30).map(text)
    expect(later.some(t => t.includes('skill-39'))).toBe(true)
    expect(later.some(t => t.includes('skill-00'))).toBe(false)
    // Past the end it holds at the last full page, so 30 and 10,000 draw the same rows.
    expect(card(10_000).map(text)).toEqual(later)
    expect(keysOf(card(10_000)).map(k => k[0])).toEqual(['b', 'p'])
    const page = contentPage({ status: ready(m), view: { kind: 'card', group: 'skills' }, columns: 100, rows: 20, content: null })
    expect(page).toBeGreaterThan(5)
    expect(contentScroll({ status: ready(m), view: { kind: 'card', group: 'skills' }, columns: 100, rows: 20, content: null }, 10_000)).toBe(40 - page)
  })

  it('keeps its file names as buttons that open them', () => {
    const presses = card().flatMap(r => r.segments).filter(s => s.press?.kind === 'open')
    expect(presses[0]).toMatchObject({ text: 'skill-00', press: { kind: 'open', real: skills[0]!.real } })
  })

  it('reads no text, and falls back to the list for a card the model does not have', () => {
    expect(textTarget({ status: ready(m), view: { kind: 'card', group: 'skills' }, columns: 140 })).toBeNull()
    expect(run({ model: m, view: { kind: 'card', group: 'nope' } }).map(text).some(t => t.includes('INSTRUCTIONS'))).toBe(true)
  })

  for (const columns of [40, 60, 100, 140, 200])
    for (const height of [3, 8, 24])
      it(`holds the width and height promises at ${columns}x${height}`, () => {
        for (const scroll of [0, 15, 10_000]) {
          const rows = card(scroll, height, columns)
          for (const r of rows) expect(rowWidth(r)).toBeLessThanOrEqual(columns)
          expect(rows.length).toBeLessThanOrEqual(height)
          expect(rows.at(-1)!.key).toBe('footer')
          expect(text(rows.at(-1)!)).toContain('b: back')
        }
      })
})
