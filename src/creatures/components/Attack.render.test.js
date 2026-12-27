import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Attack, { damageLabel } from './Attack.js'
import { DisplayProvider } from '../../context/DisplayContext.js'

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

const AT = '/stat_block/offense/offensive_actions/3/attack'
const pincer = {
  name: 'Melee', weapon: 'pincer', action_type: { name: 'One Action' }, bonus: { bonuses: [27, 22, 17] },
  traits: [{ name: 'Deadly', value: '2d10' }, { name: 'Magical' }, { name: 'Reach', value: '10 feet' }],
  damage: [{ formula: '2d12+14', damage_type: 'slashing' }, { formula: '1d6', damage_type: 'bleed', persistent: true }, { effect: 'Grab' }],
}
const draw = (attack, value = {}) => renderToStaticMarkup(<DisplayProvider value={{ monsterName: 'Glabrezu', ...value }}><Attack attack={attack} i={3} /></DisplayProvider>)
const editing = { onEdit: () => {}, editLabel: (path) => `edit ${path}` }
const text = (html) => html.replace(/<[^>]*>/g, '').replace(/&nbsp;|\u00a0/g, ' ')
const paths = (html) => [...html.matchAll(/data-edit="([^"]*)"/g)].map((m) => m[1].replace(AT, ''))
const line = (traits, damage) => new RegExp(`pincer \\+27 \\[\\+22/\\+17\\]${traits.replace(/[()+]/g, '\\$&')} +Damage ${damage.replace(/[+]/g, '\\$&')}$`)

describe('Attack (editing)', () => {
  it('prints as the book does, with nothing to press, for an app that edits nothing', () => {
    const html = draw(pincer)
    assert.match(text(html), line(' (deadly 2d10, magical, reach 10 feet),', '2d12+14 slashing, 1d6 persistent bleed,  Grab'))
    assert.doesNotMatch(html, /<button/)
    assert.doesNotMatch(text(draw({ ...pincer, damage: [] })), /Damage/)
    assert.doesNotMatch(text(draw({ ...pincer, traits: [] })), /[(),]\s*$|\(/)
  })

  it('offers each trait and damage part, and a plus in the brackets and after the damage', () => {
    const html = draw(pincer, editing)
    assert.deepStrictEqual(paths(html).slice(1), ['/bonus/bonuses', '/traits/0', '/traits/1', '/traits/2', '/traits/-', '/damage/0', '/damage/1', '/damage/2', '/damage/-'])
    // Without the two pluses it's the same text.
    assert.strictEqual(text(html).replace(' +)', ')').replace(/ \+$/, ''), text(draw(pincer)))
  })

  it('marks the plus that a bracket closes after, and no other', () => {
    assert.strictEqual(draw(pincer, editing).match(/Monster__add--inside" data-edit="[^"]*\/traits\/-"/g)?.length, 1)
    assert.strictEqual(draw(pincer, editing).match(/Monster__add--inside/g).length, 1)
    assert.doesNotMatch(draw({ ...pincer, traits: [] }, editing), /Monster__add--inside/)
  })

  it('offers only what the app has a label for', () => {
    assert.deepStrictEqual(paths(draw(pincer, { ...editing, editLabel: (p) => (p.endsWith('/traits/1') ? 'magical' : null) })), ['/traits/1'])
  })

  it('keeps both pluses when the lists are empty or missing, without brackets', () => {
    for (const none of [{ traits: [], damage: [] }, { traits: undefined, damage: undefined }]) {
      const html = draw({ ...pincer, ...none }, editing)
      assert.deepStrictEqual(paths(html).slice(2), ['/traits/-', '/damage/-'])
      assert.match(text(html), /\[\+22\/\+17\] \+ Damage \+$/)
    }
  })

  it('has no plus on a Strike that is only text', () => {
    const html = draw({ name: 'Ranged', weapon: 'bomb', text: 'varies by bomb' }, editing)
    assert.deepStrictEqual(paths(html), ['/stat_block/offense/offensive_actions/3'])
  })

  it('names repeats by one place in the list, as before', () => {
    const elite = { formula: '+2', notes: 'Elite' }
    assert.deepStrictEqual(paths(draw({ ...pincer, damage: [elite, elite, { effect: 'Grab' }] }, editing)).filter((p) => p.startsWith('/damage')), ['/damage/1', '/damage/2', '/damage/-'])
  })
})
