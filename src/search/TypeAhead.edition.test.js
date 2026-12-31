import { describe, it, after } from 'node:test'
import assert from 'node:assert'
import { JSDOM } from 'jsdom'
import React, { act, useState } from 'react'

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

const missile = { entry_id: 'mm', name: 'Magic Missile', type: 'spells', level: 1, edition: 'legacy' }
const barrage = { entry_id: 'fb', name: 'Force Barrage', type: 'spells', level: 1, edition: 'remastered' }
const drow = { entry_id: 'df', name: 'Drow Fighter', type: 'monsters', level: 1, edition: 'legacy' }
const club = { entry_id: 'gc', name: 'Goblin Club', type: 'feats', level: 9, edition: 'remastered' }

// Types a query and returns what the list shows, `searches` made and `picked` entries.
async function open(element) {
  const box = document.body.appendChild(document.createElement('div'))
  const root = createRoot(box)
  const seen = { searches: 0, picked: [] }
  const search = async () => { seen.searches++; return [{ ...barrage, alternate: missile }, drow, club] }
  await act(async () => root.render(element({ search, onSelect: (r) => seen.picked.push(r), debounceMs: 1 })))
  const input = box.querySelector('input')
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, 'ma')
    input.dispatchEvent(new window.Event('input', { bubbles: true }))
  })
  await act(() => new Promise((r) => setTimeout(r, 20)))
  const all = (id) => [...box.querySelectorAll(`[data-testid="${id}"]`)]
  return {
    seen, all,
    names: () => all('search-result').map((r) => r.dataset.name),
    other: () => all('search-result-alternate').map((b) => b.textContent),
    click: (el) => act(async () => el.click()),
    close: () => act(() => root.unmount()),
  }
}

describe('Remastered / Legacy toggle (nj4bp)', () => {
  it('swaps which edition leads a pair, without searching again, and hides nothing', async () => {
    const Host = (props) => {
      const [edition, setEdition] = useState('remastered')
      return <CreatureSearch {...props} edition={edition} onEditionChange={setEdition} />
    }
    const s = await open((props) => <Host {...props} />)
    const pressed = () => ['remastered', 'legacy'].map((e) => s.all(`edition-${e}`)[0].getAttribute('aria-pressed'))
    assert.deepStrictEqual(s.names(), ['Force Barrage', 'Drow Fighter', 'Goblin Club'])
    assert.deepStrictEqual(s.other(), ['↔ Magic Missile (legacy)'])
    assert.deepStrictEqual(pressed(), ['true', 'false'])

    await s.click(s.all('edition-legacy')[0])
    assert.deepStrictEqual(s.names(), ['Magic Missile', 'Drow Fighter', 'Goblin Club'])
    assert.deepStrictEqual(s.other(), ['↔ Force Barrage (remastered)'])
    assert.deepStrictEqual(pressed(), ['false', 'true'])
    assert.strictEqual(s.seen.searches, 1)

    await s.click(s.all('search-result')[0])
    await s.click(s.all('search-result-alternate')[0])
    assert.deepStrictEqual(s.seen.picked, [{ ...missile, alternate: barrage }, barrage])
    await s.close()
  })

  it('without the props, there is no toggle and the rows are as the search sent them', async () => {
    const s = await open((props) => <CreatureSearch {...props} />)
    assert.deepStrictEqual(s.names(), ['Force Barrage', 'Drow Fighter', 'Goblin Club'])
    assert.strictEqual(s.all('edition-legacy').length, 0)
    await s.close()
  })
})
