import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import CreatureStatBlock from '../creatures/CreatureStatBlock.js'

const data = (hp = {}) => ({
  name: 'Test', schema_version: '1.4',
  stat_block: {
    creature_type: { level: 1, traits: [{ name: 'Evil', classes: ['alignment'] }, { name: 'Undead' }], creature_types: ['Undead'] },
    statistics: {}, senses: { perception: { value: 5 } },
    interaction_abilities: [{ name: 'Grab', universal_monster_ability: { name: 'Grab', text: 'x' } }],
    defense: { ac: { value: 15 }, saves: {}, hitpoints: [{ hp: 20, ...hp }] },
    offense: {
      speed: { movement: [{ name: '25 feet', value: 25 }] },
      offensive_actions: [{ offensive_action_type: 'attack', attack: { name: 'Melee', weapon: 'jaws', damage: [] } }],
    },
  },
})
const draw = (d, props) => renderToStaticMarkup(<CreatureStatBlock data={d} {...props} />)
const paths = (html) => [...html.matchAll(/data-edit="([^"]+)"/g)].map((m) => m[1].replace('/stat_block/', ''))
const all = { editLabel: (p) => p, onEdit: () => {} }

describe('adding to lists, and names as buttons', () => {
  it('has a plus on each list, and a bar for the lists that are empty', () => {
    const html = draw(data({ immunities: [{ name: 'fire' }], weaknesses: [] }), all)
    assert.deepEqual(paths(html).filter((p) => p.includes('/-')), [
      'creature_type/traits/-', 'senses/special_senses/-', 'statistics/languages/languages/-', 'gear/-', 'interaction_abilities/-',
      'defense/hitpoints/0/immunities/-', 'defense/hitpoints/0/resistances/-', 'defense/hitpoints/0/weaknesses/-', 'defense/automatic_abilities/-',
      'offense/speed/movement/-', 'offense/offensive_actions/-/attack', 'offense/offensive_actions/-',
    ])
    assert.match(html, /Monster__add-bar">(<button[^>]*>\+ (Resistances|Weaknesses|Ability)<\/button>){3}</)
  })

  it('offers a Strike before an ability, only where the app takes one', () => {
    assert.match(draw(data(), all), /\+ Strike<\/button><button[^>]*>\+ Ability</)
    assert.doesNotMatch(draw(data(), { ...all, editLabel: (p) => (p.endsWith('/attack') ? null : p) }), /\+ Strike</)
  })

  it('puts a plus after the items, or in the bar if there are none, and makes each a button without its comma', () => {
    const d = data()
    assert.match(draw(d, all), /Monster__add-bar"><button[^>]*>\+ Language<\/button><button[^>]*>\+ Item<\/button><button[^>]*>\+ Ability</)
    assert.doesNotMatch(draw(d, all), /Monster__gear/)
    d.stat_block.gear = [{ name: 'chain mail' }, { name: 'rope' }]
    const html = draw(d, { ...all, editLabel: (p) => (p === '/stat_block/gear/1' ? null : p) })
    assert.match(html, /chain mail<\/span><\/button>, <span class="Monster__item">rope<\/span> ?<button[^>]*data-edit="\/stat_block\/gear\/-"/)
    assert.doesNotMatch(html, /\+ Item</)
  })

  it('makes senses, languages and telepathy buttons, with a plus after each line', () => {
    const d = data()
    const uma = { name: 'Scent', text: 'x' }
    d.stat_block.senses.special_senses = [{ name: 'darkvision' }, { name: 'scent', universal_monster_ability: uma, modifiers: [{ name: 'imprecise' }], range: { text: '30 feet' } }]
    assert.match(draw(d, all), /\+ Language</)
    d.stat_block.statistics.languages = { languages: [{ name: 'Common' }, { name: 'Fey' }], communication_abilities: [{ name: 'telepathy', range: { text: '100 feet' } }] }
    const html = draw(d, all)
    const text = (h) => h.replace(/<[^>]+>/g, '').replace(/&nbsp;|\u00a0/g, ' ')
    assert.match(text(html), /darkvision, scent \(imprecise\) 30 feet \+Languages Common, Fey; telepathy 100 feet \+/)
    assert.doesNotMatch(html, /\+ Language</)
    for (const p of ['senses/special_senses/1', 'statistics/languages/languages/0', 'statistics/languages/communication_abilities/0']) assert.ok(paths(html).includes(p), p)
    assert.doesNotMatch(html, /<button[^>]*>(?:(?!<\/button>).)*<button/)
    const some = draw(d, { ...all, editLabel: (p) => (p.includes('special_senses/') ? null : p) })
    assert.match(some, /uma-toggle[^>]*>scent</)
    d.stat_block.statistics.languages = { languages: [], communication_abilities: [{ name: 'telepathy' }] }
    assert.match(text(draw(d)), /Languages telepathy/)
    d.stat_block.statistics.languages = { languages: [] }
    assert.doesNotMatch(draw(d), /Monster__languages/)
  })

  it('makes traits, abilities and Strikes buttons by name', () => {
    const got = paths(draw(data(), all))
    for (const p of ['creature_type/alignment', 'creature_type/traits/1', 'interaction_abilities/0', 'offense/offensive_actions/0']) assert.ok(got.includes(p), p)
    assert.doesNotMatch(draw(data(), all), /uma-toggle/)
  })

  it('draws nothing extra for an app that does not edit, or accepts none of it', () => {
    const plain = draw(data())
    assert.doesNotMatch(plain, /Monster__(add|edit)/)
    assert.match(plain, /uma-toggle/)
    assert.equal(draw(data(), { editLabel: () => null, onEdit: () => {} }), plain)
  })

  it('leaves out the Speed line once its last Speed is gone', () => {
    const d = data()
    d.stat_block.offense.speed.movement = []
    assert.doesNotMatch(draw(d), /Monster__speed/)
    assert.match(draw(d, all), /\+ Speed</)
  })
})
