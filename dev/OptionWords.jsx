import React, { useId, useState } from 'react'
import Ability from '../src/creatures/components/Ability'
import { readable } from './picks.js'

// A template option's row, whose words can be read before it's picked; Monster Lab's does the same (4vhqj).
// note is ours, not the book's.
export default function OptionWords({ option, name, children }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const abilities = readable(option)
  if (!abilities.length && !option.note) return children
  return (
    <div>
      <div className="option-row">
        {children}
        <button type="button" className="option-read" aria-label={`Read ${name}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>Read</button>
      </div>
      <div id={id} hidden={!open} className="option-words">
        {/* The DC and damage aren't worked out for the creature's level until the option is picked. */}
        {abilities.map((a, i) => (
          <Ability key={i} ability={{ ...a, name: a.name === name ? '' : a.name, saving_throw: null, damage: null, universal_monster_ability: null }} />
        ))}
        {option.note ? <p className="option-note">Our note: {option.note}</p> : null}
      </div>
    </div>
  )
}
