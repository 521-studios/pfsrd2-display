import { describe, it, after, afterEach } from 'node:test'
import assert from 'node:assert'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'

const dom = new JSDOM('<!doctype html><html><body></body></html>')
globalThis.window = dom.window
globalThis.document = dom.window.document
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const { default: Sections } = await import('../creatures/components/Sections.js')
const { default: Spells } = await import('../creatures/components/Spells.js')
const { default: TemplateStatBlock } = await import('../creatures/components/TemplateStatBlock.js')
const { default: ItemCard } = await import('../items/ItemCard.js')
const { DisplayProvider } = await import('../context/DisplayContext.js')

let root, container
after(() => {
  delete globalThis.window
  delete globalThis.document
  if (globalThis.navigator === dom.window.navigator) delete globalThis.navigator
  dom.window.close()
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
})
// Mounts it, opens every collapsed part and returns the text.
function shown(el) {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root.render(el))
  for (let b; (b = container.querySelector('.Monster__collapsible[aria-expanded="false"]')); ) act(() => b.click())
  return container.textContent.replace(/\s+/g, ' ')
}
const times = (text, word) => text.split(word).length - 1

const block = {
  name: 'Primal Prepared Spells',
  saving_throw: { dc: 28 },
  spell_attack: 20,
  spell_list: [{ level: 1, level_text: '1st', spells: [{ name: 'grease' }] }],
}
const oldText = '**Primal Prepared Spells** DC 28, attack +20; **1st** *grease*'

// xkii: spell lists leave `text`, and until every environment has that data a card meets both.
describe('a section’s structured spells', () => {
  const views = {
    section: (s) => <Sections sections={[s]} />,
    sidebar: (s) => <Sections sections={[{ ...s, subtype: 'sidebar' }]} />,
    'template section': (s) => <TemplateStatBlock template={{ name: 'Brine', sections: [s] }} />,
  }
  for (const [name, view] of Object.entries(views)) {
    it(`${name}: draws the list that has left the text`, () => {
      assert.match(shown(view({ name: 'Young', text: 'Prose.', spells: [block] })), /Prose\. ?Primal Prepared Spells DC 28, attack \+20; 1st grease/)
    })
    it(`${name}: draws a list still in the text once`, () => {
      assert.strictEqual(times(shown(view({ name: 'Young', text: oldText, spells: [block] })), 'grease'), 1)
    })
  }

  it('shows all of a sidebar on one press: its subsections, their lists and a sidebar inside it', () => {
    const inner = { name: 'Other Names', subtype: 'sidebar', text: 'Many names.' }
    const sidebar = {
      name: 'Dragon Spellcasters', subtype: 'sidebar', text: 'Intro.',
      sections: [{ name: 'Young', spells: [block] }, { name: 'Divine', text: 'Prose.', spells: [{ ...block, saving_throw: { dc: 30 } }], sections: [{ name: 'Deeper', text: 'More.' }] }, inner],
    }
    shown(<Sections sections={[sidebar]} />)
    const title = container.querySelector('button')
    act(() => title.click())
    assert.strictEqual(container.textContent, 'Dragon Spellcasters')
    act(() => title.click())
    assert.match(container.textContent.replace(/\s+/g, ' '), /Intro\. ?Young ?Primal Prepared Spells DC 28, .*grease.*Divine ?Prose\. ?Primal Prepared Spells DC 30, .*grease.*Deeper ?More\. ?Other Names ?Many names\./)
    assert.deepStrictEqual([...container.querySelectorAll('[aria-expanded]')].map((e) => e.textContent), ['Dragon Spellcasters', 'Other Names'])
    assert.deepStrictEqual([...container.querySelectorAll('.Monster__sidebar-subheading')].map((e) => e.textContent), ['Young', 'Divine', 'Deeper'])
    assert.strictEqual(container.querySelector('.Monster__section-text'), null, 'its text looks like the sidebar’s own')
  })

  it('knows "**Primal Prepared Spells DC** 28" is the same list', () => {
    const text = '**Primal Prepared Spells DC** 28; **1st** *grease*'
    assert.strictEqual(times(shown(<Sections sections={[{ name: 'Young', text, spells: [block] }]} />), 'grease'), 1)
  })

  it('prints a DC and attack that vary, and a list that names no spells', () => {
    const varies = { name: 'Occult Innate Spells', saving_throw: { dc_text: 'varies' }, spell_attack_text: 'varies', spell_list: [{ level_text: 'Rituals' }] }
    assert.match(shown(<Sections sections={[{ name: 'Visitant', spells: [varies] }]} />), /DC varies, attack varies; Rituals/)
  })

  it('prints what the books put in parentheses after a DC', () => {
    const saving_throw = { dc: 24, modifiers: [{ name: 'DC 18 bosun' }] }
    const line = (b) => shown(<Sections sections={[{ name: 'Shipboard', spells: [{ ...block, saving_throw, ...b }] }]} />).replace(/\u00a0/g, ' ')
    assert.match(line({}), /DC 24 \(DC 18 bosun\), attack \+20; 1st/)
    assert.match(line({ spell_attack: undefined }), /DC 24 \(DC 18 bosun\); 1st/)
  })

  it('prints the attack that varies after a DC, alone, and never beside a number', () => {
    const line = (b) => shown(<Sections sections={[{ name: 'Visitant', spells: [{ name: 'Innate', ...b }] }]} />)
    assert.match(line({ spell_attack_text: 'varies', spell_list: [] }), /Innate attack varies ?$/)
    assert.match(line({ spell_attack: 9, spell_attack_text: 'varies', spell_list: [] }), /Innate attack \+9 ?$/)
  })

  it('prints the younger dragon a list adds to as the books do, after the DC and attack', () => {
    const line = (b) => shown(<Sections sections={[{ name: 'Adult', spells: [{ ...block, ...b }] }]} />)
    assert.match(line({ notes: ['As young brine dragon'] }), /Spells DC 28, attack \+20; As young brine dragon, plus 1st grease/)
    assert.match(line({ notes: ['+4 damage', 'as young brine dragon'] }), /DC 28, \+4 damage, attack \+20; as young brine dragon, plus 1st/)
    assert.match(line({ notes: ['As young brine dragon'], saving_throw: undefined }), /Spells attack \+20; As young brine dragon, plus 1st/)
    assert.match(line({ notes: ['As young brine dragon'], spell_attack: undefined }), /DC 28; As young brine dragon, plus 1st/)
    assert.match(line({ notes: ['As young brine dragon'], spell_attack: undefined, saving_throw: undefined }), /Spells As young brine dragon, plus 1st/)
    assert.match(line({ notes: ['As young brine dragon'], spell_list: [] }), /attack \+20; As young brine dragon ?$/)
    assert.match(line({ notes: ['Asterisked spells are signature'] }), /DC 28, Asterisked spells are signature, attack \+20; 1st/)
  })

  it('keeps each note’s own path when the younger dragon’s moves to the end', () => {
    shown(
      <DisplayProvider value={{ onEdit: () => {}, editLabel: () => 'Edit' }}>
        <Spells spells={{ ...block, notes: ['As young brine dragon', '+4 damage'] }} i={0} basePath="/s" />
      </DisplayProvider>
    )
    const at = (path) => container.querySelector(`[data-edit="${path}"]`).textContent
    assert.deepStrictEqual([at('/s/notes/0'), at('/s/notes/1')], ['As young brine dragon', '+4 damage'])
  })

  it('offers no edit button: the editor’s paths are the stat block’s own', () => {
    const asked = []
    shown(
      <DisplayProvider value={{ onEdit: () => {}, editLabel: (p) => asked.push(p) && 'Edit', editNote: (p) => asked.push(p) && 'check' }}>
        <Sections sections={[{ name: 'Young', spells: [block] }]} />
      </DisplayProvider>
    )
    assert.deepStrictEqual(asked, [])
  })

  it('names the section, not the card’s creature, in the attack roll', () => {
    const rolls = []
    shown(
      <DisplayProvider value={{ monsterName: 'Adult Brine Dragon', onRoll: (r) => rolls.push(r.label) }}>
        <Sections sections={[{ name: 'Young', spells: [block] }]} />
      </DisplayProvider>
    )
    act(() => [...container.querySelectorAll('button')].find((b) => b.textContent.includes('+20')).click())
    assert.deepStrictEqual(rolls, ['Young Primal Prepared Spells Attack'])
  })
})

describe('a staff’s spell_slots.entries', () => {
  const spell_slots = { holder: 'staff', entries: [{ rank: 'cantrip', spells: [{ name: 'daze' }] }, { rank: 2, spells: [{ name: 'augury' }, { name: 'shillelagh', note: 'the staff only' }] }] }
  const lines = () => [...container.querySelectorAll('li')].map((l) => l.textContent)
  const card = (stat_block, props) => shown(<ItemCard data={{ name: 'Staff', stat_block }} {...props} />)

  it('are listed by rank', () => {
    card({ text: 'A staff.', spell_slots })
    assert.deepStrictEqual(lines(), ['Cantrip daze', '2nd augury, shillelagh (the staff only)'])
  })

  it('are listed once while the text has them', () => {
    // One bullet each: every rank ending, and "Cantrips" (Staff of Metal).
    for (const text of ['* Cantrip augury', '* Cantrips augury', 'A staff.\n* **Cantrip** *augury*', ...['1st', '2nd', '3rd', '4th'].map((r) => `* ${r} augury`), '* **1st** *augury*']) {
      assert.strictEqual(times(card({ text, spell_slots }), 'augury'), 1)
    }
  })

  it('label every rank as the books do', () => {
    card({ text: '* A bullet that names no rank', spell_slots: { entries: [1, 2, 3, 4, 10].map((rank) => ({ rank, spells: [{ name: 'x' }] })) } })
    assert.deepStrictEqual(lines().slice(1), ['1st x', '2nd x', '3rd x', '4th x', '10th x'])
  })

  it('are listed for each version, and for the chosen one alone', () => {
    const variants = [{ name: 'Staff', spell_slots }, { name: 'Staff (Greater)', spell_slots: { entries: [{ rank: 3, spells: [{ name: 'paralyze' }] }] } }]
    card({ text: 'A staff.', variants })
    assert.strictEqual(lines().length, 3)
    card({ text: 'A staff.', variants }, { variant: 1 })
    assert.deepStrictEqual(lines(), ['3rd paralyze'])
  })
})
