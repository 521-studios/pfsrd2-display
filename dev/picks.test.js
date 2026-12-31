import { test } from 'node:test'
import assert from 'node:assert'
import { togglePick, howMany, isFull, onlyOne, optionName, pickedOptions, withAnswer, readable } from './picks.js'

const press = (rule, ...presses) => [...presses.reduce((picks, i) => togglePick(picks, i, rule), new Set())]
const options = [{}, {}, {}]

test('where one is allowed or none, another takes its place and the same one again clears it', () => {
  assert.deepStrictEqual(press({ min: 0, max: 1 }, 0, 1), [1])
  assert.deepStrictEqual(press({ max: 1 }, 0, 0), [])
})

test('where exactly one is needed, another takes its place and the same one again keeps it', () => {
  assert.deepStrictEqual(press({ min: 1, max: 1 }, 0, 1, 1), [1])
  assert.deepStrictEqual([{ min: 1, max: 1 }, { min: 1, max: 3 }, { max: 1 }, undefined].map(onlyOne), [true, false, false, false])
})

test('a full list of several ignores a new one until one is unticked', () => {
  assert.deepStrictEqual(press({ max: 2 }, 0, 1, 2), [0, 1])
  assert.deepStrictEqual(press({ max: 2 }, 0, 1, 0, 2), [1, 2])
  assert.deepStrictEqual(press({}, 0, 1, 2), [0, 1, 2])
})

test('only a full list of several, with more to pick, is full', () => {
  assert.equal(isFull(new Set([0, 1]), { max: 2, options }), true)
  assert.equal(isFull(new Set([0]), { max: 2, options }), false)
  assert.equal(isFull(new Set([0]), { max: 1, options }), false)
  assert.equal(isFull(new Set([0, 1, 2]), { max: 3, options }), false)
  assert.equal(isFull(new Set([0]), { options }), false)
})

test('a list says how many to choose', () => {
  assert.deepStrictEqual(
    [{ max: 1, options }, { max: 1, options: [{}] }, { max: 2, options }, { max: 3, options }, { max: 2 }, { min: 1, max: 1 }, { min: 1, max: 3 }, { min: 2 }, {}, undefined].map(howMany),
    ['choose 1, or none', 'optional', 'choose up to 2, or none', 'choose any number, or none', 'choose up to 2, or none', 'choose 1', 'choose 1 to 3', 'choose at least 2', '', ''],
  )
})

test('an option is named for itself, or for what it adds', () => {
  assert.deepStrictEqual([{ name: 'A', item: { name: 'B' } }, { item: { name: 'B' } }, { effects: [{ item: { name: 'C' } }] }, {}].map(optionName), ['A', 'B', 'C', 'Option 4'])
  // As the Skeleton's and the cryptids' are written (vcy5r).
  const mindless = { effects: [{ name: 'Mindless', operation: 'add_item' }, { item: { name: 'mental' } }] }
  assert.deepStrictEqual([mindless, { names: ['Howl'] }, { effects: [{ operation: 'fill' }, { names: ['Howl', 'Stench'] }] }].map(optionName), ['Mindless', 'Howl', 'Howl, Stench'])
})

test('until a list is answered, its default is picked', () => {
  const list = { options: [{}, { default: true }] }
  const picked = (...args) => [...pickedOptions(...args)]
  assert.deepStrictEqual([picked(list), picked(list, { option_indices: [0] }), picked(list, { skill: 'Arcana' }), picked({ options }), picked()], [[1], [0], [], [], []])
})

test("an ability with no words of its own has those of the rule it names; what isn't an ability has none", () => {
  const item = (more) => ({ item: { subtype: 'ability', name: 'Mine', ...more } })
  const rule = { name: 'Rule', effect: 'It leaps.', requirement: 'Water.' }
  const [a, b, ...rest] = readable({ effects: [item({ universal_monster_ability: rule }), item({ text: 'Own.', universal_monster_ability: rule }), item(), { item: { subtype: 'trait', text: 'Holy.' } }, { operation: 'fill' }] })
  assert.deepStrictEqual([a.name, a.effect, a.requirement], ['Mine', 'It leaps.', 'Water.'])
  assert.deepStrictEqual([b.text, b.effect, rest.length], ['Own.', undefined, 0])
  assert.deepStrictEqual(readable({ item: { subtype: 'ability', text: 'x' } }), [])
})

test('changing one answer keeps the others, in the template’s order, and drops an emptied one', () => {
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  const old = [{ id: 'c', effects: [{}] }, { id: 'a', option_indices: [1] }]
  assert.deepStrictEqual(withAnswer(list, old, 'b', { skill: 'Arcana' }), [{ id: 'a', option_indices: [1] }, { id: 'b', skill: 'Arcana' }, { id: 'c', effects: [{}] }])
  assert.deepStrictEqual(withAnswer(list, old, 'a', { option_indices: [] }), [{ id: 'c', effects: [{}] }])
})
