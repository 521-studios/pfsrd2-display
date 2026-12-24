import React from 'react'
import Protection from './Protection'
import Changed from '../../shared/Changed'
import { AddToList } from '../../shared/Add'
import { comma, capitalize } from '../../shared/utils'

const Protections = (props) => {
  const { protections, protectionType, changePath } = props

  if (!protections || protections.length === 0) { return null }

  return (
    <span className='Monster_protections'>
      {'; '}<strong className="Monster__heading">{capitalize(protectionType)}</strong>{' '}
      {protections.map((p, i) => {
        return (
          <React.Fragment key={i}>
            <Changed path={changePath ? `${changePath}/${i}` : null} quiet={p.value === undefined}>
              <Protection protection={p} />
            </Changed>
            {comma(i, protections)}
          </React.Fragment>
        )
      })}
      {changePath ? <AddToList list={changePath} /> : null}
    </span>
  )
}

export default Protections
