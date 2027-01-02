import { describe, it, after } from 'node:test'
import assert from 'node:assert'
import { JSDOM } from 'jsdom'

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://display.example/?creature=x' })
globalThis.window = dom.window
globalThis.document = dom.window.document
// Node 21+ ships a global navigator; Node 20 (CI) doesn't, and react-dom reads it.
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator
const { createAuth, inQuietFrame, returnPath } = await import('./auth.js')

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


// A promise-based stand-in for navigator.locks.
const oneAtATime = () => {
  let last = Promise.resolve()
  return { request: (name, fn) => (last = last.then(fn, fn)) }
}
const quietly = async (fn) => {
  const { warn } = console
  console.warn = () => {}
  try { return await fn() } finally { console.warn = warn }
}

// 0afd0. Two of these share `store`, as two tabs do.
const user = (token, left) => ({ refresh_token: token, expires_in: left, expired: left <= 0 })
// refused and no: what auth-service answers to the refresh token and to the hidden frame.
const tab = (store, { refused, no } = {}, locks = oneAtATime()) => {
  const calls = [], on = {}
  const manager = {
    events: {
      load: async () => calls.push('load'), unload: async () => calls.push('unload'),
      ...Object.fromEntries(['UserLoaded', 'UserUnloaded', 'AccessTokenExpiring', 'AccessTokenExpired'].flatMap((n) => [[`add${n}`, (f) => { on[n] = f }], [`remove${n}`, (f) => { if (on[n] === f) delete on[n] }]])),
    },
    getUser: async () => store.user,
    removeUser: async () => { calls.push('remove'); store.user = null },
    signoutRedirect: async () => { calls.push('out'); store.user = null },
    signinSilent: async (args) => {
      calls.push(args?.forceIframeAuth ? 'frame' : 'refresh')
      await new Promise((r) => setTimeout(r, 2))
      const error = args?.forceIframeAuth ? no : refused
      if (error) throw Object.assign(new Error(error), { error })
      return (store.user = user('new', 900))
    },
  }
  return { auth: createAuth(manager, locks), calls, on }
}

describe('renewing the sign-in', () => {
  const run = async (left, answers) => {
    const store = { user: user('old', left) }, { auth, calls } = tab(store, answers)
    const got = await auth.getUser()
    return [calls.join(' '), got?.refresh_token ?? null, store.user?.refresh_token ?? null] // what it did, what it shows, what it keeps
  }

  it('happens only when the token has run out', async () => {
    assert.deepStrictEqual(await run(300), ['', 'old', 'old'])
    assert.deepStrictEqual(await run(0), ['refresh', 'new', 'new'])
  })

  it('is done by one of two tabs, and the other takes its tokens', async () => {
    const store = { user: user('old', 0) }, locks = oneAtATime(), a = tab(store, {}, locks), b = tab(store, {}, locks)
    const got = await Promise.all([a, b].map((t) => t.auth.getUser()))
    assert.deepStrictEqual(got.map((u) => u.refresh_token), ['new', 'new'])
    assert.deepStrictEqual([a.calls, b.calls], [['refresh'], ['load']])
  })

  it('asks once more in a frame when the token is refused, and signs out only on a no', async () => {
    assert.deepStrictEqual(await run(0, { refused: 'invalid_grant' }), ['refresh frame', 'new', 'new'])
    assert.deepStrictEqual(await run(0, { refused: 'invalid_grant', no: 'login_required' }), ['refresh frame remove', null, null])
    assert.deepStrictEqual(await quietly(() => run(0, { refused: 'invalid_grant', no: 'timeout' })), ['refresh frame unload', null, 'old'])
  })

  it('keeps the sign-in when auth-service can’t be reached', async () => {
    assert.deepStrictEqual(await quietly(() => run(0, { refused: 'offline' })), ['refresh unload', null, 'old'])
  })

  it('runs before the token does, and shows a sign-out from another tab', async () => {
    const store = { user: user('old', 30) }, { auth, calls, on } = tab(store)
    const stop = auth.onUserChange(() => {})
    await on.AccessTokenExpiring()
    assert.strictEqual(store.user.refresh_token, 'new')
    store.user = null
    await on.AccessTokenExpired()
    assert.deepStrictEqual(calls, ['refresh', 'unload'])
    stop()
    assert.deepStrictEqual(on, {})
  })

  // The library's own timers, which start again each time the user is read.
  it('fails once in the token’s last minute, not every second', async () => {
    const { InMemoryWebStorage, UserManager, User, WebStorageStateStore } = await import('oidc-client-ts')
    let sent = 0
    const real = globalThis.fetch
    globalThis.fetch = async (url, { method }) => {
      if (method === 'POST') sent++
      return new Response(JSON.stringify(method === 'POST' ? {} : { issuer: 'https://auth.example', token_endpoint: 'https://auth.example/token' }), { status: method === 'POST' ? 503 : 200, headers: { 'Content-Type': 'application/json' } })
    }
    const store = () => new WebStorageStateStore({ store: new InMemoryWebStorage() })
    const manager = new UserManager({ authority: 'https://auth.example', client_id: 'c', redirect_uri: 'https://display.example/auth/callback', automaticSilentRenew: false, userStore: store(), stateStore: store() })
    const stop = createAuth(manager, oneAtATime()).onUserChange(() => {})
    try {
      await quietly(async () => {
        const u = new User({ access_token: 'a', refresh_token: 'r', token_type: 'Bearer', profile: { sub: 'u' }, expires_at: Math.floor(Date.now() / 1000) + 50 })
        await manager.storeUser(u)
        await manager.events.load(u)
        await new Promise((r) => setTimeout(r, 4200))
      })
      assert.strictEqual(sent, 1)
    } finally {
      stop()
      await manager.events.unload()
      globalThis.fetch = real
    }
  })
})

describe('signing out', () => {
  it('waits for a renewal, so that can’t put the sign-in back', async () => {
    const store = { user: user('old', 0) }, locks = oneAtATime(), a = tab(store, {}, locks), b = tab(store, {}, locks)
    await Promise.all([a.auth.getUser(), b.auth.signOut()])
    assert.strictEqual(store.user, null)
  })
})

describe('the quiet check', () => {
  const session = (values = {}) => { globalThis.sessionStorage = { getItem: (k) => values[k] ?? null, setItem: (k, v) => { values[k] = v } } }
  after(() => delete globalThis.sessionStorage)

  it('asks in a frame, once per tab, and not after a sign-out', async () => {
    session()
    const first = tab({})
    await first.auth.quietSignIn()
    await first.auth.quietSignIn()
    assert.deepStrictEqual(first.calls, ['frame'])
    session()
    const out = tab({})
    await out.auth.signOut()
    await out.auth.quietSignIn()
    assert.deepStrictEqual(out.calls, ['out'])
  })

  it('waits for the page to load', async () => {
    session()
    Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true })
    const { auth, calls } = tab({}), asked = auth.quietSignIn()
    await new Promise((r) => setTimeout(r, 10))
    assert.deepStrictEqual(calls, [])
    window.dispatchEvent(new window.Event('load'))
    await asked
    assert.deepStrictEqual(calls, ['frame'])
    delete document.readyState
  })

  it('never fails the page: a no, no answer, blocked storage, no sign-in at all', async () => {
    for (const no of ['login_required', 'timeout']) { session(); await quietly(() => tab({}, { no }).auth.quietSignIn()) }
    globalThis.sessionStorage = { getItem() { throw new Error('blocked') } }
    const { auth, calls } = tab({})
    await quietly(() => auth.quietSignIn())
    assert.deepStrictEqual(calls, [])
    await createAuth(null, null).quietSignIn()
    assert.strictEqual(await createAuth(null, null).getUser(), null)
  })

  it('is answered only on the callback page inside a frame', () => {
    const real = globalThis.window
    const at = (pathname, framed) => { const w = { location: { pathname } }; w.parent = framed ? {} : w; globalThis.window = w; return inQuietFrame() }
    try {
      assert.deepStrictEqual([at('/auth/callback', true), at('/auth/callback', false), at('/', true)], [true, false, false])
    } finally {
      globalThis.window = real
    }
  })
})
