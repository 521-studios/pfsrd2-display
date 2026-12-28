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
const { default: TemplateStatBlock } = await import('./TemplateStatBlock.js')

const container = document.querySelector('div')
const root = createRoot(container)
after(() => {
  act(() => root.unmount())
  dom.window.close()
})

const adjustments = [{ hp_increase: '10', starting_level: '1 or lower' }]
const tablesOf = (template) => {
  act(() => root.render(<TemplateStatBlock key={template.name} template={template} />))
  act(() => container.querySelector('.Monster__template-title').click())
  return container.querySelectorAll('table').length
}

it('an opened template or family prints its table once (3sg)', () => {
  assert.strictEqual(tablesOf({ name: 'Elite', text: 'Stronger.', monster_template: { adjustments } }), 1)
  const text = '| Starting Level | HP Increase |\n|---|---|\n| 1 or lower | 10 |'
  assert.strictEqual(tablesOf({ name: 'Ravener', sections: [{ name: 'Creating', text }], monster_family: { adjustments } }), 1)
})
