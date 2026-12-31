import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Ability from './Ability.js'
import { DisplayProvider } from '../../context/DisplayContext'
import { buildChangedPaths } from '../../shared/patches.js'

// 2ne + lcyx: a stat line (area/range/save/damage) puts a "." before the first section;
// sections run in book order (lead sections, text, effect, stages, Special), each joined
// to the previous with "; " unless that one already ends a sentence.

const rich = {
  name: 'Breath Weapon',
  action_type: { name: 'two-actions' },
  traits: [{ name: 'fire' }, { name: 'evocation' }],
  area: [{ size: 20, unit: 'foot', shape: 'cone' }],
  range: { range: 30, unit: 'feet' },
  saving_throw: { dc: 25, save_type: 'Reflex', basic: true },
  damage: [{ formula: '4d6', damage_type: 'fire' }],
  text: 'The dragon breathes fire.',
  cost: '1 Focus Point',
  frequency: 'once per day',
  effect: 'Deals fire damage.',
  stages: [{ name: 'Stage 1', text: 'sick' }, { name: 'Stage 2', text: 'sicker' }],
  special: 'Recharges on a 5-6.',
}

describe('Ability (render) — period + separators', () => {
  const html = renderToStaticMarkup(<Ability ability={rich} i={0} basePath="/x" />)

  it('renders the stat line', () => {
    assert.match(html, /<strong class="Monster__ability-label">Area<\/strong> 20-foot cone/)
    assert.match(html, /<strong class="Monster__ability-label">Range<\/strong> <span>30 feet<\/span>/)
    assert.match(html, /<strong class="Monster__ability-label">Save<\/strong> <span>DC 25 basic Reflex<\/span>/)
    assert.match(html, /<strong class="Monster__ability-label">Damage<\/strong> 4d6 fire<\/span>\./)
  })

  it('puts a "." after the stat line, then the first section with " "', () => {
    assert.match(html, /4d6 fire<\/span>\.<span> <strong class="Monster__ability-label">Cost<\/strong>/)
  })

  it('joins with "; " unless the previous section ends a sentence', () => {
    assert.match(html, /<span>; <strong class="Monster__ability-label">Frequency<\/strong>/)
    assert.match(html, /<span>; <span class="Markdown">The dragon breathes fire\./) // after "once per day"
    assert.match(html, /<span> <strong class="Monster__ability-label">Effect<\/strong>/) // after "fire."
    assert.match(html, /<span> <strong class="Monster__ability-label">Stage 1<\/strong>/)
    assert.match(html, /<span>; <strong class="Monster__ability-label">Stage 2<\/strong>/)
    assert.match(html, /<span>; <strong class="Monster__ability-label">Special<\/strong>/)
  })

  it('orders cost, frequency, text, effect, stages, special', () => {
    const order = ['Cost', 'Frequency', 'The dragon breathes', 'Effect', 'Stage 1', 'Stage 2', 'Special'].map((s) => html.indexOf(s))
    assert.deepStrictEqual(order, [...order].sort((a, b) => a - b))
  })
})

// lh6d: ";" follows an item activation's cost, and only an activation's.
describe('Ability (render) — item activations', () => {
  const text = (a) => renderToStaticMarkup(<Ability ability={{ name: 'N', effect: 'E.', ...a }} i={0} />).replace(/<[^>]+>/g, '')

  it('puts ";" after an activation, a "." after a stat line, and neither after a creature ability', () => {
    assert.match(text({ subtype: 'activation' }), /N; Effect E\./)
    assert.match(text({ subtype: 'activation', range: { text: '30 feet' } }), /30 feet\. Effect/)
    assert.doesNotMatch(text({ subtype: 'ability' }), /[;.] Effect/)
  })

  it('prints Requirements after Frequency and Trigger, as the books do (pki3)', () => {
    assert.match(text({ requirement: 'R', frequency: 'F', trigger: 'T' }), /Frequency F; Trigger T; Requirements R; Effect E\./)
  })
})

describe('Ability (render) — each stat field independently triggers the period', () => {
  const cases = [
    ['area', { name: 'A', area: [{ size: 10, unit: 'foot', shape: 'burst' }], text: 't' }],
    ['range', { name: 'A', range: { range: 30, unit: 'feet' }, text: 't' }],
    ['saving_throw', { name: 'A', saving_throw: { dc: 20, save_type: 'Reflex' }, text: 't' }],
    ['damage', { name: 'A', damage: [{ formula: '1d6', damage_type: 'fire' }], text: 't' }],
  ]
  for (const [field, ability] of cases) {
    it(`${field} alone puts a "." before the text`, () => {
      const html = renderToStaticMarkup(<Ability ability={ability} i={0} basePath="/x" />)
      assert.match(html, /\.<span> <span class="Markdown">t<\/span>/)
    })
  }
  it('an empty area array does NOT trigger the period', () => {
    const html = renderToStaticMarkup(<Ability ability={{ name: 'A', area: [], text: 't' }} i={0} basePath="/x" />)
    assert.doesNotMatch(html, /\.<span> <span class="Markdown">t/)
  })
})

// lcyx: Adult Cinder Dragon (Monster Core 2) as served on staging.
describe('Ability (render) — book order, no repeated numbers', () => {
  const boiling = {
    name: 'Boiling Blood',
    action_type: { name: 'Reaction' },
    traits: [{ name: 'Fire' }],
    damage: [{ damage_type: 'fire', formula: '8d6' }],
    saving_throw: [{ basic: true, dc: 34, save_type: 'Ref' }],
    trigger: 'The dragon is critically hit with a melee attack',
    effect: "The dragon's superheated blood spills onto the attacker. The target takes 8d6 fire damage (DC 34 basic Reflex save).",
  }
  const pyre = {
    name: 'Pyre Breath',
    area: [{ shape: 'cone', size: 50, text: '50-foot cone', unit: 'feet' }],
    damage: [{ damage_type: 'fire', formula: '13d6' }, { damage_type: 'fire', formula: '2d6', persistent: true }],
    frequency: '1d4 rounds',
    saving_throw: [{ basic: true, dc: 34, save_type: 'Ref' }],
    text: 'The dragon breathes a blast of flame that deals 13d6 fire damage in a 50-foot cone (DC 34 basic Reflex save). Creatures that critically fail their save catch fire, taking 2d6 persistent fire damage.',
  }
  const stoke = {
    name: 'Stoke the Flames',
    damage: [{ damage_type: 'fire', formula: '4d6' }],
    range: { range: 60, text: 'within 60 feet', unit: 'feet' },
    text: 'Every foe within 60 feet that is taking persistent fire damage takes 4d6 fire damage.',
  }
  const html = (a) => renderToStaticMarkup(<Ability ability={a} i={0} />)

  it('drops save/damage/area/range lines the prose already states', () => {
    for (const a of [boiling, pyre, stoke]) {
      assert.doesNotMatch(html(a), /Monster__ability-label">(Save|Damage|Area|Range)</, a.name)
      assert.doesNotMatch(html(a), /<\/span>\.<span>/, `${a.name}: no stray period`)
    }
  })

  it('puts Trigger before Effect and Frequency before the text', () => {
    const b = html(boiling)
    assert.ok(b.indexOf('Trigger') < b.indexOf('Effect'))
    assert.match(b, /melee attack<\/span><\/span><span>; <strong class="Monster__ability-label">Effect/)
  })

  it('hides a Frequency the prose already states (breath weapons), keeps one it does not', () => {
    const p = html({ ...pyre, text: `${pyre.text} The dragon can't use Pyre Breath again for 1d4 rounds.` })
    assert.doesNotMatch(p, /Frequency/)
    const f = html({ name: 'F', frequency: 'once per day', text: 'It heals.' })
    assert.ok(f.indexOf('Frequency') < f.indexOf('It heals.'))
  })

  it('keeps a line the prose does not state, e.g. a template-raised DC', () => {
    const elite = { ...boiling, saving_throw: [{ basic: true, dc: 36, save_type: 'Ref' }] }
    assert.match(html(elite), /Save<\/strong> <span>DC 36 basic Reflex<\/span>/)
    assert.doesNotMatch(html(elite), /Damage<\/strong>/)
  })

  it('does not count "3d6" inside "13d6" as stated', () => {
    const a = { name: 'A', damage: [{ formula: '3d6', damage_type: 'fire' }], text: 'deals 13d6 fire.' }
    assert.match(html(a), /Damage<\/strong> 3d6 fire<\/span>\./)
  })

  it('renders persistent damage with no space before the full stop', () => {
    const a = { name: 'A', damage: [{ formula: '2d6', damage_type: 'fire', persistent: true }] }
    assert.match(html(a), /Damage<\/strong> 2d6 persistent fire<\/span>\.</)
  })
})

// zl94: a save with no number printed "DC Will" and dropped the rule for setting the DC.
describe('Ability (render) — a save with no DC number', () => {
  const html = (saving_throw, more) => renderToStaticMarkup(
    <DisplayProvider value={{ onOpenLink: () => {} }}>
      <Ability ability={{ name: 'Curse', ability_type: 'affliction', saving_throw: [saving_throw], text: 'Rest.', ...more }} i={0} />
    </DisplayProvider>,
  )
  const text = (h) => h.replace(/<[^>]+>/g, '')

  it('prints its text', () => {
    const h = html({ save_type: 'Will', text: "Will, using the high spell DC for the ghoul's level" })
    assert.match(text(h), /Saving Throw Will, using the high spell DC for the ghoul(&#x27;|')s level\. Rest\./)
  })

  it("keeps the text's links", () => {
    const links = [{ type: 'link', name: 'sickened', alt: 'sickened', 'game-obj': 'Conditions', aonid: 91 }]
    assert.match(html({ save_type: 'Fort', text: 'Fortitude, or sickened' }, { links }), /<button[^>]*>sickened<\/button>/)
  })

  it('does not repeat a modifier the text already holds, or double the full stop', () => {
    const modifiers = [{ name: "use a high DC for the nosferatu's level" }]
    const plague = text(html({ save_type: 'Fort', modifiers, text: "Fortitude (use a high DC for the nosferatu's level)" }))
    assert.equal(plague.match(/use a high DC/g).length, 1)
    assert.match(text(html({ save_type: 'Fort', text: 'DC 16 Fortitude.' })), /Saving Throw DC 16 Fortitude\. Rest\./)
  })

  it('falls back to the save type when there is no text either', () => {
    assert.match(text(html({ save_type: 'Fort' })), /Saving Throw DC Fortitude\. Rest\./)
  })

  it('still prints the number when there is one', () => {
    assert.match(text(html({ save_type: 'Will', dc: 30, text: 'DC 28 Will' })), /Saving Throw DC 30 Will\. Rest\./)
  })
})

describe('Ability (render) — no stat line', () => {
  it('omits the "." before the text when there is no area/range/save/damage', () => {
    const html = renderToStaticMarkup(
      <Ability ability={{ name: 'Aura', text: 'A quiet aura.' }} i={0} basePath="/x" />,
    )
    // No stat line → the text is not preceded by a period.
    assert.doesNotMatch(html, /\. <span class="Markdown">A quiet aura\./)
    assert.match(html, /<span class="Markdown">A quiet aura\.<\/span>/)
  })
})

// 1ro0: the UMA name is a disclosure — a native button carrying aria-expanded.
describe('Ability UMA toggle', () => {
  it('renders a collapsed disclosure button for a UMA ability', () => {
    const html = renderToStaticMarkup(
      React.createElement(Ability, { ability: { name: 'Darkvision', universal_monster_ability: { name: 'Darkvision', text: 'x' } } }),
    )
    assert.match(html, /<button type="button" class="Monster__uma-toggle" aria-expanded="false"><strong class="Monster__ability-name">Darkvision<\/strong><\/button>/)
  })
})

describe('Ability (render) — a changed number is highlighted in the text (y57m)', () => {
  const screech = {
    name: 'Bloodcurdling Screech',
    text: 'Each creature must attempt a DC 22 Will save, taking 2d6+2 mental damage. A DC 220 check is not it. Later, DC 22 again.',
    failure: 'Frightened 2, and another DC 22 save.',
    saving_throw: [{ dc: 22, save_type: 'Will', text: 'DC 22 Will save' }],
    damage: [{ formula: '2d6+2', damage_type: 'mental' }],
  }
  const render = (ability, path, op = 'replace') => {
    const changedPaths = buildChangedPaths([{ template_name: 'Elite', operations: [{ op, path }] }], { a: ability })
    return renderToStaticMarkup(<DisplayProvider value={{ changedPaths }}><Ability ability={ability} i={0} basePath="/a" /></DisplayProvider>)
  }
  const marked = (html) => [...html.matchAll(/<span class="Monster__changed" title="Modified by Elite">(.*?)<\/span>/g)].map((m) => m[1])

  it('marks every mention of a changed DC, and nothing else', () => {
    const html = render(screech, '/a/saving_throw/0/dc')
    assert.deepStrictEqual(marked(html), ['DC 22', 'DC 22', 'DC 22'])
    assert.doesNotMatch(html, /<button|Save<\/strong>|[\uE000\uE001]/)
  })

  it('marks changed damage dice, and a 1.3 saving throw object', () => {
    assert.deepStrictEqual(marked(render(screech, '/a/damage/0/formula')), ['2d6+2'])
    assert.deepStrictEqual(marked(render({ ...screech, saving_throw: screech.saving_throw[0] }, '/a/saving_throw/dc')), ['DC 22', 'DC 22', 'DC 22'])
  })

  it('marks nothing for another change, or when the whole ability is new', () => {
    assert.deepStrictEqual(marked(render(screech, '/a/name')), [])
    const added = render(screech, '/a', 'add')
    assert.match(added, /Monster__changed--block/)
    assert.deepStrictEqual(marked(added), [])
  })

  it('leaves a longer formula that starts with the changed one alone', () => {
    const claws = { name: 'Claws', text: 'Deals 2d6 fire, or 2d6+4 cold, or 2d6-1 acid.', damage: [{ formula: '2d6', damage_type: 'fire' }] }
    assert.deepStrictEqual(marked(render(claws, '/a/damage/0/formula')), ['2d6'])
  })

  it('prints the damage line when the text says only a longer formula', () => {
    const claws = { name: 'Claws', text: 'Deals 2d6+2 fire.', damage: [{ formula: '2d6', damage_type: 'fire' }] }
    assert.match(render(claws, '/a/damage/0/formula'), /Damage<\/strong> 2d6 fire/)
  })

  it('copes with text that holds a mark, and a stage with no text', () => {
    const odd = { ...screech, text: `\uE000${screech.text}`, stages: [{ name: 'Stage 1' }] }
    assert.deepStrictEqual(marked(render(odd, '/a/saving_throw/0/dc')), ['DC 22'])
  })

  // The shapes of PFSRD2-Parser-2cby.
  const engulf = {
    name: 'Engulf',
    text: 'DC 27 Reflex save, Escape DC 25, and a DC 31 Thievery check.',
    failure: 'Stuck: Escape DC 29.',
    critical_failure: 'Stuck and prone (DC 29 Athletics), taking 3d6 acid. DC 30 Fortitude save.',
    saving_throw: [{ dc: 27, save_type: 'Ref' }],
    checks: [{ subtype: 'action_check', text: 'Escape DC 25', dc: 25 }, { subtype: 'skill_check', text: 'DC 31 Thievery check', dc: 31 }],
    degree_effects: [
      { degree: 'failure', checks: [{ subtype: 'action_check', text: 'Escape DC 29', dc: 29 }] },
      { degree: 'critical_failure', damage: [{ formula: '3d6', damage_type: 'acid' }], saving_throw: [{ dc: 30, save_type: 'Fort' }] },
    ],
  }

  it('marks a changed check, and leaves the other DCs alone (1n2za)', () => {
    assert.deepStrictEqual(marked(render(engulf, '/a/checks/0/dc')), ['DC 25'])
    assert.deepStrictEqual(marked(render(engulf, '/a/checks/1/dc')), ['DC 31'])
    assert.deepStrictEqual(marked(render(engulf, '/a/saving_throw/0/dc')), ['DC 27'])
  })

  it('marks a number of one degree in that degree only (1n2za)', () => {
    const html = render(engulf, '/a/degree_effects/0/checks/0/dc')
    assert.deepStrictEqual(marked(html), ['DC 29'])
    assert.match(html, /prone \(DC 29 Athletics\)/) // the other degree's, unmarked
    assert.deepStrictEqual(marked(render(engulf, '/a/degree_effects/1/saving_throw/0/dc')), ['DC 30'])
    assert.deepStrictEqual(marked(render(engulf, '/a/degree_effects/1/damage/0/formula')), ['3d6'])
  })

  it('prints a check only where the text says it', () => {
    assert.strictEqual(render({ ...engulf, checks: [{ text: 'DC 99 Arcana check', dc: 99 }] }, '/a/name').includes('99'), false)
  })

  it('leaves a flat damage number alone, as it could be any number', () => {
    const flat = { name: 'Constrict', text: '5 bludgeoning within 5 feet', damage: [{ formula: '5', damage_type: 'bludgeoning' }] }
    assert.deepStrictEqual(marked(render(flat, '/a/damage/0/formula')), [])
  })
})
