import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import TemplateStatBlock, { AdjustmentsTable, partitionTemplateRules, TemplateChanges } from './TemplateStatBlock.js'

describe('partitionTemplateRules', () => {
  it('surfaces template-level pool abilities (Catfolk regression)', () => {
    // Catfolk: three text changes, Low-Light Vision at mt.abilities —
    // previously "Add the following abilities." rendered with nothing under
    // it because only changes[].abilities were rendered.
    const mt = {
      changes: [
        { text: '- Replace the human trait with the catfolk trait.' },
        { text: '- Add the Amurrun language.' },
        { text: '- Add the following abilities.' },
      ],
      abilities: [{ name: 'Low-Light Vision' }],
    }
    const rules = partitionTemplateRules(mt)
    assert.strictEqual(rules.poolAbilities.length, 1)
    assert.strictEqual(rules.poolAbilities[0].name, 'Low-Light Vision')
    assert.ok(rules.combinedText.includes('Add the following abilities'))
    assert.strictEqual(rules.abilityChanges.length, 0)
  })

  it('keeps change-embedded abilities on their change', () => {
    const mt = {
      changes: [
        {
          text: 'All host creatures gain the following abilities.',
          abilities: [{ name: 'Cold Stasis' }],
        },
      ],
    }
    const rules = partitionTemplateRules(mt)
    assert.strictEqual(rules.abilityChanges.length, 1)
    assert.strictEqual(rules.combinedText, '')
    assert.strictEqual(rules.poolAbilities.length, 0)
  })

  it('handles family rules objects and empty input', () => {
    assert.deepStrictEqual(partitionTemplateRules(null), {
      combinedText: '',
      abilityChanges: [],
      poolAbilities: [],
    })
  })
})

// Render-level: the real components, so a regression that computes the rules
// right but drops them from the DOM (the Catfolk bug) fails here.
const renderRules = (mt) => renderToStaticMarkup(<TemplateChanges {...partitionTemplateRules(mt)} />)

describe('TemplateChanges (render)', () => {
  it('renders the template-level ability pool under the text changes (Catfolk)', () => {
    const html = renderRules({
      changes: [{ text: '- Add the following abilities.' }],
      abilities: [{ name: 'Low-Light Vision' }],
    })
    assert.match(html, /Add the following abilities.*Monster__template-abilities.*Low-Light Vision/s)
  })

  it('renders change-embedded abilities under their own change', () => {
    const html = renderRules({
      changes: [{ text: 'All host creatures gain the following abilities.', abilities: [{ name: 'Cold Stasis' }] }],
    })
    assert.match(html, /Monster__template-change.*All host creatures gain the following abilities.*Cold Stasis/s)
  })

  it('renders nothing when there are no rules', () => {
    assert.strictEqual(renderRules(null), '')
  })
})

describe('TemplateStatBlock (render)', () => {
  it('renders a collapsed "<name> Template" or "<name> Family" disclosure', () => {
    for (const [key, kind] of [['monster_template', 'Template'], ['monster_family', 'Family']]) {
      const html = renderToStaticMarkup(<TemplateStatBlock template={{ name: 'Cryptid', [key]: { changes: [] } }} />)
      assert.match(html, new RegExp(`aria-expanded="false"[^>]*>.*Cryptid ${kind}</button>`))
      assert.doesNotMatch(html, /Monster__template-body/) // body unmounted while collapsed
    }
  })

  it('renders nothing without a template', () => {
    assert.strictEqual(renderToStaticMarkup(<TemplateStatBlock template={null} />), '')
  })
})

describe('AdjustmentsTable', () => {
  const rows = (adjustments) =>
    renderToStaticMarkup(<AdjustmentsTable adjustments={adjustments} />)
      .split('</tr>').slice(0, -1)
      .map((tr) => [...tr.matchAll(/<t[hd]>(.*?)<\/t[hd]>/g)].map((m) => m[1]))

  it('heads the columns as the books do, level first, with no empty column (3sg)', () => {
    assert.deepStrictEqual(rows([
      { type: 'stat_block_section', 'fast_healing/resistance': '5', hp_decrease: '-20', starting_level: '4-7' },
      { type: 'stat_block_section', hp_decrease: '-40', starting_level: '8-10' },
    ]), [
      ['Starting Level', 'HP Decrease', 'Fast Healing/Resistance'],
      ['4-7', '-20', '5'],
      ['8-10', '-40', '—'],
    ])
    const headings = (key) => rows([{ [key]: '5', level: '1' }])[0]
    assert.deepStrictEqual(headings('weakness_to_fire_and_axes'), ['Level', 'Weakness to Fire and Axes'])
    assert.deepStrictEqual(headings('resistance/feed_hp'), ['Level', 'Resistance/Feed HP'])
    assert.deepStrictEqual(headings('fast_healing,_resistance,_and_weakness'), ['Level', 'Fast Healing, Resistance, and Weakness'])
  })

  it('draws nothing without a column besides the level', () => {
    assert.strictEqual(renderToStaticMarkup(<AdjustmentsTable adjustments={[{ starting_level: '1' }]} />), '')
    assert.strictEqual(renderToStaticMarkup(<AdjustmentsTable />), '')
  })
})
