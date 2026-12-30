import { test, after } from 'node:test'
import assert from 'node:assert'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'

const dom = new JSDOM('<!doctype html><html><body></body></html>')
globalThis.window = dom.window
globalThis.document = dom.window.document
// Node 21+ ships a global navigator; Node 20 (CI) doesn't, and react-dom reads it.
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const { default: OptionWords } = await import('./OptionWords.jsx')

after(() => {
  delete globalThis.window
  delete globalThis.document
  if (globalThis.navigator === dom.window.navigator) delete globalThis.navigator
  dom.window.close()
})

const show = async (option) => {
  const box = document.createElement('div')
  await act(async () => createRoot(box).render(React.createElement(OptionWords, { option, name: option.name }, 'ROW')))
  return box
}
const said = (el) => el.textContent.replace(/\s+/g, ' ').trim()
const item = {
  subtype: 'ability', name: 'Shatter', action_type: { name: 'Reaction' }, frequency: 'once per day', trigger: 'It falls', requirement: 'It has bones',
  text: 'It hurts.', effect: 'Bones fly.', range: { text: '15 feet' }, traits: [{ name: 'Void' }],
  critical_success: 'Luck.', success: 'Nothing.', failure: 'It hurts more.', critical_failure: 'It dies.',
  damage: [{ formula: '1d6' }], saving_throw: [{ dc: 99 }], universal_monster_ability: { name: 'Rule', text: 'It leaps.' },
}

test("an ability can be read before it's picked, without the numbers its level has yet to set", async () => {
  const box = await show({ name: 'Bony', effects: [{ item }], note: 'The book gives no distance.' })
  const [read, ...others] = box.querySelectorAll('button')
  assert.equal(others.length, 0, 'the shared rule opens on the stat block, not here')
  const words = box.querySelector('.option-words')
  assert.deepStrictEqual([read.textContent, read.getAttribute('aria-label'), read.getAttribute('aria-controls')], ['Read', 'Read Bony', words.id])
  for (const open of [false, true, false]) {
    assert.deepStrictEqual([read.getAttribute('aria-expanded'), words.hidden], [String(open), !open])
    await act(async () => read.click())
  }
  for (const part of ['Shatter', '(void)', 'Range 15 feet', 'Frequency once per day', 'Trigger It falls', 'Requirements It has bones', 'It hurts.', 'Effect Bones fly.',
    'Critical Success Luck.', 'Success Nothing.', 'Failure It hurts more.', 'Critical Failure It dies.']) assert.ok(said(words).includes(part), `${part}: ${said(words)}`)
  assert.ok(words.querySelector('[role=img][title=Reaction]'))
  assert.match(said(words), /Our note: The book gives no distance\.$/)
  assert.doesNotMatch(said(box), /1d6|99/)
})

test("an ability named as its row is doesn't say so twice", async () => {
  assert.doesNotMatch(said(await show({ name: 'Shatter', effects: [{ item }] })), /Shatter/)
})

test('an option with nothing to read is just its row; one with only our note has that', async () => {
  assert.equal((await show({ name: 'Plain', effects: [{ operation: 'adjustment', value: 1 }] })).innerHTML, 'ROW')
  assert.match(said(await show({ name: 'Plain', effects: [], note: 'Ours.' })), /Our note: Ours\./)
})
