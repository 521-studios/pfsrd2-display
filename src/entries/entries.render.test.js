import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ConditionCard from './ConditionCard.js'
import SpellCard from './SpellCard.js'
import SkillCard from './SkillCard.js'
import EntryCard from './EntryCard.js'

const render = (C, data) => renderToStaticMarkup(React.createElement(C, { data }))
const text = (html) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ')
const src = (name, page) => [{ name, page, type: 'source' }]

// Fixtures are trimmed pfsrd2-data schema 1.0 documents.
describe('ConditionCard', () => {
  it('renders the name, text, sections and source', () => {
    const html = render(ConditionCard, {
      name: 'Persistent Damage', edition: 'remastered', subtype: 'standard', sources: src('Player Core', 445),
      text: 'Persistent damage comes from effects like acid.',
      sections: [{ name: 'Persistent Damage Rules', type: 'section', text: 'The additional rules presented below.' }],
    })
    const t = text(html)
    assert.match(t, /Persistent Damage\s*Condition/)
    assert.match(t, /effects like acid/)
    assert.match(t, /Persistent Damage Rules/)
    assert.match(t, /Source: Player Core, pg\. 445/)
  })

  it('labels a kingdom condition and renders nothing without data', () => {
    assert.match(text(render(ConditionCard, { name: 'Efficient (Army)', subtype: 'kingdom', text: 'x' })), /Kingdom Condition/)
    assert.equal(render(ConditionCard, null), '')
  })
})

const fireball = (edition, cast) => ({
  name: 'Fireball', edition, sources: src('Player Core', 331),
  spell: {
    name: 'Fireball', rank: 3, spell_type: 'spell', cast,
    traits: [{ name: 'Uncommon' }, { name: 'Concentrate' }, { name: 'Fire' }],
    spell_access: [
      { access_type: 'tradition', name: 'arcane' }, { access_type: 'tradition', name: 'primal' },
      { access_type: 'deity', name: 'Angradd' }, { access_type: 'deity', name: 'Angradd' },
      { access_type: 'mystery', name: 'flames' },
    ],
    range: { text: '500 feet' }, area: { text: '20-foot burst' },
    defense: { basic: true, save_type: 'Ref', critical_success: 'You take no damage.', failure: 'You take full damage.' },
    duration: '1 round',
    text: 'A roaring blast of fire detonates at a spot you designate, dealing 6d6 fire damage.',
    heightened: [{ increment: 1, text: 'The damage increases by 2d6.' }, { level: 5, text: 'Bigger.' }, { level: 3, amp: true, text: 'Amped.' }],
  },
})

describe('SpellCard', () => {
  it('shows a cast range such as Heal\'s One to Three Actions (7p7s)', () => {
    const html = render(SpellCard, fireball('remastered', { action_type: { name: 'One to Three Actions' } }))
    assert.match(html, /aria-label="One to Three Actions" title="One to Three Actions" style="white-space:nowrap"><span class="Monster__actionIcon">A<\/span> to <span class="Monster__actionIcon">T<\/span>/)
    const or = render(SpellCard, fireball('remastered', { action_type: { name: 'Two or Three Actions' } }))
    assert.match(or, /D<\/span> or <span class="Monster__actionIcon">T</)
  })

  it('renders a remastered spell in book order: actions by the name, Defense', () => {
    const html = render(SpellCard, fireball('remastered', { action_type: { name: 'Two Actions' } }))
    const t = text(html)
    assert.match(t, /Fireball D\s*Spell 3/)
    assert.match(html, /Monster__trait--uncommon/) // rarity styled by name, as spell traits carry no classes
    assert.match(t, /Traditions arcane, primal/)
    assert.match(t, /Deity Angradd(?!, Angradd)/) // a name listed twice shows once
    assert.ok(t.indexOf("Defense") < t.indexOf("Deity")) // AoN-only access follows the lines a caster needs
    assert.match(t, /Mystery flames/)
    assert.match(t, /Range 500 feet; Area 20-foot burst/)
    assert.match(t, /Defense basic Reflex; Duration 1 round/)
    assert.doesNotMatch(t, /Cast/)
    assert.match(t, /Critical Success You take no damage\./)
    assert.match(t, /Failure You take full damage\./)
    assert.match(t, /Heightened \(\+1\) The damage increases by 2d6\./)
    assert.match(t, /Heightened \(5th\) Bigger\./)
    assert.match(t, /Amp Heightened \(3rd\) Amped\./)
    assert.ok(t.indexOf('Traditions') < t.indexOf('Range') && t.indexOf('Range') < t.indexOf('roaring') && t.indexOf('roaring') < t.indexOf('Heightened'))
  })

  it('renders a legacy spell with a Cast line and Saving Throw', () => {
    const cast = { action_type: { name: 'Two Actions' }, components: [{ name: 'somatic' }, { name: 'verbal' }] }
    const t = text(render(SpellCard, fireball('legacy', cast)))
    assert.match(t, /Fireball\s*Spell 3/)
    assert.match(t, /Cast D somatic, verbal/)
    assert.match(t, /Saving Throw basic Reflex/)
  })

  it('renders a long cast, cost and a spell attack defense', () => {
    const doc = { name: 'Rite', edition: 'remastered', spell: {
      name: 'Rite', rank: 1, spell_type: 'focus', cast: { time: '10 minutes' }, cost: '5 gp of incense',
      defense: { text: 'AC', critical_success: 'Double damage.' }, text: 'x',
    } }
    const t = text(render(SpellCard, doc))
    assert.match(t, /Focus 1/)
    assert.match(t, /Cast 10 minutes; Cost 5 gp of incense/)
    assert.match(t, /Defense AC/)
    assert.doesNotMatch(t, /undefined/)
  })
})

describe('SkillCard', () => {
  const athletics = {
    name: 'Athletics', edition: 'remastered', sources: src('Player Core', 234),
    skill: {
      name: 'Athletics', key_ability: 'str', skill_type: 'character_skill',
      text: 'Athletics allows you to perform deeds of physical prowess.',
      actions: [
        { name: 'Disarm', trained: true, action_type: { name: 'One Action' }, traits: [{ name: 'Attack' }],
          requirement: 'You have at least one hand free.', text: 'You try to knock something out.', success: 'You weaken their grasp.' },
        { name: 'Climb', trained: false, action_type: { name: 'One Action' }, traits: [{ name: 'Move' }],
          requirement: 'You have two hands free.', text: 'You move up, down, or across an incline.',
          sample_tasks: [{ name: 'ladder', proficiency: 'untrained' }, { name: 'rope', proficiency: 'trained' }, { name: 'rigging', proficiency: 'trained' }],
          critical_failure: 'You fall.' },
      ],
    },
  }

  it('renders "Athletics (Str)", untrained actions, then Trained Actions', () => {
    const t = text(render(SkillCard, athletics))
    assert.match(t, /Athletics \(Str\)\s*Skill/)
    assert.match(t, /deeds of physical prowess/)
    assert.match(t, /Climb A/)
    assert.match(t, /Requirements You have two hands free\./)
    assert.match(t, /Sample Climb Tasks Untrained ladder; Trained rope, rigging/)
    assert.match(t, /Critical Failure You fall\./)
    assert.ok(t.indexOf('Climb') < t.indexOf('Trained Actions') && t.indexOf('Trained Actions') < t.indexOf('Disarm'))
    assert.match(t, /Source: Player Core, pg\. 234/)
  })

  it('labels a kingdom skill by its kingdom ability, with no Trained Actions heading', () => {
    const t = text(render(SkillCard, { name: 'Agriculture', skill: { skill_type: 'kingdom_skill', key_kingdom_ability: 'stability', text: 'Farming.' } }))
    assert.match(t, /Agriculture \(Stability\)\s*Kingdom Skill/)
    assert.doesNotMatch(t, /Trained Actions/)
  })
})

// Fixtures are trimmed pfsrd2-data documents.
describe('EntryCard (rkqgy)', () => {
  it('renders a feat in book order, with an archetype\'s own level', () => {
    const html = render(EntryCard, {
      name: 'Showstopper', edition: 'remastered', 'game-obj': 'Feats', sources: src('Guns & Gears', 141),
      feat: {
        level: 14, action_type: { name: 'Two Actions' }, traits: [{ name: 'Rare' }, { name: 'Gunslinger' }],
        archetype: [{ name: 'Bullet Dancer', note: 'at a different level' }, { name: 'Pistol Phenom' }],
        archetype_level: 14, archetype_levels: [14, 16],
        prerequisite: '*Pistol Twirl*; master in *Deception*', frequency: 'once per day', trigger: 'You Feint.', requirement: 'You hold a gun.',
        text: 'Your twirling weapons distract.', success: 'It is off-guard.', critical_success: 'It is stunned.', special: 'You can take this twice.',
        abilities: [{ name: 'Acrid Barrage', action_type: { name: 'Reaction' }, effect: 'Acid flies.', sections: [{ name: 'Barrage Specifics', text: 'More.' }] }],
      },
      sections: [{ name: 'Showstopper Leads To...', text: '*Grand Finale*' }],
    })
    assert.match(html, /aria-label="Two Actions"/)
    assert.match(html, /Monster__trait--rare/)
    assert.match(text(html), /Showstopper .*Feat 14.*RareGunslinger.*Archetypes Bullet Dancer \(level 16\), Pistol Phenom.*Prerequisites Pistol Twirl; master in Deception.*Frequency once per day.*Trigger You Feint\..*Requirements You hold a gun\..*Your twirling weapons distract\..*Critical Success It is stunned\..*Success It is off-guard\..*Special You can take this twice\..*Acrid Barrage.*Acid flies\..*Barrage Specifics.*Showstopper Leads To.*Source: Guns &amp; Gears, pg\. 141/)
  })

  it('renders an action with its skill, and one that is a small affliction', () => {
    const action = (name, a) => text(render(EntryCard, { name, 'game-obj': 'Actions', action: { name, ...a } }))
    const trip = action('Trip', { action_type: { name: 'One Action' }, checks: [{ name: 'Athletics', trained: false }], text: 'You try to knock it down.' })
    assert.match(trip, /Trip .*Action.*Skill Athletics.*knock it down/)
    assert.match(action('Climb', { sample_tasks: [{ name: 'rigging', proficiency: 'trained' }, { name: 'ladder', proficiency: 'untrained' }] }), /Sample Climb Tasks Untrained ladder; Trained rigging/)
    assert.match(action('Disarm', { checks: [{ name: 'Athletics', trained: true }] }), /Skill Athletics \(trained\)/)
    const envenom = action('Envenom', { saving_throw: [{ text: 'Fortitude' }], maximum_duration: '6 rounds', stages: [{ name: 'Stage 1', text: '1d4 poison' }, { name: 'Stage 2', text: '2d4 poison' }] })
    assert.match(envenom, /Saving Throw Fortitude; Maximum Duration 6 rounds.*Stage 1 1d4 poison; Stage 2 2d4 poison/)
    assert.match(render(EntryCard, { name: 'x', 'game-obj': 'Actions', action: { action_type: { name: 'Free Action or Single Action' } } }), /F<\/span> or <span class="Monster__actionIcon">A</)
    assert.match(action('Elemental Blast', { action_type: { name: 'One or Two Actions' }, heightened: [{ increment: 4, text: 'One more die.' }] }), /Heightened \(\+4\) One more die/)
  })

  it('renders a trait and a monster ability, whose rules are on the document itself, once', () => {
    const trait = text(render(EntryCard, { name: 'Summon', 'game-obj': 'Traits', text: 'A creature is called.', sections: [{ name: 'Limits', text: 'By rank.' }] }))
    assert.match(trait, /SummonTrait.*A creature is called\./)
    assert.equal(trait.match(/Limits/g).length, 1)
    const grab = text(render(EntryCard, { name: 'Knockdown', 'game-obj': 'MonsterAbilities', action_type: { name: 'One Action' }, requirement: 'A Strike hit.', effect: 'The monster Trips it.' }))
    assert.match(grab, /Knockdown .*Monster Ability.*Requirements A Strike hit\..*Effect The monster Trips it\./)
  })

  it('renders nothing without data', () => assert.equal(render(EntryCard, null), ''))
})
