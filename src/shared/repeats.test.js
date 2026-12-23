import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mergeRepeats, sumSigned, times, joinSigns, noteWithCount } from './repeats.js'

describe('kmlf repeats', () => {
  it('merges runs of identical entries, keeping the first index', () => {
    const r = mergeRepeats([{ f: '1d6' }, { f: '+2', n: 'Elite' }, { f: '+2', n: 'Elite' }, { f: '1d6' }])
    assert.deepEqual(r.map((x) => [x.index, x.count]), [[0, 1], [2, 2], [3, 1]]) // a run's last index
    assert.equal(mergeRepeats(['a', 'b', 'a']).length, 3) // consecutive only
  })
  it('sums a leading signed number; leaves others alone', () => {
    assert.equal(sumSigned('+2', 2), '+4')
    assert.equal(sumSigned('+4 damage (Elite, limited use)', 2), '+8 damage (Elite, limited use)')
    assert.equal(sumSigned('–2', 3), '−6')
    assert.equal(sumSigned('1d6', 2), '1d6')
    assert.equal(sumSigned('+1d6+2', 2), '+1d6+2')
    assert.equal(sumSigned('+1.5', 2), '+1.5')
    assert.equal(sumSigned('-1', 2), '−2')
    assert.equal(sumSigned('+2', 1), '+2')
    assert.equal(times(2), ' (×2)')
    assert.equal(times(1), '')
  })
  it('joins a sign to its number so it never wraps alone', () => {
    const S = (x) => `<span class="Markdown__signed">${x}</span>`
    assert.equal(joinSigns('takes a –1 status penalty'), `takes a ${S('–1')} status penalty`)
    assert.equal(joinSigns('<p>-2 to AC</p>'), `<p>${S('-2')} to AC</p>`)
    assert.equal(joinSigns('<a href="/x-1" title="pg -1">2-1</a>'), '<a href="/x-1" title="pg -1">2-1</a>') // tags and 2-1 untouched
    assert.equal(joinSigns('<code>x -1</code> a -1'), `<code>x -1</code> a ${S('-1')}`)
  })
})

describe('Design #91: the count sits with the template name after a summed number', () => {
  it('spell notes', () => {
    assert.equal(noteWithCount('+4 damage (Elite, limited use)', 2), '+8 damage (Elite ×2, limited use)')
    assert.equal(noteWithCount('+2 (Elite)', 3), '+6 (Elite ×3)')
    assert.equal(noteWithCount('+2', 2), '+4 (×2)')
    assert.equal(noteWithCount('immune to fear', 2), 'immune to fear (×2)')
    assert.equal(noteWithCount('+4 damage', 1), '+4 damage')
  })
})
