import { expect, test } from 'bun:test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { instructionFiles, managedSettings } from '../src/discover/settings'
import { tmp } from './tmp'

const mode = (value: unknown): string => JSON.stringify({ pluginConfigs: { 'cc-plugin-agents-md@builtin': { options: { instructionFiles: value } } } })

function layers() {
  const dir = tmp('kanon-settings-')
  const root = join(dir, 'repo')
  const home = join(dir, 'home')
  const managed = join(dir, 'managed')
  for (const d of [join(root, '.claude'), home, join(managed, 'managed-settings.d')]) mkdirSync(d, { recursive: true })
  return { root, home, managed }
}

test('managed settings are read from the file and then its folder, in name order', () => {
  const { managed } = layers()
  writeFileSync(join(managed, 'managed-settings.d', '20-b.json'), '{"n":3}')
  writeFileSync(join(managed, 'managed-settings.d', '10-a.json'), '{"n":2}')
  writeFileSync(join(managed, 'managed-settings.d', 'notes.txt'), 'x')
  writeFileSync(join(managed, 'managed-settings.json'), '{"n":1}')
  expect(managedSettings(managed)).toEqual([{ n: 1 }, { n: 2 }, { n: 3 }])
})

test('broken managed settings contribute nothing and throw nothing', () => {
  const { managed } = layers()
  writeFileSync(join(managed, 'managed-settings.json'), '{ broken')
  writeFileSync(join(managed, 'managed-settings.d', 'a.json'), '[1]')
  expect(managedSettings(managed)).toEqual([])
  expect(managedSettings(join(managed, 'nowhere'))).toEqual([])
})

test('the narrower layer wins, and managed settings win over all', () => {
  const { root, home, managed } = layers()
  writeFileSync(join(home, 'settings.json'), mode('claude-md'))
  expect(instructionFiles(root, home, managed)).toBe('claude-md')
  writeFileSync(join(root, '.claude', 'settings.local.json'), mode('claude-md-and-agents-md'))
  expect(instructionFiles(root, home, managed)).toBe('claude-md-and-agents-md')
  writeFileSync(join(managed, 'managed-settings.json'), mode('managed-only'))
  expect(instructionFiles(root, home, managed)).toBe('managed-only')
})

test('a value of the wrong shape is no value', () => {
  const { root, home, managed } = layers()
  writeFileSync(join(home, 'settings.json'), mode(7))
  writeFileSync(join(root, '.claude', 'settings.json'), '{"pluginConfigs":null}')
  expect(instructionFiles(root, home, managed)).toBe('claude-md-or-agents-md')
})
