import { describe, it, after } from 'node:test'
import assert from 'node:assert'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://display.example/?creature=x' })
globalThis.window = dom.window
globalThis.document = dom.window.document
// Node 21+ ships a global navigator; Node 20 (CI) doesn't, and react-dom reads it.
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator
const { cancelled, createAuth, inQuietFrame, returnPath } = await import('./auth.js')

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

describe('cancelled', () => {
  it('is only the login’s own word for it', () => {
    assert.strictEqual(cancelled('?error=access_denied&state=x'), true)
    for (const not of ['?error=server_error&state=x', '?code=x&state=x', '']) assert.strictEqual(cancelled(not), false)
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
  return { auth: createAuth(manager, locks), manager, calls, on }
}

// auth.js as the site has it, with sign-in set up: node's test runner has no import.meta.env.
const built = async () => {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL('auth.js', import.meta.url))], bundle: true, format: 'esm', write: false,
    define: { 'import.meta.env': JSON.stringify({ VITE_OIDC_AUTHORITY: 'https://auth.example', VITE_OIDC_CLIENT_ID: 'c' }) },
  })
  return import(`data:text/javascript,${encodeURIComponent(outputFiles[0].text)}#${Math.random()}`)
}

describe('blocked site storage (eupk9)', () => {
  it('leaves the page signed out, with no Sign in and nothing asked', async () => {
    assert.strictEqual((await built()).enabled, true)
    const blocked = { get() { throw new Error('blocked') }, configurable: true }
    const real = Object.getOwnPropertyDescriptor(window, 'localStorage')
    Object.defineProperty(window, 'localStorage', blocked)
    Object.defineProperty(globalThis, 'sessionStorage', blocked)
    try {
      const { enabled, auth } = await built()
      assert.strictEqual(enabled, false)
      auth.onUserChange(() => {})()
      assert.strictEqual(await auth.getUser(), null)
      await auth.quietSignIn()
      assert.strictEqual(document.querySelector('iframe'), null)
    } finally {
      if (real) Object.defineProperty(window, 'localStorage', real)
      else delete window.localStorage
      delete globalThis.sessionStorage
    }
  })
})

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

  it('leaves a sign-in that is still good when it fails, and tries again once that has run out', async () => {
    const store = { user: user('old', 30) }, { auth, calls, on } = tab(store, { refused: 'offline' })
    const stop = auth.onUserChange(() => {})
    await quietly(async () => {
      await on.AccessTokenExpiring()
      await on.AccessTokenExpiring()
      assert.deepStrictEqual(calls, ['refresh'])
      store.user = user('old', 0)
      await on.AccessTokenExpired()
    })
    assert.deepStrictEqual(calls, ['refresh', 'refresh', 'unload'])
    stop()
  })

  // With the library's own timers, which start again each time the user is read.
  const sentIn = async (ms, left, answer) => {
    const { InMemoryWebStorage, UserManager, User, WebStorageStateStore } = await import('oidc-client-ts')
    const real = globalThis.fetch
    let sent = 0
    const json = (body, status) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
    globalThis.fetch = async (url, { method, signal }) => {
      if (method !== 'POST') return json({ issuer: 'https://auth.example', token_endpoint: 'https://auth.example/token' }, 200)
      sent++
      await answer(signal)
      return json({}, 503)
    }
    const kept = () => new WebStorageStateStore({ store: new InMemoryWebStorage() })
    const manager = new UserManager({ authority: 'https://auth.example', client_id: 'c', redirect_uri: 'https://display.example/auth/callback', automaticSilentRenew: false, userStore: kept(), stateStore: kept() })
    const auth = createAuth(manager, oneAtATime()), stop = auth.onUserChange(() => {})
    let got = 'nothing yet'
    try {
      await quietly(async () => {
        const u = new User({ access_token: 'a', refresh_token: 'r', token_type: 'Bearer', profile: { sub: 'u' }, expires_at: Math.floor(Date.now() / 1000) + left })
        await manager.storeUser(u)
        await manager.events.load(u)
        auth.getUser().then((g) => { got = g })
        await new Promise((r) => setTimeout(r, ms))
      })
      return [sent, got]
    } finally {
      stop()
      await manager.events.unload()
      globalThis.fetch = real
    }
  }
  const slowly = (ms) => () => new Promise((r) => setTimeout(r, ms))
  const never = (signal) => new Promise((_, no) => signal?.addEventListener('abort', () => no(new DOMException('', 'AbortError'))))

  it('fails once in the token’s last minute, not every second', async () => assert.strictEqual((await sentIn(2600, 50, slowly(0)))[0], 1))
  it('fails once after the token has run out, also when the no is slow', async () => assert.deepStrictEqual(await sentIn(3600, -60, slowly(1500)), [1, null]))
  it('gives up after 5 seconds without an answer', async () => assert.deepStrictEqual(await sentIn(5600, -60, never), [1, null]))
})

// vdsu5: the account's Dark or Light, in each new ID token.
describe('the account’s theme', () => {
  const idToken = (theme) => `.${btoa(JSON.stringify({ theme, iat: Math.floor(Date.now() / 1000) }))}.`
  // Each makes auth-service give a token, or only reads the stored one.
  const ways = {
    'a renewal': [{}, (auth) => auth.getUser(), 0],
    'a renewal in the frame': [{ refused: 'invalid_grant' }, (auth) => auth.getUser(), 0],
    'the quiet check': [{}, (auth) => auth.quietSignIn(), 0],
    'the stored sign-in, which can be older than the choice': [{}, (auth) => auth.getUser(), 300, true],
  }
  for (const [way, [answers, go, left, stored]] of Object.entries(ways)) {
    it(`${stored ? 'isn’t taken from' : 'comes with'} ${way}`, async (t) => {
      globalThis.sessionStorage = { getItem: () => null, setItem() {} }
      t.after(() => {
        delete globalThis.sessionStorage
        document.cookie = 'theme-local=; Max-Age=0; Path=/; Secure'
        document.documentElement.removeAttribute('data-theme')
      })
      const { auth, manager } = tab({ user: { ...user('old', left), id_token: idToken('light') } }, answers)
      const { signinSilent } = manager
      manager.signinSilent = async (args) => ({ ...(await signinSilent(args)), id_token: idToken('dark') })
      await go(auth)
      assert.strictEqual(document.documentElement.getAttribute('data-theme'), stored ? null : 'dark')
    })
  }
})

describe('signing out', () => {
  it('waits for another tab’s renewal, so that can’t put the sign-in back', async () => {
    const store = { user: user('old', 0) }, locks = oneAtATime(), a = tab(store, {}, locks), b = tab(store, {}, locks)
    const renewing = a.auth.getUser()
    await new Promise((r) => setTimeout(r, 1))
    await Promise.all([renewing, b.auth.signOut()])
    assert.deepStrictEqual(a.calls, ['refresh'])
    assert.strictEqual(store.user, null)
  })

  it('doesn’t hold up other tabs when its redirect is stopped', async () => {
    const store = { user: user('old', 300) }, locks = oneAtATime(), { auth, manager } = tab(store, {}, locks)
    let hint
    const leaving = new Promise((r) => { manager.signoutRedirect = (args) => { hint = args.id_token_hint; r(); return new Promise(() => {}) } })
    store.user.id_token = 'id'
    auth.signOut()
    await leaving
    assert.strictEqual(await locks.request('rr.renew', async () => 'free'), 'free')
    assert.strictEqual(hint, 'id')
  })
})

// cou6w. The library's own manager on the browser's storage, so this also fails if the library names its entry differently.
describe('a sign-out or sign-in in another tab', () => {
  const open = async (t, left) => {
    const { User, UserManager, WebStorageStateStore } = await import('oidc-client-ts')
    const store = window.localStorage
    const kept = () => new WebStorageStateStore({ store })
    const manager = () => new UserManager({ authority: 'https://auth.example', client_id: 'c', redirect_uri: 'https://display.example/auth/callback', automaticSilentRenew: false, userStore: kept(), stateStore: kept() })
    const someone = (token, secs, sub = 'u') => new User({ access_token: token, refresh_token: token, token_type: 'Bearer', profile: { sub }, expires_at: Math.floor(Date.now() / 1000) + secs })
    const here = manager(), other = manager(), told = []
    await other.storeUser(someone('old', left))
    const auth = createAuth(here, oneAtATime()), stop = auth.onUserChange((u) => told.push(u && u.profile.sub))
    t.after(async () => { stop(); store.clear(); await here.events.unload(); await other.events.unload() })
    const fire = async (target, name) => { target.dispatchEvent(new window.Event(name)); await new Promise((r) => setTimeout(r, 5)) }
    return {
      auth, told, stop, signedIn: (sub, secs = 900) => other.storeUser(someone('theirs', secs, sub)), renewed: () => other.storeUser(someone('new', 900)), signedOut: () => other.removeUser(),
      hears: () => fire(window, 'storage'), comesToFront: () => fire(document, 'visibilitychange'),
    }
  }

  for (const how of ['hears', 'comesToFront']) {
    it(`shows when this one ${how === 'hears' ? 'hears of it' : 'comes to the front'}`, async (t) => {
      const tab = await open(t, 300)
      await tab.signedOut()
      await tab[how]()
      assert.deepStrictEqual(tab.told, [null])
    })
  }

  it('is not what a renewal or a lost connection is', async (t) => {
    const { fetch } = globalThis
    t.after(() => { globalThis.fetch = fetch })
    let sent = 0
    globalThis.fetch = async () => { sent++; throw new TypeError('Failed to fetch') }
    for (const left of [300, 30, -60]) {
      const tab = await open(t, left)
      await tab.hears()
      await tab.comesToFront()
      await tab.renewed()
      await tab.hears()
      await tab.comesToFront()
      assert.deepStrictEqual(tab.told, [])
      tab.stop()
    }
    assert.strictEqual(sent, 0)
  })

  it('shows who is signed in now, also when the sign-out between was missed', async (t) => {
    const tab = await open(t, 300)
    await tab.auth.getUser()
    await tab.signedOut()
    await tab.signedIn('bob') // both while this tab slept
    await tab.comesToFront()
    await tab.hears()
    assert.deepStrictEqual(tab.told, ['bob'])
    await tab.signedOut()
    await tab.hears()
    await tab.signedIn('bob') // and back in
    await tab.hears()
    assert.deepStrictEqual(tab.told, ['bob', null, 'bob'])
  })

  it('asks nothing for a sign-in that has run out', async (t) => {
    const { fetch } = globalThis
    t.after(() => { globalThis.fetch = fetch })
    let sent = 0
    globalThis.fetch = async () => { sent++; throw new TypeError('Failed to fetch') }
    const tab = await open(t, -60)
    await quietly(() => tab.auth.getUser()) // no connection: shown as signed out, but kept
    const before = sent
    await tab.hears()
    await tab.signedIn('bob', -60)
    await tab.comesToFront()
    assert.deepStrictEqual(tab.told, [null])
    assert.strictEqual(sent, before)
  })

  it('is no longer listened for once the page is gone', async (t) => {
    const tab = await open(t, 300)
    tab.stop()
    await tab.signedOut()
    await tab.hears()
    await tab.comesToFront()
    assert.deepStrictEqual(tab.told, [])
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
    assert.deepStrictEqual(out.calls, ['remove', 'out'])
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
