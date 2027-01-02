// The rules reference's optional sign-in (h1hn.20.5; 521-architect lab-creatures-elsewhere.md §3).
// The reference stays public: a signed-out visitor asks the auth host only for the public list of
// apps (04mpl.7), until they click Sign in (sso.md). A signed-in one renews by refresh token in the background. OIDC code + PKCE against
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
      // ponytail: renews in every open tab; EB's cross-tab lock (keepSessionFresh) if that ever bites.
      automaticSilentRenew: true,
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

// The stored user, or null. Signed out, nothing reaches the auth host. A stored user
// whose access token has run out (15 min) renews with the refresh token, no redirect;
// if that fails they're signed out.
export async function getUser() {
  if (!manager) return null
  const user = await manager.getUser()
  if (!user || !user.expired) return user
  if (!user.refresh_token) return null
  try {
    return await manager.signinSilent()
  } catch {
    await manager.removeUser()
    return null
  }
}

// Signed in at another 521 app (1lp8v)? Asked once per tab, behind the page and after it has loaded: a hidden frame goes
// to auth-service and straight back with an answer, never to a login. A yes comes through onUserChange.
// ponytail: asks for everyone signed out; a cookie all our sites can read (light-dark.md) could spare those never signed in.
const ASKED = 'rr.quietSignIn'
export async function quietSignIn() {
  if (!manager) return
  try {
    if (sessionStorage.getItem(ASKED)) return
    sessionStorage.setItem(ASKED, '1')
    await manager.signinSilent()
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
  // A failed renewal retries on its own; only a token that has run out signs you out here.
  manager.events.addAccessTokenExpired(gone)
  return () => {
    manager.events.removeUserLoaded(loaded)
    manager.events.removeUserUnloaded(gone)
    manager.events.removeAccessTokenExpired(gone)
  }
}
