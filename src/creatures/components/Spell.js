import React from 'react'
import { EntryLink } from '../../shared/links'

const getCount = (spell) => {
  if (spell.count_text) {
    return (<React.Fragment>({spell.count_text})</React.Fragment>)
  } else if (spell.count > 1) {
    return (<React.Fragment>(x{spell.count})</React.Fragment>)
  }
}

const Spell = (props) => {
  const { spell, after } = props

  if (!spell) { return null }

  let count = getCount(spell)

  return (
    <span>
      <EntryLink link={(spell.links || []).find((l) => l['game-obj'] === 'Spells')} after={count ? null : after}>{spell.name}</EntryLink>
      {count ? <React.Fragment>{' '}{count}{after}</React.Fragment> : null}
    </span>
  )
}

export default Spell
