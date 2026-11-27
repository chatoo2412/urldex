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

const groupName = /:([A-Za-z_][A-Za-z0-9_]*)/y

/** `URLPattern` exposes no list of its group names, so they are read from the pattern string. */
export function groupNames(pattern: string): string[] {
  return Array.from(pattern.matchAll(new RegExp(groupName.source, 'g')), (it) => it[1]!)
}

function isOptional(modifier: string | undefined): boolean {
  return modifier === '?' || modifier === '*'
}

/** Index of the `)` that closes the regexp group opened at `start`, or the pattern length when none does. */
function regexpGroupEnd(pattern: string, start: number): number {
  let depth = 0
  let inClass = false
  for (let i = start; i < pattern.length; i++) {
    const char = pattern[i]
    if (char === '\\') i++
    else if (inClass) inClass = char !== ']'
    else if (char === '[') inClass = true
    else if (char === '(') depth++
    else if (char === ')' && --depth === 0) return i
  }
  return pattern.length
}

/** Bodies of the pattern's regexp groups, named (`:n(…)`) or not (`(…)`). */
export function regexpGroups(pattern: string): string[] {
  const bodies: string[] = []
  for (let i = 0; i < pattern.length; i++) {
    if (pattern[i] === '\\') {
      i++
    } else if (pattern[i] === '(') {
      const end = regexpGroupEnd(pattern, i)
      bodies.push(pattern.slice(i + 1, end))
      i = end
    }
  }
  return bodies
}

/** One ASCII character class, not negated and without escapes, followed by `+` or a fixed count `{N}`: such a group means the same in every regex dialect. */
export function isPortableRegexpGroup(body: string): boolean {
  return /^\[[\x20-\x5A\x5E-\x7E]+\](?:\+|\{[1-9][0-9]*\})$/.test(body) && !body.startsWith('[^')
}

/** Group names every match fills: neither the group nor its `{…}` block is followed by `?` or `*`. */
export function requiredGroupNames(pattern: string): string[] {
  const names: string[] = []
  let block: string[] | undefined
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i]
    if (char === '\\') {
      i++
    } else if (char === '(') {
      i = regexpGroupEnd(pattern, i)
    } else if (char === '{') {
      block = []
    } else if (char === '}') {
      if (block !== undefined && !isOptional(pattern[i + 1])) names.push(...block)
      block = undefined
    } else if (char === ':') {
      groupName.lastIndex = i
      const found = groupName.exec(pattern)
      if (found === null) continue
      i += found[0].length - 1
      if (pattern[i + 1] === '(') i = regexpGroupEnd(pattern, i + 1)
      if (!isOptional(pattern[i + 1])) (block ?? names).push(found[1]!)
    }
  }
  return names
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
