import { it, after } from 'node:test'
import assert from 'node:assert'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>')
globalThis.window = dom.window
globalThis.document = dom.window.document
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator // Node 20
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const { default: ItemSlotPicker } = await import('./ItemSlotPicker.js')

const root = createRoot(document.getElementById('root'))
after(() => {
  act(() => root.unmount())
  delete globalThis.window
  delete globalThis.document
  if (globalThis.navigator === dom.window.navigator) delete globalThis.navigator
  dom.window.close()
})
const el = (id) => document.querySelector(`[data-testid="${id}"]`)
const set = (id, value) => act(async () => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el(id)), 'value').set.call(el(id), value)
  el(id).dispatchEvent(new window.Event(id === 'spell-search' ? 'input' : 'change', { bubbles: true }))
})
const names = () => [...document.querySelectorAll('[data-testid="apply-spell"]')].map((b) => b.textContent)

it('2sbrn: the spell search asks again when a tradition is picked, and drops the older answer', async () => {
  const asked = []
  const answers = []
  const searchSpells = (...args) => { asked.push(args); return new Promise((resolve, reject) => answers.push({ resolve, reject })) }
  act(() => root.render(<ItemSlotPicker eligibility={{ spells: { holder: 'wand' } }} searchSpells={searchSpells} onApply={() => {}} />))
  await set('spell-tradition', 'divine')
  assert.deepStrictEqual(asked, []) // nothing typed yet
  await set('spell-tradition', '')
  await set('spell-search', 'he')
  await set('spell-tradition', 'divine')
  assert.deepStrictEqual(asked, [['he', {}], ['he', { tradition: 'divine' }]])
  await act(async () => answers[1].resolve([{ entry_id: '1', name: 'Heal' }]))
  await act(async () => answers[0].resolve([{ entry_id: '2', name: 'Heat Metal' }]))
  assert.deepStrictEqual(names(), ['Heal'])

  await act(async () => document.querySelector('[data-testid="apply-spell"]').click())
  assert.deepStrictEqual([names(), el('spell-search').value, el('spell-tradition').value], [[], '', 'divine'])
  assert.strictEqual(document.activeElement, el('item-slot-picker'))
  await set('spell-search', 'hea')
  assert.ok(document.querySelector('[role=status]')) // before it has anything to say
  const note = () => [...document.querySelectorAll('[role=status], [role=alert]')].filter((e) => e.textContent).map((e) => [e.getAttribute('role'), e.textContent])
  assert.deepStrictEqual(note(), []) // still searching
  await act(async () => answers[2].reject(new Error('503')))
  assert.deepStrictEqual([names(), note()], [[], [['alert', "Couldn't search the spells. Try again."]]])
  await set('spell-search', 'heaz')
  assert.deepStrictEqual(note(), [])
  await act(async () => answers[3].resolve([]))
  assert.deepStrictEqual(note(), [['status', 'No divine spell matches “heaz”.']])
  await set('spell-tradition', '')
  await act(async () => answers[4].resolve([]))
  assert.deepStrictEqual(note(), [['status', 'No spell matches “heaz”.']])
  await set('spell-search', 'h')
  assert.deepStrictEqual(note(), [])
})
