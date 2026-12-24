import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import CreatureSearch from './CreatureSearch.js'

// Render-level tests only reach the initial (pre-effect) markup — renderToStaticMarkup
// doesn't run effects. The debounced fetch, stale-response guard, and result
// rendering are covered in CreatureSearch.interactive.test.js (jsdom) and the
// Playwright spec. Here we pin the static contract: the input and its hooks.
describe('CreatureSearch (render)', () => {
  const noop = () => {}

  it('renders the search input with the test hook and default placeholder', () => {
    const html = renderToStaticMarkup(<CreatureSearch search={noop} onSelect={noop} />)
    assert.match(html, /class="CreatureSearch"/)
    assert.match(html, /class="CreatureSearch__input"/)
    assert.match(html, /data-testid="creature-search"/)
    assert.match(html, /placeholder="Search creatures/)
  })

  it('puts the search box before the filters, and the filters before the results (l3lt)', () => {
    const html = renderToStaticMarkup(<CreatureSearch search={noop} onSelect={noop} levelFilter suggestTraits={noop} />)
    const input = html.indexOf('class="CreatureSearch__input"')
    const filters = html.indexOf('CreatureSearch__filters')
    const results = html.indexOf('class="CreatureSearch__results"')
    assert.ok(input >= 0 && filters >= 0 && results >= 0, html)
    assert.ok(input < filters && filters < results, `input ${input}, filters ${filters}, results ${results}`)
  })

  it('honors a custom placeholder', () => {
    const html = renderToStaticMarkup(
      <CreatureSearch search={noop} onSelect={noop} placeholder="Find a monster" />,
    )
    assert.match(html, /placeholder="Find a monster"/)
  })

  it('shows no results or status before any query is typed', () => {
    const html = renderToStaticMarkup(<CreatureSearch search={noop} onSelect={noop} />)
    assert.doesNotMatch(html, /CreatureSearch__result"/) // no result rows
    assert.doesNotMatch(html, /Searching/) // not loading at rest
  })

  it('renders no trait filter without suggestTraits, and one with it', () => {
    const bare = renderToStaticMarkup(<CreatureSearch search={noop} onSelect={noop} />)
    assert.doesNotMatch(bare, /CreatureSearch-trait-input/)
    const filtered = renderToStaticMarkup(
      <CreatureSearch search={noop} onSelect={noop} suggestTraits={noop} />,
    )
    assert.match(filtered, /data-testid="CreatureSearch-trait-input"/)
  })
})

describe('CreatureSearch level filter (render)', () => {
  const noop = () => {}
  it('shows the level inputs only when levelFilter is set', () => {
    const bare = renderToStaticMarkup(<CreatureSearch search={noop} onSelect={noop} />)
    assert.doesNotMatch(bare, /CreatureSearch-level-min/)
    const withLevel = renderToStaticMarkup(<CreatureSearch search={noop} onSelect={noop} levelFilter />)
    assert.match(withLevel, /data-testid="CreatureSearch-level-min"/)
    assert.match(withLevel, /data-testid="CreatureSearch-level-max"/)
  })
})
