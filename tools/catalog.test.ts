import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { describe, test } from 'node:test'
import { loadCatalog } from './catalog.ts'
import { templateNames } from './label.ts'
import { groupNames, isPortableRegexpGroup, match, regexpGroups, requiredGroupNames } from './match.ts'
import type { Service } from './match.ts'

const catalog = loadCatalog(fileURLToPath(new URL('../', import.meta.url)))

function file(service: Service): string {
  return `services/${service.id}.json`
}

function allPatterns(service: Service): string[] {
  return [...service.patterns, ...service.types.flatMap((it) => it.patterns)]
}

function matchesAny(patterns: readonly string[], url: string): boolean {
  return patterns.some((it) => new URLPattern(it).test(url))
}

function labelNameProblems(services: readonly Service[]): string[] {
  const problems: string[] = []
  for (const service of services) {
    for (const entry of service.types) {
      if (entry.label === undefined) continue
      const searchKeys = Object.keys(entry.search ?? {})
      for (const name of templateNames(entry.label)) {
        if (searchKeys.includes(name)) continue
        for (const pattern of entry.patterns) {
          if (!requiredGroupNames(pattern).includes(name)) {
            problems.push(`${file(service)}: ${entry.type}: label name "${name}" is not a required group of ${pattern}`)
          }
        }
      }
    }
  }
  return problems
}

describe('catalog', () => {
  test('loads services sorted by id', () => {
    const ids = catalog.services.map((it) => it.id)
    assert.ok(ids.length > 0)
    assert.deepEqual(ids, ids.toSorted())
  })

  test('every type entry uses a type from types.json', () => {
    const problems: string[] = []
    for (const service of catalog.services) {
      for (const entry of service.types) {
        if (!Object.hasOwn(catalog.types, entry.type)) problems.push(`${file(service)}: unknown type "${entry.type}"`)
      }
    }
    assert.deepStrictEqual(problems, [])
  })

  test('every type belongs to a domain in types.json', () => {
    const problems = Object.keys(catalog.types).filter((it) => !Object.hasOwn(catalog.domains, it.split('/')[0]!))
    assert.deepStrictEqual(problems, [])
  })

  test('every domain in types.json is used by some type', () => {
    const used = new Set(Object.keys(catalog.types).map((it) => it.split('/')[0]))
    assert.deepStrictEqual(
      Object.keys(catalog.domains).filter((it) => !used.has(it)),
      [],
    )
  })

  test('every regexp group is one ASCII character class with `+` or a fixed count', () => {
    const problems: string[] = []
    for (const service of catalog.services) {
      for (const pattern of allPatterns(service)) {
        for (const body of regexpGroups(pattern)) {
          if (!isPortableRegexpGroup(body)) problems.push(`${file(service)}: ${pattern}: (${body})`)
        }
      }
    }
    assert.deepStrictEqual(problems, [])
  })

  test('every pattern parses as a URLPattern', () => {
    const problems: string[] = []
    for (const service of catalog.services) {
      for (const pattern of allPatterns(service)) {
        try {
          new URLPattern(pattern)
        } catch (error) {
          problems.push(`${file(service)}: ${pattern}: ${(error as Error).message}`)
        }
      }
    }
    assert.deepStrictEqual(problems, [])
  })

  test('every label name is a required group or search key', () => {
    assert.deepStrictEqual(labelNameProblems(catalog.services), [])
  })

  test('no search key reuses a group name', () => {
    const problems: string[] = []
    for (const service of catalog.services) {
      for (const entry of service.types) {
        for (const key of Object.keys(entry.search ?? {})) {
          for (const pattern of entry.patterns) {
            if (groupNames(pattern).includes(key)) {
              problems.push(`${file(service)}: ${entry.type}: search key "${key}" is a group of ${pattern}`)
            }
          }
        }
      }
    }
    assert.deepStrictEqual(problems, [])
  })

  test('every type example gives its service, type, and label', () => {
    const problems: string[] = []
    for (const service of catalog.services) {
      for (const entry of service.types) {
        for (const example of entry.examples) {
          const result = match(example.url, catalog.services)
          const expected = { service: service.id, type: entry.type, label: example.label }
          const actual = { service: result?.service, type: result?.type, label: result?.label }
          if (JSON.stringify(actual) !== JSON.stringify(expected)) {
            problems.push(`${file(service)}: ${example.url}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
          }
        }
      }
    }
    assert.deepStrictEqual(problems, [])
  })

  test('every service example gives its service and no type', () => {
    const problems: string[] = []
    for (const service of catalog.services) {
      for (const example of service.examples ?? []) {
        const result = match(example.url, catalog.services)
        if (JSON.stringify(result) !== JSON.stringify({ service: service.id })) {
          problems.push(`${file(service)}: ${example.url}: got ${JSON.stringify(result)}`)
        }
      }
    }
    assert.deepStrictEqual(problems, [])
  })

  test('every non-example gives no result', () => {
    const problems: string[] = []
    for (const service of catalog.services) {
      for (const url of service.nonExamples ?? []) {
        const result = match(url, catalog.services)
        if (result !== undefined) problems.push(`${file(service)}: ${url}: got ${JSON.stringify(result)}`)
      }
    }
    assert.deepStrictEqual(problems, [])
  })

  test('no example matches a second service', () => {
    const problems: string[] = []
    for (const service of catalog.services) {
      const urls = [...service.types.flatMap((it) => it.examples), ...(service.examples ?? [])].map((it) => it.url)
      for (const url of urls) {
        for (const other of catalog.services) {
          if (other !== service && matchesAny(other.patterns, url)) {
            problems.push(`${file(service)}: ${url} also matches ${file(other)}`)
          }
        }
      }
    }
    assert.deepStrictEqual(problems, [])
  })

  test('every type example also matches its service patterns', () => {
    const problems: string[] = []
    for (const service of catalog.services) {
      for (const entry of service.types) {
        for (const example of entry.examples) {
          if (!matchesAny(service.patterns, example.url)) problems.push(`${file(service)}: ${entry.type}: ${example.url}`)
        }
      }
    }
    assert.deepStrictEqual(problems, [])
  })

  test('every type in types.json is used by some service', () => {
    const used = new Set(catalog.services.flatMap((service) => service.types.map((it) => it.type)))
    assert.deepStrictEqual(
      Object.keys(catalog.types).filter((it) => !used.has(it)),
      [],
    )
  })
})

describe('label name check', () => {
  function service(pattern: string, label: string): Service {
    return {
      id: 'x',
      name: 'X',
      homepage: 'https://x.test',
      patterns: ['https://x.test/*'],
      types: [{ type: 'work/item', patterns: [pattern], label, examples: [{ url: 'https://x.test/o/k' }] }],
    }
  }

  test('rejects a name that is an optional group', () => {
    assert.equal(labelNameProblems([service('https://x.test/o/:k/:opt?', '{opt}')]).length, 1)
  })

  test('rejects a name inside an optional block', () => {
    assert.equal(labelNameProblems([service('https://x.test/o/:k{/:opt}?', '{opt}')]).length, 1)
  })

  test('accepts a required group', () => {
    assert.deepStrictEqual(labelNameProblems([service('https://x.test/o/:k/:opt?', '{k}')]), [])
  })
})
