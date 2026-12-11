import React from 'react'
import Changed from '../shared/Changed'
import { creatureLevel } from '../shared/pf2e'
import Traits from './components/Traits'
import Grafts from './components/Grafts'
import Knowledges from './components/Knowledges'
import Senses from './components/Senses'
import Languages from './components/Languages'
import Skills from './components/Skills'
import AbilityScores from './components/AbilityScores'
import Gear from './components/Gear'
import Ability from './components/Ability'
import Defense from './components/Defense'
import Offense from './components/Offense'
import Sections from './components/Sections'
import Family from './components/Family'
import TemplateStatBlock from './components/TemplateStatBlock'
import { useDisplay } from '../context/DisplayContext'
import { capitalize } from '../shared/utils'

// Source line from sources[0], as for templates. Schema 1.4 corpus records
// also carry corpus {book, page, printing}: book is the PZO code naming the
// exact PDF and printing, so it renders as provenance, never as the source.
const SourceLines = ({ sources, corpus }) => {
  const src = sources && sources[0]
  const hasCorpus = corpus && corpus.book
  if (!src && !hasCorpus) { return null }
  return (
    <div className='Monster__source'>
      {src ? (
        <div>Source: {src.name}{src.page ? `, pg. ${src.page}` : ''}</div>
      ) : null}
      {hasCorpus ? (
        <div>
          Corpus: {corpus.book}
          {corpus.page ? `, pg. ${corpus.page}` : ''}
          {corpus.printing ? `, printing ${corpus.printing}` : ''}
        </div>
      ) : null}
    </div>
  )
}

const CreatureStatBlockV1_3 = ({ data }) => {
  const { onLoadMonster, appliedTemplates } = useDisplay()
  const stat_block = data.stat_block
  const creature_type = stat_block.creature_type
  const stats = stat_block.statistics

  return (
    <div className='Monster'>
      <div className='Monster__header'>
        <div className='Monster__name'>{data.name}</div>
        <div className='Monster__level'>
          {capitalize(data.type)} <Changed path="/stat_block/creature_type/level">{creatureLevel(data)}</Changed>
          {data.edition ? (
            <span className='Monster__edition'>
              {' ('}{capitalize(data.edition)}{')'}
              {data.alternate_link && data.alternate_link.aonid != null && onLoadMonster ? (
                <span className='Monster__alternateLink'
                  onClick={() => onLoadMonster(`${data.alternate_link['game-obj']}:${data.alternate_link.aonid}`)}
                > → {capitalize(data.alternate_link.alternate_type)}</span>
              ) : null}
            </span>
          ) : null}
        </div>
      </div>

      <hr />
      <Traits traits={creature_type.traits} creatureTypes={creature_type.creature_types} />
      <Grafts grafts={creature_type.grafts} />
      <Knowledges knowledges={creature_type.knowledge} />
      <hr />
      <Senses senses={stat_block.senses} />
      <Languages languages={stats.languages} />
      <Skills skills={stats.skills} />
      <AbilityScores stats={stats} />
      <Gear gear={stat_block.gear} />
      {stat_block.interaction_abilities ? (
        <div className='Monster__abilities'>
          {stat_block.interaction_abilities.map((ability, i) => {
            return (
              <Ability ability={ability} i={i} key={i}
                basePath={`/stat_block/interaction_abilities/${i}`} />
            )
          })}
        </div>
      ) : null}
      <hr />
      <Defense defense={stat_block.defense} />
      <hr />

      <Offense offense={stat_block.offense} />

      <Sections sections={data.sections} topLevel />

      <Family family={creature_type.family} />

      <SourceLines sources={data.sources} corpus={data.corpus} />

      {appliedTemplates && appliedTemplates.length > 0 ? (
        <>
          <hr />
          {appliedTemplates.map((t, i) => (
            <TemplateStatBlock template={t} key={t.name + i} />
          ))}
        </>
      ) : null}
    </div>
  )
}

export default CreatureStatBlockV1_3
