import { describe, it, after, afterEach } from 'node:test'
import assert from 'node:assert'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'

const dom = new JSDOM('<!doctype html><html><body><div></div></body></html>')
globalThis.window = dom.window
globalThis.document = dom.window.document
if (typeof navigator === 'undefined') globalThis.navigator = dom.window.navigator
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const { default: CreatureStatBlock } = await import('../creatures/CreatureStatBlock.js')
const { default: HazardStatBlock } = await import('../hazards/HazardStatBlock.js')
const { default: AfflictionStatBlock } = await import('../afflictions/AfflictionStatBlock.js')

const link = (obj, name, aonid) => ({ type: 'link', 'game-obj': obj, aonid, name })
const spell = (name, aonid) => ({ name, links: [link('Spells', name, aonid)] })
const creature = (name = 'Witch', first = spell('fear', 1)) => ({
  name, type: 'creature', schema_version: 1.4,
  stat_block: {
    creature_type: { level: 1, traits: [], knowledge: [{ name: 'Humanoid', dc: 15, skills: [{ name: 'Society', link: link('Skills', 'Society', 9) }] }] },
    senses: { perception: { value: 7 } },
    statistics: { skills: [{ name: 'Arcana', value: 5, link: link('Skills', 'Arcana', 8) }] },
    defense: { ac: { value: 15 }, saves: { fort: { value: 6 }, ref: { value: 9 }, will: { value: 5 } }, hitpoints: [{ hp: 24, immunities: [{ name: 'blinded', link: link('Conditions', 'blinded', 7) }] }] },
    offense: { offensive_actions: [
      { offensive_action_type: 'spells', spells: { name: 'Occult Spells', spell_list: [{ level_text: '2nd', spells: [first, spell('slow', 2)] }, { level_text: '1st', spells: [spell('fear', 1), spell('haste', 3)] }] } },
      { offensive_action_type: 'ability', ability: { name: 'Hex', text: 'The target is frightened 1.', links: [link('Conditions', 'frightened', 4)] } },
    ] },
  },
  sections: [{ name, text: 'Some cast fear.', links: [link('Spells', 'fear', 1)] }],
})
const card = (obj, name, text) => (obj === 'Conditions' ? { name, 'game-obj': obj, text } : { name, 'game-obj': obj, [obj === 'Spells' ? 'spell' : 'skill']: { text } })
const routes = {
  '/entries/by-aonid/Spells/1': { entry: { entry_id: 'e-fear', game_id: 'shared' } },
  '/entries/by-aonid/Spells/2': { matches: [{ entry: { entry_id: 'e-old', name: 'Slow', source: 'Core Rulebook', edition: 'legacy' } }, { entry: { entry_id: 'e-new', name: 'Slow', source: 'Player Core', edition: 'remastered' } }] },
  '/entries/by-aonid/Conditions/4': { entry: { entry_id: 'e-fr' } },
  '/entries/by-aonid/Conditions/7': { entry: { entry_id: 'e-bl' } },
  '/entries/by-aonid/Skills/8': { entry: { entry_id: 'e-ar' } },
  '/entries/by-aonid/Skills/9': { entry: { entry_id: 'e-so' } },
  '/entries/e-old/full': card('Spells', 'Slow', 'You slow time.'),
  '/entries/e-fear/full': card('Spells', 'Fear', 'You plant fear.'),
  '/entries/e-new/full': card('Spells', 'Slow', 'You dilate time.'),
  '/entries/e-fr/full': card('Conditions', 'Frightened', 'You are gripped by fear.'),
  '/entries/e-bl/full': card('Conditions', 'Blinded', 'You cannot see.'),
  '/entries/e-ar/full': card('Skills', 'Arcana', 'You know magic.'),
  '/entries/e-so/full': card('Skills', 'Society', 'You know people.'),
}

describe('get: linked rules open in place', () => {
  const box = document.querySelector('div')
  let root = createRoot(box)
  const get = async (path) => routes[path] || null // null: how the harness's get answers a 404
  const show = (el) => act(async () => root.render(el))
  const names = (text, within = box) => [...within.querySelectorAll('.Monster__link')].filter((b) => b.textContent === text)
  const click = (b) => act(async () => b.click())
  const cards = (within = box) => [...within.querySelectorAll('.Monster__rule')]
  afterEach(() => { act(() => root.unmount()); root = createRoot(box) })
  after(() => {
    delete globalThis.window
    delete globalThis.document
    if (globalThis.navigator === dom.window.navigator) delete globalThis.navigator
    dom.window.close()
  })

  it('a name toggles its card inside its own line, and says whether it is open', async () => {
    await show(<CreatureStatBlock data={creature()} get={get} />)
    const lines = [['fear', '.Monster__spells', /You plant fear/], ['Arcana', '.Monster__skills', /You know magic/], ['Society', '.Monster__knowledge', /You know people/], ['blinded', '.Monster__hitpoints', /You cannot see/]]
    for (const [name, line, text] of lines) {
      const at = box.querySelector(line)
      const [b] = names(name, at)
      assert.equal(b.getAttribute('aria-expanded'), 'false')
      await click(b)
      assert.equal(b.getAttribute('aria-expanded'), 'true')
      assert.match(cards(at)[0].textContent, text)
      await click(b)
      assert.equal(cards().length, 0)
      assert.equal(b.getAttribute('aria-expanded'), 'false')
    }
  })

  it('a name in prose does the same, from the same button', async () => {
    await show(<CreatureStatBlock data={creature()} get={get} />)
    const [b] = names('frightened')
    assert.equal(b.getAttribute('aria-expanded'), 'false')
    await click(b)
    assert.ok(b.isConnected, 'focus stays on it')
    assert.equal(b.getAttribute('aria-expanded'), 'true')
    assert.match(cards(b.closest('.Monster__offense'))[0].textContent, /gripped by fear/)
    const [lore] = names('fear', box.querySelector('.Monster__sections'))
    await click(lore)
    assert.match(cards(box.querySelector('.Monster__sections'))[0].textContent, /You plant fear/)
    assert.equal(cards().length, 2, 'several open at once')
  })

  it('spells open under their rank, in printed order, and only the pressed one of two alike', async () => {
    await show(<CreatureStatBlock data={creature()} get={get} />)
    const entry = box.querySelector('.Monster__spells')
    const [first, second] = names('fear', entry)
    await click(second)
    assert.deepEqual([first, second].map((b) => b.getAttribute('aria-expanded')), ['false', 'true'])
    await click(first)
    await click(names('slow', entry)[0])
    const text = entry.textContent
    const at = [/2nd/, /You plant fear/, /slow is printed/, /1st/].map((re) => text.search(re))
    assert.deepEqual(at, [...at].sort((x, y) => x - y))
    assert.ok(text.lastIndexOf('You plant fear') > text.indexOf('1st'))
    await click(names('slow', entry)[0])
    await click(first)
    assert.equal(cards().length, 1)
    assert.equal(second.getAttribute('aria-controls'), cards()[0].id)
  })

  it('in rules text, opens under its line, list item or table, in printed order', async () => {
    const links = [link('Spells', 'fear', 1), link('Conditions', 'blinded', 7), link('Conditions', 'frightened', 4), link('Skills', 'Arcana', 8), link('Skills', 'Society', 9)]
    const text = 'See fear and blinded.\nStill the first.\n\nSecond.\n\n- frightened\n- plain\n\n| A |\n|---|\n| Arcana |\n\nLast, Society.'
    await show(<CreatureStatBlock data={{ ...creature(), sections: [{ name: 'Witch', text, links }] }} get={get} />)
    const prose = box.querySelector('.Monster__section-text')
    const before = prose.querySelector('.Markdown').textContent
    for (const n of ['Society', 'Arcana', 'frightened', 'blinded', 'fear']) await click(names(n, prose)[0])
    const read = prose.textContent
    const at = ['See fear', 'You plant fear.', 'You cannot see.', 'Still the first.', 'Second.', 'You are gripped', 'plain', 'You know magic.', 'Last,', 'You know people.'].map((x) => read.indexOf(x))
    assert.ok(!at.includes(-1))
    assert.deepEqual(at, [...at].sort((x, y) => x - y))
    assert.equal(cards(prose)[2].closest('li').textContent.startsWith('frightened'), true)
    assert.equal(prose.querySelector('table .Monster__rule'), null)
    for (const n of ['fear', 'Society', 'Arcana', 'frightened', 'blinded']) await click(names(n, prose)[0])
    assert.equal(cards().length, 0)
    assert.equal(prose.querySelector('.Markdown').textContent, before)
  })

  it("two printings: the creature's own edition, else it asks, and focus goes back to the name", async () => {
    const at = async (edition) => {
      await show(<CreatureStatBlock data={{ ...creature(), edition }} get={get} />)
      await click(names('slow')[0])
    }
    await at('legacy')
    assert.match(cards()[0].textContent, /You slow time/)
    await click(names('slow')[0])
    await at(undefined)
    const status = cards()[0].querySelector('[role="status"]')
    assert.equal(status.textContent, 'slow is printed in more than one book:')
    const [old, player] = cards()[0].querySelectorAll('.Monster__rule-button')
    assert.deepEqual([old.textContent, player.textContent], ['Core Rulebook, legacy', 'Player Core, remastered'])
    await click(player)
    assert.match(cards()[0].textContent, /You dilate time/)
    assert.equal(status.textContent, '')
    assert.equal(document.activeElement, names('slow')[0])
  })

  it('a rule that does not load says so, and Try again asks again; reopening a loaded one does not', async (t) => {
    t.mock.method(console, 'error', () => {})
    const asked = []
    let up = false
    const flaky = async (path) => { asked.push(path); return up ? get(path) : Promise.reject(new Error('down')) }
    await show(<CreatureStatBlock data={creature()} get={flaky} />)
    await click(names('fear')[0])
    assert.equal(box.querySelector('[role="alert"]').textContent, 'Couldn’t load fear.')
    assert.equal(cards()[0].textContent, 'Couldn’t load fear. Try again')
    up = true
    await click(box.querySelector('.Monster__rule-button'))
    assert.match(cards()[0].textContent, /You plant fear/)
    const sofar = asked.length
    await click(names('fear')[0])
    act(() => names('fear')[0].click()) // no wait: it is there at once
    assert.match(cards()[0].textContent, /You plant fear/)
    assert.equal(asked.length, sofar)
  })

  it('cards stack in printed order, whichever name was pressed first', async () => {
    const two = [link('Spells', 'fear', 1), link('Conditions', 'blinded', 7)]
    const order = (within) => cards(within).map((c) => (/You plant fear/.test(c.textContent) ? 'fear' : 'blinded'))
    for (const text of ['See fear and blinded.\n\nLast.', '- fear and blinded\n- other', '- fear and blinded\n  - sub\n- other']) {
      for (const pressed of [['fear', 'blinded'], ['blinded', 'fear']]) {
        await show(<CreatureStatBlock data={{ ...creature(), sections: [{ name: 'Witch', text, links: two }] }} get={get} />)
        const prose = box.querySelector('.Monster__section-text')
        for (const n of pressed) await click(names(n, prose)[0])
        assert.deepEqual(order(prose), ['fear', 'blinded'], `${text} ${pressed}`)
        const sub = prose.querySelector('li ul')
        if (sub) assert.ok(cards(prose)[1].compareDocumentPosition(sub) & 4)
        await show(null)
      }
    }
    await show(<CreatureStatBlock data={{ ...creature(), edition: 'legacy' }} get={get} />)
    const rank = box.querySelector('.Monster__spells')
    await click(names('slow', rank)[0])
    await click(names('fear', rank)[0])
    assert.ok(rank.textContent.indexOf('You plant fear') < rank.textContent.indexOf('You slow time'))
  })

  it('a line break inside a paragraph, list item or ability ends the line', async () => {
    const links = [link('Spells', 'fear', 1), link('Conditions', 'blinded', 7)]
    for (const text of ['Cast fear.  \nThen blinded.  \nMore.\n\nLast.', '- Cast fear.  \n  Then blinded.  \n  More.\n  - sub\n- Last.']) {
      const data = { ...creature(), sections: [{ name: 'Witch', text, links }] }
      Object.assign(data.stat_block.offense.offensive_actions[1].ability, { text, links })
      await show(<CreatureStatBlock data={data} get={get} />)
      const hex = [...box.querySelectorAll('strong')].find((b) => b.textContent === 'Hex').closest('div')
      for (const at of [box.querySelector('.Monster__section-text'), hex]) {
        for (const n of ['blinded', 'fear']) await click(names(n, at)[0])
        const found = ['Cast', 'You plant fear', 'Then', 'You cannot see', 'More', 'Last'].map((x) => at.textContent.indexOf(x))
        assert.ok(!found.includes(-1))
        assert.deepEqual(found, [...found].sort((x, y) => x - y), `${at.className} ${text}`)
      }
      await show(null)
    }
  })

  it('a table or a heading ends the line, whatever breaks follow it', async () => {
    for (const [text, next] of [['| A |\n|---|\n| fear |\n\nOther.  \nMore.', 'Other'], ['## On fear\n\nBody.  \nMore.', 'Body']]) {
      await show(<CreatureStatBlock data={{ ...creature(), sections: [{ name: 'Witch', text, links: [link('Spells', 'fear', 1)] }] }} get={get} />)
      const prose = box.querySelector('.Monster__section-text')
      await click(names('fear', prose)[0])
      const at = ['fear', 'You plant fear', next].map((x) => prose.textContent.indexOf(x))
      assert.ok(!at.includes(-1))
      assert.deepEqual(at, [...at].sort((x, y) => x - y), text)
      await show(null)
    }
  })

  it("in a card's list item, each name opens under its own line, in any order", async () => {
    const text = '- Cast fear.\n  Then blinded, Society.\n  - sub\n- other'
    const own = { ...routes, '/entries/e-fr/full': { ...card('Conditions', 'Frightened', text), links: [link('Spells', 'fear', 1), link('Conditions', 'blinded', 7), link('Skills', 'Society', 9)] } }
    for (const pressed of [['fear', 'blinded', 'Society'], ['Society', 'blinded', 'fear']]) {
      await show(<CreatureStatBlock data={creature()} get={async (p) => own[p]} />)
      await click(names('frightened')[0])
      for (const n of pressed) await click(names(n, cards()[0])[0])
      const read = cards()[0].textContent
      const at = ['Cast', 'You plant fear', 'Then', 'You cannot see', 'You know people', 'sub', 'other'].map((x) => read.indexOf(x))
      assert.ok(!at.includes(-1))
      assert.deepEqual(at, [...at].sort((x, y) => x - y), pressed.join())
      await show(null)
    }
  })

  it('degrees of success, and an open universal ability, open their links', async () => {
    const data = creature()
    data.stat_block.offense.offensive_actions[1].ability = {
      name: 'Grab', failure: 'The target is frightened.', links: [link('Conditions', 'frightened', 4)],
      universal_monster_ability: { name: 'Grab', text: 'It is blinded.', links: [link('Conditions', 'blinded', 7)] },
    }
    await show(<CreatureStatBlock data={data} get={get} />)
    await click(names('frightened')[0])
    assert.match(cards()[0].textContent, /You are gripped/)
    await click(box.querySelector('.Monster__uma-toggle'))
    const uma = box.querySelector('.Monster__uma-expansion:not(.Monster__rule)')
    await click(names('blinded', uma)[0])
    assert.match(cards(uma)[0].textContent, /You cannot see/)
  })

  it('cards pass on the links of their degrees, heightened lines, text and actions', async () => {
    const bl = [link('Conditions', 'blinded', 7)]
    const own = {
      ...routes,
      '/entries/e-fear/full': { name: 'Fear', 'game-obj': 'Spells', spell: { text: 'x', defense: { failure: 'It is blinded.', links: bl }, heightened: [{ level: 3, text: 'All are blinded.', links: bl }] } },
      '/entries/e-ar/full': { name: 'Arcana', 'game-obj': 'Skills', skill: { text: 'Not while blinded.', links: bl, actions: [{ name: 'Decipher', text: 'Nor blinded.', links: bl }] } },
    }
    await show(<CreatureStatBlock data={creature()} get={async (p) => own[p]} />)
    await click(names('fear')[0])
    assert.equal(names('blinded', cards()[0]).length, 2)
    await click(names('fear')[0])
    await click(names('Arcana')[0])
    await click(cards()[0].querySelector('.Monster__collapsible'))
    assert.equal(names('blinded', cards()[0]).length, 2)
  })

  it('a bad answer is an error, and is asked for again', async (t) => {
    t.mock.method(console, 'error', () => {})
    const at = '/entries/by-aonid/Spells/1'
    let answer
    await show(<CreatureStatBlock data={creature()} get={(p) => answer(p)} />)
    await click(names('fear')[0])
    for (const bad of [async () => null, async () => ({ matches: [] }), () => Promise.reject(), async (p) => (p === at ? routes[p] : { message: 'down' })]) {
      answer = bad
      await click(names('fear')[0])
      await click(names('fear')[0])
      assert.match(box.querySelector('[role="alert"]').textContent, /Couldn’t load fear/)
    }
    answer = get
    await click(box.querySelector('.Monster__rule-button'))
    assert.match(cards()[0].textContent, /You plant fear/)
  })

  it('a link to another rule under the same words closes the box', async () => {
    const at = (aonid) => ({ ...creature(), sections: [{ name: 'Witch', text: 'Some cast fear.', links: [link('Spells', 'fear', aonid)] }] })
    await show(<CreatureStatBlock data={at(1)} get={get} />)
    await click(names('fear', box.querySelector('.Monster__section-text'))[0])
    await show(<CreatureStatBlock data={at(2)} get={get} />)
    assert.equal(cards().length, 0)
  })

  it('works when the app passes a new get each render', async () => {
    let calls = 0
    await show(<CreatureStatBlock data={creature()} get={(p) => { calls++; return get(p) }} />)
    await click(names('fear')[0])
    assert.match(cards()[0].textContent, /You plant fear/)
    assert.equal(calls, 2)
    await show(<CreatureStatBlock data={creature()} get={(p) => { calls++; return get(p) }} />)
    assert.match(cards()[0].textContent, /You plant fear/)
    assert.equal(calls, 2)
  })

  it('a malformed entry breaks only its box', async (t) => {
    t.mock.method(console, 'error', () => {})
    await show(<CreatureStatBlock data={creature()} get={async (p) => (p.endsWith('/full') ? { ...card('Spells', 'Fear', 'x'), sections: 7, sources: 7, spell: { spell_access: 7 } } : get(p))} />)
    await click(names('fear')[0])
    assert.match(box.querySelector('[role="alert"]').textContent, /Couldn’t show fear/)
    assert.match(box.textContent, /Witch/)
  })

  it('links in a box open inside it, except to a rule already open around them', async () => {
    const own = {
      ...routes,
      '/entries/e-fear/full': { name: 'Fear', 'game-obj': 'Spells', spell: { text: 'It is frightened.', links: [link('Conditions', 'frightened', 4)] } },
      '/entries/e-fr/full': { name: 'Frightened', 'game-obj': 'Conditions', text: 'As by fear, but blinded.', links: [link('Spells', 'fear', 1), link('Conditions', 'blinded', 7)] },
    }
    await show(<CreatureStatBlock data={creature()} get={async (p) => own[p]} />)
    await click(names('fear')[0])
    await click(names('frightened', cards()[0])[0])
    const inner = cards(cards()[0])[0]
    assert.match(inner.textContent, /As by fear/)
    assert.deepEqual([names('fear', inner).length, names('blinded', inner).length], [0, 1])
    await click(names('blinded', inner)[0])
    assert.match(inner.textContent, /You cannot see/)
    assert.equal(cards().length, 3)
  })

  it("a skill's actions start folded", async () => {
    const acts = { name: 'Arcana', 'game-obj': 'Skills', skill: { text: 'Lore.', actions: [{ name: 'Decipher', text: 'You decode it.' }] } }
    await show(<CreatureStatBlock data={creature()} get={async (p) => (p === '/entries/e-ar/full' ? acts : get(p))} />)
    await click(names('Arcana')[0])
    assert.doesNotMatch(cards()[0].textContent, /You decode it/)
    await click(cards()[0].querySelector('.Monster__collapsible'))
    assert.match(cards()[0].textContent, /You decode it/)
  })

  it('a box goes when its name goes or names another rule', async () => {
    await show(<CreatureStatBlock data={creature()} get={get} />)
    await click(names('fear')[0])
    await click(names('frightened')[0])
    const next = creature('Hag', spell('haste', 3))
    next.stat_block.offense.offensive_actions[1].ability.text = 'It runs.'
    await show(<CreatureStatBlock data={next} get={get} />)
    assert.equal(cards().length, 0)
  })

  it('a hazard and an affliction open theirs', async () => {
    const links = [link('Conditions', 'blinded', 7)]
    for (const el of [
      <HazardStatBlock data={{ hazard: { name: 'Pit', disable: 'Avoid being blinded.', links } }} get={get} />,
      <AfflictionStatBlock data={{ affliction: { name: 'Rot', stages: [{ stage: 1, effect: 'You are blinded.', links }] } }} get={get} />,
    ]) {
      await show(el)
      await click(names('blinded')[0])
      assert.match(cards()[0].textContent, /You cannot see/)
    }
  })

  it('without get, names stay text; a name the app edits has no toggle', async () => {
    await show(<CreatureStatBlock data={creature()} />)
    assert.equal(box.querySelectorAll('.Monster__link').length, 0)
    await show(<CreatureStatBlock data={creature()} get={get} onEdit={() => {}} editLabel={(p) => (/spells\/\d+$/.test(p) ? 'change it' : null)} />)
    assert.equal(names('fear', box.querySelector('.Monster__spells')).length, 0)
    assert.equal(names('Arcana').length, 1)
  })
})
