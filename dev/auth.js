// The rules reference's optional sign-in (h1hn.20.5; 521-architect lab-creatures-elsewhere.md §3).
// The reference stays public: for a signed-out visitor it asks the auth host only for the public list of
// apps (04mpl.7) and, once per tab, whether they're signed in already (quietSignIn). It sends nobody to a login until they
// click Sign in (sso.md). A signed-in one renews by refresh token in the background. OIDC code + PKCE against
// auth-service, client rules-reference-web-<env>. Without VITE_OIDC_AUTHORITY and
// VITE_OIDC_CLIENT_ID (local development) there's no Sign in at all.
import { User, UserManager, WebStorageStateStore } from 'oidc-client-ts'
import { takeTheme } from '@521studios/access'

const env = import.meta.env || {} // empty under node's test runner
export const authority = env.VITE_OIDC_AUTHORITY
export const clientId = env.VITE_OIDC_CLIENT_ID

// Null where the browser blocks this site's storage (eupk9): just reading it throws. A sign-in couldn't be kept
// through the login and back, so there's no Sign in then either.
const storage = (() => { try { return window.localStorage } catch { return null } })()

export const enabled = !!(authority && clientId && storage)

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
      requestTimeoutInSeconds: 5, // one that hangs would hold the lock in renew
      automaticSilentRenew: false, // renew does it, one tab at a time
      userStore: new WebStorageStateStore({ store: storage }),
    })
  : null

export const CALLBACK_PATH = '/auth/callback'

// On /auth/callback: trade the code for tokens and return the path to go back to.
export async function completeSignIn() {
  const user = takeTheme(await manager.signinRedirectCallback())
  return returnPath(user.state)
}

// OAuth's word for "they said no": nothing failed (cou6w). auth-service's login has no Cancel today, so it never sends it.
export const cancelled = (search) => new URLSearchParams(search).get('error') === 'access_denied'

// A same-origin path only ('/x?y', never '//host'), so replaceState can't throw on it.
export const returnPath = (state) => (typeof state === 'string' && /^\/(?![/\\])/.test(state) ? state : '/')

// quietSignIn's frame is this page: it hands the answer to the page around it, and draws nothing.
export const inQuietFrame = () => window.parent !== window && window.location.pathname === CALLBACK_PATH
export const answerQuietly = () => manager.signinSilentCallback()

const pageLoaded = () => new Promise((done) => {
  const idle = () => (window.requestIdleCallback || setTimeout)(done)
  if (document.readyState === 'complete') idle()
  else window.addEventListener('load', idle, { once: true })
})

const ASKED = 'rr.quietSignIn'
// A hidden frame goes to auth-service and straight back with an answer, never to a login.
const IN_FRAME = { forceIframeAuth: true, silentRequestTimeoutInSeconds: 5 }

// What the page uses. manager is null where there's no sign-in.
export function createAuth(manager, locks = navigator.locks) {
  const alone = (fn) => locks.request('rr.renew', fn) // one tab at a time

  let running // reading the user starts the library's timers, which call renew again before a slow answer is in
  let failed // the token whose renewal failed: not sent again until it has run out
  // 0afd0: a refresh token works once, so tabs take turns, and each first looks whether another has just renewed.
  // Resolves to the user, or null when they now show as signed out.
  const renew = () => running ??= alone(async () => {
    const user = await manager.getUser()
    if (user?.expires_in > 60) {
      await manager.events.load(user) // another tab's tokens, for this one
      return user
    }
    if (!user?.refresh_token) {
      await manager.events.unload()
      return null
    }
    if (user.refresh_token === failed && !user.expired) return user
    try {
      return takeTheme(await manager.signinSilent({ silentRequestTimeoutInSeconds: 5 })) // requestTimeoutInSeconds doesn't reach this call
    } catch (e) {
      let why = e
      if (e.error === 'invalid_grant') {
        // Signed out, or a page left while it renewed lost the new token (34y24). Only auth-service knows which.
        // Someone else's sign-in comes back as login_required too.
        try {
          return takeTheme(await manager.signinSilent(IN_FRAME))
        } catch (no) {
          if (no.error === 'login_required') {
            await manager.removeUser()
            return null
          }
          why = no
        }
      }
      console.warn('sign-in not renewed:', why.message)
      failed = user.refresh_token
      if (!user.expired) return user
      await manager.events.unload() // shown as signed out, but kept for the next page load
      return null
    }
  }).finally(() => { running = null })

  let shown // whose sign-in this tab shows: their sub, null for nobody, undefined until it's read
  const shows = (user) => { shown = user?.profile?.sub ?? null }

  // cou6w: another tab signed out (the stored sign-in is gone), or signed in, as someone else perhaps. The same person's,
  // renewed or run out, is left to renew, and so is any that has run out: this never asks auth-service. Not getUser:
  // that sets the timers by the stored token, which may not be the one this tab has.
  const look = async () => {
    const { userStore, authority, client_id } = manager.settings
    const stored = await userStore.get(`user:${authority}:${client_id}`)
    if (!stored) return manager.events.unload()
    const user = User.fromStorageString(stored)
    if (shown !== undefined && user.profile.sub !== shown && !user.expired) await manager.events.load(user)
  }

  return {
    // Back where you were (the page and its ?creature= deep link) after signing in.
    signIn: () => manager.signinRedirect({ state: window.location.pathname + window.location.search }),

    // Ends the auth-service session: every 521 app in this browser. The user goes while no tab is
    // renewing, or that would store them again; the lock isn't kept for the redirect, which may be stopped.
    async signOut() {
      try { sessionStorage.setItem(ASKED, '1') } catch { /* then quietSignIn doesn't ask either */ }
      const user = await manager.getUser()
      await alone(() => manager.removeUser())
      await manager.signoutRedirect({ id_token_hint: user?.id_token })
    },

    // The stored user, renewed if their access token has run out (15 min), or null.
    async getUser() {
      const stored = await manager?.getUser()
      const user = stored?.expired ? await renew() : stored ?? null
      shows(user)
      return user
    },

    // Signed in at another 521 app (1lp8v)? Asked once per tab, behind the page and after it has loaded.
    // A yes comes through onUserChange.
    // ponytail: asks for everyone signed out; a cookie all our sites can read (light-dark.md) could spare those never signed in.
    async quietSignIn() {
      if (!manager) return
      try {
        if (sessionStorage.getItem(ASKED)) return
        await pageLoaded()
        sessionStorage.setItem(ASKED, '1')
        takeTheme(await manager.signinSilent(IN_FRAME))
      } catch (e) {
        if (e.error !== 'login_required') console.warn('quiet sign-in:', e.message)
      }
    },

    onUserChange(cb) {
      if (!manager) return () => {}
      const came = (user) => { shows(user); cb(user) }
      const gone = () => { shows(null); cb(null) }
      manager.events.addUserLoaded(came)
      manager.events.addUserUnloaded(gone)
      manager.events.addAccessTokenExpiring(renew)
      manager.events.addAccessTokenExpired(renew)
      window.addEventListener('storage', look) // another tab wrote
      document.addEventListener('visibilitychange', look) // a tab the browser had put to sleep may have missed that
      return () => {
        window.removeEventListener('storage', look)
        document.removeEventListener('visibilitychange', look)
        manager.events.removeUserLoaded(came)
        manager.events.removeUserUnloaded(gone)
        manager.events.removeAccessTokenExpiring(renew)
        manager.events.removeAccessTokenExpired(renew)
      }
    },
  }
}
export const auth = createAuth(manager)
