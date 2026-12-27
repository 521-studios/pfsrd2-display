import { describe, it, after } from 'node:test'
import assert from 'node:assert'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'

const dom = new JSDOM('<!doctype html><html><body><div></div></body></html>')
globalThis.window = dom.window
globalThis.document = dom.window.document
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const { default: CreatureStatBlock } = await import('../CreatureStatBlock.js')

const data = {
  name: 'Wolf', type: 'creature', schema_version: 1.4,
  stat_block: { creature_type: { level: 1, traits: [] }, senses: { perception: { value: 7 } }, statistics: {}, defense: { ac: { value: 15 }, saves: { fort: { value: 6 }, ref: { value: 9 }, will: { value: 5 } }, hitpoints: [{ hp: 24 }] }, offense: { offensive_actions: [] } },
  sections: [{ name: 'Wolf', text: 'Prose.', sections: [{ name: 'Dire Wolves', subtype: 'sidebar', text: 'Bigger.', sections: [{ name: 'Pups', text: 'Smaller.' }] }, { name: 'Wolf Lore', subtype: 'sidebar', text: 'Old.' }] }, { name: 'Winter Wolves', text: 'Cold.' }],
}

describe('sectionEnd', () => {
  const container = document.querySelector('div')
  const root = createRoot(container)
  after(() => {
    act(() => root.unmount())
    delete globalThis.window
    delete globalThis.document
    if (globalThis.navigator === dom.window.navigator) delete globalThis.navigator
    dom.window.close()
  })
  const sidebar = (name) => container.querySelector(`[data-section="${name}"]`)

  it('ends an open section or sidebar with what the consumer gives for it, and keeps it open as that changes', () => {
    const show = (on) => act(() => root.render(<CreatureStatBlock data={data} sectionEnd={(s) => (s.name !== 'Wolf Lore' && s.name !== 'Wolf' ? <button type="button" aria-pressed={on}>Use {s.name}</button> : null)} />))
    show(false)
    assert.equal(container.querySelector('[aria-pressed]'), null) // folded
    act(() => container.querySelectorAll('.Monster__collapsible').forEach((b) => b.click()))
    assert.match(sidebar('Dire Wolves').textContent, /^.*Bigger\.[^]*Use Dire Wolves$/)
    assert.match(sidebar('Pups').textContent, /Smaller\.\s*Use Pups$/) // and one inside a sidebar
    assert.match(sidebar('Winter Wolves').textContent, /Cold\.\s*Use Winter Wolves$/) // a plain section too
    assert.equal(sidebar('Wolf Lore').querySelector('[aria-pressed]'), null)
    const button = container.querySelector('[aria-pressed]')
    show(true)
    assert.equal(container.querySelector('[aria-pressed="true"]'), button)
  })
})
