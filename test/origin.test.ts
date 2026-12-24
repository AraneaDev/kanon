import { expect, test } from 'bun:test'
import { mkdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { classify, hasDependencySegment, isOwnAncestorFile, managedPath, ownImports, sessionRoot } from '../src/origin'
import { tmp } from './tmp'

function tree(): string {
  const dir = tmp('kanon-o-')
  mkdirSync(join(dir, 'repo', '.git'), { recursive: true })
  mkdirSync(join(dir, 'repo', 'src'), { recursive: true })
  mkdirSync(join(dir, 'repo', 'node_modules', 'pkg'), { recursive: true })
  mkdirSync(join(dir, 'repo', 'vendor', 'thing'), { recursive: true })
  writeFileSync(join(dir, 'repo', 'CLAUDE.md'), '')
  return dir
}

test('session root is the git root containing cwd', () => {
  const dir = tree()
  expect(sessionRoot(join(dir, 'repo', 'src'))).toBe(join(dir, 'repo'))
})

test('session root falls back to cwd outside a repository', () => {
  const dir = tmp('kanon-o-')
  expect(sessionRoot(dir)).toBe(dir)
})

test('a file under the home config directory is user scope', () => {
  const home = '/home/x/.claude'
  expect(classify('/home/x/.claude/rules/style.md', '/repo', home)).toBe('user')
})

test('a file inside node_modules is foreign', () => {
  const dir = tree()
  const root = join(dir, 'repo')
  expect(classify(join(root, 'node_modules', 'pkg', 'CLAUDE.md'), root, '/home/x/.claude')).toBe('foreign')
})

test('a file inside vendor is foreign', () => {
  const dir = tree()
  const root = join(dir, 'repo')
  expect(classify(join(root, 'vendor', 'thing', 'CLAUDE.md'), root, '/home/x/.claude')).toBe('foreign')
})

test('a file outside both the root and the home config is foreign', () => {
  expect(classify('/elsewhere/CLAUDE.md', '/repo', '/home/x/.claude')).toBe('foreign')
})

test('CLAUDE.local.md inside the root is local', () => {
  expect(classify('/repo/CLAUDE.local.md', '/repo', '/home/x/.claude')).toBe('local')
})

test('an ordinary file inside the root is project', () => {
  expect(classify('/repo/CLAUDE.md', '/repo', '/home/x/.claude')).toBe('project')
})

test('foreign wins over local, so a vendored CLAUDE.local.md is foreign', () => {
  expect(classify('/repo/vendor/a/CLAUDE.local.md', '/repo', '/home/x/.claude')).toBe('foreign')
})

test('sessionRoot resolves the root through symlinks', () => {
  // macOS reaches /tmp and /var through symlinks into /private, so a session
  // started there produced a root that none of its own files appeared to sit
  // under, and every project file was classified foreign. Both sides of that
  // comparison have to be real paths.
  const dir = tmp('kanon-sym-')
  const real = join(dir, 'real')
  mkdirSync(join(real, 'repo', '.git'), { recursive: true })
  const link = join(dir, 'link')
  symlinkSync(real, link)

  const viaLink = sessionRoot(join(link, 'repo'))
  const viaReal = sessionRoot(join(real, 'repo'))
  expect(viaLink).toBe(viaReal)
  expect(viaLink).not.toContain('link')
})

test('a project file reached through a symlink is project, never foreign', () => {
  const dir = tmp('kanon-sym-')
  const real = join(dir, 'real')
  mkdirSync(join(real, 'repo', '.git'), { recursive: true })
  writeFileSync(join(real, 'repo', 'CLAUDE.md'), '# Project\n')
  const link = join(dir, 'link')
  symlinkSync(real, link)

  const root = sessionRoot(join(link, 'repo'))
  expect(classify(join(link, 'repo', 'CLAUDE.md'), root, '/home/x/.claude')).toBe('project')
})

/**
 * `sessionRoot` is handed a cwd it did not choose, and a cwd that no longer
 * exists must not take the CLI down with it: realpath failing falls back to
 * the path as given, and the ancestor walk carries on from there.
 */
test('sessionRoot falls back to the path as given when it cannot be resolved', () => {
  const gone = join(tmp('kanon-o-'), 'never-created')
  expect(sessionRoot(gone)).toBe(gone)
})

test('the managed policy path is the platform one', () => {
  expect(managedPath('linux')).toBe('/etc/claude-code/CLAUDE.md')
  expect(managedPath('darwin')).toBe('/Library/Application Support/ClaudeCode/CLAUDE.md')
  expect(managedPath('win32')).toBe('C:\\Program Files\\ClaudeCode\\CLAUDE.md')
})

/**
 * A platform Kanon has no entry for gets the Linux path rather than
 * `undefined`, which `classify` would otherwise compare against every loaded
 * path and call a match for nothing at all.
 */
test('an unknown platform falls back to the linux managed path rather than undefined', () => {
  expect(managedPath('freebsd')).toBe(managedPath('linux'))
})

test('a dependency directory below the root is a dependency segment', () => {
  expect(hasDependencySegment('/repo/node_modules/pkg/CLAUDE.md', '/repo')).toBe(true)
})

/**
 * Only the part of the path below the root is inspected, and this is why. A
 * project checked out at /srv/vendor/app is not its own dependency: matching
 * on the whole path would call every file in it FOREIGN, which is the worst
 * output this tool has.
 */
test('a dependency-named directory above the root does not make the project foreign', () => {
  expect(hasDependencySegment('/srv/vendor/app/CLAUDE.md', '/srv/vendor/app')).toBe(false)
  expect(classify('/srv/vendor/app/CLAUDE.md', '/srv/vendor/app', '/home/x/.claude')).toBe('project')
})

/** A path outside the root entirely is inspected whole, since none of it is the project's. */
test('a dependency segment is still recognised in a path outside the root', () => {
  expect(hasDependencySegment('/elsewhere/vendor/p/CLAUDE.md', '/repo')).toBe(true)
})

/**
 * A file can be reported loaded and then removed before the report is built.
 * Classifying the path as given is the honest answer there; throwing would
 * lose every other row in the report along with it.
 */
test('a loaded path that no longer exists is still classified rather than throwing', () => {
  const dir = tmp('kanon-o-')
  expect(classify(join(dir, 'gone', 'CLAUDE.md'), dir, '/home/x/.claude')).toBe('project')
})

/**
 * A config dir kept in a dotfiles repository and linked into place. The
 * loaded path is realpathed, so comparing it with the unresolved config dir
 * called the user's own CLAUDE.md FOREIGN, the worst output Kanon has.
 */
test('a file under a symlinked config dir is user scope', () => {
  const dir = tree()
  const real = join(dir, 'dotfiles', 'claude')
  mkdirSync(real, { recursive: true })
  writeFileSync(join(real, 'CLAUDE.md'), '')
  symlinkSync(real, join(dir, 'home-claude'))
  expect(classify(join(dir, 'home-claude', 'CLAUDE.md'), join(dir, 'repo'), join(dir, 'home-claude'))).toBe('user')
})

test('a CLAUDE.md symlinked into another directory is user scope', () => {
  const dir = tree()
  mkdirSync(join(dir, 'dotfiles'), { recursive: true })
  mkdirSync(join(dir, 'home-claude'), { recursive: true })
  writeFileSync(join(dir, 'dotfiles', 'CLAUDE.md'), '')
  symlinkSync(join(dir, 'dotfiles', 'CLAUDE.md'), join(dir, 'home-claude', 'CLAUDE.md'))
  expect(classify(join(dir, 'home-claude', 'CLAUDE.md'), join(dir, 'repo'), join(dir, 'home-claude'))).toBe('user')
})

test('an auto-memory MEMORY.md under a symlinked config dir, named by its real path, is user scope', () => {
  const dir = tree()
  const real = join(dir, 'dotfiles', 'claude')
  mkdirSync(join(real, 'projects', '-home-user-repo', 'memory'), { recursive: true })
  const memory = join(real, 'projects', '-home-user-repo', 'memory', 'MEMORY.md')
  writeFileSync(memory, '')
  symlinkSync(real, join(dir, 'home-claude'))
  expect(classify(memory, join(dir, 'repo'), join(dir, 'home-claude'))).toBe('user')
})

/** The folders above a checkout are read too, so the user's own files there are not foreign. */
function parent() {
  const dir = tree()
  const repo = join(dir, 'repo')
  mkdirSync(join(dir, '.claude', 'rules', 'deep'), { recursive: true })
  mkdirSync(join(dir, 'sibling'), { recursive: true })
  for (const f of ['CLAUDE.md', 'CLAUDE.local.md', 'AGENTS.md', 'notes.md', '.claude/CLAUDE.md', '.claude/rules/deep/r.md', 'sibling/CLAUDE.md']) writeFileSync(join(dir, f), '')
  return { dir, repo, home: join(dir, 'home', '.claude') }
}

test('instruction files in a folder above the root are the project\'s own', () => {
  const { dir, repo, home } = parent()
  for (const f of ['CLAUDE.md', 'AGENTS.md', '.claude/CLAUDE.md', '.claude/rules/deep/r.md']) expect([f, classify(join(dir, f), repo, home)]).toEqual([f, 'project'])
  expect(classify(join(dir, 'CLAUDE.local.md'), repo, home)).toBe('local')
})

test('anything else outside the root stays foreign', () => {
  const { dir, repo, home } = parent()
  expect(classify(join(dir, 'notes.md'), repo, home)).toBe('foreign')
  expect(classify(join(dir, 'sibling', 'CLAUDE.md'), repo, home)).toBe('foreign')
})

test('a parent folder\'s file linked in from elsewhere is judged by where it is linked', () => {
  const { dir, repo, home } = parent()
  rmSync(join(dir, 'CLAUDE.md'))
  symlinkSync(join(dir, 'sibling', 'CLAUDE.md'), join(dir, 'CLAUDE.md'))
  expect(classify(join(dir, 'CLAUDE.md'), repo, home)).toBe('project')
})

/** A shared parent folder is where someone else could put instructions for you. */
test('a parent folder\'s file owned by another user is foreign', () => {
  const { dir, repo } = parent()
  const uid = statSync(join(dir, 'CLAUDE.md')).uid
  expect(isOwnAncestorFile(join(dir, 'CLAUDE.md'), repo, uid)).toBe(true)
  expect(isOwnAncestorFile(join(dir, 'CLAUDE.md'), repo, uid + 1)).toBe(false)
})

test('a file that is gone is not vouched for', () => {
  const { dir, repo } = parent()
  rmSync(join(dir, 'CLAUDE.md'))
  expect(isOwnAncestorFile(join(dir, 'CLAUDE.md'), repo)).toBe(false)
})

test('the checkout around a linked worktree stays foreign, a submodule\'s does not', () => {
  const { dir, repo } = parent()
  rmSync(join(repo, '.git'), { recursive: true })
  writeFileSync(join(repo, '.git'), `gitdir: ${dir}/.git/worktrees/x\n`)
  expect(isOwnAncestorFile(join(dir, 'CLAUDE.md'), repo)).toBe(false)
  writeFileSync(join(repo, '.git'), 'gitdir: ../.git/modules/repo\n')
  expect(isOwnAncestorFile(join(dir, 'CLAUDE.md'), repo)).toBe(true)
})

/** The importer vouches, through any number of hops, but never for someone else's file or a dependency's. */
test('only an import that starts at the user\'s own parent file is vouched for', () => {
  const { dir, repo, home } = parent()
  const [style, deep, dep] = [join(dir, 'notes.md'), join(dir, 'sibling', 'CLAUDE.md'), join(dir, 'node_modules', 'x', 'r.md')]
  mkdirSync(join(dir, 'node_modules', 'x'), { recursive: true })
  writeFileSync(dep, '')
  const by = new Map([[style, join(dir, 'CLAUDE.md')], [deep, style], [dep, style]])
  const own = ownImports(by, repo)
  expect([style, deep, dep].map((p) => classify(p, repo, home, own))).toEqual(['project', 'project', 'foreign'])
  expect(ownImports(by, repo, statSync(style).uid + 1).size).toBe(0)
  expect(classify(style, repo, home, ownImports(new Map([[style, join(repo, 'CLAUDE.md')]]), repo))).toBe('foreign')
  expect(ownImports(new Map([[style, deep], [deep, style]]), repo).size).toBe(0)
})
