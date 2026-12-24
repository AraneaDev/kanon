import { EMPTY_INVENTORIED } from './inventory'
import { existsSync } from 'node:fs'
import { resolve, sep } from 'node:path'

import { diff, digest, type Drift, type SnapshotEntry } from './drift'
import { classify, hasDependencySegment, ownImports } from './origin'
import { realPath } from './paths'
import {
  CLAIMED_ORIGINS,
  RULESET,
  type Candidate,
  type Classified,
  type ConfigEvent,
  type Event,
  type Origin,
  type OriginDisagreement,
  type Report,
  type Skipped,
} from './types'

/**
 * Run a git plumbing query and turn its exit code into a tri-state answer.
 * Exit 0/1 are git's documented "yes/no" for both check-ignore and
 * ls-files --error-unmatch. Anything else (128 for "not a git repository",
 * a missing git binary, root not existing, ...) is genuinely unknown, not a
 * confident "no" -- these flags are advisory, so an error must not be
 * reported as a definite answer.
 */
function gitStatus(path: string, root: string, args: string[]): boolean | null {
  let exitCode: number
  try {
    const proc = Bun.spawnSync(['git', '-C', root, ...args, path], { stdout: 'ignore', stderr: 'ignore' })
    exitCode = proc.exitCode
  } catch {
    return null
  }
  if (exitCode === 0) return true
  if (exitCode === 1) return false
  return null
}

function gitFlags(path: string, root: string): { gitIgnored: boolean | null; gitTracked: boolean | null } {
  return {
    gitIgnored: gitStatus(path, root, ['check-ignore', '-q']),
    gitTracked: gitStatus(path, root, ['ls-files', '--error-unmatch']),
  }
}

/**
 * Reconcile Kanon's inferred origin with Claude Code's stated `memory_type`.
 *
 * Claude Code is stating a fact about a file it just loaded; Kanon is
 * inferring one from the path. So where the claim is recognised and cannot
 * be reconciled with the inference, the claim wins the reported origin and
 * the disagreement is recorded. Two cases deliberately stay silent: an
 * unrecognised or absent claim (no evidence, not counter-evidence), and a
 * claim that merely names a broader scope than Kanon did.
 *
 * The claim only *overrides* when it names exactly one origin. A claim like
 * `Project`, which spans three, identifies that Kanon is wrong without
 * saying which of the three is right, and guessing there would trade a known
 * wrong answer for an unknown one.
 */
function reconcile(
  path: string,
  inferred: Origin,
  claimed: string | undefined,
  out: OriginDisagreement[],
): Origin {
  if (claimed === undefined) return inferred
  const compatible = CLAIMED_ORIGINS[claimed]
  if (compatible === undefined || compatible.includes(inferred)) return inferred

  out.push({ path, claimed, inferred })
  return compatible.length === 1 ? (compatible[0] as Origin) : inferred
}

export function buildReport(
  events: Event[],
  candidates: Candidate[],
  root: string,
  homeConfig: string,
  importedBy: Map<string, string>,
  skipped: Skipped[] = [],
  previous: SnapshotEntry[] | null = null,
  transcriptLoads: Array<{ path: string; type: string }> = [],
): Report {
  const own = ownImports(importedBy, root)
  const byPath = new Map(candidates.map((c) => [c.path, c]))

  // The same file loaded twice must appear once, keeping the first reason
  // seen; later reasons (e.g. a compact-triggered reload) are discarded.
  const loadedOrder: string[] = []
  const firstReason = new Map<string, string>()
  const claimedType = new Map<string, string>()
  // The path as it was loaded, before realpath. A ~/.claude/CLAUDE.md linked
  // in from a dotfiles repository has its realpath outside the config dir;
  // only this spelling says it is the user's, and only this spelling matches
  // the candidate discovery predicted. Losing it made the user's own file
  // FOREIGN and questioned the model besides.
  const given = new Map<string, string>()
  for (const e of events) {
    if (e.ev !== 'loaded' || e.agentId !== undefined) continue
    // Resolved through realpath so the report names the file's real location
    // and `render` can express it relative to the root, which is itself real.
    // Without this a session reached through a symlink prints every path in
    // full instead of relative to the project.
    const p = realPath(resolve(root, e.path))
    if (!firstReason.has(p)) {
      firstReason.set(p, e.reason)
      given.set(p, resolve(root, e.path))
      loadedOrder.push(p)
    }
    // The claim is captured independently of the reason, and deliberately
    // not inside the block above. A file commonly loads more than once (a
    // compact reload is the usual second), and `memory_type` is not
    // guaranteed on any of them; tying the claim to the *first* event would
    // discard a later payload's claim whenever the first one carried none,
    // leaving the origin unchecked precisely when Claude Code did state a
    // scope. First non-null still wins, so a later contradicting claim can
    // never overwrite one already seen.
    if (e.memoryType !== null && !claimedType.has(p)) claimedType.set(p, e.memoryType)
  }

  // The transcript's `instructions` attachment names files that never fire
  // InstructionsLoaded: AGENTS.md and the auto-memory MEMORY.md among them.
  // They are observations like any event, so they count as loaded, but an
  // event wins: it was recorded as the load happened, with its real reason.
  //
  // A transcript-only load is admitted only under the root or the Claude
  // config dir. The files the transcript adds are a project's AGENTS.md and
  // the auto-memory, which live there; a genuinely foreign file fires
  // InstructionsLoaded anyway, so this backstop loses nothing. What it stops
  // is a load from another run in another root, which would otherwise read as
  // FOREIGN: the worst output this tool has.
  const realRoot = realPath(resolve(root))
  const realHome = realPath(resolve(homeConfig))
  const within = (p: string, base: string): boolean => p === base || p.startsWith(base.endsWith(sep) ? base : base + sep)
  for (const t of transcriptLoads) {
    const spelled = resolve(root, t.path)
    const p = realPath(spelled)
    const admitted = within(p, realRoot) || within(p, realHome) || within(spelled, resolve(homeConfig))
    if (!firstReason.has(p) && !admitted) continue
    if (!firstReason.has(p)) {
      firstReason.set(p, 'transcript')
      given.set(p, spelled)
      loadedOrder.push(p)
    }
    if (t.type !== '' && !claimedType.has(p)) claimedType.set(p, t.type)
  }

  const loaded: Classified[] = []
  const modelDisagrees: string[] = []
  const originDisagrees: OriginDisagreement[] = []
  for (const p of loadedOrder) {
    const candidate = byPath.get(p) ?? byPath.get(given.get(p) ?? p)
    // A path running through a dependency directory (vendor/, node_modules/,
    // ...) is never enumerated as a candidate BY DESIGN -- subdirCandidates
    // deliberately skips those directories -- so it is expected to be
    // unmodelled, not a failure of the reachability model. Only flag a miss
    // that the model actually got wrong: an unexpected path outside any
    // dependency directory, or one explicitly marked unreachable.
    //
    // Auto-memory is exempt: layer two does not model memory at all, so a
    // MEMORY.md it never predicted says nothing about how far to trust it.
    if (
      (!candidate || candidate.label === 'unreachable') &&
      !hasDependencySegment(p, root) &&
      claimedType.get(p) !== AUTO_MEMORY
    ) {
      // Kanon's candidate model was wrong about this path. That is a fault
      // in layer two, the prediction, not in layer one: origin
      // classification needs no prediction at all, so the file still gets
      // classified and still appears in `loaded`. `modelDisagrees` records
      // how much to trust `missing`/`quiet`, it does not gate what actually
      // loaded.
      modelDisagrees.push(p)
    }

    // classify() realpaths what it is given and checks both spellings.
    const inferred = classify(given.get(p) ?? p, root, homeConfig, own)
    const origin = reconcile(p, inferred, claimedType.get(p), originDisagrees)
    const isForeign = origin === 'foreign'
    loaded.push({
      path: p,
      origin,
      reason: firstReason.get(p) ?? 'unknown',
      viaImport: importedBy.get(p) ?? null,
      // gitIgnored/gitTracked are advisory and only meaningful for files
      // Kanon doesn't otherwise control the origin story of.
      ...(isForeign ? gitFlags(p, root) : { gitIgnored: null, gitTracked: null }),
    })
  }

  // What only a subagent loaded, classified the same way. It is left out of
  // everything above: it says nothing about what governs the session, nor
  // about how well the session's loads were predicted.
  const subagentLoads: Classified[] = []
  for (const e of events) {
    if (e.ev !== 'loaded' || e.agentId === undefined) continue
    const spelled = resolve(root, e.path)
    const p = realPath(spelled)
    if (firstReason.has(p) || subagentLoads.some((l) => l.path === p)) continue
    const origin = classify(spelled, root, homeConfig, own)
    subagentLoads.push({
      path: p,
      origin,
      reason: e.reason,
      viaImport: importedBy.get(p) ?? null,
      ...(origin === 'foreign' ? gitFlags(p, root) : { gitIgnored: null, gitTracked: null }),
    })
  }

  // Both spellings: a candidate is predicted unresolved, a load is stored real.
  const seen = new Set([...loadedOrder, ...given.values()])
  // Only a launch candidate that never loaded is a fault worth calling
  // missing. on-demand/path-scoped/excluded candidates are expected to stay
  // quiet unless something triggers them.
  const missing = candidates.filter((c) => c.label === 'launch' && !seen.has(c.path))
  const quiet = candidates.filter(
    (c) => (c.label === 'on-demand' || c.label === 'path-scoped' || c.label === 'excluded') && !seen.has(c.path),
  )

  const config = events.filter((e): e is ConfigEvent => e.ev === 'config')

  // Drift is computed from what actually loaded, never from candidates, so
  // it can never inherit layer two's fallibility. `existsSync` is injected
  // rather than called inside diff() so that diff stays pure.
  const autoMemory = loadedOrder.filter((p) => claimedType.get(p) === AUTO_MEMORY)
  const drift: Drift | null = previous === null ? null : diff(previous, digest(driftable(loaded, autoMemory)), existsSync)

  // What else steered the session is filled in by cli.ts, which holds the
  // transcript and the steering cache; this function stays about loads.
  return { root, ruleset: RULESET, loaded, subagentLoads, managedText: false, missing, quiet, config, modelDisagrees, originDisagrees, skipped, drift, autoMemory, steered: [], injections: [], skills: [], compactions: [], inventory: EMPTY_INVENTORIED }
}

/** Claude Code's own word for a MEMORY.md load. */
const AUTO_MEMORY = 'AutoMem'

/**
 * The loads that drift is measured on: every one but the auto-memory.
 * Claude Code rewrites MEMORY.md as it learns, so its digest would read
 * `changed` in nearly every session and bury the changes a person made. The
 * memory section and STALE still show it. Shared by the diff here and the
 * snapshot commit in cli.ts, so the two sides of the comparison never
 * disagree about what is in it. AGENTS.md arrives the same way and stays in.
 */
export function driftable(loaded: Classified[], autoMemory: string[]): Classified[] {
  const skip = new Set(autoMemory)
  return loaded.filter((c) => !skip.has(c.path))
}
