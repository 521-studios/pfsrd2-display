import React from 'react'
import { useDisplay } from '../context/DisplayContext'

const RollableText = ({ type, label, formula, structuredFormula, children }) => {
  const { onRoll } = useDisplay()
  if (!onRoll) return <span>{children}</span>
  return (
    // 06zi: a real button, so the keyboard can reach and roll it; CSS reads it as text.
    <button
      type="button"
      className="Monster__roll"
      onClick={() => onRoll({ type, label, formula, structuredFormula })}
    >
      {children}
    </button>
  )
}

export default RollableText
