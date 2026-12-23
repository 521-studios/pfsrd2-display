import React, { useEffect, useRef, useState } from 'react'
import { accountLinks } from './auth.js'

// The right side of the brand band (TEAM.md common patterns), as Party Treasure's
// BrandBand: Sign in when signed out; signed in, the avatar (and email on wide
// screens) opens Account settings, Password and sign-in, API tokens, then Sign out.
// The menu closes on Escape (focus back on its button), a click outside, or a pick.
export default function AccountMenu({ user, onSignIn, onSignOut }) {
  const [open, setOpen] = useState(false)
  const root = useRef(null)
  const button = useRef(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e) => root.current && !root.current.contains(e.target) && setOpen(false)
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    const el = root.current
    document.addEventListener('pointerdown', onDown)
    el.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      el.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!user) {
    return (
      <button type="button" className="band-sign-in" data-testid="sign-in" onClick={onSignIn}>
        Sign in
      </button>
    )
  }
  const email = user.profile?.email
  return (
    <div className="account" ref={root}>
      <button
        ref={button}
        type="button"
        className="account-trigger"
        aria-label={`Account menu${email ? ` (${email})` : ''}`}
        aria-haspopup="true"
        aria-expanded={open}
        data-testid="account-menu"
        onClick={() => setOpen((o) => !o)}
      >
        {email ? <span className="account-email">{email}</span> : null}
        <span className="account-avatar" aria-hidden="true">{(email || '?')[0].toUpperCase()}</span>
        <span className="account-caret" aria-hidden="true">▼</span>
      </button>
      {open ? (
        <div className="account-list">
          {email ? <p className="account-head">{email}</p> : null}
          <ul>
            {accountLinks(window.location.href).map((a) => (
              <li key={a.name}>
                <a href={a.href}>{a.name}</a>
              </li>
            ))}
            <li className="divided">
              <button type="button" onClick={onSignOut}>
                <span>
                  Sign out
                  <span className="account-note">of every 521 app in this browser</span>
                </span>
              </button>
            </li>
          </ul>
        </div>
      ) : null}
    </div>
  )
}
