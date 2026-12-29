import React from 'react'
import Ability from './Ability'
import AC from './AC'
import Saves from './Saves'
import Hitpoints from './Hitpoints'
import { AddBar } from '../../shared/Add'

const Defense = (props) => {
  const { defense } = props

  if (!defense) { return null }
  const hitpoints = defense.hitpoints || []
  const hp = hitpoints[0]

  return (
    <div className='Monster__defense'>
      <div>
        <AC ac={defense.ac} />{defense.ac && defense.saves ? '; ' : null}
        <Saves saves={defense.saves} />
      </div>
      {hitpoints.map((hp, i) => {
        return (
          <Hitpoints hp={hp} hpIndex={i} key={i} />
        )
      })}
      {defense.automatic_abilities ? (
        <div className='Monster__abilities'>
          {defense.automatic_abilities.map((ability, i) => {
            return (
              <Ability ability={ability} i={i}
                basePath={`/stat_block/defense/automatic_abilities/${i}`} key={i} />
            )
          })}
        </div>
      ) : null}
      {defense.reactive_abilities ? (
        <div className='Monster__abilities'>
          {defense.reactive_abilities.map((ability, i) => {
            return (
              <Ability ability={ability} i={i}
                basePath={`/stat_block/defense/reactive_abilities/${i}`} key={i} />
            )
          })}
        </div>
      ) : null}
      <AddBar abilities="/stat_block/defense/automatic_abilities" lists={hp ? [
        ['/stat_block/defense/hitpoints/0/immunities', 'Immunities', hp.immunities],
        ['/stat_block/defense/hitpoints/0/resistances', 'Resistances', hp.resistances],
        ['/stat_block/defense/hitpoints/0/weaknesses', 'Weaknesses', hp.weaknesses],
      ] : []} />
    </div>
  )
}

export default Defense
