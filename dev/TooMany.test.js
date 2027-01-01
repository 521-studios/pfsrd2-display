import { test } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { readFileSync } from 'node:fs'

const dom = new JSDOM('<!doctype html><html><body><div></div></body></html>')
globalThis.window = dom.window
globalThis.document = dom.window.document
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator // Node 20 (CI) has none, and react-dom reads it
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const { default: TooMany } = await import('./TooMany.jsx')
const { apiFetch } = await import('./apiFetch.js')

test('a refused call says so until a later call is let in, not one that was asked alongside it', async () => {
  const host = document.querySelector('div')
  const root = createRoot(host)
  const waiting = []
  globalThis.fetch = () => new Promise((answer) => waiting.push((status) => answer({ status })))
  const ask = () => [apiFetch('/x'), waiting.at(-1)]
  const answer = ([done, give], status) => act(async () => { give(status); await done; await new Promise((r) => setTimeout(r, 2)) })
  await act(async () => root.render(React.createElement(TooMany)))
  assert.equal(host.querySelector('[role=alert]').textContent, '')

  const [first, beside] = [ask(), ask()]
  await answer(first, 429)
  assert.equal(host.textContent, 'Too many requests from your connection. Wait a minute and try again.')
  await answer(beside, 200)
  assert.match(host.textContent, /Too many/)
  await answer(ask(), 200)
  assert.equal(host.textContent, '')

  // A refusal, then no connection: that's not too many requests.
  await answer(ask(), 429)
  assert.match(host.textContent, /Too many/)
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch') }
  await act(async () => { await assert.rejects(apiFetch('/x'), TypeError) })
  assert.equal(host.textContent, '')
  await act(async () => root.unmount())
})

test('no call to an API goes round it', () => {
  for (const f of ['harness.jsx', 'RulesSearch.jsx']) assert.doesNotMatch(readFileSync(new URL(f, import.meta.url), 'utf8'), /(?<![\w.])fetch\(/, f)
})
