import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { JSDOM } from 'jsdom'
import { renderToStaticMarkup } from 'react-dom/server'
import CreatureStatBlock from '../creatures/CreatureStatBlock.js'

const wolf = {
  name: 'Wolf',
  schema_version: 1.4,
  stat_block: {
    creature_type: { level: 1, traits: [{ name: 'Animal' }], creature_types: ['Animal', 'Beast'] },
    senses: { perception: { value: 7 } },
    statistics: { str: 2, dex: 4, con: 1, int: -4, wis: 2, cha: -2, skills: [{ name: 'Stealth', value: 7, link: { 'game-obj': 'Skills', aonid: 1, name: 'Stealth' } }] },
    defense: {
      ac: { value: 15 },
      saves: { fort: { name: 'Fort', value: 6 }, ref: { name: 'Ref', value: 9 }, will: { name: 'Will', value: 5 } },
      hitpoints: [{ hp: 24, resistances: [{ name: 'fire', value: 5 }, { name: 'cold', value: 5, link: { 'game-obj': 'Conditions', aonid: 1, name: 'cold' } }] }],
    },
    offense: {
      speed: { movement: [] },
      offensive_actions: [
        { name: 'Melee', offensive_action_type: 'attack', attack: { name: 'Melee', weapon: 'jaws', bonus: { bonuses: [9, 4, -1] }, damage: [{ formula: '1d6+2' }] } },
        { name: 'Howl', offensive_action_type: 'ability', ability: { name: 'Howl', text: 'Loud.' } },
      ],
    },
  },
}
const html = (props) => renderToStaticMarkup(<CreatureStatBlock data={wolf} onRoll={() => {}} onOpenLink={() => {}} {...props} />)
const edits = (props) => [...new JSDOM(html({ onEdit: () => {}, ...props })).window.document.querySelectorAll('.Monster__edit')]

describe('edit buttons', () => {
  it('are absent without both props, or when editLabel gives null', () => {
    const plain = html()
    assert.ok(!plain.includes('Monster__edit'))
    assert.strictEqual(html({ editLabel: () => 'x' }), plain)
    assert.strictEqual(html({ onEdit: () => {} }), plain)
    assert.strictEqual(html({ onEdit: () => {}, editLabel: () => null }), plain)
  })

  it('wrap every value but no block, and hold no other control', () => {
    const paths = []
    const els = edits({ editLabel: (p) => { paths.push(p); return `change ${p}` } })
    for (const p of ['/stat_block/creature_type/traits/0', '/stat_block/creature_type/creature_types', '/stat_block/defense/ac/value', '/stat_block/statistics/str', '/stat_block/defense/hitpoints/0/hp',
      '/stat_block/defense/hitpoints/0/resistances/1', '/stat_block/offense/offensive_actions/0/attack/bonus/bonuses']) assert.ok(paths.includes(p), p)
    assert.ok(!paths.includes('/stat_block/offense/offensive_actions/1'))
    assert.strictEqual(els.length, new Set(paths).size)
    for (const el of els) assert.strictEqual(el.querySelector('button, .Monster__roll, div'), null, el.outerHTML)
  })

  it('sit inside the highlight of a changed value', () => {
    const patches = [{ template_name: 'Elite', operations: [{ op: 'replace', path: '/stat_block/defense/ac/value', value: 15 }] }]
    const [el] = edits({ patches, editing: '/stat_block/defense/ac/value', editLabel: (p) => (p.endsWith('/ac/value') ? 'AC 15, change' : null) })
    assert.strictEqual(el.textContent, '15')
    assert.strictEqual(el.getAttribute('aria-label'), 'AC 15, change')
    assert.strictEqual(el.getAttribute('aria-expanded'), 'true')
    assert.ok(el.parentElement.classList.contains('Monster__changed'))
  })

  it('leave the comma between resistances outside', () => {
    const [fire] = edits({ editLabel: (p) => (p.endsWith('/resistances/0') ? 'fire' : null) })
    assert.strictEqual(fire.textContent, 'fire 5')
    assert.strictEqual(fire.nextSibling.textContent, ',') // 0m3x: the space after it sits outside the item's span
  })
})
