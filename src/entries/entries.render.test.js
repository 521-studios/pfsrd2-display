import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ConditionCard from './ConditionCard.js'
import SpellCard from './SpellCard.js'
import SkillCard from './SkillCard.js'
import EntryCard from './EntryCard.js'
import Sections from '../creatures/components/Sections.js'
import { DisplayProvider } from '../context/DisplayContext.js'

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

// Trimmed pfsrd2-data documents, one for each kind with lines of its own.
describe('EntryCard: the kinds with lines of their own (rkqgy)', () => {
  const card = (kind, name, body, doc) => text(render(EntryCard, { name, 'game-obj': kind, sources: src('Player Core', 35), ...body, ...doc }))
  const n = (...names) => names.map((name) => ({ name }))

  it('a deity: devotee benefits, a boon and a curse with their own source', () => {
    const t = card('Deities', 'Abadar', { deity: {
      text: 'God of cities.', category: { name: 'Gods of the Inner Sea' }, pantheons: n('The Godclaw'), edicts: 'bring civilization', anathema: 'steal', areas_of_concern: 'cities', alignment: 'LN', follower_alignments: ['LG', 'LN'],
      devotee_benefits: {
        divine_attribute: ['Constitution', 'Intelligence'], divine_font: n('harm', 'heal'), divine_sanctification: { choice: 'can', options: ['holy', 'unholy'] }, divine_skill: n('Society'),
        favored_weapon: n('crossbow'), favored_weapon_note: 'no bombs', domains: n('cities', 'earth'), alternate_domains: n('duty'),
        cleric_spells: [{ level: 1, spell: { name: 'illusory object' } }, { level: 4, spell: { name: 'creation' }, note: 'metal only' }],
      },
      divine_intercession: { text: 'He weighs.', minor_boon: 'You win.', major_curse: 'You lose.', sources: src('Gods & Magic', 13) },
    } })
    assert.match(t, /AbadarDeity.*God of cities\..*Category Gods of the Inner Sea.*Pantheons The Godclaw.*Edicts bring civilization.*Anathema steal.*Areas of Concern cities.*Alignment LN; Follower Alignments LG, LN.*Devotee Benefits.*Divine Attribute Constitution or Intelligence.*Divine Font harm or heal.*Divine Sanctification can choose holy or unholy.*Divine Skill Society.*Favored Weapon crossbow \(no bombs\).*Domains cities, earth.*Alternate Domains duty.*Cleric Spells 1st: illusory object, 4th: creation \(metal only\).*Divine Intercession.*He weighs\..*Minor Boon You win\..*Major Curse You lose\..*Gods &amp; Magic, pg\. 13.*Player Core, pg\. 35/)
    assert.match(card('Deities', 'x', { deity: { devotee_benefits: { divine_sanctification: { choice: 'none' } } } }), /Divine Sanctification none/)
  })

  it('a background and a versatile heritage', () => {
    const bg = card('Backgrounds', 'Brevic Noble', { background: { region: 'Brevoy', text: 'You are noble.', attribute_boosts: { text: 'Choose two.' }, benefits: { text: 'Choose a lineage.' }, options: [{ name: 'Garess', text: 'Strong.' }], reputation_points: '–1' } })
    assert.match(bg, /Brevic NobleBackground.*Region Brevoy.*You are noble\..*Choose two\..*Choose a lineage\..*Garess Strong\..*Reputation Points –1/)
    const aasimar = card('Heritages', 'Aasimar', { heritage: { name: 'Aasimar', text: 'You gain low-light vision.', traits: n('Uncommon'), ancestry_page: { summary: 'Born blessed.', text: 'They serve.', edicts: 'be kind', you_might: ['Smile.'], others_probably: ['Stare.'], traits: n('Uncommon', 'Celestial'), sections: [{ name: 'Society', text: 'x' }] } } })
    assert.match(aasimar, /AasimarHeritage\s*UncommonCelestial\s*Born blessed\..*They serve\..*You Might\.\.\..*Smile\..*Others Probably\.\.\..*Stare\..*Edicts be kind.*Society.*Aasimar Heritage.*You gain low-light vision\./)
    assert.match(card('Heritages', 'House Drake', { heritage: { ancestry: { name: 'Dragonet' }, text: 'Blue.' } }), /Ancestry Dragonet.*Blue\./)
  })

  it('domains, planes, languages, deity categories and weapon groups', () => {
    assert.match(card('Domains', 'Air', { domain: { text: 'Winds.', domain_spell: { name: 'Pushing Gust' }, advanced_domain_spell: { name: 'Disperse into Air' }, deities: n('Gozreh'), apocryphal: { text: 'In secret.  \n  \nClick here for the full rules on Apocryphal Domain Spells.', advanced_domain_spell: { name: 'Wind Whispers' } } } }),
      /AirDomain.*Winds\..*Domain Spell Pushing Gust.*Advanced Domain Spell Disperse into Air.*Deities Gozreh.*Apocryphal Domain Spells.*In secret\..*Advanced Domain Spell Wind Whispers/)
    const plane = (p) => card('Planes', 'P', { plane: p })
    assert.match(plane({ plane_type: 'Dimension', category: 'Dimensions', divinities_unknown: true, native_inhabitants: n('angels') }), /PDimension.*Category Dimensions.*Divinities unknown.*Native Inhabitants angels/)
    assert.match(plane({ alignment: 'NG', category: 'Outer', divinities: n('Desna', 'Shelyn') }), /PPlane.*Category Outer; Alignment NG.*Divinities Desna, Shelyn/)
    assert.match(card('Languages', 'Jistka', { language: { regions: ['Saga Lands'] } }), /JistkaLanguage.*Region Saga Lands/)
    assert.match(card('DeityCategories', 'Dragon Gods', { deity_category: { text: 'Mighty.', members: n('Apsu', 'Dahak') } }), /Deity Category.*Mighty\..*Deities Apsu, Dahak/)
    assert.match(card('WeaponGroups', 'Bomb', { text: 'Splash more.' }), /BombWeapon Group.*Splash more\./)
  })

  it('prints a summary once when the text starts with it', () => {
    const t = card('Heritages', 'Aiuvarin', { heritage: { text: 'x', ancestry_page: { summary: 'Of two worlds.', text: 'Of two worlds.\n\nThey roam.' } } })
    assert.equal(t.match(/Of two worlds/g).length, 1)
  })

  it('opens what its lines name, where the host can', () => {
    const link = (name, kind = 'Spells') => ({ name, 'game-obj': kind, aonid: 1 })
    const opens = (Card, doc) => [...renderToStaticMarkup(<DisplayProvider value={{ get: async () => ({}) }}><Card data={doc} /></DisplayProvider>).matchAll(/class="Monster__link"[^>]*>([^<]+)</g)].map((m) => m[1])
    assert.deepEqual(opens(EntryCard, { name: 'Desna', 'game-obj': 'Deities', deity: {
      edicts: 'cast dream', anathema: 'cast nightmare', links: [link('dream'), link('nightmare')],
      devotee_benefits: { divine_font: [link('heal')], favored_weapon: [link('fist')], cleric_spells: [{ level: 1, spell: link('sleep') }] },
    } }), ['dream', 'nightmare', 'heal', 'fist', 'sleep'])
    assert.deepEqual(opens(EntryCard, { name: 'T', 'game-obj': 'MonsterTemplates', monster_template: { changes: [
      { text: '- It casts fly.', links: [link('fly')] }, { text: '- It gains sleep.', links: [link('sleep')], abilities: [{ name: 'A' }] },
    ] } }), ['fly', 'sleep'])
    assert.deepEqual(opens(EntryCard, { name: 'V', 'game-obj': 'Vehicles', stat_block: { defense: { weaknesses: [
      { name: 'fire', value: 5, modifiers: [{ name: 'until broken', links: [link('broken', 'Conditions')] }] }] } } }), ['broken'])
    assert.deepEqual(opens(SpellCard, { name: 'R', 'game-obj': 'Rituals', ritual: {
      primary_check: { text: 'Arcana', links: [link('Arcana', 'Skills')] }, secondary_checks: { text: 'Nature', links: [link('Nature', 'Skills')] },
    } }), ['Arcana', 'Nature'])
  })

  it('an ancestry prints its numbers before its text', () => {
    const doc = { summary: 'Of shadow.', text: 'They are pale.', hit_points: 8, sizes: ['Medium', 'Small'], speed: { movement: [{ name: '25 feet' }] },
      attribute_boosts: { attributes: ['Dexterity'], free: 1 }, attribute_flaws: ['Wisdom'],
      languages: { granted: [{ name: 'Common' }], additional: { text: 'Choose from Aklo.' } },
      senses: [{ name: 'Darkvision', text: 'You see in the dark.' }], you_might: ['Hide.'], others_probably: ['Stare.'], abilities: [{ name: 'Hydration', text: 'Stay wet.' }] }
    assert.match(card('Ancestries', 'Fetchling', { ancestry: doc }),
      /Ancestry.*Hit Points 8.*Size Medium or Small; Speed 25 feet.*Attribute Boosts Dexterity, Free; Attribute Flaw Wisdom.*Languages Common.*Choose from Aklo\..*Darkvision You see in the dark\..*Hydration.*Stay wet\..*Of shadow\..*They are pale\..*You Might\.\.\..*Hide\..*Others Probably\.\.\..*Stare\./)
    assert.match(card('Ancestries', 'Awakened Animal', { ancestry: { ...doc, hit_points: undefined, size_note: 'Choose one', hit_points_by_size: [{ hit_points: 6, sizes: ['Tiny', 'Small'] }, { hit_points: 8, sizes: ['Medium'] }] } }),
      /Hit Points 6 \(Tiny or Small\), 8 \(Medium\).*Size Medium or Small \(Choose one\)/)
  })

  it('a class prints its proficiencies, both tables, and when each feature comes', () => {
    const t = card('Classes', 'Wizard', { class: { text: 'Books.', key_attribute: { text: 'A boost to Intelligence.' }, hit_points: { value: 6, text: 'Every level.' },
      roleplaying: [{ name: 'In Downtime...', text: 'You learn.' }], you_might: ['Read.'],
      proficiencies: { text: 'Trained as listed.', saving_throws: [{ name: 'Will', rank: 'expert' }, { name: 'Reflex', rank: 'trained' }] },
      advancement: { levels: [{ level: 1, features: ['Arcane school', 'arcane bond'] }] },
      spell_slots: { footnote: '* One slot.', rows: [{ level: 1, cantrips: '5', slots: { 1: '2', 10: '—', 2: '3' } }] },
      features: [{ name: 'Reflex Expertise', level: 5, text: 'x' }], key_terms: { name: 'Key Terms', text: 'x' } } })
    assert.match(t, /Key Attribute A boost.*Hit Points 6 plus your Constitution modifier\. Every level\..*In Downtime\.\.\. You learn\..*You Might.*Read\..*Trained as listed\..*Saving Throws Expert in Will; Trained in Reflex.*Arcane school, arcane bond/)
    assert.match(t, /Level\s*Cantrips\s*1st\s*2nd\s*10th\s*1\s*5\s*2\s*3\s*—.*\* One slot\..*Key Terms.*Reflex Expertise \(level 5\)/)
  })

  it('a subclass says what kind it is, and of which class', () => {
    assert.match(card('Ways', 'Way of the Drifter', { subclass: { class: 'Gunslinger', kind: 'Way', text: 'You roam.', sections: [{ name: 'Advanced Deed', level: 9, text: 'x' }] } }), /Way of the Drifter\s*Way\s*Class Gunslinger.*You roam\..*Advanced Deed \(level 9\)/)
  })

  it('a siege weapon prints its defenses and its plain-worded attack', () => {
    const t = card('SiegeWeapons', 'Falconet', { stat_block: { level: 4, price: { text: '200 gp' }, text: 'A cannon.', statistics: { usage: { text: 'mounted', modifiers: [{ name: 'black powder' }] }, crew: '2 to 3', proficiency: 'martial', space: '4 feet long' },
      defense: { ac: 16, saves: { fort: { value: 11 }, ref: { value: -1 } }, hitpoints: { hp: 30, break_threshold: 15, hardness: 8, immunities: [{ name: 'object immunities' }] }, weaknesses: [{ name: 'fire', value: 5, modifiers: [{ name: 'until broken' }] }], speed: { movement: [{ name: '20 feet', modifiers: [{ name: 'pulled or pushed' }] }] } },
      offense: { ammunition: { text: 'iron shot' }, offensive_abilities: [{ name: 'Launch', damage: '5d6 bludgeoning', saving_throw: { text: 'DC 18 Reflex' }, target: 'single target', text: 'On a failure, it is grabbed.' }] } } })
    assert.match(t, /Price 200 gp.*A cannon\..*Usage mounted \(black powder\).*Space 4 feet long.*Crew 2 to 3; Proficiency martial.*AC 16; Fort \+11; Ref -1.*Hardness 8; HP 30 \(BT 15\); Immunities object immunities; Weaknesses fire 5 \(until broken\).*Speed 20 feet \(pulled or pushed\).*Ammunition iron shot.*Launch.*5d6 bludgeoning, DC 18 Reflex, single target\. On a failure, it is grabbed\./)
  })

  it('a template prints its rules open, once, with the full abilities and the table', () => {
    const t = card('MonsterTemplates', 'Cryptid', { text: 'Rumored.', sections: [{ name: 'Adjustments', text: 'Do this.\n- Add the air trait.' }],
      monster_template: { adjustments: [{ level: '3 or lower', hp_decrease: '6' }], changes: [{ text: '- Add the air trait.' }, { text: '- Add this.', abilities: [{ name: 'Stalk', requirement: 'It is hidden', effect: 'It Strides.' }] }] } })
    assert.match(t, /Template.*Rumored\..*Adjustments.*Do this\..*Add this\..*Stalk.*Requirements? It is hidden.*Effect It Strides\..*HP Decrease.*3 or lower\s*6/)
    assert.equal(t.match(/Add the air trait/g).length, 1)
    const warden = card('MonsterFamilies', 'Warden', { text: 'All share it.\n\n**Voice of Nature** It sings.', sections: [{ name: 'S', subtype: 'sidebar', text: 'To cast, swap.' }],
      monster_family: { abilities: [{ name: 'Voice of Nature', text: 'It sings.' }, { name: 'Crown', text: 'It rules.' }], changes: [{ text: 'To cast, swap.\nWardens know these.' }] } })
    assert.equal(warden.match(/It sings/g).length, 1)
    assert.match(warden, /Wardens know these\..*Crown.*It rules/)
    assert.doesNotMatch(warden, /To cast, swap\./) // folded in its section, not again in the changes
    assert.match(card('MonsterFamilies', 'Ghoul', { text: 'Hungry.', monster_family: { changes: [{ text: '- Add the ghoul trait.' }] } }), /Family.*Hungry\..*Add the ghoul trait/)
  })

  it('a dragon family prints the spells of its spellcaster choice, once', () => {
    const spells = { name: 'Arcane Prepared Spells', saving_throw: { dc: 24, text: 'DC 24' }, spell_list: [{ level: 2, level_text: '2nd', spells: [{ name: 'dispel magic' }] }] }
    const rules = { changes: [{ text: 'They cast these.', effects: [{ operation: 'select', selection: { options: [
      { name: 'Spellcaster: Young White Dragon', effects: [{ operation: 'remove_item' }, { item: { spells } }] }, { name: 'Wisdom +1', effects: [] }, { text: 'No name.' }, { name: 'daze', effects: [{ item: { spells: { ...spells, name: 'Innate Spells' } } }] }] } }] }] }
    const old = card('MonsterFamilies', 'Dragon, White', { monster_family: rules })
    assert.match(old, /They cast these\..*Young White Dragon.*Arcane Prepared Spells.*DC 24.*2nd.*dispel magic/)
    assert.doesNotMatch(old, /Spellcaster:|Wisdom|Innate/)
    assert.doesNotMatch(card('MonsterFamilies', 'Dragon, Sky', { monster_family: rules, sections: [{ name: 'All', sections: [{ name: 'Young', spells: [spells] }] }] }), /Young White/)
  })

  it('an action an ability grants prints its own save and stages', () => {
    const vishkanya = card('Ancestries', 'Vishkanya', { ancestry: { abilities: [{ name: 'Innate Venom', text: 'You have venom.', abilities: [{ name: 'Envenom', text: 'You coat.', saving_throw: [{ text: 'Fortitude' }], maximum_duration: '6 rounds', stages: [{ name: 'Stage 1', text: '1d4 poison' }] }] }] } })
    assert.equal(vishkanya.match(/1d4 poison|Fortitude/g).length, 2)
    assert.match(vishkanya,
      /Innate Venom.*You have venom\..*Envenom.*You coat\..*Saving Throw Fortitude; Maximum Duration 6 rounds.*Stage 1 1d4 poison/)
  })

  it('a section prints its traits, its item lines and the choices inside an ability', () => {
    const html = renderToStaticMarkup(<DisplayProvider value={{ openSections: true }}><Sections sections={[
      { name: 'Vial', traits: [{ name: 'Acid' }], usage: 'held in 1 hand', bulk: '—', activate: 'Strike', action_type: { name: 'One Action' }, text: 'Glass.' },
      { name: 'Alchemy', abilities: [{ name: 'Quick Alchemy', text: 'Pick one.', sections: [{ name: 'Quick Vial', text: 'You make a vial.' }] }] },
    ]} /></DisplayProvider>)
    assert.match(text(html), /Vial\s*\(acid\)\s*Usage held in 1 hand; Bulk —; Activate .*Strike\s*Glass\..*Quick Alchemy.*Pick one\..*Quick Vial.*You make a vial\./i)
  })

  it('a companion prints its numbers, then what it does for its keeper', () => {
    const t = card('AnimalCompanions', 'Scorpion', { animal_companion: {
      level: 4, text: 'It stings.', sizes: ['Small', 'Medium'], str: 3, dex: -1, hit_points: 6, access: 'Leaf order.',
      attacks: [{ attack_type: 'melee', weapon: 'stinger', action_type: { name: 'One Action' }, traits: [{ name: 'Agile' }], damage: [{ formula: '1d6', damage_type: 'piercing' }, { effect: 'poison', joiner: 'plus', notes: 'see Special' }] }],
      weaknesses: [{ name: 'cold', level_value: { times: 1 } }], immunities: [{ name: 'fire' }], resistances: [{ name: 'acid', value: 5 }],
      skills: [{ name: 'Stealth' }, { name: 'Thievery', modifiers: [{ name: 'Palm only' }] }], senses: [{ name: 'scent', modifiers: [{ name: 'imprecise' }], range: { text: '30 feet' } }],
      speed: { movement: [{ name: '30 feet' }, { name: 'climb 20 feet' }] }, special: [{ text: 'More poison.' }, { name: 'Flaming', text: 'It burns.' }], mount: {},
      support_benefit: { text: 'It drips.' }, advanced_maneuver: { name: 'Sting', text: 'It strikes.', failure: 'Sick.', action_type: { name: 'Two Actions' } },
    } })
    assert.match(t, /Animal Companion 4.*Access Leaf order\..*It stings\..*Size Small or Medium.*Melee .*stinger \(agile\); Damage 1d6 piercing plus poison \(see Special\)\s*Str \+3; Dex -1\s*Hit Points 6; Immunities fire; Resistances acid 5; Weaknesses cold equal to its level\s*Skills Stealth, Thievery \(Palm only\)\s*Senses scent \(imprecise, 30 feet\)\s*Speed 30 feet, climb 20 feet\s*Special More poison\..*Flaming.*It burns\..*Special mount\s*Support Benefit It drips\..*Advanced Maneuver.*Sting.*It strikes\..*Failure Sick\./)
    const becomes = (kind, text) => card('SpecializedCompanions', 'Diver', { companion_advancement: { kind, text, companion_requirement: { text: 'Only marids.' } } })
    assert.match(becomes('specialization', 'It swims.'), /Companion Specialization.*Requirement Only marids\..*It swims\./)
    assert.match(becomes('advanced', 'It swims. Only marids.'), /Advanced Companion\s*It swims\. Only marids\./)
  })

  it('a family opens the section its changes carry on from, and only that one', () => {
    const family = (monster_family) => render(EntryCard, { 'game-obj': 'MonsterFamilies', name: 'Vampire', monster_family, sections: [
      { name: 'Creating a Vampire', text: 'Raise its level.', sections: [{ name: 'Building Vampires', text: 'x' }] }, { name: 'Lore', text: 'x' }] })
    const folds = (html) => [...html.matchAll(/aria-expanded="(\w+)"/g)].map((m) => m[1])
    assert.deepEqual(folds(family({ changes: [{ text: 'It gains the undead trait.' }] })), ['true', 'false', 'false'])
    assert.deepEqual(folds(family()), ['false', 'false'])
  })

  it('an eidolon prints its facts as lines and folds its features', () => {
    const html = render(EntryCard, { 'game-obj': 'Eidolons', name: 'Elemental', subclass: { kind: 'Eidolon', sections: [
      { name: 'Size', text: 'Medium' }, { name: 'Eidolon Abilities', text: '*Initial* core' }, { name: 'Elemental Core', text: 'You are.' }] } })
    assert.match(text(html), /Size Medium\s*Eidolon Abilities Initial core\s*.*Elemental Core/)
    assert.equal(html.match(/aria-expanded/g).length, 1)
    assert.match(render(EntryCard, { 'game-obj': 'Eidolons', name: 'X', subclass: { sections: [{ name: 'Size', text: 'Medium' }] } }), /aria-expanded.*Size/)
  })

  it('a class archetype prints its adjustments open, then folds its features', () => {
    const html = render(EntryCard, { 'game-obj': 'Archetypes', name: 'Avenger', archetype: { name: 'Avenger', category: 'class', prerequisite: 'You must be a rogue.', text: 'You hunt.', dedication: { name: 'Avenger Dedication' },
      adjustments: [{ name: 'Avenger Adjustments', text: 'Choose a deity.', success: 'It works.' }, { text: 'Unnamed.' }], sections: [{ name: 'Avenger Racket', level: 1, text: 'x' }] } })
    assert.match(text(html), /AvengerClass Archetype.*Prerequisites You must be a rogue\..*You hunt\.\s*Dedication Avenger Dedication\s*Avenger Adjustments\s*Choose a deity\.\s*Success It works\.\s*Unnamed\..*Avenger Racket \(level 1\)/)
    assert.equal(html.match(/aria-expanded="false"/g).length, 1)
  })

  it('a kind it has never met still prints its rules', () => {
    assert.match(card('MythicCallings', 'Sage', { mythic_calling: { name: 'Sage', level: 3, text: 'You know.' }, archetype: { name: 'Other' } }), /Mythic Calling 3\s*You know\./)
  })

  it('a ritual is a spell card with casters, checks, degrees and its affliction', () => {
    const t = text(render(SpellCard, { name: 'Plague Shot', edition: 'remastered', 'game-obj': 'Rituals', ritual: {
      rank: 5, cast: { time: '4 hours' }, cost: '5 gp', secondary_casters: { text: '1, must be ill', note: 'must be ill' }, primary_check: { text: 'Medicine (expert)' }, secondary_checks: { text: 'Warfare Lore' },
      text: 'You infect it.', critical_success: 'Virulent.', failure: 'No effect.',
      affliction: { name: 'Siege Sickness', level: 8, traits: [{ name: 'Disease' }], onset: '1 day', saving_throw: { text: 'DC 24 Fortitude' }, stages: [{ name: 'Stage 1', effect: 'sickened 2', duration: '1 day' }] },
      heightened: [{ level: 6, text: 'More.', success: 'As before.' }], sections: [{ name: 'Notes', text: 'x' }],
    } }))
    assert.match(t, /Plague ShotRitual 5.*Cast 4 hours; Cost 5 gp.*Secondary Casters 1, must be ill\s*Primary Check Medicine \(expert\); Secondary Checks Warfare Lore.*You infect it\..*Critical Success Virulent\..*Failure No effect\..*Siege Sickness \(disease\).*Level 8; Saving Throw DC 24 Fortitude; Onset 1 day.*Stage 1 sickened 2 \(1 day\).*Heightened \(6th\) More\..*Success As before\..*Notes/)
  })
})
