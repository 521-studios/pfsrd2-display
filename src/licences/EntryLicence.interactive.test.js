import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'

const dom = new JSDOM('<!doctype html><html><body><div></div></body></html>')
globalThis.window = dom.window
globalThis.document = dom.window.document
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator // Node 20 (CI) has none, and react-dom reads it
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const { default: EntryLicence } = await import('./EntryLicence.js')

const book = (name) => ({ name, text: `**${name}** © 2019, Paizo Inc.` })
const OGL = (...books) => ({ name: 'OPEN GAME LICENSE Version 1.0a', text: 'x', sections: books.map(book) })
const ORC = (name, ...more) => ({ name: 'ORC Notice', text: 'x', sections: [{ name: 'Attribution', sections: [book(name)] }, { name: 'Attributing us', sections: [{ name: 'Pathfinder Open Reference', text: '© 2023 Masterwork Tools LLC.' }] }, ...more] })
const host = document.querySelector('div')
let root
afterEach(() => act(async () => root.unmount()))
const show = async (data, get = async () => assert.fail('nothing to ask'), more = {}) => {
  root = createRoot(host)
  await act(async () => root.render(<EntryLicence data={data} get={get} {...more} />))
}
// jsdom fires toggle a task after open changes, as browsers do.
const open = () => act(async () => { host.querySelector('details').open = true; await new Promise((r) => setTimeout(r, 20)) })
const text = () => host.textContent.replace(/\s+/g, ' ')
const has = (...words) => words.forEach((w) => assert.ok(text().includes(w), `${w}\n${text()}`))

test('qw4rw: one line until it’s opened; an OGL entry then has its books and the whole licence', async () => {
  await show({ name: 'Goblin', license: OGL('Bestiary', 'Core Rulebook') }, undefined, { licensesUrl: 'https://x.test/licenses' })
  assert.equal(text(), 'License: Open Game License 1.0a')
  await open()
  has('Goblin is Open Game Content, under the Open Game License Version 1.0a.', 'Bestiary © 2019, Paizo Inc.', 'Core Rulebook © 2019', 'Wizards of the Coast', 'COPYRIGHT NOTICE')
  assert.ok(!text().includes('ORC'))
  assert.equal(host.querySelector('a[href="https://x.test/licenses"]').textContent, 'Licenses of every 521 app')
})

test('qw4rw: an ORC entry with text from an older book: both licences, and the book’s credit from its own record', async () => {
  const old = { name: 'Grab', edition: 'legacy', text: 'Old.', sources: [{ name: 'Bestiary' }] }
  let down = true
  const get = async (path) => {
    if (down) throw new Error('down')
    return path.startsWith('/search') ? { results: [{ name: 'Bestiary', entry_id: 'b' }] } : { license: OGL('Bestiary') }
  }
  await show({ name: 'Ghoul', license: ORC('Monster Core'), stat_block: { abilities: [old] } }, get)
  assert.equal(text(), 'License: ORC License')
  await open()
  has('This isn’t complete. We couldn’t get the credit of: Bestiary.')
  down = false
  await act(async () => host.querySelector('button').click())
  has('ORC Notice', 'Monster Core © 2019', 'Pathfinder Open Reference © 2023 Masterwork Tools LLC.', 'text from older books', 'Grab (Bestiary)', 'Bestiary © 2019, Paizo Inc.', 'COPYRIGHT NOTICE')
  assert.ok(!text().includes('isn’t complete') && !text().includes('Ghoul: Grab') && !host.querySelector('a[href*="licenses"]'))
})

test('qw4rw: a template from the other licence is named; no licence is said, not hidden', async () => {
  await show({ name: 'Orc', license: OGL('Bestiary'), other_licenses: [ORC('Monster Core')] })
  await open()
  has('Orc is Open Game Content, under the Open Game License Version 1.0a, except what is under the ORC License: Monster Core.', 'ORC Notice')
  await act(async () => root.unmount())
  await show({ name: 'Mine' })
  assert.equal(text(), 'License: none we can read')
  await open()
  has('This came without a license we can read.')
})
