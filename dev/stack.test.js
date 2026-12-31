import { test } from 'node:test'
import assert from 'node:assert/strict'
import { picksWithout, placeFor, replay, withPicks } from './stack.js'

const entry = (name, selections = []) => ({ template: { name }, selections })
const apply = async (creature, { template, selections }) => ({ creature: `${creature}>${template.name}${selections.join('')}` })

test('a template goes under the first Elite or Weak, which go last themselves', () => {
  const stack = ['Ghoul', 'Elite', 'Weak'].map((n) => entry(n))
  assert.equal(placeFor(stack, { name: 'Vampire' }), 1)
  assert.equal(placeFor(stack, { name: 'Elite' }), 3)
  assert.equal(placeFor(stack.slice(0, 1), { name: 'Vampire' }), 1)
  assert.equal(placeFor([], { name: 'Vampire' }), 0)
})

test('replay applies each entry over the one before, keeping what was picked and the layers under it', async () => {
  const kept = await replay('Goblin', [], [entry('Ghoul')], apply)
  const stack = await replay('Goblin', kept, [entry('Vampire', [1]), entry('Elite')], apply)
  assert.equal(stack[0], kept[0])
  assert.deepEqual(stack.map((e) => e.creature), ['Goblin>Ghoul', 'Goblin>Ghoul>Vampire1', 'Goblin>Ghoul>Vampire1>Elite'])
  assert.deepEqual(stack[1].selections, [1])
})

test('withPicks changes only the entries picked for, an emptied one too', () => {
  const stack = [entry('Ghoul', [1]), entry('Vampire', [2]), entry('Elite')]
  assert.deepEqual(withPicks(stack, { 0: [], 1: [3] }).map((e) => e.selections), [[], [3], []])
})

test('picksWithout moves the picks above down one, and has the entry above applied again', () => {
  const stack = [entry('Ghoul', [1]), entry('Vampire', [2]), entry('Elite')]
  assert.deepEqual(picksWithout(stack, {}, 0), { 0: [2] })
  assert.deepEqual(picksWithout(stack, { 0: [7], 1: [8] }, 0), { 0: [8] })
  assert.deepEqual(picksWithout(stack, { 0: [7], 2: [] }, 1), { 0: [7], 1: [] })
  assert.deepEqual(picksWithout(stack, { 1: [8], 2: [9] }, 2), { 1: [8] })
  assert.deepEqual(picksWithout(stack, {}, 2), {})
})
