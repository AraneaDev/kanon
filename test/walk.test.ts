import { expect, test } from 'bun:test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ancestorChain, walkCandidates } from '../src/discover/walk'
import { tmp } from './tmp'

function tree() {
  const dir = tmp('kanon-w-')
  const repo = join(dir, 'repo')
  mkdirSync(join(repo, '.git'), { recursive: true })
  mkdirSync(join(repo, 'pkg', 'app'), { recursive: true })
  mkdirSync(join(repo, '.claude'), { recursive: true })
  writeFileSync(join(repo, 'CLAUDE.md'), '')
  writeFileSync(join(repo, 'CLAUDE.local.md'), '')
  writeFileSync(join(repo, '.claude', 'CLAUDE.md'), '')
  writeFileSync(join(repo, 'pkg', 'CLAUDE.md'), '')
  const home = join(dir, 'home', '.claude')
  mkdirSync(home, { recursive: true })
  writeFileSync(join(home, 'CLAUDE.md'), '')
  return { dir, repo, home, cwd: join(repo, 'pkg', 'app') }
}

test('collects CLAUDE.md from every ancestor of cwd as launch', () => {
  const { repo, home, cwd } = tree()
  const got = walkCandidates(cwd, home)
  const byPath = new Map(got.map((c) => [c.path, c]))
  expect(byPath.get(join(repo, 'CLAUDE.md'))?.label).toBe('launch')
  expect(byPath.get(join(repo, 'pkg', 'CLAUDE.md'))?.label).toBe('launch')
})

test('collects CLAUDE.local.md alongside CLAUDE.md', () => {
  const { repo, home, cwd } = tree()
  const paths = walkCandidates(cwd, home).map((c) => c.path)
  expect(paths).toContain(join(repo, 'CLAUDE.local.md'))
})

test('collects the dot-claude project file', () => {
  const { repo, home, cwd } = tree()
  const paths = walkCandidates(cwd, home).map((c) => c.path)
  expect(paths).toContain(join(repo, '.claude', 'CLAUDE.md'))
})

test('collects the user scope file as launch', () => {
  const { home, cwd } = tree()
  const byPath = new Map(walkCandidates(cwd, home).map((c) => [c.path, c]))
  expect(byPath.get(join(home, 'CLAUDE.md'))?.label).toBe('launch')
})

test('every candidate names the rule that produced it', () => {
  const { home, cwd } = tree()
  const validRules = new Set(['managed-policy', 'user-scope', 'ancestor-walk'])
  for (const c of walkCandidates(cwd, home)) expect(validRules.has(c.rule)).toBe(true)
})

test('returns no duplicate paths', () => {
  const { home, cwd } = tree()
  const paths = walkCandidates(cwd, home).map((c) => c.path)
  expect(paths.length).toBe(new Set(paths).size)
})

test('returns candidates in order: broadest to narrowest', () => {
  const dir = tmp('kanon-w-')
  const repo = join(dir, 'repo')
  mkdirSync(join(repo, 'mid'), { recursive: true })
  mkdirSync(join(repo, 'mid', 'deep'), { recursive: true })
  writeFileSync(join(repo, 'CLAUDE.md'), '')
  writeFileSync(join(repo, 'mid', 'CLAUDE.md'), '')
  const home = join(dir, 'home', '.claude')
  mkdirSync(home, { recursive: true })
  writeFileSync(join(home, 'CLAUDE.md'), '')

  const cwd = join(repo, 'mid', 'deep')
  const candidates = walkCandidates(cwd, home)
  const paths = candidates.map((c) => c.path)

  const userScopeIdx = paths.indexOf(join(home, 'CLAUDE.md'))
  const repoRootIdx = paths.indexOf(join(repo, 'CLAUDE.md'))
  const midIdx = paths.indexOf(join(repo, 'mid', 'CLAUDE.md'))

  expect(userScopeIdx).toBeLessThan(repoRootIdx)
  expect(repoRootIdx).toBeLessThan(midIdx)
})

test('deduplicates when cwd is under home, keeping user-scope rule', () => {
  const dir = tmp('kanon-w-')
  const home = join(dir, 'home', '.claude')
  mkdirSync(home, { recursive: true })
  writeFileSync(join(home, 'CLAUDE.md'), '')

  const projectDir = join(dir, 'home', 'code', 'project')
  mkdirSync(projectDir, { recursive: true })

  const candidates = walkCandidates(projectDir, home)
  const paths = candidates.map((c) => c.path)
  const userScopeFile = join(home, 'CLAUDE.md')

  // Should appear exactly once
  expect(paths.filter((p) => p === userScopeFile).length).toBe(1)

  // Should have user-scope rule, not ancestor-walk
  const userScopeCandidate = candidates.find((c) => c.path === userScopeFile)
  expect(userScopeCandidate?.rule).toBe('user-scope')
})

/**
 * A linked worktree carries a `.git` FILE rather than a directory, which is
 * what `sessionRoot` stops at, so the worktree is the session root. The
 * ancestor walk used to keep climbing past it and predict the enclosing
 * checkout's CLAUDE.md, which Claude Code does not load from inside a
 * worktree. Confirmed against a live log: a worktree run loaded only its own
 * CLAUDE.md as Project. Predicting the outer one made it `missing` in every
 * clean worktree session, and reported it FOREIGN if it ever did load, since
 * it sits outside the root.
 */
test('does not climb above a linked worktree', () => {
  const dir = tmp('kanon-w-wt-')
  const outer = join(dir, 'checkout')
  const inner = join(outer, '.claude', 'worktrees', 'feature')
  mkdirSync(join(outer, '.git'), { recursive: true })
  mkdirSync(inner, { recursive: true })
  writeFileSync(join(outer, 'CLAUDE.md'), '# the enclosing checkout\n')
  writeFileSync(join(inner, 'CLAUDE.md'), '# the worktree\n')
  // Exactly what `git worktree add` writes: a file, not a directory.
  writeFileSync(join(inner, '.git'), `gitdir: ${join(outer, '.git', 'worktrees', 'feature')}\n`)
  const home = join(dir, 'home', '.claude')
  mkdirSync(home, { recursive: true })

  const got = walkCandidates(inner, home, inner).map((c) => c.path)
  expect(got).toContain(join(inner, 'CLAUDE.md'))
  expect(got).not.toContain(join(outer, 'CLAUDE.md'))
})

/**
 * In a normal checkout Claude Code does read the folders above the git root.
 * Observed live on 2026-12-24 (2.1.358). Stopping there left a parent's
 * CLAUDE.md unpredicted and had it reported FOREIGN.
 */
test('climbs above the root of a normal checkout, parent first', () => {
  const { dir, repo, home, cwd } = tree()
  writeFileSync(join(dir, 'CLAUDE.md'), '')
  writeFileSync(join(dir, 'CLAUDE.local.md'), '')
  const got = walkCandidates(cwd, home, repo).map((c) => c.path)
  expect(got).toContain(join(dir, 'CLAUDE.local.md'))
  expect(got.indexOf(join(dir, 'CLAUDE.md'))).toBeGreaterThanOrEqual(0)
  expect(got.indexOf(join(dir, 'CLAUDE.md'))).toBeLessThan(got.indexOf(join(repo, 'CLAUDE.md')))
})

test('the chain never includes the filesystem root', () => {
  const { repo, cwd } = tree()
  expect(ancestorChain(cwd, repo)).not.toContain('/')
  expect(ancestorChain(cwd, repo).at(-1)).toBe(cwd)
})
