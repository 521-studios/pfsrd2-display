import { describe, it, after, afterEach } from 'node:test'
import assert from 'node:assert'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'

// The DOM globals must exist before react-dom loads: it feature-detects input
// events at import time and otherwise falls back to IE's attachEvent path.
const dom = new JSDOM('<!doctype html><html><body></body></html>')
globalThis.window = dom.window
globalThis.document = dom.window.document
// Node 21+ ships a global navigator; Node 20 (CI) doesn't, and react-dom reads it.
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const { default: CreatureSearch } = await import('./CreatureSearch.js')

// Interactive coverage for the debounce + stale-response seq guard (x6sq):
// renderToStaticMarkup never runs effects, so these mount into jsdom and type.
// Real timers with a short debounce; search() returns promises the test
// resolves by hand to force out-of-order responses.

const DEBOUNCE = 20
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const afterDebounce = () => act(() => wait(DEBOUNCE + 15))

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

// search() stub: records each call and hands back a promise the test settles.
function deferredSearch() {
  const calls = []
  const search = (query, filters) =>
    new Promise((resolve, reject) => calls.push({ query, filters, resolve, reject }))
  return { search, calls }
}

function mount(search, props = {}) {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root.render(<CreatureSearch search={search} onSelect={() => {}} debounceMs={DEBOUNCE} {...props} />))
}

// Controlled input: set the value through the native setter so React's
// onChange sees the change, then fire the input event it listens for.
function type(text, testId = 'creature-search') {
  const input = container.querySelector(`[data-testid="${testId}"]`)
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  act(() => {
    setter.call(input, text)
    input.dispatchEvent(new window.Event('input', { bubbles: true }))
  })
}

const names = () => [...container.querySelectorAll('[data-testid="search-result"]')].map((n) => n.dataset.name)
const status = () => container.querySelector('.CreatureSearch__status')?.textContent ?? null
const row = (name) => ({ game_id: name, name, type: 'monsters' })

describe('CreatureSearch (interactive)', () => {
  it('shows an item row\'s price when the search returns one, and nothing when it is missing (gql1.11)', async () => {
    const { search, calls } = deferredSearch()
    mount(search)
    type('sword')
    await afterDebounce()
    await act(async () => calls[0].resolve([
      { game_id: 'a', name: 'Longsword', type: 'weapons', level: 0, attrs: { price: '1 gp' } },
      { game_id: 'b', name: 'Skyrider Sword', type: 'weapons', level: 8, attrs: { price: null } },
      { game_id: 'c', name: 'Rope', type: 'equipment', level: 0, price: '5 sp' }, // suggest/unified shape
      { game_id: 'd', name: 'Mystery', type: 'equipment', level: 2 }, // price omitted
      { game_id: 'e', name: 'Retrieval Belt', type: 'equipment', level: 7, level_min: 7, level_max: 13, price_min: '340 gp', price_max: '2,500 gp' }, // zy2l + d1jr ranges
      { game_id: 'f', name: 'One Grade', type: 'equipment', level: 3, level_min: 3, level_max: 3, price_min: '60 gp', price_max: '60 gp' },
      { game_id: 'g', name: 'Mixed', type: 'equipment', level: 1, price_min: '5 sp', price_max: '2 gp' },
    ]))
    const metas = [...container.querySelectorAll('.CreatureSearch__meta')].map((n) => n.textContent.replace(/\u00a0/g, ' ').replace(/\u2060/g, ''))
    assert.ok(container.querySelectorAll('.CreatureSearch__meta')[4].textContent.endsWith('340–\u20602,500\u00a0gp'), 'a price never breaks')
    assert.deepStrictEqual(metas, ['weapons · Lvl 0 · 1 gp', 'weapons · Lvl 8', 'equipment · Lvl 0 · 5 sp', 'equipment · Lvl 2', 'equipment · Lvl 7–13 · 340–2,500 gp', 'equipment · Lvl 3 · 60 gp', 'equipment · Lvl 1 · 5 sp–2 gp'])
  })

  it('shows an affliction row\'s save, and nothing without a save DC (agle)', async () => {
    const { search, calls } = deferredSearch()
    mount(search)
    type('venom')
    await afterDebounce()
    await act(async () => calls[0].resolve([
      { game_id: 'a', name: 'Spider Venom', type: 'equipment', level: 2, save_dc: 19, save_type: 'Fort', price: '12 gp' },
      { game_id: 'b', name: 'Mummy Rot', type: 'diseases', level: 7, save_dc: 23, save_type: 'Fortitude' },
      { game_id: 'c', name: 'Lingering Doom', type: 'curses', level: 9, save_dc: 28, save_type: 'Will' },
      { game_id: 'd', name: 'Midnight Milk', type: 'equipment', level: 1, save_type: 'Fort' }, // no save_dc
      { game_id: 'e', name: 'Oath', type: 'curses', level: 5 },
      { game_id: 'f', name: 'Odd', type: 'curses', level: 5, save_dc: 20 },
      { game_id: 'g', name: 'Bottled', type: 'equipment', level: 3, attrs: { save_dc: 21, save_type: 'Ref' } }, // /search shape
    ]))
    const metas = [...container.querySelectorAll('.CreatureSearch__meta')].map((n) => n.textContent.replace(/\u00a0/g, ' '))
    assert.deepStrictEqual(metas, [
      'equipment · Lvl 2 · DC 19 Fortitude · 12 gp',
      'diseases · Lvl 7 · DC 23 Fortitude',
      'curses · Lvl 9 · DC 28 Will',
      'equipment · Lvl 1',
      'curses · Lvl 5',
      'curses · Lvl 5 · DC 20',
      'equipment · Lvl 3 · DC 21 Reflex',
    ])
  })

  it('debounces keystrokes into one search for the final query', async () => {
    const { search, calls } = deferredSearch()
    mount(search)
    type('go')
    type('gob')
    type('gobl')
    assert.strictEqual(calls.length, 0, 'nothing fires before the debounce')
    assert.strictEqual(status(), 'Searching…')
    await afterDebounce()
    assert.deepStrictEqual(calls.map((c) => c.query), ['gobl'])
    await act(async () => calls[0].resolve([row('Goblin Warrior')]))
    assert.deepStrictEqual(names(), ['Goblin Warrior'])
    assert.strictEqual(status(), null)
  })

  it('drops a slow earlier response that resolves after a newer one', async () => {
    const { search, calls } = deferredSearch()
    mount(search)
    type('gob')
    await afterDebounce()
    type('gobl')
    await afterDebounce()
    assert.deepStrictEqual(calls.map((c) => c.query), ['gob', 'gobl'])
    await act(async () => calls[1].resolve([row('Goblin Warrior')]))
    await act(async () => calls[0].resolve([row('Gobbler')])) // stale, out of order
    assert.deepStrictEqual(names(), ['Goblin Warrior'])
  })

  it('a stale settle while the newer search is pending keeps loading, then the newer one commits', async () => {
    const { search, calls } = deferredSearch()
    mount(search)
    type('gob')
    await afterDebounce()
    type('gobl')
    await afterDebounce()
    // Stale call settles while the newer one is still pending: loading must hold.
    await act(async () => calls[0].reject(new Error('slow failure')))
    assert.strictEqual(status(), 'Searching…')
    await act(async () => calls[1].resolve([row('Goblin Warrior')]))
    assert.deepStrictEqual(names(), ['Goblin Warrior'])
    assert.strictEqual(status(), null)
  })

  it('shortening below minChars invalidates the in-flight search (PR #34 regression)', async () => {
    const { search, calls } = deferredSearch()
    mount(search)
    type('gob')
    await afterDebounce()
    assert.strictEqual(calls.length, 1)
    type('g') // below minChars=2: must bump the seq before the early return
    await act(async () => calls[0].resolve([row('Goblin Warrior')]))
    assert.deepStrictEqual(names(), [])
    assert.strictEqual(status(), null, 'not stuck on Searching… and no "No results" for a short query')
    assert.strictEqual(calls.length, 1, 'a short query never searches')
  })

  it('says the search didn\'t load when it fails, until the next one answers', async () => {
    const { search, calls } = deferredSearch()
    mount(search)
    type('zzz')
    await afterDebounce()
    await act(async () => calls[0].reject(new Error('boom')))
    assert.deepStrictEqual(names(), [])
    assert.strictEqual(status(), 'The search didn’t load. Type to try again.')
    type('zzzz')
    assert.strictEqual(status(), 'Searching…')
    await afterDebounce()
    await act(async () => calls[1].resolve([]))
    assert.strictEqual(status(), 'No results')
  })

  it('an old search that fails late leaves the newer answer alone', async () => {
    const { search, calls } = deferredSearch()
    mount(search)
    type('gob')
    await afterDebounce()
    type('gobl')
    await afterDebounce()
    await act(async () => calls[1].resolve([]))
    await act(async () => calls[0].reject(new Error('slow failure')))
    assert.strictEqual(status(), 'No results')
  })

  it('two entries that share a game_id are two rows; a pick hands over its own entry_id (quck)', async () => {
    const twins = [
      { entry_id: 'e-monster', game_id: 'shared', name: 'Phantasmal Minion', type: 'monsters' },
      { entry_id: 'e-spell', game_id: 'shared', name: 'Phantasmal Minion', type: 'spells' },
    ]
    const { search, calls } = deferredSearch()
    const errors = []
    const { error } = console
    console.error = (...a) => errors.push(a.join(' ')) // React reports duplicate keys here
    try {
      const picked = []
      mount(search, { current: 'e-spell', onSelect: (r) => picked.push(r) })
      type('phan')
      await afterDebounce()
      await act(async () => calls[0].resolve(twins))
      const rows = [...container.querySelectorAll('[data-testid="search-result"]')]
      assert.deepStrictEqual(rows.map((r) => r.getAttribute('aria-current')), [null, 'true'])
      act(() => rows[0].click())
      assert.deepStrictEqual(picked, [twins[0]])
    } finally {
      console.error = error
    }
    assert.deepStrictEqual(errors.filter((e) => /same key/.test(e)), [])
  })

  it('null is a failed search, not an empty one', async () => {
    const { search, calls } = deferredSearch()
    mount(search)
    type('zzz')
    await afterDebounce()
    await act(async () => calls[0].resolve(null))
    assert.strictEqual(status(), 'The search didn’t load. Type to try again.')
  })

  it('an answer that is not a list is a failed search', async () => {
    const { search, calls } = deferredSearch()
    mount(search)
    type('zzz')
    await afterDebounce()
    await act(async () => calls[0].resolve({ error: 'internal error' }))
    assert.strictEqual(status(), 'The search didn’t load. Type to try again.')
  })

  it('shows "No results" for an empty result set', async () => {
    const { search, calls } = deferredSearch()
    mount(search)
    type('zzz')
    await afterDebounce()
    await act(async () => calls[0].resolve([]))
    assert.strictEqual(status(), 'No results')
  })

  it('a filter alone runs the search with an empty query, and filter changes re-run it', async () => {
    const { search, calls } = deferredSearch()
    mount(search, { levelFilter: true })
    type('3', 'CreatureSearch-level-min')
    await afterDebounce()
    assert.strictEqual(calls.length, 1)
    assert.strictEqual(calls[0].query, '')
    assert.strictEqual(calls[0].filters.levelMin, '3')
    type('5', 'CreatureSearch-level-max')
    await afterDebounce()
    assert.strictEqual(calls.length, 2)
    assert.deepStrictEqual([calls[1].filters.levelMin, calls[1].filters.levelMax], ['3', '5'])
    await act(async () => calls[1].resolve([row('Ogre')]))
    assert.deepStrictEqual(names(), ['Ogre'])
    assert.ok([...container.querySelectorAll('[role="status"]')].some((n) => n.textContent === '1 result'))
  })

  it('arrow keys move the highlight, Enter selects it, Escape clears (q8sj)', async () => {
    const { search, calls } = deferredSearch()
    const picked = []
    mount(search, { onSelect: (r) => picked.push(r.name) })
    const input = container.querySelector('[data-testid="creature-search"]')
    const key = (k) => act(() => input.dispatchEvent(new window.KeyboardEvent('keydown', { key: k, bubbles: true })))
    const selected = () =>
      [...container.querySelectorAll('[role="option"]')].filter((o) => o.getAttribute('aria-selected') === 'true').map((o) => o.dataset.name)
    type('gob')
    await afterDebounce()
    await act(async () => calls[0].resolve([row('Goblin'), row('Goblin Warrior'), row('Goblin Pyro')]))

    assert.ok([...container.querySelectorAll('[role="status"]')].some((n) => n.textContent === '3 results'))
    assert.strictEqual(input.getAttribute('role'), 'combobox')
    assert.strictEqual(input.getAttribute('aria-expanded'), 'true')
    const list = container.querySelector('[role="listbox"]')
    assert.strictEqual(input.getAttribute('aria-controls'), list.id)
    key('Enter')
    assert.deepStrictEqual(picked, [], 'Enter with nothing highlighted selects nothing')

    key('ArrowDown')
    key('ArrowDown')
    assert.deepStrictEqual(selected(), ['Goblin Warrior'])
    assert.strictEqual(input.getAttribute('aria-activedescendant'),
      container.querySelector('[aria-selected="true"]').id)
    key('ArrowDown')
    key('ArrowDown') // clamps at the last result
    assert.deepStrictEqual(selected(), ['Goblin Pyro'])
    key('ArrowUp')
    key('Enter')
    assert.deepStrictEqual(picked, ['Goblin Warrior'])

    // Hover and keyboard share one highlight, so Enter opens what looks selected.
    const goblin = container.querySelector('[data-name="Goblin"]')
    // React derives mouseenter from mouseout on the element being left.
    act(() => input.dispatchEvent(new window.MouseEvent('mouseout', { bubbles: true, relatedTarget: goblin })))
    assert.deepStrictEqual(selected(), ['Goblin'])
    key('Enter')
    assert.deepStrictEqual(picked, ['Goblin Warrior', 'Goblin'])

    key('Escape')
    assert.strictEqual(input.value, '')
    assert.deepStrictEqual(names(), [])
    assert.strictEqual(input.getAttribute('aria-expanded'), 'false')
  })

  it('new results drop the old highlight', async () => {
    const { search, calls } = deferredSearch()
    mount(search)
    const input = container.querySelector('[data-testid="creature-search"]')
    type('gob')
    await afterDebounce()
    await act(async () => calls[0].resolve([row('Goblin'), row('Goblin Warrior')]))
    act(() => input.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })))
    assert.ok(input.getAttribute('aria-activedescendant'))
    type('gobl')
    await afterDebounce()
    await act(async () => calls[1].resolve([row('Goblin Warrior')]))
    assert.strictEqual(input.getAttribute('aria-activedescendant'), null)
    assert.strictEqual(container.querySelector('[aria-selected="true"]'), null)
  })
  it('the alternate edition is a button: it picks the alternate, not the row (wbup)', async () => {
    const { search, calls } = deferredSearch()
    const picked = []
    mount(search, { onSelect: (r) => picked.push(r.name) })
    type('gob')
    await afterDebounce()
    await act(async () => calls[0].resolve([{ ...row('Goblin'), alternate: { game_id: 'g2', name: 'Goblin', edition: 'legacy' } }]))
    const alt = container.querySelector('[data-testid="search-result-alternate"]')
    assert.strictEqual(alt.tagName, 'BUTTON')
    assert.strictEqual(alt.getAttribute('type'), 'button')
    act(() => alt.click())
    assert.deepStrictEqual(picked, ['Goblin'])
    assert.strictEqual(calls.length, 1)
  })

  it('ariaLabel, inputId and autoFocus reach the input', () => {
    mount(deferredSearch().search, { ariaLabel: 'Add Monster', inputId: 'add-monster', autoFocus: false })
    const input = container.querySelector('[data-testid="creature-search"]')
    assert.strictEqual(input.getAttribute('aria-label'), 'Add Monster')
    assert.strictEqual(input.id, 'add-monster')
    assert.notStrictEqual(document.activeElement, input)
  })

  it('clearOnSelect empties the query and closes the list after a pick', async () => {
    const { search, calls } = deferredSearch()
    const picked = []
    mount(search, { onSelect: (r) => picked.push(r.name), clearOnSelect: true })
    const input = container.querySelector('[data-testid="creature-search"]')
    type('gob')
    await afterDebounce()
    await act(async () => calls[0].resolve([row('Goblin'), row('Goblin Warrior')]))
    act(() => container.querySelector('[data-testid="search-result"]').click())
    assert.deepStrictEqual(picked, ['Goblin'])
    assert.strictEqual(input.value, '')
    assert.deepStrictEqual(names(), [])
    assert.strictEqual(input.getAttribute('aria-expanded'), 'false')
  })

  it('without clearOnSelect a pick leaves the query and list in place', async () => {
    const { search, calls } = deferredSearch()
    mount(search)
    type('gob')
    await afterDebounce()
    await act(async () => calls[0].resolve([row('Goblin')]))
    act(() => container.querySelector('[data-testid="search-result"]').click())
    assert.strictEqual(container.querySelector('[data-testid="creature-search"]').value, 'gob')
    assert.deepStrictEqual(names(), ['Goblin'])
  })
})
