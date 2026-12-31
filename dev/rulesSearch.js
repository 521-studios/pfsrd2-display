// What the general rules search asks for and says (rkqgy): the type buttons, the API request,
// a row's words, and the address. No React and no fetch, so it's tested by itself.
// The build spec is 521-Design's; the API is 521-architect's rules-search.md.
import { levelText } from '../src/search/TypeAhead.js'

// The buttons, in order. Each entry type is on one of them.
export const GROUPS = [
  ['Creatures', ['monsters', 'npcs'], 'monsters and NPCs'],
  ['Items', ['equipment', 'weapons', 'armor', 'shields', 'siege_weapons', 'vehicles', 'weapon_groups', 'armor_groups'], 'gear, weapons, armor'],
  ['Spells', ['spells', 'rituals'], 'and rituals'],
  ['Feats', ['feats']],
  ['Actions', ['actions', 'monster_abilities'], 'and monster abilities'],
  ['Conditions', ['conditions']],
  ['Hazards', ['hazards', 'weatherhazards']],
  ['Afflictions', ['curses', 'diseases'], 'curses and diseases'],
  ['Traits', ['traits']],
  ['Skills', ['skills']],
  ['Characters', ['ancestries', 'heritages', 'backgrounds', 'classes', 'archetypes', 'subclasses', 'animal_companions', 'companion_advancements'], 'ancestries, classes, backgrounds'],
  ['Deities', ['deities', 'deity_categories', 'domains'], 'and domains'],
  ['Templates and families', ['monster_templates', 'monster_families'], 'for monsters'],
  ['World', ['languages', 'planes'], 'languages and planes'],
].map(([name, types, about]) => ({ name, types, about }))

const NOT_SEARCHED = new Set(['license', 'sources', 'blog_images'])

// A type the API has that no button does goes in World, so its entries can still be found.
export function groupsWith(apiTypes = []) {
  const known = new Set(GROUPS.flatMap((g) => g.types))
  const extra = apiTypes.filter((t) => !known.has(t) && !NOT_SEARCHED.has(t))
  return extra.length ? GROUPS.map((g) => (g.name === 'World' ? { ...g, types: [...g.types, ...extra] } : g)) : GROUPS
}

const LABELS = {
  monsters: 'Creature', npcs: 'Creature', equipment: 'Item', armor: 'Armor', armor_groups: 'Armor Group', spells: 'Spell',
  weatherhazards: 'Hazard', ancestries: 'Ancestry', classes: 'Class', subclasses: 'Subclass', deities: 'Deity',
  deity_categories: 'Deity Category', monster_abilities: 'Monster Ability', monster_templates: 'Template', monster_families: 'Family',
}
const capital = (s) => s.replace(/(^|\s)\w/g, (c) => c.toUpperCase())
const label = (r) => {
  if (r.type === 'spells') return r.traits?.includes('Cantrip') ? 'Cantrip' : r.spell_type === 'focus' ? 'Focus' : 'Spell'
  if (r.type === 'companion_advancements') return r.kind === 'specialization' ? 'Companion Specialization' : 'Advanced Companion'
  return LABELS[r.type] || capital(String(r.type || '').replace(/_/g, ' ').replace(/s$/, ''))
}
// "Feat 1", "Creature –1", "Item 4–19": as the books write it.
export const kindAndLevel = (r) => [label(r), levelText(r).replace(/^-/, '\u2212')].filter(Boolean).join(' ')

export const CREATURES = new Set(['monsters', 'npcs'])
export const ITEMS = new Set(['equipment', 'weapons', 'armor', 'shields']) // the ones ItemCard draws

// The API's row with its attributes beside its name.
export const flat = ({ alternates, attrs, ...r }) => ({ ...attrs, ...r, ...(alternates && { alternates: alternates.map(flat) }) })

export const EMPTY = { q: '', types: [], levelMin: '', levelMax: '', traits: [], category: '', subcategory: '', tradition: '', lab: false }
const only = (s, name) => s.types.length === 1 && s.types[0] === name
export const onlyItems = (s) => only(s, 'Items')
export const onlySpells = (s) => only(s, 'Spells')

// Item and spell filters go when another type is pressed.
export const settle = (s) => ({
  ...s,
  ...(onlyItems(s) ? {} : { category: '', subcategory: '' }),
  ...(onlySpells(s) ? {} : { tradition: '' }),
})

// Why these levels can't be searched, or ''. The API refuses "1.5".
export const levelProblem = ({ levelMin, levelMax }) =>
  [levelMin, levelMax].some((n) => !/^(-?\d+)?$/.test(n)) ? 'Levels are whole numbers.'
    : levelMin !== '' && levelMax !== '' && Number(levelMin) > Number(levelMax) ? 'The lowest level is above the highest.'
    : ''
// Pressed, or let go. In the buttons' order, as the address reads them back.
export const pressType = (types, name) => GROUPS.map((g) => g.name).filter((n) => types.includes(n) !== (n === name))
export const hasFilters = (s) => !!(s.traits.length || s.levelMin !== '' || s.levelMax !== '' || s.category || s.tradition)
export const countFilters = (s) => s.traits.length + [s.levelMin !== '' || s.levelMax !== '', s.category, s.tradition].filter(Boolean).length

// The requests for a search: the list, with a count for each button, and, while an item or a
// spell filter is on, the other buttons' counts without it. A button's number is how many
// results pressing it would list, and pressing it drops that filter.
export function requests(groups, s, { limit, offset, counts }) {
  const pressed = groups.filter((g) => s.types.includes(g.name))
  const base = () => {
    const p = new URLSearchParams({ pairs: 'true' })
    if (s.q.trim()) p.set('q', s.q.trim())
    if (s.traits.length) p.set('traits', s.traits.join(','))
    if (s.levelMin !== '') p.set('level_min', s.levelMin)
    if (s.levelMax !== '') p.set('level_max', s.levelMax)
    return p
  }
  const add = (p, key, values) => values.forEach((v) => p.append(key, v))
  const own = { category: s.category, subcategory: s.subcategory, tradition: s.tradition }
  const narrowed = Object.values(own).some(Boolean)
  const list = base()
  add(list, 'type', (pressed.length ? pressed : groups).flatMap((g) => g.types))
  for (const [k, v] of Object.entries(own)) if (v) list.set(k, v)
  list.set('limit', limit)
  if (offset) list.set('offset', offset)
  if (!counts) return [list]
  add(list, 'counts', (narrowed ? pressed : groups).map((g) => g.types.join(',')))
  if (!narrowed) return [list]
  const others = groups.filter((g) => !pressed.includes(g))
  const rest = base()
  add(rest, 'type', others.flatMap((g) => g.types))
  add(rest, 'counts', others.map((g) => g.types.join(',')))
  rest.set('limit', 1)
  return [list, rest]
}

export const countOf = (counts, group) => counts?.[group.types.join(',')]

// --- The address ---
// q, type (a button's name), min, max, trait, category, subcategory, tradition; then the open
// entry: `creature` (with v and stack, as links always had) or `entry`. mode=lab is Monster Lab.
export const MAX_WORDS = 200 // the API refuses more
const TRADITIONS = ['arcane', 'divine', 'occult', 'primal']
export const readAddress = (search, groups = GROUPS) => {
  const p = new URLSearchParams(search)
  const number = (k) => (/^-?\d{1,3}$/.test(p.get(k) || '') ? p.get(k) : '')
  const asked = p.getAll('type').map((t) => t.toLowerCase())
  const lab = p.get('mode') === 'lab'
  return {
    ...settle({
      q: (p.get('q') || '').slice(0, MAX_WORDS),
      types: lab ? [] : groups.map((g) => g.name).filter((n) => asked.includes(n.toLowerCase())),
      levelMin: number('min'),
      levelMax: number('max'),
      traits: [...new Set(p.getAll('trait').filter(Boolean))],
      category: p.get('category') || '',
      subcategory: p.get('category') ? p.get('subcategory') || '' : '',
      tradition: TRADITIONS.includes(p.get('tradition')) ? p.get('tradition') : '',
      lab,
    }),
    open: p.get('creature') || p.get('entry') || null,
  }
}

// `search` with the page's own keys as given. What the open creature keeps there stays.
export function writeAddress(search, s) {
  const p = new URLSearchParams(search)
  const set = { q: s.q.trim(), type: s.types, min: s.levelMin, max: s.levelMax, trait: s.traits, category: s.category, subcategory: s.subcategory, tradition: s.tradition, mode: s.lab ? 'lab' : '' }
  for (const [k, v] of Object.entries(set)) {
    p.delete(k)
    for (const x of [v].flat()) if (x) p.append(k, x)
  }
  return p.size ? `?${p}` : ''
}

// `search` with another entry open, or none.
export function openInAddress(search, id, creature) {
  const p = new URLSearchParams(search)
  for (const k of ['creature', 'v', 'stack', 'entry']) p.delete(k)
  if (id) p.set(creature ? 'creature' : 'entry', id)
  return p.size ? `?${p}` : ''
}

// Where an entry is fetched. A link in the rules text has only its kind and AoN id: "Feats:12".
export const entryPath = (id) => {
  const link = /^([A-Za-z]+):(\d+)$/.exec(id)
  return link ? `/entries/by-aonid/${link[1]}/${link[2]}` : `/entries/${encodeURIComponent(id)}`
}

// The entry in an answer that may list several: an old creature link's game_id is shared with a
// spell or language now and then (quck.6.5), and a few feats share an AoN id.
// ponytail: the first of those feats; the link's name would tell them apart.
export function entryIn(data) {
  const all = data.entry ? [data.entry] : (data.matches || data.candidates || []).map((m) => m.entry || m)
  return all.find((e) => CREATURES.has(e.type)) || all[0] || null
}
