import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { isLinkedWorktree, managedPath } from '../origin'
import type { Candidate } from '../types'

const PROJECT_FILES = ['CLAUDE.md', 'CLAUDE.local.md']

/**
 * The folders whose instruction files load at launch, broadest first: every
 * ancestor of cwd and cwd itself, never the filesystem root.
 *
 * The git root is not a boundary. Claude Code reads the folders above it too
 * (observed live on 2026-12-24, 2.1.358), and stopping there reported a
 * parent folder's own CLAUDE.md as FOREIGN. A linked worktree is the
 * exception: Claude Code does not load the enclosing checkout's CLAUDE.md
 * from inside one (confirmed from a live log, 2026-09-07), and climbing out
 * of it reported that file `missing` in every clean worktree session.
 */
export function ancestorChain(cwd: string, root?: string): string[] {
  const stop = root !== undefined && isLinkedWorktree(root) ? resolve(root) : null
  const chain: string[] = []
  let dir = resolve(cwd)
  for (;;) {
    const up = dirname(dir)
    if (up === dir && chain.length > 0) break
    chain.unshift(dir)
    if (dir === stop || up === dir) break
    dir = up
  }
  return chain
}

/**
 * Candidates from the fixed scopes: the managed policy file, the user scope,
 * and every directory on the ancestor chain. Ordered as Claude Code loads
 * them, broadest first.
 */
export function walkCandidates(cwd: string, homeConfig: string, root?: string): Candidate[] {
  const out: Candidate[] = []
  const seen = new Set<string>()

  const push = (path: string, rule: string): void => {
    const p = resolve(path)
    if (seen.has(p) || !existsSync(p)) return
    seen.add(p)
    out.push({ path: p, label: 'launch', rule })
  }

  push(managedPath(), 'managed-policy')
  push(join(homeConfig, 'CLAUDE.md'), 'user-scope')

  for (const d of ancestorChain(cwd, root)) {
    for (const name of PROJECT_FILES) push(join(d, name), 'ancestor-walk')
    push(join(d, '.claude', 'CLAUDE.md'), 'ancestor-walk')
    // AGENTS.md is a fallback, not a peer. Observed with `claude -p` on
    // 2026-10-24: a directory holding both files loaded CLAUDE.md alone, and
    // one holding only AGENTS.md loaded AGENTS.md as `Project`. Predicting it
    // beside a CLAUDE.md would report it missing in every clean session.
    // Only the bare `CLAUDE.md` case was observed, so a `.claude/CLAUDE.md`
    // is treated as suppressing it too: an unpredicted load costs a note in
    // modelDisagrees, a wrong prediction costs a false missing.
    if (!existsSync(join(d, 'CLAUDE.md')) && !existsSync(join(d, '.claude', 'CLAUDE.md'))) {
      push(join(d, 'AGENTS.md'), 'ancestor-walk')
    }
  }

  return out
}
