import { describe, it, after } from 'node:test'
import assert from 'node:assert'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://display.pfsrd2.staging.521studios.com/?creature=x' })
globalThis.window = dom.window
globalThis.document = dom.window.document
// Node 21+ ships a global navigator; Node 20 (CI) doesn't, and react-dom reads it.
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const { showsLab, useSeen } = await import('./seen.js')
let seen
const Seen = ({ user }) => { seen = useSeen(user); return null }

after(() => {
  delete globalThis.window
  delete globalThis.document
  if (globalThis.navigator === dom.window.navigator) delete globalThis.navigator
  dom.window.close()
})

const ALL = ['lets-roll', 'encounter-builder', 'party-treasure', 'monster-lab', 'rules-reference', 'account']
let open = ALL
globalThis.fetch = async (url) => {
  assert.strictEqual(url, 'https://auth.staging.521studios.com/apps.json')
  return { status: 200, json: async () => ({ apps: open }) }
}
const token = (apps) => `x.${btoa(JSON.stringify({ sub: 'u', iat: 1, apps }))}.x`
const names = () => ['encounter-builder', 'party-treasure', 'monster-lab'].filter((a) => seen.can(a)) // not its own, nor those always open

describe('useSeen', () => {
  it('leaves out what this person can’t see, and nothing until it knows (04mpl.7)', async () => {
    open = ['rules-reference', 'monster-lab', 'account']
    const root = createRoot(document.body.appendChild(document.createElement('div')))
    const show = (user) => act(async () => root.render(React.createElement(Seen, { user })))
    await show(undefined)
    assert.deepStrictEqual(names(), [])
    await show({ profile: { sub: 'u' }, access_token: token(ALL) })
    assert.strictEqual(names().length, 3)
    await show(null) // signed out: what's open to everyone
    assert.deepStrictEqual(names(), ['monster-lab'])
    await show({ profile: { sub: 'u' }, access_token: token(['account']) })
    assert.deepStrictEqual(names(), [])
    await act(async () => root.unmount())
    open = ALL
  })

  it('never shows one person’s apps to the next, nor an answer that comes late', async () => {
    const real = globalThis.fetch, waiting = []
    globalThis.fetch = () => new Promise((done) => waiting.push((apps) => done({ status: 200, json: async () => ({ apps }) })))
    const root = createRoot(document.body.appendChild(document.createElement('div')))
    const show = (user) => act(async () => root.render(React.createElement(Seen, { user })))
    await show({ profile: { sub: 'u' }, access_token: token(ALL) })
    assert.strictEqual(names().length, 3)
    await show(null) // signed out, and the public list is still on its way
    assert.deepStrictEqual(names(), [])
    await show({ profile: { sub: 'v' }, access_token: token(['account', 'party-treasure']) })
    assert.deepStrictEqual(names(), ['party-treasure'])
    await act(async () => waiting.forEach((answer) => answer(ALL)))
    assert.deepStrictEqual(names(), ['party-treasure'])
    await act(async () => root.unmount())
    globalThis.fetch = real
  })

  it('has Monster Lab’s search for who can see it; a link to it waits for no answer', () => {
    const seen = (state, lab) => ({ state, can: (app) => lab && app === 'monster-lab' })
    assert.deepStrictEqual([showsLab(seen('open', true), ''), showsLab(seen('open', false), '?mode=lab'), showsLab(seen('unknown', false), '?mode=lab'), showsLab(seen('checking', false), ''), showsLab(seen('checking', false), '?mode=lab')], [true, false, false, false, true])
  })
})
