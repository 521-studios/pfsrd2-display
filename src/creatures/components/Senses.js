import React, { useState, useCallback } from 'react'
import SpecialSense from './SpecialSense'
import Modifiers from './Modifiers'
import RollableText from '../../shared/RollableText'
import Changed from '../../shared/Changed'
import { AddToList } from '../../shared/Add'
import UMAExpansion from '../../shared/UMAExpansion'
import { useDisplay } from '../../context/DisplayContext'
import { comma, decoratedNumber } from '../../shared/utils'

const Senses = (props) => {
  const { senses } = props
  const { monsterName, editLabel, onEdit } = useDisplay()
  const [expandedUMAs, setExpandedUMAs] = useState({})

  const toggleUMA = useCallback((name) => {
    setExpandedUMAs(prev => ({ ...prev, [name]: !prev[name] }))
  }, [])

  if (!senses) { return null }
  const perception = senses.perception
  const special_senses = senses.special_senses

  const semicolon = comma(-1, special_senses, ';')

  // Collect UMAs for expanded senses
  const expandedSenses = special_senses
    ? special_senses.filter(ss => expandedUMAs[ss.name] && ss.universal_monster_ability)
    : []

  return (
    <div className='Monster__senses'>
      <div>
        <strong className="Monster__heading">Perception</strong>{' '}
        <span className="Monster__nobreak"><Changed path="/stat_block/senses/perception/value">
          <RollableText type="d20" label={`${monsterName} Initiative`} name="Perception" formula={`1d20${decoratedNumber(perception.value)}`}>
            {decoratedNumber(perception.value)}
          </RollableText>
        </Changed>{perception.modifiers ? null : semicolon}</span>
        <Modifiers modifiers={perception.modifiers} />{perception.modifiers ? semicolon : null}{comma(-1, special_senses, ' ')}
        {special_senses ? special_senses.map((ss, i) => {
          const path = `/stat_block/senses/special_senses/${i}`
          return (
            <React.Fragment key={i}>
              <Changed path={path}>
                <SpecialSense specialSense={ss} onToggleUMA={onEdit && editLabel?.(path) ? null : toggleUMA} umaExpanded={!!expandedUMAs[ss.name]} />
              </Changed>
              {comma(i, special_senses)}
            </React.Fragment>
          )
        }) : null}
        <AddToList list="/stat_block/senses/special_senses" />
      </div>
      {expandedSenses.map(ss => (
        <UMAExpansion uma={ss.universal_monster_ability} key={ss.name} />
      ))}
    </div>
  )
}

export default Senses
