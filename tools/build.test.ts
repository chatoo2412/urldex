import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { describe, test } from 'node:test'
import { buildBundle } from './build.ts'
import { loadCatalog } from './catalog.ts'
import { match } from './match.ts'

const root = fileURLToPath(new URL('../', import.meta.url))
const catalog = loadCatalog(root)
const bundle = buildBundle(root, '1.2.3')

function hasSchemaKey(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false
  if (Object.hasOwn(value, '$schema')) return true
  return Object.values(value).some(hasSchemaKey)
}

describe('bundle', () => {
  test('carries the given version', () => {
    assert.equal(bundle.version, '1.2.3')
  })

  test('lists domains and types between the version and the services', () => {
    assert.deepEqual(Object.keys(bundle), ['version', 'domains', 'types', 'services'])
    assert.deepEqual(bundle.domains, catalog.domains)
    assert.deepEqual(bundle.types, catalog.types)
  })

  test('lists services sorted by id', () => {
    const ids = bundle.services.map((it) => it.id)
    assert.deepEqual(ids, ids.toSorted())
  })

  test('has no $schema key at any depth', () => {
    assert.equal(hasSchemaKey(bundle), false)
  })

  test('gives the same result as the catalog for every example', () => {
    const urls = catalog.services.flatMap((service) => [
      ...service.types.flatMap((it) => it.examples.map((example) => example.url)),
      ...(service.examples ?? []).map((it) => it.url),
      ...(service.nonExamples ?? []),
    ])
    assert.ok(urls.length > 0)
    for (const url of urls) {
      assert.deepEqual(match(url, bundle.services), match(url, catalog.services), url)
    }
  })
})
