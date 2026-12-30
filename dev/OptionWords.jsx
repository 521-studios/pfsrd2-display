import React, { useId, useState } from 'react'
import Action from '../src/creatures/components/Action'
import Markdown from '../src/shared/Markdown'
import { inlineTraits } from '../src/shared/utils'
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
        {abilities.map((a, i) => <AbilityWords key={i} ability={a} named={a.name !== name} />)}
        {option.note ? <p className="option-note">Our note: {option.note}</p> : null}
      </div>
    </div>
  )
}

// In the stat block's order and punctuation. Its own component would also print the DC and damage,
// which aren't worked out for the creature's level until the option is picked.
function AbilityWords({ ability: a, named }) {
  const words = [a.text, a.effect].filter(Boolean).join(' ')
  const unsaid = (s) => (s && !words.includes(s) ? s : null)
  const range = unsaid(a.range?.text)
  const said = (list) => list.filter(([, text]) => text)
  const parts = said([['Frequency', unsaid(a.frequency)], ['Trigger', a.trigger], ['Requirements', a.requirement], [null, a.text], ['Effect', a.effect]])
  const results = said([['Critical Success', a.critical_success], ['Success', a.success], ['Failure', a.failure], ['Critical Failure', a.critical_failure]])
  const part = ([label, text]) => <>{label ? <><strong>{label}</strong> </> : null}<Markdown text={text} /></>
  return (
    <div>
      {named ? <><strong>{a.name}</strong> </> : null}
      {a.action_type ? <><Action name={a.action_type.name} /> </> : null}
      {a.traits?.length ? `(${inlineTraits(a.traits)}) ` : null}
      {range ? <><strong>Range</strong> {range}. </> : null}
      {parts.map((p, i) => (
        <React.Fragment key={i}>{i ? (/[.!?]\s*$/.test(parts[i - 1][1]) ? ' ' : '; ') : null}{part(p)}</React.Fragment>
      ))}
      {results.map((p) => <div key={p[0]}>{part(p)}</div>)}
    </div>
  )
}
