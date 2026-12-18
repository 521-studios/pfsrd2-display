import React from 'react'

const Action = props => {
  const { name } = props

  let symbols = {
    'Free Action': 'F',
    'One Action': 'A',
    'Single Action': 'A',
    'Two Actions': 'D',
    'Three Actions': 'T',
    'Reaction': 'R',
    'One Action or more': 'A+',
    'Reaction or One Action': 'R/A',
    'Two to Three Actions': 'D+',
    // 7p7s: spell cast ranges. The font only has glyphs for A D F R T (and 1-5), so
    // the dash and slash fall back to the body font, as '/' and '+' do above.
    'One to Three Actions': 'A–T',
    'One or Two Actions': 'A/D',
    'Two or Three Actions': 'D/T',
  }
  let text = symbols[name]

  return (
    <span
      className="Monster__actionIcon"
      title={name}>{text} </span>
  )
}

export default Action
