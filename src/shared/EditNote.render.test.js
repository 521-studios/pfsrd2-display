import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import CreatureStatBlock from '../creatures/CreatureStatBlock.js'

const data = {
  name: 'Wolf', type: 'creature',
  stat_block: {
    creature_type: { level: 1, traits: [] },
    senses: { perception: { value: 7 } },
    statistics: { str: 2, dex: 4, con: 1, int: -4, wis: 2, cha: -2 },
    interaction_abilities: [{ name: 'Howl', text: 'It howls.' }],
    defense: {
      ac: { value: 15 }, saves: { fort: { value: 6 }, ref: { value: 9 }, will: { value: 5 } },
      hitpoints: [{ hp: 24, resistances: [{ name: 'cold', value: 5 }] }],
    },
    offense: {
      speed: { movement: [{ movement_type: 'walk', name: '35 feet', value: 35 }] },
      offensive_actions: [
        { offensive_action_type: 'attack', attack: { name: 'Melee', weapon: 'jaws', bonus: { bonuses: [9, 4, -1] }, damage: [{ formula: '1d6+2' }] } },
        { offensive_action_type: 'spells', spells: { name: 'Primal Innate Spells', saving_throw: { dc: 17 }, spell_list: [] } },
        { offensive_action_type: 'ability', ability: { name: 'Pack Attack', text: 'More damage.' } },
      ],
    },
  },
}
const html = (more) => renderToStaticMarkup(<CreatureStatBlock data={data} {...more} />)
const PARTS = ['interaction_abilities/0', 'defense/hitpoints/0/resistances/0', 'offense/offensive_actions/0', 'offense/offensive_actions/1', 'offense/offensive_actions/2/ability'].map((p) => `/stat_block/${p}`)

describe('editNote', () => {
  it('puts a button after each kind of part, once, at the path the part is edited by', () => {
    for (const part of PARTS) {
      const asked = []
      const out = html({ onEdit: () => {}, editing: part, editNote: (path) => { asked.push(path); return path === part ? 'check its numbers' : null } })
      assert.equal(out.split('class="Monster__edit-note"').length, 2, part)
      assert.match(out, /aria-expanded="true">check its numbers<\/button>/)
      assert.ok(PARTS.every((p) => asked.includes(p)))
    }
  })
  it("changes nothing without onEdit, or with no note", () => {
    assert.equal(html({ editNote: () => 'check its numbers' }), html())
    assert.equal(html({ onEdit: () => {}, editNote: () => null }), html())
  })
})
