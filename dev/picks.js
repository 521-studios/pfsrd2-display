// How a template's choice list behaves; Monster Lab's lists do the same (tj3pb).

// Exactly one is needed: radio buttons, as it can't be cleared.
export const onlyOne = ({ min, max } = {}) => min === 1 && max === 1

// The picks (option indices) after pressing option i. Where one is allowed, another takes its place;
// where exactly one is needed, it can't be cleared. A full list of several ignores a new one.
export function togglePick(picks, i, rule = {}) {
  const { max } = rule
  if (picks.has(i)) return onlyOne(rule) ? picks : new Set([...picks].filter((p) => p !== i))
  if (max === 1) return new Set([i])
  return max && picks.size >= max ? picks : new Set([...picks, i])
}

export function howMany({ min = 0, max, options = [] } = {}) {
  if (!max) return min ? `choose at least ${min}` : ''
  if (min === max) return `choose ${min}`
  if (min) return `choose ${min} to ${max}`
  if (max > 1 && max === options.length) return 'choose any number, or none'
  if (max > 1) return `choose up to ${max}, or none`
  return options.length === 1 ? 'optional' : 'choose 1, or none'
}

// Several are allowed and that many are picked, so the rest are off.
export const isFull = (picks, { max, options = [] } = {}) => max > 1 && picks.size >= max && max < options.length

// The options in use (indices): the answer's, or while there's none the default, which the rules API applies (s91x5).
export function pickedOptions({ options = [] } = {}, answer) {
  if (answer) return new Set(answer.option_indices)
  const i = options.findIndex((o) => o.default)
  return new Set(i < 0 ? [] : [i])
}

// A template's answers with one selection's changed: in the template's order, empty ones dropped.
const isAnswered = (a) => a.option_indices?.length || a.spell_swaps?.length || a.skill || a.effects?.length
export const withAnswer = (selections, answers, id, change) => selections
  .map((sel) => ({ id: sel.id, ...answers.find((a) => a.id === sel.id), ...(sel.id === id && change) }))
  .filter(isAnswered)

// An option with no name of its own has that of the first thing it adds.
const ownName = (o) => o.name || o.names?.join(', ') || o.item?.name || (o.effects || []).map(ownName).find(Boolean)
export const optionName = (o, i) => ownName(o) || `Option ${i + 1}`

// The abilities an option adds that have words to read. One with no words has those of the rule it names.
const said = (a) => a.text || a.effect || a.trigger
export const readable = (option) => (option.effects || [])
  .map((e) => e.item)
  .filter((a) => a?.subtype === 'ability')
  .map((a) => (said(a) ? a : { ...a.universal_monster_ability, ...a }))
  .filter(said)
