import React from 'react'
import Item from './Item'
import Changed from '../../shared/Changed'
import { AddToList } from '../../shared/Add'
import { comma } from '../../shared/utils'

const Gear = (props) => {
  const { gear } = props

  if (!gear || !gear.length) { return null }

  return (
    <div className='Monster__gear'>
      <strong className="Monster__heading">Items </strong>
      {gear.map((item, i) => {
        return (
          <React.Fragment key={i}>
            <Changed path={`/stat_block/gear/${i}`} added><Item item={item} /></Changed>
            {comma(i, gear)}
          </React.Fragment>
        )
      })}
      <AddToList list="/stat_block/gear" />
    </div>
  )
}

export default Gear
