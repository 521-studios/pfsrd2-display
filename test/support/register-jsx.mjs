// Registers the JSX load hook for `node --test` (see jsx-loader.mjs).
// Wired via `node --import ./test/support/register-jsx.mjs` in the test script.
import { register } from 'node:module'
register('./jsx-loader.mjs', import.meta.url)

// A failing assert on a rendered element prints it, and through React the whole page with
// it: 14 GB in seconds, off the V8 heap, which froze ares on 2026-12-31 (encounter-builder-web
// has the same guard). When an element is compared, decide here and print only its HTML.
import assert from 'node:assert'
import { inspect } from 'node:util'

const isElement = (v) => v?.nodeType > 0 && typeof v.nodeName === 'string'
const short = (v) => (isElement(v) ? (v.outerHTML ?? v.nodeName) : inspect(v, { depth: 2 }))
for (const target of [assert, assert.strict]) {
  for (const name of ['equal', 'notEqual', 'deepEqual', 'notDeepEqual', 'strictEqual', 'notStrictEqual', 'deepStrictEqual', 'notDeepStrictEqual']) {
    const orig = target[name]
    target[name] = function guarded(actual, expected, ...rest) {
      if (!isElement(actual) && !isElement(expected)) return orig.call(this, actual, expected, ...rest)
      if ((actual === expected) !== name.startsWith('not')) return undefined
      if (rest[0] instanceof Error) throw rest[0]
      throw new assert.AssertionError({ actual: short(actual), expected: short(expected), operator: name, message: rest[0], stackStartFn: guarded })
    }
  }
}
