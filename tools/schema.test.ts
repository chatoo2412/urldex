import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import Ajv2020 from 'ajv/dist/2020.js'

const root = new URL('../', import.meta.url)

function readJson(path: string): any {
  return JSON.parse(readFileSync(new URL(path, root), 'utf8'))
}

function serviceFiles(): string[] {
  try {
    return readdirSync(new URL('services/', root)).filter((it) => it.endsWith('.json'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}

const ajv = new Ajv2020({ strict: true, allErrors: true })
const validateTypes = ajv.compile(readJson('schemas/types.schema.json'))
const validateService = ajv.compile(readJson('schemas/service.schema.json'))

function validService(): any {
  return {
    id: 'github',
    name: 'GitHub',
    homepage: 'https://github.com',
    patterns: ['https://github.com/*'],
    types: [
      {
        type: 'code/pull-request',
        patterns: ['https://github.com/:owner/:repo/pull/:number{/*}?'],
        label: '{owner}/{repo}#{number}',
        examples: [{ url: 'https://github.com/acme/web/pull/42', label: 'acme/web#42' }],
      },
    ],
    examples: [{ url: 'https://github.com/acme/web/wiki' }],
    nonExamples: ['https://docs.github.com/en/actions'],
  }
}

describe('schemas', () => {
  test('types.json follows its schema', () => {
    const valid = validateTypes(readJson('types.json'))
    assert.ok(valid, JSON.stringify(validateTypes.errors, null, 2))
  })

  describe('every services/*.json follows its schema', () => {
    for (const file of serviceFiles()) {
      test(file, () => {
        const valid = validateService(readJson(`services/${file}`))
        assert.ok(valid, JSON.stringify(validateService.errors, null, 2))
      })
    }
  })

  test('a service file is named after its id', () => {
    for (const file of serviceFiles()) {
      assert.equal(readJson(`services/${file}`).id, file.replace(/\.json$/, ''), file)
    }
  })

  test('the fixture service follows the schema', () => {
    const valid = validateService(validService())
    assert.ok(valid, JSON.stringify(validateService.errors, null, 2))
  })

  test('a service without examples and nonExamples validates', () => {
    const { examples, nonExamples, ...service } = validService()
    const valid = validateService(service)
    assert.ok(valid, JSON.stringify(validateService.errors, null, 2))
  })

  test('the schema rejects an unknown property', () => {
    assert.equal(validateService({ ...validService(), colour: 'x' }), false)
  })

  test('the schema rejects a type without a domain', () => {
    const service = validService()
    service.types[0].type = 'pull-request'
    assert.equal(validateService(service), false)
  })

  test('the types schema rejects a type key without a domain', () => {
    const types = readJson('types.json')
    assert.equal(validateTypes({ ...types, types: { ...types.types, issue: { name: 'Issue' } } }), false)
  })

  test('the types schema rejects a domain key with a slash', () => {
    const types = readJson('types.json')
    assert.equal(validateTypes({ ...types, domains: { ...types.domains, 'a/b': { name: 'AB' } } }), false)
  })

  test('the types schema rejects an unknown top-level property', () => {
    assert.equal(validateTypes({ ...readJson('types.json'), colour: 'x' }), false)
  })

  test('the schema rejects a type entry without examples', () => {
    const service = validService()
    delete service.types[0].examples
    assert.equal(validateService(service), false)
  })
})
