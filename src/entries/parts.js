import React from 'react'
import PropTypes from 'prop-types'
import Markdown from '../shared/Markdown'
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

Line.propTypes = { parts: PropTypes.array.isRequired, links: PropTypes.array }
Degrees.propTypes = { of: PropTypes.object }
