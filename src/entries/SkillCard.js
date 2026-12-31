import React from 'react'
import PropTypes from 'prop-types'
import Traits from '../creatures/components/Traits'
import Action from '../creatures/components/Action'
import Sections from '../creatures/components/Sections'
import Collapsible from '../shared/Collapsible'
import Markdown from '../shared/Markdown'
import RuleHost from '../shared/RuleHost'
import SourceLines from '../shared/SourceLines'
import { EditionMark } from '../context/EntryLinks'
import { DisplayProvider, useCardDisplay, useDisplay } from '../context/DisplayContext'
import { capitalize } from '../shared/utils'
import { Line, Degrees, sampleTasks } from './parts'

// Renders a skill (game-obj Skills, schema 1.0) as the book does: "Athletics (Str)",
// its text, then its actions, the ones anyone can use before the Trained Actions.
export default function SkillCard({ data }) {
  const display = useCardDisplay(data?.name)
  if (!data) return null
  const s = data.skill || {}
  const key = s.key_ability || s.key_kingdom_ability
  const actions = s.actions || []
  const untrained = actions.filter((a) => !a.trained)
  const trained = actions.filter((a) => a.trained)

  return (
    <DisplayProvider value={display}>
      <div className="Monster" data-testid="skill-card">
        <div className="Monster__header">
          <div className="Monster__name">
            {data.name}{key ? ` (${capitalize(key)})` : ''}
          </div>
          <div className="Monster__level">{s.skill_type === 'kingdom_skill' ? 'Kingdom Skill' : 'Skill'}<EditionMark data={data} /></div>
        </div>
        <hr />
        <RuleHost><Markdown text={s.text} links={s.links} block /></RuleHost>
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
  const { around } = useDisplay()
  const name = <>{a.name}{a.action_type ? <> <Action name={a.action_type.name} /></> : null}</>
  const body = (
    <>
      <Traits traits={a.traits} />
      <Line parts={[['Frequency', a.frequency], ['Cost', a.cost], ['Trigger', a.trigger], ['Requirements', a.requirement]]} links={a.links} />
      <RuleHost><Markdown text={a.text} links={a.links} block /></RuleHost>
      <Line parts={[['Effect', a.effect], ['Duration', a.duration]]} links={a.links} />
      <Line parts={[[`Sample ${a.name} Tasks`, sampleTasks(a.sample_tasks)]]} />
      <Degrees of={a} />
      <Sections sections={a.sections} />
    </>
  )
  return (
    <div className="Monster__entry-action">
      {/* In a stat block's line a whole skill is long, so its actions start folded. */}
      {around ? <Collapsible headerClassName="Monster__entry-action-name" header={name}>{body}</Collapsible> : (
        <><div className="Monster__entry-action-name">{name}</div>{body}</>
      )}
    </div>
  )
}

SkillCard.propTypes = { data: PropTypes.object }
SkillAction.propTypes = { action: PropTypes.object }
