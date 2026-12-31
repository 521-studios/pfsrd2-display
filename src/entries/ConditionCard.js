import React from 'react'
import PropTypes from 'prop-types'
import Markdown from '../shared/Markdown'
import RuleHost from '../shared/RuleHost'
import SourceLines from '../shared/SourceLines'
import Sections from '../creatures/components/Sections'
import { EditionMark } from '../context/EntryLinks'
import { DisplayProvider, useCardDisplay } from '../context/DisplayContext'

// Renders a condition (game-obj Conditions, schema 1.0): name, its rules text, and
// any rules sections (persistent damage's "Persistent Damage Rules").
export default function ConditionCard({ data }) {
  const display = useCardDisplay(data?.name)
  if (!data) return null
  const label = data.subtype === 'kingdom' ? 'Kingdom Condition' : 'Condition'
  return (
    <DisplayProvider value={display}>
      <div className="Monster" data-testid="condition-card">
        <div className="Monster__header">
          <div className="Monster__name">{data.name}</div>
          <div className="Monster__level">{label}<EditionMark data={data} /></div>
        </div>
        <hr />
        <RuleHost><Markdown text={data.text} links={data.links} block /></RuleHost>
        <Sections sections={data.sections} />
        <SourceLines sources={data.sources} />
      </div>
    </DisplayProvider>
  )
}

ConditionCard.propTypes = { data: PropTypes.object }
