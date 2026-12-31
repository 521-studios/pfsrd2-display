export function capitalize(string) {
  if (!string) return ''
  return string.charAt(0).toUpperCase() + string.slice(1)
}

export function comma(i, list, commaStr = ', ') {
  if (!list) return ''
  if (i < list.length - 1) return commaStr
  return ''
}

// ak57: an inline trait list reads as the books print it, in lower case ("agile,
// deadly d10"). Only the name: a value such as versatile's "P" keeps its case.
export function inlineTraits(traits) {
  return traits.map((t) => (t.value ? `${t.name.toLowerCase()} ${t.value}` : t.name.toLowerCase())).join(', ')
}

export function decoratedNumber(value) {
  return value >= 0 ? `+${value}` : `${value}`
}

// One part of a damage line: "1d6 persistent bleed".
export function damageText(d) {
  return [d.formula, d.persistent ? 'persistent' : null, d.damage_type, d.notes].filter(Boolean).join(' ')
}
