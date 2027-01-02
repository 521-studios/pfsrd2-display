import { describe, it, after } from 'node:test'
import assert from 'node:assert'
import { JSDOM } from 'jsdom'

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://display.example/?creature=x' })
globalThis.window = dom.window
globalThis.document = dom.window.document
// Node 21+ ships a global navigator; Node 20 (CI) doesn't, and react-dom reads it.
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator
const { returnPath } = await import('./auth.js')

after(() => {
  delete globalThis.window
  delete globalThis.document
  if (globalThis.navigator === dom.window.navigator) delete globalThis.navigator
  dom.window.close()
})

describe('returnPath', () => {
  it('keeps a same-origin path and refuses anything else', () => {
    assert.strictEqual(returnPath('/?creature=abc'), '/?creature=abc')
    for (const bad of ['//evil.example/x', '/\\evil.example', 'https://evil.example', undefined, null, '']) assert.strictEqual(returnPath(bad), '/')
  })
})
