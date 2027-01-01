import { test } from 'node:test'
import assert from 'node:assert/strict'
import { booksToRead, fetchBooks, gatherLicences, licenceOf, unreadBooks } from './licences.js'

const orc = (book, extra = []) => ({ name: 'ORC Notice', license: 'Open RPG Creative license', text: 'This product is…', sections: [
  { name: 'Attribution', text: 'This product is based on the following Licensed Material:', sections: [{ name: book, text: `***Pathfinder ${book}*** © 2024 Paizo Inc.` }] },
  { name: 'Attributing us', text: 'If you use…', sections: [{ name: 'Pathfinder Open Reference', text: '© 2023 Masterwork Tools LLC.' }] },
  { name: 'Reserved Material', text: 'Reserved Material elements in this product include, but may not be limited to: [none]' },
  { name: 'Expressly Designated Licensed Material', text: 'The following elements are owned by the Licensor…: [None].' },
  ...extra,
] })
const ogl = (...books) => ({ name: 'OPEN GAME LICENSE Version 1.0a', license: 'OPEN GAME LICENSE Version 1.0a', text: 'THE WHOLE TEXT', sections: books.map((b) => ({ name: b, text: `**${b}** © 2019, Paizo Inc.` })) })

test('r8kxw: ORC credits once each, with Pathfinder Open Reference; OGL piece by piece, older books never as ORC', () => {
  const mixed = { ...orc('Monster Core'), sections: [...orc('Monster Core').sections, ogl('Bestiary'), { name: 'What is under which licence', text: '', sections: [{ name: 'Under the ORC License', text: 'Ghoul' }] }] }
  const r = gatherLicences([
    { name: 'Orc', license: orc('Monster Core') },
    { name: 'Hag', license: orc('Monster Core', [{ name: 'Bestiary 2', text: '**Bestiary 2** © 2020' }]) },
    { name: 'Rat', license: ogl('Bestiary', 'Core Rulebook') },
    { name: 'Mix', license: mixed },
    { name: 'Odd', license: { name: 'House rules' } },
  ])
  assert.deepEqual(r.orc, ['***Pathfinder Monster Core*** © 2024 Paizo Inc.', 'Pathfinder Open Reference © 2023 Masterwork Tools LLC.'])
  assert.deepEqual(r.older, { pieces: ['Hag: Bestiary 2'], names: ['Hag'], lines: ['**Bestiary 2** © 2020'] })
  assert.deepEqual(r.ogl, [{ name: 'Rat', lines: ['**Bestiary** © 2019, Paizo Inc.', '**Core Rulebook** © 2019, Paizo Inc.'], except: [] }, { name: 'Mix', lines: ['**Bestiary** © 2019, Paizo Inc.', 'Under the ORC License: Ghoul'], except: [] }])
  assert.deepEqual(r.none, ['Odd'])
})

test('r8kxw: an OGL entry with the ORC parts in it: its ORC books are credited there, and no heading reads as a book', () => {
  const r = gatherLicences([{ name: 'Dezullon', license: { ...ogl('Bestiary'), sections: [...ogl('Bestiary').sections, ...orc('Monster Core').sections] } }])
  assert.deepEqual(r.orc, ['***Pathfinder Monster Core*** © 2024 Paizo Inc.', 'Pathfinder Open Reference © 2023 Masterwork Tools LLC.'])
  assert.deepEqual(r.ogl, [{ name: 'Dezullon', lines: ['**Bestiary** © 2019, Paizo Inc.'], except: [] }])
})

test('r8kxw: older text inside a remastered entry is under the OGL, whatever its licence lists', () => {
  const old = (name, ...books) => ({ name, edition: 'legacy', text: 'Old words.', sources: books.map((b) => ({ name: b })) })
  const ghost = { name: 'Ghost Commoner', license: orc('Monster Core'), stat_block: { traits: [old('Medium', 'Core Rulebook'), { ...old('Large', 'Core Rulebook'), text: undefined }, { ...old('Undead', 'Monster Core'), edition: 'remastered' }] } }
  const noble = { name: 'Noble', license: orc('NPC Core', [{ name: 'Bestiary', text: '**Bestiary** © 2019' }]), stat_block: { traits: [old('Medium', 'Core Rulebook')], actions: [{ ability: old('Sneak Attack', 'Bestiary') }] } }
  const pieces = [ghost, noble].map((entry) => ({ name: entry.name, license: entry.license, entry }))
  assert.deepEqual(booksToRead(pieces), ['Core Rulebook', 'Monster Core'])
  assert.deepEqual(gatherLicences(pieces, { 'Core Rulebook': { line: 'Core Rulebook © 2019', ogl: true }, 'Monster Core': { line: 'x', ogl: false } }).older, {
    pieces: ['Ghost Commoner: Medium (Core Rulebook)', 'Noble: Medium (Core Rulebook), Sneak Attack (Bestiary)'], names: ['Ghost Commoner', 'Noble'], lines: ['Core Rulebook © 2019', '**Bestiary** © 2019'] })
  const listed = { name: 'Hag', license: orc('Monster Core', [{ name: 'Core Rulebook', text: '**Core Rulebook** © 2019' }]), entry: {} }
  assert.equal(gatherLicences([pieces[0], listed], { 'Core Rulebook': { line: 'Core Rulebook © 2019', ogl: true } }).older.lines.length, 1, 'bold or not, a line comes once')
  assert.deepEqual(gatherLicences(pieces.slice(0, 1), { 'Core Rulebook': null }).older.lines, ['Core Rulebook'], 'a book with no line is named')
  assert.deepEqual(gatherLicences([{ name: 'Orc', license: orc('Monster Core'), entry: {} }]).older, { pieces: [], names: [], lines: [] })
  // A record a room keeps whole with no licence of its own.
  assert.deepEqual(gatherLicences([{ name: 'Made here', license: null, entry: { a: old('Medium', 'Core Rulebook') } }]).older.pieces, ['Made here: Medium (Core Rulebook)'])
})

test('r8kxw: a piece marked remastered is under the OGL when all its books are', () => {
  const piece = (name, words, ...books) => ({ name, edition: 'remastered', ...words, sources: books.map((b) => ({ name: b })) })
  const books = { 'Rage of Elements': { line: 'Rage of Elements © 2023', ogl: true }, 'Monster Core': { line: '', ogl: false }, Lost: null }
  const of = (...abilities) => [{ name: 'Guard', license: orc('Monster Core'), entry: { name: 'Guard', stat_block: { abilities } } }]
  const older = (...abilities) => gatherLicences(of(...abilities), books).older
  assert.deepEqual(older(piece('Reactive Strike', { text: 'You lash out.' }, 'Rage of Elements')), { pieces: ['Guard: Reactive Strike (Rage of Elements)'], names: ['Guard'], lines: ['Rage of Elements © 2023'] })
  for (const word of ['effect', 'trigger', 'requirement', 'description', 'disable', 'routine', 'craft_requirements']) assert.equal(older(piece('Grab', { [word]: 'Words.' }, 'Rage of Elements')).pieces.length, 1, word)
  const none = [piece('Darkvision', { text: 'You see.' }, 'Monster Core'), piece('Grab', { text: 'Words.' }, 'Rage of Elements', 'Monster Core'), piece('Fire', {}, 'Rage of Elements'), piece('Odd', { text: 'Words.' }, 'Lost')]
  assert.deepEqual(older(...none).pieces, [])
  assert.deepEqual(booksToRead(of(...none)), ['Lost', 'Monster Core', 'Rage of Elements'])
  // A book with no record is named; an ORC book's line isn't needed, an OGL one's is.
  assert.deepEqual(unreadBooks(of(...none), books), ['Lost'])
  assert.deepEqual(unreadBooks(of(piece('Grab', { text: 'x' }, 'Rage of Elements')), { 'Rage of Elements': { line: '', ogl: true } }), ['Rage of Elements'])
})

test('r8kxw: an older book is never dropped: an ORC notice nested in a record, a name shared with an OGL entry', () => {
  const nested = orc('Monster Core', [{ name: 'Guns & Gears', text: '**Guns & Gears** © 2021' }])
  for (const sections of [[nested], [nested, ogl('Bestiary')]]) {
    const r = gatherLicences([{ name: 'Inverter', license: { name: 'Licences', sections } }])
    assert.deepEqual([r.older.pieces, r.older.lines, r.ogl.length], [['Inverter: Guns & Gears'], ['**Guns & Gears** © 2021'], sections.length - 1])
  }
  const old = { traits: [{ name: 'Spellheart', edition: 'legacy', text: 'x', sources: [{ name: 'Secrets of Magic' }] }] }
  const r = gatherLicences([{ name: 'Tongue', license: ogl('Bestiary') }, { name: 'Tongue', license: orc('Monster Core'), entry: old }], { 'Secrets of Magic': { line: 'Secrets of Magic © 2021', ogl: true } })
  assert.deepEqual([r.ogl.length, r.older.pieces, r.older.lines], [1, ['Tongue: Spellheart (Secrets of Magic)'], ['Secrets of Magic © 2021']])
  // A book listed in the notice's own Attribution (an ORC adventure) needs no looking up.
  assert.deepEqual(booksToRead([{ license: orc('Secrets of Magic'), entry: old }]), [])
})

test('4qayb: our own placeholder trait names us as its source: no book to look up, and nothing to list', () => {
  const ours = { type: 'source', name: 'Masterwork Tools', link: { type: 'link', name: 'Masterwork Tools', alt: 'Masterwork Tools' } }
  for (const edition of ['legacy', 'remastered']) {
    const of = (sources) => [{ name: 'Naga', license: orc('Monster Core'), entry: { traits: [{ name: '[Magical Tradition]', edition, text: 'x', sources }] } }]
    assert.deepEqual([booksToRead(of([ours])), unreadBooks(of([ours]), {}), gatherLicences(of([ours])).older.pieces], [[], [], []])
    assert.deepEqual(unreadBooks(of([ours, { name: 'Lost' }]), {}), ['Lost']) // any other unknown name still shows
  }
})

test('4qayb: a licence beside the record is read: its credits, and only the older text in it is under the OGL', () => {
  const of = (license, others, entry = {}) => [{ name: 'Guard', license, entry: { name: 'Guard', ...entry, other_licenses: others } }]
  const old = { abilities: [{ name: 'Grab', edition: 'legacy', text: 'x', sources: [{ name: 'Bestiary' }] }] }
  const r = gatherLicences(of(orc('Monster Core'), [ogl('Bestiary')], old))
  assert.deepEqual([r.ogl, r.older, r.none], [[], { pieces: ['Guard: Grab (Bestiary)'], names: ['Guard'], lines: ['**Bestiary** © 2019, Paizo Inc.'] }, []])
  assert.deepEqual(booksToRead(of(orc('Monster Core'), [ogl('Bestiary')], old)), [], 'its line is there, so nothing to look up')
  assert.deepEqual(gatherLicences(of(orc('Monster Core'), [ogl('Bestiary')])).older.pieces, ['Guard: Bestiary'], 'no piece says which: the book is named')
  // An OGL creature with an ORC template: the template's book is credited under the ORC.
  const t = gatherLicences(of(ogl('Bestiary'), [orc('Monster Core')]))
  assert.deepEqual([t.orc.length, t.ogl.map((o) => [o.name, o.except]), t.older.pieces], [2, [['Guard', ['Monster Core']]], []])
  // One made here with no licence of its own, and ones we can't read.
  assert.deepEqual(gatherLicences(of(null, [orc('Monster Core')])).orc.length, 2)
  assert.deepEqual(gatherLicences(of({ name: 'House rules' }, [ogl('Bestiary')])).none, ['Guard'])
  assert.deepEqual(gatherLicences(of(orc('Monster Core'), [{ name: 'House rules' }])).none, ['Guard'])
  // The same book credited by several comes once.
  assert.equal(gatherLicences([...of(orc('Monster Core'), [ogl('Bestiary')]), ...of(orc('Monster Core'), [ogl('Bestiary')])]).older.lines.length, 1)
})

test('4qayb: a piece marked licensed_under is under that, whatever its edition and books say', () => {
  const books = { 'Rage of Elements': { line: 'Rage of Elements © 2023', ogl: true }, 'Monster Core': { line: '', ogl: false } }
  const of = (p) => [{ name: 'Guard', license: orc('Monster Core'), entry: { abilities: [{ name: 'Grab', text: 'x', ...p }] } }]
  const older = (p) => gatherLicences(of(p), books).older.pieces
  const roe = [{ name: 'Rage of Elements' }], mc = [{ name: 'Monster Core' }]
  assert.deepEqual(older({ licensed_under: 'ORC', edition: 'legacy', sources: roe }), [])
  assert.deepEqual(booksToRead(of({ licensed_under: 'ORC', edition: 'legacy', sources: roe })), [])
  assert.deepEqual(older({ licensed_under: 'OGL', edition: 'remastered', sources: mc }), ['Guard: Grab (Monster Core)'])
  assert.deepEqual(older({ licensed_under: 'OGL' }), ['Guard: Grab'], 'with no book named')
  assert.deepEqual(older({ licensed_under: 'OGL', text: undefined, sources: roe }), ['Guard: Grab (Rage of Elements)'], 'with no words of its own')
  assert.deepEqual(unreadBooks(of({ licensed_under: 'OGL', sources: [{ name: 'Lost' }] }), {}), ['Lost'], 'a credit we can’t find is named')
  for (const licensed_under of [undefined, '', 'CC-BY']) assert.deepEqual(older({ licensed_under, edition: 'remastered', sources: roe }), ['Guard: Grab (Rage of Elements)'], 'no mark we know: the book tells')
})

test('4qayb: ORC text in an entry under the OGL is named as the exception', () => {
  const undead = { name: 'Undead', licensed_under: 'ORC', text: 'x', sources: [{ name: 'Monster Core' }] }
  const of = (license, others, abilities = []) => gatherLicences([{ name: 'Guard', license, entry: { name: 'Guard', abilities, other_licenses: others } }])
  const except = (...a) => of(...a).ogl.map((o) => o.except)
  assert.deepEqual(except(ogl('Bestiary'), [orc('Monster Core')], [undead]), [['Undead (Monster Core)']])
  assert.deepEqual(except(ogl('Bestiary'), undefined, [undead]), [['Undead (Monster Core)']], 'the mark alone is enough')
  // Every piece with sources is marked, so a mark that matches the record's licence says nothing new. Ours never does.
  const ours = (licensed_under) => ({ name: '[Magical Tradition]', licensed_under, text: 'x', sources: [{ name: 'Masterwork Tools' }] })
  const grab = { name: 'Grab', licensed_under: 'OGL', text: 'x', sources: [{ name: 'Bestiary' }] }
  assert.deepEqual(of(ogl('Bestiary'), undefined, [grab, ours('OGL')]), { orc: [], ogl: [{ name: 'Guard', lines: ['**Bestiary** © 2019, Paizo Inc.'], except: [] }], older: { pieces: [], names: [], lines: [] }, none: [] })
  assert.deepEqual(of(orc('Monster Core'), undefined, [undead, ours('ORC')]).older.pieces, [])
  // An older book listed beside the ORC notice's parts is not under the ORC.
  assert.deepEqual(except(ogl('Bestiary'), [orc('Monster Core', [{ name: 'Core Rulebook', text: '© 2019' }])]), [['Monster Core']])
  // ORC parts in its own licence, and Monster Lab's nested shape, don't say so.
  assert.deepEqual(except({ ...ogl('Bestiary'), sections: [...ogl('Bestiary').sections, ...orc('Monster Core').sections] }), [[]])
  assert.deepEqual(except({ name: 'Licences', sections: [ogl('Bestiary'), orc('Monster Core')] }, undefined, [undead]), [[]])
})

test('qw4rw: a book’s own record, asked for once, and a book we can’t get', async () => {
  const asked = []
  const get = async (path) => {
    asked.push(path)
    if (path.startsWith('/search')) return { results: [{ name: 'Bestiary', entry_id: 'b' }, { name: 'Gone', entry_id: 'g' }] }
    if (path === '/entries/b/full') return { license: ogl('Bestiary') }
    throw new Error('404')
  }
  assert.deepEqual(await fetchBooks(get, []), {})
  assert.deepEqual(asked, [])
  assert.deepEqual(await fetchBooks(get, ['Bestiary', 'Gone', 'Unheard of']), { Bestiary: { line: '**Bestiary** © 2019, Paizo Inc.', ogl: true }, Gone: null, 'Unheard of': null })
  await fetchBooks(get, ['Bestiary'])
  assert.equal(asked.filter((p) => p.startsWith('/search')).length, 1)
  let n = 0
  const flaky = async () => { if (n++ === 0) throw new Error('down'); return { results: [] } }
  await fetchBooks(flaky, ['X']); await fetchBooks(flaky, ['X'])
  assert.equal(n, 2, 'a list that failed is asked for again')
})

test('qw4rw: the licence an entry is under, in short', () => {
  const nested = (...sections) => ({ name: 'Licences', sections })
  for (const [license, want] of [[orc('Monster Core'), 'ORC'], [ogl('Bestiary'), 'OGL'], [orc('Monster Core', [ogl('Bestiary')]), 'ORC'], [nested(orc('A'), ogl('B')), 'both'], [nested(orc('A')), 'ORC'], [{ name: 'House rules' }, ''], [null, '']]) assert.equal(licenceOf({ license }), want)
  assert.equal(licenceOf(null), '')
})

test('qw4rw: the entry’s own book, when its licence credits none, comes from the book’s record or is named as missing', () => {
  const bare = { name: 'ORC Notice', license: 'Open RPG Creative license', sections: [{ name: 'Attribution', sections: [] }] }
  const of = [{ name: 'Bagman', license: bare, entry: { sources: [{ name: 'Feybound' }, { name: 'Masterwork Tools' }] } }]
  assert.deepEqual(booksToRead(of), ['Feybound'])
  assert.deepEqual(unreadBooks(of, { Feybound: null }), ['Feybound'])
  assert.deepEqual(unreadBooks(of, { Feybound: { line: '', ogl: false } }), ['Feybound'])
  assert.deepEqual(gatherLicences(of, { Feybound: { line: 'Feybound © 2026', ogl: false } }).orc, ['Feybound © 2026'])
  const old = gatherLicences(of, { Feybound: { line: 'Feybound © 2026', ogl: true } })
  assert.deepEqual([old.orc, old.older.lines], [[], ['Feybound © 2026']])
  const { ogl } = gatherLicences([{ ...of[0], license: { name: 'OPEN GAME LICENSE Version 1.0a' } }], { Feybound: { line: 'Feybound © 2026', ogl: true } })
  assert.deepEqual(ogl[0].lines, ['Feybound © 2026'])
  assert.deepEqual(booksToRead([{ ...of[0], license: { name: 'House rules', sections: [{ name: 'x', text: null }] } }]), [])
})
