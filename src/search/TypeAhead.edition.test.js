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
const { leadWith, leadFor } = await import('./editions.js')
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
    assert.deepStrictEqual(s.seen.picked, [{ ...missile, alternate: barrage }, { ...barrage, alternate: missile }])
    await s.close()
  })

  it('a row with several counterparts names each, opens the one pressed, and marks the open one', async () => {
    const wish = { entry_id: 'wi', name: 'Wish', type: 'spells', level: 10, edition: 'legacy' }
    const miracle = { entry_id: 'mi', name: 'Miracle', type: 'spells', level: 10, edition: 'legacy' }
    const manifestation = { entry_id: 'ma', name: 'Manifestation', type: 'spells', level: 10, edition: 'remastered' }
    const s = await open((props) => <CreatureSearch {...props} current="mi" search={async () => [{ ...manifestation, alternates: [wish, miracle] }]} />)
    assert.deepStrictEqual(s.other(), ['↔ Wish (legacy)', '↔ Miracle (legacy) · open'])
    await s.click(s.all('search-result-alternate')[1])
    assert.deepStrictEqual(s.seen.picked, [{ ...miracle, alternates: [manifestation, wish] }])
    await s.close()
  })

  it('without the props, there is no toggle and the rows are as the search sent them', async () => {
    const s = await open((props) => <CreatureSearch {...props} />)
    assert.deepStrictEqual(s.names(), ['Force Barrage', 'Drow Fighter', 'Goblin Club'])
    assert.strictEqual(s.all('edition-legacy').length, 0)
    await s.close()
  })

  it('keeps the keyboard on the same pair, and marks the row when either half is open', async () => {
    const Host = (props) => {
      const [edition, setEdition] = useState('remastered')
      return <CreatureSearch {...props} edition={edition} onEditionChange={setEdition} current="mm" />
    }
    const s = await open((props) => <Host {...props} />)
    const row = () => s.all('search-result')[0]
    assert.strictEqual(row().getAttribute('aria-current'), 'true')
    assert.deepStrictEqual(s.other(), ['↔ Magic Missile (legacy) · open'])
    await act(async () => document.querySelector('input').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })))
    const before = row()
    await s.click(s.all('edition-legacy')[0])
    assert.ok(row() === before, 'the row stays in place') // strictEqual would print the whole page
    assert.strictEqual(row().getAttribute('aria-selected'), 'true')
    assert.match(row().textContent, /^Magic Missile · open/)
    assert.deepStrictEqual(s.other(), ['↔ Force Barrage (remastered)'])
    await s.close()
  })

  it('a filter set in the search leads with the half that fits it, and the host can put a button beside the toggle', async () => {
    const s = await open((props) => (
      <CreatureSearch {...props} search={async () => [{ ...barrage, level: 18, alternate: { ...missile, level: 17 } }]} levelFilter edition="remastered" onEditionChange={() => {}} besideEdition={<button data-testid="beside">Filters</button>} />
    ))
    assert.deepStrictEqual(s.names(), ['Force Barrage'])
    const max = s.all('CreatureSearch-level-max')[0]
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(max, '17')
      max.dispatchEvent(new window.Event('input', { bubbles: true }))
    })
    await act(() => new Promise((r) => setTimeout(r, 20)))
    assert.deepStrictEqual(s.names(), ['Magic Missile'])
    assert.strictEqual(s.all('beside').length, 1)
    assert.strictEqual(document.querySelectorAll('.CreatureSearch--editions').length, 1) // the 44px rule's hook
    await s.close()
  })

  it('leadWith swaps only a pair, and keeps what each half says about itself', () => {
    const row = { ...barrage, matched_variant: 'x', alternate: missile }
    assert.deepStrictEqual(leadWith(row, 'legacy'), { ...missile, alternate: { ...barrage, matched_variant: 'x' } })
    assert.strictEqual(leadWith(row, 'remastered'), row)
    assert.strictEqual(leadWith(drow, 'remastered'), drow)
  })

  it('leadWith takes a list: the first half of the edition on top, the rest under it, never one marked as not fitting', () => {
    const [wish, miracle] = [{ name: 'Wish', edition: 'legacy' }, { name: 'Miracle', edition: 'legacy' }]
    const manifestation = { name: 'Manifestation', edition: 'remastered' }
    const row = { ...manifestation, alternates: [wish, miracle] }
    assert.deepStrictEqual(leadWith(row, 'legacy'), { ...wish, alternates: [manifestation, miracle] })
    assert.strictEqual(leadWith(row, 'remastered'), row)
    const lead = (r, edition) => leadWith(r, edition).name
    assert.strictEqual(lead({ ...manifestation, alternates: [{ ...wish, fits: false }, miracle] }, 'legacy'), 'Miracle')
    assert.strictEqual(lead({ ...manifestation, fits: false, alternates: [wish] }, 'remastered'), 'Wish')
    assert.strictEqual(leadFor({ ...manifestation, fits: false, alternates: [wish] }, undefined).name, 'Manifestation')
  })

  it('a trait or level filter that fits one half only makes that half lead', () => {
    const vansidieth = { name: 'Vansidieth', level: 18, edition: 'remastered', traits: ['Demon', 'Unholy'] }
    const marilith = { name: 'Marilith', level: 17, edition: 'legacy', traits: ['Evil', 'Demon'] }
    const row = { ...vansidieth, alternate: marilith }
    const lead = (edition, filters) => leadFor(row, edition, filters).name
    assert.strictEqual(lead('remastered', { traits: ['evil'] }), 'Marilith')
    assert.strictEqual(lead('legacy', { traits: ['Unholy'] }), 'Vansidieth')
    assert.strictEqual(lead('remastered', { traits: [], levelMin: '', levelMax: '17' }), 'Marilith')
    assert.strictEqual(lead('legacy', { traits: ['Demon'], levelMin: '10', levelMax: '20' }), 'Marilith')
    assert.strictEqual(lead(undefined, { traits: ['Evil'] }), 'Vansidieth', 'off: as the API sent it')
    // An item whose versions span levels fits when any of them does.
    const rune = { name: 'Flaming', level: 8, level_min: 8, level_max: 15, edition: 'remastered', alternate: { name: 'Old', level: 8, edition: 'legacy' } }
    assert.strictEqual(leadFor(rune, 'legacy', { levelMin: '12' }).name, 'Flaming')
  })
})
