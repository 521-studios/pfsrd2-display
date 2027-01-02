import { describe, it, after } from 'node:test'
import assert from 'node:assert'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'

const dom = new JSDOM('<!doctype html><html><body></body></html>')
globalThis.window = dom.window
globalThis.document = dom.window.document
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator // Node 20 (CI) has none, and react-dom reads it
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const { useSignIn } = await import('./useSignIn.js')

after(() => {
  delete globalThis.window
  delete globalThis.document
  if (globalThis.navigator === dom.window.navigator) delete globalThis.navigator
  dom.window.close()
})

const ANN = { profile: { sub: 'ann' } }
// What the page knows once `auth` has answered what it can.
async function page(auth) {
  const seen = {}, { warn } = console
  const Page = () => { Object.assign(seen, useSignIn(all)); return null }
  const all = { onUserChange: (cb) => { seen.change = cb; return () => {} }, quietSignIn: async () => {}, ...auth }
  const root = createRoot(document.body.appendChild(document.createElement('div')))
  console.warn = () => {}
  await act(async () => root.render(React.createElement(Page)))
  return { seen, end: async () => { await act(async () => root.unmount()); console.warn = warn } }
}

describe('useSignIn', () => {
  it('shows the stored user at once, and asks nobody', async () => {
    let asked = 0
    const { seen, end } = await page({ getUser: async () => ANN, quietSignIn: async () => { asked++ } })
    assert.ok(seen.shown === ANN)
    assert.strictEqual(asked, 0)
    await end()
  })

  it('shows neither Sign in nor a user until auth-service has answered; the page itself goes on as signed out', async () => {
    let answer
    const { seen, end } = await page({ getUser: async () => null, quietSignIn: () => new Promise((done) => { answer = done }) })
    assert.deepStrictEqual([seen.user, seen.shown], [null, undefined])
    await act(async () => seen.change(ANN))
    assert.ok(seen.shown === ANN)
    await act(async () => seen.change(null))
    await act(async () => answer())
    assert.strictEqual(seen.shown, null)
    await end()
  })

  it('offers Sign in after 5 seconds without an answer', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { seen, end } = await page({ getUser: async () => null, quietSignIn: () => new Promise(() => {}) })
    await act(async () => t.mock.timers.tick(4999))
    assert.strictEqual(seen.shown, undefined)
    await act(async () => t.mock.timers.tick(1))
    assert.strictEqual(seen.shown, null)
    await end()
  })

  it('counts as signed out when the stored user can’t be read', async () => {
    const { seen, end } = await page({ getUser: async () => { throw new Error('blocked') } })
    assert.strictEqual(seen.shown, null)
    await end()
  })

  it('says when Sign in or Sign out didn’t reach auth-service', async () => {
    const no = async () => { throw new TypeError('Failed to fetch') }
    let signIn = no
    const { seen, end } = await page({ getUser: async () => null, signIn: () => signIn(), signOut: no })
    await act(async () => seen.signIn())
    assert.match(seen.notice, /can’t be reached/)
    await act(async () => seen.signOut())
    assert.match(seen.notice, /^Signed out here, but not of other 521 apps/)
    signIn = async () => {}
    await act(async () => seen.signIn())
    assert.strictEqual(seen.notice, null)
    await end()
  })
})
