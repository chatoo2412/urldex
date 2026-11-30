import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadCatalog } from './catalog.ts'
import type { Catalog } from './catalog.ts'

export interface Bundle extends Catalog {
  version: string
}

export function buildBundle(root: string, version: string): Bundle {
  const { domains, types, services } = loadCatalog(root)
  const bundle: Bundle = { version, domains, types, services }
  return JSON.parse(JSON.stringify(bundle), (key, value) => (key === '$schema' ? undefined : value))
}

if (import.meta.main) {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  mkdirSync(new URL('../dist/', import.meta.url), { recursive: true })
  writeFileSync(new URL('../dist/urldex.json', import.meta.url), `${JSON.stringify(buildBundle(root, version), null, 2)}\n`)
}
