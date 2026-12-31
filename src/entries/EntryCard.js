import React from 'react'
import PropTypes from 'prop-types'
import Traits from '../creatures/components/Traits'
import Action from '../creatures/components/Action'
import Ability from '../creatures/components/Ability'
import Sections from '../creatures/components/Sections'
import SourceLines from '../shared/SourceLines'
import { EditionMark } from '../context/EntryLinks'
import { DisplayProvider, useCardDisplay } from '../context/DisplayContext'
import { Line, Degrees, Heightened, Prose, sampleTasks } from './parts'
import { Abilities, AfflictionLines, KINDS, levelled } from './entryKinds'

// A plain card for rules entries that need no stat block of their own (rkqgy): feats,
// actions, deities, backgrounds and the rest of KINDS. A book-order list of labelled lines,
// then the text; whatever the entry lacks drops out.
export default function EntryCard({ data }) {
  const display = useCardDisplay(data?.name)
  if (!data) return null
  const { label, body, traits, abilitiesFirst, before, after, end, folded, sections: DocumentSections = Sections } = KINDS[data['game-obj']] || newKind(data)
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
          <div className="Monster__level">{[kind, e.level].filter((x) => x != null).join(' ')}<EditionMark data={data} /></div>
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
        {/* A companion has a list, which it draws itself. */}
        <Line parts={[['Special', typeof e.special === 'string' && e.special]]} links={links} />
        <Heightened of={e} />
        {abilitiesFirst ? null : <Abilities of={e} />}
        {e === data ? null : <Sections sections={levelled(folded ? folded(e) : e.sections)} />}
        <DocumentSections sections={data.sections} of={data} />
        {end?.(e, data)}
        <SourceLines sources={data.sources} />
      </div>
    </DisplayProvider>
  )
}

// A kind added to the data since this was built: its rules are in the part that repeats its name.
const newKind = (data) => ({
  label: String(data['game-obj'] || '').replace(/([a-z])(?=[A-Z])/g, '$1 ').replace(/s$/, ''),
  body: Object.keys(data).find((k) => data[k]?.name === data.name),
})

// The game-objs it draws.
export const ENTRY_KINDS = Object.keys(KINDS)

EntryCard.propTypes = { data: PropTypes.object }
