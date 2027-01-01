import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import CreatureStatBlock from './CreatureStatBlock.js'

// Bestiary's Wolf, trimmed. Optional sections (gear, grafts, family, interaction abilities,
// sections) are omitted so a renderer that stops tolerating their absence fails here.

const creature = (overrides = {}) => ({
  name: 'Test Wolf',
  type: 'creature',
  edition: 'legacy',
  stat_block: {
    creature_type: {
      level: 1,
      traits: [{ name: 'Animal' }],
      creature_types: ['Animal'],
    },
    senses: { perception: { value: 7 } },
    statistics: {
      str: 2, dex: 4, con: 1, int: -4, wis: 2, cha: -2,
      skills: [{ name: 'Acrobatics', value: 7 }],
    },
    defense: {
      ac: { value: 15 },
      saves: {
        fort: { name: 'Fort', value: 6 },
        ref: { name: 'Ref', value: 9 },
        will: { name: 'Will', value: 5 },
      },
      hitpoints: [{ hp: 24 }],
    },
    offense: {
      speed: { movement: [{ movement_type: 'walk', name: '35 feet', value: 35 }] },
      offensive_actions: [{
        name: 'Melee',
        offensive_action_type: 'attack',
        attack: {
          name: 'Melee',
          weapon: 'jaws',
          attack_type: 'melee',
          action_type: { name: 'One Action' },
          bonus: { bonuses: [9, 4, -1] },
          damage: [{ formula: '1d6+2', damage_type: 'piercing' }],
        },
      }],
    },
  },
  ...overrides,
})

const render = (data, props = {}) => renderToStaticMarkup(<CreatureStatBlock data={data} {...props} />)

describe('CreatureStatBlock (render)', () => {
  it('renders nothing without data', () => {
    assert.strictEqual(render(null), '')
  })

  it('routes data with no schema_version, or 1.2, to V1_2 (no edition label)', () => {
    const html = render(creature())
    assert.strictEqual(render(creature({ schema_version: 1.2 })), html)
    assert.match(html, /Monster__name">Test Wolf</)
    assert.match(html, /Monster__level">Creature 1/)
    assert.doesNotMatch(html, /Monster__edition/)
  })

  it('heads NPCs "Creature N" like the books, not "Npc N" (9jmo)', () => {
    for (const schema_version of [undefined, 1.4]) {
      assert.match(render(creature({ type: 'npc', schema_version })), /Monster__level">Creature 1/)
    }
  })

  it('prints a comma and a space between Speeds, outside their edit buttons', () => {
    const data = creature({ schema_version: 1.4 })
    data.stat_block.offense.speed.movement.push({ movement_type: 'fly', name: 'fly 50 feet', value: 50 })
    assert.match(render(data).replace(/<[^>]+>/g, ''), /Speed 35 feet, fly 50 feet/)
    assert.match(render(data, { onEdit: () => {}, editLabel: (p) => p }), /35 feet<\/span><\/button>, <button/)
  })

  it('renders the core stat lines from the stat block', () => {
    const html = render(creature({ schema_version: 1.4 }))
    assert.match(html, /Perception<\/strong> <span>\+7</)
    assert.match(html, /Acrobatics<\/span>\s<span>\+7</) // Skill joins name/value with &nbsp;
    assert.match(html, /Dex<\/strong> <span>\+4</)
    assert.match(html, /AC <\/strong>15/)
    assert.match(html, /Ref<\/strong> <span>\+9</)
    assert.match(html, /HP<\/strong> 24/)
    assert.match(html, /35 feet/)
    assert.match(html, /jaws <span>\+9<\/span> <span class="Monster__nobreak">\[<span>\+4<\/span>\/<span>-1<\/span>\]<\/span>/)
    assert.match(html, /1d6\+2<\/span> piercing/)
  })

  for (const schema_version of [1.3, 1.4, '1.4', 1.5, '1.5', 1.6]) {
    it(`routes schema_version ${JSON.stringify(schema_version)} to V1_3 (edition label)`, () => {
      const html = render(creature({ schema_version }))
      assert.match(html, /Monster__level">Creature 1/)
      assert.match(html, /Monster__edition"> \(Legacy\)/)
    })
  }

  it('shows the alternate-edition link only when onLoadMonster is wired', () => {
    const data = creature({
      schema_version: 1.4,
      alternate_link: { 'game-obj': 'Monsters', aonid: 42, alternate_type: 'remastered' },
    })
    assert.doesNotMatch(render(data), /Monster__alternateLink/)
    assert.match(render(data, { onLoadMonster: () => {} }), / <button type="button" class="Monster__alternateLink">→ Remastered<\/button>/)
  })

  it('makes rolls clickable only when onRoll is wired', () => {
    const data = creature({ schema_version: 1.4 })
    assert.doesNotMatch(render(data), /Monster__roll/)
    // 06zi: a real button, so the keyboard reaches it.
    const html = render(data, { onRoll: () => {} })
    assert.match(html, /<button type="button" class="Monster__roll" aria-label="Perception \+7">\+7</)
    // r1tl: each roll says what it is, and keeps its visible text in the name
    for (const name of ['Acrobatics +7', 'Strength +2', 'Fortitude +6', 'Reflex +9', 'Will +5', 'jaws attack +9', 'jaws second attack +4', 'jaws Damage', 'jaws piercing damage 1d6+2']) {
      assert.ok(html.includes(`aria-label="${name}"`), name)
    }
  })

  it('renders an applied template block per appliedTemplates entry', () => {
    const html = render(creature({ schema_version: 1.4 }), { appliedTemplates: [{ name: 'Elite' }] })
    assert.match(html, /Monster__template-title[^>]*>.*Elite Template</)
    assert.doesNotMatch(render(creature({ schema_version: 1.4 })), /Monster__template/)
  })

  it('renders the traits row', () => {
    assert.match(render(creature({ schema_version: 1.4 })), /Monster__trait[^>]*>Animal/)
  })

  it('highlights the level when a template patch changed it', () => {
    const patches = [{ operations: [{ op: 'replace', path: '/stat_block/creature_type/level', value: 2 }] }]
    const data = creature({ schema_version: 1.4 })
    data.stat_block.creature_type.level = 2
    assert.match(render(data, { patches }), /Monster__changed[^>]*>2</)
    assert.doesNotMatch(render(creature({ schema_version: 1.4 })), /Monster__changed/)
  })

  it('draws no Recall Knowledge heading for an empty or missing list (qn2qd)', () => {
    for (const knowledge of [[], null, undefined, [{ name: 'Humanoid', dc: 18 }]]) {
      const data = creature()
      data.stat_block.creature_type.knowledge = knowledge
      assert.equal(renderToStaticMarkup(<CreatureStatBlock data={data} />).includes('Recall Knowledge'), Boolean(knowledge?.length))
    }
  })

  it('marks a Recall Knowledge DC that moved, and only that one (jmay)', () => {
    const data = creature({ schema_version: 1.4 })
    data.stat_block.creature_type.knowledge = [{ name: 'Humanoid', dc: 18 }, { name: 'Fey', dc: 24 }]
    const patches = [{ operations: [{ op: 'replace', path: '/stat_block/creature_type/knowledge/1/dc', value: 24 }] }]
    const html = render(data, { patches })
    assert.match(html, /DC <span class="Monster__changed"[^>]*>24</)
    assert.match(html, /DC 18;/)
  })
})

describe('CreatureStatBlock (render) — sections and sidebars', () => {
  const sidebar = (name, sidebar_heading, sidebar_type) =>
    ({ type: 'section', subtype: 'sidebar', name, sidebar_heading, sidebar_type, text: 'Sidebar body.' })
  // Shapes from pfsrd2-data: the description section is named after the creature;
  // sidebars nest under it.
  const withSections = (...sidebars) => creature({
    schema_version: 1.4,
    sections: [{ type: 'section', name: 'Test Wolf', text: 'Wolves hunt in packs.', sections: sidebars }],
  })

  it('renders the creature description open, without a title', () => {
    const html = render({ ...withSections(), 'game-id': 'wolf' })
    assert.match(html, /Monster__section-text"><span class="Markdown">Wolves hunt in packs\./)
    assert.doesNotMatch(html, /Monster__section-title/)
  })

  it('el09h: a homebrew creature’s text is drawn as rules; a published one’s, by either id, as a description', () => {
    assert.match(render(withSections()), /Monster__section-text--rules"><span class="Markdown">Wolves/)
    for (const id of [{ 'game-id': 'wolf' }, { aonid: 0 }]) assert.doesNotMatch(render({ ...withSections(), ...id }), /section-text--rules/)
  })

  it('shows a sidebar under its own title with the type label above it', () => {
    const html = render(withSections(sidebar('Pools of Blood', 'Related Creatures', 'related_creatures')))
    assert.match(
      html,
      /class="Monster__sidebar Monster__sidebar--related_creatures" data-section="Pools of Blood"><button[^>]*class="Monster__sidebar-heading[^"]*"[^>]*><span[^>]*><\/span><span class="Monster__sidebar-type">Related Creatures<\/span>Pools of Blood</,
    )
    assert.doesNotMatch(html, /Sidebar body/) // collapsed until clicked
  })

  it('omits the type label when it would repeat the title', () => {
    const html = render(withSections(sidebar('Locations', 'Locations', 'locations')))
    assert.match(html, /Monster__sidebar--locations/)
    assert.doesNotMatch(html, /Monster__sidebar-type/)
  })

  it('renders a sidebar with no type data under its plain title', () => {
    const html = render(withSections(sidebar('Pack Tactics')))
    assert.match(html, /class="Monster__sidebar" data-section="Pack Tactics"><button[^>]*><span[^>]*><\/span>Pack Tactics</)
  })

  it('renders sidebars and titled prose sections side by side', () => {
    const data = withSections(sidebar('Pools of Blood', 'Related Creatures', 'related_creatures'))
    data.sections.push({ type: 'section', name: 'Ecology', text: 'Lives in forests.' })
    const html = render(data)
    assert.match(html, /Pools of Blood/)
    assert.match(html, /Monster__section-title[^>]*><span[^>]*><\/span>Ecology</)
  })
})

describe('CreatureStatBlock (render) — collapsible headers', () => {
  const cases = {
    'Monster__sidebar-heading': [creature({
      schema_version: 1.4,
      sections: [{ type: 'section', name: 'Test Wolf', sections: [{ type: 'section', subtype: 'sidebar', name: 'Pack Tactics', text: 'Body.' }] }],
    })],
    'Monster__section-title': [creature({ schema_version: 1.4, sections: [{ type: 'section', name: 'Ecology', text: 'Body.' }] })],
    'Monster__family-title': [(() => {
      const data = creature({ schema_version: 1.4 })
      data.stat_block.creature_type.family = { name: 'Wolves', text: 'Body.' }
      return data
    })()],
    'Monster__template-title': [creature({ schema_version: 1.4 }), { appliedTemplates: [{ name: 'Elite', text: 'Body.' }] }],
  }

  for (const [cls, [data, opts]] of Object.entries(cases)) {
    it(`renders ${cls} as a collapsed button`, () => {
      const html = render(data, opts)
      assert.match(html, new RegExp(`<button type="button" class="${cls} Monster__collapsible" aria-expanded="false"><span class="Monster__collapse-icon" aria-hidden="true">`))
      assert.doesNotMatch(html, /aria-controls/)
      assert.doesNotMatch(html, /Body\./)
    })
  }

  // Schema 1.4 corpus-only creature: no aonid; corpus {book (PZO code),
  // page, printing} is provenance, sources[0] is the source. ifrx.1.
  describe('corpus creature (no aonid)', () => {
    const corpusOnly = () => creature({
      schema_version: 1.4,
      sources: [{ name: 'Bestiary', page: 212 }],
      corpus: { book: 'PZO2102', page: 12, printing: 2 },
      alternate_link: { 'game-obj': 'Monsters', alternate_type: 'legacy' },
    })

    it('shows sources[0] as Source and corpus as a provenance line', () => {
      const html = render(corpusOnly(), { onLoadMonster: () => {} })
      assert.match(html, /Monster__name[^>]*>Test Wolf/)
      assert.match(html, /Source: Bestiary, pg. 212/)
      assert.match(html, /Corpus: PZO2102, pg. 12, printing 2/)
      assert.doesNotMatch(html, /Source: PZO2102/)
    })

    it('leaves out an unknown printing (5smr)', () => {
      const data = corpusOnly()
      data.corpus.printing = 'unknown'
      assert.match(render(data), /Corpus: PZO2102, pg. 12</)
    })

    it('offers no AoN loader without an aonid', () => {
      assert.doesNotMatch(render(corpusOnly(), { onLoadMonster: () => {} }), /Monster__alternateLink/)
    })

    it('schema 1.5: a creature with both ids shows both lines and keeps its edition link', () => {
      const both = { ...corpusOnly(), schema_version: 1.5, aonid: 5 }
      both.alternate_link = { ...both.alternate_link, aonid: 42 }
      const html = render(both, { onLoadMonster: () => {} })
      assert.match(html, /Source: Bestiary, pg. 212/)
      assert.match(html, /Corpus: PZO2102, pg. 12, printing 2/)
      assert.match(html, /Monster__alternateLink/)
    })

    it('shows Source but no Corpus line for an AoN creature', () => {
      const html = render(creature({ schema_version: 1.4, aonid: 5, sources: [{ name: 'Bestiary', page: 30 }] }))
      assert.match(html, /Source: Bestiary, pg. 30/)
      assert.doesNotMatch(html, /Corpus:/)
    })
  })
})

describe('section abilities (974z)', () => {
  const RULE = 'The wolf turns invisible.'
  const html = (text, abilities = [{ name: 'Vanishing Leap', text: RULE }]) => render(creature({
    schema_version: 1.4, sections: [{ name: 'Test Wolf', text, abilities }], // the creature's own name: no title, so not folded
  }))
  const count = (s, what = RULE) => s.split(what).length - 1

  it('draws an ability its text prints once, as an ability line, in the book order', () => {
    const out = html(`It replaces Howl. **Vanishing Leap** [-] ${RULE}  \n  \n**Immunities** fear  \n* **Bite:** It bites.`,
      [{ name: 'Bite', text: 'It bites.' }, { name: 'Vanishing Leap', text: RULE }])
    const order = ['It replaces Howl.', '<strong class="Monster__ability-name">Vanishing Leap', RULE, 'Immunities', '<strong class="Monster__ability-name">Bite', 'It bites.']
    assert.deepStrictEqual(order.map((x) => count(out, x)), order.map(() => 1))
    assert.deepStrictEqual(order.map((x) => out.indexOf(x)), order.map((x) => out.indexOf(x)).sort((a, b) => a - b))
    assert.doesNotMatch(out, /\*/) // no stray list bullet
  })
  it('keeps the text, twice if need be, when it says more than the ability', () => {
    const out = html(`**Vanishing Leap** ${RULE} It lands softly.`)
    assert.strictEqual(count(out, 'It lands softly.'), 1)
    assert.strictEqual(count(out), 2)
  })
  it('cuts a copy with labels, but no line the ability does not say itself', () => {
    const howl = { name: 'Howl', trigger: 'A wolf is hit', effect: 'It howls for a -1 penalty.', traits: [{ name: 'fear', text: 'Allies are immune.' }] }
    const printed = '**Howl** [@] (fear) **Trigger** A wolf is hit; **Effect** It howls for a –1 penalty.  \n'
    assert.strictEqual(count(html(printed, [howl]), 'A wolf is hit'), 1)
    assert.strictEqual(count(html(printed.replace('–1', '+1'), [howl]), 'A wolf is hit'), 2)
    for (const more of ['Allies are immune.', 'Critical damage success.']) {
      assert.strictEqual(count(html(printed + more, [howl]), more), 1)
    }
  })
  it('keeps a DC that is only in the ability\'s checks, which its line does not print', () => {
    const web = { name: 'Web', text: 'It is stuck.', checks: [{ subtype: 'action_check', text: 'Escape DC 25', dc: 25 }] }
    assert.strictEqual(count(html('**Web** It is stuck.\nEscape DC 25', [web]), 'Escape DC 25'), 1)
  })
  it("keeps a Strike's text, as its ability line has the damage first", () => {
    const out = html('**Melee** jaws +9, **Damage** 1d6 piercing', [{ name: 'Melee', text: 'jaws +9,', damage: [{ formula: '1d6', damage_type: 'piercing' }] }])
    assert.strictEqual(count(out, 'jaws +9'), 2)
  })
  it('draws an ability the text only mentions, or a section without text', () => {
    assert.strictEqual(count(html('A wolf can use Vanishing Leap.')), 1)
    assert.strictEqual(count(html(undefined)), 1)
  })
  it('keeps the rules button of a universal ability that is only a name', () => {
    const out = html('**Darkvision**  \n', [{ name: 'Darkvision', universal_monster_ability: { name: 'Darkvision', text: 'General rules.' } }])
    assert.strictEqual(count(out, 'Darkvision'), 1)
    assert.strictEqual(count(out, 'Monster__uma-toggle'), 1)
  })
})

// Encounter Builder draws blocks that a GM wrote or pasted, which may lack any part.
describe('a block with a part missing', () => {
  const without = (path, schema_version) => {
    const data = { ...structuredClone(creature()), schema_version }
    const keys = path.split('.')
    const last = keys.pop()
    delete keys.reduce((o, k) => o[k], data.stat_block)[last]
    return renderToStaticMarkup(<CreatureStatBlock data={data} />)
  }
  for (const path of ['creature_type', 'senses', 'senses.perception', 'senses.perception.value', 'statistics', 'statistics.str', 'defense', 'defense.ac', 'defense.saves', 'defense.hitpoints', 'offense', 'offense.speed']) {
    it(`draws the rest without ${path}`, () => {
      for (const version of [1.2, 1.4]) {
        const html = without(path, version)
        assert.match(html, /Test Wolf/)
        if (path !== 'offense') assert.match(html, /Melee/)
        assert.doesNotMatch(html, /undefined|<div>; |; <\/div>/)
      }
    })
  }
  it('keeps the special senses, without a Perception, and no empty line', () => {
    const data = creature()
    data.stat_block.senses = { special_senses: [{ name: 'darkvision' }] }
    const html = renderToStaticMarkup(<CreatureStatBlock data={data} />)
    assert.match(html, /darkvision/)
    assert.doesNotMatch(html, /Perception/)
    assert.doesNotMatch(without('senses.perception', 1.4), /Monster__senses/)
  })
})

describe('CreatureStatBlock openSections', () => {
  it('starts its own sections and sidebars open, and leaves the family’s and template’s folded', () => {
    for (const schema_version of [1.2, 1.4]) {
      const data = {
        ...creature({ schema_version }),
        sections: [{ name: 'Winter Wolves', text: 'Cold.', sections: [{ name: 'Pups', text: 'Small.' }] }, { name: 'Pack Tactics', subtype: 'sidebar', text: 'Together.' }],
      }
      const family = { name: 'Wolf Family', text: 'Howls.' }
      data.stat_block.creature_type.family = family
      const draw = (props) => renderToStaticMarkup(<CreatureStatBlock data={data} appliedTemplates={[{ name: 'Elite', text: 'Tougher.' }]} {...props} />)
      const open = draw({ openSections: true })
      for (const words of ['Cold.', 'Small.', 'Together.', 'Wolf Family', 'Elite Template']) assert.ok(open.includes(words), words)
      for (const words of ['Howls.', 'Tougher.']) assert.ok(!open.includes(words), words)
      for (const words of ['Cold.', 'Small.', 'Together.']) assert.ok(!draw().includes(words), words)
    }
  })
})
