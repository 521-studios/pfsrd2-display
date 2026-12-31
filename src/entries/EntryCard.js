import React from 'react'
import PropTypes from 'prop-types'
import Traits from '../creatures/components/Traits'
import Action from '../creatures/components/Action'
import Ability from '../creatures/components/Ability'
import Sections from '../creatures/components/Sections'
import SourceLines from '../shared/SourceLines'
import { DisplayProvider, useCardDisplay } from '../context/DisplayContext'
import { Line, Degrees, Heightened, Prose, sampleTasks } from './parts'
import { KINDS, levelled } from './entryKinds'

// A plain card for rules entries that need no stat block of their own (rkqgy): feats,
// actions, deities, backgrounds and the rest of KINDS. A book-order list of labelled lines,
// then the text; whatever the entry lacks drops out.
export default function EntryCard({ data }) {
  const display = useCardDisplay(data?.name)
  if (!data) return null
  const { label, body, traits, before, after, end, sections: DocumentSections = Sections } = KINDS[data['game-obj']] || {}
  const e = data[body] || data
  const kind = typeof label === 'function' ? label(e) : label
  const links = e.links
  // An archetype with a note gives the feat at another level than its own. The data lists
  // those levels for all its archetypes together, so with two it's one or the other.
  const otherLevels = (e.archetype_levels || []).filter((n) => n !== e.level).join(' or ')
  const archetypes = (e.archetype || []).map((a) => (a.note && otherLevels ? `${a.name} (level ${otherLevels})` : a.name))
  const checks = (e.checks || []).map((c) => `${c.name}${c.trained ? ' (trained)' : ''}`)

  return (
    <DisplayProvider value={display}>
      <div className="Monster" data-testid="entry-card">
        <div className="Monster__header">
          <div className="Monster__name">
            {data.name}
            {e.action_type ? <> <Action name={e.action_type.name} /></> : null}
          </div>
          <div className="Monster__level">{[kind, e.level].filter((x) => x != null).join(' ')}</div>
        </div>
        <hr />
        <Traits traits={traits ? traits(e) : e.traits} />
        <Line parts={[[archetypes.length > 1 ? 'Archetypes' : 'Archetype', archetypes.join(', ')]]} />
        <Line parts={[['Access', e.access]]} links={links} />
        <Line parts={[['Prerequisites', e.prerequisite]]} links={links} />
        <Line parts={[[checks.length > 1 ? 'Skills' : 'Skill', checks.join(', ')]]} />
        <Line parts={[['Frequency', e.frequency], ['Cost', e.cost]]} links={links} />
        <Line parts={[['Trigger', e.trigger]]} links={links} />
        <Line parts={[['Requirements', e.requirement]]} links={links} />
        {before?.(e, data)}
        <Prose of={e} />
        {after?.(e, data)}
        <Line parts={[['Effect', e.effect]]} links={links} />
        <AfflictionLines of={e} />
        <Line parts={[[`Sample ${data.name} Tasks`, sampleTasks(e.sample_tasks)]]} />
        <Degrees of={e} />
        <Line parts={[['Special', e.special]]} links={links} />
        <Heightened of={e} />
        {(e.abilities || []).map((a, i) => (
          <React.Fragment key={i}>
            <div className="Monster__abilities"><Ability ability={a} i={i} /></div>
            <Sections sections={a.sections} />
            {(a.abilities || []).map((inner, j) => <EntryAction key={j} of={inner} />)}
          </React.Fragment>
        ))}
        {e === data ? null : <Sections sections={levelled(e.sections)} />}
        <DocumentSections sections={data.sections} />
        {end?.(e, data)}
        <SourceLines sources={data.sources} />
      </div>
    </DisplayProvider>
  )
}

const AfflictionLines = ({ of: e }) => (
  <>
    <Line parts={[['Saving Throw', (e.saving_throw || []).map((s) => s.text).join(', ')], ['Maximum Duration', e.maximum_duration], ['Duration', e.duration]]} />
    <Line parts={(e.stages || []).map((s) => [s.name, s.text])} links={e.links} />
  </>
)

// An action an ability grants, printed in full under it: Vishkanya's Envenom has its own stages.
const EntryAction = ({ of: a }) => (
  <>
    <div className="Monster__abilities"><Ability ability={{ ...a, saving_throw: undefined, stages: undefined, maximum_duration: undefined }} /></div>
    <AfflictionLines of={a} />
  </>
)

// The game-objs it draws.
export const ENTRY_KINDS = Object.keys(KINDS)

EntryCard.propTypes = { data: PropTypes.object }
