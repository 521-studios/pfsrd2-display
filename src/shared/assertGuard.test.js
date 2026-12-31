import { test } from 'node:test'
import assert from 'node:assert'
import strict from 'node:assert/strict'
import { JSDOM } from 'jsdom'

// The guard is in test/support/register-jsx.mjs.
test('a failing assert on an element prints its HTML, not the page it is in', () => {
  const { document } = new JSDOM('<p id="a">one</p><p id="b">two</p>').window
  const [a, b] = document.querySelectorAll('p')
  // What React hangs on an element: following it is what ate the memory.
  Object.defineProperty(a, '__reactFiber$x', { enumerable: true, get() { throw new Error('followed into React') } })
  for (const [lib, name] of [[assert, 'strictEqual'], [assert, 'equal'], [assert, 'deepStrictEqual'], [strict, 'equal']]) {
    let error
    try { lib[name](a, b) } catch (e) { error = e }
    assert.ok(error instanceof assert.AssertionError, name)
    assert.strictEqual(error.actual, '<p id="a">one</p>')
    assert.strictEqual(error.expected, '<p id="b">two</p>')
    lib[name](a, a)
  }
  assert.throws(() => assert.strictEqual(a, null, 'my words'), /my words/)
  assert.notStrictEqual(a, b)
  assert.throws(() => assert.notStrictEqual(a, a), assert.AssertionError)
})

test('everything else compares as before', () => {
  assert.throws(() => assert.strictEqual(1, 2), { actual: 1, expected: 2 })
  assert.throws(() => assert.deepStrictEqual({ a: 1 }, { a: 2 }), assert.AssertionError)
  assert.deepStrictEqual({ a: 1 }, { a: 1 })
  assert.equal(1, '1')
})
