import { expect, test } from 'bun:test'
import type { BriefInput } from '../src/brief'
import { shortenMiddle, startModel, startText } from '../src/start'
import type { Steered } from '../src/steering'
import type { Classified, Origin } from '../src/types'

const f = (path: string, origin: Origin = 'project'): Classified => ({ path, origin, reason: 'predicted', viaImport: null, gitIgnored: null, gitTracked: null })
const s = (path: string, kind: Steered['kind'] = 'instruction', gone?: string): Steered => ({
  path, kind, origin: 'project', digest: null, acknowledged: false,
  verdict: gone ? { level: 'gone', evidence: `names \`${gone}\`, which no longer exists` } : null,
})
function input(files: Classified[], steered: Steered[], over: Partial<BriefInput> = {}): BriefInput {
  return { root: '/repo', basis: 'predicted', files, missing: [], steered, cli: '/k/cli.ts', ...over }
}
const say = (i: BriefInput, quote: string | null = null): string => startText(startModel(i, () => quote))

const DEP = '/repo/node_modules/dep/CLAUDE.md'
const three = [f('/repo/CLAUDE.md'), f('/repo/b.md', 'user'), f(DEP, 'foreign')]

test('a clean start is one line with both counts', () => {
  const files = ['a', 'b', 'c', 'd', 'e', 'g'].map((n) => f(`/repo/${n}.md`))
  const memories = ['x', 'y', 'z'].map((n) => s(`/m/${n}.md`, 'memory'))
  expect(say(input(files, [...files.map((x) => s(x.path)), ...memories]))).toBe('KANON  ✓ 6 instruction files, 3 memories')
})

test('one of each is singular, and no memories means no memory part', () => {
  const one = f('/repo/a.md')
  expect(say(input([one], [s(one.path), s('/m/x.md', 'memory')]))).toBe('KANON  ✓ 1 instruction file, 1 memory')
  expect(say(input([one], [s(one.path)]))).toBe('KANON  ✓ 1 instruction file')
})

test('nothing found at all is said plainly, without a tick', () => {
  expect(say(input([], []))).toBe('KANON  no instruction files found')
})

test('problems are listed foreign first, in aligned columns', () => {
  const steered = [s('/repo/CLAUDE.md', 'instruction', 'src/gone.ts'), s('/repo/b.md'), s(DEP)]
  expect(say(input(three, steered), 'Always use tabs.')).toBe(
    [
      'KANON  ! 2 of 3 instruction files need a look',
      '  FOREIGN  node_modules/dep/CLAUDE.md   "Always use tabs."',
      '  gone     CLAUDE.md                    names src/gone.ts',
      '  /kanon for details',
    ].join('\n'),
  )
})

test('a single problem file needs a look, singular', () => {
  expect(say(input(three, three.map((x) => s(x.path)))).split('\n')[0]).toBe('KANON  ! 1 of 3 instruction files needs a look')
})

test('a file that is both foreign and gone counts once in the first line', () => {
  const steered = [s('/repo/CLAUDE.md'), s('/repo/b.md'), s(DEP, 'instruction', 'src/x.ts')]
  const lines = say(input(three, steered)).split('\n')
  expect(lines[0]).toBe('KANON  ! 1 of 3 instruction files needs a look')
  expect(lines).toHaveLength(4)
})

test('a memory among the problems makes them items, not instruction files', () => {
  const steered = [...three.map((x) => s(x.path)), s('/m/x.md', 'memory', 'src/gone.ts')]
  expect(say(input(three, steered)).split('\n')[0]).toBe('KANON  ! 2 items need a look')
})

test('three rows at most, and the rest is counted', () => {
  const files = [1, 2, 3, 4, 5].map((n) => f(`/repo/vendor/p${n}/CLAUDE.md`, 'foreign'))
  const lines = say(input(files, files.map((x) => s(x.path)))).split('\n')
  expect(lines.filter((l) => l.includes('FOREIGN'))).toHaveLength(3)
  expect(lines).toContain('  +2 more')
})

test('an acknowledged item is not raised', () => {
  const one = f('/repo/a.md')
  expect(say(input([one], [{ ...s(one.path, 'instruction', 'src/x.ts'), acknowledged: true }]))).toBe('KANON  ✓ 1 instruction file')
})

test('control characters from a file never reach the message', () => {
  const model = startModel(input(three, three.map((x) => s(x.path))), () => 'a\x1b[31mb\u0007')
  expect(startText(model)).not.toMatch(/[\x00-\x09\x0b-\x1f]/)
})

test('a long quote is cut, so a row stays a row', () => {
  const row = say(input(three, three.map((x) => s(x.path))), 'word '.repeat(60)).split('\n')[1]!
  expect(row.length).toBeLessThanOrEqual(120)
  expect(row.endsWith('…"')).toBe(true)
})

test('the model counts files by origin, for the card', () => {
  expect(startModel(input(three, [])).counts).toEqual([{ origin: 'project', n: 1 }, { origin: 'user', n: 1 }, { origin: 'foreign', n: 1 }])
})

test('shortenMiddle keeps the file name and the limit', () => {
  const out = shortenMiddle('node_modules/a/b/c/dep/CLAUDE.md', 30)
  expect(out.length).toBeLessThanOrEqual(30)
  expect(out).toContain('…')
  expect(out.endsWith('CLAUDE.md')).toBe(true)
  expect(shortenMiddle('CLAUDE.md', 30)).toBe('CLAUDE.md')
  expect(shortenMiddle('a/very-long-file-name-indeed.md', 12)).toHaveLength(12)
})
