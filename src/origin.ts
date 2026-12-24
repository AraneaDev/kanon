import { existsSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve, sep } from 'node:path'
import { realPath } from './paths'
import { DEPENDENCY_SEGMENTS, type Origin } from './types'

const MANAGED = {
  linux: '/etc/claude-code/CLAUDE.md',
  darwin: '/Library/Application Support/ClaudeCode/CLAUDE.md',
  win32: 'C:\\Program Files\\ClaudeCode\\CLAUDE.md',
} as const

export function managedPath(platform: string = process.platform): string {
  return MANAGED[platform as keyof typeof MANAGED] ?? MANAGED.linux
}

/**
 * The git repository root containing cwd, or cwd when it is not in a repo.
 *
 * The result is resolved through realpath, because `classify` realpaths the
 * file paths it is handed and the two have to be comparable. On macOS `/tmp`
 * and `/var` are symlinks into `/private`, so a session started through one of
 * them would otherwise produce a root that none of its own files appear to sit
 * under, and every file in the project would be classified `foreign`. A false
 * FOREIGN alarm is the worst output this tool has, so the two sides are made
 * consistent here rather than at each call site.
 */
export function sessionRoot(cwd: string): string {
  const start = realPath(resolve(cwd))
  let dir = start
  for (;;) {
    if (existsSync(join(dir, '.git'))) return dir
    const up = dirname(dir)
    if (up === dir) break
    dir = up
  }
  return start
}

/**
 * True when `root` is a linked worktree. A submodule carries a `.git` file
 * as well, but its gitdir lies under `modules/`, not `worktrees/`.
 */
export function isLinkedWorktree(root: string): boolean {
  try {
    return /^gitdir:.*[\\/]worktrees[\\/]/m.test(readFileSync(join(root, '.git'), 'utf8'))
  } catch {
    // A directory, as in a normal checkout, or no `.git` at all.
    return false
  }
}

function isUnder(path: string, parent: string): boolean {
  const p = resolve(path)
  const q = resolve(parent)
  return p === q || p.startsWith(q.endsWith(sep) ? q : q + sep)
}

/**
 * True when `path` runs through a dependency directory (`node_modules`,
 * `vendor`, and the like) relative to `root`. Exported so callers outside
 * origin classification -- report.ts's modelDisagrees check, in particular
 * -- can tell "expected to be unenumerated" apart from a genuine miss by
 * the candidate model, without duplicating this walk.
 */
export function hasDependencySegment(path: string, root: string): boolean {
  const rel = isUnder(path, root) ? path.slice(root.length) : path
  return rel.split(sep).some((seg) => DEPENDENCY_SEGMENTS.includes(seg))
}

/**
 * True for an instruction file in a folder above the root, which Claude Code
 * loads like the project's own (see `ancestorChain`).
 *
 * Only when the current user owns it. A shared parent folder is where someone
 * else could leave instructions for every checkout below it, and that is
 * exactly what the FOREIGN alarm is for. Where the platform has no uid there
 * is nothing to compare, so the file counts as the user's.
 */
export function isOwnAncestorFile(path: string, root: string, uid: number | undefined = process.getuid?.()): boolean {
  if (isLinkedWorktree(root)) return false
  // The folder resolved, the name kept: a file linked in from a dotfiles
  // repository still sits on the chain by the place it is linked from.
  const given = resolve(path)
  const p = join(realPath(dirname(given)), basename(given))
  const at = p.split(sep)
  const dot = at.lastIndexOf('.claude')
  const inDot = dot === -1 ? null : at.slice(dot + 1)
  const isInstructions =
    inDot === null
      ? ['CLAUDE.md', 'CLAUDE.local.md', 'AGENTS.md'].includes(basename(p))
      : (inDot.length === 1 && inDot[0] === 'CLAUDE.md') || (inDot[0] === 'rules' && p.endsWith('.md'))
  const folder = dot === -1 ? dirname(p) : at.slice(0, dot).join(sep)
  if (!isInstructions || folder === '' || folder === root || !isUnder(root, folder)) return false
  try {
    return uid === undefined || statSync(p).uid === uid
  } catch {
    return false
  }
}

const NONE: ReadonlySet<string> = new Set()

/**
 * The real paths of the imports that start at one of the user's own files
 * above the root. Such a file loads like the project's own, so what it pulls
 * in with `@path` is theirs too, and calling it FOREIGN would accuse them at
 * every start. Ownership is checked on the import itself as well: a file
 * someone else can write stays FOREIGN whoever points at it.
 */
export function ownImports(importedBy: ReadonlyMap<string, string>, root: string, uid: number | undefined = process.getuid?.()): ReadonlySet<string> {
  const own = new Set<string>()
  for (const [path, first] of importedBy) {
    const seen = new Set<string>()
    let from: string | undefined = first
    while (from !== undefined && !seen.has(from) && !isOwnAncestorFile(from, root, uid)) {
      seen.add(from)
      from = importedBy.get(from)
    }
    if (from === undefined || seen.has(from)) continue
    try {
      if (uid === undefined || statSync(path).uid === uid) own.add(realPath(resolve(path)))
    } catch {
      // Gone since it was found: nobody vouches for it.
    }
  }
  return own
}

/**
 * Exactly one origin per file, first match wins. Reaching a file through an
 * import is not an origin; it is recorded separately as viaImport. `own` is
 * the one exception, see `ownImports`.
 */
export function classify(path: string, root: string, homeConfig: string, own: ReadonlySet<string> = NONE): Origin {
  // The shared resolver, not a local one: every path comparison in this
  // codebase has to resolve both sides the same way, and a second copy is how
  // two of them drift apart. It falls back to the path as given, which is what
  // a file reported loaded and then removed needs.
  const p = realPath(resolve(path))

  if (p === managedPath()) return 'managed'
  // Both sides resolved, and both unresolved. A config dir linked in from a
  // dotfiles repository puts the realpathed file outside the config dir as
  // spelled, and a CLAUDE.md linked from elsewhere puts its realpath outside
  // the config dir however it is spelled: either way the user's own file
  // read as FOREIGN. The unresolved pair covers the second, the resolved
  // pair the first and an auto-memory file Claude Code names by real path.
  const home = resolve(homeConfig)
  const given = resolve(path)
  if (isUnder(p, home) || isUnder(p, realPath(home)) || isUnder(given, home) || isUnder(given, realPath(home))) return 'user'
  if (hasDependencySegment(p, root)) return 'foreign'
  if (!isUnder(p, root) && !isOwnAncestorFile(given, root) && !own.has(p)) return 'foreign'
  if (basename(given) === 'CLAUDE.local.md') return 'local'
  return 'project'
}
