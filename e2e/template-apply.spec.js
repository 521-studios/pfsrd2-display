import { test, expect } from '@playwright/test'
import { searchAndSelect, trackApiErrors } from './helpers/harness.js'

const applyTemplate = async (page, name = /elite/i) => {
  // Pick a real template (skip the disabled "+ Add template" placeholder).
  // The template list loads via a paginated fetch that only STARTS once the
  // creature is selected, so web-first WAIT for a real option to exist before
  // reading — allTextContents() is a one-shot read and would otherwise race the
  // fetch (flaky against a cold Lambda).
  const select = page.getByTestId('template-select')
  const realOptions = select.locator('option:not([disabled])')
  await expect(realOptions.first()).toBeAttached() // gates on the fetch landing
  const optionLabels = await realOptions.allTextContents()
  expect(optionLabels.length, 'the creature should have applicable templates').toBeGreaterThan(0)
  // Elite by default (universal adjustment): a stable, always-present choice.
  const choice = optionLabels.find((l) => name.test(l))
  expect(choice, `a template matching ${name}`).toBeTruthy()
  await select.selectOption({ label: choice })
}

// quck: the stack in a share link names the template by its entry id.
test('a share link restores the applied template', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const statBlock = await searchAndSelect(page, 'goblin', 'Goblin Bat-Dog')
  await applyTemplate(page)
  await expect(statBlock.locator('.Monster__changed').first()).toBeVisible()

  const stack = new URL(page.url()).searchParams.get('stack')
  const [entry] = JSON.parse(Buffer.from(stack, 'base64url').toString())
  expect(entry.g).toMatch(/^[0-9a-f]{8}-/)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('stat-block').locator('.Monster__template-title').first()).toBeVisible()
  expect(new URL(page.url()).searchParams.get('stack')).toBe(stack)
})

// 0kbv: a family's option names its book, and a select is as wide as its longest option.
test('a long template name does not make a phone scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const source = 'Pathfinder #189: Dreamers of the Nameless Spires'
  const family = { entry_id: 'long', name: 'Blackfrost Dead', source, type: 'monster_families', attrs: { applies_as_template: true } }
  await page.route('**/search?type=monster_templates*', (route) =>
    route.fulfill({ json: { results: [family], total: 1 } }))
  await page.goto('/?creature=2417d22a0cb7d50493da9c5520acff65', { waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('template-select').locator('option', { hasText: source })).toBeAttached()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

// Applying a template must (a) re-render the stat block via the templates/apply
// API and (b) highlight what changed — the library's headline feature. We assert
// the .Monster__changed highlight class appears, which only the patches prop
// produces, so this proves the whole apply→merge-patches→highlight chain.
test('applying a template highlights the changed values', async ({ page }) => {
  const apiErrors = trackApiErrors(page)
  await page.goto('/', { waitUntil: 'domcontentloaded' })

  const statBlock = await searchAndSelect(page, 'goblin', 'Goblin Bat-Dog')
  await expect(statBlock.locator('.Monster__changed')).toHaveCount(0) // nothing changed yet
  await applyTemplate(page)

  // The applied template highlights at least one modified value.
  await expect(statBlock.locator('.Monster__changed').first()).toBeVisible()

  // …and the library renders the template's OWN section (from templateData, which
  // applyTemplate now fetches — no consumer-side gathering).
  await expect(statBlock.locator('.Monster__template-title')).toBeVisible()
  await expect(statBlock.locator('.Monster__template-title').first()).toContainText('Template')

  expect(apiErrors, 'no pfsrd2 API call should 4xx/5xx').toEqual([])
})

test('a collapsible header opens and closes from the keyboard', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const statBlock = await searchAndSelect(page, 'goblin', 'Goblin Bat-Dog')
  await applyTemplate(page)

  const header = statBlock.getByRole('button', { name: /Template$/ }).first()
  await expect(header).toHaveAttribute('aria-expanded', 'false')

  await header.focus()
  await page.keyboard.press('Enter')
  await expect(header).toHaveAttribute('aria-expanded', 'true')
  const bodyId = await header.getAttribute('aria-controls')
  await expect(page.locator(`[id="${bodyId}"]`)).toBeVisible()

  await page.keyboard.press('Space')
  await expect(header).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator(`[id="${bodyId}"]`)).toHaveCount(0)
})

// tj3pb: pressing a second choice used to do nothing until the first was unticked.
test('in a list that allows one, another choice takes the place of the first', async ({ page }) => {
  await page.goto('/?creature=47f53dede945fa6055ffe427092bb39e', { waitUntil: 'domcontentloaded' }) // Ancient Horned Dragon
  await applyTemplate(page, /^Dragon, Horned/)
  const [spores, horn] = ['Invigorating Spores', 'Horn Projectile'].map((name) => page.getByRole('checkbox', { name, exact: true }))
  await spores.click()
  await expect(spores).toBeChecked()
  await horn.click()
  await expect(horn).toBeChecked()
  await expect(spores).not.toBeChecked()
  await horn.click()
  await expect(horn).not.toBeChecked()
})

// No list in the data allows several but not all, so the API's answer is edited to allow two,
// or to need exactly one.
const withRule = (page, min, max) => page.route('**/templates/apply', async (route) => {
  const res = await route.fetch()
  const body = (await res.text()).replace(/"min":\s*0\b/g, `"min":${min}`).replace(/"max":\s*1\b/g, `"max":${max}`)
  await route.fulfill({ status: res.status(), headers: { 'content-type': res.headers()['content-type'] }, body })
})

test.afterEach(({ page }) => page.unrouteAll({ behavior: 'ignoreErrors' })) // an apply may still be on its way

test('a full list of several turns the rest off and says why', async ({ page }) => {
  await withRule(page, 0, 2)
  await page.goto('/?creature=47f53dede945fa6055ffe427092bb39e', { waitUntil: 'domcontentloaded' })
  await applyTemplate(page, /^Dragon, Horned/)
  const list = page.getByRole('group', { name: /in place of draconic frenzy/i })
  const box = (name) => list.getByRole('checkbox', { name, exact: true })
  await box('Invigorating Spores').click()
  await expect(box('Apex Dominance')).toBeEnabled()
  await box('Horn Projectile').click()
  await expect(box('Apex Dominance')).toBeDisabled()
  await expect(page.getByText('2 of 2 picked: untick one to pick another.')).toBeVisible()
  await box('Horn Projectile').click()
  await expect(box('Apex Dominance')).toBeEnabled()
  await expect(page.getByText(/of 2 picked/)).toHaveCount(0)
})

test('a list that needs exactly one uses radio buttons', async ({ page }) => {
  await withRule(page, 1, 1)
  await page.goto('/?creature=47f53dede945fa6055ffe427092bb39e', { waitUntil: 'domcontentloaded' })
  await applyTemplate(page, /^Dragon, Horned/)
  const [spores, horn] = ['Invigorating Spores', 'Horn Projectile'].map((name) => page.getByRole('radio', { name, exact: true }))
  await spores.click()
  await expect(spores).toBeChecked()
  await horn.click()
  await expect(horn).toBeChecked()
  await expect(spores).not.toBeChecked()
})

const tags = (page) => page.getByTestId('template-tag').evaluateAll((els) => els.map((e) => e.firstChild.textContent.trim()))
const remove = (page, name) => page.getByRole('button', { name: `Remove ${name}`, exact: true }).click()
const statText = (page) => page.getByTestId('stat-block').innerText()

// n84cq: added on top of Elite, a template's DCs and damage missed Elite's change.
test('a template added after Elite goes under it, with the same numbers, and its choices still work', async ({ page }) => {
  const dragon = '/?creature=47f53dede945fa6055ffe427092bb39e' // Ancient Horned Dragon
  await page.goto(dragon, { waitUntil: 'domcontentloaded' })
  await applyTemplate(page, /^Dragon, Horned/)
  await expect(page.getByTestId('template-tag')).toHaveCount(1)
  await applyTemplate(page, /^Elite$/)
  await expect(page.getByTestId('template-tag')).toHaveCount(2)
  const [wanted, link] = [await statText(page), page.url()]

  await page.goto(dragon, { waitUntil: 'domcontentloaded' })
  await applyTemplate(page, /^Elite$/)
  await expect(page.getByTestId('template-tag')).toHaveCount(1)
  await applyTemplate(page, /^Dragon, Horned/)
  await expect(page.getByTestId('template-tag')).toHaveCount(2)
  expect(await tags(page)).toEqual(['Dragon, Horned', 'Elite'])
  expect(await statText(page)).toBe(wanted)
  expect(page.url()).toBe(link)

  const spores = page.getByRole('checkbox', { name: 'Invigorating Spores', exact: true })
  await spores.click()
  await expect(page.getByTestId('stat-block')).toContainText('Invigorating Spores')
  await expect(page.getByText('Applying…')).toHaveCount(0)
  expect(await tags(page)).toEqual(['Dragon, Horned', 'Elite'])
  await applyTemplate(page, /^Weak$/)
  await expect(page.getByTestId('template-tag')).toHaveCount(3)
  await expect(spores).toBeChecked()
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('template-tag')).toHaveCount(3)
  await expect(spores).toBeChecked()
})

// 7s0i7, 5mr4g
test('a template is taken off from under others, or put back if that fails, and the menu stays where it was', async ({ page }) => {
  const dragon = '/?creature=47f53dede945fa6055ffe427092bb39e'
  const menu = page.getByTestId('template-select')
  const top = async () => (await menu.boundingBox()).y
  const add = async (name, count) => {
    await applyTemplate(page, name)
    await expect(page.getByTestId('template-tag')).toHaveCount(count)
  }
  const spores = page.getByRole('checkbox', { name: 'Invigorating Spores', exact: true })
  const pick = async () => {
    await spores.click()
    await expect(page.getByTestId('stat-block')).toContainText('Invigorating Spores')
    await expect(page.getByText('Applying…')).toHaveCount(0)
  }
  await page.goto(dragon, { waitUntil: 'domcontentloaded' })
  await add(/^Dragon, Horned/, 1)
  await pick()
  await add(/^Elite$/, 2)
  const [wanted, link] = [await statText(page), page.url()]

  await page.goto(dragon, { waitUntil: 'domcontentloaded' })
  await expect(menu).toBeVisible()
  const before = await top()
  await add(/^Air$/, 1)
  await add(/^Dragon, Horned/, 2)
  await pick()
  await add(/^Elite$/, 3)
  expect(await top()).toBe(before)
  const [withAir, airLink] = [await statText(page), page.url()]
  expect(withAir).not.toBe(wanted)

  await page.route('**/templates/apply', (route) => route.fulfill({ status: 500, json: { error: 'no' } }))
  await remove(page, 'Air')
  const alert = page.locator('.TemplatePicker').getByRole('alert')
  await expect(alert).toHaveText('Could not remove the template. Try again.')
  expect(await tags(page)).toEqual(['Air', 'Dragon, Horned', 'Elite'])
  expect(await statText(page)).toBe(withAir)
  expect(page.url()).toBe(airLink)
  await page.unroute('**/templates/apply')

  let finish
  const late = new Promise((resolve) => (finish = resolve))
  await page.route('**/templates/apply', async (route) => {
    await late
    return route.continue()
  })
  await remove(page, 'Air')
  await expect(alert).toHaveCount(0)
  await expect(spores).toBeDisabled() // a choice that failed now would bring Air back
  finish()
  await expect.poll(() => statText(page)).toBe(wanted)
  expect(await tags(page)).toEqual(['Dragon, Horned', 'Elite'])
  await expect(spores).toBeChecked()
  expect(page.url()).toBe(link)
})

test.describe('on touch', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
  test('the buttons that take templates off are 44px tall', async ({ page }) => {
    await page.goto('/?creature=47f53dede945fa6055ffe427092bb39e', { waitUntil: 'domcontentloaded' })
    await applyTemplate(page, /^Air$/)
    await expect(page.getByTestId('template-tag')).toHaveCount(1)
    await applyTemplate(page, /^Elite$/)
    await expect(page.getByTestId('template-tag')).toHaveCount(2)
    const heights = await page.locator('.TemplatePicker__stack button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))
    expect(heights.length).toBe(3)
    for (const h of heights) expect(h).toBeGreaterThanOrEqual(44)
  })
})

// Each change below comes while a pick in the lower template is still being applied.
for (const [what, change, left, first] of [
  ['another template is added', (page) => applyTemplate(page, /^Weak$/), ['Dragon, Horned', 'Elite', 'Weak']],
  ['the last template is removed', (page) => remove(page, 'Elite'), ['Dragon, Horned']],
  ['the first of three is removed', (page) => remove(page, 'Air'), ['Dragon, Horned', 'Elite'], /^Air$/],
  ['a second pick is made', (page) => page.getByRole('checkbox', { name: 'Change Shape', exact: true }).click(), ['Dragon, Horned', 'Elite']],
]) test(`a pick still being applied is kept when ${what}`, async ({ page }) => {
  await page.goto('/?creature=47f53dede945fa6055ffe427092bb39e', { waitUntil: 'domcontentloaded' })
  for (const [n, name] of [first, /^Dragon, Horned/, /^Elite$/].filter(Boolean).entries()) {
    await applyTemplate(page, name)
    await expect(page.getByTestId('template-tag')).toHaveCount(n + 1)
  }
  let finish
  const late = new Promise((resolve) => (finish = resolve))
  await page.route('**/templates/apply', async (route) => {
    await late
    return route.continue()
  })
  const spores = page.getByRole('checkbox', { name: 'Invigorating Spores', exact: true })
  const asked = page.waitForRequest('**/templates/apply')
  await spores.click()
  await asked
  await change(page)
  finish()
  await expect.poll(() => tags(page)).toEqual(left)
  await expect(page.getByText('Applying…')).toHaveCount(0)
  await expect(spores).toBeChecked()
  await expect(page.getByTestId('stat-block')).toContainText('Invigorating Spores')
})

test('a pick still being applied is kept when adding a template fails, which is said', async ({ page }) => {
  await page.goto('/?creature=47f53dede945fa6055ffe427092bb39e', { waitUntil: 'domcontentloaded' })
  await applyTemplate(page, /^Dragon, Horned/)
  await expect(page.getByTestId('template-tag')).toHaveCount(1)
  const weak = await findEntry(page, 'monster_templates', 'Weak', 'remastered')
  let finish
  const late = new Promise((resolve) => (finish = resolve))
  await page.route('**/templates/apply', async (route) => {
    await late
    return route.request().postDataJSON().template_game_id === weak.entry_id
      ? route.fulfill({ status: 500, json: { error: 'no' } })
      : route.continue()
  })
  const asked = page.waitForRequest('**/templates/apply')
  const spores = page.getByRole('checkbox', { name: 'Invigorating Spores', exact: true })
  await spores.click()
  await asked
  await applyTemplate(page, /^Weak$/)
  finish()
  // The link has what's on the stat block.
  await expect.poll(() => JSON.parse(Buffer.from(new URL(page.url()).searchParams.get('stack'), 'base64url').toString())[0].s?.length).toBe(1)
  await expect(spores).toBeChecked()
  await expect(page.getByText('Failed:')).toHaveCount(0)
  expect(await tags(page)).toEqual(['Dragon, Horned'])
  const alert = page.locator('.TemplatePicker').getByRole('alert')
  await expect(alert).toHaveText('Could not add the Weak template. Try again.')
  await applyTemplate(page, /^Elite$/)
  await expect.poll(() => tags(page)).toEqual(['Dragon, Horned', 'Elite'])
  await expect(alert).toHaveCount(0)
})

test("a restored Elite whose own entry didn't load still goes last", async ({ page }) => {
  const elite = await findEntry(page, 'monster_templates', 'Elite', 'remastered')
  const stack = Buffer.from(JSON.stringify([{ g: elite.entry_id }])).toString('base64url')
  await page.route(`**/entries/${elite.entry_id}/full*`, (route) => route.fulfill({ status: 500, json: {} }))
  await page.goto(`/?creature=47f53dede945fa6055ffe427092bb39e&stack=${stack}`, { waitUntil: 'domcontentloaded' })
  await expect.poll(() => tags(page)).toEqual(['Elite'])
  await applyTemplate(page, /^Dragon, Horned/)
  await expect.poll(() => tags(page)).toEqual(['Dragon, Horned', 'Elite'])
})

// s91x5, vcy5r
test("the Skeleton's default choice shows as picked, and the other is called Mindless", async ({ page }) => {
  const goblin = await findEntry(page, 'monsters', 'Goblin Warrior', 'legacy')
  await page.goto(`/?creature=${goblin.entry_id}`, { waitUntil: 'domcontentloaded' })
  await applyTemplate(page, /^Skeleton$/)
  const [mindless, necril] = ['Mindless', 'Necril'].map((name) => page.getByRole('radio', { name, exact: true }))
  await expect(necril).toBeChecked()
  await expect(mindless).not.toBeChecked()
  await mindless.click()
  await expect(mindless).toBeChecked()
  await expect(necril).not.toBeChecked()
  await expect(page.getByText('Applying…')).toHaveCount(0)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(mindless).toBeChecked()
})

// The entry of this type, name and edition, from the search API.
const findEntry = async (page, type, name, edition) => {
  const res = await page.request.get(`/api/pfsrd2/search?${new URLSearchParams({ type, q: name, edition, limit: '50' })}`)
  const entry = ((await res.json()).results || []).find((r) => r.name === name && r.edition === edition)
  expect(entry, `${edition} ${type} "${name}"`).toBeTruthy()
  return entry
}

// ykhl: the Steal the Sky spell and feat share a game_id, so only the entry id
// names the spell.
test('a spell swap applies the chosen spell when a feat shares its game_id', async ({ page }) => {
  const lich = await findEntry(page, 'monsters', 'Lich', 'legacy')
  const spell = await findEntry(page, 'spells', 'Steal the Sky', 'legacy')
  const feat = await findEntry(page, 'feats', 'Steal the Sky', 'legacy')
  expect(feat.game_id, 'the two share a game_id; if not, pick another pair').toBe(spell.game_id)

  await page.goto(`/?creature=${lich.entry_id}`, { waitUntil: 'domcontentloaded' })
  const statBlock = page.getByTestId('stat-block')
  await expect(statBlock).toContainText(/cone of cold/i)
  await applyTemplate(page, /^Air\b/)

  await page.locator('select', { hasText: '— rank —' }).selectOption('rank5')
  await page.locator('select', { hasText: '— spell to replace —' }).selectOption('cone of cold')
  await page.getByPlaceholder(/^air spells/).click()
  await page.getByRole('option', { name: 'Steal the Sky' }).click()
  const [request] = await Promise.all([
    page.waitForRequest((r) => r.url().includes('/templates/apply') && r.method() === 'POST'),
    page.getByRole('button', { name: 'Add swap' }).click(),
  ])

  expect(JSON.stringify(request.postDataJSON().selections)).toContain(spell.entry_id)
  await expect(statBlock).toContainText(/steal the sky/i)
  await expect(statBlock).not.toContainText(/cone of cold/i)
})

// nqbv: a template belongs to the creature it was added to, not to one opened since.
test('a template still being applied stays off a creature opened since', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const statBlock = await searchAndSelect(page, 'goblin', 'Goblin Warrior')
  await expect(statBlock.locator('.Monster__name')).toContainText('Goblin Warrior')
  let finish
  const late = new Promise((resolve) => (finish = resolve))
  await page.route('**/templates/apply', async (route) => {
    await late
    return route.continue()
  })
  const asked = page.waitForRequest('**/templates/apply')
  await applyTemplate(page)
  await asked

  await searchAndSelect(page, 'goblin', 'Goblin Bat-Dog')
  await expect(statBlock.locator('.Monster__name')).toContainText('Goblin Bat-Dog')
  finish()
  // The picker says "Applying…" until the answer has been handled.
  await expect(page.getByTestId('template-select')).toBeEnabled()
  await expect(statBlock.locator('.Monster__name')).toContainText('Goblin Bat-Dog')
  await expect(page.getByTestId('template-tag')).toHaveCount(0)
  expect(new URL(page.url()).searchParams.get('stack')).toBeNull()

  await applyTemplate(page) // and the new creature still takes one
  await expect(statBlock.locator('.Monster__name')).toContainText('Goblin Bat-Dog')
  await expect(page.getByTestId('template-tag')).toHaveCount(1)
})

// The format menu is there only when the address names one (b68i3).
const withFormats = async (page, statBlock) => {
  await expect(page).toHaveURL(/creature=/)
  await page.goto(`${page.url()}&v=1.3`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByLabel('Data format')).toHaveValue('1.3')
  await expect(statBlock.locator('.Monster__name')).toContainText('Goblin Warrior')
}

for (const [what, open, name] of [
  ['another creature', (page) => searchAndSelect(page, 'goblin', 'Goblin Bat-Dog'), 'Goblin Bat-Dog'],
  ['another data format', async (page) => {
    const format = page.getByLabel('Data format')
    await format.selectOption(await format.locator('option:not(:checked)').first().getAttribute('value'))
  }, 'Goblin Warrior'],
]) test(`a template picked while ${what} loads is not applied`, async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const statBlock = await searchAndSelect(page, 'goblin', 'Goblin Warrior')
  await expect(statBlock.locator('.Monster__name')).toContainText('Goblin Warrior')
  if (what === 'another data format') await withFormats(page, statBlock)
  await expect(page.getByTestId('template-select').locator('option:not([disabled])').first()).toBeAttached()
  let finish
  const late = new Promise((resolve) => (finish = resolve))
  await page.route('**/entries/*/full*', async (route) => {
    await late
    return route.continue()
  })
  const applied = []
  page.on('request', (r) => r.url().includes('/templates/apply') && applied.push(r.url()))
  const loading = page.waitForRequest('**/entries/*/full*')
  await open(page)
  await loading
  await applyTemplate(page)
  const loaded = page.waitForResponse('**/entries/*/full*')
  finish()
  await loaded

  await expect(statBlock.locator('.Monster__name')).toContainText(name)
  await expect(page.getByTestId('template-tag')).toHaveCount(0)
  expect(applied).toEqual([])
})

for (const [what, change] of [
  ['another data format is picked', async (page) => {
    const format = page.getByLabel('Data format')
    const other = await format.locator('option:not(:checked)').first().getAttribute('value')
    const loaded = page.waitForResponse((r) => r.url().includes(`/full?version=${other}`))
    await format.selectOption(other)
    await loaded
  }],
  ['the one before it is removed', (page) => page.getByTestId('template-remove').click()],
]) {
  test(`a template still being applied is dropped when ${what}`, async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const statBlock = await searchAndSelect(page, 'goblin', 'Goblin Warrior')
    if (what.includes('format')) await withFormats(page, statBlock)
    await applyTemplate(page)
    await expect(page.getByTestId('template-tag')).toHaveCount(1)
    let finish
    const late = new Promise((resolve) => (finish = resolve))
    await page.route('**/templates/apply', async (route) => {
      await late
      return route.continue()
    })
    const asked = page.waitForRequest('**/templates/apply')
    await applyTemplate(page, /weak/i)
    await asked

    await change(page)
    await expect(page.getByTestId('template-tag')).toHaveCount(0)
    if (/removed/.test(what)) await expect(page.getByTestId('template-select')).toBeFocused()
    finish()
    await expect(page.getByTestId('template-select')).toBeEnabled()
    await expect(page.getByTestId('template-tag')).toHaveCount(0)
    await expect(statBlock.locator('.Monster__changed')).toHaveCount(0)
  })
}

test("a list of templates that doesn't load says so", async ({ page }) => {
  await page.route(/types?=monster_templates/, (route) => route.fulfill({ status: 503, json: { error: 'no' } }))
  await page.goto('/?creature=47f53dede945fa6055ffe427092bb39e', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.TemplatePicker').getByRole('alert')).toHaveText('Could not load the templates. Reload the page to try again.')
})

// w6dve.9: an option that takes a deity can't be answered here, so it isn't offered.
test('an option that needs a deity named is not offered as a box', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await searchAndSelect(page, 'animated armor', 'Animated Armor')
  await applyTemplate(page, /^Divine Warden/)
  const panel = page.getByRole('group', { name: 'Selections for Divine Warden' })
  const box = panel.locator('.selection-option')
  await expect(box.filter({ hasText: 'Pharasma' })).toBeVisible()
  await expect(panel.getByText('Another deity: Monster Lab can')).toBeVisible()
  await expect(box.filter({ hasText: 'Another deity' })).toHaveCount(0)
})

test('the data format stays out of sight unless the address names one (b68i3)', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const statBlock = await searchAndSelect(page, 'goblin', 'Goblin Warrior')
  await expect(statBlock.locator('.Monster__name')).toContainText('Goblin Warrior')
  await expect(page.getByTestId('template-select').locator('option:not([disabled])').first()).toBeAttached()
  await expect(page.getByLabel('Data format')).toHaveCount(0)
  await withFormats(page, statBlock)
})
