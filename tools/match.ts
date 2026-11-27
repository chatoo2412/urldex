import { fillLabel } from './label.ts'

export interface TypeEntry {
  type: string
  patterns: string[]
  search?: Record<string, string>
  label?: string
  examples: { url: string; label?: string }[]
}

export interface Service {
  $schema?: string
  id: string
  name: string
  homepage: string
  patterns: string[]
  types: TypeEntry[]
  examples?: { url: string }[]
  nonExamples?: string[]
}

export interface Result {
  service: string
  type?: string
  label?: string
  groups?: Record<string, string>
}

const compiled = new Map<string, URLPattern>()

function compile(pattern: string): URLPattern {
  let it = compiled.get(pattern)
  if (it === undefined) {
    it = new URLPattern(pattern)
    compiled.set(pattern, it)
  }
  return it
}

/** `URLPattern` exposes no list of its group names, so they are read from the pattern string. */
export function groupNames(pattern: string): string[] {
  return Array.from(pattern.matchAll(/:([A-Za-z_][A-Za-z0-9_]*)/g), (it) => it[1]!)
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function parse(input: string): URL | undefined {
  if (!URL.canParse(input)) return undefined
  const url = new URL(input)
  return url.protocol === 'http:' || url.protocol === 'https:' ? url : undefined
}

function matchType(url: URL, entry: TypeEntry): Record<string, string> | undefined {
  for (const pattern of entry.patterns) {
    const found = compile(pattern).exec(url.href)
    if (found === null) continue

    const groups: Record<string, string> = {}
    for (const component of Object.values(found)) {
      if (typeof component !== 'object' || component === null || !('groups' in component)) continue
      for (const [name, value] of Object.entries(component.groups)) {
        if (/^\d+$/.test(name) || value === undefined) continue
        groups[name] = decode(value)
      }
    }

    let searchPassed = true
    for (const [name, param] of Object.entries(entry.search ?? {})) {
      const value = url.searchParams.get(param)
      if (value === null || value === '') {
        searchPassed = false
        break
      }
      groups[name] = value
    }
    if (searchPassed) return groups
  }
  return undefined
}

export function match(input: string, services: readonly Service[]): Result | undefined {
  const url = parse(input)
  if (url === undefined) return undefined

  const service = services.find((it) => it.patterns.some((pattern) => compile(pattern).test(url.href)))
  if (service === undefined) return undefined

  for (const entry of service.types) {
    const groups = matchType(url, entry)
    if (groups === undefined) continue
    const result: Result = { service: service.id, type: entry.type }
    if (entry.label !== undefined) result.label = fillLabel(entry.label, groups)
    result.groups = groups
    return result
  }
  return { service: service.id }
}
