import React, { useEffect, useRef } from 'react'

// srpk: the app menu every 521 app carries, as Let's Roll's (_navigation_bar.html.erb).
// The rows open each app's home page in the environment this page is served from.
const env = /\.staging\./.test(window.location.hostname) ? '.staging' : ''
const RETURN_TO = `https://display.pfsrd2${env}.521studios.com/`
const CLIENT = `rules-reference-web-${env ? 'staging' : 'production'}`
const ACCOUNT = `https://auth${env}.521studios.com/account?${new URLSearchParams({ client_id: CLIENT, return_to: RETURN_TO })}`
const APPS = [
  ["Let's Roll", null, `https://lets-roll${env}.521studios.com`],
  ['Encounter Builder', '(Alpha)', `https://encounters${env}.521studios.com`],
  ['Party Treasure', '(Alpha)', `https://party-treasure${env}.521studios.com`],
  ['Monster Lab', '(Alpha)', `https://monsterlab${env}.521studios.com`],
  ['Rules reference', '(Beta)', `https://display.pfsrd2${env}.521studios.com`],
]
const HERE = 'Rules reference'

export default function AppMenu() {
  const menu = useRef(null)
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
    <details className="app-menu" ref={menu} data-testid="app-menu">
      <summary aria-label={`${HERE} (Beta), switch app`}>
        <h1>{HERE}&nbsp;<span className="release-tag">(Beta)</span></h1>
        <span className="app-menu-caret" aria-hidden="true">▼</span>
      </summary>
      <ul>
        {APPS.map(([name, tag, url]) => (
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
