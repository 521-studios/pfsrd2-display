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
const { default: Attack } = await import('./Attack.js')
const { DisplayProvider } = await import('../../context/DisplayContext.js')

describe('a Strike\'s damage roll', () => {
  const container = document.querySelector('div')
  const root = createRoot(container)
  after(() => {
    act(() => root.unmount())
    delete globalThis.window
    delete globalThis.document
    if (globalThis.navigator === dom.window.navigator) delete globalThis.navigator
    dom.window.close()
  })

  // ja35: Mask of Norgorber's note replaced its dice, so the roll never said how much.
  it('keeps the dice of a persistent part that has notes', () => {
    const rolls = []
    const damage = [
      { formula: '2d6+8', damage_type: 'slashing', notes: 'plus Grab' },
      { formula: '1d6', damage_type: 'poison', persistent: true, notes: 'see Aspect\'s Agony' },
      { formula: '1d4', damage_type: 'bleed', persistent: true },
      { damage_type: 'fire', persistent: true, notes: 'equal to its level' },
      { formula: '2', damage_type: 'acid', splash: true, notes: 'of the same type' },
    ]
    act(() => root.render(<DisplayProvider value={{ onRoll: (r) => rolls.push(r) }}><Attack attack={{ name: 'Claw', weapon: 'claw', bonus: { bonuses: [10, 5, 0] }, damage }} i={0} /></DisplayProvider>))
    act(() => [...container.querySelectorAll('button')].find((b) => b.textContent === 'Damage').click())
    assert.deepEqual(rolls[0].structuredFormula.formulas, [
      { formula: '2d6+8', label: 'slashing', note: 'plus Grab' },
      { label: 'persistent poison', note: '1d6, see Aspect\'s Agony' },
      { label: 'persistent bleed', note: '1d4' },
      { label: 'persistent fire', note: 'equal to its level' },
      { formula: '2', label: 'acid splash', note: 'of the same type' },
    ])
  })
})
