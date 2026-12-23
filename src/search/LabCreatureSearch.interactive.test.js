import { describe, it, after, afterEach } from 'node:test'
import assert from 'node:assert'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'

const dom = new JSDOM('<!doctype html><html><body></body></html>')
globalThis.window = dom.window
globalThis.document = dom.window.document
// Node 21+ ships a global navigator; Node 20 (CI) doesn't, and react-dom reads it.
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const { default: LabCreatureSearch } = await import('./LabCreatureSearch.js')

const DEBOUNCE = 10
const settle = () => act(() => new Promise((r) => setTimeout(r, DEBOUNCE + 20)))

let root, container
after(() => {
  delete globalThis.window
  delete globalThis.document
  if (globalThis.navigator === dom.window.navigator) delete globalThis.navigator
  dom.window.close()
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const ogre = { id: 'c1', name: 'Bog Ogre', base: { game_id: 'g1', version: '1.4' }, level: 3, traits: [], size: 'Large', updated: '2026-12-23T00:00:00Z' }
const shared = { ...ogre, id: 'c2', name: 'Shared Ogre', author_name: 'Ana', size: '', level: null }

function mount(props) {
  const calls = []
  const picked = []
  const search = (q, f) => { calls.push({ q, ...f }); return Promise.resolve(f.scope === 'community' ? [shared] : [ogre]) }
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root.render(<LabCreatureSearch search={search} onSelect={(c) => picked.push(c)} debounceMs={DEBOUNCE} {...props} />))
  return { calls, picked, q: (sel) => container.querySelector(sel), all: (sel) => [...container.querySelectorAll(sel)] }
}

describe('LabCreatureSearch', () => {
  it('lists your creatures before you type, and a pick gets the Lab creature', async () => {
    const { calls, picked, q, all } = mount({})
    await settle()
    assert.deepStrictEqual(calls, [{ q: '', scope: 'mine', levelMin: '', levelMax: '' }])
    assert.strictEqual(q('[data-testid="lab-scope-mine"]'), null) // no tabs without community
    const rows = all('[data-testid="lab-result"]')
    assert.strictEqual(rows.length, 1)
    assert.strictEqual(q('.CreatureSearch__meta').textContent, 'Large · Lvl\u00a03')
    act(() => rows[0].click())
    assert.deepStrictEqual(picked, [ogre])
  })

  it('signed out, My creatures asks you to sign in and never searches', async () => {
    const { calls, q } = mount({ signedIn: false })
    await settle()
    assert.strictEqual(q('[data-testid="lab-sign-in"]').textContent, 'Sign in to see your Monster Lab creatures')
    assert.strictEqual(q('[data-testid="lab-search"]'), null)
    assert.strictEqual(calls.length, 0)
  })

  it('Community searches with scope community, signed out too, and credits the author', async () => {
    const { calls, q } = mount({ signedIn: false, community: true })
    act(() => q('[data-testid="lab-scope-community"]').click())
    await settle()
    assert.strictEqual(q('[data-testid="lab-scope-community"]').getAttribute('aria-pressed'), 'true')
    assert.deepStrictEqual(calls.map((c) => c.scope), ['community'])
    assert.strictEqual(q('.CreatureSearch__meta').textContent, 'Creature · by Ana')
  })

  it('marks the open creature by its Lab id', async () => {
    const { q } = mount({ current: 'c1' })
    await settle()
    assert.strictEqual(q('[data-testid="lab-result"]').getAttribute('aria-current'), 'true')
  })
})
