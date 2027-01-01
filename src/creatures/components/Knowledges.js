import React from 'react'
import RuleHost from '../../shared/RuleHost'
import Changed from '../../shared/Changed'
import { EntryLink } from '../../shared/links'

const Knowledges = (props) => {
  const { knowledges } = props

  if (!knowledges?.length) { return null }

  return (
    <div className='Monster__knowledge'>
      <RuleHost>
      <strong className="Monster__heading">Recall Knowledge</strong>
      &nbsp;{knowledges.map((k, i) => (
        <React.Fragment key={i}>
          {i > 0 ? '; ' : null}
          {k.name}
          {k.skills ? <> {k.skills.map((s, j) => {
            const link = <EntryLink link={s.link} after={j < k.skills.length - 1 ? ',' : ')'}>{s.name}</EntryLink>
            // pm9e: the "(" stays with the first link, as 0m3x keeps the "," after one.
            return <React.Fragment key={j}>{j > 0 ? ' ' : null}{j === 0 ? <span className="Monster__nobreak">({link}</span> : link}</React.Fragment>
          })}</> : null}
          {' DC '}<Changed path={`/stat_block/creature_type/knowledge/${i}/dc`}>{k.dc}</Changed>
        </React.Fragment>
      ))}
      </RuleHost>
    </div>
  )
}

export default Knowledges
