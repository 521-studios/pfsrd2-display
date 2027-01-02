// The rules reference's optional sign-in (h1hn.20.5; 521-architect lab-creatures-elsewhere.md §3).
// The reference stays public: for a signed-out visitor it asks the auth host only for the public list of
// apps (04mpl.7) and, once per tab, whether they're signed in already (quietSignIn). It sends nobody to a login until they
// click Sign in (sso.md). A signed-in one renews by refresh token in the background. OIDC code + PKCE against
// auth-service, client rules-reference-web-<env>. Without VITE_OIDC_AUTHORITY and
// VITE_OIDC_CLIENT_ID (local development) there's no Sign in at all.
import { UserManager, WebStorageStateStore } from 'oidc-client-ts'

const env = import.meta.env || {} // empty under node's test runner
export const authority = env.VITE_OIDC_AUTHORITY
export const clientId = env.VITE_OIDC_CLIENT_ID

export const enabled = !!(authority && clientId)

const manager = enabled
  ? new UserManager({
      authority,
      client_id: clientId,
      redirect_uri: `${window.location.origin}/auth/callback`,
      post_logout_redirect_uri: `${window.location.origin}/`,
      silent_redirect_uri: `${window.location.origin}/auth/callback`, // quietSignIn's frame
      response_type: 'code',
      scope: 'openid', // auth-service adds offline_access, so a refresh token comes too
      loadUserInfo: true, // the email for the account menu
      automaticSilentRenew: false, // renew does it, one tab at a time
      userStore: new WebStorageStateStore({ store: window.localStorage }),
    })
  : null

export const CALLBACK_PATH = '/auth/callback'

// Back where you were (the page and its ?creature= deep link) after signing in.
export const signIn = () => manager.signinRedirect({ state: window.location.pathname + window.location.search })

// Ends the auth-service session: every 521 app in this browser.
export const signOut = () => manager.signoutRedirect()

// On /auth/callback: trade the code for tokens and return the path to go back to.
export async function completeSignIn() {
  const user = await manager.signinRedirectCallback()
  return returnPath(user.state)
}

// A same-origin path only ('/x?y', never '//host'), so replaceState can't throw on it.
export const returnPath = (state) => (typeof state === 'string' && /^\/(?![/\\])/.test(state) ? state : '/')

// A hidden frame goes to auth-service and straight back with an answer, never to a login.
const IN_FRAME = { forceIframeAuth: true, silentRequestTimeoutInSeconds: 5 }

// 0afd0: a refresh token works once, so tabs take turns, and each first looks whether another has just renewed.
// Resolves to the user, or null when they now show as signed out.
export const createRenew = (manager, locks) => () => locks.request('rr.renew', async () => {
  const user = await manager.getUser()
  if (user?.expires_in > 60) {
    await manager.events.load(user) // another tab's tokens, for this one
    return user
  }
  if (!user?.refresh_token) {
    await manager.events.unload()
    return null
  }
  try {
    return await manager.signinSilent()
  } catch (e) {
    if (e.error === 'invalid_grant') {
      // Signed out, or a page left while it renewed lost the new token (34y24). Only auth-service knows which.
      // The library refuses an answer for anyone but this user.
      const back = await manager.signinSilent(IN_FRAME).catch(() => null)
      if (!back) await manager.removeUser()
      return back
    }
    console.warn('sign-in not renewed:', e.message)
    if (!user.expired) return user // tried again when it runs out
    await manager.events.unload() // no connection, say: shown as signed out, but kept for the next page load
    return null
  }
})
const renew = manager && createRenew(manager, navigator.locks)

// The stored user, renewed if their access token has run out (15 min), or null.
export async function getUser() {
  const user = await manager?.getUser()
  return user?.expired ? renew() : user ?? null
}

const pageLoaded = () => new Promise((done) => {
  const idle = () => (window.requestIdleCallback || setTimeout)(done)
  if (document.readyState === 'complete') idle()
  else window.addEventListener('load', idle, { once: true })
})

// Signed in at another 521 app (1lp8v)? Asked once per tab, behind the page and after it has loaded.
// A yes comes through onUserChange.
// ponytail: asks for everyone signed out; a cookie all our sites can read (light-dark.md) could spare those never signed in.
const ASKED = 'rr.quietSignIn'
export async function quietSignIn() {
  if (!manager) return
  try {
    if (sessionStorage.getItem(ASKED)) return
    await pageLoaded()
    sessionStorage.setItem(ASKED, '1')
    await manager.signinSilent(IN_FRAME)
  } catch (e) {
    if (e.error !== 'login_required') console.warn('quiet sign-in:', e.message)
  }
}
// The frame's own page: hand the answer to the page around it, and draw nothing.
export const inQuietFrame = () => window.parent !== window && window.location.pathname === CALLBACK_PATH
export const answerQuietly = () => manager.signinSilentCallback()

export function onUserChange(cb) {
  if (!manager) return () => {}
  const loaded = (u) => cb(u)
  const gone = () => cb(null)
  manager.events.addUserLoaded(loaded)
  manager.events.addUserUnloaded(gone)
  manager.events.addAccessTokenExpiring(renew)
  manager.events.addAccessTokenExpired(renew)
  return () => {
    manager.events.removeUserLoaded(loaded)
    manager.events.removeUserUnloaded(gone)
    manager.events.removeAccessTokenExpiring(renew)
    manager.events.removeAccessTokenExpired(renew)
  }
}
