import React from 'react'
import { useDisplay } from '../context/DisplayContext'

// r1tl: `name` says what the roll is ("Perception", "hand attack"); the button's
// accessible name is that plus its visible text ("Perception +20"), so a screen
// reader hears more than "+20" and the visible text stays in the name (WCAG 2.5.3).
// `label` is the roll's title for onRoll, which can differ ("Lich Initiative").
const RollableText = ({ type, label, name, formula, structuredFormula, children }) => {
  const { onRoll } = useDisplay()
  if (!onRoll) return <span>{children}</span>
  return (
    // 06zi: a real button, so the keyboard can reach and roll it; CSS reads it as text.
    <button
      type="button"
      className="Monster__roll"
      // Only text children: an element would read as "[object Object]".
      aria-label={name && ['string', 'number'].includes(typeof children) ? `${name} ${children}` : undefined}
      onClick={() => onRoll({ type, label, formula, structuredFormula })}
    >
      {children}
    </button>
  )
}

export default RollableText
