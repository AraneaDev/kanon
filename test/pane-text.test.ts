// Assertions ported from Knossos-MCP hooks/lib specs at a4412478, adapted to bun:test.
import { describe, expect, it } from 'bun:test'
import { cells, fit, fitStart, pathParts, pathText } from '../hooks/lib/text'

const PATH = 'src/Query/Drift/GitDriftOracle.php'

describe('fit and fitStart', () => {
  it('cuts to the width with an ellipsis, or leaves the text whole', () => {
    expect(fit('StableId', 8)).toBe('StableId')
    expect(fit('StableId', 5)).toBe('Stab…')
    expect(fit('StableId', 0)).toBe('')
  })
  it('cuts from the front, so a path keeps its file name', () => {
    expect(fitStart('workers/typescript/src/scanner.js', 12)).toBe('…/scanner.js')
    expect(fitStart('short.js', 12)).toBe('short.js')
  })
})

describe('display width', () => {
  it('counts wide characters as two cells, a combining mark as none', () => {
    expect(cells('漢字')).toBe(4)
    expect(cells('a😀')).toBe(3)
    expect(cells('é')).toBe(1)
  })
  it('never draws a wide path wider than the width, and never splits a grapheme', () => {
    const path = 'src/漢字/データ/ファイル👩‍💻.ts'
    for (let width = 1; width <= 40; width++) {
      const { dir, base } = pathParts(path, width)
      const drawn = dir + base
      expect(cells(drawn)).toBeLessThanOrEqual(width)
      expect(drawn.includes('‍') ? drawn.includes('👩‍💻') : true).toBe(true)
    }
  })
})

describe('a path in two tones', () => {
  it('keeps the whole path when it fits, split at its last slash', () => {
    expect(pathParts(PATH, 60)).toEqual({ dir: 'src/Query/Drift/', base: 'GitDriftOracle.php' })
    expect(pathParts('README.md', 20)).toEqual({ dir: '', base: 'README.md' })
  })
  it('cuts the middle of the directory, by whole folders first, never the file name', () => {
    expect(pathParts(PATH, 30)).toEqual({ dir: 'src/…/Drift/', base: 'GitDriftOracle.php' })
    expect(pathParts(PATH, 27)).toEqual({ dir: '…/Drift/', base: 'GitDriftOracle.php' })
    expect(pathParts(PATH, 22)).toEqual({ dir: 'sr…/', base: 'GitDriftOracle.php' })
    expect(pathParts(PATH, 20)).toEqual({ dir: '…/', base: 'GitDriftOracle.php' })
    // Only a file name wider than the width is cut, at its end.
    expect(pathParts(PATH, 12)).toEqual({ dir: '', base: 'GitDriftOra…' })
  })
  it('never draws wider than the width it has, and keeps the file name while it fits with a cut', () => {
    for (let width = 1; width <= 40; width++) {
      const { dir, base } = pathParts(PATH, width)
      expect(cells(dir) + cells(base), `${width}`).toBeLessThanOrEqual(width)
      if (width >= cells('GitDriftOracle.php') + 2) expect(base).toBe('GitDriftOracle.php')
    }
  })
  it('gives pathText as the two parts joined', () => {
    expect(pathText(PATH, 30)).toBe('src/…/Drift/GitDriftOracle.php')
  })
})
