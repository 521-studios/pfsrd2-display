import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { JSDOM } from 'jsdom'
import { renderToStaticMarkup } from 'react-dom/server'
import { DisplayProvider } from '../../context/DisplayContext.js'
import { buildChangedPaths } from '../../shared/patches.js'
import Ability from './Ability.js'

const breath = {
  name: 'Breath Weapon',
  text: 'The drake deals **2d6 fire** damage (DC 22 basic Reflex save) & makes them frightened.',
  saving_throw: [{ dc: 22, save_type: 'Ref', basic: true }],
  damage: [{ formula: '2d6', damage_type: 'fire' }],
  links: [{ name: 'frightened', 'game-obj': 'Conditions', aonid: 1 }],
}
const at = (s, field = 'text', ability = breath) => ({ field, start: ability[field].indexOf(s), end: ability[field].indexOf(s) + s.length })
const spans = { '/a/saving_throw/0': at('DC 22'), '/a/damage/0': at('2d6') }
const render = (display, ability = breath) => renderToStaticMarkup(
  <DisplayProvider value={{ onOpenLink: () => {}, ...display }}><Ability ability={ability} i={0} basePath="/a" /></DisplayProvider>)
const editing = { onEdit: () => {}, editLabel: (p) => `${p} "x", change`, editSpan: (p) => spans[p] || null }
const buttons = (html) => [...new JSDOM(html).window.document.querySelectorAll('.Monster__edit')]

describe('Ability edit buttons', () => {
  it('sit in the sentence, with no stat line, and leave the text and links alone', () => {
    const html = render(editing)
    assert.deepStrictEqual(buttons(html).map((b) => [b.textContent, b.getAttribute('data-edit'), b.getAttribute('aria-label')]),
      [['2d6', '/a/damage/0', '/a/damage/0 "x", change'], ['DC 22', '/a/saving_throw/0', '/a/saving_throw/0 "x", change']])
    const plain = render({})
    const text = (h) => new JSDOM(h).window.document.body.textContent
    assert.strictEqual(text(html), text(plain))
    assert.ok(!plain.includes('Monster__edit'))
    assert.match(html, /data-link="0">frightened/)
    assert.doesNotMatch(html, /[\uE000\uE001]/)
  })

  it('go on the stat line when the sentence has no one place for the number', () => {
    const html = render({ ...editing, editSpan: (p) => (p.includes('damage') ? spans[p] : null) })
    assert.match(html, /Save<\/strong> <button[^>]*><span>basic DC 22 Ref<\/span><\/button>/)
    assert.deepStrictEqual(buttons(html).map((b) => b.textContent), ['basic DC 22 Ref', '2d6'])
    const both = render({ ...editing, editSpan: null })
    assert.deepStrictEqual(buttons(both).map((b) => b.textContent), ['basic DC 22 Ref', '2d6 fire'])
  })

  it('never appear twice for one number', () => {
    const two = { ...breath, saving_throw: [...breath.saving_throw, { dc: 5 }] }
    assert.deepStrictEqual(buttons(render(editing, two)).map((b) => b.textContent), ['basic DC 22 Ref', 'DC 5', '2d6'])
  })

  it('print no line for a number that cannot be edited', () => {
    assert.strictEqual(render({ ...editing, editLabel: () => null }), render({}))
  })

  it('sit inside the highlight of a changed number', () => {
    const data = { a: breath }
    const changedPaths = buildChangedPaths([{ template_name: 'Mine & yours', operations: [{ op: 'replace', path: '/a/saving_throw/0/dc', value: 22 }] }], data)
    const [damage, dc] = buttons(render({ ...editing, changedPaths }))
    assert.strictEqual(dc.parentElement.className, 'Monster__changed')
    assert.strictEqual(dc.parentElement.title, 'Modified by Mine & yours')
    assert.notStrictEqual(damage.parentElement.className, 'Monster__changed')
  })

  it('keep the same button, and its focus, when the editor opens', async () => {
    const { window } = new JSDOM('<div id="root"></div>')
    Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true })
    const { createRoot } = await import('react-dom/client')
    const root = createRoot(window.document.getElementById('root'))
    const opened = []
    const show = (path) => React.act(() => root.render(
      <DisplayProvider value={{ ...editing, onEdit: (p) => opened.push(p), editing: path }}><Ability ability={breath} i={0} basePath="/a" /></DisplayProvider>))
    await show(null)
    const dc = window.document.querySelectorAll('.Monster__edit')[1]
    dc.focus()
    dc.click()
    assert.deepStrictEqual(opened, ['/a/saving_throw/0'])
    await show(opened[0])
    assert.strictEqual(window.document.activeElement, dc)
    assert.strictEqual(dc.getAttribute('aria-expanded'), 'true')
    await show(null)
    assert.strictEqual(dc.getAttribute('aria-expanded'), 'false')
    await React.act(() => root.unmount())
    delete globalThis.window
    delete globalThis.document
  })
})
