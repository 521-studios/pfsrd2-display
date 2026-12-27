import { it } from 'node:test'
import assert from 'node:assert'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Hitpoints from './Hitpoints.js'

const text = (thresholds) => renderToStaticMarkup(<Hitpoints hp={{ hp: 90, thresholds }} />).replace(/<[^>]+>/g, '')

it('a troop prints its thresholds in squares or segments, as its book does (nmkf)', () => {
  assert.strictEqual(text([{ value: 60, segments: 3 }, { value: 30, segments: 2 }]), 'HP 90; Thresholds 60 (3 segments), 30 (2 segments)')
  assert.strictEqual(text([{ value: 60, squares: 12 }, { value: 30, squares: 8 }]), 'HP 90; Thresholds 60 (12 squares), 30 (8 squares)')
  assert.strictEqual(text([{ value: 60 }, { value: 30 }]), 'HP 90; Thresholds 60, 30')
})
