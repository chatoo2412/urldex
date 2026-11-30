import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Service } from './match.ts'

export interface Catalog {
  domains: Record<string, { name: string }>
  types: Record<string, { name: string }>
  services: Service[]
}

function readJson(path: string): any {
  return JSON.parse(readFileSync(path, 'utf8'))
}

export function loadCatalog(root: string): Catalog {
  const { domains, types } = readJson(join(root, 'types.json'))
  const services: Service[] = readdirSync(join(root, 'services'))
    .filter((it) => it.endsWith('.json'))
    .map((it) => readJson(join(root, 'services', it)))
    .toSorted((a: Service, b: Service) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return { domains, types, services }
}
