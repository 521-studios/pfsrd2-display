import { describe, it } from 'node:test'
import assert from 'node:assert'
import { EMPTY, GROUPS, countFilters, entryIn, entryPath, flat, groupsWith, kindAndLevel, levelProblem, openInAddress, pressType, readAddress, requests, settle, writeAddress } from './rulesSearch.js'

// pfsrd2-data-api's /types on 2026-12-31. The e2e suite compares the table with the live one.
const TYPES = 'actions ancestries animal_companions archetypes armor armor_groups backgrounds classes companion_advancements conditions curses deities deity_categories diseases domains equipment feats hazards heritages languages license monster_abilities monster_families monster_templates monsters npcs planes rituals shields siege_weapons skills sources spells subclasses traits vehicles weapon_groups weapons weatherhazards'.split(' ')
const all = (p, k) => p.getAll(k)
const page = { limit: 50, offset: 0, counts: true }

describe('rulesSearch', () => {
  it('every searched type is on one button; a new one lands in World', () => {
    const on = GROUPS.flatMap((g) => g.types)
    assert.equal(new Set(on).size, on.length)
    assert.deepEqual([...on].sort(), TYPES.filter((t) => t !== 'license' && t !== 'sources'))
    assert.equal(groupsWith(TYPES), GROUPS)
    assert.deepEqual(groupsWith([...TYPES, 'relics']).at(-1).types, ['languages', 'planes', 'relics'])
  })

  it('nothing pressed sends every type, never the license, with a count for each button', () => {
    const [p, more] = requests(GROUPS, { ...EMPTY, q: ' shield ', levelMin: '0', traits: ['Evil', 'Magical'] }, page)
    assert.equal(more, undefined)
    assert.equal(p.get('q'), 'shield')
    assert.equal(p.get('level_min'), '0')
    assert.equal(p.get('traits'), 'Evil,Magical')
    assert.equal(all(p, 'type').length, TYPES.length - 2)
    assert.equal(all(p, 'counts').length, GROUPS.length)
    assert.equal(all(p, 'counts')[0], 'monsters,npcs')
    const [next] = requests(GROUPS, { ...EMPTY, q: 'a' }, { limit: 50, offset: 50, counts: false })
    assert.deepEqual([next.get('offset'), all(next, 'counts')], ['50', []])
  })

  it('an item filter leaves the other buttons counted without it', () => {
    const [list, rest] = requests(GROUPS, { ...EMPTY, types: ['Items'], category: 'Runes', levelMax: '4' }, page)
    assert.equal(list.get('category'), 'Runes')
    assert.equal(all(list, 'counts').length, 1)
    assert.equal(rest.get('category'), null)
    assert.equal(rest.get('level_max'), '4')
    assert.equal(rest.get('limit'), '1')
    assert.equal(all(rest, 'counts').length, GROUPS.length - 1)
    assert.ok(!all(rest, 'type').includes('equipment'))
  })

  it('item and spell filters go with their type', () => {
    const items = { ...EMPTY, types: ['Items'], category: 'Runes', subcategory: 'x' }
    assert.deepEqual(settle(items), items)
    assert.equal(settle({ ...items, types: ['Items', 'Feats'] }).category, '')
    assert.equal(settle({ ...EMPTY, types: ['Spells'], tradition: 'arcane' }).tradition, 'arcane')
    assert.equal(settle({ ...EMPTY, types: [], tradition: 'arcane' }).tradition, '')
  })

  it('the address keeps the search and the open entry, and old links work', () => {
    const s = { ...EMPTY, q: 'orc', types: ['Creatures', 'Templates and families'], levelMin: '-1', levelMax: '3', traits: ['Evil', 'Orc'] }
    const at = writeAddress('?creature=c1&v=1.3&stack=abc', s)
    assert.deepEqual(readAddress(at), { ...s, open: 'c1' })
    assert.match(at, /v=1\.3&stack=abc/)
    assert.equal(openInAddress(at, 'e2', false).includes('stack'), false)
    assert.equal(readAddress(openInAddress(at, 'e2', false)).open, 'e2')
    assert.equal(openInAddress('?entry=x', null), '')
    assert.equal(writeAddress('', EMPTY), '')
    const lab = readAddress('?mode=lab&type=Feats&min=abc')
    assert.deepEqual([lab.lab, lab.types, lab.levelMin], [true, [], ''])
    assert.deepEqual(readAddress('?type=feats&category=Runes&tradition=nope').types, ['Feats'])
    assert.equal(readAddress('?type=feats&category=Runes').category, '')
  })

  it('a row says what it is as the books do', () => {
    const said = (type, level, attrs) => kindAndLevel(flat({ type, level, attrs }))
    assert.equal(said('monsters', -1), 'Creature \u22121')
    assert.equal(said('spells', 1, { traits: ['Cantrip'] }), 'Cantrip 1')
    assert.equal(said('spells', 3, { spell_type: 'focus' }), 'Focus 3')
    assert.equal(said('weapons', 0), 'Weapon 0')
    assert.equal(said('equipment', 4, { level_min: 4, level_max: 19 }), 'Item 4–\u206019')
    assert.equal(said('monster_abilities'), 'Monster Ability')
    assert.equal(said('companion_advancements', undefined, { kind: 'specialization' }), 'Companion Specialization')
    for (const t of TYPES) assert.doesNotMatch(said(t), /_|^[a-z]|s$(?<!ss)/, t)
  })

  it("counts filters by control and says what's wrong with levels", () => {
    assert.equal(countFilters({ ...EMPTY, levelMin: '1', levelMax: '3', traits: ['Evil', 'Orc'], category: 'Runes', subcategory: 'x' }), 4)
    assert.match(levelProblem({ levelMin: '10', levelMax: '9' }), /above/)
    assert.match(levelProblem({ levelMin: '1.5', levelMax: '' }), /whole/)
    assert.equal(levelProblem({ levelMin: '-1', levelMax: '' }), '')
  })

  it("keeps pressed types in the buttons' order, as the address does", () => {
    assert.deepEqual(pressType(['Spells'], 'Creatures'), ['Creatures', 'Spells'])
    assert.deepEqual(pressType(['Creatures', 'Spells'], 'Creatures'), ['Spells'])
  })

  it('finds an entry by id or by a link, and a creature first when several share one', () => {
    assert.equal(entryPath('Feats:12'), '/entries/by-aonid/Feats/12')
    assert.equal(entryPath('a/b'), '/entries/a%2Fb')
    assert.equal(entryIn({ entry: { name: 'x' } }).name, 'x')
    assert.equal(entryIn({ candidates: [{ type: 'spells' }, { type: 'npcs', name: 'n' }] }).name, 'n')
    assert.equal(entryIn({ matches: [{ entry: { type: 'feats', name: 'f' } }] }).name, 'f')
    assert.equal(entryIn({}), null)
  })
})
