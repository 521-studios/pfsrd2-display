import React from 'react'
import PropTypes from 'prop-types'
import Traits from '../creatures/components/Traits'
import Action from '../creatures/components/Action'
import Sections from '../creatures/components/Sections'
import Markdown from '../shared/Markdown'
import SourceLines from '../shared/SourceLines'
import { DisplayProvider } from '../context/DisplayContext'
import { capitalize } from '../shared/utils'
import { Line, Degrees } from './parts'

const PROFICIENCIES = ['untrained', 'trained', 'expert', 'master', 'legendary']

// Renders a skill (game-obj Skills, schema 1.0) as the book does: "Athletics (Str)",
// its text, then its actions, the ones anyone can use before the Trained Actions.
export default function SkillCard({ data }) {
  if (!data) return null
  const s = data.skill || {}
  const key = s.key_ability || s.key_kingdom_ability
  const actions = s.actions || []
  const untrained = actions.filter((a) => !a.trained)
  const trained = actions.filter((a) => a.trained)

  return (
    <DisplayProvider value={{ monsterName: data.name, onRoll: () => {}, onLoadMonster: () => {}, changedPaths: null }}>
      <div className="Monster" data-testid="skill-card">
        <div className="Monster__header">
          <div className="Monster__name">
            {data.name}{key ? ` (${capitalize(key)})` : ''}
          </div>
          <div className="Monster__level">{s.skill_type === 'kingdom_skill' ? 'Kingdom Skill' : 'Skill'}</div>
        </div>
        <hr />
        <Markdown text={s.text} block />
        <Sections sections={data.sections} />
        {untrained.map((a, i) => <SkillAction action={a} key={i} />)}
        {trained.length > 0 ? <div className="Monster__section-title">Trained Actions</div> : null}
        {trained.map((a, i) => <SkillAction action={a} key={i} />)}
        <SourceLines sources={data.sources} />
      </div>
    </DisplayProvider>
  )
}

// One skill action, a small stat block of its own: name and actions, traits,
// the lead-in lines, its text, sample tasks, and degrees of success.
function SkillAction({ action: a }) {
  return (
    <div className="Monster__entry-action">
      <div className="Monster__entry-action-name">
        {a.name}
        {a.action_type ? <> <Action name={a.action_type.name} /></> : null}
      </div>
      <Traits traits={a.traits} />
      <Line parts={[['Frequency', a.frequency], ['Cost', a.cost], ['Trigger', a.trigger], ['Requirements', a.requirement]]} />
      <Markdown text={a.text} block />
      <Line parts={[['Effect', a.effect], ['Duration', a.duration]]} />
      <Line parts={[[`Sample ${a.name} Tasks`, sampleTasks(a.sample_tasks)]]} />
      <Degrees of={a} />
      <Sections sections={a.sections} />
    </div>
  )
}

// "Untrained ladder, steep slope; Trained rigging, rope; ..." in proficiency order.
function sampleTasks(tasks) {
  if (!tasks || tasks.length === 0) return null
  return PROFICIENCIES
    .map((p) => [p, tasks.filter((t) => t.proficiency === p).map((t) => t.name)])
    .filter(([, names]) => names.length > 0)
    .map(([p, names]) => `**${capitalize(p)}** ${names.join(', ')}`)
    .join('; ')
}

SkillCard.propTypes = { data: PropTypes.object }
SkillAction.propTypes = { action: PropTypes.object }
