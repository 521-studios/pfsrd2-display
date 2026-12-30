import { test } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import OptionWords from './OptionWords.jsx'

const html = (option) => renderToStaticMarkup(React.createElement(OptionWords, { option, name: option.name }, 'ROW'))
const said = (h) => h.replace(/<\/?(span|strong|p|em)\b[^>]*>/g, '').replace(/\s+/g, ' ')
const item = {
  subtype: 'ability', name: 'Shatter', frequency: 'once per day', trigger: 'It falls', text: 'It hurts.', effect: 'Bones fly.',
  range: { text: '15 feet' }, traits: [{ name: 'Void' }], success: 'Nothing.', failure: 'It hurts more.',
  damage: [{ formula: '1d6' }], saving_throw: [{ dc: 99 }],
}

test("an ability can be read before it's picked, without the numbers its level has yet to set", () => {
  const out = html({ name: 'Bony', effects: [{ item }], note: 'The book gives no distance.' })
  assert.match(out, /^<div><div class="option-row">ROW<button[^>]* aria-label="Read Bony" aria-expanded="false"/)
  assert.match(said(out), /hidden="".*Shatter \(void\) Range 15 feet\. Frequency once per day; Trigger It falls; It hurts\. Effect Bones fly\.<div>Success Nothing\.<\/div><div>Failure It hurts more\.<\/div><\/div>Our note: The book gives no distance\./)
  assert.doesNotMatch(out, /1d6|99/)
})

test('what the row or the words already say is left out', () => {
  const out = said(html({ name: 'Shatter', effects: [{ item: { ...item, text: 'It hurts to 15 feet once per day.' } }] }))
  assert.doesNotMatch(out, /Shatter \(|Range|Frequency/)
})

test('an option with nothing to read is just its row; one with only our note has that', () => {
  assert.equal(html({ name: 'Plain', effects: [{ operation: 'adjustment', value: 1 }] }), 'ROW')
  assert.match(html({ name: 'Plain', effects: [], note: 'Ours.' }), /Our note: Ours\./)
})
