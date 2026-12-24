import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { JSDOM } from 'jsdom'
import CreatureStatBlock from './CreatureStatBlock.js'

const AC = '/stat_block/defense/ac/value'
const DC = '/stat_block/offense/offensive_actions/0/ability/saving_throw/0'
const creature = (ac, dc) => ({
  name: 'Wolf',
  schema_version: 1.4,
  stat_block: {
    creature_type: { level: 1, traits: [], creature_types: [] },
    senses: { perception: { value: 7 } },
    statistics: { str: 2, dex: 4, con: 1, int: -4, wis: 2, cha: -2 },
    defense: { ac: { value: ac }, saves: { fort: { name: 'Fort', value: 6 }, ref: { name: 'Ref', value: 9 }, will: { name: 'Will', value: 5 } }, hitpoints: [{ hp: 24 }] },
    offense: { speed: { movement: [] }, offensive_actions: [{ name: 'Howl', offensive_action_type: 'ability', ability: { name: 'Howl', text: `Roll a DC ${dc} save.`, saving_throw: [{ dc, save_type: 'Will' }] } }] },
  },
})
const changed = (path) => [{ operations: [{ op: 'replace', path }] }]

describe('focus on an edit button', () => {
  const draw = async (steps) => {
    const { window } = new JSDOM('<button id="other">x</button><div id="root"></div>')
    Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true })
    // Node 21+ has a global navigator; Node 20 (CI) doesn't, and react-dom reads it.
    if (typeof navigator === 'undefined') globalThis.navigator = window.navigator
    const { createRoot } = await import('react-dom/client')
    const root = createRoot(document.getElementById('root'))
    const show = (data, patches) => React.act(() => root.render(
      <CreatureStatBlock data={data} patches={patches} onEdit={() => {}}
        editLabel={(p) => (p === AC ? 'AC' : p === DC ? 'DC' : null)}
        editSpan={(p) => (p === DC ? { field: 'text', start: 7, end: 12 } : null)} />))
    try {
      await steps(show, (label) => document.querySelector(`[aria-label="${label}"]`))
    } finally {
      await React.act(() => root.unmount())
      delete globalThis.window
      delete globalThis.document
      delete globalThis.IS_REACT_ACT_ENVIRONMENT
      if (globalThis.navigator === window.navigator) delete globalThis.navigator
    }
  }

  for (const [label, path, after] of [['AC', AC, creature(16, 20)], ['DC', DC, creature(15, 21)]]) {
    it(`stays when its value becomes changed, and changes back: ${label}`, () => draw(async (show, button) => {
      await show(creature(15, 20))
      button(label).focus()
      await show(after, changed(path))
      assert.ok(button(label).closest('.Monster__changed'))
      assert.ok(document.activeElement === button(label)) // not strictEqual: printing two elements uses gigabytes
      await show(creature(15, 20))
      assert.ok(document.activeElement === button(label))
    }))
  }

  it('is left alone when it is elsewhere', () => draw(async (show) => {
    await show(creature(15, 20))
    document.getElementById('other').focus()
    await show(creature(16, 20), changed(AC))
    assert.strictEqual(document.activeElement.id, 'other')
  }))
})
