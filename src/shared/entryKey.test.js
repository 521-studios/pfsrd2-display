import { test } from 'node:test'
import assert from 'node:assert/strict'
import { entryKey } from './entryKey.js'

test('entryKey: the entry id first, then the game id, from a row or an entry document', () => {
  assert.equal(entryKey({ entry_id: 'e', game_id: 'g' }), 'e')
  assert.equal(entryKey({ game_id: 'g' }), 'g')
  assert.equal(entryKey({ 'entry-id': 'e', 'game-id': 'g' }), 'e')
  assert.equal(entryKey({ 'game-id': 'g' }), 'g')
  assert.equal(entryKey({ name: 'custom' }), undefined)
  assert.equal(entryKey(null), undefined)
})
