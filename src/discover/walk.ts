import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { isLinkedWorktree, managedPath } from '../origin'
import type { Candidate } from '../types'
import type { InstructionFiles } from './settings'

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
export function walkCandidates(
  cwd: string,
  homeConfig: string,
  root?: string,
  mode: InstructionFiles = 'claude-md-or-agents-md',
): Candidate[] {
  const out: Candidate[] = []
  const seen = new Set<string>()

  const push = (path: string, rule: string): void => {
    const p = resolve(path)
    if (seen.has(p) || !existsSync(p)) return
    seen.add(p)
    out.push({ path: p, label: 'launch', rule })
  }

  push(managedPath(), 'managed-policy')
  // Whether rules stay out as well under `managed-only` has not been observed.
  // They are left predicted by `discover()`, and this walk drops only its own.
  if (mode === 'managed-only') return out
  push(join(homeConfig, 'CLAUDE.md'), 'user-scope')

  const chain = ancestorChain(cwd, root)
  const own = (d: string): string[] => [...PROJECT_FILES.map((name) => join(d, name)), join(d, '.claude', 'CLAUDE.md')]

  // AGENTS.md is a fallback for the whole chain, not per folder. Checked live
  // on 2026-12-24 (2.1.358): a CLAUDE.md in the root kept `pkg/AGENTS.md` out,
  // a CLAUDE.local.md did the same, and with neither anywhere every AGENTS.md
  // on the chain loaded. The user's own ~/.claude/CLAUDE.md does not count,
  // though the chain passes it for any project under the home directory.
  const user = resolve(homeConfig, 'CLAUDE.md')
  const claimed = chain.some((d) => own(d).some((p) => resolve(p) !== user && existsSync(p)))
  const agents = mode === 'claude-md-and-agents-md' || (mode === 'claude-md-or-agents-md' && !claimed)

  for (const d of chain) {
    for (const p of own(d)) push(p, 'ancestor-walk')
    if (agents) push(join(d, 'AGENTS.md'), 'ancestor-walk')
  }

  return out
}
