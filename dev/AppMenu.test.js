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
const { default: AppMenu, showsLab, useSeen } = await import('./AppMenu.jsx')
const Menu = ({ user }) => React.createElement(AppMenu, { can: useSeen(user).can })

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
const names = () => [...document.querySelectorAll('.app-menu li a')].map((a) => a.textContent.replace('✓', '').split('\u00a0')[0])

describe('AppMenu', () => {
  it('leaves out what this person can’t see, and shows only itself and the account until it knows (04mpl.7)', async () => {
    open = ['rules-reference', 'monster-lab', 'account']
    const root = createRoot(document.body.appendChild(document.createElement('div')))
    const show = (user) => act(async () => root.render(React.createElement(Menu, { user })))
    await show(undefined)
    assert.deepStrictEqual(names(), ['Rules Reference', 'Your account'])
    await show({ profile: { sub: 'u' }, access_token: token(ALL) })
    assert.strictEqual(names().length, 6)
    await show(null) // signed out: what's open to everyone
    assert.deepStrictEqual(names(), ['Monster Lab', 'Rules Reference', 'Your account'])
    await show({ profile: { sub: 'u' }, access_token: token(['account']) })
    assert.deepStrictEqual(names(), ['Rules Reference', 'Your account'])
    await act(async () => root.unmount())
    open = ALL
  })

  it('never shows one person’s apps to the next, nor an answer that comes late', async () => {
    const real = globalThis.fetch, waiting = []
    globalThis.fetch = () => new Promise((done) => waiting.push((apps) => done({ status: 200, json: async () => ({ apps }) })))
    const root = createRoot(document.body.appendChild(document.createElement('div')))
    const show = (user) => act(async () => root.render(React.createElement(Menu, { user })))
    await show({ profile: { sub: 'u' }, access_token: token(ALL) })
    assert.strictEqual(names().length, 6)
    await show(null) // signed out, and the public list is still on its way
    assert.deepStrictEqual(names(), ['Rules Reference', 'Your account'])
    await show({ profile: { sub: 'v' }, access_token: token(['account', 'party-treasure']) })
    assert.deepStrictEqual(names(), ['Party Treasure', 'Rules Reference', 'Your account'])
    const menu = document.querySelector('details.app-menu'), toggle = (open) => act(async () => { menu.open = open; await new Promise((r) => setTimeout(r, 10)) })
    await toggle(true)
    await show({ profile: { sub: 'v' }, access_token: token(ALL) }) // opened while the menu is: the rows stay as they are
    assert.deepStrictEqual(names(), ['Party Treasure', 'Rules Reference', 'Your account'])
    await toggle(false)
    assert.strictEqual(names().length, 6)
    await show({ profile: { sub: 'v' }, access_token: token(['account', 'party-treasure']) })
    await act(async () => waiting.forEach((answer) => answer(ALL)))
    assert.deepStrictEqual(names(), ['Party Treasure', 'Rules Reference', 'Your account'])
    await act(async () => root.unmount())
    globalThis.fetch = real
  })

  it('has Monster Lab’s search for who can see it; a link to it waits for no answer', () => {
    const seen = (state, lab) => ({ state, can: (app) => lab && app === 'monster-lab' })
    assert.deepStrictEqual([showsLab(seen('open', true), ''), showsLab(seen('open', false), '?mode=lab'), showsLab(seen('unknown', false), '?mode=lab'), showsLab(seen('checking', false), ''), showsLab(seen('checking', false), '?mode=lab')], [true, false, false, false, true])
  })

  it('lists every 521 app in this environment, marks this one, and closes on Escape or a click outside', async () => {
    const root = createRoot(document.body.appendChild(document.createElement('div')))
    await act(async () => root.render(React.createElement(Menu, { user: null })))
    const menu = document.querySelector('.app-menu')
    assert.deepStrictEqual([...menu.querySelectorAll('li a')].map((a) => [a.textContent, a.getAttribute('href')]), [
      ["Let's Roll", 'https://lets-roll.staging.521studios.com'],
      ['Encounter Builder\u00a0(Alpha)', 'https://encounters.staging.521studios.com'],
      ['Party Treasure\u00a0(Alpha)', 'https://party-treasure.staging.521studios.com'],
      ['Monster Lab\u00a0(Alpha)', 'https://monsterlab.staging.521studios.com'],
      ['✓Rules Reference\u00a0(Beta)', 'https://display.pfsrd2.staging.521studios.com'],
      ['Your account', 'https://auth.staging.521studios.com/account?client_id=rules-reference-web-staging&return_to=https%3A%2F%2Fdisplay.pfsrd2.staging.521studios.com%2F'],
    ])
    assert.match(menu.querySelector('[aria-current=page]').textContent, /Rules Reference/)
    menu.open = true
    document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape' }))
    assert.strictEqual(menu.open, false)
    assert.strictEqual(document.activeElement, menu.querySelector('summary'))
    menu.open = true
    document.body.click()
    assert.strictEqual(menu.open, false)
    await act(async () => root.unmount())
  })
})
