import React from 'react'
import RollableText from '../../shared/RollableText'
import Changed from '../../shared/Changed'
import { useDisplay } from '../../context/DisplayContext'
import { capitalize, decoratedNumber } from '../../shared/utils'

const ABILITY_NAMES = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' }

const AbilityScores = (props) => {
  const { stats } = props
  const { monsterName } = useDisplay()

  if (!stats) { return null }

  const ability_scores = ['str', 'dex', 'con', 'int', 'wis', 'cha'].map(as => [
    as,
    stats[as],
  ]).filter(([, value]) => value != null)

  if (!ability_scores.length) { return null }

  return (
    <div className='Monster__abilityScores'>
      {ability_scores.map((as, i) => {
        return (
          <span key={i} className='Monster__abilityScore'>
            <strong className="Monster__heading">{capitalize(as[0])}</strong>{' '}
            <Changed path={`/stat_block/statistics/${as[0]}`}>
              <RollableText type="d20" label={`${monsterName} ${capitalize(as[0])}`} name={ABILITY_NAMES[as[0]]} formula={`1d20${decoratedNumber(as[1])}`}>
                {decoratedNumber(as[1])}
              </RollableText>
            </Changed>
          </span>
        )
      })}
    </div>
  )
}

export default AbilityScores
