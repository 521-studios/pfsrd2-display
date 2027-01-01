import React from 'react'
import { useTooMany } from './apiFetch.js'

// The live region is always there, so a screen reader hears the words when they come.
export default function TooMany() {
  const on = useTooMany()
  return (
    <div role="alert" className="too-many">
      {on ? <p>Too many requests from your connection. Wait a minute and try again.</p> : null}
    </div>
  )
}
