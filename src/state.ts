import { existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { writeAtomic } from './atomic'
import { SNAPSHOT_VERSION, type Snapshot } from './drift'
import { JUDGE } from './stale'
import type { Ack, Steered } from './steering'

/**
 * Everything here is a flat regular file directly under `state/`.
 *
 * prune() skips anything that is not a regular file and never recurses, so
 * a subdirectory under state/ would be invisible to housekeeping and would
 * grow without limit. A root contains path separators and cannot itself be
 * a filename, so it is reduced to a digest and stored inside the file too,
 * which keeps `~/.kanon/state/` debuggable by hand.
 */
function stateDir(kanonHome: string): string {
  return join(kanonHome, 'state')
}

function rootKey(root: string): string {
  return new Bun.CryptoHasher('sha256').update(root).digest('hex').slice(0, 16)
}

export function snapshotPath(kanonHome: string, root: string): string {
  return join(stateDir(kanonHome), `${rootKey(root)}.json`)
}

export function watermarkPath(kanonHome: string, session: string): string {
  return join(stateDir(kanonHome), `${session}.turn`)
}

/**
 * The last committed snapshot for a root, or null when there is no usable
 * baseline. Every failure -- absent, unreadable, malformed, or a version
 * this code does not recognise -- returns null, because "I have nothing to
 * compare against" is the honest answer to all four and the alternative is
 * announcing that the user's entire canon has changed.
 */
export function readSnapshot(kanonHome: string, root: string): Snapshot | null {
  let text: string
  try {
    text = readFileSync(snapshotPath(kanonHome, root), 'utf8')
  } catch {
    return null
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object') return null
  const snap = parsed as Snapshot
  if (snap.v !== SNAPSHOT_VERSION || !Array.isArray(snap.files)) return null
  return snap
}

/**
 * Commit a snapshot, unless it is empty.
 *
 * A snapshot with no files is a session that recorded nothing, which is an
 * unobserved session rather than an empty canon. Writing it would make every
 * file in the next session read as `appeared`, turning a missed recording
 * into a screenful of false drift.
 *
 * Two sessions open in one repository both commit when they end, and the
 * later writer wins. That is accepted rather than locked against: the
 * snapshot describes the canon, not a session, and two sessions in one
 * repository are looking at the same canon.
 */
export function writeSnapshot(kanonHome: string, snap: Snapshot): void {
  if (snap.files.length === 0) return
  mkdirSync(stateDir(kanonHome), { recursive: true })
  writeAtomic(snapshotPath(kanonHome, snap.root), `${JSON.stringify(snap)}\n`)
}

/** Lines of the session log already examined for notices; 0 when unknown. */
export function readWatermark(kanonHome: string, session: string): number {
  const path = watermarkPath(kanonHome, session)
  if (!existsSync(path)) return 0
  try {
    const n = Number.parseInt(readFileSync(path, 'utf8').trim(), 10)
    return Number.isFinite(n) && n >= 0 ? n : 0
  } catch {
    return 0
  }
}

export function writeWatermark(kanonHome: string, session: string, lines: number): void {
  mkdirSync(stateDir(kanonHome), { recursive: true })
  writeAtomic(watermarkPath(kanonHome, session), `${lines}\n`)
}

/**
 * The start card's handover. The mod draws the user's start message where it
 * can, and the brief prints it where it cannot; neither sees the other. So
 * the mod claims the start before the hooks run, by an empty file. A brief
 * that finds a fresh claim keeps quiet to the user and puts the card's data
 * in the file, and the mod takes it from there.
 *
 * The age limit is what keeps an alarm from getting lost: a mod that died
 * after claiming must not silence a later start.
 */
const CLAIM_MS = 30_000

function cardPath(kanonHome: string, session: string): string | null {
  return /^[\w-]+$/.test(session) ? join(stateDir(kanonHome), `${session}.card`) : null
}

export function claimCard(kanonHome: string, session: string): void {
  const path = cardPath(kanonHome, session)
  if (path === null) return
  mkdirSync(stateDir(kanonHome), { recursive: true })
  writeAtomic(path, '')
}

/** Leave the card's data for the mod. False when nobody claimed it, and the caller must speak. */
export function fillCard(kanonHome: string, session: string, data: string, now = Date.now()): boolean {
  const path = cardPath(kanonHome, session)
  if (path === null) return false
  try {
    const st = statSync(path)
    if (st.size > 0 || now - st.mtimeMs > CLAIM_MS) return false
    writeAtomic(path, data)
    return true
  } catch {
    return false
  }
}

/** The card's data, once: the file is gone afterwards. Null when there is none. */
export function takeCard(kanonHome: string, session: string): string | null {
  const path = cardPath(kanonHome, session)
  if (path === null) return null
  try {
    const data = readFileSync(path, 'utf8')
    rmSync(path, { force: true })
    return data === '' ? null : data
  } catch {
    return null
  }
}

export function steeringPath(kanonHome: string, root: string): string {
  return join(stateDir(kanonHome), `${rootKey(root)}.steer.json`)
}

export function ackPath(kanonHome: string, root: string): string {
  return join(stateDir(kanonHome), `${rootKey(root)}.ack.json`)
}

export function warnedPath(kanonHome: string, session: string): string {
  return join(stateDir(kanonHome), `${session}.warned`)
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const isDigest = (v: unknown): v is string | null => v === null || typeof v === 'string'

/**
 * Entry guards for the cached lists. One bad entry is dropped rather than
 * failing the file: the hooks consume these fields without checking, and a
 * `null` reaching them would throw inside a session.
 */
function isSteered(v: unknown): v is Steered {
  if (!isObj(v)) return false
  const { path, kind, origin, digest, verdict, acknowledged } = v
  const verdictOk =
    verdict === null ||
    (isObj(verdict) && (verdict.level === 'gone' || verdict.level === 'may-be-stale') && typeof verdict.evidence === 'string')
  return (
    typeof path === 'string' &&
    (kind === 'instruction' || kind === 'memory') &&
    typeof origin === 'string' &&
    isDigest(digest) &&
    verdictOk &&
    typeof acknowledged === 'boolean'
  )
}

function isAck(v: unknown): v is Ack {
  if (!isObj(v)) return false
  const { path, digest, named, t } = v
  return typeof path === 'string' && isDigest(digest) && isObj(named) && Object.values(named).every(isDigest) && typeof t === 'string'
}

const STEERING_VERSION = 1
const ACK_VERSION = 1
const WARNED_VERSION = 1

/** A JSON object from a state file, or null for absent, unreadable or malformed. */
function readObject(path: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'))
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function write(kanonHome: string, path: string, value: unknown): void {
  mkdirSync(stateDir(kanonHome), { recursive: true })
  writeAtomic(path, `${JSON.stringify(value)}\n`)
}

/**
 * The steering model the session-start hook computed for a root, or null
 * when there is none to trust. The hot-path hooks only ever read this, so a
 * bad cache must read as "not computed", never as "nothing steers you".
 * The stored root guards against a digest collision handing one checkout
 * another's verdicts, and the `judge` stamp against verdicts from code that
 * no longer judges the same way: a cache without one, or with another, is
 * not this build's answer and reads as absent.
 */
export function readSteering(kanonHome: string, root: string): Steered[] | null {
  const o = readObject(steeringPath(kanonHome, root))
  if (!o || o.v !== STEERING_VERSION || o.root !== root || o.judge !== JUDGE || !Array.isArray(o.items)) return null
  return o.items.filter(isSteered)
}

export function writeSteering(kanonHome: string, root: string, items: Steered[]): void {
  write(kanonHome, steeringPath(kanonHome, root), { v: STEERING_VERSION, root, judge: JUDGE, t: new Date().toISOString(), items })
}

/**
 * Acknowledgements for a root; none when the file is absent or unreadable.
 * Losing them makes waved-off flags speak again, which is the safe failure.
 */
export function readAcks(kanonHome: string, root: string): Ack[] {
  const o = readObject(ackPath(kanonHome, root))
  if (!o || o.v !== ACK_VERSION || o.root !== root || !Array.isArray(o.acks)) return []
  return o.acks.filter(isAck)
}

export function writeAcks(kanonHome: string, root: string, acks: Ack[]): void {
  write(kanonHome, ackPath(kanonHome, root), { v: ACK_VERSION, root, acks })
}

export interface Warned {
  /** The compaction epoch the paths were warned in. */
  epoch: number
  paths: string[]
}

/**
 * What this session has already been warned about, and in which epoch.
 * Unreadable reads as epoch 0 with nothing warned: a repeated warning is
 * the safe failure, a lost one is not.
 */
export function readWarned(kanonHome: string, session: string): Warned {
  const o = readObject(warnedPath(kanonHome, session))
  const empty: Warned = { epoch: 0, paths: [] }
  if (!o || o.v !== WARNED_VERSION) return empty
  const { epoch, paths } = o
  if (typeof epoch !== 'number' || !Number.isInteger(epoch) || epoch < 0) return empty
  if (!Array.isArray(paths) || !paths.every((p) => typeof p === 'string')) return empty
  return { epoch, paths }
}

export function writeWarned(kanonHome: string, session: string, warned: Warned): void {
  write(kanonHome, warnedPath(kanonHome, session), { v: WARNED_VERSION, ...warned })
}
