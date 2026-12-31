import React from 'react'
import PropTypes from 'prop-types'
import Traits from '../creatures/components/Traits'
import Action from '../creatures/components/Action'
import Sections from '../creatures/components/Sections'
import Markdown from '../shared/Markdown'
import RuleHost from '../shared/RuleHost'
import SourceLines from '../shared/SourceLines'
import { DisplayProvider, useCardDisplay } from '../context/DisplayContext'
import { capitalize, inlineTraits } from '../shared/utils'
import { SAVE_NAMES } from '../shared/pf2e'
import { Heading, Line, Degrees, Heightened, Prose } from './parts'

// spell_access types, as the book and AoN label them: [one, many].
const ACCESS = {
  tradition: ['Tradition', 'Traditions'],
  deity: ['Deity', 'Deities'],
  bloodline: ['Bloodline', 'Bloodlines'],
  domain: ['Domain', 'Domains'],
  spell_list: ['Spell List', 'Spell Lists'],
  mystery: ['Mystery', 'Mysteries'],
  lesson: ['Lesson', 'Lessons'],
  patron_theme: ['Patron Theme', 'Patron Themes'],
}


// Renders a spell (game-obj Spells, schema 1.0) in book order. A remastered spell
// puts its actions by the name and calls its save "Defense"; a legacy spell has a
// Cast line (actions and components) and calls it "Saving Throw". A ritual (game-obj
// Rituals) is a spell with casters and checks of its own, and degrees of success.
export default function SpellCard({ data }) {
  const display = useCardDisplay(data?.name)
  if (!data) return null
  const ritual = data.ritual
  const s = data.spell || ritual || {}
  const remastered = data.edition !== 'legacy'
  const cast = s.cast || {}
  const action = cast.action_type && cast.action_type.name

  const components = (cast.components || []).map((c) => c.name).join(', ')
  const castLine = remastered
    ? cast.time
    : action
      ? <><Action name={action} />{components}</>
      : [cast.time, components && `(${components})`].filter(Boolean).join(' ')

  const casters = s.secondary_casters
  const def = s.defense
  const defense = def && (def.save_type
    ? `${def.basic ? 'basic ' : ''}${SAVE_NAMES[def.save_type] || def.save_type}`
    : def.text)

  // Traditions lead as in the book; deities, bloodlines and the like are AoN's
  // extras, so they follow the lines a caster needs first (Range, Defense).
  const access = accessLines(s.spell_access)
  const isTradition = ([label]) => label.startsWith('Tradition')

  return (
    <DisplayProvider value={display}>
      <div className="Monster" data-testid="spell-card">
        <div className="Monster__header">
          <div className="Monster__name">
            {data.name}
            {remastered && action ? <> <Action name={action} /></> : null}
          </div>
          <div className="Monster__level">{capitalize(s.spell_type || (ritual ? 'ritual' : 'spell'))} {s.rank}</div>
        </div>
        <hr />
        <Traits traits={s.traits} />
        {access.filter(isTradition).map(([label, names]) => <Line key={label} parts={[[label, names]]} />)}
        <Line parts={[['Access', s.access]]} />
        <Line parts={[['Cast', castLine], ['Cost', s.cost], ['Trigger', s.trigger], ['Requirements', s.requirement]]} />
        <Line parts={[['Secondary Casters', casters && [casters.text, casters.note && `(${casters.note})`].filter(Boolean).join(' ')]]} />
        <Line parts={[['Primary Check', s.primary_check?.text], ['Secondary Checks', s.secondary_checks?.text]]} links={[...(s.primary_check?.links || []), ...(s.secondary_checks?.links || [])]} />
        <Line parts={[['Range', s.range && s.range.text], ['Area', s.area && s.area.text], ['Targets', s.targets]]} />
        <Line parts={[[remastered ? 'Defense' : 'Saving Throw', defense], ['Duration', s.duration]]} />
        {access.filter((a) => !isTradition(a)).map(([label, names]) => <Line key={label} parts={[[label, names]]} />)}
        <hr />
        <RuleHost><Markdown text={s.text} links={s.links} block /></RuleHost>
        <Degrees of={def} />
        <Degrees of={ritual} />
        <RitualAffliction of={ritual?.affliction} />
        {(s.deity_forms || []).map((f, i) => (
          <Line key={i} parts={[[f.name, f.text]]} links={f.links} />
        ))}
        <Line parts={[['Catalysts', s.catalysts]]} />
        {s.heightened && s.heightened.length > 0 ? <hr /> : null}
        <Heightened of={s} />
        <Sections sections={ritual?.sections} />
        <Sections sections={data.sections} />
        <SourceLines sources={data.sources} />
      </div>
    </DisplayProvider>
  )
}

// The disease or curse some rituals bring: "Siege Sickness (disease) Level 8 ... Stage 1 sickened 2 (1 day)".
function RitualAffliction({ of: a }) {
  if (!a) return null
  const traits = a.traits?.length ? ` (${inlineTraits(a.traits)})` : ''
  return (
    <>
      <Heading>{a.name}{traits}</Heading>
      <Prose of={a} />
      <Line parts={[['Level', a.level_text || (a.level != null && String(a.level))], ['Saving Throw', a.saving_throw?.text], ['Onset', a.onset], ['Maximum Duration', a.maximum_duration]]} links={a.links} />
      <Line parts={(a.stages || []).map((g) => [g.name, `${g.effect}${g.duration ? ` (${g.duration})` : ''}`])} links={(a.stages || []).flatMap((g) => g.links || [])} />
    </>
  )
}

// Group access by type in first-seen order, each name once: [["Traditions", "arcane, primal"], ...].
function accessLines(access) {
  const groups = new Map()
  for (const a of access || []) {
    if (!groups.has(a.access_type)) groups.set(a.access_type, [])
    const names = groups.get(a.access_type)
    if (!names.includes(a.name)) names.push(a.name)
  }
  return [...groups].map(([type, names]) => {
    const [one, many] = ACCESS[type] || [capitalize(type.replace(/_/g, ' ')), capitalize(type.replace(/_/g, ' '))]
    return [names.length > 1 ? many : one, names.join(', ')]
  })
}

SpellCard.propTypes = { data: PropTypes.object }
