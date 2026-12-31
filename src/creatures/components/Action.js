import React from 'react'
import PropTypes from 'prop-types'

const Action = props => {
  const { name, tight = false } = props
  const space = tight ? '' : ' '

  let symbols = {
    'Free Action': 'F',
    'One Action': 'A',
    'Single Action': 'A',
    'Two Actions': 'D',
    'Three Actions': 'T',
    'Reaction': 'R',
    'One Action or more': 'A+',
    'Reaction or One Action': 'R/A',
  }
  // A cast range prints as the books do, "◆ to ◆◆◆": a glyph, a word in the body
  // font, a glyph. The word stays out of the action font, whose lowercase letters
  // are glyphs too (7p7s, design review).
  const ranges = {
    'Two to Three Actions': ['D', 'to', 'T'],
    'One to Three Actions': ['A', 'to', 'T'],
    'One or Two Actions': ['A', 'or', 'D'],
    'Free Action or Single Action': ['F', 'or', 'A'],
    'Two or Three Actions': ['D', 'or', 'T'],
  }
  const range = ranges[name]
  if (range) {
    return (
      <span role="img" aria-label={name} title={name} style={{ whiteSpace: 'nowrap' }}>
        <span className="Monster__actionIcon">{range[0]}</span>
        {` ${range[1]} `}
        <span className="Monster__actionIcon">{range[2]}</span>{space}
      </span>
    )
  }
  let text = symbols[name]

  return (
    <span
      className="Monster__actionIcon"
      role="img"
      aria-label={name}
      title={name}>{text}{space}</span>
  )
}

Action.propTypes = {
  name: PropTypes.string, // 'One Action', 'Two to Three Actions', …
  tight: PropTypes.bool, // no space after it: punctuation may follow
}

export default Action
