import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { DisplayProvider } from '../context/DisplayContext.js'
import Skills from '../creatures/components/Skills.js'
import Saves from '../creatures/components/Saves.js'
import Senses from '../creatures/components/Senses.js'
import Attack from '../creatures/components/Attack.js'
import Spells from '../creatures/components/Spells.js'

// bo4y: a line can break beside a button, so a roll shares a nowrap span with its punctuation.
const html = (C, props) => renderToStaticMarkup(
  React.createElement(DisplayProvider, { value: { onRoll: () => {}, monsterName: 'Ghoul' } }, React.createElement(C, props)))
const text = (h) => h.replace(/<[^>]+>/g, '').replace(/\u00a0|&nbsp;/g, ' ')
// The text of each nowrap span; the spans inside one are plain.
const kept = (h) => {
  const out = []
  let depth = 0
  for (const t of h.split(/(<\/?span[^>]*>)/)) {
    if (/^<span/.test(t)) {
      if (depth) depth++
      else if (/Monster__nobreak/.test(t)) { depth = 1; out.push('') }
    } else if (t === '</span>') depth = Math.max(0, depth - 1)
    else if (depth) out[out.length - 1] += text(t)
  }
  return out
}
const mods = [{ name: '+2 vs. magic' }]

describe('punctuation after a roll (bo4y)', () => {
  it('skills', () => {
    const h = html(Skills, { skills: [{ name: 'Medicine', value: 9 }, { name: 'Religion', value: 11 }] })
    assert.deepEqual(kept(h), ['Medicine +9,', 'Religion +11'])
    assert.equal(text(h), 'Skills Medicine +9, Religion +11')
    assert.match(h, /<span class="Monster__skill-name">Medicine<\/span>/) // the name itself may wrap: some are a sentence
  })

  it('saves, their own modifiers before the comma', () => {
    const saves = { fort: { name: 'Fort', value: 9 }, ref: { name: 'Ref', value: 7, modifiers: mods }, will: { name: 'Will', value: 11 } }
    assert.deepEqual(kept(html(Saves, { saves })), ['Fort +9,', 'Ref +7 (+2 vs. magic),', 'Will +11'])
    assert.equal(text(html(Saves, { saves })), 'Fort +9, Ref +7 (+2 vs. magic), Will +11')
    const all = html(Saves, { saves: { ...saves, modifiers: mods } })
    assert.deepEqual(kept(all), ['Fort +9,', 'Ref +7 (+2 vs. magic),', 'Will +11;'])
    assert.equal(text(all), 'Fort +9, Ref +7 (+2 vs. magic), Will +11; +2 vs. magic')
  })

  it('perception', () => {
    const senses = (perception) => html(Senses, { senses: { perception, special_senses: [{ name: 'darkvision' }] } })
    assert.deepEqual(kept(senses({ value: 7 })), ['Perception +7;'])
    assert.equal(text(senses({ value: 7 })), 'Perception +7; darkvision')
    assert.equal(text(senses({ value: 7, modifiers: mods })), 'Perception +7 (+2 vs. magic); darkvision')
  })

  it('the second and third attacks in their brackets', () => {
    const h = html(Attack, { i: 0, attack: { name: 'Melee', weapon: 'jaws', bonus: { bonuses: [9, 4, -1] } } })
    assert.deepEqual(kept(h), ['[+4/-1]'])
  })

  it('a spell attack', () => {
    const spells = (over) => html(Spells, { i: 0, spells: { name: 'Divine', saving_throw: { dc: 20 }, spell_attack: 12, spell_list: [{ level: 1, spells: [] }], ...over } })
    assert.deepEqual(kept(spells()), ['attack +12;'])
    assert.match(text(spells()), /DC 20, attack \+12;/)
    assert.match(text(spells({ spell_attack: 0 })), /DC 20;/)
    assert.doesNotMatch(text(spells({ spell_list: [] })), /;/)
  })
})
