import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { groupNames, isPortableRegexpGroup, match, regexpGroups, requiredGroupNames } from './match.ts'
import type { Service } from './match.ts'

const services: Service[] = [
  {
    id: 'github',
    name: 'GitHub',
    homepage: 'https://github.com',
    patterns: ['https://github.com/*'],
    types: [
      {
        type: 'code/pull-request',
        patterns: ['https://github.com/:owner/:repo/pull/:number{/*}?'],
        label: '{owner}/{repo}#{number}',
        examples: [{ url: 'https://github.com/acme/web/pull/42' }],
      },
      {
        type: 'code/source-file',
        patterns: ['https://github.com/:owner/:repo/blob/:ref/:path+'],
        label: '{path}',
        examples: [{ url: 'https://github.com/acme/web/blob/main/a.ts' }],
      },
    ],
  },
  {
    id: 'figma',
    name: 'Figma',
    homepage: 'https://www.figma.com',
    patterns: ['https://www.figma.com/*'],
    types: [
      {
        type: 'design/design',
        patterns: ['https://www.figma.com/design/:key/:title'],
        search: { node: 'node-id' },
        label: '{title}',
        examples: [{ url: 'https://www.figma.com/design/K/My-File?node-id=1-2' }],
      },
    ],
  },
]

describe('match', () => {
  test('gives service, type, label, and groups', () => {
    assert.deepStrictEqual(match('https://github.com/acme/web/pull/42', services), {
      service: 'github',
      type: 'code/pull-request',
      label: 'acme/web#42',
      groups: { owner: 'acme', repo: 'web', number: '42' },
    })
  })

  test('ignores host case, trailing slash, query, and fragment', () => {
    assert.deepStrictEqual(
      match('https://GitHub.com/acme/web/pull/42/?x=1#y', services),
      match('https://github.com/acme/web/pull/42', services),
    )
  })

  test('deeper pages of the same object give the same result', () => {
    assert.deepStrictEqual(
      match('https://github.com/acme/web/pull/42/files', services)?.label,
      'acme/web#42',
    )
  })

  test('percent-encoded values reach the label decoded', () => {
    assert.equal(match('https://github.com/acme/web/blob/main/a%20b.ts', services)?.label, 'a b.ts')
  })

  test('a malformed percent escape keeps the value as written', () => {
    assert.equal(match('https://github.com/acme/web/blob/main/%E0%A4', services)?.label, '%E0%A4')
  })

  test('a service page without a type gives the service alone', () => {
    assert.deepStrictEqual(match('https://github.com/acme/web/wiki', services), {
      service: 'github',
    })
  })

  test('a documentation host of the same name gives no result', () => {
    assert.equal(match('https://docs.github.com/en', services), undefined)
  })

  test('input that is not an http(s) URL gives no result', () => {
    assert.equal(match('not a url', services), undefined)
    assert.equal(match('mailto:a@b.c', services), undefined)
    assert.equal(match('file:///etc/hosts', services), undefined)
  })

  test('search values join the groups and the label', () => {
    assert.deepStrictEqual(
      match('https://www.figma.com/design/K/My-File?t=x&node-id=1-2', services),
      {
        service: 'figma',
        type: 'design/design',
        label: 'My-File',
        groups: { key: 'K', title: 'My-File', node: '1-2' },
      },
    )
  })

  test('an empty search parameter does not match the type', () => {
    assert.deepStrictEqual(match('https://www.figma.com/design/K/My-File?node-id=', services), {
      service: 'figma',
    })
  })

  test('a missing search parameter does not match the type', () => {
    assert.deepStrictEqual(match('https://www.figma.com/design/K/My-File', services), {
      service: 'figma',
    })
  })

  test('a typed result without a label template has no label key', () => {
    const bare: Service[] = [
      {
        id: 'x',
        name: 'X',
        homepage: 'https://x.test',
        patterns: ['https://x.test/*'],
        types: [{ type: 'work/item', patterns: ['https://x.test/i/:id'], examples: [{ url: 'https://x.test/i/1' }] }],
      },
    ]
    assert.deepStrictEqual(match('https://x.test/i/1', bare), {
      service: 'x',
      type: 'work/item',
      groups: { id: '1' },
    })
  })

  test('reads group names from the host', () => {
    const tenant: Service[] = [
      {
        id: 'atl',
        name: 'Atl',
        homepage: 'https://atlassian.com',
        patterns: ['https://:site.atlassian.net/*'],
        types: [
          {
            type: 'work/issue',
            patterns: ['https://:site.atlassian.net/browse/:key'],
            label: '{key}',
            examples: [{ url: 'https://acme.atlassian.net/browse/A-1' }],
          },
        ],
      },
    ]
    assert.deepStrictEqual(match('https://acme.atlassian.net/browse/A-1', tenant)?.groups, {
      site: 'acme',
      key: 'A-1',
    })
  })

  test('a missing search parameter falls through to the next pattern, then to the next type entry', () => {
    const fallthrough: Service[] = [
      {
        id: 'x',
        name: 'X',
        homepage: 'https://x.test',
        patterns: ['https://x.test/*'],
        types: [
          {
            type: 'design/design',
            patterns: ['https://x.test/d/:key', 'https://x.test/d/:key/:title'],
            search: { node: 'node-id' },
            label: '{title}',
            examples: [{ url: 'https://x.test/d/K/T?node-id=1' }],
          },
          {
            type: 'storage/file',
            patterns: ['https://x.test/d/:key{/*}?'],
            examples: [{ url: 'https://x.test/d/K' }],
          },
        ],
      },
    ]
    assert.deepStrictEqual(match('https://x.test/d/K/T?node-id=1', fallthrough), {
      service: 'x',
      type: 'design/design',
      label: 'T',
      groups: { key: 'K', title: 'T', node: '1' },
    })
    assert.deepStrictEqual(match('https://x.test/d/K', fallthrough), {
      service: 'x',
      type: 'storage/file',
      groups: { key: 'K' },
    })
    assert.deepStrictEqual(match('https://x.test/d/K/T', fallthrough), {
      service: 'x',
      type: 'storage/file',
      groups: { key: 'K' },
    })
  })
})

describe('groupNames', () => {
  test('lists named groups across the pattern', () => {
    assert.deepEqual(groupNames('https://:site.atlassian.net/browse/:key{/*}?'), ['site', 'key'])
  })
})

describe('requiredGroupNames', () => {
  test('lists groups without a modifier or with `+`', () => {
    assert.deepEqual(requiredGroupNames('https://:site.atlassian.net/browse/:key/:path+{/*}?'), [
      'site',
      'key',
      'path',
    ])
  })

  test('leaves out groups followed by `?` or `*`', () => {
    assert.deepEqual(requiredGroupNames('https://x.test/o/:k/:opt?/:rest*'), ['k'])
  })

  test('leaves out groups inside a block followed by `?` or `*`', () => {
    assert.deepEqual(requiredGroupNames('https://x.test/o/:k{/:opt}?{/:more}*'), ['k'])
  })

  test('keeps groups inside a block without a modifier or with `+`', () => {
    assert.deepEqual(requiredGroupNames('https://x.test/o{/:k}{/:n}+'), ['k', 'n'])
  })

  test('reads the modifier after a regexp group', () => {
    assert.deepEqual(requiredGroupNames('https://x.test/o/:k([0-9]+)/:opt([0-9]+)?'), ['k'])
  })

  test('reads the modifier after a regexp group with a fixed count', () => {
    assert.deepEqual(requiredGroupNames('https://x.test/o/:k([0-9]{4})/:opt([0-9]{2})?'), ['k'])
  })
})

describe('regexpGroups', () => {
  test('lists the bodies of named and unnamed regexp groups', () => {
    assert.deepEqual(regexpGroups('https://x.test/:n([0-9]+)/(a|b)/:s([()]+)'), ['[0-9]+', 'a|b', '[()]+'])
  })
})

describe('isPortableRegexpGroup', () => {
  test('accepts one ASCII character class with `+`', () => {
    assert.equal(isPortableRegexpGroup('[0-9]+'), true)
    assert.equal(isPortableRegexpGroup('[0-9a-f]+'), true)
    assert.equal(isPortableRegexpGroup('[A-Za-z0-9_.-]+'), true)
  })

  test('accepts one ASCII character class with a fixed count', () => {
    assert.equal(isPortableRegexpGroup('[0-9a-f]{32}'), true)
    assert.equal(isPortableRegexpGroup('[A-Z]{1}'), true)
  })

  test('rejects anything else', () => {
    for (const body of ['\\d+', '[0-9]*', '[0-9]?', '[0-9]{0}', '[0-9]{2,}', '[0-9]{2,4}', '[0-9]{}', '[0-9]{32}+', 'a|b', '[0-9]+x', '.+', '[^/]+', '[가-힣]+']) {
      assert.equal(isPortableRegexpGroup(body), false, body)
    }
  })
})
