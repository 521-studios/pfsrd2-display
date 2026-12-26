import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  parseMultipartResponse,
  mergePatches,
  appliedTemplates,
  listTemplates,
  applyTemplate,
} from './templates.js'

// A minimal fake of the multipart body POST /templates/apply returns.
function fakeApplyResponse({ ok = true, status = 200, patches, creature } = {}) {
  const body = [
    '--BOUNDARY',
    'Content-Disposition: form-data; name="patches"',
    '',
    JSON.stringify(patches),
    '--BOUNDARY',
    'Content-Disposition: form-data; name="creature"',
    '',
    JSON.stringify(creature),
    '--BOUNDARY--',
  ].join('\n')
  return { ok, status, text: async () => body }
}

test('parseMultipartResponse pulls out the patches and creature parts', async () => {
  const res = fakeApplyResponse({
    patches: { applied_patches: [{ op: 'replace' }] },
    creature: { name: 'Elite Goblin' },
  })
  const { patches, creature } = await parseMultipartResponse(res)
  assert.deepEqual(patches, { applied_patches: [{ op: 'replace' }] })
  assert.deepEqual(creature, { name: 'Elite Goblin' })
})

test('mergePatches flattens the stack and tags each group with its template name', () => {
  const stack = [
    { template: { name: 'Elite' }, patches: { applied_patches: [{ path: '/a' }, { path: '/b' }] } },
    { template: { name: 'Fire' }, patches: { applied_patches: [{ path: '/c' }] } },
  ]
  const merged = mergePatches(stack)
  assert.equal(merged.length, 3)
  assert.deepEqual(merged.map((g) => g.template_name), ['Elite', 'Elite', 'Fire'])
  assert.deepEqual(merged.map((g) => g.path), ['/a', '/b', '/c'])
})

test('mergePatches returns null when nothing changed', () => {
  assert.equal(mergePatches([]), null)
  assert.equal(mergePatches(null), null)
  // an entry with no applied_patches contributes nothing
  assert.equal(mergePatches([{ template: { name: 'X' }, patches: {} }]), null)
})

test('listTemplates paginates until the reported total and sorts by name', async () => {
  const page1 = { results: [{ game_id: '3', name: 'Weak' }, { game_id: '1', name: 'Elite' }], total: 3 }
  const page2 = { results: [{ game_id: '2', name: 'Giant' }], total: 3 }
  const calls = []
  const get = async (path) => {
    calls.push(path)
    return path.includes('offset=0') ? page1 : page2
  }
  const out = await listTemplates({ get, edition: 'remastered', pageSize: 2 })
  assert.deepEqual(out.map((t) => t.name), ['Elite', 'Giant', 'Weak']) // sorted
  assert.equal(calls.length, 2) // two pages fetched
  assert.match(calls[0], /applicable_to=remastered/)
})

test('listTemplates asks for families that apply as templates, and drops the rest after paging (0kbv)', async () => {
  const family = (name, attrs) => ({ game_id: name, name, type: 'monster_families', attrs })
  const pages = [
    { results: [family('Goblin'), family('Ghost', { applies_as_template: true })], total: 4 },
    { results: ['Elite', 'Weak'].map((name) => ({ game_id: name, name, type: 'monster_templates' })), total: 4 },
  ]
  const calls = []
  const get = async (path) => pages[calls.push(path) - 1]
  const out = await listTemplates({ get, edition: 'legacy', pageSize: 2 })
  assert.deepEqual(out.map((t) => t.name), ['Elite', 'Ghost', 'Weak'])
  assert.equal(calls.length, 2) // the dropped family still counted toward the page and the total
  assert.match(calls[0], /type=monster_templates&type=monster_families&applies_as_template=true&/)
})

test('listTemplates stops when a short page arrives even if total is missing', async () => {
  let n = 0
  const get = async () => {
    n++
    return { results: [{ game_id: 'a', name: 'Only' }] } // 1 < pageSize, no total
  }
  const out = await listTemplates({ get, edition: 'legacy', pageSize: 20 })
  assert.equal(out.length, 1)
  assert.equal(n, 1) // did not loop forever on a missing total
})

test('listTemplates keeps paging on a FULL page with no total (relies on short-page)', async () => {
  // A full page with no `total` must NOT be treated as done — otherwise a second
  // page of results is silently dropped. Fetch until the short page terminates.
  const pages = [
    { results: [{ game_id: '1', name: 'A' }, { game_id: '2', name: 'B' }] }, // full, no total
    { results: [{ game_id: '3', name: 'C' }] }, // short → stop
  ]
  let i = 0
  const get = async () => pages[i++]
  const out = await listTemplates({ get, edition: 'remastered', pageSize: 2 })
  assert.deepEqual(out.map((t) => t.name), ['A', 'B', 'C'])
  assert.equal(i, 2) // both pages fetched
})

test('applyTemplate posts the body and returns the parsed result; selections optional', async () => {
  let sent = null
  const post = async (body) => {
    sent = JSON.parse(body)
    return fakeApplyResponse({ patches: { applied_patches: [] }, creature: { name: 'Weak Goblin' } })
  }
  const { creature } = await applyTemplate({ post, creature: { name: 'Goblin' }, templateGameId: 'T:1' })
  assert.equal(creature.name, 'Weak Goblin')
  assert.deepEqual(sent, { creature: { name: 'Goblin' }, template_game_id: 'T:1' }) // no selections key
})

test('applyTemplate includes selections when provided', async () => {
  let sent = null
  const post = async (body) => {
    sent = JSON.parse(body)
    return fakeApplyResponse({ patches: {}, creature: {} })
  }
  await applyTemplate({ post, creature: { name: 'G' }, templateGameId: 'T:2', selections: [{ id: 's', pick: 1 }] })
  assert.deepEqual(sent.selections, [{ id: 's', pick: 1 }])
})

test('applyTemplate throws on a non-ok response', async () => {
  const post = async () => ({ ok: false, status: 403, text: async () => '' })
  await assert.rejects(
    () => applyTemplate({ post, creature: {}, templateGameId: 'T:3' }),
    /Template apply failed: 403/,
  )
})

test('applyTemplate fetches the template full entry via get and returns it as templateData', async () => {
  const post = async () => fakeApplyResponse({ patches: {}, creature: { name: 'X' } })
  let asked = null
  const get = async (path) => {
    asked = path
    return { name: 'Elite', monster_template: { adjustments: [] } }
  }
  const { templateData } = await applyTemplate({ post, get, creature: {}, templateGameId: 'MT:9' })
  assert.equal(asked, '/entries/MT:9/full') // library builds the full-entry path
  assert.equal(templateData.name, 'Elite')
})

test('applyTemplate unwraps a { entry } wrapper and tolerates a get failure', async () => {
  const post = async () => fakeApplyResponse({ patches: {}, creature: {} })
  const wrapped = await applyTemplate({
    post, creature: {}, templateGameId: 'T:1',
    get: async () => ({ entry: { name: 'Wrapped' } }),
  })
  assert.equal(wrapped.templateData.name, 'Wrapped') // unwrapped

  const failed = await applyTemplate({
    post, creature: {}, templateGameId: 'T:1',
    get: async () => { throw new Error('boom') },
  })
  assert.equal(failed.templateData, null) // failure → null, no throw
})

test('applyTemplate without get leaves templateData null (back-compat)', async () => {
  const post = async () => fakeApplyResponse({ patches: {}, creature: {} })
  const { templateData } = await applyTemplate({ post, creature: {}, templateGameId: 'T:1' })
  assert.equal(templateData, null)
})

test('appliedTemplates collects each entry.templateData, drops nulls, null when empty', () => {
  assert.equal(appliedTemplates([]), null)
  assert.equal(appliedTemplates(null), null)
  assert.equal(appliedTemplates([{ templateData: null }, { patches: {} }]), null) // none present
  const out = appliedTemplates([
    { templateData: { name: 'A' } },
    { templateData: null }, // a failed fetch is skipped
    { templateData: { name: 'B' } },
  ])
  assert.deepEqual(out, [{ name: 'A' }, { name: 'B' }])
})
