import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ItemCard from './ItemCard.js'

// A customized weapon: Striking bumped the dice (2d6) and Potency added an item
// attack bonus. ItemCard must render the offense (so the change is visible) and
// highlight exactly the fields the patches touched.
const rapier = {
  name: 'Sting',
  stat_block: {
    traits: [{ name: 'Finesse', classes: ['trait'] }],
    offense: {
      weapon_modes: [
        {
          hands: '1',
          damage: [{ damage_type: 'piercing', dice_count: 2, die_size: 6, formula: '2d6' }],
          modifiers: [{ type: 'bonus', subtype: 'attack', bonus_type: 'item', bonus_value: 1 }],
        },
      ],
    },
  },
}

const patches = [
  {
    change_category: 'rune',
    template_name: 'Striking',
    operations: [{ op: 'replace', path: '/stat_block/offense/weapon_modes/0/damage/0/formula', value: '2d6' }],
  },
  {
    change_category: 'rune',
    template_name: 'Weapon Potency (+1)',
    operations: [{ op: 'add', path: '/stat_block/offense/weapon_modes/0/modifiers/-' }],
  },
]

describe('ItemCard offense rendering + highlighting', () => {
  it('renders the damage line and attack bonus', () => {
    const html = renderToStaticMarkup(React.createElement(ItemCard, { data: rapier }))
    assert.match(html, /Damage/)
    assert.match(html, /2d6 piercing/)
    assert.match(html, /Attack/)
    assert.match(html, /\+1 item bonus/)
  })

  it('highlights the damage formula and the attack modifier when patched', () => {
    const html = renderToStaticMarkup(React.createElement(ItemCard, { data: rapier, patches }))
    // Both the striking-changed formula and the potency-added modifier carry the
    // change class; the un-patched name/traits do not.
    const changedCount = (html.match(/Monster__changed/g) || []).length
    assert.ok(changedCount >= 2, `expected >=2 highlighted fields, got ${changedCount}: ${html}`)
    // The striking-changed damage carries the highlight (attributed to Striking).
    assert.match(html, /Monster__changed" title="Modified by Striking"/)
    assert.match(html, /Monster__changed" title="Modified by Weapon Potency \(\+1\)"/)
  })

  it('renders nothing highlighted without patches', () => {
    const html = renderToStaticMarkup(React.createElement(ItemCard, { data: rapier }))
    assert.doesNotMatch(html, /Monster__changed/)
  })

  it('renders a holder’s slotted spell', () => {
    const wand = {
      name: 'Wand of Fireball',
      stat_block: { traits: [], spell_slots: { holder: 'wand', spell: { name: 'Fireball', rank: 3 } } },
    }
    const html = renderToStaticMarkup(React.createElement(ItemCard, { data: wand }))
    assert.match(html, /Spell/)
    assert.match(html, /Fireball/)
    assert.match(html, /rank 3/)
  })

  it('omits offense/spell sections for a plain item', () => {
    const gear = { name: 'Backpack', stat_block: { traits: [], bulk: { text: '1' } } }
    const html = renderToStaticMarkup(React.createElement(ItemCard, { data: gear }))
    assert.doesNotMatch(html, /Monster__weapon-mode/)
    assert.doesNotMatch(html, /Monster__spell-slot/)
  })

  it('renders item_category/item_subcategory as badges (as prominent as traits)', () => {
    const rune = {
      name: 'Flaming',
      stat_block: {
        traits: [{ name: 'Magical', classes: ['trait'] }],
        item_category: 'Runes',
        item_subcategory: 'Weapon Property Runes',
      },
    }
    const html = renderToStaticMarkup(React.createElement(ItemCard, { data: rune }))
    assert.match(html, /Monster__trait--category[^>]*>Runes</)
    assert.match(html, /Monster__trait--subcategory[^>]*>Weapon Property Runes</)
  })

  it('omits the category row when neither field is present', () => {
    const gear = { name: 'Backpack', stat_block: { traits: [] } }
    const html = renderToStaticMarkup(React.createElement(ItemCard, { data: gear }))
    assert.doesNotMatch(html, /Monster__categories/)
  })

  it('renders a category-only item (no subcategory) with just the category badge', () => {
    const item = { name: 'Mystery', stat_block: { traits: [], item_category: 'Artifacts' } }
    const html = renderToStaticMarkup(React.createElement(ItemCard, { data: item }))
    assert.match(html, /Monster__trait--category[^>]*>Artifacts</)
    assert.doesNotMatch(html, /Monster__trait--subcategory/)
  })

  // The API's shape: the first rune adds the whole list, later ones append.
  it('lists applied runes and highlights each one the patches added (6cpk)', () => {
    const item = { name: 'Longsword', stat_block: { runes: [{ name: 'Weapon Potency (+1)', level: 2 }, { name: 'Flaming', level: 8 }] } }
    const runePatches = [
      { change_category: 'rune', template_name: 'Weapon Potency (+1)', operations: [{ op: 'add', path: '/stat_block/runes', value: [{ name: 'Weapon Potency (+1)' }] }] },
      { change_category: 'rune', template_name: 'Flaming', operations: [{ op: 'add', path: '/stat_block/runes/-', value: { name: 'Flaming' } }] },
    ]
    const html = renderToStaticMarkup(React.createElement(ItemCard, { data: item, patches: runePatches }))
    assert.match(html, /data-testid="item-runes"/)
    assert.match(html, /title="Modified by Weapon Potency \(\+1\)"[^>]*>Weapon Potency \(\+1\)</)
    assert.match(html, /title="Modified by Flaming"[^>]*>Flaming</)
    // No runes → no line.
    assert.doesNotMatch(renderToStaticMarkup(React.createElement(ItemCard, { data: { name: 'Club', stat_block: {} } })), /item-runes/)
  })

  it('highlights the level and price a rune changed (7r9w)', () => {
    const item = { name: 'Longsword', stat_block: { level: 8, price: { text: '536 gp' }, runes: [{ name: 'Flaming' }] } }
    const p = [{ template_name: 'Flaming', operations: [
      { op: 'add', path: '/stat_block/runes', value: [{ name: 'Flaming' }] },
      { op: 'replace', path: '/stat_block/level', value: 8 },
      { op: 'replace', path: '/stat_block/price', value: { text: '536 gp' } },
    ] }]
    const html = renderToStaticMarkup(React.createElement(ItemCard, { data: item, patches: p }))
    assert.match(html, /title="Modified by Flaming"[^>]*>Item 8</)
    assert.match(html, /title="Modified by Flaming"[^>]*>536 gp</)
    // Untouched → plain.
    const plain = renderToStaticMarkup(React.createElement(ItemCard, { data: item }))
    assert.doesNotMatch(plain, /Monster__changed/)
  })
})
