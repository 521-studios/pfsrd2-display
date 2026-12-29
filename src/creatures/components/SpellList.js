import React from 'react'
import Spell from './Spell'
import RuleHost from '../../shared/RuleHost'
import Changed from '../../shared/Changed'
import { useDisplay } from '../../context/DisplayContext'

const getListTitle = (spell_list) => {
  if (spell_list.constant) {
    return (<strong className="Monster__heading">Constant {spell_list.level_text}</strong>)
  } else if (spell_list.cantrips) {
    return (<strong className="Monster__heading">Cantrips {spell_list.level_text}</strong>)
  } else {
    return (<strong className="Monster__heading">{spell_list.level_text}</strong>)
  }
}

const SpellList = (props) => {
  const { spell_list, basePath } = props
  const { editLabel, onEdit } = useDisplay()

  if (!spell_list) { return null }

  let list_title = getListTitle(spell_list)
  const list = spell_list.spells || [] // Sky Archdragon's "Rituals" names none

  return (
    <span>
      <RuleHost>
      {list_title}{' '}
      {list.map((s, i) => {
        const path = basePath ? `${basePath}/spells/${i}` : null
        const after = i < list.length - 1 ? ',' : ';'
        // As a button, the spell leaves its comma out, but stays on one line with it (see EntryLink).
        if (path && onEdit && editLabel?.(path)) {
          return (
            <React.Fragment key={i}>
              <span className="Monster__nobreak"><Changed path={path}><Spell spell={s} /></Changed>{after}</span>{' '}
            </React.Fragment>
          )
        }
        return (
          <Changed path={path} key={i}>
            <span>
              <Spell spell={s} after={after} />
              {' '}
            </span>
          </Changed>
        )
      })}
      </RuleHost>
    </span>
  )
}

export default SpellList
