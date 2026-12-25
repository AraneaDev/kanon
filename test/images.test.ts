import { expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = join(import.meta.dir, '../docs/media')

test.each(readdirSync(dir).filter((name) => name.startsWith('pane') || name === 'start.svg'))('%s pins its characters, so another font cannot push a label out of its card', (name) => {
  const svg = readFileSync(join(dir, name), 'utf8')
  expect(svg).toContain('<tspan x="')
  expect(svg).not.toMatch(/<tspan (?!x=)/)
})
