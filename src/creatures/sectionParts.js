// The bold labels an ability line prints itself.
const LABELS = /\*\*(area|cost|critical failure|critical success|damage|effect|failure|frequency|maximum duration|onset|prerequisites?|range|requirements?|saving throw|special|success|trigger):?\*\*/gi

// A number keeps its sign: -2 isn't +2.
const words = (s) => s.toLowerCase().replace(/\]\([^)]*\)/g, '] ').replace(/[−–]/g, '-').match(/(?<![\p{L}\p{N}])[+-](?=\d)[\p{L}\p{N}]+|[\p{L}\p{N}]+/gu) || []

// Every string and number the ability itself prints.
const UNPRINTED = ['universal_monster_ability', 'links', 'link', 'type', 'subtype', 'ability_type', 'ability_category', 'action_type',
  'degree_effects', 'checks', 'rupture', 'restricted_to', 'target_size']
const strings = (v) => {
  if (typeof v === 'string' || typeof v === 'number') return [String(v)]
  if (!v || typeof v !== 'object') return []
  return Object.entries(v).flatMap(([k, x]) => (
    UNPRINTED.includes(k) ? [] : k === 'traits' && Array.isArray(x) ? x.flatMap((t) => strings(t?.name)) : strings(x)))
}

// Where the text prints the ability, at its bold name. -1 if it only mentions it, or not at all.
// A Strike's own line puts the damage before the attack, so its text stays.
const startOf = ({ name }, text) => {
  if (name === 'Melee' || name === 'Ranged') return -1
  const at = [`**${name}**`, `**${name}:**`].map((s) => text.indexOf(s)).filter((i) => i >= 0)
  return at.length > 0 ? Math.min(...at) : -1
}

// How much of the text from start on the ability's own line says too, in whole lines.
const lengthOf = (ability, text) => {
  const left = new Map()
  for (const w of strings(ability).flatMap(words)) left.set(w, (left.get(w) || 0) + 1)
  let length = 0
  for (const line of text.match(/[^\n]*\n|[^\n]+$/g) || []) {
    const said = words(line.replace(LABELS, ' '))
    for (const w of said) left.set(w, (left.get(w) || 0) - 1)
    if (said.some((w) => left.get(w) < 0)) break
    length += line.length
  }
  return length
}

// The parser lifts abilities out of a section but leaves them printed in its text. Splits
// the section into its text and its abilities, in the book's order, each said once. Where
// the text says more than the ability does, it stays: twice is better than lost.
export const sectionParts = (section) => {
  const abilities = Array.isArray(section.abilities) ? section.abilities : []
  if (!section.text) return abilities.map((ability) => ({ ability }))
  const found = abilities.map((ability) => ({ ability, start: startOf(ability, section.text) }))
  const printed = found.filter((f) => f.start >= 0).sort((a, b) => a.start - b.start)
  const parts = []
  let from = 0
  printed.forEach(({ ability, start }, i) => {
    const length = lengthOf(ability, section.text.slice(start, printed[i + 1]?.start))
    if (length === 0) return
    parts.push({ text: section.text.slice(from, start).replace(/(^|\n) *[*-] $/, '$1') }, { ability }) // not its list bullet
    from = start + length
  })
  parts.push({ text: section.text.slice(from) })
  const drawn = new Set(parts.map((p) => p.ability))
  return [...parts.filter((p) => p.ability || p.text.trim()), ...abilities.filter((a) => !drawn.has(a)).map((ability) => ({ ability }))]
}
