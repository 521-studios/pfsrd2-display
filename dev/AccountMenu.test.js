import { describe, it, after } from 'node:test'
import assert from 'node:assert'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://display.example/?creature=x' })
globalThis.window = dom.window
globalThis.document = dom.window.document
// Node 21+ ships a global navigator; Node 20 (CI) doesn't, and react-dom reads it.
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const { default: AccountMenu } = await import('./AccountMenu.jsx')
const { returnPath } = await import('./auth.js')

after(() => {
  delete globalThis.window
  delete globalThis.document
  if (globalThis.navigator === dom.window.navigator) delete globalThis.navigator
  dom.window.close()
})

function mount(props) {
  const el = document.createElement('div')
  document.body.appendChild(el)
  const root = createRoot(el)
  act(() => root.render(<AccountMenu onSignIn={() => {}} onSignOut={() => {}} {...props} />))
  return { el, unmount: () => act(() => root.unmount()) }
}

describe('AccountMenu', () => {
  it('signed out is a Sign in button', () => {
    let clicks = 0
    const { el, unmount } = mount({ user: null, onSignIn: () => clicks++ })
    act(() => el.querySelector('[data-testid="sign-in"]').click())
    assert.strictEqual(clicks, 1)
    assert.strictEqual(el.querySelector('[data-testid="account-menu"]'), null)
    unmount()
  })

  it('signed in opens the account sections, then Sign out; Escape closes it', () => {
    let outs = 0
    const { el, unmount } = mount({ user: { profile: { email: 'gm@example.com' } }, onSignOut: () => outs++ })
    const trigger = el.querySelector('[data-testid="account-menu"]')
    assert.strictEqual(trigger.getAttribute('aria-label'), 'Account menu (gm@example.com)')
    act(() => trigger.click())
    assert.strictEqual(trigger.getAttribute('aria-expanded'), 'true')
    assert.deepStrictEqual([...el.querySelectorAll('.account-list a')].map((a) => a.textContent), ['Account settings', 'Password and sign-in', 'API tokens'])
    act(() => el.querySelector('.account-list li.divided button').click())
    assert.strictEqual(outs, 1)
    act(() => el.querySelector('.account').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    assert.strictEqual(el.querySelector('.account-list'), null)
    unmount()
  })
})

describe('returnPath', () => {
  it('keeps a same-origin path and refuses anything else', () => {
    assert.strictEqual(returnPath('/?creature=abc'), '/?creature=abc')
    for (const bad of ['//evil.example/x', '/\\evil.example', 'https://evil.example', undefined, null, '']) assert.strictEqual(returnPath(bad), '/')
  })
})
