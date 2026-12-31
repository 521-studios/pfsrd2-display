import React from 'react'
import Modifiers from './Modifiers'

// What a rune was made for, which the name leaves out: runes[].choices, such as
// { damage_type: 'fire' }. A gear line's runes have ids and no names, so the key says which words
// in the name are theirs (521-engine RUNE_CHOICES); the name has them in the runes' order.
const ASKS = new Map([['damage_type', 'energy-(?:resistant|absorbing)'], ['creature_trait', 'bane']])

const wordsOf = (choice) => [choice].flat().filter((w) => typeof w === 'string' && w).join(' and ')

// "energy-resistant (fire) full plate". A choice whose words can't be told apart goes last.
export function nameWithChoices({ name, runes }) {
  if (typeof name !== 'string' || !Array.isArray(runes)) return name
  const chosen = new Map() // key -> its choices, in order
  for (const rune of runes) {
    if (typeof rune?.choices !== 'object') continue
    for (const [key, choice] of Object.entries(rune.choices || {})) {
      const said = `(${wordsOf(choice)})`
      if (said !== '()' && !name.includes(said)) chosen.set(key, [...(chosen.get(key) || []), said])
    }
  }
  let shown = name
  const last = []
  for (const [key, choices] of chosen) {
    const words = ASKS.has(key) && new RegExp(`(^|\\s)${ASKS.get(key)}(?=\\s|$)`, 'gi')
    if (words && name.match(words)?.length === choices.length) shown = shown.replace(words, (w) => `${w} ${choices.shift()}`)
    else last.push(...choices)
  }
  return [shown, ...last].join(' ')
}

const Item = (props) => {
  const { item, i, children } = props

  if (!item) { return null }

  return (
    <span className='Monster__item'>{nameWithChoices(item)}<Modifiers modifiers={item.modifiers} />{children}</span>
  )
}

export default Item
