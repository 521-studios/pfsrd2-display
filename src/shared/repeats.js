// kmlf: a template applied twice adds the same entry twice ("+2 Elite, +2 Elite").
// Runs of identical entries read once, a leading signed number summed, with the
// count after: "+4 Elite (×2)". Returns [{ item, index, count }], index = the
// run's first entry (its highlight path).
export function mergeRepeats(items, keyOf = (x) => JSON.stringify(x)) {
  const out = []
  items.forEach((item, index) => {
    const last = out[out.length - 1]
    if (last && keyOf(last.item) === keyOf(item)) last.count += 1
    else out.push({ item, index, count: 1 })
  })
  return out
}

// "+2" ×2 -> "+4"; "+4 damage (Elite)" ×2 -> "+8 damage (Elite)". No leading
// signed number: unchanged.
export function sumSigned(text, count) {
  if (count < 2 || typeof text !== 'string') return text
  const m = text.match(/^([+\-−–])(\d+)(.*)$/s)
  if (!m) return text
  const n = Number(m[2]) * count * (m[1] === '+' ? 1 : -1)
  return `${n < 0 ? '−' : '+'}${Math.abs(n)}${m[3]}`
}

export const times = (count) => (count > 1 ? ` (×${count})` : '')

// Design (#91): after a summed number the count goes in with the template name, so
// "+4 (Elite ×2)" can't read as +4 applied twice. Spell note: "+4 damage (Elite,
// limited use)" ×2 -> "+8 damage (Elite ×2, limited use)". No leading signed number:
// the count follows the text, "(×2)".
export function noteWithCount(text, count) {
  const summed = sumSigned(text, count)
  if (count < 2 || summed === text) return `${text}${times(count)}`
  return /\(([^,)]*)/.test(summed) ? summed.replace(/\(([^,)]*)/, `($1 ×${count}`) : `${summed}${times(count)}`
}

// A sign never sits alone at a line end ("takes a –" / "1 status penalty"):
// a word joiner after a minus or dash that starts a number.
export const joinSigns = (html) => html.replace(/(^|[\s(>])([−–-])(?=\d)/g, '$1$2\u2060')
