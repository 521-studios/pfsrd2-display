import React from 'react'
import PropTypes from 'prop-types'
import Markdown from '../shared/Markdown'
import { capitalize } from '../shared/utils'
import RuleHost from '../shared/RuleHost'

// Shared pieces of the rules cards (ConditionCard, SpellCard, SkillCard): the
// book's labelled lines and degree-of-success block, in the Monster__ classes.

// One labelled line. parts is [[label, content], ...]; empty contents drop out and
// the rest join with "; " on one line, as the book prints "Range 30 feet; Targets 1 creature".
export function Line({ parts, links }) {
  const shown = parts.filter(([, content]) => content)
  if (shown.length === 0) return null
  return (
    <div className="Monster__entry-line">
      <RuleHost>{shown.map(([label, content], i) => (
        <React.Fragment key={i}>
          {i > 0 ? '; ' : null}
          <strong className="Monster__ability-label">{label}</strong>{' '}
          {typeof content === 'string' ? <Markdown text={content} links={links} /> : content}
        </React.Fragment>
      ))}</RuleHost>
    </div>
  )
}

// The entry's own text, in paragraphs.
export const Prose = ({ of }) => (of?.text ? <RuleHost><Markdown text={of.text} links={of.links} block /></RuleHost> : null)

// A title inside a card, over the lines that follow it.
export const Heading = ({ children }) => (
  <div className="Monster__entry-line Monster__entry-heading" role="heading" aria-level={3}><strong className="Monster__ability-name">{children}</strong></div>
)

const DEGREES = [
  ['critical_success', 'Critical Success'],
  ['success', 'Success'],
  ['failure', 'Failure'],
  ['critical_failure', 'Critical Failure'],
]

// Critical Success / Success / Failure / Critical Failure, in book order.
export function Degrees({ of }) {
  if (!of) return null
  return DEGREES.filter(([k]) => of[k]).map(([k, label]) => (
    <div className="Monster__ability_success" key={k}>
      <RuleHost><strong className="Monster__ability-label">{label}</strong> <Markdown text={of[k]} links={of.links} /></RuleHost>
    </div>
  ))
}

// "Heightened (+1) The damage increases by 2d6.", a line for each step.
export function Heightened({ of }) {
  return (of.heightened || []).map((h, i) => (
    <React.Fragment key={i}>
      <Line parts={[[heightenedLabel(h), h.text]]} links={h.links} />
      <Degrees of={h} />
    </React.Fragment>
  ))
}

// "Heightened (+1)" or "Heightened (5th)"; an amp's is "Amp Heightened (+1)".
function heightenedLabel(h) {
  const step = h.increment != null ? `+${h.increment}` : ordinal(h.level)
  return `${h.amp ? 'Amp ' : ''}Heightened (${step})`
}

export function ordinal(n) {
  const v = n % 100
  const suffix = v >= 11 && v <= 13 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'
  return `${n}${suffix}`
}

const PROFICIENCIES = ['untrained', 'trained', 'expert', 'master', 'legendary']

// "Untrained ladder, steep slope; Trained rigging, rope; ..." in proficiency order.
export function sampleTasks(tasks) {
  if (!tasks || tasks.length === 0) return null
  return PROFICIENCIES
    .map((p) => [p, tasks.filter((t) => t.proficiency === p).map((t) => t.name)])
    .filter(([, names]) => names.length > 0)
    .map(([p, names]) => `**${capitalize(p)}** ${names.join(', ')}`)
    .join('; ')
}

Prose.propTypes = { of: PropTypes.object }
Heading.propTypes = { children: PropTypes.node }
Line.propTypes = { parts: PropTypes.array.isRequired, links: PropTypes.array }
Degrees.propTypes = { of: PropTypes.object }
Heightened.propTypes = { of: PropTypes.object.isRequired }
