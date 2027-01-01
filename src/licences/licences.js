// What the licences on entries say (521-architect docs/architecture/module-sharing.md, section 11). Every published
// entry carries its `license`, and so does a creature made in Monster Lab. Encounter Builder's licences page reads
// these too.
const ORC = 'ORC Notice'
const OGL = 'OPEN GAME LICENSE Version 1.0a'

const isOrc = (l) => l.name === ORC || l.license === 'Open RPG Creative license'
export const isOgl = (l) => l.name === OGL || l.license === OGL
const part = (l, name) => l.sections?.find((s) => s.name === name)?.sections || []
const line = ({ name = '', text }) => {
  const t = (text || '').trim()
  return name && !t.toLowerCase().includes(name.toLowerCase()) ? `${name} ${t}`.trim() : t
}
const FIXED = ['Attribution', 'Attributing us', 'Reserved Material', 'Expressly Designated Licensed Material']

const isBook = (s) => !FIXED.includes(s.name) && !isOrc(s) && !isOgl(s) && !s.sections
// A Monster Lab creature under both says what of it is under which.
const MIXED = 'What is under which licence'

// The pieces inside an entry or record that say which books they're from and have words of their own:
// [{ name, orc, old, books }]. One can be marked `licensed_under`, and then that decides (4qayb): under the ORC, or
// old (the OGL), whatever its books say. With no mark nothing is stated, and its edition and books tell.
const WORDS = ['text', 'effect', 'trigger', 'requirement', 'description', 'disable', 'routine', 'craft_requirements']
// Our own placeholder text names us as its source. We aren't a book, and our credit is in every licence already.
const OURS = 'Masterwork Tools'
function sourced(entry) {
  const found = []
  const walk = (v, key) => {
    if (!v || typeof v !== 'object' || key === 'license' || key === 'other_licenses') return
    const mark = v.licensed_under
    if (v !== entry && (mark === 'OGL' || mark === 'ORC' || (v.sources?.some((s) => s.name !== OURS) && WORDS.some((w) => v[w])))) {
      found.push({ name: v.name || 'text', orc: mark === 'ORC', old: mark === 'OGL' || (mark !== 'ORC' && v.edition === 'legacy'), books: (v.sources || []).map((s) => s.name).filter((b) => b && b !== OURS) })
    }
    for (const [k, x] of Object.entries(v)) walk(x, k)
  }
  walk(entry)
  return found
}

// The ones under the OGL, whatever the entry's licence says: marked so or legacy, or only in OGL books, as
// Reactive Strike (Rage of Elements) is though it's marked remastered. One ORC book makes it the newer printing.
const olderText = (entry, books) => sourced(entry).filter((t) => t.old || (!t.orc && t.books.length > 0 && t.books.every((b) => books[b]?.ogl)))

// A book's credit line in a licence, wherever in it the book is listed; '' if it isn't.
export const bookLine = (l, book) => (l?.sections || []).reduce((was, s) => was || (s.name === book && !s.sections ? line(s) : bookLine(s, book)), '')

// The same in all of a piece's licences: its own, and those beside it for what came from elsewhere (4qayb).
const lineOf = ({ license, entry }, book) => bookLine({ sections: [license, ...(entry?.other_licenses || [])].filter(Boolean) }, book)

// The books the entry itself is from that its licences don't credit: every Feybound creature's notice lists no book.
const uncredited = (p) => (licenceOf(p) ? (p.entry?.sources || []).map((s) => s.name).filter((b) => b && b !== OURS && !lineOf(p, b)) : [])

// The books whose own record we need: for a credit line the piece's licence doesn't have, or to tell if it's under the OGL.
export const booksToRead = (pieces) => [...new Set(pieces.flatMap((p) => [...uncredited(p),
  ...sourced(p.entry).filter((t) => !t.orc).flatMap((t) => t.books.filter((b) => !t.old || !lineOf(p, b)))]))].sort()

// Of those, the ones with no record, or with no credit line where one is due.
export const unreadBooks = (pieces, books) => {
  const due = new Set(pieces.flatMap((p) => [...uncredited(p), ...olderText(p.entry, books).flatMap((t) => t.books).filter((b) => !lineOf(p, b))]))
  return booksToRead(pieces).filter((b) => !books[b] || (due.has(b) && !books[b].line))
}

const label = (t) => (t.books.length ? `${t.name} (${t.books.join(', ')})` : t.name)

// pieces: [{ name, license, entry }], entry the whole record. books: { name: { line, ogl } } for booksToRead.
// Answers { orc: [credit lines], ogl: [{ name, lines, except: [what in it is under the ORC] }], older: { pieces: ['Ghoul: Medium (Core Rulebook)'],
// names: ['Ghoul'], lines }, the ORC entries with text from older books in them (OGL too), none: [names of
// the pieces that carry no licence we know] }. A creature mixed of both is in both.
export function gatherLicences(pieces, books = {}) {
  const lines = new Set(), none = new Set()
  const oldLines = new Map() // by its plain words: a licence has the line in bold, a book's record without
  const ogl = new Map(), older = new Map(), except = new Map()
  const into = (map, name, values) => map.set(name, new Set([...(map.get(name) || []), ...values]))
  for (const piece of pieces) {
    const { name, license, entry } = piece
    let known = false
    const listed = [] // books beside the ORC notice's four parts (Bestiary, Core Rulebook): never ORC material
    const read = (l, beside) => {
      // Some OGL entries have the ORC's parts in them too, for the ORC books they credit.
      for (const s of [...part(l, 'Attribution'), ...part(l, 'Attributing us')]) lines.add(line(s))
      if (isOrc(l)) {
        known = true
        listed.push(...(l.sections || []).filter(isBook))
      } else if (isOgl(l)) {
        known = true
        // Beside the record's own licence it covers only the older text in it, so the whole isn't called OGL.
        if (beside) listed.push(...(l.sections || []).filter(isBook))
        else into(ogl, name, (l.sections || []).filter(isBook).map(line))
      }
      for (const s of l.sections || []) if (isOrc(s) || isOgl(s)) read(s, beside)
    }
    if (license) {
      read(license)
      if (!known) none.add(name)
    }
    for (const l of entry?.other_licenses || []) {
      known = false
      read(l, true)
      if (!known) none.add(name)
    }
    // An entry under the OGL with ORC text in it, as a template brings: that isn't Open Game Content.
    if (license && isOgl(license)) {
      const pieces = sourced(entry).filter((t) => t.orc), named = new Set(pieces.flatMap((t) => t.books))
      const beside = (entry?.other_licenses || []).filter(isOrc).flatMap((l) => part(l, 'Attribution'))
      into(except, name, [...pieces.map(label), ...beside.map((s) => s.name).filter((b) => b && !named.has(b))])
    }
    for (const b of uncredited(piece)) {
      const l = books[b]?.line
      if (!l) continue // unreadBooks names it
      if (isOgl(license)) into(ogl, name, [l])
      else if (books[b].ogl) listed.push({ name: b, text: l })
      else lines.add(l)
    }
    const text = olderText(entry, books)
    const told = new Set(text.flatMap((t) => t.books))
    const credits = [...listed.map(line), ...[...told].map((b) => lineOf(piece, b) || books[b]?.line || b)]
    if (ogl.has(name)) into(ogl, name, part(license, MIXED).filter((s) => s.text).map((s) => `${s.name}: ${s.text}`))
    if (license && isOgl(license)) into(ogl, name, credits)
    else if (text.length || listed.length) {
      into(older, name, [...text.map(label), ...listed.filter((s) => !told.has(s.name)).map((s) => s.name)])
      for (const l of credits) oldLines.set(l.replace(/\*/g, '').replace(/\s+/g, ' ').trim(), l)
    }
  }
  const list = (s) => [...s].filter(Boolean)
  return {
    orc: list(lines),
    ogl: [...ogl].map(([name, l]) => ({ name, lines: list(l), except: list(except.get(name) || []) })),
    older: { pieces: [...older].map(([name, l]) => `${name}: ${list(l).join(', ')}`), names: [...older.keys()], lines: list(oldLines.values()) },
    none: list(none),
  }
}

// Each named book's own credit line and whether it's under the OGL, { name: { line, ogl } }; null for one we can't
// get. get(path) is the app's own, answering parsed JSON for a path of the rules API.
const lists = new WeakMap() // the list of books, kept for each get
export async function fetchBooks(get, names) {
  if (!names.length) return {}
  // By name: some books share an AoN id (Treasure Vault and its remaster) and some have none. About 250 books in all.
  if (!lists.has(get)) lists.set(get, Promise.resolve().then(() => get('/search?type=sources&limit=1000')).then((r) => r.results))
  const list = await lists.get(get).catch((e) => (console.warn('no list of books:', e), lists.delete(get), []))
  return Object.fromEntries(await Promise.all(names.map(async (name) => {
    try {
      const { license } = await get(`/entries/${list.find((s) => s.name === name).entry_id}/full`)
      return [name, { line: bookLine(license, name).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(), ogl: isOgl(license) }]
    } catch (e) {
      console.warn(`no record for ${name}:`, e)
      return [name, null]
    }
  })))
}

// The licence an entry says it's under, in short: 'ORC', 'OGL', 'both' (a Monster Lab creature made from both), or
// '' for none we know.
export function licenceOf(entry) {
  const all = [entry?.license, ...(entry?.license?.sections || [])].filter(Boolean)
  const orc = all.some(isOrc), ogl = all.some(isOgl)
  const own = entry?.license || {}
  return isOrc(own) ? 'ORC' : isOgl(own) ? 'OGL' : orc && ogl ? 'both' : orc ? 'ORC' : ogl ? 'OGL' : ''
}
