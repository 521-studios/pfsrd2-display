import React, { useEffect, useRef, useState } from 'react'
import { createAccess } from '@521studios/access'

// srpk: the app menu every 521 app carries, as Let's Roll's (_navigation_bar.html.erb).
// The rows open each app's home page in the environment this page is served from.
const env = /\.staging\./.test(window.location.hostname) ? '.staging' : ''
const RETURN_TO = `https://display.pfsrd2${env}.521studios.com/`
const CLIENT = `rules-reference-web-${env ? 'staging' : 'production'}`
const ACCOUNT = `https://auth${env}.521studios.com/account?${new URLSearchParams({ client_id: CLIENT, return_to: RETURN_TO })}`
const APPS = [
  // name in the list, name here, tag, address
  ['lets-roll', "Let's Roll", null, `https://lets-roll${env}.521studios.com`],
  ['encounter-builder', 'Encounter Builder', '(Alpha)', `https://encounters${env}.521studios.com`],
  ['party-treasure', 'Party Treasure', '(Alpha)', `https://party-treasure${env}.521studios.com`],
  ['monster-lab', 'Monster Lab', '(Alpha)', `https://monsterlab${env}.521studios.com`],
  ['rules-reference', 'Rules Reference', '(Beta)', `https://display.pfsrd2${env}.521studios.com`],
]
const HERE = 'Rules Reference'
const access = createAccess({ app: 'rules-reference', authority: `https://auth${env}.521studios.com` })

// 04mpl.7: what this person can see (521-architect admin-app.md section 3): its can(app) is for the menu and for links
// to other apps. `user` is the one signed in, null for nobody and undefined until that's known.
export function useSeen(user) {
  const sub = user?.profile?.sub
  const [answer, setAnswer] = useState({})
  useEffect(() => {
    if (user === undefined) return undefined
    let live = true
    access.check({ token: user?.access_token }).then((s) => live && setAnswer({ sub, seen: s }))
    return () => { live = false }
  }, [user, sub])
  return answer.seen && answer.sub === sub ? answer.seen : access.checking // never someone else's
}

// Monster Lab's search: for who can see it. A link to it (?mode=lab) doesn't wait for the answer, or the rules
// search would be drawn first and then taken away.
export const showsLab = (seen, search) => seen.can('monster-lab') || (seen.state === 'checking' && new URLSearchParams(search).get('mode') === 'lab')

// Until can(app) knows, there's only this app and the account.
export default function AppMenu({ can }) {
  const menu = useRef(null)
  const shown = APPS.filter(([id, name]) => name === HERE || can(id))
  const [kept, setKept] = useState(null) // while it's open, the rows it opened with: none moves under the pointer
  useEffect(() => {
    const close = (e) => {
      const el = menu.current
      if (!el?.open) return
      if (e.type === 'keydown') {
        if (e.key !== 'Escape') return
        el.querySelector('summary').focus()
      } else if (el.contains(e.target)) return
      el.open = false
    }
    const events = ['click', 'focusin', 'keydown']
    events.forEach((t) => document.addEventListener(t, close))
    return () => events.forEach((t) => document.removeEventListener(t, close))
  }, [])

  return (
    <details className="app-menu" ref={menu} data-testid="app-menu" onToggle={(e) => setKept(e.currentTarget.open ? shown : null)}>
      <summary aria-label={`${HERE} (Beta), switch app`}>
        <h1>{HERE}&nbsp;<span className="release-tag">(Beta)</span></h1>
        <span className="app-menu-caret" aria-hidden="true">▼</span>
      </summary>
      <ul>
        {(kept || shown).map(([, name, tag, url]) => (
          <li key={name}>
            <a href={url} aria-current={name === HERE ? 'page' : undefined}>
              <span className="app-menu-check" aria-hidden="true">{name === HERE ? '✓' : ''}</span>
              <span>{name}{tag && <>&nbsp;<span className="release-tag">{tag}</span></>}</span>
            </a>
          </li>
        ))}
        <li className="app-menu-sep">
          <a href={ACCOUNT}><span className="app-menu-check" />Your account</a>
        </li>
      </ul>
    </details>
  )
}
