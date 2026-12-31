import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import TemplatePicker from './TemplatePicker.js'

// Static-render contract (the interactive apply/remove is e2e-covered via the
// harness in e2e/template-apply.spec.js). Pins the dropdown, the option list,
// the applied-stack tags, and the test hooks a spec targets.
describe('TemplatePicker (render)', () => {
  const noop = () => {}
  const templates = [
    { game_id: 'T:1', name: 'Elite' },
    { game_id: 'T:2', name: 'Weak' },
  ]

  it('renders the select with an option per template + the test hook', () => {
    const html = renderToStaticMarkup(<TemplatePicker templates={templates} onApply={noop} />)
    assert.match(html, /data-testid="template-select"/)
    assert.match(html, /<select[^>]*aria-label="Templates:"/)
    assert.match(html, /<option value="T:1">Elite<\/option>/)
    assert.match(html, /<option value="T:2">Weak<\/option>/)
    assert.match(html, /\+ Add template/)
  })

  it('an option is the template\'s entry id when it has one (quck)', () => {
    const html = renderToStaticMarkup(<TemplatePicker templates={[{ entry_id: 'e-1', game_id: 'T:1', name: 'Elite' }]} onApply={noop} />)
    assert.match(html, /<option value="e-1">Elite<\/option>/)
  })

  it('puts families in a group after the templates (0kbv)', () => {
    const html = renderToStaticMarkup(
      <TemplatePicker
        templates={[
          { entry_id: 'f', name: 'Ghost', type: 'monster_families', source: 'Bestiary' },
          { entry_id: 't', name: 'Ghost', type: 'monster_templates', source: 'Book of the Dead' },
          { entry_id: 'g', name: 'Ghoul', type: 'monster_families' },
        ]}
        onApply={noop}
      />,
    )
    assert.match(
      html,
      /<option value="t">Ghost<\/option><optgroup label="Families"><option value="f">Ghost \(Bestiary\)<\/option><option value="g">Ghoul<\/option><\/optgroup><\/select>/,
    )
    assert.doesNotMatch(renderToStaticMarkup(<TemplatePicker templates={templates} onApply={noop} />), /optgroup/)
  })

  it('shows "Applying…" and disables the select while loading', () => {
    const html = renderToStaticMarkup(<TemplatePicker templates={templates} onApply={noop} loading />)
    assert.match(html, /Applying/)
    assert.match(html, /disabled/)
  })

  it('renders a tag per applied stack entry, each with its remove', () => {
    const stack = [{ template: { name: 'Elite' } }, { template: { name: 'Fire' } }]
    const html = renderToStaticMarkup(
      <TemplatePicker templates={templates} stack={stack} onApply={noop} onRemove={noop} onClearAll={noop} />,
    )
    assert.match(html, /Elite/)
    assert.match(html, /Fire/)
    assert.match(html, /Clear all/) // shown because stack length > 1
    assert.equal((html.match(/data-testid="template-remove"/g) || []).length, 2)
    assert.match(html, /aria-label="Remove Elite"/)
    // 1ro0: native buttons, so keyboard + screen readers can operate them
    assert.match(html, /<button type="button" class="TemplatePicker__remove" data-testid="template-remove" aria-label="Remove Fire">/)
    assert.match(html, /<button type="button" class="TemplatePicker__clear">Clear all<\/button>/)
  })

  it('reads out an error, and has no alert without one (0erc7)', () => {
    const alert = (error) => renderToStaticMarkup(<TemplatePicker onApply={noop} error={error} />).match(/role="alert"[^>]*>([^<]*)/)?.[1]
    assert.equal(alert('Try again.'), 'Try again.')
    assert.equal(alert(null), undefined)
  })

  it('renders no stack region when nothing is applied', () => {
    const html = renderToStaticMarkup(<TemplatePicker templates={templates} onApply={noop} />)
    assert.doesNotMatch(html, /TemplatePicker__stack/)
    assert.doesNotMatch(html, /Clear all/)
  })
})
