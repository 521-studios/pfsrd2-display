// kmlf: a template applied twice adds the same entry twice ("+2 Elite, +2 Elite").
// Runs of identical entries read once, a leading signed number summed, with the
// count after. Returns [{ item, index, count }], index = the run's LAST entry (its
// highlight path): a template appends, so a book entry identical to a template-added
// one still shows the template's highlight.
export function mergeRepeats(items, keyOf = (x) => JSON.stringify(x)) {
  const out = []
  items.forEach((item, index) => {
    const last = out[out.length - 1]
    if (last && keyOf(last.item) === keyOf(item)) Object.assign(last, { index, count: last.count + 1 })
    else out.push({ item, index, count: 1 })
  })
  return out
}

// "+2" ×2 -> "+4"; "+4 damage (Elite)" ×2 -> "+8 damage (Elite)". Only a whole
// signed number ("+1d6+2" and "+1.5" are left alone).
export function sumSigned(text, count) {
  if (count < 2 || typeof text !== 'string') return text
  const m = text.match(/^([+\-−–])(\d+)((?:\s.*)?)$/s)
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

// A sign never sits alone at a line end ("takes a –" / "1 status penalty"): a signed
// number in text (never in a tag or <code>) goes in a nowrap span, so copied text is
// unchanged.
export function joinSigns(html) {
  let inCode = 0
  return html.split(/(<[^>]*>)/).map((part) => {
    if (part.startsWith('<')) {
      if (/^<code\b/i.test(part)) inCode++
      else if (/^<\/code>/i.test(part)) inCode = Math.max(0, inCode - 1)
      return part
    }
    return inCode ? part : part.replace(/(^|[\s(])([−–-]\d+)/g, '$1<span class="Markdown__signed">$2</span>')
  }).join('')
}
