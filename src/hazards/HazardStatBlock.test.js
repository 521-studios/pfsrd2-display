import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import HazardStatBlock from './HazardStatBlock.js'

describe('HazardStatBlock', () => {
  it('renders a complex haunt with a stealth modifier and no physical defenses', () => {
    // Stonescale Spirits shape: a haunt has no AC/HP; stealth is a modifier (complex).
    const doc = {
      hazard: {
        name: 'Stonescale Spirits', level: 1, complexity: 'Complex',
        traits: [{ name: 'Haunt' }, { name: 'Magical' }],
        stealth: { value: 8, proficiency: 'trained' },
        description: 'Vengeful spirits.',
        disable: 'DC 18 Religion to quiet the spirits',
        routine: 'The spirits attack.',
        abilities: [{ ability_type: 'ability', name: 'Vengeful Assault', effect: 'psychic damage' }],
      },
    }
    const html = renderToStaticMarkup(React.createElement(HazardStatBlock, { data: doc }))
    assert.match(html, /Stonescale Spirits/)
    assert.match(html, /Hazard 1/)
    assert.match(html, /Stealth[^<]*<\/strong>\+8 \(trained\)/) // modifier form, signed
    assert.match(html, /Disable/)
    assert.match(html, /Vengeful Assault/) // ability rendered
    // No physical defenses → no AC/HP lines
    assert.doesNotMatch(html, /Monster__hazard-defense/)
  })

  it('sets a spell in the stealth note in italics, and opens it (d0gtr)', () => {
    const hazard = { name: 'Dragon Pillar', level: 6, stealth: { value: 0, note: 'or *detect magic*' }, links: [{ 'game-obj': 'Spells', aonid: 66, name: 'detect magic' }] }
    const draw = (props) => renderToStaticMarkup(React.createElement(HazardStatBlock, { data: { hazard }, ...props }))
    assert.match(draw().replace(/<(?!\/?em)[^>]*>/g, ''), /Stealth \+0 or <em>detect magic<\/em>/)
    assert.match(renderToStaticMarkup(<HazardStatBlock data={{ hazard: { name: 'Bomb', stealth: { note: 'as Oggvurm' } } }} />), /Stealth <\/strong>.*as Oggvurm/)
    assert.match(draw({ get: async () => ({}) }), /<em>.*<button[^>]*class="Monster__link"[^>]*>detect magic<\/button>/)
  })

  it('renders a simple trap with a stealth DC, AC/HP/hardness/BT, and an attack', () => {
    const doc = {
      hazard: {
        name: 'Spike Launcher', level: 1, complexity: 'Simple',
        traits: [{ name: 'Trap' }, { name: 'Mechanical' }],
        stealth: { dc: 20, proficiency: 'trained' },
        disable: 'DC 16 Thievery',
        ac: 16, hardness: 8, hp: 32, bt: 16,
        saves: [{ name: 'Fort', value: 9 }, { name: 'Reflex', value: 12 }],
        immunities: [{ name: 'fire' }],
        weaknesses: [{ name: 'cold', value: 5 }],
        attacks: [{ name: 'spike', attack_type: 'ranged', weapon: 'spike',
          bonus: { bonuses: [11] }, // a single (no-MAP) bonus
          damage: [{ formula: '2d6+3', damage_type: 'piercing' }] }],
      },
    }
    const html = renderToStaticMarkup(React.createElement(HazardStatBlock, { data: doc }))
    assert.match(html, /Stealth[^<]*<\/strong>DC 20/) // DC form
    assert.match(html, /AC[^<]*<\/strong>16/)
    assert.match(html, /Hardness[^<]*<\/strong>8/)
    assert.match(html, /HP[^<]*<\/strong>32 \(BT 16\)/)
    assert.match(html, /Immunities[^<]*<\/strong>[\s\S]*fire/)
    assert.match(html, /Weaknesses[^<]*<\/strong>[\s\S]*cold/)
    // Single-bonus attack renders +11 with NO "[undefined/undefined]" MAP bracket.
    assert.match(html, /\+11/)
    assert.doesNotMatch(html, /undefined/)
    assert.match(html, /2d6\+3 piercing/)
  })

  it('prints all of a damage part: persistent, splash, its effect and its note (533s)', () => {
    const line = (...damage) => {
      const data = { name: 'X', level: 1, attacks: [{ attack_type: 'melee', weapon: 'saw', bonus: { bonuses: [9] }, damage }] }
      return renderToStaticMarkup(<HazardStatBlock data={data} />).match(/Damage <\/strong>([^<]*)/)[1]
    }
    assert.equal(line({ formula: '2d6', damage_type: 'slashing' }, { formula: '1d8', damage_type: 'bleed', persistent: true, notes: 'on a critical hit' }), '2d6 slashing plus 1d8 persistent bleed (on a critical hit)')
    assert.equal(line({ formula: '1d4', damage_type: 'cold', persistent: true, notes: 'no multiple attack penalty' }), '1d4 persistent cold; no multiple attack penalty')
    assert.equal(line({ formula: '1d8+3' }, { effect: 'flesset poison; no multiple attack penalty' }), '1d8+3 plus flesset poison; no multiple attack penalty')
    assert.equal(line({ formula: '2', damage_type: 'acid', splash: true }), '2 splash acid')
  })

  // ojsas: 521-Design's order, from the printed books.
  const said = (hazard) => renderToStaticMarkup(<HazardStatBlock data={{ hazard: { name: 'X', level: 1, ...hazard } }} />)
    .replace(/<hr\/?>/g, '|').replace(/<\/div>/g, '\n').replace(/<[^>]+>/g, '').replace(/[ \t]+/g, ' ')

  it('prints every section in the books\u2019 order, with a rule before Disable, Routine and Reset (ojsas)', () => {
    const text = said({
      stealth: { dc: 20 }, description: 'Desc.', disable: 'Dis.', bypass: 'Byp.', ac: 9, hp: 5, immunities: [{ name: 'fire' }],
      abilities: [
        { name: 'First', trigger: 'T1', action_type: { name: 'Free Action' } }, { name: 'Later', text: 'L.' },
        { name: 'React', effect: 'R.', action_type: { name: 'Reaction' } }, { name: 'Second', trigger: 'T2' },
      ],
      text: 'Loose.', routine: 'Rout.', routine_results: { success: 'Suc.', critical_failure: 'Crit.' }, speed: '10 feet',
      attacks: [{ attack_type: 'melee', weapon: 'saw', action_type: { name: 'One Action' }, bonus: { bonuses: [9] }, traits: [{ name: 'Reach', value: '10 feet' }, { name: 'Versatile P' }], damage: [{ formula: '1d6' }], note: 'any target' }],
      reset: 'Res.', special: 'Spec.',
    })
    const order = ['Stealth DC 20', 'Description Desc.', '|Disable Dis.', 'Bypass Byp.', 'AC 9', 'HP 5', 'Immunities fire', 'First', 'React', '\nLoose.',
      '|Routine Rout.', 'Success Suc.', 'Critical Failure Crit.', 'Speed 10 feet', 'Melee A saw +9 (reach 10 feet, versatile p), Damage 1d6 (any target)', 'Later', 'Second', '|Reset Res.', 'Special Spec.']
    const at = order.map((o) => text.indexOf(o))
    assert.ok(at.every((x, i) => x > (i ? at[i - 1] : -1)), `${JSON.stringify(at)}\n${text}`)
    assert.equal(said({ stealth: { dc: 20 }, special: 'Spec.' }).split('|').length, 2) // the header's rule alone
  })

  it('names each part before its own numbers (ojsas)', () => {
    const immunities = [{ name: 'fire' }, { name: 'cold' }]
    const line = (h) => said(h).split('\n').find((l) => /HP/.test(l)).replace('|', '').trim()
    assert.equal(line({ components: [{ name: 'Pillar', hardness: 12, hp: 48, bt: 24, immunities }, { name: 'Panel', hardness: 5, hp: 20, hp_note: 'each' }] }),
      'Pillar Hardness 12; Pillar HP 48 (BT 24); Pillar Immunities fire, cold; Panel Hardness 5; Panel HP 20 each')
    assert.equal(line({ hp: 94, bt: 47, hp_note: 'to stop it', components: [{ name: 'Rope', hp: 1 }, { name: 'Forge', hardness: 24 }] }), 'Forge Hardness 24; HP 94 (BT 47) to stop it; Rope HP 1')
    assert.equal(line({ hardness: 3, hardness_note: '(wall)', hp: 12 }), 'Hardness 3 (wall), HP 12')
    assert.match(said({ components: [{ name: 'Web', saves: [{ name: 'Ref', value: 4 }] }] }), /Web Ref \+4/)
    assert.match(said({ ac: 21, components: [{ name: 'Reflection', ac: 24, saves: [{ name: 'Fort', value: 11 }, { name: 'Ref', value: 17 }] }] }), /AC 21\s*\n\s*Reflection AC 24; Fort \+11, Ref \+17/)
  })

  it('gives a poison the hazard\u2019s save and maximum duration (ojsas)', () => {
    const text = said({
      saving_throw: { dc: 22, save_type: 'Fort' }, maximum_duration: '6 rounds',
      abilities: [{ name: 'Volley', text: 'Not (this) one.' }, { name: 'Flesset Poison', ability_type: 'affliction', text: '(poison)', stages: [{ name: 'Stage 1', text: '1d6 poison' }] }],
    })
    assert.match(text, /Volley Not \(this\) one\.\n/)
    assert.match(text, /Flesset Poison \(poison\) Saving Throw DC 22 Fortitude; Maximum Duration 6 rounds; Stage 1 1d6 poison/)
  })

  it('accepts a top-level (unwrapped) hazard and returns null for no data', () => {
    const flat = { name: 'X', level: 3, traits: [], description: 'd' }
    assert.match(renderToStaticMarkup(React.createElement(HazardStatBlock, { data: flat })), /Hazard 3/)
    assert.equal(renderToStaticMarkup(React.createElement(HazardStatBlock, { data: null })), '')
  })
})
