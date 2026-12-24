import { managedPath } from '../origin'
import { settingsLayers } from './settings'

/** claudeMdExcludes from every settings layer, merged. Later layers append. */
export function loadExcludes(root: string, homeConfig: string, managedDir?: string): string[] {
  return settingsLayers(root, homeConfig, managedDir)
    .flatMap((s) => (Array.isArray(s.claudeMdExcludes) ? (s.claudeMdExcludes as unknown[]) : []))
    .filter((g): g is string => typeof g === 'string')
}

/** Whether a path is excluded. Claude Code never lets a pattern exclude the managed CLAUDE.md. */
export function excluder(excludes: string[]): (path: string) => boolean {
  const globs = excludes.map((g) => new Bun.Glob(g))
  const managed = managedPath()
  return (path) => path !== managed && globs.some((g) => g.match(path))
}
