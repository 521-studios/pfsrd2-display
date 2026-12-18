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

const link = (obj, name, extra = {}) => ({ type: 'link', 'game-obj': obj, aonid: 7, name, alt: name, ...extra })
const withOpen = (el) => React.createElement(DisplayProvider, { value: { onOpenLink: () => {}, monsterName: 'Ghoul' } }, el)
const buttons = (html) => [...html.matchAll(/<button[^>]*class="Monster__link"[^>]*>(.*?)<\/button>/g)].map((m) => m[1])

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

  it('payload carries game-obj, aonid, name and a game_id only when the link has one', () => {
    assert.deepEqual(linkPayload(link('Spells', 'fear')), { 'game-obj': 'Spells', aonid: 7, name: 'fear' })
    assert.equal(linkPayload(link('Spells', 'fear', { 'game-id': 'abc' })).game_id, 'abc')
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
