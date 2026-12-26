import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { injectLinks, linkPayload } from './links.js'
import { DisplayProvider } from '../context/DisplayContext.js'
import Ability from '../creatures/components/Ability.js'
import Skill from '../creatures/components/Skill.js'
import Spell from '../creatures/components/Spell.js'
import Protection from '../creatures/components/Protection.js'
import Protections from '../creatures/components/Protections.js'
import SpellList from '../creatures/components/SpellList.js'
import Knowledges from '../creatures/components/Knowledges.js'

const link = (obj, name, extra = {}) => ({ type: 'link', 'game-obj': obj, aonid: 7, name, alt: name, ...extra })
const withOpen = (el) => React.createElement(DisplayProvider, { value: { onOpenLink: () => {}, monsterName: 'Ghoul' } }, el)
const buttons = (html) => [...html.matchAll(/<button[^>]*class="Monster__link"[^>]*>(.*?)<\/button>/g)].map((m) => m[1].replace(/<\/?span[^>]*>/g, ''))

describe('injectLinks', () => {
  it('buttons the first whole-word mention, case-insensitively, keeping the text', () => {
    const html = injectLinks('<p>You are Frightened 1 and frightened.</p>', [link('Conditions', 'frightened 1')])
    assert.equal(html, '<p>You are <button type="button" class="Monster__link" data-link="0">Frightened 1</button> and frightened.</p>')
  })

  it('skips tags, part-words and text already in a button; escapes names', () => {
    const html = injectLinks('<a title="slowed">unslowed</a> slowed <b>Tom &amp; Jerry</b>', [
      link('Conditions', 'slowed'), link('Conditions', 'slowed'), link('Spells', 'Tom & Jerry'),
    ])
    assert.deepEqual(buttons(html), ['slowed', 'Tom &amp; Jerry'])
    assert.match(html, /title="slowed">unslowed/)
  })

  it('payload carries game-obj, aonid, name, and an entry_id or game_id only when the link has one', () => {
    assert.deepEqual(linkPayload(link('Spells', 'fear')), { 'game-obj': 'Spells', aonid: 7, name: 'fear' })
    assert.equal(linkPayload(link('Spells', 'fear', { 'game-id': 'abc' })).game_id, 'abc')
    assert.equal(linkPayload(link('Spells', 'fear', { 'entry-id': 'e-1' })).entry_id, 'e-1')
  })
})

describe('onOpenLink in the stat block', () => {
  const ability = {
    name: 'Paralysis', text: 'The target is paralyzed for 1 round; see Athletics and the Rules.',
    critical_failure: 'It is paralyzed for 1 minute.',
    links: [link('Conditions', 'paralyzed'), link('Skills', 'Athletics'), link('Rules', 'Rules')],
  }

  it('without onOpenLink, renders no buttons (opt-in)', () => {
    const el = React.createElement(DisplayProvider, { value: { monsterName: 'Ghoul' } }, React.createElement(Ability, { ability, i: 0 }))
    assert.deepEqual(buttons(renderToStaticMarkup(el)), [])
  })

  it('buttons conditions, spells and skills in ability text and degrees, never Rules', () => {
    const html = renderToStaticMarkup(withOpen(React.createElement(Ability, { ability, i: 0 })))
    assert.deepEqual(buttons(html), ['paralyzed', 'Athletics', 'paralyzed'])
  })

  it('buttons a skill, a listed spell and a condition immunity by their own link', () => {
    const skill = renderToStaticMarkup(withOpen(React.createElement(Skill, { skill: { name: 'Stealth', value: 7, link: link('Skills', 'Stealth') } })))
    const spell = renderToStaticMarkup(withOpen(React.createElement(Spell, { spell: { name: 'fear', links: [link('Spells', 'fear')] } })))
    const imm = renderToStaticMarkup(withOpen(React.createElement(Protection, { protection: { name: 'paralyzed', link: link('Conditions', 'paralyzed') } })))
    const trait = renderToStaticMarkup(withOpen(React.createElement(Protection, { protection: { name: 'death', link: link('Traits', 'death') } })))
    assert.deepEqual([buttons(skill), buttons(spell), buttons(imm).length, buttons(trait)], [['Stealth'], ['fear'], 1, []])
  })
})

// 0m3x: a link button is an atomic inline, and Chrome breaks a line after one even
// before a ','; the link and its punctuation share a nowrap span.
describe('a link keeps its trailing punctuation', () => {
  const strip = (html) => html.replace(/<[^>]+>/g, '')

  it('in injected prose', () => {
    const html = injectLinks('<p>detect magic, shield.</p>', [link('Spells', 'detect magic'), link('Spells', 'shield')])
    assert.equal(html, '<p><span class="Monster__nobreak"><button type="button" class="Monster__link" data-link="0">detect magic</button>,</span> '
      + '<span class="Monster__nobreak"><button type="button" class="Monster__link" data-link="1">shield</button>.</span></p>')
  })

  it('in a spell list, to its closing semicolon; the text reads the same', () => {
    const list = { name: 'Cantrips', spells: [
      { name: 'shield', links: [link('Spells', 'shield')] },
      { name: 'light', count: 2, links: [link('Spells', 'light')] },
      { name: 'telekinetic projectile', links: [link('Spells', 'telekinetic projectile')] },
    ] }
    const html = renderToStaticMarkup(withOpen(React.createElement(SpellList, { spell_list: list })))
    assert.match(html, /<span class="Monster__nobreak"><button[^>]*>shield<\/button>,<\/span>/)
    assert.match(html, />light<\/button> \(x2\),/) // the comma follows the count's text
    assert.match(html, /<span class="Monster__nobreak"><button[^>]*>telekinetic projectile<\/button>;<\/span>/)
    assert.match(strip(html), /shield, light \(x2\), telekinetic projectile; $/)
    assert.equal(strip(renderToStaticMarkup(React.createElement(SpellList, { spell_list: list }))), strip(html))
  })

  it('in Recall Knowledge, to the closing parenthesis', () => {
    const k = [{ name: 'Undead', dc: 18, skills: [{ name: 'Religion', link: link('Skills', 'Religion') }, { name: 'Occultism', link: link('Skills', 'Occultism') }] }]
    const html = renderToStaticMarkup(withOpen(React.createElement(Knowledges, { knowledges: k })))
    assert.match(html, />Religion<\/button>,<\/span><\/span> <span class="Monster__nobreak"><button[^>]*>Occultism<\/button>\)<\/span> DC 18/)
    assert.match(html, /Undead <span class="Monster__nobreak">\(<span class="Monster__nobreak"><button[^>]*>Religion</) // pm9e
    assert.match(strip(renderToStaticMarkup(React.createElement(Knowledges, { knowledges: k }))), /Undead \(Religion, Occultism\) DC 18/)
  })

  it('in a protection list, only where a bare name meets its comma', () => {
    const ps = [{ name: 'paralyzed', link: link('Conditions', 'paralyzed') }, { name: 'cold', value: 10 }, { name: 'unconscious', link: link('Conditions', 'unconscious') }]
    const html = renderToStaticMarkup(withOpen(React.createElement(Protections, { protections: ps, protectionType: 'immunities' })))
    assert.equal((html.match(/Monster__nobreak/g) || []).length, 1)
    assert.match(strip(html), /^; Immunities paralyzed, cold 10, unconscious$/)
  })
})
