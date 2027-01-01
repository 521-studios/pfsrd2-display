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
const { default: RuleHost } = await import('../shared/RuleHost.js')
const { EntryLink } = await import('../shared/links.js')
const { DisplayProvider } = await import('../context/DisplayContext.js')
const { default: ItemCard } = await import('../items/ItemCard.js')
const { default: HazardStatBlock } = await import('../hazards/HazardStatBlock.js')
const { default: AfflictionStatBlock } = await import('../afflictions/AfflictionStatBlock.js')
const { default: EntryLicence, LicenceContext } = await import('./EntryLicence.js')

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
  assert.equal(host.querySelector('a[href="https://x.test/licenses"]').textContent, 'All 521 Studios licenses')
})

test('qw4rw: an ORC entry with text from an older book: both licences, and the book’s credit from its own record', async () => {
  const old = { name: 'Grab', edition: 'legacy', text: 'Old.', sources: [{ name: 'Bestiary' }] }
  let down = true
  const get = async (path) => {
    if (down) throw new Error('down')
    return path.startsWith('/search') ? { results: [{ name: 'Bestiary', entry_id: 'b' }] } : { license: OGL('Bestiary') }
  }
  await show({ name: 'Ghoul', license: ORC('Monster Core'), stat_block: { abilities: [old] } }, get)
  assert.equal(text(), 'License: ORC License and Open Game License 1.0a') // the record alone says so
  await open()
  has('This isn’t complete. We couldn’t get the credit of: Bestiary.')
  down = false
  await act(async () => host.querySelector('button').click())
  assert.equal(document.activeElement, host.querySelector('summary'))
  has('ORC Notice', 'Monster Core © 2019', 'Pathfinder Open Reference © 2023 Masterwork Tools LLC.', 'text from older books', 'Grab (Bestiary)', 'Bestiary © 2019, Paizo Inc.', 'COPYRIGHT NOTICE')
  assert.ok(!text().includes('isn’t complete') && !text().includes('Ghoul: Grab') && !host.querySelector('a[href*="licenses"]'))
})

test('qw4rw: a template from the other licence is named; no licence is said, not hidden', async () => {
  await show({ name: 'Orc', license: OGL('Bestiary'), other_licenses: [ORC('Monster Core')] })
  assert.equal(text(), 'License: ORC License and Open Game License 1.0a')
  await open()
  has('Orc is Open Game Content, under the Open Game License Version 1.0a, except what is under the ORC License: Monster Core.', 'ORC Notice')
  await act(async () => root.unmount())
  await show({ name: 'Mine' })
  assert.equal(text(), 'License: none we can read')
  await open()
  has('This came without a license we can read.')
})

test('qw4rw: a book that turns out to be under the OGL corrects the closed line once it’s opened', async () => {
  const get = async (path) => (path.startsWith('/search') ? { results: [{ name: 'Rage of Elements', entry_id: 'b' }] } : { license: OGL('Rage of Elements') })
  await show({ name: 'Ogre', license: ORC('Monster Core'), strike: { name: 'Reactive Strike', edition: 'remastered', text: 'x', sources: [{ name: 'Rage of Elements' }] } }, get)
  assert.equal(text(), 'License: ORC License')
  await open()
  assert.equal(host.querySelector('summary').textContent, 'License: ORC License and Open Game License 1.0a')
})

test('qw4rw: a rule opened inside an entry has its own line, only in an app that shows them', async () => {
  const link = { 'game-obj': 'Conditions', aonid: 1, name: 'Blinded' }
  const entry = { name: 'Blinded', aonid: 1, 'game-obj': 'Conditions', 'game-id': 'g', text: 'You can’t see.', sources: [{ name: 'Player Core', page: 442 }], license: ORC('Player Core') }
  const get = async () => ({ entry, results: [entry], ...entry })
  for (const value of [{ get, licensesUrl: null }, null]) {
    root = createRoot(host)
    await act(async () => root.render(
      <LicenceContext.Provider value={value}>
        <DisplayProvider value={{ get }}><RuleHost><EntryLink link={link} /></RuleHost></DisplayProvider>
      </LicenceContext.Provider>))
    await act(async () => host.querySelector('button').click())
    has('You can’t see.', 'Source: Player Core, pg. 442')
    assert.equal(text().includes('License: ORC License'), !!value)
    if (value) await act(async () => root.unmount())
  }
})

test('qw4rw: items, hazards and afflictions say their source too, as every other card does', async () => {
  const sources = [{ name: 'GM Core', page: 99 }]
  for (const [Card, data] of [[ItemCard, { name: 'Rope', stat_block: { level: 0 } }], [HazardStatBlock, { hazard: { name: 'Pit', level: 1 } }], [AfflictionStatBlock, { affliction: { name: 'Plague' } }]]) {
    root = createRoot(host)
    await act(async () => root.render(<Card data={{ ...data, sources }} />))
    assert.equal(host.querySelector('.Monster > :last-child').textContent, 'Source: GM Core, pg. 99', Card.name)
    await act(async () => root.unmount())
  }
  root = createRoot(host)
})

test('qw4rw: the credits follow the entry as it changes, and a new get on each render asks for nothing twice', async () => {
  let asked = 0
  const get = () => async (path) => {
    asked++
    await new Promise((r) => setTimeout(r, 5))
    return path.startsWith('/search') ? { results: [{ name: 'Feybound', entry_id: 'b' }] } : { license: ORC('Feybound') }
  }
  const bare = { name: 'Bagman', sources: [{ name: 'Feybound' }], license: { ...ORC('x'), sections: [{ name: 'Attribution', sections: [] }] } }
  await show(bare, get())
  assert.equal(asked, 0)
  await open()
  for (let i = 0; i < 8; i++) await act(async () => { root.render(<EntryLicence data={bare} get={get()} />); await new Promise((r) => setTimeout(r, 3)) })
  has('Feybound © 2019, Paizo Inc.')
  assert.equal(asked, 2)
  await act(async () => root.render(<EntryLicence data={{ ...bare, other_licenses: [OGL('Bestiary')] }} get={get()} />))
  has('Bestiary © 2019', 'License: ORC License and Open Game License 1.0a')
  await act(async () => root.render(<EntryLicence data={{ ...bare, other_licenses: [{}] }} get={get()} />))
  has('Part of this came without a license we can read.')
  assert.ok(!text().includes('Bestiary'))
})
