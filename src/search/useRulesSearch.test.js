import { describe, it, after } from 'node:test'
import assert from 'node:assert'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'

const dom = new JSDOM('<!doctype html><html><body></body></html>')
globalThis.window = dom.window
globalThis.document = dom.window.document
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator // Node 20 (CI)
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const { default: useRulesSearch } = await import('./useRulesSearch.js')
after(() => {
  delete globalThis.window
  delete globalThis.document
  if (globalThis.navigator === dom.window.navigator) delete globalThis.navigator
  dom.window.close()
})

const wait = (ms = 15) => act(() => new Promise((r) => setTimeout(r, ms)))
const rows = (...names) => names.map((name) => ({ name, entry_id: name, edition: 'remastered' }))

// Runs the hook; `at()` is what it returned last.
async function use(props) {
  let now
  const Host = (p) => { now = useRulesSearch(p); return null }
  const root = createRoot(document.createElement('div'))
  const render = (more) => act(async () => root.render(<Host debounceMs={1} {...props} {...more} />))
  await render()
  return {
    at: () => now,
    names: () => now.results.map((r) => r.name),
    type: async (q) => { await act(async () => now.setQuery(q)); await wait() },
    more: () => act(async () => { await now.loadMore() }),
    render,
    close: () => act(() => root.unmount()),
  }
}

describe('useRulesSearch', () => {
  it('pages through { results, total, counts }, asking for counts once', async () => {
    const asked = []
    const all = rows('a', 'b', 'c', 'd', 'e')
    const s = await use({ limit: 2, counts: ['monsters,npcs', 'spells'], filters: { types: ['spells'] }, search: async (q, f, page) => {
      asked.push([q, f, page])
      return { results: all.slice(page.offset, page.offset + page.limit), total: 5, ...(page.counts && { counts: { spells: 5 } }) }
    } })
    await s.type('ab')
    assert.deepStrictEqual([s.names(), s.at().total, s.at().counts, s.at().hasMore], [['a', 'b'], 5, { spells: 5 }, true])
    await s.more()
    await s.more()
    assert.deepStrictEqual([s.names(), s.at().counts, s.at().hasMore], [['a', 'b', 'c', 'd', 'e'], { spells: 5 }, false])
    await s.more()
    const paged = asked.filter(([q]) => q === 'ab')
    assert.deepStrictEqual(paged.map(([, , p]) => [p.offset, p.counts]), [[0, ['monsters,npcs', 'spells']], [2, undefined], [4, undefined]])
    assert.deepStrictEqual(paged[1][1], { types: ['spells'] })
    await s.close()
  })

  it('a plain array is all there is, and search() gets no third argument without a limit', async () => {
    let args
    const s = await use({ search: async (...a) => { args = a; return rows('a') } })
    await s.type('ab')
    assert.deepStrictEqual([s.names(), s.at().total, s.at().hasMore, args], [['a'], undefined, false, ['ab', undefined]])
    await s.close()
  })

  it('drops a page that arrives after the query changed', async () => {
    let release
    const s = await use({ limit: 1, search: (q, f, { offset }) => (
      offset ? new Promise((r) => { release = () => r({ results: rows('late'), total: 2 }) }) : Promise.resolve({ results: rows(q), total: 2 })
    ) })
    await s.type('old')
    await act(async () => { s.at().loadMore() })
    assert.strictEqual(s.at().more, 'loading')
    await s.type('new')
    await act(async () => release())
    assert.deepStrictEqual([s.names(), s.at().more], [['new'], ''])
    await s.close()
  })

  it('adds each page once, however often it is asked for, also by a loadMore from an earlier render', async () => {
    const all = rows('a', 'b', 'c', 'd', 'e', 'f')
    const asked = []
    const s = await use({ limit: 2, search: async (q, f, { offset }) => { asked.push(offset); return { results: all.slice(offset, offset + 2), total: 6 } } })
    await s.type('ab')
    const kept = s.at().loadMore
    await act(async () => { kept(); await kept() })
    assert.deepStrictEqual(s.names(), ['a', 'b', 'c', 'd'])
    await act(async () => { await kept() })
    assert.deepStrictEqual(s.names(), ['a', 'b', 'c', 'd', 'e', 'f'])
    assert.deepStrictEqual(asked, [0, 2, 4])
    await s.close()
  })

  it('a new resetKey drops a page on its way, and there is no next page while a search runs', async () => {
    let release
    let pages = 0
    const s = await use({ limit: 1, resetKey: 'one', search: (q, f, { offset }) => {
      if (!offset && q !== 'slow') return Promise.resolve({ results: rows(q), total: 2 })
      pages += offset ? 1 : 0
      return new Promise((r) => { release = () => r({ results: rows('late'), total: 2 }) })
    } })
    await s.type('ab')
    await act(async () => { s.at().loadMore() })
    await s.render({ resetKey: 'two' })
    assert.strictEqual(s.at().more, '')
    await act(async () => release())
    assert.deepStrictEqual(s.names(), [])
    await s.type('cd')
    await s.type('slow')
    await act(async () => { s.at().loadMore() })
    assert.deepStrictEqual([s.names(), s.at().loading, pages], [['cd'], true, 1])
    await act(async () => release())
    await s.close()
  })

  it('clear() empties the box, and leaves a list that no query made', async () => {
    const s = await use({ limit: 5, minChars: 0, search: async (q) => ({ results: rows(q || 'all'), total: 1 }) })
    await wait()
    await act(async () => s.at().clear())
    await wait()
    assert.deepStrictEqual(s.names(), ['all'])
    await s.type('ab')
    await act(async () => s.at().clear())
    await wait()
    assert.deepStrictEqual([s.at().query, s.names()], ['', ['all']])
    await s.close()
  })

  it('a next page that fails keeps the rows and can be tried again; an empty one is the end', async () => {
    let answer = () => { throw new Error('down') }
    const s = await use({ limit: 1, search: async (q, f, { offset }) => (offset ? answer() : { results: rows('a'), total: 3 }) })
    await s.type('ab')
    await s.more()
    assert.deepStrictEqual([s.names(), s.at().more, s.at().failed, s.at().hasMore], [['a'], 'failed', false, true])
    answer = () => ({ results: rows('b'), total: 3 })
    await s.more()
    assert.deepStrictEqual([s.names(), s.at().more], [['a', 'b'], ''])
    answer = () => ({ results: [], total: 3 })
    await s.more()
    assert.strictEqual(s.at().hasMore, false)
    await s.close()
  })

  it('i6vzx: spaces don’t count towards minChars', async () => {
    const asked = []
    const s = await use({ search: async (q) => { asked.push(q); return rows(q) } })
    for (const q of ['g ', '  ', ' g']) {
      await s.type(q)
      assert.deepStrictEqual([asked, s.at().asked, s.at().loading], [[], false, false])
    }
    await s.type('gh ')
    assert.deepStrictEqual([asked, s.at().asked], [['gh '], true])
    await s.close()
  })

  it('an error body is a failure, not an empty list, and minChars 0 lists everything', async () => {
    const s = await use({ limit: 5, minChars: 0, search: async (q) => (q ? { error: 'no' } : { results: rows('all'), total: 1 }) })
    await wait()
    assert.deepStrictEqual(s.names(), ['all'])
    await s.type('ab')
    assert.deepStrictEqual([s.names(), s.at().failed, s.at().asked], [[], true, true])
    await s.close()
  })
})
