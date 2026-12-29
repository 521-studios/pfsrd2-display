import React from 'react'
import Skill from './Skill'
import RuleHost from '../../shared/RuleHost'
import { comma } from '../../shared/utils'

const Skills = (props) => {
  const { skills } = props

  if (!skills) { return null }

  return (
    <div className='Monster__skills'>
      <RuleHost>
      <strong className="Monster__heading">Skills </strong>
      {skills.map((s, i) => {
        return (
          <React.Fragment key={i}>
            <Skill skill={s} i={i} changePath={`/stat_block/statistics/skills/${i}/value`}>{comma(i, skills, ',')}</Skill>{comma(i, skills, ' ')}
          </React.Fragment>
        )
      })}
      </RuleHost>
    </div>
  )
}

export default Skills
