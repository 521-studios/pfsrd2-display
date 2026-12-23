import { describe, it, after } from 'node:test'
import assert from 'node:assert'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'

const dom = new JSDOM('<!doctype html><html><body></body></html>')
globalThis.window = dom.window
globalThis.document = dom.window.document
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const { default: CreatureSearch } = await import('./CreatureSearch.js')
after(() => {
  delete globalThis.window
  delete globalThis.document
  if (globalThis.navigator === dom.window.navigator) delete globalThis.navigator
  dom.window.close()
})
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

// fm8k: `current` marks the open entry's row; onFilterCount reports set filters.
describe('TypeAhead current + onFilterCount (fm8k)', () => {
  it('marks the current row and reports the filter count', async () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    const counts = []
    const results = [{ game_id: 'a', name: 'Alpha' }, { game_id: 'b', name: 'Beta' }]
    await act(async () => {
      root.render(<CreatureSearch search={async () => results} onSelect={() => {}} levelFilter debounceMs={5} current="b" onFilterCount={(n) => counts.push(n)} />)
    })
    const input = container.querySelector('input[data-testid="creature-search"]')
    const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    await act(async () => {
      setValue.call(input, 'al')
      input.dispatchEvent(new window.Event('input', { bubbles: true }))
    })
    await act(() => wait(30))
    const rows = [...container.querySelectorAll('[data-testid="search-result"]')]
    assert.deepStrictEqual(rows.map((r) => r.getAttribute('aria-current')), [null, 'true'])
    assert.ok(rows[1].className.includes('CreatureSearch__result--current'))
    assert.match(rows[1].textContent, /Beta · open/) // real text, not CSS ::after
    assert.doesNotMatch(rows[0].textContent, /open/)
    assert.strictEqual(counts[0], 0)
    const min = container.querySelector('.CreatureSearch__filters input')
    await act(async () => {
      setValue.call(min, '3')
      min.dispatchEvent(new window.Event('input', { bubbles: true }))
    })
    assert.strictEqual(counts.at(-1), 1)
    const max = container.querySelectorAll('.CreatureSearch__filters input')[1]
    await act(async () => {
      setValue.call(max, '5')
      max.dispatchEvent(new window.Event('input', { bubbles: true }))
    })
    assert.strictEqual(counts.at(-1), 1) // min + max is one Level control
    await act(async () => {
      setValue.call(min, '')
      min.dispatchEvent(new window.Event('input', { bubbles: true }))
      setValue.call(max, '')
      max.dispatchEvent(new window.Event('input', { bubbles: true }))
    })
    assert.strictEqual(counts.at(-1), 0) // and back down
    act(() => root.unmount())
    container.remove()
  })
})
