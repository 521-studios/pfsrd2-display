import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Gear from './Gear.js'

const line = (...gear) => renderToStaticMarkup(<Gear gear={gear} />).replace(/<[^>]+>/g, '')
const rune = (choices) => ({ game_id: 'x', entry_type: 'equipment', ...(choices && { choices }) })

describe('Items line: what a rune was made for (aafrv)', () => {
  it('goes after the rune’s name', () => {
    assert.equal(line({ name: '+2 resilient greater energy-resistant full plate', runes: [rune(), rune(), rune({ damage_type: 'fire' })] }, { name: 'club' }),
      'Items +2 resilient greater energy-resistant (fire) full plate, club')
    assert.equal(line({ name: '+1 striking bane longsword', runes: [rune({ creature_trait: ['fungus', 'plant'] })] }), 'Items +1 striking bane (fungus and plant) longsword')
  })
  it('goes to each of several, in order', () => {
    assert.equal(line({ name: 'energy-resistant energy-absorbing chain mail', runes: [rune({ damage_type: 'cold' }), rune({ damage_type: 'acid' })] }),
      'Items energy-resistant (cold) energy-absorbing (acid) chain mail')
  })
  it('goes last when it can’t be told whose it is', () => {
    assert.equal(line({ name: 'energy-resistant energy-resistant chain mail', runes: [rune(), rune({ damage_type: 'cold' })] }), 'Items energy-resistant energy-resistant chain mail (cold)')
    assert.equal(line({ name: 'attuned staff', runes: [rune({ constructor: 'occult' })] }), 'Items attuned staff (occult)')
  })
  it('leaves other names, and odd data, as they are', () => {
    assert.equal(line({ name: 'dragon-bane blade', runes: [rune()] }, { name: 'rope', runes: 'x' }, { name: 'bane axe', runes: [null, rune({ creature_trait: [] }), rune({ creature_trait: 3 })] }),
      'Items dragon-bane blade, rope, bane axe')
    assert.equal(line({ name: 'full plate', runes: [{ choices: 'fire' }, { choices: null }] }), 'Items full plate')
  })
  it('isn’t said twice when the name has it', () => {
    assert.equal(line({ name: 'energy-resistant (fire) full plate', runes: [rune({ damage_type: 'fire' })] }), 'Items energy-resistant (fire) full plate')
  })
})
