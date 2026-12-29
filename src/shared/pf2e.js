// Numeric accessors over pfsrd2 entry shapes — the values the display components
// render as strings but downstream consumers (treasure summing, encounter
// budgeting) need as numbers. Kept here in the library because reading the
// entry JSON is the library's job; the app supplies the entries.

// The books' names for the data's save_type.
export const SAVE_NAMES = { Fort: 'Fortitude', Ref: 'Reflex', Will: 'Will' }

// PF2e coin exchange: 1 gp = 10 sp = 100 cp; 1 pp = 10 gp = 100 sp = 1000 cp.
// (https://2e.aonprd.com/Rules.aspx?ID=2144)
export const COIN_TO_CP = { cp: 1, sp: 10, gp: 100, pp: 1000 }

// resolveVariant picks a variant by INDEX (number, matching ItemCard's `variant`
// prop) or by NAME (string, matching an encounter TreasureLine.variant). Returns
// undefined for no/out-of-range selector so callers fall back to the base entry.
function resolveVariant(variants, selector) {
  if (typeof selector === 'number') return selector >= 0 && selector < variants.length ? variants[selector] : undefined
  if (typeof selector === 'string' && selector) return variants.find((v) => v && v.name === selector)
  return undefined
}

// itemPrice returns the effective price OBJECT ({ value, currency, text }) for an
// item, honoring a chosen variant (by index or name); the base price when none
// is chosen/found, or null when neither carries one. Keeps `text` so display
// callers still show "Varies" (text "-", value null) — use itemPriceCp when you
// need a summable number.
export function itemPrice(entry, variant) {
  const sb = (entry && entry.stat_block) || entry || {}
  const variants = Array.isArray(sb.variants) ? sb.variants : []
  const chosen = resolveVariant(variants, variant)
  return (chosen && chosen.price) || sb.price || null
}

// priceText is a price as the books print it, its note in parentheses: "1 sp (price
// for 10)", "5 sp (50 ft.)". A note of "varies" replaces the text, which is then only
// "-" or "0". Notes cut short in the data ("(200 gp when nonmagical", "+", "+ per
// pound", "-5 gp, see text") are left out. '' when there is no text to print.
export function priceText(price) {
  if (!price || !price.text) return ''
  const notes = (price.modifiers || []).map((m) => (m && m.name) || '').filter((n) => n && !/^([(-]|\+\s*(per\b|$))/.test(n))
  if (notes.some((n) => n.toLowerCase() === 'varies')) return 'Varies'
  return notes.length ? `${price.text} (${notes.join('; ')})` : price.text
}

// priceToCp converts a price object to integer copper, or null when it can't be
// valued: no FIXED price (missing, or value null/undefined — e.g. "Varies"), or
// an unknown/missing currency. Returning null rather than guessing gp keeps a
// bad-data price from silently entering a treasure sum 10–100× off.
export function priceToCp(price) {
  if (!price || price.value === null || price.value === undefined) return null
  const mult = COIN_TO_CP[price.currency]
  if (mult === undefined) return null // unknown/missing currency — flag, don't guess
  return Math.round(price.value * mult)
}

// packSize is how many pieces an item's (variant's) price buys: 10 for arrows, whose
// price is modified 'price for 10', else 1. A magazine's 'price for 5 bolts' is one
// magazine, so only a bare number counts.
export function packSize(entry, variant) {
  const price = itemPrice(entry, variant)
  for (const m of (price && price.modifiers) || []) {
    const n = Number(/^price for (\d+)$/.exec((m && m.name) || '')?.[1])
    if (n > 0) return n
  }
  return 1
}

// itemPriceCp is the summable copper value of ONE piece of an item (or its variant).
// Not always whole: a sling bullet is 0.1 cp, so round after multiplying by the
// quantity, never before. It is null when it can't be valued. A requested variant (non-empty name, or a >=0
// index) that doesn't resolve — e.g. a saved TreasureLine.variant renamed or
// removed in the data — returns null rather than silently repricing to the base
// item (a wrong sum); "no variant requested" (-1 / '' / undefined) still means
// the base price.
export function itemPriceCp(entry, variant) {
  if (variantRequested(variant)) {
    const sb = (entry && entry.stat_block) || entry || {}
    const variants = Array.isArray(sb.variants) ? sb.variants : []
    if (!resolveVariant(variants, variant)) return null
  }
  const cp = priceToCp(itemPrice(entry, variant))
  return cp === null ? null : cp / packSize(entry, variant)
}

// variantRequested separates "the caller asked for a specific variant" (a
// non-empty name or a non-negative index) from "no variant / base" (-1, '',
// undefined) — so only a genuinely-unresolvable request flags in itemPriceCp.
function variantRequested(variant) {
  return (typeof variant === 'number' && variant >= 0) || (typeof variant === 'string' && variant !== '')
}

// coinsToCp normalizes a coin bag { cp, sp, gp, pp } to integer copper.
export function coinsToCp(coins) {
  const c = coins || {}
  return (c.cp || 0) * COIN_TO_CP.cp + (c.sp || 0) * COIN_TO_CP.sp + (c.gp || 0) * COIN_TO_CP.gp + (c.pp || 0) * COIN_TO_CP.pp
}

// formatGp renders a copper amount as a gp string, e.g. 106500 -> "1,065 gp";
// sub-gp values keep up to two decimals (150 cp -> "1.5 gp"). null for null in.
export function formatGp(cp) {
  if (cp === null || cp === undefined) return null
  const gp = cp / COIN_TO_CP.gp
  const s = Number.isInteger(gp)
    ? gp.toLocaleString('en-US')
    : gp.toLocaleString('en-US', { maximumFractionDigits: 2 })
  return `${s} gp`
}

// creatureLevel reads a creature/NPC's numeric level from
// stat_block.creature_type.level. (Not stat_block.level — that key is absent for
// creatures, so never level-check against it.) null when absent/non-numeric.
export function creatureLevel(entry) {
  const sb = (entry && entry.stat_block) || entry || {}
  const lvl = sb.creature_type && sb.creature_type.level
  return typeof lvl === 'number' ? lvl : null
}
