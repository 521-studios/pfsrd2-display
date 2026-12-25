import React from 'react'
import Modifiers from './Modifiers'
import RollableText from '../../shared/RollableText'
import Changed from '../../shared/Changed'
import { useDisplay } from '../../context/DisplayContext'
import { decoratedNumber } from '../../shared/utils'

const SAVE_NAMES = { Fort: 'Fortitude', Ref: 'Reflex' } // r1tl: a screen reader hears the full word

const Save = (props) => {
  const { save, changePath, after } = props
  const { monsterName } = useDisplay()

  if (!save) { return null }

  return (
    <span className='Monster__save'>
      <strong className="Monster__heading">{save.name}</strong>{' '}
      <span className="Monster__nobreak"><Changed path={changePath}>
        <RollableText type="d20" label={`${monsterName} ${save.name}`} name={SAVE_NAMES[save.name] || save.name} formula={`1d20${decoratedNumber(save.value)}`}>
          {decoratedNumber(save.value)}
        </RollableText>
      </Changed>{save.modifiers ? null : after}</span>
      <Modifiers modifiers={save.modifiers} />{save.modifiers ? after : null}
    </span>
  )
}

export default Save
