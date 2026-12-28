import { describe, it, after } from 'node:test'
import assert from 'node:assert'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://display.pfsrd2.staging.521studios.com/?creature=x' })
globalThis.window = dom.window
globalThis.document = dom.window.document
// Node 21+ ships a global navigator; Node 20 (CI) doesn't, and react-dom reads it.
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const { default: AppMenu } = await import('./AppMenu.jsx')

after(() => {
  delete globalThis.window
  delete globalThis.document
  if (globalThis.navigator === dom.window.navigator) delete globalThis.navigator
  dom.window.close()
})

describe('AppMenu', () => {
  it('lists every 521 app in this environment, marks this one, and closes on Escape or a click outside', async () => {
    const root = createRoot(document.body.appendChild(document.createElement('div')))
    await act(async () => root.render(React.createElement(AppMenu)))
    const menu = document.querySelector('.app-menu')
    assert.deepStrictEqual([...menu.querySelectorAll('li a')].map((a) => [a.textContent, a.getAttribute('href')]), [
      ["Let's Roll", 'https://lets-roll.staging.521studios.com'],
      ['Encounter Builder\u00a0(Alpha)', 'https://encounters.staging.521studios.com'],
      ['Party Treasure\u00a0(Alpha)', 'https://party-treasure.staging.521studios.com'],
      ['Monster Lab\u00a0(Alpha)', 'https://monsterlab.staging.521studios.com'],
      ['✓Rules reference\u00a0(Beta)', 'https://display.pfsrd2.staging.521studios.com'],
      ['Your account', 'https://auth.staging.521studios.com/account?client_id=rules-reference-web-staging&return_to=https%3A%2F%2Fdisplay.pfsrd2.staging.521studios.com%2F'],
    ])
    assert.match(menu.querySelector('[aria-current=page]').textContent, /Rules reference/)
    menu.open = true
    document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape' }))
    assert.strictEqual(menu.open, false)
    assert.strictEqual(document.activeElement, menu.querySelector('summary'))
    menu.open = true
    document.body.click()
    assert.strictEqual(menu.open, false)
    await act(async () => root.unmount())
  })
})
