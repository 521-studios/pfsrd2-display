import React from 'react'
import Changed from '../../shared/Changed'
import { AddToList } from '../../shared/Add'

const Speed = (props) => {
  const { speed } = props

  if (!speed || !speed.movement || (!speed.movement.length && !speed.modifiers)) { return null }

  return (
    <div className='Monster__speed'>
      <strong className="Monster__heading">Speed{' '}</strong>
      {speed.movement.map((m, i) =>
        <React.Fragment key={i}>
          <Changed path={`/stat_block/offense/speed/movement/${i}`}>
            <span>
              {m.name}
              {typeof m.modifiers === 'undefined'
                ? null
                : <span>{' '}({
                  m.modifiers.map((mod, j) => mod.name).join(', ')
                })</span>
              }
            </span>
          </Changed>
          {i < speed.movement.length - 1 ? ', ' : ''}
        </React.Fragment>
      )}
      {speed.movement.length ? <AddToList list="/stat_block/offense/speed/movement" /> : null}
      {typeof speed.modifiers === 'undefined'
        ? null
        : <span>;{' '}{
          speed.modifiers.map((m, i) => m.name).join(', ')
        }</span>
      }
    </div>
  )
}

export default Speed
