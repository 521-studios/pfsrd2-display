import { test, expect } from '@playwright/test'
import { GROUPS } from '../dev/rulesSearch.js'

// rkqgy: one search over every kind of rules entry.
const box = (page) => page.getByTestId('rules-search')
const rows = (page) => page.getByTestId('search-result')
const note = (page) => page.locator('.rules-list [role=status]')

test('every type the API searches is on a button', async ({ request, baseURL }) => {
  const types = (await (await request.get(`${baseURL}/api/pfsrd2/types`)).json()).map((t) => t.type).filter((t) => t !== 'license' && t !== 'sources')
  const on = new Set(GROUPS.flatMap((g) => g.types))
  expect(types.filter((t) => !on.has(t)), 'shown under World until someone places them (dev/rulesSearch.js)').toEqual([])
})

test('a legacy name finds the pair, and each edition opens the other in place', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await box(page).fill('magic missile')
  await expect(rows(page).first()).toContainText('Force Barrage')
  await page.getByRole('button', { name: 'Open Magic Missile (legacy)' }).click()
  const name = page.locator('.rules-entry .Monster__name').first()
  await expect(name).toContainText('Magic Missile')
  await page.getByRole('button', { name: '→ Remastered' }).click()
  await expect(name).toContainText('Force Barrage')
  await page.goBack()
  await expect(name).toContainText('Magic Missile')
})

test("a button's number is how many it lists, and an item filter doesn't zero the others", async ({ page }) => {
  await page.goto('/?type=Items&q=shield&category=Runes', { waitUntil: 'domcontentloaded' })
  const feats = page.getByTestId('type-Feats')
  await expect(feats).toHaveText(/\d/)
  await expect(feats).toBeEnabled()
  const n = (await feats.innerText()).replace(/\D/g, '')
  await page.goto('/?type=Feats&q=shield')
  await expect(note(page)).toHaveText(new RegExp(`^${n} results`))
})

test('the address keeps the search; more results and the open entry survive Back', async ({ page }) => {
  await page.goto('/?q=goblin&type=Creatures&min=1&max=5', { waitUntil: 'domcontentloaded' })
  await expect(note(page)).toContainText('Entries with no level are left out.')
  await page.goto('/?q=shield')
  await expect(rows(page)).toHaveCount(50)
  await page.getByRole('button', { name: 'Show 50 more' }).click()
  await expect(rows(page)).toHaveCount(100)
  await rows(page).nth(70).click()
  await expect(page.locator('.rules-entry .Monster').first()).toBeVisible()
  await page.goBack()
  await expect(page.locator('.rules.is-open')).toHaveCount(0)
  await expect(rows(page)).toHaveCount(100)
})

test('one letter waits for a second', async ({ page }) => {
  const asked = []
  page.on('request', (r) => { const q = new URL(r.url()).searchParams.get('q'); if (/\/search\?/.test(r.url()) && q) asked.push(q) })
  await page.goto('/')
  await page.getByRole('searchbox').fill('g')
  await expect(page.getByText('Type one more letter to search.')).toBeVisible()
  await page.getByRole('searchbox').fill('go')
  await expect(page.getByText(/^[\d,]+ results\./)).toBeVisible()
  expect(asked.filter((q) => q.length < 2)).toEqual([])
})

test('a trait on an open entry finds the others that have it', async ({ page }) => {
  await page.goto('/?q=imp&type=Creatures', { waitUntil: 'domcontentloaded' })
  await rows(page).first().click()
  await page.locator('.rules-entry button.Monster__trait', { hasText: /^Fiend$/i }).click()
  await expect(page).toHaveURL(/trait=Fiend/)
  await expect(box(page)).toHaveValue('')
  await expect(rows(page)).toHaveCount(50)
})

test('the spelling isn’t blamed when a type or a filter may be why', async ({ page }) => {
  await page.goto('/?q=zzzqx&type=Feats', { waitUntil: 'domcontentloaded' })
  await expect(note(page)).toHaveText('Nothing matches “zzzqx” in Feats.')
})

test('says so when nothing matches, when an entry is gone and when the search fails', async ({ page }) => {
  await page.goto('/?entry=not-an-entry', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.rules-entry')).toContainText('That entry isn’t here any more.')
  await box(page).fill('zzzqx')
  await expect(note(page)).toHaveText('Nothing matches “zzzqx”.Check the spelling. Chapters of rules text, such as flanking, aren’t here yet.')
  await page.route('**/api/pfsrd2/search?*q=orc*', (r) => r.abort())
  await box(page).fill('orc')
  await expect(note(page)).toHaveText('The search didn’t answer.')
  await expect(page.getByTestId('type-Items')).toHaveText('Items') // no other search's number
  await page.unroute('**/api/pfsrd2/search?*q=orc*')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(rows(page).first()).toBeVisible()
})

test('Back keeps the loaded rows whatever order the types were pressed in', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByTestId('type-Spells').click()
  await page.getByTestId('type-Creatures').click()
  await expect(note(page)).toHaveText(/results/)
  await page.getByRole('button', { name: 'Show 50 more' }).click()
  await expect(rows(page)).toHaveCount(100)
  await rows(page).nth(80).click()
  await expect(page.locator('.rules-entry .Monster').first()).toBeVisible()
  await page.goBack()
  await expect(page.locator('.rules.is-open')).toHaveCount(0)
  await page.waitForTimeout(600) // a new search would have replaced them by now
  await expect(rows(page)).toHaveCount(100)
})

test("pressing the open creature's row keeps its templates", async ({ page }) => {
  await page.goto('/?q=ogre+warrior&type=Creatures', { waitUntil: 'domcontentloaded' })
  await rows(page).first().click()
  await page.locator('.TemplatePicker select').first().selectOption({ label: 'Elite' })
  await expect(page).toHaveURL(/stack=/)
  await rows(page).first().click()
  await expect(page).toHaveURL(/stack=/)
  await page.reload()
  await expect(page.locator('.rules-entry .Monster__changed').first()).toBeVisible()
  await rows(page).first().click()
  await expect(page).toHaveURL(/stack=/)
  await expect(page.locator('.rules-entry .Monster__changed').first()).toBeVisible()
})

test("a customized item is still customized after following a link in it, and after a reload", async ({ page }) => {
  await page.goto('/?q=longsword&type=Items', { waitUntil: 'domcontentloaded' })
  await page.locator('[data-testid=search-result][data-name=Longsword]').first().click()
  await page.getByTestId('customize').click()
  const name = page.locator('.ItemSlotPicker input[type=text]').first()
  await name.fill('Biter')
  await expect(page.getByTestId('item-detail').locator('.Monster__name').first()).toContainText('Biter')
  await page.getByTestId('item-detail').locator('button.Monster__trait, .Monster__link').first().click()
  await page.goBack()
  await expect(page.getByTestId('item-detail').locator('.Monster__name').first()).toContainText('Biter')
  await page.reload()
  await expect(page.getByTestId('item-detail').locator('.Monster__name').first()).toContainText('Biter')
  // A trait keeps the item open in a new step. A change made there is still on after Back.
  await page.getByTestId('item-detail').locator('button.Monster__trait').first().click()
  await expect(page).toHaveURL(/trait=/)
  await name.fill('Gnasher')
  await page.goBack()
  await expect(page).not.toHaveURL(/trait=/)
  await page.reload()
  await expect(page.getByTestId('item-detail').locator('.Monster__name').first()).toContainText('Gnasher')
})

test('a level that is no whole number is said, and the results stay', async ({ page }) => {
  await page.goto('/?q=orc&type=Creatures', { waitUntil: 'domcontentloaded' })
  await expect(note(page)).toHaveText(/results/)
  await page.getByTestId('CreatureSearch-level-min').fill('1.5')
  await expect(note(page)).toHaveText('Levels are whole numbers.')
  expect(await rows(page).count()).toBeGreaterThan(5)
})

test("on a phone, a link's type is in sight, and crossed levels zero nothing", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/?type=World', { waitUntil: 'domcontentloaded' })
  await expect(note(page)).toHaveText(/results/)
  await expect(page.getByTestId('type-World')).toBeInViewport({ ratio: 1 })
  await page.goto('/?q=dragon&min=5&max=2')
  await expect(note(page)).toHaveText('The lowest level is above the highest.')
  await expect(rows(page).first()).toBeVisible()
  await expect(page.getByTestId('type-Creatures')).toBeEnabled()
  await expect(page.getByTestId('type-Creatures')).toHaveText('Creatures')
})

test("Monster Lab doesn't change the words' numbers", async ({ page }) => {
  await page.goto('/?q=dagger', { waitUntil: 'domcontentloaded' })
  const items = page.getByTestId('type-Items')
  await expect(note(page)).toHaveText(/results/)
  const n = await items.innerText()
  test.skip(!(await page.getByTestId('type-lab').count()), 'no sign-in here')
  await page.getByTestId('type-lab').click()
  await expect(page.getByTestId('type-lab')).toHaveAttribute('aria-pressed', 'true')
  await expect(items).toHaveText(n, { useInnerText: true })
})

test.describe('on touch', () => {
  test.use({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true })
  test('a new search starts at its top', async ({ page }) => {
    await page.goto('/?q=shield', { waitUntil: 'domcontentloaded' })
    await rows(page).nth(40).scrollIntoViewIfNeeded()
    await expect(rows(page).first()).not.toBeInViewport()
    await box(page).fill('dragon')
    await expect(rows(page).first()).toHaveAttribute('data-name', /dragon/i)
    await expect(rows(page).first()).toBeInViewport()
  })

  test('several counterparts are a named line each, one is the edge of its row', async ({ page }) => {
    await page.goto('/?q=wish', { waitUntil: 'domcontentloaded' })
    const wish = page.locator('.result.has-many').first()
    const lines = wish.getByTestId('search-result-alternate')
    await expect(lines.nth(1)).toBeVisible()
    const row = await wish.boundingBox()
    for (const line of await lines.all()) {
      const at = await line.boundingBox()
      expect(at.height).toBeGreaterThanOrEqual(44)
      expect(at.width).toBeGreaterThan(row.width - 2)
      expect(await line.innerText()).toMatch(/↔ .+ \((legacy|remastered)\)/)
    }
    const name = (await lines.nth(1).innerText()).replace(/↔ | \(.*/g, '')
    await lines.nth(1).tap()
    await expect(page.locator('.rules-entry .Monster__name').first()).toContainText(name)
    await page.goto('/?q=magic+missile')
    expect((await page.getByTestId('search-result-alternate').first().boundingBox()).width).toBeLessThan(60)
  })
})
