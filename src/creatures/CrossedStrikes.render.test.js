import { test } from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import CreatureStatBlock from './CreatureStatBlock.js'

const at = (i) => `/stat_block/offense/offensive_actions/${i}`
const bomb = { offensive_action_type: 'attack', attack: { name: 'Ranged', weapon: "alchemist's fire", bonus: { bonuses: [7, 2, -3] }, damage: [{ formula: '1d8', damage_type: 'fire' }] } }
const character = (crossed, schema_version) => ({ name: 'X', type: 'character', schema_version, stat_block: { name: 'X', offense: { offensive_actions: [bomb, bomb] } }, character: { crossed } })
const rows = (data, props) => renderToStaticMarkup(<CreatureStatBlock data={data} onRoll={() => {}} {...props} />).split(/(?=<div class="Monster__crossed">)|(?<=<\/div><\/div>)(?=<div)/).filter((h) => h.includes('alchemist'))
const rolls = (html) => html.split('class="Monster__roll"').length - 1

test('fc82.111: a crossed-out Strike is struck through and rolls nothing; a live one of the same name still rolls', () => {
  for (const version of [undefined, 1.5]) {
    const [crossed, live] = rows(character([{ step: 's', strikes: [at(0)] }], version))
    assert.match(crossed, /^<div class="Monster__crossed"><span class="Monster__unseen">Crossed out: <\/span>/)
    assert.match(crossed, /\+7.*1d8/, 'its numbers stay')
    assert.equal(rolls(crossed), 0)
    assert.doesNotMatch(live, /Monster__crossed/)
    assert.equal(rolls(live), 5, 'three attacks, Damage and its dice')
  }
})

test('fc82.111: crossed data that names no Strike, or is malformed, changes nothing and doesn’t crash', () => {
  const plain = renderToStaticMarkup(<CreatureStatBlock data={character(undefined)} onRoll={() => {}} />)
  for (const crossed of [[], [{ step: 's' }], null, 'x', {}, [null, 3], [{ strikes: null }], [{ strikes: [at(9), 4, null] }], [{ strikes: {} }]]) {
    assert.equal(renderToStaticMarkup(<CreatureStatBlock data={character(crossed)} onRoll={() => {}} />), plain, JSON.stringify(crossed))
  }
})
