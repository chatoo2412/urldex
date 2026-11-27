import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { fillLabel, templateNames } from './label.ts'

describe('fillLabel', () => {
  test('inserts group values', () => {
    assert.equal(
      fillLabel('{owner}/{repo}#{number}', { owner: 'acme', repo: 'web', number: '42' }),
      'acme/web#42',
    )
  })

  test('{name:N} keeps the first N characters', () => {
    assert.equal(fillLabel('{sha:7}', { sha: 'abcdef0123' }), 'abcdef0')
  })

  test('{name:N} keeps a shorter value whole', () => {
    assert.equal(fillLabel('{sha:7}', { sha: 'abc' }), 'abc')
  })

  test('a name without a value throws and names the key', () => {
    assert.throws(() => fillLabel('{missing}', {}), /missing/)
  })
})

describe('templateNames', () => {
  test('lists names in order of appearance', () => {
    assert.deepEqual(templateNames('{owner}/{repo}#{number}'), ['owner', 'repo', 'number'])
  })

  test('reads the name of a {name:N} form', () => {
    assert.deepEqual(templateNames('{sha:7}'), ['sha'])
  })
})
