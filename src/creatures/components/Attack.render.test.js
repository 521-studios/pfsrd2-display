import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Attack, { damageLabel } from './Attack.js'

// efi: Attack.js used to compute each damage entry's roll label by MUTATING the prop
// (setLabel wrote d.label onto the shared damage object during render). The label is
// now a pure function used at the read site. These tests lock (1) the label string is
// unchanged, and (2) rendering no longer mutates the props.

describe('damageLabel', () => {
  const attack = { weapon: 'jaws' }
  it('formats weapon + damage type', () => {
    assert.strictEqual(damageLabel(attack, { damage_type: 'piercing' }), 'jaws: (piercing)')
  })
  it('includes persistent and splash before the type, and notes after', () => {
    assert.strictEqual(
      damageLabel(attack, { persistent: true, damage_type: 'fire', splash: true, notes: 'plus 2' }),
      'jaws: (persistent fire splash) plus 2',
    )
  })
  it('omits the parenthetical when there are no types', () => {
    assert.strictEqual(damageLabel(attack, { notes: 'special' }), 'jaws: special')
    assert.strictEqual(damageLabel(attack, {}), 'jaws:')
  })
})

describe('Attack (render)', () => {
  const makeAttack = () => ({
    name: 'Jaws',
    weapon: 'jaws',
    bonus: { bonuses: [10, 5, 0] },
    damage: [{ formula: '1d6', damage_type: 'piercing', notes: 'plus poison' }],
  })

  it('prints its traits in lower case, as the books do, keeping a value\'s case (ak57)', () => {
    const attack = { ...makeAttack(), traits: [{ name: 'Agile' }, { name: 'Deadly', value: 'd10' }, { name: 'Versatile', value: 'P' }] }
    const html = renderToStaticMarkup(<Attack attack={attack} i={0} />)
    assert.match(html, /\(agile, deadly d10, versatile P\)/)
  })

  it('does not mutate the attack prop (no d.label written) while rendering', () => {
    const attack = makeAttack()
    const before = JSON.parse(JSON.stringify(attack))
    renderToStaticMarkup(<Attack attack={attack} i={0} />)
    assert.deepStrictEqual(attack, before, 'render must not add a `label` to the damage prop')
    assert.ok(!('label' in attack.damage[0]), 'the damage entry gains no label key')
  })

  it('still renders the damage formula, type, and notes', () => {
    const html = renderToStaticMarkup(<Attack attack={makeAttack()} i={0} />)
    assert.match(html, /1d6/)
    assert.match(html, /piercing/)
    assert.match(html, /plus poison/)
    assert.match(html, /jaws/)
  })
  // A Lab creature's owner can put anything here, and others view it (bzzy).
  it('never renders the text of an attack without a bonus as HTML', () => {
    const attack = (text) => renderToStaticMarkup(<Attack attack={{ name: 'Melee', weapon: 'jaws', text }} i={0} />)
    const html = attack('**Effect** <img src=q onerror=alert(1)>')
    assert.ok(!html.includes('<img'), html)
    assert.match(html, /<strong>Effect<\/strong> &lt;img/)
    assert.doesNotMatch(attack(undefined), /undefined/)
  })
  // pb8j: "+2 Elite" wraps as one piece, so its highlight never splits across lines.
  it('keeps a bare damage adjustment on one line, but not a typed damage entry', () => {
    const html = renderToStaticMarkup(<Attack attack={{ ...makeAttack(), damage: [{ formula: '2d8', damage_type: 'fire' }, { formula: '+2', notes: 'Elite' }] }} i={0} />)
    assert.match(html, /<span class="Monster__adjustment">.*\+2.* Elite<\/span>/)
    assert.strictEqual(html.match(/Monster__adjustment/g).length, 1)
  })
})
