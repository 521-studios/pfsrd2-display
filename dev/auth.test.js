import { describe, it, after } from 'node:test'
import assert from 'node:assert'
import { JSDOM } from 'jsdom'

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://display.example/?creature=x' })
globalThis.window = dom.window
globalThis.document = dom.window.document
// Node 21+ ships a global navigator; Node 20 (CI) doesn't, and react-dom reads it.
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator
const { createRenew, returnPath } = await import('./auth.js')

after(() => {
  delete globalThis.window
  delete globalThis.document
  if (globalThis.navigator === dom.window.navigator) delete globalThis.navigator
  dom.window.close()
})

describe('returnPath', () => {
  it('keeps a same-origin path and refuses anything else', () => {
    assert.strictEqual(returnPath('/?creature=abc'), '/?creature=abc')
    for (const bad of ['//evil.example/x', '/\\evil.example', 'https://evil.example', undefined, null, '']) assert.strictEqual(returnPath(bad), '/')
  })
})

// 0afd0. Two of these share `store`, as two tabs do.
describe('renewing the sign-in', () => {
  const user = (token, left) => ({ refresh_token: token, expires_in: left, expired: left <= 0 })
  const oneAtATime = () => {
    let last = Promise.resolve()
    return { request: (name, fn) => (last = last.then(fn, fn)) }
  }
  // refused and frame: what auth-service answers to the refresh token and to the hidden frame.
  const tab = (store, { refused, frame } = {}) => {
    const calls = []
    const manager = {
      events: { load: async () => calls.push('load'), unload: async () => calls.push('unload') },
      getUser: async () => store.user,
      removeUser: async () => { calls.push('remove'); store.user = null },
      signinSilent: async (args) => {
        calls.push(args?.forceIframeAuth ? 'frame' : 'refresh')
        if (args?.forceIframeAuth ? !frame : refused) throw Object.assign(new Error('no'), { error: args ? 'login_required' : refused })
        return (store.user = user('new', 900))
      },
    }
    return { manager, calls }
  }
  const run = async (left, answers) => {
    const store = { user: user('old', left) }
    const { manager, calls } = tab(store, answers)
    const got = await createRenew(manager, oneAtATime())()
    return [calls.join(' '), got?.refresh_token ?? null, store.user?.refresh_token ?? null] // what it did, what it shows, what it keeps
  }

  it('lets one of two tabs renew, and the other takes its tokens', async () => {
    const store = { user: user('old', 0) }, locks = oneAtATime(), a = tab(store), b = tab(store)
    const got = await Promise.all([a, b].map((t) => createRenew(t.manager, locks)()))
    assert.deepStrictEqual(got.map((u) => u.refresh_token), ['new', 'new'])
    assert.deepStrictEqual([a.calls, b.calls], [['refresh'], ['load']])
  })

  it('asks once more in a frame when the token is refused, and signs out only on a no', async () => {
    assert.deepStrictEqual(await run(0, { refused: 'invalid_grant', frame: true }), ['refresh frame', 'new', 'new'])
    assert.deepStrictEqual(await run(0, { refused: 'invalid_grant' }), ['refresh frame remove', null, null])
  })

  it('keeps the sign-in when auth-service can’t be reached', async () => {
    const { warn } = console
    console.warn = () => {}
    try {
      assert.deepStrictEqual(await run(30, { refused: 'offline' }), ['refresh', 'old', 'old']) // still good for 30 s
      assert.deepStrictEqual(await run(0, { refused: 'offline' }), ['refresh unload', null, 'old'])
    } finally {
      console.warn = warn
    }
  })
})
