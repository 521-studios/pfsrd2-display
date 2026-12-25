import { describe, it, after, afterEach } from 'node:test'
import assert from 'node:assert'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'

const dom = new JSDOM('<!doctype html><html><body></body></html>')
globalThis.window = dom.window
globalThis.document = dom.window.document
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const { default: TemplatePicker } = await import('../templates/TemplatePicker.js')
const { default: ItemSlotPicker } = await import('../items/ItemSlotPicker.js')
const { default: ItemCard } = await import('../items/ItemCard.js')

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
function mount(el) {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root.render(el))
}
const all = (sel) => [...container.querySelectorAll(sel)]
const twin = (n, extra) => ({ entry_id: `e-${n}`, game_id: 'shared', name: `Twin ${n}`, ...extra })

// quck: two entries can share a game_id. The pickers must still tell them apart.
describe('entries that share a game_id', () => {
  it('TemplatePicker applies the one that was picked', () => {
    const picked = []
    mount(<TemplatePicker templates={[twin(1), twin(2)]} onApply={(t) => picked.push(t.entry_id)} />)
    const select = container.querySelector('select')
    act(() => {
      select.value = 'e-2'
      select.dispatchEvent(new window.Event('change', { bubbles: true }))
    })
    assert.deepStrictEqual(picked, ['e-2'])
  })

  it('ItemSlotPicker gives each its own row and grade choice', async () => {
    const errors = []
    const { error } = console
    console.error = (...a) => errors.push(a.join(' ')) // React reports duplicate keys here
    try {
      const rune = { slot: 'property', grades: [{ level: 1 }, { level: 5 }] }
      const material = { grade_prices: [{ grade: 'low', name: 'Low', level: 2 }, { grade: 'high', name: 'High', level: 9 }] }
      mount(
        <ItemSlotPicker
          eligibility={{ item: { name: 'Sword' }, runes: { property: [twin(1, rune), twin(2, rune)] }, materials: [twin(3, material), twin(4, material)], spells: { holder: 'wand' } }}
          searchSpells={async () => [twin(5), twin(6)]}
          onApply={() => {}}
        />,
      )
      all('[data-testid="grade-open"]').forEach((b) => act(() => b.click()))
      const groups = new Set(all('input[type="radio"]').map((r) => r.name))
      assert.deepStrictEqual([...groups].sort(), ['grade-e-1', 'grade-e-2', 'grade-e-3', 'grade-e-4'])

      const box = container.querySelector('[data-testid="spell-search"]')
      await act(async () => {
        Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(box, 'twin')
        box.dispatchEvent(new window.Event('input', { bubbles: true }))
        await new Promise((r) => setTimeout(r, 400))
      })
      assert.strictEqual(all('[data-testid="apply-spell"]').length, 2)
    } finally {
      console.error = error
    }
    assert.deepStrictEqual(errors.filter((e) => /same key/.test(e)), [])
  })

  it('ItemCard closes a reopened version list when the item changes to the other one', () => {
    const variants = [{ name: 'Lesser' }, { name: 'Greater' }]
    const card = (n) => <ItemCard data={twin(n, { stat_block: { variants } })} variant={0} onVariantChange={() => {}} />
    mount(card(1))
    act(() => container.querySelector('.Monster__variant-change').click())
    assert.strictEqual(container.querySelector('.Monster__variant-change'), null)
    act(() => root.render(card(2)))
    assert.ok(container.querySelector('.Monster__variant-change'))
  })
})
