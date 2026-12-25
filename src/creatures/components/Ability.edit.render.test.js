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
const editing = { onEdit: () => {}, editLabel: (p) => (p === '/a' ? null : `${p} "x", change`), editSpan: (p) => spans[p] || null }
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
    assert.match(html, /<span class="Markdown__joined">\(<button[^>]*>DC 22<\/button><\/span> basic/)
    assert.doesNotMatch(html, /[\uE000\uE001]/)
  })

  it('go on the stat line when the sentence has no one place for the number', () => {
    const html = render({ ...editing, editSpan: (p) => (p.includes('damage') ? spans[p] : null) })
    assert.match(html, /Save<\/strong> <button[^>]*><span>DC 22 basic Reflex<\/span><\/button>/)
    assert.deepStrictEqual(buttons(html).map((b) => b.textContent), ['DC 22 basic Reflex', '2d6'])
    const both = render({ ...editing, editSpan: null })
    assert.deepStrictEqual(buttons(both).map((b) => b.textContent), ['DC 22 basic Reflex', '2d6 fire'])
  })

  it('never appear twice for one number', () => {
    const two = { ...breath, saving_throw: [...breath.saving_throw, { dc: 5 }] }
    assert.deepStrictEqual(buttons(render(editing, two)).map((b) => b.textContent), ['DC 22 basic Reflex', 'DC 5', '2d6'])
  })

  it('go on the stat line when a span is unusable', () => {
    const lined = ['DC 22 basic Reflex', '2d6']
    const dc = at('DC 22')
    for (const bad of [{ ...dc, field: 'effect' }, { ...dc, field: 'name' }, { ...dc, start: -1 }, { ...dc, end: 999 }, { ...dc, end: dc.start }, { ...dc, start: undefined }]) {
      const html = render({ ...editing, editSpan: (p) => (p.includes('damage') ? spans[p] : bad) })
      assert.deepStrictEqual(buttons(html).map((b) => b.textContent), lined, JSON.stringify(bad))
    }
    // Overlapping: the first keeps its place.
    const over = render({ ...editing, editSpan: (p) => (p.includes('damage') ? { ...dc, start: dc.start + 1 } : dc) })
    assert.deepStrictEqual(buttons(over).map((b) => b.textContent), ['2d6 fire', 'DC 22'])
    // Text that already holds a mark.
    const odd = { ...breath, text: `\uE000${breath.text}` }
    assert.deepStrictEqual(buttons(render(editing, odd)).map((b) => b.textContent), ['DC 22 basic Reflex', '2d6 fire'])
  })

  it('leave a link beside the number alone, and make none inside it', () => {
    const link = (name) => ({ name, 'game-obj': 'Skills', aonid: 2 })
    const beside = { ...breath, text: 'Each creature attempts a DC 22 Fortitude save.', damage: undefined, links: [link('Fortitude')] }
    const span = (ability) => ({ ...editing, editSpan: () => at('DC 22', 'text', ability) })
    const html = render(span(beside), beside)
    assert.match(html, /DC 22<\/button> <button type="button" class="Monster__link" data-link="0">Fortitude<\/button>/)
    const inside = { ...beside, links: [link('DC')] }
    const [dc, ...rest] = buttons(render(span(inside), inside))
    assert.deepStrictEqual([dc.textContent, dc.querySelector('button'), rest.length], ['DC 22', null, 0])
  })

  it('nest correctly when two numbers touch', () => {
    const touching = { ...breath, text: 'Deals (DC 22/2d6 fire).' }
    const html = render({ ...editing, editSpan: (p) => at(p.includes('damage') ? '2d6 fire' : 'DC 22', 'text', touching) }, touching)
    assert.match(html, /<span class="Markdown__joined">\(<button[^>]*>DC 22<\/button>\/<\/span><span class="Markdown__joined"><button[^>]*>2d6 fire<\/button>\)\.<\/span>/)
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

  it('leave the other mentions of a changed number highlighted but not buttons', () => {
    const twice = { ...breath, failure: 'It tries another DC 22 save.' }
    const changedPaths = buildChangedPaths([{ operations: [{ op: 'replace', path: '/a/saving_throw/0/dc', value: 22 }] }], { a: twice })
    const html = render({ ...editing, changedPaths }, twice)
    assert.deepStrictEqual(buttons(html).map((b) => b.textContent), ['2d6', 'DC 22'])
    assert.strictEqual([...html.matchAll(/class="Monster__changed"/g)].length, 2)
  })

  it('keep a button that covers more than the changed number whole', () => {
    const changedPaths = buildChangedPaths([{ operations: [{ op: 'replace', path: '/a/saving_throw/0/dc', value: 22 }] }], { a: breath })
    const html = render({ ...editing, changedPaths, editSpan: (p) => (p.includes('damage') ? spans[p] : at('(DC 22 basic')) })
    assert.deepStrictEqual(buttons(html).map((b) => b.textContent), ['2d6', '(DC 22 basic'])
    assert.strictEqual([...html.matchAll(/class="Monster__changed"/g)].length, 1)
  })

  it('keep the same button, and its focus, when the editor opens', async () => {
    const { window } = new JSDOM('<div id="root"></div>')
    Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true })
    // Node 21+ has a global navigator; Node 20 (CI) doesn't, and react-dom reads it.
    if (typeof navigator === 'undefined') globalThis.navigator = window.navigator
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
    if (globalThis.navigator === window.navigator) delete globalThis.navigator
  })
})
