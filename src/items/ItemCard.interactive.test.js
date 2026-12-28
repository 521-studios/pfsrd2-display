import { it, after } from 'node:test'
import assert from 'node:assert'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'

const dom = new JSDOM('<!doctype html><html><body><div></div></body></html>')
globalThis.window = dom.window
globalThis.document = dom.window.document
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const { default: ItemCard } = await import('./ItemCard.js')

const root = createRoot(document.querySelector('div'))
after(() => {
  act(() => root.unmount())
  dom.window.close()
})

it('arrow keys move between versions, but scroll a table inside one (fppg)', () => {
  const picked = []
  const variants = [{ name: 'Lesser', text: '| A |\n| --- |\n| 1 |' }, { name: 'Greater' }]
  act(() => root.render(<ItemCard data={{ name: 'Orb', stat_block: { variants } }} onVariantChange={(i) => picked.push(i)} />))
  const press = (el) => {
    const e = new dom.window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
    act(() => { el.dispatchEvent(e) })
    return e.defaultPrevented
  }
  assert.strictEqual(press(document.querySelector('.Markdown__table')), false)
  assert.deepStrictEqual(picked, [])
  assert.strictEqual(press(document.querySelector('[role=radio]')), true)
  assert.deepStrictEqual(picked, [1])
})
