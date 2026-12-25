import React from 'react'
import Modifiers from './Modifiers'
import RollableText from '../../shared/RollableText'
import Changed from '../../shared/Changed'
import { EntryLink } from '../../shared/links'
import { useDisplay } from '../../context/DisplayContext'
import { decoratedNumber } from '../../shared/utils'

const Skill = (props) => {
  const { skill, i, changePath, children } = props
  const { monsterName } = useDisplay()

  if (!skill) { return null }

  return (
    <span className="Monster__skill Monster__nobreak" key={i}>
      <EntryLink link={skill.link}><span className="Monster__skill-name">{skill.name}</span></EntryLink><Modifiers modifiers={skill.modifiers} />&nbsp;
      <Changed path={changePath}>
        <RollableText type="d20" label={`${monsterName} ${skill.name}`} name={skill.name} formula={`1d20${decoratedNumber(skill.value)}`}>
          {decoratedNumber(skill.value)}
        </RollableText>
      </Changed>{children}
    </span>
  )
}

export default Skill
