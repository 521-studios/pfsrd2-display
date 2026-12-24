import React from 'react'
import Protection from './Protection'
import Changed, { EditNote } from '../../shared/Changed'
import { AddToList } from '../../shared/Add'
import { comma, capitalize } from '../../shared/utils'

const Protections = (props) => {
  const { protections, protectionType, changePath } = props

  if (!protections || protections.length === 0) { return null }

  return (
    <span className='Monster_protections'>
      {'; '}<strong className="Monster__heading">{capitalize(protectionType)}</strong>{' '}
      {protections.map((p, i) => {
        // 0m3x: a bare name ends in its link button, which a line could break
        // after; keep the comma with it.
        const bare = p.value === undefined && !p.modifiers?.length
        return (
          <React.Fragment key={i}>
            <span className={bare && i < protections.length - 1 ? 'Monster__nobreak' : undefined}>
              <Changed path={changePath ? `${changePath}/${i}` : null} quiet={p.value === undefined}>
                <Protection protection={p} />
              </Changed>
              <EditNote path={changePath ? `${changePath}/${i}` : null} />
              {comma(i, protections, ',')}
            </span>
            {comma(i, protections, ' ')}
          </React.Fragment>
        )
      })}
      {changePath ? <AddToList list={changePath} /> : null}
    </span>
  )
}

export default Protections
