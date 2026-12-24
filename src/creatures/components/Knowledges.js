import React from 'react'
import { EntryLink } from '../../shared/links'

const Knowledges = (props) => {
  const { knowledges } = props

  if (!knowledges) { return null }

  return (
    <div className='Monster__knowledge'>
      <strong className="Monster__heading">Recall Knowledge</strong>
      &nbsp;{knowledges.map((k, i) => (
        <React.Fragment key={i}>
          {i > 0 ? '; ' : null}
          {k.name}
          {k.skills ? <> ({k.skills.map((s, j) => (
            <React.Fragment key={j}>{j > 0 ? ' ' : null}<EntryLink link={s.link} after={j < k.skills.length - 1 ? ',' : ')'}>{s.name}</EntryLink></React.Fragment>
          ))}</> : null}
          {` DC ${k.dc}`}
        </React.Fragment>
      ))}
    </div>
  )
}

export default Knowledges
