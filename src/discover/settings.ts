import { readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { managedPath } from '../origin'

export type Settings = Record<string, unknown>

/** Which project instruction files Claude Code reads: the `/config` setting "Project instructions". */
export type InstructionFiles = 'claude-md-or-agents-md' | 'claude-md-and-agents-md' | 'claude-md' | 'managed-only'

const INSTRUCTION_FILES: readonly string[] = ['claude-md-or-agents-md', 'claude-md-and-agents-md', 'claude-md', 'managed-only']

const isObject = (v: unknown): v is Settings => typeof v === 'object' && v !== null && !Array.isArray(v)

/** A missing or malformed settings file is null: it contributes nothing, and must never cost the report. */
function read(path: string): Settings | null {
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'))
    return isObject(parsed) ? parsed : null
  } catch {
    return null
  }
}

/**
 * The organisation's settings, beside the managed CLAUDE.md:
 * `managed-settings.json`, then `managed-settings.d/*.json` in name order.
 * `dir` is a parameter so that no test depends on the machine's /etc.
 */
export function managedSettings(dir: string = dirname(managedPath())): Settings[] {
  let extra: string[] = []
  try {
    extra = readdirSync(join(dir, 'managed-settings.d')).filter((n) => n.endsWith('.json') && !n.startsWith('.')).sort()
  } catch {
    // No such folder, which is the usual case.
  }
  return [join(dir, 'managed-settings.json'), ...extra.map((n) => join(dir, 'managed-settings.d', n))]
    .map(read)
    .filter((s): s is Settings => s !== null)
}

/** Every settings layer, broadest first and managed last, so the last one to set a value wins. */
export function settingsLayers(root: string, homeConfig: string, managedDir?: string): Settings[] {
  return [
    ...[join(homeConfig, 'settings.json'), join(root, '.claude', 'settings.json'), join(root, '.claude', 'settings.local.json')]
      .map(read)
      .filter((s): s is Settings => s !== null),
    ...managedSettings(managedDir),
  ]
}

/** A value Kanon does not know is no value, so one added later falls back to the default. */
export function instructionFiles(root: string, homeConfig: string, managedDir?: string): InstructionFiles {
  let mode: InstructionFiles = 'claude-md-or-agents-md'
  for (const s of settingsLayers(root, homeConfig, managedDir)) {
    const plugin = isObject(s.pluginConfigs) ? s.pluginConfigs['cc-plugin-agents-md@builtin'] : null
    const options = isObject(plugin) ? plugin.options : null
    const value = isObject(options) ? options.instructionFiles : null
    if (typeof value === 'string' && INSTRUCTION_FILES.includes(value)) mode = value as InstructionFiles
  }
  return mode
}

/** Instructions an organisation set as text, with no file behind them. Only managed settings may. */
export function hasManagedText(managedDir?: string): boolean {
  return managedSettings(managedDir).some((s) => typeof s.claudeMd === 'string' && s.claudeMd.trim() !== '')
}

/** The memory folder a setting names, or null for the default one beside the transcript. */
export function autoMemoryDirectory(root: string, homeConfig: string, managedDir?: string): string | null {
  let dir: string | null = null
  for (const { autoMemoryDirectory: value } of settingsLayers(root, homeConfig, managedDir)) {
    if (typeof value !== 'string') continue
    if (value.startsWith('~/')) dir = join(homedir(), value.slice(2))
    else if (isAbsolute(value)) dir = resolve(value)
  }
  return dir
}
