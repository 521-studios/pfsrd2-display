import { describe, it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Markdown from './Markdown.js'
import Action from '../creatures/components/Action.js'

// Render-level tests for the two rendering modes the public Markdown export
// supports. The distinction matters: inline is for short flavor strings inside a
// stat block; block is for multi-paragraph prose (an encounter description).
describe('Markdown', () => {
  it('renders inline by default: a <span>, paragraphs stripped', () => {
    const html = renderToStaticMarkup(<Markdown text="hello **world**" />)
    assert.match(html, /^<span class="Markdown"/)
    assert.match(html, /<strong>world<\/strong>/)
    assert.doesNotMatch(html, /<p>/) // inline strips paragraph wrapping
  })

  it('renders block prose: a <div>, paragraphs and headings preserved', () => {
    const html = renderToStaticMarkup(
      <Markdown block text={'# The Vault\n\nFirst para.\n\nSecond para.'} />,
    )
    assert.match(html, /class="Markdown Markdown--block"/)
    assert.match(html, /<h1>The Vault<\/h1>/)
    // Two separate paragraphs survive (inline mode would have collapsed them).
    assert.strictEqual((html.match(/<p>/g) || []).length, 2)
  })

  it('renders nothing for empty text', () => {
    assert.strictEqual(renderToStaticMarkup(<Markdown text="" />), '')
    assert.strictEqual(renderToStaticMarkup(<Markdown text={undefined} block />), '')
  })
})

// A creature another user wrote must not make the reader's browser fetch from a site (4bwx).
describe('Markdown images', () => {
  it('draws no image, but keeps the action icons', () => {
    for (const block of [false, true]) {
      const html = renderToStaticMarkup(<Markdown block={block} text={'![x](https://example.com/a.png) ![y][r] [#] Strike\n\n[r]: https://example.com/b.png'} />)
      assert.doesNotMatch(html, /<img/)
      assert.match(html, /aria-label="One Action"/)
    }
  })
})

// lh6d: an icon that ended the text was followed by "undefined".
describe('Markdown action icons', () => {
  it('draws each icon and nothing else', () => {
    const html = renderToStaticMarkup(<Markdown text='takes [##] or [#][@]' />)
    assert.deepStrictEqual([...html.matchAll(/aria-label="([^"]+)"/g)].map((m) => m[1]), ['Two Actions', 'One Action', 'Reaction'])
    assert.strictEqual(html.replace(/<[^>]+>/g, ''), 'takes D or AR')
  })

  it('draws an icon once inside an unclosed bracket', () => {
    const html = renderToStaticMarkup(<Markdown text='[x [@]' />)
    assert.strictEqual((html.match(/role="img"/g) || []).length, 1)
  })

  it('draws the same mark as the stat block (37xg)', () => {
    for (const [mark, name] of Object.entries({ '[#]': 'One Action', '[##]': 'Two Actions', '[###]': 'Three Actions', '[@]': 'Reaction', '[-]': 'Free Action' })) {
      assert.ok(renderToStaticMarkup(<Markdown text={mark} />).includes(renderToStaticMarkup(<Action name={name} tight />)), name)
    }
  })
})

describe('tables with a blank header row (xaad)', () => {
  const table = (...rows) => renderToStaticMarkup(<Markdown text={['Text.', '', '|  |  |', '| --- | --- |', ...rows].join('\n')} />)

  it('makes the first row the header', () => {
    const html = table('| **1d8** | Effect |', '| 1 | Red |')
    assert.match(html, /<thead>\s*<tr>\s*<th><strong>1d8<\/strong><\/th>\s*<th>Effect<\/th>/)
    assert.strictEqual(html.match(/<tr>/g).length, 2)
  })

  it('lets a heading break after a slash', () => {
    assert.match(table('| HP/Level | **Fast Healing/Resistance** |', '| 1/2 | a/b |'), /<th>HP\/\u200BLevel<\/th>\s*<th><strong>Fast Healing\/\u200BResistance<\/strong><\/th>[^]*<td>1\/2<\/td>\s*<td>a\/b<\/td>/)
  })

  it('leaves a link in a heading alone', () => {
    const html = table('| [Rules](https://example.com/a/b) | [GM](/gm) |', '| 1 | Red |')
    assert.match(html, /<th><a href="https:\/\/example\.com\/a\/b">Rules<\/a><\/th>\s*<th><a href="\/gm">/)
    assert.doesNotMatch(table('| https://example.com/a/b | example.com/a |', '| 1 | Red |'), /\u200B/)
  })

  it('leaves a first row that is a roll, or has fewer cells, as data', () => {
    for (const row of ['| 1–45 | No mutation |', '| 1-45 | No mutation |', '| 1 | Red |', '| **2–5** | Casts |', '| Thin Items |']) assert.match(table(row), /<td>/)
  })
})

it('wraps a table so it can scroll inside the record, in both modes (fppg)', () => {
  for (const block of [false, true]) {
    const html = renderToStaticMarkup(<Markdown block={block} text={'Before.\n\n| A |\n| --- |\n| 1 |\n\nAfter.'} />)
    assert.match(html, /<div class="Markdown__table" tabindex="0" role="group" aria-label="Table"><table>[^]*<\/table><\/div>[^]*After\./)
  }
})
