import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { JSDOM } from 'jsdom'
import { DisplayProvider } from './DisplayContext.js'
import { EntryLinksProvider } from './EntryLinks.js'
import ConditionCard from '../entries/ConditionCard.js'
import EntryCard from '../entries/EntryCard.js'
import SkillCard from '../entries/SkillCard.js'
import SpellCard from '../entries/SpellCard.js'
import ItemCard from '../items/ItemCard.js'
import HazardStatBlock from '../hazards/HazardStatBlock.js'
import AfflictionStatBlock from '../afflictions/AfflictionStatBlock.js'

const alternate_link = { 'game-obj': 'Feats', aonid: 7, alternate_type: 'legacy' }
const head = { name: 'X', edition: 'remastered', alternate_link }
const CARDS = [
  [ConditionCard, { ...head, text: 'x' }],
  [EntryCard, { ...head, 'game-obj': 'Feats', feat: { level: 1 } }],
  [SkillCard, { ...head, skill: {} }],
  [SpellCard, { ...head, spell: { rank: 1 } }],
  [ItemCard, { ...head, stat_block: { level: 1 } }],
  [ItemCard, { ...head, stat_block: {} }],
  [HazardStatBlock, { ...head, hazard: { name: 'X', level: 1 } }],
  [HazardStatBlock, { ...head, hazard: { name: 'X' } }],
  [AfflictionStatBlock, { ...head, affliction: { name: 'X' } }],
]
const html = (el, links) => renderToStaticMarkup(links ? <EntryLinksProvider value={links}>{el}</EntryLinksProvider> : el)
const buttons = (h) => [...h.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => m[1])
const page = (calls) => ({ onOpenEntry: (l) => calls.push(l), canOpen: (l) => l['game-obj'] === 'Feats', onTrait: (t) => calls.push(t) })

describe('EntryLinks', () => {
  it('every card says its edition and links to the other, only on a page of rules', () => {
    for (const [Card, data] of CARDS) {
      assert.match(html(<Card data={data} />, page([])), /Monster__level.*\(Remastered\).*<button[^>]*>→ Legacy<\/button>.*<hr/, Card.name)
      assert.doesNotMatch(html(<Card data={data} />), /Remastered|<button/, Card.name)
    }
    const inARule = <DisplayProvider value={{ around: ['Conditions:1'] }}><ConditionCard data={CARDS[0][1]} /></DisplayProvider>
    assert.doesNotMatch(html(inARule, page([])), /Remastered/)
    const two = { ...CARDS[1][1], alternate_link: [alternate_link, { ...alternate_link, aonid: 8 }] }
    assert.deepEqual(buttons(html(<EntryCard data={two} />, page([]))), ['→ Legacy 1', '→ Legacy 2'])
  })

  it('a press opens the entry or finds the trait; conditions still open in place', async () => {
    const dom = new JSDOM('<div id="r"></div>')
    Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true })
    const { createRoot } = await import('react-dom/client')
    const { act } = await import('react')
    const calls = []
    const link = (obj, name, aonid) => ({ type: 'link', 'game-obj': obj, name, alt: name, aonid })
    const data = { ...head, 'game-obj': 'Feats', feat: {
      level: 1, traits: [{ name: 'Good', classes: ['alignment'] }, { name: 'Lawful Evil', classes: ['alignment'] }, { name: 'Deadly', value: 'd8' }],
      prerequisite: 'Power Attack', text: 'As Cleave, they are prone near a Lake.',
      links: [link('Feats', 'Power Attack', 3), link('Feats', 'Cleave', 4), link('Conditions', 'prone', 5), link('Rules', 'Lake', 6)],
    } }
    const el = document.getElementById('r')
    const root = createRoot(el)
    const get = () => new Promise(() => {})
    await act(async () => root.render(<EntryLinksProvider value={page(calls)}><DisplayProvider value={{ get }}><EntryCard data={data} /></DisplayProvider></EntryLinksProvider>))
    const all = [...el.querySelectorAll('button')]
    assert.deepEqual(all.map((b) => b.textContent), ['→ Legacy', 'GLE', 'Deadly d8', 'Power Attack', 'Cleave', 'prone'])
    assert.deepEqual(all.map((b) => b.hasAttribute('aria-expanded')), [false, false, false, false, false, true])
    for (const b of all) await act(async () => b.click())
    assert.deepEqual(calls, [
      { 'game-obj': 'Feats', aonid: 7, name: undefined }, ['Good', 'Lawful', 'Evil'], ['Deadly'],
      { 'game-obj': 'Feats', aonid: 3, name: 'Power Attack' }, { 'game-obj': 'Feats', aonid: 4, name: 'Cleave' },
    ])
    assert.ok(el.querySelector('.Monster__rule')) // prone's box
    await act(async () => root.unmount())
  })
})
